import type { Settings } from './types'

export const EARTH_RADIUS_M = 6_371_000
export const SPEED_OF_LIGHT = 299_792_458

export const TERRARIUM_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
export const TERRARIUM_MAX_ZOOM = 15
/** Upper bound on distinct tiles fetched along a single link profile. */
export const MAX_TILES_PER_LINK = 24

export const SAMPLE_SPACING_M = 30
export const MIN_SAMPLES = 64
export const MAX_SAMPLES = 1200

export const BASEMAP_STYLES: Record<Settings['basemap'], string> = {
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  positron: 'https://tiles.openfreemap.org/styles/positron',
}

export const FREQUENCY_PRESETS_MHZ = [433, 868, 915]

export const DEFAULT_SETTINGS: Settings = {
  frequencyMHz: 868,
  kFactor: 4 / 3,
  fresnelClearFrac: 0.6,
  defaultRepeaterHeightM: 6,
  defaultClientHeightM: 2,
  maxAutoLinkKm: 60,
  basemap: 'liberty',
  hillshade: true,
  liveNodesEnabled: false,
  liveShowRepeaters: true,
  liveShowRooms: true,
  liveShowCompanions: true,
}

export const LINK_COLORS = {
  clear: '#22c55e',
  marginal: '#eab308',
  blocked: '#ef4444',
  computing: '#94a3b8',
} as const

export const NODE_COLORS = {
  repeater: '#38bdf8',
  client: '#e879f9',
} as const

export const LIVE_COLORS = {
  repeater: '#f59e0b',
  room: '#f59e0b',
  companion: '#94a3b8',
} as const

/** Live nodes not seen within this window render dimmed. */
export const LIVE_STALE_MS = 24 * 60 * 60 * 1000

export const MAP_START = {
  center: [-72.54866987078748, 42.117044862275264] as [number, number],
  zoom: 5,
}
