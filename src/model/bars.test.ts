import { describe, expect, it } from 'vitest'
import { backOrder, clipsOf, knotOn } from './bars'
import { lineOf } from './carabiners'
import { CATALOG } from './catalog'
import { barHalf, dist, gearPorts, linkPoint } from './geometry'
import { TIED, isHitch, loopsOf, type Tied } from './knots'
import { connectedGear, newGear, snapMove } from './ops'
import type { Vec } from './types'

const HITCHES = Object.keys(TIED).filter(isHitch)
const CONNECTORS = CATALOG.filter((c) => c.category === 'Connectors' && lineOf(c.kind)).map((c) => c.kind)

/** Where strands pass from the front to the back or the other way. */
const turns = (t: Tied): Vec[] => t.strands.flatMap((s) => s.slice(1).flatMap((b, i) => (s[i][2] > 0 !== b[2] > 0 ? [{ x: (s[i][0] + b[0]) / 2, y: (s[i][1] + b[1]) / 2 }] : [])))
const inside = (p: Vec, ring: Vec[]) => ring.reduce((odd, a, i) => { const b = ring[(i + 1) % ring.length]; return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !odd : odd }, false)

it('knows the hitches, and the bars of all connectors but the swivel and the quickdraw sling, which have eyes', () => {
  expect(HITCHES.sort()).toEqual(['clove-hitch', 'double-munter', 'girth-hitch', 'halterbund', 'munter-hitch', 'munter-mule-overhand', 'munter-tied-off'])
  expect(CONNECTORS).toHaveLength(CATALOG.filter((c) => c.category === 'Connectors').length - 2)
})

describe.each(CONNECTORS)('on a %s', (kind) => {
  it.each(HITCHES)('every turn of a %s goes through the opening, close to the bar', (hitch) => {
    for (const end of ['top', 'bottom']) for (const rot of [0, 65]) {
      // A hitch hangs from the end it is on.
      const c = newGear(kind, { x: 100, y: 50 }, { id: 'c', rot }), p = gearPorts(c).find((q) => q.id === end)!
      const h = newGear(hitch, p, { id: 'h', rot: rot + (end === 'top' ? 180 : 0) })
      const t = knotOn(h, [c, h])!
      expect(t).toBeDefined()
      const s = end === 'top' ? -1 : 1, port = CATALOG.find((e) => e.kind === kind)!.ports.find((q) => q.id === end)!
      const ring = lineOf(kind)!.map(([x, y]) => ({ x: s * (x - port.x), y: s * (y - port.y) }))
      const through = turns(t).filter((q) => inside(q, ring))
      expect(through.length, `${end} ${rot}`).toBe(turns(TIED[hitch as keyof typeof TIED]).filter((q) => q.y < 0).length)
      for (const q of through) expect(Math.min(...ring.map((r) => Math.hypot(r.x - q.x, r.y - q.y))), `${end} ${rot}`).toBeLessThan(11)
    }
  })
})

it('leaves a hitch as it is away from a bar, and across one', () => {
  const c = newGear('carabiner-lock', { x: 0, y: 0 }, { id: 'c' }), p = gearPorts(c).find((q) => q.id === 'bottom')!
  expect(knotOn(newGear('munter-hitch', { x: 0, y: 80 }, { id: 'h' }), [c])).toBeUndefined()
  expect(knotOn(newGear('munter-hitch', p, { id: 'h', rot: 90 }), [c])).toBeUndefined()
})

it('draws what lies behind a connector first, whichever was placed first', () => {
  const c = newGear('carabiner-lock', { x: 0, y: 0 }, { id: 'c' }), p = gearPorts(c).find((q) => q.id === 'bottom')!
  for (const kind of ['munter-hitch', 'eight-loop']) {
    const k = newGear(kind, p, { id: 'k' })
    expect(backOrder([c, k]).map((g) => g.id)).toEqual(['k', 'c'])
    expect(backOrder([k, c]).map((g) => g.id)).toEqual(['k', 'c'])
  }
  expect(backOrder([c, newGear('eight-loop', { x: 90, y: 90 }, { id: 'k' })]).map((g) => g.id)).toEqual(['c', 'k'])
})

