/** Live mesh nodes from the community tracker at mc.flatuslifir.is. */

export type LiveRole = 'repeater' | 'room' | 'companion'

export interface LiveNode {
  publicKey: string
  name: string
  lat: number
  lon: number
  role: LiveRole
  lastSeen: string | null
  batteryMv: number | null
  usefulnessGrade: string | null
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

const API_HOST = 'https://mc.flatuslifir.is'
const PAGE_SIZE = 500
const MAX_NODES = 2000

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/** Parse one API/snapshot payload's node array. Pure — unit tested. */
export function parseLiveNodes(raw: unknown): LiveNode[] {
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
    })
  }
  return out
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** Fetch all pages from the live API (dev: via the Vite proxy). */
async function fetchFromApi(): Promise<LiveFetchResult> {
  const base = import.meta.env.DEV ? '/mcapi' : API_HOST
  const nodes: LiveNode[] = []
  const seen = new Set<string>()
  let offset = 0
  for (;;) {
    const raw = await fetchJson(`${base}/api/nodes?limit=${PAGE_SIZE}&offset=${offset}`)
    const page = parseLiveNodes(raw)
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
  return { nodes, fetchedAt: new Date().toISOString() }
}

/** Fallback: static snapshot baked into the deployed site by CI. */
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
 * Direct API first (works in dev via proxy, and in prod if the tracker ever
 * sends CORS headers), then the CI snapshot.
 */
export async function fetchLiveNodes(): Promise<LiveFetchResult> {
  try {
    return await fetchFromApi()
  } catch {
    return await fetchFromSnapshot()
  }
}
