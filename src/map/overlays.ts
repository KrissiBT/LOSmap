import type { Feature, FeatureCollection } from 'geojson'
import maplibregl from 'maplibre-gl'
import type { ExpressionSpecification, GeoJSONSource } from 'maplibre-gl'
import {
  LINK_COLORS,
  LIVE_COLORS,
  LIVE_STALE_MS,
  NODE_COLORS,
  TERRARIUM_MAX_ZOOM,
  TERRARIUM_URL,
} from '../constants'
import { cleanLiveName, type LiveRole } from '../live/liveNodes'
import { linkSig, useLinkStore } from '../store/useLinkStore'
import { useLiveStore } from '../store/useLiveStore'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import type { NodeKind, PlanNode } from '../types'

export const NODES_SOURCE = 'losmap-nodes'
export const LINKS_SOURCE = 'losmap-links'
export const OBSTRUCTION_SOURCE = 'losmap-obstruction'
export const LIVE_SOURCE = 'losmap-live'
const DEM_SOURCE = 'losmap-terrain-dem'
const HILLSHADE_LAYER = 'losmap-hillshade'

function makeNodeIcon(kind: NodeKind): ImageData {
  const size = 56 // 28 px at pixelRatio 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const c = size / 2
  ctx.lineWidth = 5
  ctx.strokeStyle = '#ffffff'
  ctx.fillStyle = NODE_COLORS[kind]
  if (kind === 'repeater') {
    ctx.beginPath()
    ctx.arc(c, c, 19, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#0b1220'
    ctx.beginPath()
    ctx.arc(c, c, 6, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.moveTo(c, c - 21)
    ctx.lineTo(c + 21, c)
    ctx.lineTo(c, c + 21)
    ctx.lineTo(c - 21, c)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  return ctx.getImageData(0, 0, size, size)
}

/** True once the map has a style object; guards syncs that run before style load. */
export function styleReady(map: maplibregl.Map): boolean {
  return Boolean((map as unknown as { style?: unknown }).style)
}

/** Hollow/outlined markers so live tracker nodes read differently from planned ones. */
function makeLiveIcon(role: LiveRole): ImageData {
  const size = 48 // 24 px at pixelRatio 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const c = size / 2
  ctx.lineWidth = 5
  ctx.strokeStyle = LIVE_COLORS[role]
  ctx.fillStyle = 'rgba(11, 18, 32, 0.85)'
  if (role === 'repeater') {
    ctx.beginPath()
    ctx.arc(c, c, 15, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = LIVE_COLORS[role]
    ctx.beginPath()
    ctx.arc(c, c, 4.5, 0, Math.PI * 2)
    ctx.fill()
  } else if (role === 'room') {
    ctx.beginPath()
    ctx.rect(c - 13, c - 13, 26, 26)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = LIVE_COLORS[role]
    ctx.beginPath()
    ctx.rect(c - 4, c - 4, 8, 8)
    ctx.fill()
  } else {
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(c, c - 13)
    ctx.lineTo(c + 13, c)
    ctx.lineTo(c, c + 13)
    ctx.lineTo(c - 13, c)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  return ctx.getImageData(0, 0, size, size)
}

const statusColor: ExpressionSpecification = [
  'match',
  ['get', 'status'],
  'clear',
  LINK_COLORS.clear,
  'marginal',
  LINK_COLORS.marginal,
  'blocked',
  LINK_COLORS.blocked,
  LINK_COLORS.computing,
]

/** (Re-)adds all app sources/layers/images. Safe to call on every style.load. */
export function ensureOverlays(map: maplibregl.Map): void {
  for (const kind of ['repeater', 'client'] as const) {
    const name = `node-${kind}`
    if (!map.hasImage(name)) map.addImage(name, makeNodeIcon(kind), { pixelRatio: 2 })
  }
  for (const role of ['repeater', 'room', 'companion'] as const) {
    const name = `live-${role}`
    if (!map.hasImage(name)) map.addImage(name, makeLiveIcon(role), { pixelRatio: 2 })
  }

  if (!map.getSource(DEM_SOURCE)) {
    map.addSource(DEM_SOURCE, {
      type: 'raster-dem',
      tiles: [TERRARIUM_URL],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: TERRARIUM_MAX_ZOOM,
      attribution: 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen/AWS</a>',
    })
  }
  if (!map.getLayer(HILLSHADE_LAYER)) {
    // Under the basemap's labels so place names stay readable.
    const firstSymbol = map.getStyle().layers?.find((l) => l.type === 'symbol')?.id
    map.addLayer(
      {
        id: HILLSHADE_LAYER,
        type: 'hillshade',
        source: DEM_SOURCE,
        // The elevation data is too coarse for street-level zooms — coastal
        // artifacts appear — so fade the hillshade out past z12.
        maxzoom: 12,
        paint: { 'hillshade-exaggeration': 0.45 },
      },
      firstSymbol,
    )
  }

  if (!map.getSource(LINKS_SOURCE)) {
    map.addSource(LINKS_SOURCE, { type: 'geojson', data: emptyFC() })
  }
  if (!map.getLayer('links-mesh')) {
    map.addLayer({
      id: 'links-mesh',
      type: 'line',
      source: LINKS_SOURCE,
      filter: ['==', ['get', 'kind'], 'mesh'],
      layout: { 'line-cap': 'round' },
      paint: {
        'line-color': statusColor,
        'line-width': ['case', ['get', 'selected'], 4.5, 2.5],
        'line-opacity': 0.9,
      },
    })
  }
  if (!map.getLayer('links-client')) {
    map.addLayer({
      id: 'links-client',
      type: 'line',
      source: LINKS_SOURCE,
      filter: ['==', ['get', 'kind'], 'client'],
      paint: {
        'line-color': statusColor,
        'line-width': ['case', ['get', 'selected'], 4, 2],
        'line-opacity': 0.85,
        'line-dasharray': [2, 1.8],
      },
    })
  }
  if (!map.getLayer('links-hit')) {
    map.addLayer({
      id: 'links-hit',
      type: 'line',
      source: LINKS_SOURCE,
      paint: { 'line-width': 14, 'line-opacity': 0 },
    })
  }

  if (!map.getSource(OBSTRUCTION_SOURCE)) {
    map.addSource(OBSTRUCTION_SOURCE, { type: 'geojson', data: emptyFC() })
  }
  if (!map.getLayer('obstruction-marker')) {
    map.addLayer({
      id: 'obstruction-marker',
      type: 'circle',
      source: OBSTRUCTION_SOURCE,
      paint: {
        'circle-radius': 6,
        'circle-color': LINK_COLORS.blocked,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    })
  }

  if (!map.getSource(LIVE_SOURCE)) {
    map.addSource(LIVE_SOURCE, { type: 'geojson', data: emptyFC() })
  }
  if (!map.getLayer('live-halo')) {
    map.addLayer({
      id: 'live-halo',
      type: 'circle',
      source: LIVE_SOURCE,
      filter: ['==', ['get', 'selected'], true],
      paint: {
        'circle-radius': 15,
        'circle-color': 'rgba(245,158,11,0.18)',
        'circle-stroke-color': LIVE_COLORS.repeater,
        'circle-stroke-width': 1.5,
      },
    })
  }
  if (!map.getLayer('live-hit')) {
    map.addLayer({
      id: 'live-hit',
      type: 'circle',
      source: LIVE_SOURCE,
      paint: { 'circle-radius': 12, 'circle-opacity': 0 },
    })
  }
  if (!map.getLayer('live-icon')) {
    map.addLayer({
      id: 'live-icon',
      type: 'symbol',
      source: LIVE_SOURCE,
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-allow-overlap': true,
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 10.5,
        'text-offset': [0, 1.5],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: {
        'icon-opacity': ['case', ['get', 'stale'], 0.45, 1],
        'text-color': '#d3b475',
        'text-halo-color': '#0b1220',
        'text-halo-width': 1.3,
        'text-opacity': ['case', ['get', 'stale'], 0.5, 0.95],
      },
    })
  }

  if (!map.getSource(NODES_SOURCE)) {
    map.addSource(NODES_SOURCE, { type: 'geojson', data: emptyFC() })
  }
  if (!map.getLayer('nodes-halo')) {
    map.addLayer({
      id: 'nodes-halo',
      type: 'circle',
      source: NODES_SOURCE,
      filter: ['==', ['get', 'selected'], true],
      paint: {
        'circle-radius': 17,
        'circle-color': 'rgba(255,255,255,0.15)',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
      },
    })
  }
  if (!map.getLayer('nodes-hit')) {
    map.addLayer({
      id: 'nodes-hit',
      type: 'circle',
      source: NODES_SOURCE,
      paint: { 'circle-radius': 14, 'circle-opacity': 0 },
    })
  }
  if (!map.getLayer('nodes-icon')) {
    map.addLayer({
      id: 'nodes-icon',
      type: 'symbol',
      source: NODES_SOURCE,
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-allow-overlap': true,
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-offset': [0, 1.6],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: {
        'text-color': '#e2e8f0',
        'text-halo-color': '#0b1220',
        'text-halo-width': 1.4,
      },
    })
  }
}

function emptyFC(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}

export function syncNodes(map: maplibregl.Map): void {
  if (!styleReady(map)) return
  const source = map.getSource(NODES_SOURCE) as GeoJSONSource | undefined
  if (!source) return
  const { nodes } = usePlanStore.getState()
  const { selectedNodeId } = useUiStore.getState()
  source.setData({
    type: 'FeatureCollection',
    features: nodes.map((n) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [n.lon, n.lat] },
      properties: {
        id: n.id,
        name: n.name,
        kind: n.kind,
        icon: `node-${n.kind}`,
        selected: n.id === selectedNodeId,
      },
    })),
  })
}

export function syncLinks(map: maplibregl.Map): void {
  if (!styleReady(map)) return
  const source = map.getSource(LINKS_SOURCE) as GeoJSONSource | undefined
  if (!source) return
  const { nodes, settings } = usePlanStore.getState()
  const { results, pending } = useLinkStore.getState()
  const { selectedLinkKey } = useUiStore.getState()
  const byId = new Map(nodes.map((n) => [n.id, n]))

  const features: Feature[] = []
  const pushLine = (key: string, a: PlanNode, b: PlanNode, status: string) => {
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [a.lon, a.lat],
          [b.lon, b.lat],
        ],
      },
      properties: {
        key,
        status,
        kind: a.kind === 'client' || b.kind === 'client' ? 'client' : 'mesh',
        selected: key === selectedLinkKey,
      },
    })
  }

  for (const result of Object.values(results)) {
    const a = byId.get(result.aId)
    const b = byId.get(result.bId)
    if (!a || !b) continue
    // A result computed for stale inputs renders grey until the recompute lands.
    const fresh = result.sig === linkSig(a, b, settings)
    pushLine(result.key, a, b, fresh ? result.status : 'computing')
  }
  for (const [key, p] of Object.entries(pending)) {
    const a = byId.get(p.aId)
    const b = byId.get(p.bId)
    if (a && b) pushLine(key, a, b, 'computing')
  }
  source.setData({ type: 'FeatureCollection', features })

  const obsSource = map.getSource(OBSTRUCTION_SOURCE) as GeoJSONSource | undefined
  if (obsSource) {
    const selected = selectedLinkKey ? results[selectedLinkKey] : undefined
    obsSource.setData({
      type: 'FeatureCollection',
      features: selected?.obstruction
        ? [
            {
              type: 'Feature',
              geometry: {
                type: 'Point',
                coordinates: [selected.obstruction.lon, selected.obstruction.lat],
              },
              properties: {},
            },
          ]
        : [],
    })
  }
}

