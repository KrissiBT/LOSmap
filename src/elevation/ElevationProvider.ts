import type { LatLon } from '../types'

export interface ElevationProvider {
  id: string
  /** Whether this provider has data at the given location. */
  covers(lat: number, lon: number): boolean
  /**
   * Elevation in meters ASL for each point, NaN where no data is available.
   * zoomHint is the web-mercator zoom the caller considers appropriate for
   * the sampling density; providers with fixed-resolution data may ignore it.
   */
  sampleMany(points: LatLon[], zoomHint: number): Promise<Float64Array>
}

/**
 * Ordered chain of providers. Each point is answered by the first provider
 * that covers it and returns a finite value; NaN falls through to the next.
 */
export class CompositeProvider implements ElevationProvider {
  id = 'composite'
  private providers: ElevationProvider[] = []

  setProviders(providers: ElevationProvider[]): void {
    this.providers = providers
  }

  covers(): boolean {
    return true
  }

  async sampleMany(points: LatLon[], zoomHint: number): Promise<Float64Array> {
    const out = new Float64Array(points.length).fill(NaN)
    for (const provider of this.providers) {
      const indices: number[] = []
      for (let i = 0; i < points.length; i++) {
        if (Number.isNaN(out[i]) && provider.covers(points[i].lat, points[i].lon)) {
          indices.push(i)
        }
      }
      if (indices.length === 0) continue
      const sub = await provider.sampleMany(
        indices.map((i) => points[i]),
        zoomHint,
      )
      indices.forEach((globalIdx, subIdx) => {
        if (Number.isFinite(sub[subIdx])) out[globalIdx] = sub[subIdx]
      })
    }
    return out
  }
}

/** The app-wide elevation source. Providers are registered in elevation/index.ts. */
export const elevationService = new CompositeProvider()
