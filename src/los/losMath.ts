import { EARTH_RADIUS_M, SPEED_OF_LIGHT } from '../constants'

export function wavelengthM(frequencyMHz: number): number {
  return SPEED_OF_LIGHT / (frequencyMHz * 1e6)
}

/**
 * Height the effective earth bulges above the chord between two points,
 * at distances d1 and d2 (meters) from each end. k is the effective
 * earth radius factor (4/3 models standard atmospheric refraction).
 */
export function curvatureBulgeM(d1: number, d2: number, kFactor: number): number {
  return (d1 * d2) / (2 * kFactor * EARTH_RADIUS_M)
}

/** Radius of the n-th Fresnel zone at distances d1/d2 (meters) from the endpoints. */
export function fresnelRadiusM(
  n: number,
  frequencyMHz: number,
  d1: number,
  d2: number,
): number {
  const d = d1 + d2
  if (d <= 0 || d1 <= 0 || d2 <= 0) return 0
  return Math.sqrt((n * wavelengthM(frequencyMHz) * d1 * d2) / d)
}
