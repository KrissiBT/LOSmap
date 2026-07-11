import { DEFAULT_SETTINGS } from '../constants'
import type { Plan, PlanNode, Settings } from '../types'

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function validateNode(raw: unknown, index: number): PlanNode {
  if (typeof raw !== 'object' || raw === null) throw new Error(`node ${index}: not an object`)
  const n = raw as Record<string, unknown>
  if (typeof n.id !== 'string' || n.id.length === 0) throw new Error(`node ${index}: bad id`)
  if (n.kind !== 'repeater' && n.kind !== 'client') throw new Error(`node ${index}: bad kind`)
  if (typeof n.name !== 'string') throw new Error(`node ${index}: bad name`)
  if (!isFiniteNumber(n.lat) || n.lat < -90 || n.lat > 90) throw new Error(`node ${index}: bad lat`)
  if (!isFiniteNumber(n.lon) || n.lon < -180 || n.lon > 180) throw new Error(`node ${index}: bad lon`)
  if (!isFiniteNumber(n.antennaHeightM) || n.antennaHeightM < 0) {
    throw new Error(`node ${index}: bad antennaHeightM`)
  }
  return {
    id: n.id,
    kind: n.kind,
    name: n.name,
    lat: n.lat,
    lon: n.lon,
    antennaHeightM: n.antennaHeightM,
  }
}

/** Structural validation; unknown fields ignored, missing settings filled from defaults. */
export function validatePlan(raw: unknown): Plan {
  if (typeof raw !== 'object' || raw === null) throw new Error('plan is not an object')
  const p = raw as Record<string, unknown>
  if (p.version !== 1) throw new Error(`unsupported plan version: ${String(p.version)}`)
  if (!Array.isArray(p.nodes)) throw new Error('plan.nodes is not an array')

  const nodes = p.nodes.map(validateNode)
  const ids = new Set(nodes.map((n) => n.id))
  if (ids.size !== nodes.length) throw new Error('duplicate node ids')

  const rawSettings = (typeof p.settings === 'object' && p.settings !== null ? p.settings : {}) as Record<string, unknown>
  const settings: Settings = { ...DEFAULT_SETTINGS }
  for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof Settings>) {
    const v = rawSettings[key]
    if (v === undefined) continue
    const def = DEFAULT_SETTINGS[key]
    if (typeof def === 'number' && isFiniteNumber(v)) {
      ;(settings as unknown as Record<string, unknown>)[key] = v
    } else if (typeof def === 'boolean' && typeof v === 'boolean') {
      ;(settings as unknown as Record<string, unknown>)[key] = v
    } else if (key === 'basemap' && (v === 'liberty' || v === 'positron')) {
      settings.basemap = v
    }
  }

  return {
    version: 1,
    name: typeof p.name === 'string' ? p.name : 'Imported plan',
    nodes,
    settings,
  }
}

export function downloadPlan(plan: Plan): void {
  const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const safeName = plan.name.trim().replace(/[^\w-]+/g, '-').toLowerCase() || 'losmap-plan'
  a.download = `${safeName}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export async function readPlanFile(file: File): Promise<Plan> {
  const text = await file.text()
  return validatePlan(JSON.parse(text))
}
