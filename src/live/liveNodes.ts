/** Live mesh nodes from the community trackers (Iceland + US meshes). */

export type LiveRole = 'repeater' | 'room' | 'companion'

export interface LiveTracker {
  /** Hostname shown in the UI and stored on each node as its source. */
  label: string
  host: string
  /** Dev-server proxy prefix (the trackers send no CORS headers). */
  devProxy: string
}

export const TRACKERS: LiveTracker[] = [
  { label: 'mc.flatuslifir.is', host: 'https://mc.flatuslifir.is', devProxy: '/mcapi' },
  { label: 'map.brkme.sh', host: 'https://map.brkme.sh', devProxy: '/bmapi' },
]

export interface LiveNode {
  publicKey: string
  name: string
  lat: number
  lon: number
  role: LiveRole
  lastSeen: string | null
  batteryMv: number | null
  usefulnessGrade: string | null
  /** Tracker label the node came from. */
  source: string
}

export interface LiveFetchResult {
  nodes: LiveNode[]
  fetchedAt: string
}

/**
 * Live names can carry emoji (missing from the basemap glyph set) and U+FFFD
 * from upstream encoding damage — clean them before use as plan-node names
 * or map labels.
 */
export function cleanLiveName(name: string): string {
  return name.replace(/[\u{10000}-\u{10FFFF}\u{FFFD}]/gu, '').trim() || name
}

const PAGE_SIZE = 500
const MAX_NODES = 2000

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/**
 * Parse one API/snapshot payload's node array. Pure — unit tested.
 * A per-item `source` string (baked into snapshots) wins over the
 * `defaultSource` of the tracker being fetched.
 */
export function parseLiveNodes(raw: unknown, defaultSource = ''): LiveNode[] {
  if (typeof raw !== 'object' || raw === null) return []
  const list = (raw as Record<string, unknown>).nodes
  if (!Array.isArray(list)) return []

  const seen = new Set<string>()
  const out: LiveNode[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const n = item as Record<string, unknown>
    const publicKey = typeof n.public_key === 'string' ? n.public_key : null
    if (!publicKey || seen.has(publicKey)) continue
    const lat = n.lat
    const lon = n.lon
    if (!isFiniteNumber(lat) || !isFiniteNumber(lon)) continue
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) continue
    // Trackers report exactly 0,0 for nodes with an unknown position.
    if (lat === 0 && lon === 0) continue
    seen.add(publicKey)
    const role: LiveRole =
      n.role === 'repeater' || n.role === 'room' ? n.role : 'companion'
    const name =
      typeof n.name === 'string' && n.name.trim().length > 0
        ? n.name.trim()
        : publicKey.slice(0, 8)
    out.push({
      publicKey,
      name,
      lat,
      lon,
      role,
      lastSeen: typeof n.last_seen === 'string' ? n.last_seen : null,
      batteryMv: isFiniteNumber(n.battery_mv) ? n.battery_mv : null,
      usefulnessGrade: typeof n.usefulness_grade === 'string' ? n.usefulness_grade : null,
      source: typeof n.source === 'string' ? n.source : defaultSource,
    })
  }
  return out
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** Fetch all pages from one tracker's API (dev: via the Vite proxy). */
async function fetchFromApi(tracker: LiveTracker): Promise<LiveNode[]> {
  const base = import.meta.env.DEV ? tracker.devProxy : tracker.host
  const nodes: LiveNode[] = []
  const seen = new Set<string>()
  let offset = 0
  for (;;) {
    const raw = await fetchJson(`${base}/api/nodes?limit=${PAGE_SIZE}&offset=${offset}`)
    const page = parseLiveNodes(raw, tracker.label)
    for (const n of page) {
      if (!seen.has(n.publicKey)) {
        seen.add(n.publicKey)
        nodes.push(n)
      }
    }
    const total = (raw as Record<string, unknown>).total
    const rawCount = Array.isArray((raw as Record<string, unknown>).nodes)
      ? ((raw as Record<string, unknown>).nodes as unknown[]).length
      : 0
    offset += PAGE_SIZE
    if (
      rawCount < PAGE_SIZE ||
      nodes.length >= MAX_NODES ||
      (isFiniteNumber(total) && offset >= total)
    ) {
      break
    }
  }
  return nodes
}

/** Fallback: static snapshot baked into the deployed site by the deploy script. */
async function fetchFromSnapshot(): Promise<LiveFetchResult> {
  const raw = await fetchJson(`${import.meta.env.BASE_URL}live-nodes.json`)
  const nodes = parseLiveNodes(raw)
  const fetchedAt = (raw as Record<string, unknown>).fetchedAt
  return {
    nodes,
    fetchedAt: typeof fetchedAt === 'string' ? fetchedAt : new Date().toISOString(),
  }
}

/**
 * Fetch every tracker's API in parallel (works in dev via the proxies, and in
 * prod if a tracker ever sends CORS headers). Trackers that fail are filled
 * in from the baked snapshot; only throws if nothing at all could be loaded.
 */
export async function fetchLiveNodes(): Promise<LiveFetchResult> {
  const results = await Promise.allSettled(TRACKERS.map(fetchFromApi))
  const nodes: LiveNode[] = []
  const seen = new Set<string>()
  const failed = new Set<string>()
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      for (const n of r.value) {
        if (!seen.has(n.publicKey)) {
          seen.add(n.publicKey)
          nodes.push(n)
        }
      }
    } else {
      failed.add(TRACKERS[i].label)
    }
  })

  let fetchedAt = new Date().toISOString()
  if (failed.size > 0) {
    try {
      const snap = await fetchFromSnapshot()
      // Pre-source snapshots (source === '') can only stand in for a total miss.
      const nothingLive = nodes.length === 0
      for (const n of snap.nodes) {
        if (!seen.has(n.publicKey) && (failed.has(n.source) || nothingLive)) {
          seen.add(n.publicKey)
          nodes.push(n)
        }
      }
      if (nothingLive && nodes.length > 0) fetchedAt = snap.fetchedAt
    } catch (err) {
      if (nodes.length === 0) throw err
    }
  }
  return { nodes, fetchedAt }
}
