import { useRef } from 'react'
import { FREQUENCY_PRESETS_MHZ } from '../constants'
import { refreshProviderChain } from '../elevation'
import { localDemProvider } from '../elevation/localDemProvider'
import { cleanLiveName } from '../live/liveNodes'
import { invalidateAllLinks } from '../store/useLinkStore'
import { useLiveStore } from '../store/useLiveStore'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import { formatRelativeTime } from './format'

function LiveNodesSection() {
  const settings = usePlanStore((s) => s.settings)
  const setSettings = usePlanStore((s) => s.setSettings)
  const planNodes = usePlanStore((s) => s.nodes)
  const addNodes = usePlanStore((s) => s.addNodes)
  const live = useLiveStore()

  const roleToggles = [
    { key: 'liveShowRepeaters' as const, label: 'Repeaters' },
    { key: 'liveShowRooms' as const, label: 'Room servers' },
    { key: 'liveShowCompanions' as const, label: 'Companions' },
  ]

  // Visible live nodes not already in the plan at the same spot.
  const posKey = (lat: number, lon: number) => `${lat.toFixed(6)},${lon.toFixed(6)}`
  const existing = new Set(planNodes.map((n) => posKey(n.lat, n.lon)))
  const roleVisible = {
    repeater: settings.liveShowRepeaters,
    room: settings.liveShowRooms,
    companion: settings.liveShowCompanions,
  }
  const importable = live.nodes.filter(
    (n) => roleVisible[n.role] && !existing.has(posKey(n.lat, n.lon)),
  )

  function addAllToPlan() {
    addNodes(
      importable.map((n) => ({
        kind: n.role === 'companion' ? ('client' as const) : ('repeater' as const),
        lat: n.lat,
        lon: n.lon,
        name: cleanLiveName(n.name).slice(0, 40),
      })),
    )
  }

  return (
    <>
      <h3>Live nodes</h3>
      <p className="muted small">
        Nodes running in the US mesh, from{' '}
        <a href="https://map.brkme.sh" target="_blank" rel="noreferrer">
          map.brkme.sh
        </a>
        , and the Iceland mesh, from{' '}
        <a href="https://mc.flatuslifir.is" target="_blank" rel="noreferrer">
          mc.flatuslifir.is
        </a>
        . Click one on the map to inspect it or add it to your plan.
      </p>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={settings.liveNodesEnabled}
          onChange={(e) => {
            setSettings({ liveNodesEnabled: e.target.checked })
            if (e.target.checked) useLiveStore.getState().ensureLoaded()
          }}
        />
        Show live nodes
      </label>
      {settings.liveNodesEnabled && (
        <>
          {roleToggles.map(({ key, label }) => (
            <label key={key} className="checkbox-row indent">
              <input
                type="checkbox"
                checked={settings[key]}
                onChange={(e) => setSettings({ [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          <div className="field-row" style={{ marginTop: 8 }}>
            {live.status === 'loading' && <span className="muted small">Loading…</span>}
            {live.status === 'error' && (
              <span className="small" style={{ color: '#f87171' }}>
                Could not load live nodes ({live.error})
              </span>
            )}
            {live.status === 'ok' && (
              <span className="muted small">
                {live.nodes.length} nodes · updated {formatRelativeTime(live.fetchedAt)}
              </span>
            )}
            <button className="btn" onClick={() => void live.refresh()} disabled={live.status === 'loading'}>
              Refresh
            </button>
          </div>
          {live.status === 'ok' && (
            <>
              <button className="btn" onClick={addAllToPlan} disabled={importable.length === 0}>
                Add all visible to plan ({importable.length})
              </button>
              <p className="muted small">
                Imports every visible live node as an editable planned node (repeaters and
                rooms as repeaters, companions as clients) so they join the LOS analysis —
                prune the ones you don't want from the Nodes list. Already-imported
                positions are skipped.
              </p>
            </>
          )}
        </>
      )}
    </>
  )
}

export default function SettingsPanel() {
  const settings = usePlanStore((s) => s.settings)
  const setSettings = usePlanStore((s) => s.setSettings)
  const planName = usePlanStore((s) => s.planName)
  const setPlanName = usePlanStore((s) => s.setPlanName)
  const clearNodes = usePlanStore((s) => s.clearNodes)
  const demFileName = useUiStore((s) => s.demFileName)
  const setDemFileName = useUiStore((s) => s.setDemFileName)
  const demFileRef = useRef<HTMLInputElement>(null)

  function numberField(value: number, apply: (v: number) => void, opts?: { min?: number; step?: number }) {
    return (
      <input
        type="number"
        value={value}
        min={opts?.min}
        step={opts?.step ?? 1}
        onChange={(e) => {
          const v = Number(e.target.value)
          if (Number.isFinite(v)) apply(v)
        }}
      />
    )
  }

  async function onDemFile(file: File | undefined) {
    if (!file) return
    try {
      await localDemProvider.load(file)
      refreshProviderChain()
      setDemFileName(file.name)
      invalidateAllLinks()
    } catch (err) {
      alert(`Could not load DEM: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  function unloadDem() {
    localDemProvider.unload()
    refreshProviderChain()
    setDemFileName(null)
    invalidateAllLinks()
  }

  return (
    <div className="settings-panel">
      <div className="field-row">
        <label>Plan name</label>
        <input type="text" value={planName} onChange={(e) => setPlanName(e.target.value)} />
      </div>

      <h3>Radio</h3>
      <div className="field-row">
        <label>Frequency (MHz)</label>
        <div className="chip-row">
          {FREQUENCY_PRESETS_MHZ.map((f) => (
            <button
              key={f}
              className={`chip ${settings.frequencyMHz === f ? 'active' : ''}`}
              onClick={() => setSettings({ frequencyMHz: f })}
            >
              {f}
            </button>
          ))}
          {numberField(settings.frequencyMHz, (v) => v > 0 && setSettings({ frequencyMHz: v }), {
            min: 1,
          })}
        </div>
      </div>
      <div className="field-row">
        <label>
          Fresnel clearance for “clear”: {Math.round(settings.fresnelClearFrac * 100)}%
        </label>
        <input
          type="range"
          min={0.5}
          max={1}
          step={0.05}
          value={settings.fresnelClearFrac}
          onChange={(e) => setSettings({ fresnelClearFrac: Number(e.target.value) })}
        />
      </div>
      <div className="field-row">
        <label>Earth radius factor k (4/3 = standard refraction)</label>
        {numberField(settings.kFactor, (v) => v > 0 && setSettings({ kFactor: v }), {
          min: 0.5,
          step: 0.01,
        })}
      </div>

      <h3>Planning</h3>
      <div className="field-row">
        <label>Max auto-link distance (km)</label>
        {numberField(settings.maxAutoLinkKm, (v) => v > 0 && setSettings({ maxAutoLinkKm: v }), {
          min: 1,
        })}
      </div>
      <div className="field-row">
        <label>Default repeater antenna height (m)</label>
        {numberField(settings.defaultRepeaterHeightM, (v) => v >= 0 && setSettings({ defaultRepeaterHeightM: v }), { min: 0, step: 0.5 })}
      </div>
      <div className="field-row">
        <label>Default client antenna height (m)</label>
        {numberField(settings.defaultClientHeightM, (v) => v >= 0 && setSettings({ defaultClientHeightM: v }), { min: 0, step: 0.5 })}
      </div>

      <LiveNodesSection />

      <h3>High-resolution DEM</h3>
      <p className="muted small">
        Load a local GeoTIFF DEM (e.g. ÍslandsDEM from Landmælingar Íslands, ISN93/ISN2016) for
        high-accuracy profiles. The file is read locally in your browser and used where it has
        coverage; it must be re-loaded after a page reload.
      </p>
      {demFileName ? (
        <div className="field-row">
          <span className="field-static small">{demFileName}</span>
          <button className="btn" onClick={unloadDem}>
            Unload
          </button>
        </div>
      ) : (
        <button className="btn" onClick={() => demFileRef.current?.click()}>
          Load local DEM (GeoTIFF)…
        </button>
      )}
      <input
        ref={demFileRef}
        type="file"
        accept=".tif,.tiff,image/tiff"
        style={{ display: 'none' }}
        onChange={(e) => {
          void onDemFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <h3>Danger zone</h3>
      <button
        className="btn danger"
        onClick={() => {
          if (confirm('Remove all nodes from the plan?')) clearNodes()
        }}
      >
        Clear all nodes
      </button>
    </div>
  )
}
