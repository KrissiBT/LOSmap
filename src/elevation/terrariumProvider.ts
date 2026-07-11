import { TERRARIUM_MAX_ZOOM, TERRARIUM_URL } from '../constants'
import type { ElevationProvider } from './ElevationProvider'
import type { LatLon } from '../types'
import { LruCache } from './tileCache'
import { lonLatToGlobalPx } from './tileMath'

const TILE_SIZE = 256
/** 160 tiles x 256x256 float32 ~= 42 MB. */
const tileCache = new LruCache<Float32Array | null>(160)
const inFlight = new Map<string, Promise<Float32Array | null>>()
const failedAt = new Map<string, number>()
const FAIL_RETRY_MS = 30_000

/** Terrarium RGB encoding: elevation = R*256 + G + B/256 - 32768. */
export function decodeTerrarium(rgba: Uint8ClampedArray | Uint8Array): Float32Array {
  const n = rgba.length / 4
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    out[i] = rgba[i * 4] * 256 + rgba[i * 4 + 1] + rgba[i * 4 + 2] / 256 - 32768
  }
  return out
}

/**
 * Remove single-pixel salt-and-pepper spikes — the same broken source that
 * carries the datum offset also contains isolated garbage pixels hundreds of
 * meters off (observed ~200-650 m spikes over water near Reykjavík). Real
 * terrain never differs from ALL eight neighbours by >100 m in one ~10-30 m
 * pixel; such pixels are replaced with the neighbourhood median.
 */
const SPIKE_THRESHOLD_M = 100

export function despikeTile(tile: Float32Array): Float32Array {
  const out = tile.slice()
  const neighbors: number[] = []
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const v = tile[y * TILE_SIZE + x]
      neighbors.length = 0
      let nMin = Infinity
      let nMax = -Infinity
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || nx >= TILE_SIZE || ny < 0 || ny >= TILE_SIZE) continue
          const nv = tile[ny * TILE_SIZE + nx]
          neighbors.push(nv)
          if (nv < nMin) nMin = nv
          if (nv > nMax) nMax = nv
        }
      }
      if (v > nMax + SPIKE_THRESHOLD_M || v < nMin - SPIKE_THRESHOLD_M) {
        neighbors.sort((a, b) => a - b)
        out[y * TILE_SIZE + x] = neighbors[neighbors.length >> 1]
      }
    }
  }
  return out
}

let decodeCtx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null

function getDecodeCtx() {
  if (!decodeCtx) {
    if (typeof OffscreenCanvas !== 'undefined') {
      decodeCtx = new OffscreenCanvas(TILE_SIZE, TILE_SIZE).getContext('2d', {
        willReadFrequently: true,
      }) as OffscreenCanvasRenderingContext2D
    } else {
      const canvas = document.createElement('canvas')
      canvas.width = TILE_SIZE
      canvas.height = TILE_SIZE
      decodeCtx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
    }
  }
  return decodeCtx
}

async function fetchAndDecodeTile(z: number, x: number, y: number): Promise<Float32Array | null> {
  const url = TERRARIUM_URL.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`tile ${z}/${x}/${y}: HTTP ${res.status}`)
    const bitmap = await createImageBitmap(await res.blob())
    const ctx = getDecodeCtx()
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE)
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const imageData = ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE)
    return despikeTile(decodeTerrarium(imageData.data))
  } catch {
    return null
  }
}

function getTile(z: number, x: number, y: number): Promise<Float32Array | null> {
  const key = `${z}/${x}/${y}`
  const cached = tileCache.get(key)
  if (cached !== undefined) {
    // Failed tiles are cached as null; retry after a cool-down.
    if (cached !== null || Date.now() - (failedAt.get(key) ?? 0) < FAIL_RETRY_MS) {
      return Promise.resolve(cached)
    }
    tileCache.delete(key)
  }
  const pending = inFlight.get(key)
  if (pending) return pending
  const promise = fetchAndDecodeTile(z, x, y).then((tile) => {
    if (tile === null) failedAt.set(key, Date.now())
    tileCache.set(key, tile)
    inFlight.delete(key)
    return tile
  })
  inFlight.set(key, promise)
  return promise
}

/**
 * Datum-bias correction.
 *
 * The terrarium composite switches sources at z11: over Iceland (and possibly
 * elsewhere) the high-zoom source carries ellipsoidal heights, sitting ~70-85 m
 * above sea level (verified against ASTER). The z10-and-below source has the
 * correct vertical datum. We estimate the offset per 16x16-pixel block of each
 * z12 tile as the median difference against the upsampled z10 ancestor, treat
 * it as real only above a threshold (legit terrain detail stays well below it),
 * and subtract it from all z>=11 samples.
 */
