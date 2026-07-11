import { MAX_TILES_PER_LINK, TERRARIUM_MAX_ZOOM } from '../constants'

/** Web-mercator latitude limit. */
const MAX_LAT = 85.05112878

export function clampLat(lat: number): number {
  return Math.max(-MAX_LAT, Math.min(MAX_LAT, lat))
}

export function metersPerPixel(lat: number, z: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z
}

/** Global (web-mercator) pixel coordinates at zoom z, 256px tiles. */
export function lonLatToGlobalPx(lon: number, lat: number, z: number): { px: number; py: number } {
  const scale = 256 * 2 ** z
  const phi = (clampLat(lat) * Math.PI) / 180
  const px = ((lon + 180) / 360) * scale
  const py = ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * scale
  return { px, py }
}

/**
 * Highest zoom (<= max) that keeps the estimated tile count along a path
 * of the given length under MAX_TILES_PER_LINK.
 */
export function pickZoom(distanceM: number, midLat: number): number {
  for (let z = TERRARIUM_MAX_ZOOM; z > 1; z--) {
    const tileSpanM = 256 * metersPerPixel(midLat, z)
    if (distanceM / tileSpanM + 1 <= MAX_TILES_PER_LINK) return z
  }
  return 1
}
