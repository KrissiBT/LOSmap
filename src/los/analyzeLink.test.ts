import { describe, expect, it } from 'vitest'
import type { ProfilePoint } from '../types'
import { analyzeLink } from './analyzeLink'
import { curvatureBulgeM, fresnelRadiusM } from './losMath'

const RF = { frequencyMHz: 868, kFactor: 4 / 3, fresnelClearFrac: 0.6 }

/** Synthetic straight-path profile with terrain given per sample. */
function makeProfile(distanceM: number, terrain: number[]): ProfilePoint[] {
  const n = terrain.length - 1
  return terrain.map((t, i) => ({
    distM: (distanceM * i) / n,
    lat: 0,
    lon: i / n,
    terrainM: t,
  }))
}

describe('analyzeLink', () => {
  it('short flat link with tall antennas is clear', () => {
    const profile = makeProfile(2000, new Array(101).fill(0))
    const r = analyzeLink(profile, 2000, 30, 30, RF)
    expect(r.status).toBe('clear')
    expect(r.obstruction).toBeNull()
    expect(r.minClearanceFrac).toBeGreaterThan(1)
  })

  it('hill above the ray blocks the link', () => {
    const terrain = new Array(101).fill(0)
    terrain[50] = 50
    const profile = makeProfile(10000, terrain)
    const r = analyzeLink(profile, 10000, 10, 10, RF)
    expect(r.status).toBe('blocked')
    expect(r.minClearanceFrac).toBeLessThanOrEqual(0)
    expect(r.obstruction).not.toBeNull()
    expect(r.obstruction?.distAlongM).toBe(5000)
  })

  it('hill grazing the Fresnel zone is marginal', () => {
    const terrain = new Array(101).fill(0)
    terrain[50] = 25 // ray at 30 m, first Fresnel radius ~13.1 m at midpoint of 2 km
    const profile = makeProfile(2000, terrain)
    const r = analyzeLink(profile, 2000, 30, 30, RF)
    expect(r.status).toBe('marginal')
    expect(r.minClearanceFrac).toBeGreaterThan(0)
    expect(r.minClearanceFrac).toBeLessThan(0.6)
    expect(r.obstruction?.distAlongM).toBe(1000)
  })

  it('long flat link over water degrades from earth curvature', () => {
    // 50 km over sea level with low antennas: the curvature bulge (~37 m mid-path)
    // is far above the 5 m ray -> blocked, even with zero terrain.
    const profile = makeProfile(50000, new Array(201).fill(0))
    const r = analyzeLink(profile, 50000, 5, 5, RF)
    expect(r.status).toBe('blocked')
  })

  it('clearance of exactly 0 counts as blocked, exactly the threshold counts as clear', () => {
    const D = 2000
    const n = 100
    const terrain = new Array(n + 1).fill(0)
    const midD = D / 2
    const rayH = 30
    const bulge = curvatureBulgeM(midD, midD, RF.kFactor)
    const r1 = fresnelRadiusM(1, RF.frequencyMHz, midD, midD)

    // Terrain touching the ray (epsilon above, to dodge fp rounding) -> blocked
    terrain[50] = rayH - bulge + 1e-9
    let r = analyzeLink(makeProfile(D, terrain), D, rayH, rayH, RF)
    expect(r.status).toBe('blocked')

    // Terrain epsilon below the 60% Fresnel boundary -> clear
    terrain[50] = rayH - bulge - RF.fresnelClearFrac * r1 - 1e-9
    r = analyzeLink(makeProfile(D, terrain), D, rayH, rayH, RF)
    expect(r.status).toBe('clear')
    expect(r.minClearanceFrac).toBeCloseTo(RF.fresnelClearFrac, 6)
  })

  it('reports endpoint ground elevations', () => {
    const terrain = new Array(65).fill(100)
    terrain[0] = 120
    terrain[64] = 80
    const r = analyzeLink(makeProfile(5000, terrain), 5000, 6, 6, RF)
    expect(r.groundElevA).toBe(120)
    expect(r.groundElevB).toBe(80)
  })
})