const LOOPED = ['eight-loop', 'bowline', 'overhand-loop', 'slip-loop', 'butterfly', 'bowline-bight', 'eight-bend-loop', 'double-eight-loops', 'eight-three-loops', 'load-sharing-knot', 'munter-tied-off', 'munter-mule-overhand']
describe.each(CONNECTORS)('loops on a %s', (kind) => {
  it.each(LOOPED)('each loop of a %s goes to the back in the opening, and comes out clear of the bar', (knot) => {
    const k = newGear(knot, { x: 0, y: 0 }, { id: 'k' })
    for (const { id, at, turns } of loopsOf(knot)) for (const scale of [0.8, 1, 1.5]) for (const tilt of [-20, 0, 20]) {
      // The connector pulls away from the knot.
      const tip = TIED[knot as keyof typeof TIED]?.strands[turns[0].strand][turns[0].tip] ?? [0, -6]
      const down = tip[1] > at.y, c = newGear(kind, { x: 0, y: 0 }, { id: 'c', scale, rot: tilt + (down ? 180 : 0) }), p = gearPorts(c).find((q) => q.id === 'bottom')!
      const on = { ...c, x: at.x - p.x, y: at.y - p.y }, t = knotOn(k, [on, k])!, port = CATALOG.find((e) => e.kind === kind)!.ports.find((q) => q.id === 'bottom')!
      const ring = lineOf(kind)!.map(([x, y]) => { const a = (on.rot * Math.PI) / 180, u = (x - port.x) * scale, v = (y - port.y) * scale; return { x: at.x + u * Math.cos(a) - v * Math.sin(a), y: at.y + u * Math.sin(a) + v * Math.cos(a) } })
      const loop = t.loops.find((l) => l.id === id)!, what = `${id} ${scale} ${tilt}`
      expect(loop.behind, what).toHaveLength(turns.length)
      loop.behind!.forEach((b, n) => {
        const s = t.strands[b.strand], ends = [b.from, b.to].map((i) => ({ x: s[i][0], y: s[i][1] })), near = Math.abs(b.from - loop.turns[n].tip) < Math.abs(b.to - loop.turns[n].tip) ? 0 : 1
        expect(inside(ends[near], ring), `${what} in`).toBe(true)
        expect(inside(ends[1 - near], ring), `${what} out`).toBe(false)
      })
    }
  })
})

describe('connectors in eyes', () => {
  const EYES = CATALOG.flatMap((c) => c.ports.filter((p) => p.hole).map((p) => [c.kind, p.id] as const))
  const port = (g: ReturnType<typeof newGear>, id: string) => gearPorts(g).find((p) => p.id === id)!
  it('knows an eye on all gear that is clipped to something', () => {
    // Nothing is clipped into these: they only touch rope, or have no port at all. Round a tree goes a sling.
    const without = CATALOG.filter((c) => !['Knots', 'Marks'].includes(c.category) && !c.rope && !c.ports.some((p) => p.hole || p.bar || p.post)).map((c) => c.kind)
    expect(without).toEqual(['self-drilling-anchor', 'edge-roller', 'foot-ascender', 'hand', 'spineboard', 'scoop-stretcher', 'vacuum-mattress', 'rope-protector', 'rock', 'drill', 'hammer', 'wedge', 'bolt-setter', 'landing-site', 'telephone', 'cable-reel', 'heated-shelter', 'radio-node'])
  })
  it.each(EYES)('every connector goes through the %s at its %s, in either order', (kind, id) => {
    const g = newGear(kind, { x: 40, y: 30 }, { id: 'g', rot: 20 }), p = port(g, id)
    for (const k of CONNECTORS) for (const end of ['top', 'bottom']) {
      const c = newGear(k, { x: 0, y: 0 }, { id: 'c' }), q = port(c, end), on = { ...c, x: p.x - q.x, y: p.y - q.y }
      for (const order of [[g, on], [on, g]]) expect(clipsOf(order).filter((x) => dist(x.at, p) < 0.01).map((x) => [x.connector.id, x.gear.id])).toEqual([['c', 'g']])
      expect(clipsOf([g, { ...on, ghost: true }])).toEqual([])
      expect(clipsOf([g, { ...on, x: on.x + 30 }]).filter((x) => dist(x.at, p) < 0.01)).toEqual([])
    }
  })
  it('links connectors when one is dragged to the end of another', () => {
    for (const a of CONNECTORS) for (const b of CONNECTORS) {
      const upper = newGear(a, { x: 0, y: 0 }, { id: 'a' }), low = port(upper, 'bottom'), lower = newGear(b, { x: 0, y: 0 }, { id: 'b' }), top = port(lower, 'top')
      const s = snapMove([upper, lower], new Set(['b']), { x: low.x - top.x + 2, y: low.y - top.y + 1 }, 12, 0)
      const placed = { ...lower, x: s.delta.x, y: s.delta.y }, to = linkPoint(upper, low, barHalf(lower, top))
      expect(dist(port(placed, 'top'), to), `${b} in ${a}`).toBeLessThan(0.01)
      expect(clipsOf([upper, placed])).toHaveLength(1)
      expect(connectedGear([upper, placed], 'a').has('b'), `${b} in ${a}`).toBe(true)
    }
  })
})
