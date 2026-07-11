export type NodeKind = 'repeater' | 'client'

export interface LatLon {
  lat: number
  lon: number
}

export interface PlanNode {
  id: string
  kind: NodeKind
  name: string
  lat: number
  lon: number
  /** Antenna height above ground level, meters. */
  antennaHeightM: number
}

export type LinkStatus = 'clear' | 'marginal' | 'blocked'

export interface ProfilePoint {
  /** Distance along the path from node A, meters. */
  distM: number
  lat: number
  lon: number
  /** Terrain elevation, meters ASL (no curvature applied). */
  terrainM: number
}

export interface Obstruction {
  distAlongM: number
  lat: number
  lon: number
  terrainM: number
}

export interface LinkResult {
  /** Stable pair key: sorted ids joined with '|'. */
  key: string
  aId: string
  bId: string
  /** Full input signature (positions + heights + RF settings) for staleness detection. */
  sig: string
  /** Positions-only signature, used to reuse the terrain profile. */
  posKey: string
  status: LinkStatus
  distanceM: number
  bearingAB: number
  bearingBA: number
  groundElevA: number
  groundElevB: number
  /** Worst (clearance / first-Fresnel-radius) along the path. <=0 means the direct ray is blocked. */
  minClearanceFrac: number
  obstruction: Obstruction | null
  profile: ProfilePoint[]
  /** True if some elevation samples were missing and treated as 0 m. */
  dataGaps: boolean
}

export interface Settings {
  frequencyMHz: number
  /** Effective earth radius factor (4/3 = standard atmospheric refraction). */
  kFactor: number
  /** Fraction of the first Fresnel zone that must be clear for a "clear" link. */
  fresnelClearFrac: number
  defaultRepeaterHeightM: number
  defaultClientHeightM: number
  /** Repeater pairs (and client links) farther apart than this are not analyzed. */
  maxAutoLinkKm: number
  basemap: 'liberty' | 'positron'
  hillshade: boolean
  /** Live mesh nodes from the community tracker. */
  liveNodesEnabled: boolean
  liveShowRepeaters: boolean
  liveShowRooms: boolean
  liveShowCompanions: boolean
}

export interface Plan {
  version: 1
  name: string
  nodes: PlanNode[]
  settings: Settings
}

export function pairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`
}
