import { describe, expect, it } from 'vitest'
import { curvatureBulgeM, fresnelRadiusM, wavelengthM } from './losMath'

describe('wavelengthM', () => {
  it('868 MHz -> ~0.3454 m', () => {
    expect(wavelengthM(868)).toBeCloseTo(0.34538, 4)
  })
})

describe('fresnelRadiusM', () => {
  it('868 MHz, 10 km link, midpoint -> ~29.4 m', () => {
    expect(fresnelRadiusM(1, 868, 5000, 5000)).toBeCloseTo(29.39, 1)
  })

  it('is zero at the endpoints', () => {
    expect(fresnelRadiusM(1, 868, 0, 10000)).toBe(0)
    expect(fresnelRadiusM(1, 868, 10000, 0)).toBe(0)
  })

  it('grows with wavelength (lower frequency)', () => {
    expect(fresnelRadiusM(1, 433, 5000, 5000)).toBeGreaterThan(fresnelRadiusM(1, 868, 5000, 5000))
  })
})

describe('curvatureBulgeM', () => {
  it('10 km link midpoint, k=4/3 -> ~1.47 m', () => {
    expect(curvatureBulgeM(5000, 5000, 4 / 3)).toBeCloseTo(1.47, 2)
  })

  it('50 km link midpoint, k=4/3 -> ~36.8 m', () => {
    expect(curvatureBulgeM(25000, 25000, 4 / 3)).toBeCloseTo(36.79, 1)
  })

  it('is zero at the endpoints', () => {
    expect(curvatureBulgeM(0, 10000, 4 / 3)).toBe(0)
  })

  it('smaller k bulges more (worse refraction)', () => {
    expect(curvatureBulgeM(5000, 5000, 1)).toBeGreaterThan(curvatureBulgeM(5000, 5000, 4 / 3))
  })
})
