import { LINK_COLORS } from '../constants'
import { haversineDistance } from '../los/geodesy'
import { useLinkStore } from '../store/useLinkStore'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import { pairKey, type PlanNode } from '../types'
import { formatBearing, formatClearance, formatDistance } from './format'

type RowStatus = 'clear' | 'marginal' | 'blocked' | 'computing' | 'out-of-range'
const ORDER: Record<RowStatus, number> = {
  clear: 0,
  marginal: 1,
  blocked: 2,
  computing: 3,
  'out-of-range': 4,
}

const STATUS_LABEL: Record<RowStatus, string> = {
  clear: 'clear',
  marginal: 'marginal',
  blocked: 'blocked',
  computing: '…',
  'out-of-range': 'out of range',
}

export default function ClientResults({ client }: { client: PlanNode }) {
  const nodes = usePlanStore((s) => s.nodes)
  const maxAutoLinkKm = usePlanStore((s) => s.settings.maxAutoLinkKm)
  const results = useLinkStore((s) => s.results)
  const pending = useLinkStore((s) => s.pending)
  const selectLink = useUiStore((s) => s.selectLink)

  const repeaters = nodes.filter((n) => n.kind === 'repeater')
  if (repeaters.length === 0) {
    return <p className="muted">No repeater nodes to test against yet.</p>
  }

  const rows = repeaters.map((r) => {
    const key = pairKey(client.id, r.id)
    const result = results[key]
    const status: RowStatus = result
      ? result.status
      : pending[key]
        ? 'computing'
        : 'out-of-range'
    const distanceM = result?.distanceM ?? haversineDistance(client, r)
    // Bearing/clearance from the result, oriented client -> repeater.
    const bearing = result ? (result.aId === client.id ? result.bearingAB : result.bearingBA) : null
    return { key, repeater: r, status, distanceM, bearing, clearance: result?.minClearanceFrac }
  })
  rows.sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.distanceM - b.distanceM)

  const visibleCount = rows.filter((r) => r.status === 'clear' || r.status === 'marginal').length

  return (
    <div className="client-results">
      <p className="muted small">
        {visibleCount} of {repeaters.length} repeaters reachable by line of sight (max link
        distance {maxAutoLinkKm} km).
      </p>
      <table>
        <thead>
          <tr>
            <th>Repeater</th>
            <th>LOS</th>
            <th>Dist</th>
            <th>Brg</th>
            <th>Fresnel</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className={row.status === 'out-of-range' ? 'dim' : 'clickable'}
              onClick={() => {
                if (row.status !== 'out-of-range') selectLink(row.key)
              }}
            >
              <td>{row.repeater.name}</td>
              <td>
                <span
                  className="status-dot"
                  style={{
                    background:
                      row.status === 'computing' || row.status === 'out-of-range'
                        ? LINK_COLORS.computing
                        : LINK_COLORS[row.status],
                  }}
                />
                {STATUS_LABEL[row.status]}
              </td>
              <td>{formatDistance(row.distanceM)}</td>
              <td>{row.bearing === null ? '—' : formatBearing(row.bearing)}</td>
              <td>{row.clearance === undefined ? '—' : formatClearance(row.clearance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
