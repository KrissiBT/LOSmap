import { Crosshair, Trash2 } from 'lucide-react'
import { LINK_COLORS } from '../constants'
import { flyTo } from '../map/mapBus'
import { useLinkStore } from '../store/useLinkStore'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import type { LinkStatus, PlanNode } from '../types'

function LinkSummary({ nodeId }: { nodeId: string }) {
  const results = useLinkStore((s) => s.results)
  const counts: Record<LinkStatus, number> = { clear: 0, marginal: 0, blocked: 0 }
  for (const r of Object.values(results)) {
    if (r.aId === nodeId || r.bId === nodeId) counts[r.status]++
  }
  const total = counts.clear + counts.marginal + counts.blocked
  if (total === 0) return <span className="muted small">no links</span>
  return (
    <span className="link-summary small">
      {(['clear', 'marginal', 'blocked'] as const).map((s) =>
        counts[s] > 0 ? (
          <span key={s} style={{ color: LINK_COLORS[s] }}>
            ●{counts[s]}
          </span>
        ) : null,
      )}
    </span>
  )
}

export default function NodeList() {
  const nodes = usePlanStore((s) => s.nodes)
  const removeNode = usePlanStore((s) => s.removeNode)
  const selectedNodeId = useUiStore((s) => s.selectedNodeId)
  const selectNode = useUiStore((s) => s.selectNode)

  if (nodes.length === 0) {
    return (
      <div className="empty-state">
        <p>No nodes yet.</p>
        <p className="muted">
          Press <kbd>R</kbd> and click the map to place repeaters, or <kbd>C</kbd> for a client
          tester. Placement stays active so you can drop many nodes quickly.
        </p>
      </div>
    )
  }

  const sorted = [...nodes].sort((a, b) =>
    a.kind === b.kind ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.kind === 'repeater' ? -1 : 1,
  )

  return (
    <div className="node-list">
      {sorted.map((n: PlanNode) => (
        <div
          key={n.id}
          className={`node-row ${n.id === selectedNodeId ? 'selected' : ''}`}
          onClick={() => selectNode(n.id)}
        >
          <span className={`node-dot ${n.kind}`} />
          <span className="node-name">{n.name}</span>
          <span className="muted small">{n.antennaHeightM} m</span>
          <LinkSummary nodeId={n.id} />
          <button
            className="icon-btn"
            title="Center map on node"
            onClick={(e) => {
              e.stopPropagation()
              flyTo(n.lon, n.lat)
            }}
          >
            <Crosshair size={14} />
          </button>
          <button
            className="icon-btn danger"
            title={`Delete ${n.name}`}
            onClick={(e) => {
              e.stopPropagation()
              removeNode(n.id)
              if (n.id === selectedNodeId) selectNode(null)
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
