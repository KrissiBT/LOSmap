import type maplibregl from 'maplibre-gl'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import { styleReady } from './overlays'

export function updateCursor(map: maplibregl.Map): void {
  const { mode } = useUiStore.getState()
  map.getCanvas().style.cursor = mode === 'select' ? '' : 'crosshair'
}

export function attachInteractions(map: maplibregl.Map): void {
  let draggingId: string | null = null
  let dragged = false
  let suppressClick = false

  map.on('mousedown', 'nodes-hit', (e) => {
    if (useUiStore.getState().mode !== 'select') return
    const feature = e.features?.[0]
    if (!feature) return
    e.preventDefault() // keep the map from panning while dragging a node
    draggingId = String(feature.properties?.id)
    dragged = false
    map.getCanvas().style.cursor = 'grabbing'
  })

  map.on('mousemove', (e) => {
    if (!draggingId) return
    dragged = true
    usePlanStore.getState().updateNode(draggingId, {
      lat: e.lngLat.lat,
      lon: e.lngLat.wrap().lng,
    })
  })

  map.on('mouseup', () => {
    if (!draggingId) return
    if (dragged) suppressClick = true
    draggingId = null
    updateCursor(map)
  })

  map.on('click', (e) => {
    if (suppressClick) {
      suppressClick = false
      return
    }
    const ui = useUiStore.getState()

    if (ui.mode === 'add-repeater' || ui.mode === 'add-client') {
      const kind = ui.mode === 'add-repeater' ? 'repeater' : 'client'
      const node = usePlanStore.getState().addNode(kind, e.lngLat.lat, e.lngLat.wrap().lng)
      ui.selectNode(node.id)
      return
    }

    if (!styleReady(map)) return
    const layers = ['nodes-hit', 'live-hit', 'links-hit'].filter((l) => map.getLayer(l))
    const features = layers.length ? map.queryRenderedFeatures(e.point, { layers }) : []
    const nodeFeature = features.find((f) => f.layer.id === 'nodes-hit')
    if (nodeFeature) {
      ui.selectNode(String(nodeFeature.properties?.id))
      return
    }
    const liveFeature = features.find((f) => f.layer.id === 'live-hit')
    if (liveFeature) {
      ui.selectLive(String(liveFeature.properties?.key))
      return
    }
    const linkFeature = features.find((f) => f.layer.id === 'links-hit')
    if (linkFeature) {
      ui.selectLink(String(linkFeature.properties?.key))
      return
    }
    if (ui.selectedNodeId) ui.selectNode(null)
    if (ui.selectedLinkKey) ui.selectLink(null)
    if (ui.selectedLiveKey) ui.selectLive(null)
  })

  for (const layer of ['nodes-hit', 'live-hit', 'links-hit']) {
    map.on('mouseenter', layer, () => {
      if (useUiStore.getState().mode === 'select' && !draggingId) {
        map.getCanvas().style.cursor = 'pointer'
      }
    })
    map.on('mouseleave', layer, () => {
      if (!draggingId) updateCursor(map)
    })
  }
}
