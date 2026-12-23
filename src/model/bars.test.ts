import { describe, expect, it } from 'vitest'
import { backOrder, hitchOn } from './bars'
import { lineOf } from './carabiners'
import { CATALOG } from './catalog'
import { gearPorts } from './geometry'
import { TIED, isHitch, type Tied } from './knots'
import { newGear } from './ops'
import type { Vec } from './types'

const HITCHES = Object.keys(TIED).filter(isHitch)
const CONNECTORS = CATALOG.filter((c) => c.category === 'Connectors' && lineOf(c.kind)).map((c) => c.kind)

/** Where strands pass from the front to the back or the other way. */
const turns = (t: Tied): Vec[] => t.strands.flatMap((s) => s.slice(1).flatMap((b, i) => (s[i][2] > 0 !== b[2] > 0 ? [{ x: (s[i][0] + b[0]) / 2, y: (s[i][1] + b[1]) / 2 }] : [])))
const inside = (p: Vec, ring: Vec[]) => ring.reduce((odd, a, i) => { const b = ring[(i + 1) % ring.length]; return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !odd : odd }, false)

it('knows the hitches, and the bars of all connectors but the swivel', () => {
  expect(HITCHES.sort()).toEqual(['clove-hitch', 'double-munter', 'girth-hitch', 'halterbund', 'munter-hitch', 'munter-mule-overhand', 'munter-tied-off'])
  expect(CONNECTORS).toHaveLength(CATALOG.filter((c) => c.category === 'Connectors').length - 1)
})

describe.each(CONNECTORS)('on a %s', (kind) => {
  it.each(HITCHES)('every turn of a %s goes through the opening, close to the bar', (hitch) => {
    for (const end of ['top', 'bottom']) for (const rot of [0, 65]) {
      // A hitch hangs from the end it is on.
      const c = newGear(kind, { x: 100, y: 50 }, { id: 'c', rot }), p = gearPorts(c).find((q) => q.id === end)!
      const h = newGear(hitch, p, { id: 'h', rot: rot + (end === 'top' ? 180 : 0) })
      const t = hitchOn(h, [c, h])!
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
  expect(hitchOn(newGear('munter-hitch', { x: 0, y: 80 }, { id: 'h' }), [c])).toBeUndefined()
  expect(hitchOn(newGear('munter-hitch', p, { id: 'h', rot: 90 }), [c])).toBeUndefined()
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
