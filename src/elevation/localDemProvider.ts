import { fromBlob } from 'geotiff'
import type { GeoTIFFImage, TypedArray } from 'geotiff'
import proj4 from 'proj4'
import type { ElevationProvider } from './ElevationProvider'
import type { LatLon } from '../types'

/**
 * User-loaded GeoTIFF DEM (e.g. ÍslandsDEM from Landmælingar Íslands).
 * Read locally from a File via range reads — never uploaded anywhere.
 */

const PROJ_DEFS: Record<number, string> = {
  // ISN93 / Lambert 1993 (ÍslandsDEM v0/v1 downloads)
  3057: '+proj=lcc +lat_0=65 +lon_0=-19 +lat_1=64.25 +lat_2=65.75 +x_0=500000 +y_0=500000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
  // ISN2016 / Lambert 2016
  8088: '+proj=lcc +lat_0=65 +lon_0=-19 +lat_1=64.25 +lat_2=65.75 +x_0=2700000 +y_0=300000 +ellps=GRS80 +units=m +no_defs',
  3857: '+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +no_defs',
}

/** Read window per chunk of consecutive path samples; keeps windows small. */
const CHUNK_SIZE = 64
const MAX_WINDOW_PX = 8_000_000

class LocalDemProvider implements ElevationProvider {
  id = 'local-dem'
  fileName = ''
  isLoaded = false

  private image: GeoTIFFImage | null = null
  private bbox: [number, number, number, number] = [0, 0, 0, 0]
  private originX = 0
  private originY = 0
  private resX = 1
  private resY = -1
  private width = 0
  private height = 0
  private noData: number | null = null
  /** WGS84 lon/lat -> raster CRS, or null when the raster is already in degrees. */
  private toRasterCrs: proj4.Converter | null = null

  async load(file: File): Promise<{ epsg: number | null; bboxWgs84: [number, number, number, number] }> {
    const tiff = await fromBlob(file)
    const image = await tiff.getImage()
    // geotiff v3 exposes geo keys via getGeoKeys(); older versions had a property.
    const withKeys = image as unknown as {
      getGeoKeys?: () => Record<string, number | undefined> | null
      geoKeys?: Record<string, number | undefined>
    }
    const geoKeys = withKeys.getGeoKeys?.() ?? withKeys.geoKeys ?? {}
    let epsg: number | null =
      geoKeys.ProjectedCSTypeGeoKey ?? geoKeys.GeographicTypeGeoKey ?? null

    const rawBbox = image.getBoundingBox()
    const looksProjected = Math.max(...rawBbox.map((v) => Math.abs(v))) > 360
    if (epsg === null && looksProjected) {
      // Missing geo keys but meter-scale coordinates: assume ISN93, the CRS of
      // the ÍslandsDEM downloads this feature targets.
      epsg = 3057
    }

    let converter: proj4.Converter | null = null
    if (epsg === 4326 || epsg === null) {
      converter = null // geographic (or unknown small-range) coordinates: treat as degrees
    } else {
      const def = PROJ_DEFS[epsg]
      if (!def) {
        throw new Error(
          `Unsupported projection EPSG:${epsg}. Supported: ISN93 (3057), ISN2016 (8088), web mercator (3857), WGS84 (4326).`,
        )
      }
      converter = proj4('WGS84', def)
    }

    const [originX, originY] = image.getOrigin()
    const [resX, resY] = image.getResolution()
    this.image = image
    this.originX = originX
    this.originY = originY
    this.resX = resX
    this.resY = resY
    this.width = image.getWidth()
    this.height = image.getHeight()
    this.bbox = image.getBoundingBox() as [number, number, number, number]
    const gdalNoData = image.getGDALNoData()
    this.noData = gdalNoData === null ? null : Number(gdalNoData)
    this.toRasterCrs = converter
    this.fileName = file.name
    this.isLoaded = true

    // Report WGS84 bounds so the UI can sanity-check coverage.
    const corners: [number, number][] = converter
      ? [
          converter.inverse([this.bbox[0], this.bbox[1]]) as [number, number],
          converter.inverse([this.bbox[2], this.bbox[3]]) as [number, number],
        ]
      : [
          [this.bbox[0], this.bbox[1]],
          [this.bbox[2], this.bbox[3]],
        ]
    return {
      epsg,
      bboxWgs84: [corners[0][0], corners[0][1], corners[1][0], corners[1][1]],
    }
  }

