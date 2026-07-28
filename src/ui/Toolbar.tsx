import { Download, Layers, MousePointer2, Mountain, RadioTower, Smartphone, Upload, Wifi } from 'lucide-react'
import { useRef } from 'react'
import { downloadPlan, readPlanFile } from '../persistence/exportImport'
import { useLiveStore } from '../store/useLiveStore'
import { currentPlan, usePlanStore } from '../store/usePlanStore'
import { useUiStore, type MapMode } from '../store/useUiStore'

const MODES: Array<{ mode: MapMode; label: string; keyHint: string; Icon: typeof MousePointer2 }> = [
  { mode: 'select', label: 'Select / move', keyHint: 'V', Icon: MousePointer2 },
  { mode: 'add-repeater', label: 'Add repeaters (click map, stays active)', keyHint: 'R', Icon: RadioTower },
  { mode: 'add-client', label: 'Add client testers (click map, stays active)', keyHint: 'C', Icon: Smartphone },
]

export default function Toolbar() {
  const mode = useUiStore((s) => s.mode)
  const setMode = useUiStore((s) => s.setMode)
  const settings = usePlanStore((s) => s.settings)
  const setSettings = usePlanStore((s) => s.setSettings)
  const replacePlan = usePlanStore((s) => s.replacePlan)
  const fileRef = useRef<HTMLInputElement>(null)

  async function onImportFile(file: File | undefined) {
    if (!file) return
    try {
      const plan = await readPlanFile(file)
      replacePlan(plan)
      useUiStore.getState().selectNode(null)
      useUiStore.getState().selectLink(null)
    } catch (err) {
      alert(`Could not import plan: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <div className="toolbar">
      {MODES.map(({ mode: m, label, keyHint, Icon }) => (
        <button
          key={m}
          className={mode === m ? 'active' : ''}
          title={`${label} — ${keyHint}`}
          onClick={() => setMode(m)}
        >
          <Icon size={18} />
          <span className="key-hint">{keyHint}</span>
        </button>
      ))}
      <div className="toolbar-divider" />
      <button
        className={settings.hillshade ? 'active' : ''}
        title="Toggle terrain hillshade"
        onClick={() => setSettings({ hillshade: !settings.hillshade })}
      >
        <Mountain size={18} />
      </button>
      <button
        title={`Basemap: ${settings.basemap} (click to switch)`}
        onClick={() => setSettings({ basemap: settings.basemap === 'liberty' ? 'positron' : 'liberty' })}
      >
        <Layers size={18} />
      </button>
      <button
        className={settings.liveNodesEnabled ? 'active' : ''}
        title="Toggle live mesh nodes (mc.flatuslifir.is + map.brkme.sh)"
        onClick={() => {
          const enabled = !settings.liveNodesEnabled
          setSettings({ liveNodesEnabled: enabled })
          if (enabled) useLiveStore.getState().ensureLoaded()
        }}
      >
        <Wifi size={18} />
      </button>
      <div className="toolbar-divider" />
      <button title="Export plan as JSON" onClick={() => downloadPlan(currentPlan())}>
        <Download size={18} />
      </button>
      <button title="Import plan from JSON" onClick={() => fileRef.current?.click()}>
        <Upload size={18} />
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          void onImportFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}
