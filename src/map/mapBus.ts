import type maplibregl from 'maplibre-gl'

/** Lets UI components reach the single live map instance (fly-to etc.). */
let map: maplibregl.Map | null = null

export function setMapInstance(m: maplibregl.Map | null): void {
  map = m
}

export function getMapInstance(): maplibregl.Map | null {
  return map
}

export function flyTo(lon: number, lat: number, zoom = 13): void {
  map?.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), zoom) })
}