const BIAS_Z = 12
const BIAS_REF_Z = 10
const BIAS_BLOCK_PX = 16
const BIAS_GRID = TILE_SIZE / BIAS_BLOCK_PX // 16x16 blocks
const BIAS_MIN_M = 45
/** Max plausible deviation of the high-zoom source from the clean coarse source. */
const SPIKE_GUARD_M = 200

/** Pure: per-block median of (hi - ref), zeroed below the threshold. Exported for tests. */
export function computeBiasGrid(hi: Float32Array, refUpsampled: Float32Array): Float32Array {
  const grid = new Float32Array(BIAS_GRID * BIAS_GRID)
  const block = new Float32Array(BIAS_BLOCK_PX * BIAS_BLOCK_PX)
  for (let by = 0; by < BIAS_GRID; by++) {
    for (let bx = 0; bx < BIAS_GRID; bx++) {
      let k = 0
      for (let iy = 0; iy < BIAS_BLOCK_PX; iy++) {
        const row = (by * BIAS_BLOCK_PX + iy) * TILE_SIZE + bx * BIAS_BLOCK_PX
        for (let ix = 0; ix < BIAS_BLOCK_PX; ix++) {
          block[k++] = hi[row + ix] - refUpsampled[row + ix]
        }
      }
      const sorted = block.slice().sort()
      const median = sorted[sorted.length >> 1]
      grid[by * BIAS_GRID + bx] = Math.abs(median) >= BIAS_MIN_M ? median : 0
    }
  }
  return grid
}

const biasCache = new LruCache<Float32Array | null>(256)
const biasInFlight = new Map<string, Promise<Float32Array | null>>()

async function buildBiasGrid(tx: number, ty: number): Promise<Float32Array | null> {
  const f = 2 ** (BIAS_Z - BIAS_REF_Z)
  const [hi, ref] = await Promise.all([
    getTile(BIAS_Z, tx, ty),
    getTile(BIAS_REF_Z, Math.floor(tx / f), Math.floor(ty / f)),
  ])
  if (!hi || !ref) return null
  // Nearest-neighbour upsample of the ref sub-region covering this z12 tile.
  const sub = TILE_SIZE / f
  const ox = (tx % f) * sub
  const oy = (ty % f) * sub
  const refUp = new Float32Array(TILE_SIZE * TILE_SIZE)
  for (let y = 0; y < TILE_SIZE; y++) {
    const ry = (oy + Math.floor(y / f)) * TILE_SIZE
    const rowOut = y * TILE_SIZE
    for (let x = 0; x < TILE_SIZE; x++) {
      refUp[rowOut + x] = ref[ry + ox + Math.floor(x / f)]
    }
  }
  return computeBiasGrid(hi, refUp)
}

function getBiasGrid(tx: number, ty: number): Promise<Float32Array | null> {
  const key = `${tx}/${ty}`
  const cached = biasCache.get(key)
  if (cached !== undefined) return Promise.resolve(cached)
  const pending = biasInFlight.get(key)
  if (pending) return pending
  const promise = buildBiasGrid(tx, ty).then((grid) => {
    biasCache.set(key, grid)
    biasInFlight.delete(key)
    return grid
  })
  biasInFlight.set(key, promise)
  return promise
}

/** Bilinear sample from a decoded tile at local pixel coords (pixel-center convention). */
function sampleTile(tile: Float32Array, lx: number, ly: number): number {
  const x0f = Math.floor(lx)
  const y0f = Math.floor(ly)
  const fx = lx - x0f
  const fy = ly - y0f
  // Neighbors falling across a tile edge clamp to the edge pixel.
  const x0 = Math.max(0, Math.min(TILE_SIZE - 1, x0f))
  const x1 = Math.max(0, Math.min(TILE_SIZE - 1, x0f + 1))
  const y0 = Math.max(0, Math.min(TILE_SIZE - 1, y0f))
  const y1 = Math.max(0, Math.min(TILE_SIZE - 1, y0f + 1))
  const top = tile[y0 * TILE_SIZE + x0] * (1 - fx) + tile[y0 * TILE_SIZE + x1] * fx
  const bot = tile[y1 * TILE_SIZE + x0] * (1 - fx) + tile[y1 * TILE_SIZE + x1] * fx
  return top * (1 - fy) + bot * fy
}

