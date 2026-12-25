import { describe, expect, it } from 'vitest'
import { gearPorts, resolveNodes, ropeShape } from './geometry'
import { newDesign, newGear, newRope, equipment, snapMove } from './ops'
import { passesOf } from './through'
import type { Item, Rope, Vec } from './types'

const POSTS = [
  ['tree', 'trunk', 'tree'], ['tree-tall', 'trunk', 'tree'], ['tree-tall', 'middle', 'tree'], ['tree-tall', 'high', 'tree'],
  ['boulder', 'sling', 'boulder'], ['rock-spike', 'sling', 'rock spike'], ['rock-thread', 'sling', 'rock thread'], ['stalagmite', 'sling', 'stalagmite'],
] as const
describe.each(POSTS)('rope round the %s, %s', (kind, port, name) => {
  const tree = newGear(kind, { x: 0, y: 0 }, { id: 't' }), on = { x: 0, y: 0, attach: { gear: 't', port } }, p = gearPorts(tree).find((q) => q.id === port)!
  const hidden = (r: Rope, more: Item[] = []) => passesOf(r, [tree, ...more, r]).filter((q) => q.gear.id === 't').map((q) => q.hidden)
  /** From one side of the trunk to the other. */
  const across = (line: Vec[]) => Math.max(...line.map((q) => q.x)) - Math.min(...line.map((q) => q.x))

  it('leads a rope past it behind the trunk, and straight on', () => {
    const r = newRope([{ x: -100, y: p.y }, on, { x: 100, y: p.y }], { id: 'r' }), [behind, ...more] = hidden(r)
    for (const same of more) expect(same).toEqual(behind)
    expect(across(behind)).toBeGreaterThan(p.r * 1.8)
    const beside = ropeShape(resolveNodes(r, [tree, r])).samples.filter((q) => Math.abs(q.x) > p.r + 1)
    for (const q of beside) expect(q.y).toBeCloseTo(p.y, 1)
  })
  it('takes the rope round once more when flipped', () => {
    const way = (flip: boolean) => { const r = newRope([{ x: -100, y: p.y }, { ...on, flip }, { x: 100, y: p.y }], { id: 'r' }); return resolveNodes(r, [tree, r])[1].way!.points }
    expect(way(false)[1].x).toBeLessThan(0)
    expect(way(true)[1].x).toBeGreaterThan(0)
  })
  it.each([[0, 140], [140, 0], [-120, 40], [-90, 110], [10, -140]])('ties a loop round it from side to side, pulled to %i, %i', (x, y) => {
    for (const start of ['bowline', 'eight-loop', 'sewn-loop'] as const) {
      const [behind] = hidden(newRope([on, { x: p.x + x, y: p.y + y }], { id: 'r', start })), xs = behind.map((q) => q.x - p.x)
      expect(Math.min(...xs), start).toBeCloseTo(1 - p.r, 1)
      expect(Math.max(...xs), start).toBeCloseTo(p.r - 1, 1)
      // Flat behind it, also behind something low and wide.
      for (const q of behind) expect(Math.abs(q.y - p.y), start).toBeLessThan(4)
    }
  })
  it('ties a loop round it when it is tilted, turned over and larger', () => {
    const big = { ...tree, rot: 20, flip: true, scale: 1.5 }, r = newRope([on, { x: 150, y: 120 }], { id: 'r', start: 'bowline' })
    const [behind] = passesOf(r, [big, r]).map((q) => q.hidden), at = gearPorts(big).find((q) => q.id === port)!
    for (const q of [behind[0], behind.at(-1)!]) expect(Math.hypot(q.x - at.x, q.y - at.y)).toBeCloseTo(at.r - 1.5, 1)
  })
  it('lays a sling round it, wherever the sling begins', () => {
    const clip = newGear('carabiner-lock', { x: p.x, y: p.y + 90 }, { id: 'c' }), c = { x: 0, y: 0, attach: { gear: 'c', port: 'top' } }
    // Drawn from the connector, it runs behind; drawn from here, it begins and ends at the two sides.
    const from = newRope([c, on, c], { id: 'r', weight: 'cord' }), [behind] = hidden(from, [clip])
    expect(across(behind)).toBeGreaterThan(p.r * 1.8)
    const here = newRope([on, c, on], { id: 'r', weight: 'cord' }), nodes = resolveNodes(here, [tree, clip, here])
    expect(across([nodes[0], nodes[2]])).toBeCloseTo(2 * p.r - 2, 1)
  })
  it('takes no connector: that goes into a sling', () => {
    const clip = newGear('carabiner-lock', { x: 0, y: 0 }, { id: 'c' }), top = gearPorts(clip).find((q) => q.id === 'top')!
    expect(snapMove([tree, clip], new Set(['c']), { x: p.x - top.x + 2, y: p.y - top.y + 2 }, 10, 0).port).toBeUndefined()
  })
  it('is a natural anchor in the equipment list', () => {
    const d = newDesign('x')
    d.steps[0].items = [tree]
    expect(equipment(d).gear.map((r) => r.name)).toEqual([`Natural anchor (${name})`])
  })
})
