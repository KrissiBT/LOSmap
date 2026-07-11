import { X } from 'lucide-react'
import { useLinkStore } from '../store/useLinkStore'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore } from '../store/useUiStore'
import { formatBearing, formatClearance, formatDistance, formatElevation } from './format'
import ProfileChart from './ProfileChart'

export default function ProfilePanel() {
  const selectedLinkKey = useUiStore((s) => s.selectedLinkKey)
  const selectLink = useUiStore((s) => s.selectLink)
  const result = useLinkStore((s) => (selectedLinkKey ? s.results[selectedLinkKey] : undefined))
  const isPending = useLinkStore((s) => (selectedLinkKey ? Boolean(s.pending[selectedLinkKey]) : false))
  const nodes = usePlanStore((s) => s.nodes)
  const settings = usePlanStore((s) => s.settings)

  if (!selectedLinkKey) return null

  const a = result ? nodes.find((n) => n.id === result.aId) : undefined
  const b = result ? nodes.find((n) => n.id === result.bId) : undefined

  return (
    <div className="profile-panel">
      <div className="profile-header">
        {result && a && b ? (
          <>
            <span className="profile-title">
              {a.name} ⇄ {b.name}
            </span>
            <span className={`status-pill ${result.status}`}>{result.status}</span>
            <span className="profile-stat">{formatDistance(result.distanceM)}</span>
            <span className="profile-stat">
              {formatBearing(result.bearingAB)} / {formatBearing(result.bearingBA)}
            </span>
            <span className="profile-stat">
              {a.name}: {formatElevation(result.groundElevA)} + {a.antennaHeightM} m
            </span>
            <span className="profile-stat">
              {b.name}: {formatElevation(result.groundElevB)} + {b.antennaHeightM} m
            </span>
            <span className="profile-stat">Fresnel {formatClearance(result.minClearanceFrac)}</span>
            {result.obstruction && (
              <span className="profile-stat" style={{ color: '#f87171' }}>
                obstruction at {formatDistance(result.obstruction.distAlongM)}
              </span>
            )}
            {result.dataGaps && (
              <span className="profile-stat" style={{ color: '#fbbf24' }}>
                elevation gaps
              </span>
            )}
          </>
        ) : (
          <span className="profile-title muted">
            {isPending ? 'Computing profile…' : 'Link no longer exists.'}
          </span>
        )}
        <button className="icon-btn close" title="Close" onClick={() => selectLink(null)}>
          <X size={16} />
        </button>
      </div>
      {result && a && b && (
        <ProfileChart
          result={result}
          antennaAM={a.antennaHeightM}
          antennaBM={b.antennaHeightM}
          settings={settings}
        />
      )}
    </div>
  )
}
