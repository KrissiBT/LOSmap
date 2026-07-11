import { EARTH_RADIUS_M } from '../constants'
import type { LatLon } from '../types'

const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

/** Great-circle distance in meters (spherical earth). */
export function haversineDistance(a: LatLon, b: LatLon): number {
  const phi1 = rad(a.lat)
  const phi2 = rad(b.lat)
  const dPhi = rad(b.lat - a.lat)
  const dLam = rad(b.lon - a.lon)
  const s =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)))
}

/** Initial bearing from a to b, degrees true in [0, 360). */
export function initialBearing(a: LatLon, b: LatLon): number {
  const phi1 = rad(a.lat)
  const phi2 = rad(b.lat)
  const dLam = rad(b.lon - a.lon)
  const y = Math.sin(dLam) * Math.cos(phi2)
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam)
  return (deg(Math.atan2(y, x)) + 360) % 360
}

/** Point at fraction f (0..1) along the great circle from a to b. */
export function gcInterpolate(a: LatLon, b: LatLon, f: number): LatLon {
  const delta = haversineDistance(a, b) / EARTH_RADIUS_M
  if (delta < 1e-12) return { lat: a.lat, lon: a.lon }
  const phi1 = rad(a.lat)
  const lam1 = rad(a.lon)
  const phi2 = rad(b.lat)
  const lam2 = rad(b.lon)
  const sinDelta = Math.sin(delta)
  const A = Math.sin((1 - f) * delta) / sinDelta
  const B = Math.sin(f * delta) / sinDelta
  const x = A * Math.cos(phi1) * Math.cos(lam1) + B * Math.cos(phi2) * Math.cos(lam2)
  const y = A * Math.cos(phi1) * Math.sin(lam1) + B * Math.cos(phi2) * Math.sin(lam2)
  const z = A * Math.sin(phi1) + B * Math.sin(phi2)
  return { lat: deg(Math.atan2(z, Math.hypot(x, y))), lon: deg(Math.atan2(y, x)) }
}
