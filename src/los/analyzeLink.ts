import type { LinkStatus, Obstruction, ProfilePoint, Settings } from '../types'
import { curvatureBulgeM, fresnelRadiusM } from './losMath'

export type RfSettings = Pick<Settings, 'frequencyMHz' | 'kFactor' | 'fresnelClearFrac'>

export interface LinkAnalysis {
  status: LinkStatus
  minClearanceFrac: number
  obstruction: Obstruction | null
  groundElevA: number
  groundElevB: number
}

/**
 * Classify a link over a terrain profile. Model: straight ray between the
 * antennas over terrain raised by the effective-earth curvature bulge
 * (standard k-factor flat-ray transform).
 */
export function analyzeLink(
  points: ProfilePoint[],
  distanceM: number,
  antennaAM: number,
  antennaBM: number,
  settings: RfSettings,
): LinkAnalysis {
  const last = points.length - 1
  const groundElevA = points[0].terrainM
  const groundElevB = points[last].terrainM
  const hA = groundElevA + antennaAM
  const hB = groundElevB + antennaBM

  let minClearanceFrac = Infinity
  let worst: ProfilePoint | null = null
  for (let i = 1; i < last; i++) {
    const p = points[i]
    const d1 = p.distM
    const d2 = distanceM - p.distM
    if (d1 <= 0 || d2 <= 0) continue
    const rayH = hA + ((hB - hA) * d1) / distanceM
    const terrainEff = p.terrainM + curvatureBulgeM(d1, d2, settings.kFactor)
    const r1 = fresnelRadiusM(1, settings.frequencyMHz, d1, d2)
    const frac = (rayH - terrainEff) / r1
    if (frac < minClearanceFrac) {
      minClearanceFrac = frac
      worst = p
    }
  }
  if (!Number.isFinite(minClearanceFrac)) minClearanceFrac = 99

  const status: LinkStatus =
    minClearanceFrac <= 0
      ? 'blocked'
      : minClearanceFrac >= settings.fresnelClearFrac
        ? 'clear'
        : 'marginal'

  const obstruction: Obstruction | null =
    status === 'clear' || !worst
      ? null
      : { distAlongM: worst.distM, lat: worst.lat, lon: worst.lon, terrainM: worst.terrainM }

  return { status, minClearanceFrac, obstruction, groundElevA, groundElevB }
}
