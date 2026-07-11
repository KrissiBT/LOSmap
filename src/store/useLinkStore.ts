import { create } from 'zustand'
import { elevationService } from '../elevation'
import { analyzeLink } from '../los/analyzeLink'
import { buildProfile, type ProfileResult } from '../los/profile'
import { haversineDistance } from '../los/geodesy'
import { pairKey, type LinkResult, type PlanNode, type Settings } from '../types'
import { usePlanStore } from './usePlanStore'

export interface PendingLink {
  aId: string
  bId: string
}

interface LinkState {
  results: Record<string, LinkResult>
  pending: Record<string, PendingLink>
}

export const useLinkStore = create<LinkState>()(() => ({
  results: {},
  pending: {},
}))

function posKeyOf(a: PlanNode, b: PlanNode): string {
  return `${a.lat},${a.lon}|${b.lat},${b.lon}`
}

export function linkSig(a: PlanNode, b: PlanNode, s: Settings): string {
  return `${posKeyOf(a, b)}|${a.antennaHeightM}|${b.antennaHeightM}|${s.frequencyMHz}|${s.kFactor}|${s.fresnelClearFrac}`
}

/** Repeater pairs within range + client->repeater pairs within range. */
export function activePairs(nodes: PlanNode[], settings: Settings): Array<[PlanNode, PlanNode]> {
  const maxM = settings.maxAutoLinkKm * 1000
  const repeaters = nodes.filter((n) => n.kind === 'repeater')
  const clients = nodes.filter((n) => n.kind === 'client')
  const pairs: Array<[PlanNode, PlanNode]> = []
  for (let i = 0; i < repeaters.length; i++) {
    for (let j = i + 1; j < repeaters.length; j++) {
      if (haversineDistance(repeaters[i], repeaters[j]) <= maxM) {
        pairs.push([repeaters[i], repeaters[j]])
      }
    }
  }
  for (const c of clients) {
    for (const r of repeaters) {
      if (haversineDistance(c, r) <= maxM) pairs.push([c, r])
    }
  }
  return pairs
}

let generation = 0
let syncTimer: ReturnType<typeof setTimeout> | undefined

/** Recompute the link set. Unchanged links (same signature) are kept as-is;
 *  links whose endpoints only changed height/RF settings reuse the cached
 *  terrain profile (no refetch). */
export function syncLinks(): void {
  const { nodes, settings } = usePlanStore.getState()
  const gen = ++generation
  const pairs = activePairs(nodes, settings)
  const prev = useLinkStore.getState().results

  const kept: Record<string, LinkResult> = {}
  const pending: Record<string, PendingLink> = {}
  const toCompute: Array<{ a: PlanNode; b: PlanNode; key: string; sig: string }> = []

  for (const [a, b] of pairs) {
    const key = pairKey(a.id, b.id)
    const sig = linkSig(a, b, settings)
    const existing = prev[key]
    if (existing && existing.sig === sig) {
      kept[key] = existing
    } else {
      pending[key] = { aId: a.id, bId: b.id }
      toCompute.push({ a, b, key, sig })
    }
  }

  useLinkStore.setState({ results: kept, pending })
  for (const job of toCompute) {
    void computeOne(job.a, job.b, job.key, job.sig, gen, prev[job.key], settings)
  }
}

async function computeOne(
  a: PlanNode,
  b: PlanNode,
  key: string,
  sig: string,
  gen: number,
  prevResult: LinkResult | undefined,
  settings: Settings,
): Promise<void> {
  const posKey = posKeyOf(a, b)
  let profile: ProfileResult
  if (prevResult && prevResult.posKey === posKey && prevResult.aId === a.id) {
    profile = {
      points: prevResult.profile,
      distanceM: prevResult.distanceM,
      bearingAB: prevResult.bearingAB,
      bearingBA: prevResult.bearingBA,
      dataGaps: prevResult.dataGaps,
    }
  } else {
    try {
      profile = await buildProfile(a, b, elevationService)
    } catch {
      if (gen === generation) {
        useLinkStore.setState((s) => {
          const pending = { ...s.pending }
          delete pending[key]
          return { pending }
        })
      }
      return
    }
  }
  if (gen !== generation) return

  const analysis = analyzeLink(
    profile.points,
    profile.distanceM,
    a.antennaHeightM,
    b.antennaHeightM,
    settings,
  )
  const result: LinkResult = {
    key,
    aId: a.id,
    bId: b.id,
    sig,
    posKey,
    status: analysis.status,
    distanceM: profile.distanceM,
    bearingAB: profile.bearingAB,
    bearingBA: profile.bearingBA,
    groundElevA: analysis.groundElevA,
    groundElevB: analysis.groundElevB,
    minClearanceFrac: analysis.minClearanceFrac,
    obstruction: analysis.obstruction,
    profile: profile.points,
    dataGaps: profile.dataGaps,
  }
  useLinkStore.setState((s) => {
    const pending = { ...s.pending }
    delete pending[key]
    return { results: { ...s.results, [key]: result }, pending }
  })
}

function scheduleSync(): void {
  clearTimeout(syncTimer)
  syncTimer = setTimeout(syncLinks, 250)
}

/** Drop all cached results (e.g. after a new elevation source loads) and recompute. */
export function invalidateAllLinks(): void {
  generation++
  useLinkStore.setState({ results: {}, pending: {} })
  syncLinks()
}

export function initLinkOrchestrator(): () => void {
  const unsub = usePlanStore.subscribe((s, prevState) => {
    const nodesChanged = s.nodes !== prevState.nodes
    const p = prevState.settings
    const c = s.settings
    const rfChanged =
      c.frequencyMHz !== p.frequencyMHz ||
      c.kFactor !== p.kFactor ||
      c.fresnelClearFrac !== p.fresnelClearFrac ||
      c.maxAutoLinkKm !== p.maxAutoLinkKm
    if (nodesChanged || rfChanged) scheduleSync()
  })
  syncLinks()
  return () => {
    unsub()
    clearTimeout(syncTimer)
  }
}
