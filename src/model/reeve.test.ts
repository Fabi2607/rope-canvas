import { afterEach, describe, expect, it } from 'vitest'
import { backOrder, locksOf, spineOf } from './bars'
import { CATALOG, gearType } from './catalog'
import { add, dist, gearLocal, gearPorts, resolveNodes, ropeShape } from './geometry'
import { connectedGear, equipment, newDesign, newGear, newRope, snapMove } from './ops'
import { installProducts, type Product } from './products'
import { REEVES, SLOTS } from './reeve'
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
    expect(gearType(kind)!.ports.map((p) => p.id)).toEqual(expect.arrayContaining([port, 'eye']))
  })
  it.runIf(REEVES[`${kind}/${port}`].edge)('lets the brake strand leave on the side where it goes, or on the other', () => {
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
it('goes through a Radeberger Haken on one side only, and the turns round its arm lie in front of those behind it', () => {
  const at = (port: string, to: Vec, flip = false, over: Partial<Gear> = {}) => rig('radeberger-haken', port, UP, to, over, flip)
  for (const port of ['rope', 'locked']) {
    for (const to of [RIGHT, LEFT]) expect(at(port, to).local.at(-1)!.x).toBeGreaterThan(40)
    // The other strand is the one to the anchor.
    expect(at(port, RIGHT, true).local[0].x).toBeGreaterThan(40)
    expect(at(port, RIGHT, false, { flip: true }).way.points.at(-1)!.x).toBeLessThan(50)
  }
  const turns = (port: string) => { const { items, rope, g } = at(port, RIGHT); return passesOf(rope, items).filter((p) => p.front && p.front.points.map((q) => gearLocal(g, q)).some((q) => q.x > 25 && q.y > -10)).length }
  expect([turns('rope'), turns('locked')]).toEqual([0, 3])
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

describe.each(Object.keys(SLOTS).map((k) => k.split('/')))('%s, slot on the %s', (kind, port) => {
  const LOCKS = CONNECTORS.filter((k) => spineOf(newGear(k, { x: 0, y: 0 })))
  const setup = (load: Vec, brake: Vec, connector = 'carabiner-lock', flip = false) => {
    const g = newGear(kind, { x: 50, y: 40 }, { id: 'g' }), lock = gearPorts(g).find((p) => p.lock)!
    const c = newGear(connector, { x: 0, y: 0 }, { id: 'c', rot: -90 }), side = spineOf(c)!
    const on = { ...c, x: lock.x - side.x, y: lock.y - side.y }
    const rope = newRope([load, { x: 0, y: 0, attach: { gear: 'g', port }, ...(flip ? { flip } : {}) }, brake], { id: 'r' })
    return { g, on, rope, items: [on, g, rope], way: resolveNodes(rope, [on, g, rope])[1].way! }
  }
  const DOWN = { x: 50 + SLOTS[`${kind}/${port}`].x, y: 200 }, ASIDE = { x: 160, y: 120 }

  it.each(LOCKS)('takes a %s across it, on the right side of the plate', (connector) => {
    const { g, on } = setup(DOWN, ASIDE, connector), away = { ...on, x: on.x + 4, y: on.y - 3 }
    const s = snapMove([g, away], new Set(['c']), { x: 0, y: 0 }, 12, 0).delta
    expect(dist(add(away, s), on)).toBeLessThan(0.01)
    expect(locksOf([g, on])).toHaveLength(1)
    expect(connectedGear([g, on], 'g').has('c')).toBe(true)
    const behind = gearPorts(g).find((p) => p.lock)!.lock === 'behind'
    for (const order of [[g, on], [on, g]]) expect(backOrder(order).map((x) => x.id)).toEqual(behind ? ['c', 'g'] : ['g', 'c'])
  })
  it('puts the strand that hangs along the plate above the brake strand, however the rope was drawn', () => {
    const { top } = SLOTS[`${kind}/${port}`]
    /** Which end of the way goes in at the top of the slot: the one where the turn begins, eight points from the end. */
    const topAt = (w: ReturnType<typeof setup>['way'], g: Gear) => (Math.abs(gearLocal(g, w.points[8]).y - top) < 0.01 ? 0 : 1)
    const a = setup(DOWN, ASIDE), b = setup(ASIDE, DOWN), c = setup(DOWN, ASIDE, undefined, true)
    expect([topAt(a.way, a.g), topAt(b.way, b.g), topAt(c.way, c.g)]).toEqual([0, 1, 1])
  })
  it('hides what lies on the other side of the plate, and leaves the rope over the connector in front', () => {
    const { items, rope, g } = setup(DOWN, ASIDE), passes = passesOf(rope, items)
    if (SLOTS[`${kind}/${port}`].strands === 'front') expect(passes.map((p) => p.gear.id)).toEqual(['g'])
    else {
      expect(passes.map((p) => p.gear.id)).toEqual(['g', 'g', 'c', 'c'])
      const over = passes[3].front!.points.map((p) => gearLocal(g, p).y)
      expect(Math.min(...over)).toBeLessThan(-5)
      expect(Math.max(...over)).toBeGreaterThan(5)
    }
  })
})

describe('a product with a way of its own', () => {
  const TIED: Product = {
    id: 'acme-tied', kind: 'bobbin', brand: 'Acme', name: 'T1, tied off', listed: 'T1', spec: '', box: [-20, -42, 14, 42],
    ports: [{ id: 'upper', x: 1, y: -20, r: 8 }, { id: 'lower', x: 1, y: 0, r: 8 }, { id: 'eye', x: 0, y: 32 }],
    way: { ports: ['upper', 'lower'], line: [[-8, -30], [0, 10], [10, -20], [0, 30, 'front'], [-14, 44, 'clip'], [-14, 10, 'behind'], [14, 0]], spur: [[-8, -30], [0, 10], [14, 20]] },
  }
  afterEach(() => installProducts([]))
  const through = (ports: string[], connector = 'carabiner-lock', from: Vec = { x: 0, y: -120 }, to: Vec = { x: 20, y: 150 }) => {
    installProducts([TIED])
    const g = newGear('bobbin', { x: 0, y: 0 }, { id: 'g', model: TIED.id }), c = newGear(connector, { x: 0, y: 32 + 23.5 }, { id: 'c' })
    const rope = newRope([from, ...ports.map((port) => ({ x: 0, y: 0, attach: { gear: 'g', port } })), to], { id: 'r' }), items = [g, c, rope], nodes = resolveNodes(rope, items)
    return { items, rope, nodes, shape: ropeShape(nodes) }
  }
  it('leads the rope along it once, whichever ports hold it and in whatever order', () => {
    const one = through(['upper']).nodes[1].way!.points
    for (const ports of [['lower'], ['upper', 'lower'], ['lower', 'upper']]) {
      const { nodes, shape, rope } = through(ports)
      expect(nodes[1].way!.points, ports.join()).toEqual(one)
      expect(shape.mids).toHaveLength(rope.nodes.length - 1)
      expect(shape.d).not.toMatch(/NaN|undefined/)
      // The second port adds nothing: the rope goes on from the end of the way.
      const s = shape.samples.filter((p, i, all) => !i || dist(p, all[i - 1]) > 0.3), end = s.findIndex((p) => dist(p, one.at(-1)!) < 0.6)
      expect(s.slice(end).every((p) => p.x > 5 && p.y > -5), ports.join()).toBe(true)
    }
  })
  it('takes the strand from above as the one to the anchor, from whichever end the rope was drawn', () => {
    const a = through(['lower', 'upper']).nodes[1].way!.points, b = through(['lower', 'upper'], undefined, { x: 20, y: 150 }, { x: 0, y: -120 }).nodes[1].way!.points
    expect([...b].reverse()).toEqual(a)
  })
  it('goes round the spur of a braking carabiner in its own way', () => {
    expect(through(['upper'], 'carabiner-braking').nodes[1].way!.points.at(-1)).toEqual({ x: 14, y: 20 })
    expect(through(['upper']).nodes[1].way!.points.at(-1)).toEqual({ x: 14, y: 0 })
  })
  it('lies behind the device in one place and behind the carabiner in another', () => {
    const { rope, items } = through(['lower', 'upper'])
    expect(passesOf(rope, items).map((p) => p.gear.id)).toEqual(['g', 'c'])
  })
  it('lays a strand on its way behind the device over the strand to the anchor, from whichever end the rope was drawn', () => {
    // Down on the left, and later across that strand to the back.
    const way: Product['way'] = { ports: ['upper'], line: [[-8, -30], [-8, 0], [0, 12], [12, 0], [20, 20, 'front'], [-20, 20, 'front'], [-18, -4], [-4, -12, 'behind'], [16, -12]] }
    for (const [from, to] of [[{ x: -8, y: -120 }, { x: 40, y: 0 }], [{ x: 40, y: 0 }, { x: -8, y: -120 }]]) {
      installProducts([{ ...TIED, way }])
      const g = newGear('bobbin', { x: 0, y: 0 }, { id: 'g', model: TIED.id }), rope = newRope([from, { x: 0, y: 0, attach: { gear: 'g', port: 'upper' } }, to], { id: 'r' })
      const on = passesOf(rope, [g, rope]).flatMap((p) => (p.front ? [p.front.points] : []))
      expect(on).toHaveLength(2)
      expect(on[0].some((p) => dist(p, { x: -8, y: -30 }) < 0.1)).toBe(true)
      expect(on[1].some((p) => dist(p, { x: -18, y: -4 }) < 0.1)).toBe(true)
    }
  })
  it('is the same device in the equipment list', () => {
    const d = newDesign('x')
    d.steps[0].items = through(['upper']).items
    expect(equipment(d).gear.map((r) => r.name)).toContain('Acme T1')
  })
})

describe.each(['bobbin-tied', 'bobbin-braking-tied'])('%s', (kind) => {
  const rig = (connector: string, ports: string[]) => {
    const g = newGear(kind, { x: 0, y: 0 }, { id: 'g' }), c = newGear(connector, { x: 0, y: 26 + 23.5 }, { id: 'c' })
    const rope = newRope([{ x: -4, y: -120 }, ...ports.map((port) => ({ x: 0, y: 0, attach: { gear: 'g', port } })), { x: 24, y: 150 }], { id: 'r' })
    return { rope, items: [g, c, rope] }
  }
  it.each([['carabiner-lock', 1], ['carabiner-pear', 1], ['carabiner-braking', 2]])('leads the rope behind the %s twice and behind itself, whichever pulley it is on', (connector, turns) => {
    for (const ports of [['upper'], ['lower'], ['lower', 'upper'], ['upper', 'lower']]) {
      const { rope, items } = rig(connector, ports), hidden = new Map(passesOf(rope, items).map((p) => [p.hidden, p.gear.id]))
      expect([...hidden.values()].filter((id) => id === 'c'), ports.join()).toHaveLength(2)
      expect([...hidden.values()].filter((id) => id === 'g'), ports.join()).toHaveLength(turns)
    }
  })
  it('is the plain device in the equipment list', () => {
    const d = newDesign('x')
    d.steps[0].items = rig('carabiner-lock', ['lower', 'upper']).items
    expect(equipment(d).gear.map((r) => r.name)).toContain(gearType(kind.replace('-tied', ''))!.name)
  })
})
