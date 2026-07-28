import { Crosshair, PlusCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { elevationService } from '../elevation'
import { cleanLiveName, type LiveNode } from '../live/liveNodes'
import { flyTo } from '../map/mapBus'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import { formatElevation, formatRelativeTime } from './format'

const ROLE_LABEL = {
  repeater: 'Repeater',
  room: 'Room server',
  companion: 'Companion',
} as const

export default function LiveNodeCard({ node }: { node: LiveNode }) {
  const addNode = usePlanStore((s) => s.addNode)
  const updateNode = usePlanStore((s) => s.updateNode)
  const selectNode = useUiStore((s) => s.selectNode)
  const [groundElev, setGroundElev] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    setGroundElev(null)
    elevationService
      .sampleMany([{ lat: node.lat, lon: node.lon }], 14)
      .then((v) => {
        if (!cancelled && Number.isFinite(v[0])) setGroundElev(v[0])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [node.lat, node.lon])

  // Live repeaters/rooms are fixed infrastructure -> planned repeater;
  // companions are handhelds -> planned client tester.
  const importKind = node.role === 'companion' ? 'client' : 'repeater'

  function addToPlan() {
    const created = addNode(importKind, node.lat, node.lon)
    updateNode(created.id, { name: cleanLiveName(node.name).slice(0, 40) })
    selectNode(created.id)
  }

  return (
    <div className="node-editor">
      <div className="live-card-header">
        <span className={`live-role-badge ${node.role}`}>{ROLE_LABEL[node.role]}</span>
        <span className="muted small">live from {node.source || 'tracker'}</span>
      </div>
      <div className="field-row">
        <label>Name</label>
        <span className="field-static">{node.name}</span>
      </div>
      <div className="field-row">
        <label>Last seen</label>
        <span className="field-static">{formatRelativeTime(node.lastSeen)}</span>
      </div>
      {node.batteryMv !== null && (
        <div className="field-row">
          <label>Battery</label>
          <span className="field-static">{(node.batteryMv / 1000).toFixed(2)} V</span>
        </div>
      )}
      {node.usefulnessGrade && (
        <div className="field-row">
          <label>Usefulness grade</label>
          <span className="field-static">{node.usefulnessGrade}</span>
        </div>
      )}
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
        <button className="btn primary" onClick={addToPlan}>
          <PlusCircle size={14} /> Add to plan as {importKind === 'repeater' ? 'repeater' : 'client'}
        </button>
      </div>
      <p className="muted small" style={{ marginTop: 10 }}>
        Live nodes are display-only. Adding it to the plan creates an editable copy that
        joins the line-of-sight analysis.
      </p>
    </div>
  )
}
