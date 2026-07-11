import { Crosshair, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { elevationService } from '../elevation'
import { flyTo } from '../map/mapBus'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import type { PlanNode } from '../types'
import { formatElevation } from './format'

export default function NodeEditor({ node }: { node: PlanNode }) {
  const updateNode = usePlanStore((s) => s.updateNode)
  const removeNode = usePlanStore((s) => s.removeNode)
  const selectNode = useUiStore((s) => s.selectNode)
  const [groundElev, setGroundElev] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    setGroundElev(null)
    const timer = setTimeout(() => {
      elevationService
        .sampleMany([{ lat: node.lat, lon: node.lon }], 14)
        .then((v) => {
          if (!cancelled && Number.isFinite(v[0])) setGroundElev(v[0])
        })
        .catch(() => {})
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [node.lat, node.lon])

  return (
    <div className="node-editor">
      <div className="field-row">
        <label>Name</label>
        <input
          type="text"
          value={node.name}
          onChange={(e) => updateNode(node.id, { name: e.target.value })}
        />
      </div>
      <div className="field-row">
        <label>Type</label>
        <span className="field-static">
          <span className={`node-dot ${node.kind}`} />
          {node.kind === 'repeater' ? 'Repeater node' : 'Client tester'}
        </span>
      </div>
      <div className="field-row">
        <label>Antenna height (AGL)</label>
        <input
          type="number"
          min={0}
          step={0.5}
          value={node.antennaHeightM}
          onChange={(e) => {
            const v = Number(e.target.value)
            if (Number.isFinite(v) && v >= 0) updateNode(node.id, { antennaHeightM: v })
          }}
        />
      </div>
      <div className="field-row">
        <label>Position</label>
        <span className="field-static mono small">
          {node.lat.toFixed(5)}, {node.lon.toFixed(5)}
        </span>
      </div>
      <div className="field-row">
        <label>Ground elevation</label>
        <span className="field-static">{groundElev === null ? '…' : formatElevation(groundElev)}</span>
      </div>
      <div className="button-row">
        <button className="btn" onClick={() => flyTo(node.lon, node.lat)}>
          <Crosshair size={14} /> Center
        </button>
        <button
          className="btn danger"
          onClick={() => {
            removeNode(node.id)
            selectNode(null)
          }}
        >
          <Trash2 size={14} /> Delete
        </button>
      </div>
    </div>
  )
}
