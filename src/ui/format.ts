export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(meters < 10_000 ? 2 : 1)} km`
}

export function formatElevation(meters: number): string {
  return `${Math.round(meters)} m`
}

export function formatBearing(deg: number): string {
  return `${Math.round(deg)}°`
}

/** Fresnel clearance as a percentage, capped for display. */
export function formatClearance(frac: number): string {
  if (!Number.isFinite(frac)) return '—'
  if (frac >= 2) return '>200%'
  return `${Math.round(frac * 100)}%`
}

/** "3 min ago", "5 h ago", "2 d ago" — for live-node last_seen timestamps. */
export function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'unknown'
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return 'unknown'
  const diffS = Math.max(0, (Date.now() - t) / 1000)
  if (diffS < 60) return 'just now'
  if (diffS < 3600) return `${Math.round(diffS / 60)} min ago`
  if (diffS < 48 * 3600) return `${Math.round(diffS / 3600)} h ago`
  return `${Math.round(diffS / 86400)} d ago`
}
