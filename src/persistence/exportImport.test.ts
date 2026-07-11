import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../constants'
import type { Plan } from '../types'
import { validatePlan } from './exportImport'

const validPlan: Plan = {
  version: 1,
  name: 'Test plan',
  nodes: [
    { id: 'a1', kind: 'repeater', name: 'RPT-1', lat: 64.24, lon: -21.5, antennaHeightM: 6 },
    { id: 'b2', kind: 'client', name: 'CLI-1', lat: 64.16, lon: -21.7, antennaHeightM: 2 },
  ],
  settings: { ...DEFAULT_SETTINGS },
}

describe('validatePlan', () => {
  it('round-trips a valid plan through JSON', () => {
    const result = validatePlan(JSON.parse(JSON.stringify(validPlan)))
    expect(result).toEqual(validPlan)
  })

  it('fills missing settings with defaults', () => {
    const result = validatePlan({ version: 1, name: 'x', nodes: [], settings: { frequencyMHz: 915 } })
    expect(result.settings.frequencyMHz).toBe(915)
    expect(result.settings.kFactor).toBe(DEFAULT_SETTINGS.kFactor)
  })

  it('rejects wrong version', () => {
    expect(() => validatePlan({ ...validPlan, version: 2 })).toThrow(/version/)
  })

  it('rejects out-of-range coordinates', () => {
    const bad = JSON.parse(JSON.stringify(validPlan))
    bad.nodes[0].lat = 95
    expect(() => validatePlan(bad)).toThrow(/lat/)
  })

  it('rejects negative antenna height', () => {
    const bad = JSON.parse(JSON.stringify(validPlan))
    bad.nodes[0].antennaHeightM = -3
    expect(() => validatePlan(bad)).toThrow(/antennaHeightM/)
  })

  it('rejects duplicate node ids', () => {
    const bad = JSON.parse(JSON.stringify(validPlan))
    bad.nodes[1].id = bad.nodes[0].id
    expect(() => validatePlan(bad)).toThrow(/duplicate/)
  })

  it('rejects non-object payloads', () => {
    expect(() => validatePlan(null)).toThrow()
    expect(() => validatePlan('plan')).toThrow()
  })
})
