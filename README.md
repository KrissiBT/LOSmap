# LOSmap

A modern, fully client-side planning tool for [MeshCore](https://meshcore.co.uk/) LoRa mesh
networks. Place repeater nodes on a real map, get RF-aware line-of-sight analysis between
them, inspect elevation cut-through profiles, and test client coverage — all in the browser,
no backend, no API keys.

![status](https://img.shields.io/badge/status-v1-blue)

## Features

- **Real terrain everywhere** — elevation streamed from the free AWS Terrain Tiles
  (Mapzen terrarium encoding), with optional hillshade relief on the map.
- **Fast multi-node placement** — press `R` and click repeatedly to drop repeaters,
  `C` for client testers. Placement mode stays active; drag nodes to move them.
- **RF-aware LOS, not just visual LOS** — terrain profile + effective earth curvature
  (k = 4/3 refraction, configurable) + first Fresnel zone at your frequency
  (433 / 868 / 915 MHz presets), with per-node antenna heights AGL.
  Links classify as **clear** (green), **marginal** (yellow — ray clears but the Fresnel
  zone is intruded), or **blocked** (red).
- **Cut-through profile view** — click any link line for an elevation profile with the
  curved-earth terrain, direct ray, Fresnel ellipse, clearance threshold, and the
  obstruction pinpointed on both the chart and the map. Distance, bearings, endpoint
  elevations and worst Fresnel clearance shown alongside.
- **Client tester** — place a companion/client node and instantly see which repeaters
  it has line of sight to, with per-repeater distance, bearing and clearance.
- **High-resolution local DEM** — load a GeoTIFF (e.g. Iceland's ÍslandsDEM, see below)
  and it takes priority over the global data wherever it has coverage.
- **Live Iceland mesh nodes** — toggle the real nodes tracked by
  [mc.flatuslifir.is](https://mc.flatuslifir.is) (amber markers, per-role visibility for
  repeaters / room servers / companions). Click one for details (last seen, battery,
  usefulness grade) and add it to your plan with one click to include it in LOS analysis.
  In dev this uses a Vite proxy; the deployed site serves a `live-nodes.json` snapshot
  refreshed every 30 minutes by the deploy workflow (the tracker sends no CORS headers,
  so browsers cannot query it directly).
- **Plans persist** — autosaved to localStorage, exportable/importable as JSON.

## Development

```bash
npm install
npm run dev        # http://localhost:5173/LOSmap/
npm test           # vitest unit tests (LOS math, geodesy, decoding, plan validation)
npm run build      # production build to dist/
```

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `V` | Select / move mode |
| `R` | Add repeaters (sticky — every map click places one) |
| `C` | Add client testers (sticky) |
| `Esc` | Deselect / back to select mode |
| `Del` | Delete selected node |

## High-resolution Iceland elevation (ÍslandsDEM)

The global terrain data is ~25–30 m resolution over Iceland (EU-DEM). For serious planning
you can load the national DEM locally — it is never uploaded anywhere; the app reads the
file directly in your browser:

1. Download a GeoTIFF from Landmælingar Íslands — e.g.
   `IslandsDEMv1.0_10x10m_isn93_zmasl.tif` from
   [ftp.lmi.is/gisdata/raster/](https://ftp.lmi.is/gisdata/raster/)
   (2 m tiles are available through [atlas.lmi.is](https://atlas.lmi.is)).
2. In LOSmap: **Settings → Load local DEM (GeoTIFF)**.
3. Links recompute automatically using the high-res data where it has coverage.

Supported projections: ISN93 (EPSG:3057), ISN2016 (EPSG:8088), web mercator, WGS84.
Tip: clip / convert to a Cloud-Optimized GeoTIFF for snappier reads:
`gdal_translate -of COG input.tif output_cog.tif`.

## How the LOS model works

For each link the terrain is sampled along the great circle (~30 m spacing, 64–1200
samples). The direct ray runs antenna-to-antenna; terrain is raised by the effective
earth bulge `d1·d2 / (2·k·R)` and compared against the first Fresnel zone radius
`√(λ·d1·d2 / d)`. A link is *clear* when the worst-case clearance is at least the
configured fraction (default 60%) of the first Fresnel radius — the usual rule of thumb
for a link that performs close to free-space. Ocean bathymetry in the source data is
clamped to sea level.

The high-zoom terrain source is broken over most of Iceland: ~70–85 m vertical datum
offset (ellipsoidal heights), multi-pixel garbage blobs (200–650 m phantom hills over
water), and edge ramps where it hands off to clean data. LOSmap repairs all three by
cross-checking against the correctly-referenced low-zoom source: the datum offset is
measured per ~270 m block and subtracted, values that disagree with the clean source by
>200 m snap to it, and anywhere the clean source shows bathymetry the surface is taken
as sea level. Verified against ASTER within a few meters. For survey-grade accuracy in
Iceland load the local ÍslandsDEM (below) — it then takes priority on land, with these
repaired global values covering water and anything outside its footprint.

This is a line-of-sight/Fresnel tool, not a full propagation model (no ITM/Longley-Rice,
no diffraction loss estimates) — ideal for siting repeaters on terrain, not for
predicting exact RSSI.

## Data sources & credits

- Basemap: [OpenFreeMap](https://openfreemap.org/) (© OpenStreetMap contributors)
- Elevation: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen
  terrarium; SRTM, EU-DEM and others)
- Optional: ÍslandsDEM © Landmælingar Íslands