export function syncLive(map: maplibregl.Map): void {
  if (!styleReady(map)) return
  const source = map.getSource(LIVE_SOURCE) as GeoJSONSource | undefined
  if (!source) return
  const { settings } = usePlanStore.getState()
  const { nodes } = useLiveStore.getState()
  const { selectedLiveKey } = useUiStore.getState()

  if (!settings.liveNodesEnabled) {
    source.setData(emptyFC())
    return
  }
  const roleVisible = {
    repeater: settings.liveShowRepeaters,
    room: settings.liveShowRooms,
    companion: settings.liveShowCompanions,
  }
  const now = Date.now()
  source.setData({
    type: 'FeatureCollection',
    features: nodes
      .filter((n) => roleVisible[n.role])
      .map((n) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [n.lon, n.lat] },
        properties: {
          key: n.publicKey,
          name: cleanLiveName(n.name),
          role: n.role,
          icon: `live-${n.role}`,
          stale: !n.lastSeen || now - Date.parse(n.lastSeen) > LIVE_STALE_MS,
          selected: n.publicKey === selectedLiveKey,
        },
      })),
  })
}

export function applyHillshade(map: maplibregl.Map): void {
  if (!styleReady(map) || !map.getLayer(HILLSHADE_LAYER)) return
  const { hillshade } = usePlanStore.getState().settings
  map.setLayoutProperty(HILLSHADE_LAYER, 'visibility', hillshade ? 'visible' : 'none')
}
