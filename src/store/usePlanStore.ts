import { nanoid } from 'nanoid'
import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import { DEFAULT_SETTINGS } from '../constants'
import type { NodeKind, Plan, PlanNode, Settings } from '../types'

export interface NodeSpec {
  kind: NodeKind
  lat: number
  lon: number
  name?: string
}

interface PlanState {
  planName: string
  nodes: PlanNode[]
  settings: Settings
  addNode(kind: NodeKind, lat: number, lon: number): PlanNode
  /** Bulk insert (e.g. importing live nodes) — one state update for all. */
  addNodes(specs: NodeSpec[]): void
  updateNode(id: string, patch: Partial<Omit<PlanNode, 'id' | 'kind'>>): void
  removeNode(id: string): void
  setSettings(patch: Partial<Settings>): void
  setPlanName(name: string): void
  replacePlan(plan: Plan): void
  clearNodes(): void
}

function nextName(nodes: PlanNode[], kind: NodeKind): string {
  const prefix = kind === 'repeater' ? 'RPT' : 'CLI'
  let max = 0
  for (const n of nodes) {
    const m = n.name.match(new RegExp(`^${prefix}-(\\d+)$`))
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  return `${prefix}-${max + 1}`
}

export const usePlanStore = create<PlanState>()(
  subscribeWithSelector((set, get) => ({
    planName: 'My mesh plan',
    nodes: [],
    settings: { ...DEFAULT_SETTINGS },

    addNode(kind, lat, lon) {
      const { nodes, settings } = get()
      const node: PlanNode = {
        id: nanoid(10),
        kind,
        name: nextName(nodes, kind),
        lat,
        lon,
        antennaHeightM:
          kind === 'repeater' ? settings.defaultRepeaterHeightM : settings.defaultClientHeightM,
      }
      set({ nodes: [...nodes, node] })
      return node
    },

    addNodes(specs) {
      if (specs.length === 0) return
      const { settings } = get()
      set((s) => {
        const nodes = [...s.nodes]
        for (const spec of specs) {
          nodes.push({
            id: nanoid(10),
            kind: spec.kind,
            name: spec.name?.trim() || nextName(nodes, spec.kind),
            lat: spec.lat,
            lon: spec.lon,
            antennaHeightM:
              spec.kind === 'repeater'
                ? settings.defaultRepeaterHeightM
                : settings.defaultClientHeightM,
          })
        }
        return { nodes }
      })
    },

    updateNode(id, patch) {
      set((s) => ({
        nodes: s.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      }))
    },

    removeNode(id) {
      set((s) => ({ nodes: s.nodes.filter((n) => n.id !== id) }))
    },

    setSettings(patch) {
      set((s) => ({ settings: { ...s.settings, ...patch } }))
    },

    setPlanName(name) {
      set({ planName: name })
    },

    replacePlan(plan) {
      set({ planName: plan.name, nodes: plan.nodes, settings: plan.settings })
    },

    clearNodes() {
      set({ nodes: [] })
    },
  })),
)

export function currentPlan(): Plan {
  const { planName, nodes, settings } = usePlanStore.getState()
  return { version: 1, name: planName, nodes, settings }
}
