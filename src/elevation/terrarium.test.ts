import { describe, expect, it } from 'vitest'
import { computeBiasGrid, decodeTerrarium, despikeTile } from './terrariumProvider'
import { lonLatToGlobalPx, metersPerPixel, pickZoom } from './tileMath'

function rgba(...pixels: Array<[number, number, number]>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels.length * 4)
  pixels.forEach(([r, g, b], i) => {
    out[i * 4] = r
    out[i * 4 + 1] = g
    out[i * 4 + 2] = b
    out[i * 4 + 3] = 255
  })
  return out
}

describe('decodeTerrarium', () => {
  it('decodes the terrarium encoding: R*256 + G + B/256 - 32768', () => {
    const decoded = decodeTerrarium(rgba([128, 0, 0], [0, 0, 0], [128, 3, 128], [131, 132, 0]))
    expect(decoded[0]).toBe(0) // sea level
    expect(decoded[1]).toBe(-32768) // encoding minimum
    expect(decoded[2]).toBeCloseTo(3.5, 5)
    expect(decoded[3]).toBeCloseTo(900, 5) // 131*256 + 132 - 32768
  })
})

describe('despikeTile', () => {
  it('replaces an isolated spike with the neighbourhood median', () => {
    const t = new Float32Array(256 * 256).fill(10)
    t[100 * 256 + 100] = 650 // garbage pixel like the ones observed over water
    t[50 * 256 + 50] = -400 // negative pit
    const out = despikeTile(t)
    expect(out[100 * 256 + 100]).toBe(10)
    expect(out[50 * 256 + 50]).toBe(10)
  })

  it('keeps steep but connected terrain (ridge line)', () => {
    const t = new Float32Array(256 * 256).fill(10)
    for (let x = 0; x < 256; x++) t[128 * 256 + x] = 400 // 1-px-wide ridge across the tile
    const out = despikeTile(t)
    // Every ridge pixel has two ridge neighbours at the same height -> untouched
    expect(out[128 * 256 + 77]).toBe(400)
  })

  it('handles spikes at tile corners', () => {
    const t = new Float32Array(256 * 256).fill(5)
    t[0] = 900
    const out = despikeTile(t)
    expect(out[0]).toBe(5)
  })
})

describe('computeBiasGrid', () => {
  const N = 256 * 256

  it('detects a constant datum offset', () => {
    const ref = new Float32Array(N).fill(100)
    const hi = new Float32Array(N).fill(178) // +78 m, like Iceland's EU-DEM patch
    const grid = computeBiasGrid(hi, ref)
    expect(grid.every((v) => Math.abs(v - 78) < 0.01)).toBe(true)
  })

  it('leaves legitimate terrain detail alone (below threshold)', () => {
    const ref = new Float32Array(N).fill(100)
    const hi = new Float32Array(N)
    // ±30 m of oscillating detail around the same datum
    for (let i = 0; i < N; i++) hi[i] = 100 + 30 * Math.sin(i * 0.13)
    const grid = computeBiasGrid(hi, ref)
    expect(grid.every((v) => v === 0)).toBe(true)
  })

  it('resolves mixed tiles per block (patch boundary)', () => {
    const ref = new Float32Array(N).fill(50)
    const hi = new Float32Array(N)
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        hi[y * 256 + x] = x < 128 ? 130 : 50 // left half offset +80, right half correct
      }
    }
    const grid = computeBiasGrid(hi, ref)
    // 16x16 block grid: left 8 columns biased, right 8 columns clean
    for (let by = 0; by < 16; by++) {
      for (let bx = 0; bx < 16; bx++) {
        const expected = bx < 8 ? 80 : 0
        expect(grid[by * 16 + bx]).toBeCloseTo(expected, 5)
      }
    }
  })

  it('detects negative datum offsets too', () => {
    const ref = new Float32Array(N).fill(200)
    const hi = new Float32Array(N).fill(140)
    const grid = computeBiasGrid(hi, ref)
    expect(grid.every((v) => Math.abs(v + 60) < 0.01)).toBe(true)
  })
})

describe('tileMath', () => {
  it('meters per pixel halves per zoom level', () => {
    expect(metersPerPixel(0, 10) / metersPerPixel(0, 11)).toBeCloseTo(2, 6)
  })

  it('global pixel origin is at lon -180, top of mercator', () => {
    const { px, py } = lonLatToGlobalPx(-180, 85.05112878, 0)
    expect(px).toBeCloseTo(0, 4)
    expect(py).toBeCloseTo(0, 4)
  })

  it('lon/lat 0,0 is the center of the world tile', () => {
    const { px, py } = lonLatToGlobalPx(0, 0, 0)
    expect(px).toBeCloseTo(128, 6)
    expect(py).toBeCloseTo(128, 6)
  })

  it('short links get max zoom, long links step down', () => {
    expect(pickZoom(5000, 64)).toBe(15)
    expect(pickZoom(100_000, 64)).toBeLessThan(15)
    expect(pickZoom(100_000, 64)).toBeGreaterThan(9)
  })
})