export const terrariumProvider: ElevationProvider = {
  id: 'terrarium',

  covers(): boolean {
    return true
  },

  async sampleMany(points: LatLon[], zoomHint: number): Promise<Float64Array> {
    const z = Math.max(1, Math.min(TERRARIUM_MAX_ZOOM, Math.round(zoomHint)))
    const maxTile = 2 ** z - 1
    const applyBias = z > BIAS_REF_Z
    const metas = points.map((p) => {
      const { px, py } = lonLatToGlobalPx(p.lon, p.lat, z)
      const tx = Math.max(0, Math.min(maxTile, Math.floor(px / TILE_SIZE)))
      const ty = Math.max(0, Math.min(maxTile, Math.floor(py / TILE_SIZE)))
      // Position within the z12 bias grid for this point.
      const p12 = lonLatToGlobalPx(p.lon, p.lat, BIAS_Z)
      const tx12 = Math.floor(p12.px / TILE_SIZE)
      const ty12 = Math.floor(p12.py / TILE_SIZE)
      const blockIdx =
        Math.floor((p12.py - ty12 * TILE_SIZE) / BIAS_BLOCK_PX) * BIAS_GRID +
        Math.floor((p12.px - tx12 * TILE_SIZE) / BIAS_BLOCK_PX)
      // Position in the clean reference zoom, for garbage rejection.
      const pRef = lonLatToGlobalPx(p.lon, p.lat, BIAS_REF_Z)
      const txRef = Math.floor(pRef.px / TILE_SIZE)
      const tyRef = Math.floor(pRef.py / TILE_SIZE)
      return { px, py, tx, ty, tx12, ty12, blockIdx, pRef, txRef, tyRef }
    })

    const needed = new Map<string, Promise<Float32Array | null>>()
    const neededBias = new Map<string, Promise<Float32Array | null>>()
    for (const m of metas) {
      const key = `${z}/${m.tx}/${m.ty}`
      if (!needed.has(key)) needed.set(key, getTile(z, m.tx, m.ty))
      if (applyBias) {
        const biasKey = `${m.tx12}/${m.ty12}`
        if (!neededBias.has(biasKey)) neededBias.set(biasKey, getBiasGrid(m.tx12, m.ty12))
        const refKey = `${BIAS_REF_Z}/${m.txRef}/${m.tyRef}`
        if (!needed.has(refKey)) needed.set(refKey, getTile(BIAS_REF_Z, m.txRef, m.tyRef))
      }
    }
    const tiles = new Map<string, Float32Array | null>()
    const biasGrids = new Map<string, Float32Array | null>()
    await Promise.all([
      ...[...needed.entries()].map(async ([key, promise]) => {
        tiles.set(key, await promise)
      }),
      ...[...neededBias.entries()].map(async ([key, promise]) => {
        biasGrids.set(key, await promise)
      }),
    ])

    const out = new Float64Array(points.length)
    for (let i = 0; i < metas.length; i++) {
      const m = metas[i]
      const tile = tiles.get(`${z}/${m.tx}/${m.ty}`)
      if (!tile) {
        out[i] = NaN
        continue
      }
      const lx = m.px - m.tx * TILE_SIZE - 0.5
      const ly = m.py - m.ty * TILE_SIZE - 0.5
      const bias = applyBias ? (biasGrids.get(`${m.tx12}/${m.ty12}`)?.[m.blockIdx] ?? 0) : 0
      // Terrarium includes ocean bathymetry; RF sees the water surface, so
      // clamp to sea level. (Sacrifices rare below-sea-level land.)
      let v = Math.max(0, sampleTile(tile, lx, ly) - bias)
      if (applyBias) {
        // Garbage rejection: the z11+ source contains multi-pixel garbage blobs
        // (observed 200-650 m over water). Real terrain differs from the clean
        // coarse source by at most ~100 m (resolution sharpening); anything
        // further off is corrupt — snap to the clean value.
        const refTile = tiles.get(`${BIAS_REF_Z}/${m.txRef}/${m.tyRef}`)
        if (refTile) {
          const rawRef = sampleTile(
            refTile,
            m.pRef.px - m.txRef * TILE_SIZE - 0.5,
            m.pRef.py - m.tyRef * TILE_SIZE - 0.5,
          )
          if (rawRef < -1) {
            // The trusted source shows bathymetry: this is open water, and the
            // RF-relevant surface is sea level. Kills the broken source's edge
            // ramps and fill values over water.
            v = 0
          } else if (Math.abs(v - Math.max(0, rawRef)) > SPIKE_GUARD_M) {
            v = Math.max(0, rawRef)
          }
        }
      }
      out[i] = v
    }
    return out
  },
}
