import { MAX_SAMPLES, MIN_SAMPLES, SAMPLE_SPACING_M } from '../constants'
import type { ElevationProvider } from '../elevation/ElevationProvider'
import { pickZoom } from '../elevation/tileMath'
import type { LatLon, ProfilePoint } from '../types'
import { gcInterpolate, haversineDistance, initialBearing } from './geodesy'

export interface ProfileResult {
  points: ProfilePoint[]
  distanceM: number
  bearingAB: number
  bearingBA: number
  dataGaps: boolean
}

export function pickSampleCount(distanceM: number): number {
  return Math.min(MAX_SAMPLES, Math.max(MIN_SAMPLES, Math.ceil(distanceM / SAMPLE_SPACING_M)))
}

export async function buildProfile(
  a: LatLon,
  b: LatLon,
  provider: ElevationProvider,
): Promise<ProfileResult> {
  const distanceM = haversineDistance(a, b)
  const bearingAB = initialBearing(a, b)
  const bearingBA = initialBearing(b, a)
  const n = pickSampleCount(distanceM)
  const positions: LatLon[] = []
  for (let i = 0; i <= n; i++) positions.push(gcInterpolate(a, b, i / n))
  const midLat = positions[Math.floor(n / 2)].lat
  const zoom = pickZoom(distanceM, midLat)

  const elevations = await provider.sampleMany(positions, zoom)
  let dataGaps = false
  const points: ProfilePoint[] = positions.map((p, i) => {
    let terrainM = elevations[i]
    if (!Number.isFinite(terrainM)) {
      terrainM = 0
      dataGaps = true
    }
    return { distM: (distanceM * i) / n, lat: p.lat, lon: p.lon, terrainM }
  })
  return { points, distanceM, bearingAB, bearingBA, dataGaps }
}
