import maplibregl from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import { BASEMAP_STYLES, MAP_START } from '../constants'
import { useLinkStore } from '../store/useLinkStore'
import { useLiveStore } from '../store/useLiveStore'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import { attachInteractions, updateCursor } from './interactions'
import { setMapInstance } from './mapBus'
import { applyHillshade, ensureOverlays, syncLinks, syncLive, syncNodes } from './overlays'

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = new maplibregl.Map({
      container,
      style: BASEMAP_STYLES[usePlanStore.getState().settings.basemap],
      center: MAP_START.center,
      zoom: MAP_START.zoom,
      attributionControl: { compact: true },
    })
    setMapInstance(map)
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120 }), 'bottom-left')

    map.on('style.load', () => {
      ensureOverlays(map)
      applyHillshade(map)
      syncNodes(map)
      syncLinks(map)
      syncLive(map)
    })

    attachInteractions(map)
    updateCursor(map)

    const unsubs = [
      usePlanStore.subscribe(
        (s) => s.nodes,
        () => {
          syncNodes(map)
          syncLinks(map)
        },
      ),
      usePlanStore.subscribe(
        (s) => s.settings.basemap,
        (basemap) => map.setStyle(BASEMAP_STYLES[basemap]),
      ),
      usePlanStore.subscribe(
        (s) => s.settings.hillshade,
        () => applyHillshade(map),
      ),
      useLinkStore.subscribe(() => syncLinks(map)),
      useLiveStore.subscribe(() => syncLive(map)),
      usePlanStore.subscribe(
        (s) =>
          `${s.settings.liveNodesEnabled}|${s.settings.liveShowRepeaters}|${s.settings.liveShowRooms}|${s.settings.liveShowCompanions}`,
        () => syncLive(map),
      ),
      useUiStore.subscribe(
        (s) => s.selectedNodeId,
        () => syncNodes(map),
      ),
      useUiStore.subscribe(
        (s) => s.selectedLinkKey,
        () => syncLinks(map),
      ),
      useUiStore.subscribe(
        (s) => s.selectedLiveKey,
        () => syncLive(map),
      ),
      useUiStore.subscribe(
        (s) => s.mode,
        () => updateCursor(map),
      ),
    ]

    return () => {
      unsubs.forEach((u) => u())
      setMapInstance(null)
      map.remove()
    }
  }, [])

  return <div ref={containerRef} className="map-container" />
}