  unload(): void {
    this.image = null
    this.isLoaded = false
    this.fileName = ''
  }

  private project(p: LatLon): [number, number] {
    return this.toRasterCrs
      ? (this.toRasterCrs.forward([p.lon, p.lat]) as [number, number])
      : [p.lon, p.lat]
  }

  covers(lat: number, lon: number): boolean {
    if (!this.isLoaded) return false
    const [x, y] = this.project({ lat, lon })
    return x >= this.bbox[0] && x <= this.bbox[2] && y >= this.bbox[1] && y <= this.bbox[3]
  }

  async sampleMany(points: LatLon[]): Promise<Float64Array> {
    const out = new Float64Array(points.length).fill(NaN)
    if (!this.image) return out

    for (let start = 0; start < points.length; start += CHUNK_SIZE) {
      const chunk = points.slice(start, start + CHUNK_SIZE)
      // Fractional pixel coords, pixel-center convention.
      const pix = chunk.map((p) => {
        const [x, y] = this.project(p)
        return { cx: (x - this.originX) / this.resX - 0.5, cy: (y - this.originY) / this.resY - 0.5 }
      })
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const p of pix) {
        minX = Math.min(minX, p.cx)
        minY = Math.min(minY, p.cy)
        maxX = Math.max(maxX, p.cx)
        maxY = Math.max(maxY, p.cy)
      }
      const wx0 = Math.max(0, Math.floor(minX))
      const wy0 = Math.max(0, Math.floor(minY))
      const wx1 = Math.min(this.width, Math.ceil(maxX) + 2)
      const wy1 = Math.min(this.height, Math.ceil(maxY) + 2)
      const w = wx1 - wx0
      const h = wy1 - wy0
      if (w <= 0 || h <= 0 || w * h > MAX_WINDOW_PX) continue

      let raster: TypedArray
      try {
        const res = await this.image.readRasters({
          window: [wx0, wy0, wx1, wy1],
          samples: [0],
          interleave: true,
        })
        raster = res as unknown as TypedArray
      } catch {
        continue
      }

      for (let i = 0; i < chunk.length; i++) {
        const lx = pix[i].cx - wx0
        const ly = pix[i].cy - wy0
        const x0 = Math.max(0, Math.min(w - 1, Math.floor(lx)))
        const x1 = Math.max(0, Math.min(w - 1, Math.floor(lx) + 1))
        const y0 = Math.max(0, Math.min(h - 1, Math.floor(ly)))
        const y1 = Math.max(0, Math.min(h - 1, Math.floor(ly) + 1))
        const fx = Math.max(0, Math.min(1, lx - Math.floor(lx)))
        const fy = Math.max(0, Math.min(1, ly - Math.floor(ly)))
        const v00 = raster[y0 * w + x0]
        const v10 = raster[y0 * w + x1]
        const v01 = raster[y1 * w + x0]
        const v11 = raster[y1 * w + x1]
        if (!this.valid(v00) || !this.valid(v10) || !this.valid(v01) || !this.valid(v11)) continue
        const top = v00 * (1 - fx) + v10 * fx
        const bot = v01 * (1 - fx) + v11 * fx
        out[start + i] = top * (1 - fy) + bot * fy
      }
    }
    return out
  }

  private valid(v: number): boolean {
    if (!Number.isFinite(v)) return false
    if (this.noData !== null && v === this.noData) return false
    return v > -1000 && v < 10000
  }
}

export const localDemProvider = new LocalDemProvider()
