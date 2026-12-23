import { describe, expect, it } from 'vitest'
import { CATALOG, gearType } from './catalog'
import { dist, gearLocal, gearPorts, resolveNodes, ropeShape } from './geometry'
import { newGear, newRope } from './ops'
import { REEVES } from './reeve'
import { passesOf } from './through'
import type { Gear, Vec } from './types'

const CONNECTORS = CATALOG.filter((c) => c.ports.some((p) => p.bar)).map((c) => c.kind)
/** A device with a connector in its eye, and a rope from one point through it to another. */
function rig(kind: string, port: string, from: Vec, to: Vec, over: Partial<Gear> = {}, flip = false, connector = 'carabiner-pear') {
  const g = newGear(kind, { x: 50, y: 40 }, { id: 'g', ...over }), eye = gearPorts(g).find((p) => p.id === 'eye')!
  const c = newGear(connector, { x: 0, y: 0 }, { id: 'c', rot: g.rot }), top = gearPorts(c).find((p) => p.id === 'top')!
  const rope = newRope([from, { x: 0, y: 0, attach: { gear: 'g', port }, ...(flip ? { flip } : {}) }, to], { id: 'r' })
  const items = [g, { ...c, x: eye.x - top.x, y: eye.y - top.y }, rope]
  const nodes = resolveNodes(rope, items)
  return { g, rope, items, nodes, way: nodes[1].way!, shape: ropeShape(nodes), local: nodes[1].way!.points.map((p) => gearLocal(g, p)) }
}
const UP = { x: 50, y: -60 }, RIGHT = { x: 90, y: 160 }, LEFT = { x: 10, y: 160 }

describe.each(Object.keys(REEVES).map((k) => k.split('/')))('%s', (kind, port) => {
  it('has the port, and an eye', () => {
    expect(gearType(kind)!.ports.map((p) => p.id)).toEqual([port, 'eye'])
  })
  it('lets the brake strand leave on the side where it goes, or on the other', () => {
    const end = (to: Vec, flip = false) => rig(kind, port, UP, to, {}, flip).local.at(-1)!.x
    expect(end(RIGHT)).toBeGreaterThan(5)
    expect(end(LEFT)).toBeLessThan(-5)
    expect(end(RIGHT, true)).toBeLessThan(0)
  })
  it('takes the same way when the rope was drawn from the other end', () => {
    const a = rig(kind, port, UP, RIGHT).way, b = rig(kind, port, RIGHT, UP).way
    ;[...b.points].reverse().forEach((p, i) => expect(dist(p, a.points[i])).toBeLessThan(0.01))
  })
  it.each([{}, { rot: 180 }, { rot: -70, scale: 1.5 }, { flip: true, scale: 0.6 }])('runs smoothly from strand to strand with %o', (over) => {
    for (const to of [RIGHT, LEFT, { x: 160, y: 30 }]) {
      const { shape, rope } = rig(kind, port, UP, to, over), s = shape.samples.filter((p, i, all) => !i || dist(p, all[i - 1]) > 0.3)
      expect(shape.mids).toHaveLength(rope.nodes.length - 1)
      expect(shape.d).not.toMatch(/NaN|undefined/)
      for (let i = 1; i < s.length; i++) expect(dist(s[i], s[i - 1])).toBeLessThan(14)
    }
  })
  it('is only for rope that goes on: a rope that ends there meets the port', () => {
    const { g, items } = rig(kind, port, UP, RIGHT)
    expect(resolveNodes(newRope([UP, { x: 0, y: 0, attach: { gear: g.id, port } }]), items)[1].way).toBeUndefined()
  })
})

it('goes round the neck of a figure-eight: in front of the neck, and behind the ring on both sides', () => {
  const { items, rope, g } = rig('figure-eight', 'ring', UP, RIGHT)
  const hidden = passesOf(rope, items).map((p) => ({ on: p.gear.id, at: p.hidden.map((q) => gearLocal(g, q)) }))
  expect(hidden.map((h) => h.on)).toEqual(['g', 'g'])
  expect(hidden.map((h) => Math.sign(h.at[0].x))).toEqual([-1, 1])
  // Beside the neck, the lower edge of the large ring lies between -7.5 and 0.6.
  for (const h of hidden) { const ys = h.at.map((p) => p.y); expect(Math.min(...ys)).toBeLessThan(-7.5); expect(Math.max(...ys)).toBeGreaterThan(0.6) }
})
it.each(CONNECTORS)('goes round a %s below a belay plate: one strand over the bar, and one behind it', (connector) => {
  const { items, rope, g, local } = rig('belay-plate', 'slot', UP, RIGHT, {}, false, connector)
  const [only, ...rest] = passesOf(rope, items)
  expect(rest).toEqual([])
  expect(only.gear.id).toBe('c')
  const ys = only.hidden.map((p) => gearLocal(g, p).y), eye = 18
  expect(Math.min(...ys)).toBeLessThan(eye - 5)
  expect(Math.max(...local.map((p) => p.y))).toBeGreaterThan(eye + 5)
})
