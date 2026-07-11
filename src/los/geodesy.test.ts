import { describe, expect, it } from 'vitest'
import { gcInterpolate, haversineDistance, initialBearing } from './geodesy'

const REYKJAVIK = { lat: 64.1466, lon: -21.9426 }
const AKUREYRI = { lat: 65.6826, lon: -18.0907 }

describe('haversineDistance', () => {
  it('Reykjavík -> Akureyri is ~250 km', () => {
    const d = haversineDistance(REYKJAVIK, AKUREYRI)
    expect(d).toBeGreaterThan(235_000)
    expect(d).toBeLessThan(265_000)
  })

  it('coincident points -> 0', () => {
    expect(haversineDistance(REYKJAVIK, REYKJAVIK)).toBe(0)
  })
})

describe('initialBearing', () => {
  it('Reykjavík -> Akureyri heads northeast', () => {
    const b = initialBearing(REYKJAVIK, AKUREYRI)
    expect(b).toBeGreaterThan(30)
    expect(b).toBeLessThan(60)
  })

  it('due north from equator', () => {
    expect(initialBearing({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(0, 5)
  })

  it('due east from equator', () => {
    expect(initialBearing({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(90, 5)
  })
})

describe('gcInterpolate', () => {
  it('f=0 and f=1 return the endpoints', () => {
    const p0 = gcInterpolate(REYKJAVIK, AKUREYRI, 0)
    const p1 = gcInterpolate(REYKJAVIK, AKUREYRI, 1)
    expect(p0.lat).toBeCloseTo(REYKJAVIK.lat, 6)
    expect(p0.lon).toBeCloseTo(REYKJAVIK.lon, 6)
    expect(p1.lat).toBeCloseTo(AKUREYRI.lat, 6)
    expect(p1.lon).toBeCloseTo(AKUREYRI.lon, 6)
  })

  it('midpoint is equidistant from both ends', () => {
    const mid = gcInterpolate(REYKJAVIK, AKUREYRI, 0.5)
    const dA = haversineDistance(REYKJAVIK, mid)
    const dB = haversineDistance(mid, AKUREYRI)
    expect(Math.abs(dA - dB)).toBeLessThan(1)
  })

  it('handles coincident points', () => {
    const p = gcInterpolate(REYKJAVIK, REYKJAVIK, 0.5)
    expect(p.lat).toBe(REYKJAVIK.lat)
    expect(p.lon).toBe(REYKJAVIK.lon)
  })
})
