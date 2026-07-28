import { describe, expect, it } from 'vitest'
import { parseLiveNodes } from './liveNodes'

function apiNode(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    public_key: 'a'.repeat(64),
    name: 'Test node',
    lat: 64.1,
    lon: -21.9,
    role: 'repeater',
    last_seen: '2026-07-11T12:00:00Z',
    battery_mv: 3900,
    usefulness_grade: 'B',
    ...overrides,
  }
}

describe('parseLiveNodes', () => {
  it('parses a valid node', () => {
    const nodes = parseLiveNodes({ nodes: [apiNode({})] })
    expect(nodes).toHaveLength(1)
    expect(nodes[0]).toMatchObject({
      name: 'Test node',
      lat: 64.1,
      lon: -21.9,
      role: 'repeater',
      lastSeen: '2026-07-11T12:00:00Z',
      batteryMv: 3900,
      usefulnessGrade: 'B',
    })
  })

  it('skips nodes without coordinates', () => {
    const nodes = parseLiveNodes({
      nodes: [apiNode({ lat: null, lon: null }), apiNode({ public_key: 'b'.repeat(64) })],
    })
    expect(nodes).toHaveLength(1)
  })

  it('skips out-of-range coordinates', () => {
    expect(parseLiveNodes({ nodes: [apiNode({ lat: 95 })] })).toHaveLength(0)
    expect(parseLiveNodes({ nodes: [apiNode({ lon: -200 })] })).toHaveLength(0)
  })

  it('skips the 0,0 unknown-position placeholder', () => {
    expect(parseLiveNodes({ nodes: [apiNode({ lat: 0, lon: 0 })] })).toHaveLength(0)
    // A single zero coordinate is still a real position.
    expect(parseLiveNodes({ nodes: [apiNode({ lat: 0, lon: -21.9 })] })).toHaveLength(1)
  })

  it('tags nodes with the tracker source, letting a baked source win', () => {
    const nodes = parseLiveNodes(
      { nodes: [apiNode({}), apiNode({ public_key: 'b'.repeat(64), source: 'map.brkme.sh' })] },
      'mc.flatuslifir.is',
    )
    expect(nodes[0].source).toBe('mc.flatuslifir.is')
    expect(nodes[1].source).toBe('map.brkme.sh')
  })

  it('dedupes by public key', () => {
    const nodes = parseLiveNodes({ nodes: [apiNode({}), apiNode({ name: 'Duplicate' })] })
    expect(nodes).toHaveLength(1)
    expect(nodes[0].name).toBe('Test node')
  })

  it('maps unknown roles to companion', () => {
    const nodes = parseLiveNodes({ nodes: [apiNode({ role: 'sensor' })] })
    expect(nodes[0].role).toBe('companion')
    expect(parseLiveNodes({ nodes: [apiNode({ role: 'room' })] })[0].role).toBe('room')
  })

  it('falls back to a pubkey prefix when the name is empty', () => {
    const nodes = parseLiveNodes({ nodes: [apiNode({ name: '  ' })] })
    expect(nodes[0].name).toBe('aaaaaaaa')
  })

  it('tolerates malformed payloads', () => {
    expect(parseLiveNodes(null)).toEqual([])
    expect(parseLiveNodes({ nodes: 'nope' })).toEqual([])
    expect(parseLiveNodes({ nodes: [null, 42, { public_key: 7 }] })).toEqual([])
  })
})
