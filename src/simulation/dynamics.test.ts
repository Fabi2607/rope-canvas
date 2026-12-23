import { describe, expect, it } from 'vitest'
import { at, on, portOf, rope, seat, v } from '../cases/kit'
import { CASES } from '../cases'
import { GEAR_EXAMPLES } from '../examples/gear'
import { OWN } from '../examples/own'
import { zRigExample } from '../examples/z-rig'
import type { Gear, GearLoad, Item, Rope, RopeLoad } from '../model/types'
import { momentOf, type Moment } from './dynamics'
import { loadsOf } from './loads'
import type { Hand } from './network'
import { placeAt } from './solve'

const W = 0.981, none: GearLoad = { efficiency: 100 }
const pull = (m: Moment, id: string) => { const f = m.reactions.get(id); return f ? Math.hypot(f.x, f.y) : 0 }
function single(end?: number, wheel: GearLoad = none, kind = 'pulley'): Item[] {
  const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x, 400))
  return [top, m, rope('r', [on(m, 'eye'), on(top, 'wheel'), at(hub.x + 1, 400)], { load: { stretch: 0.5, end } })]
}
function three(load: RopeLoad, wheel: GearLoad = none, kind = 'pulley'): Item[] {
  const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x, 600))
  const grab = seat('grab', 'rope-clamp', 'rope', v(hub.x, 400)), low = seat('low', 'pulley', 'eye', portOf(grab, 'eye'), { rot: 180, load: wheel }), link = seat('link', 'maillon', 'top', portOf(grab, 'eye'), { scale: 0.05 })
  return [top, m, grab, link, low, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(low, 'wheel'), at(portOf(low, 'wheel').x, -300)], { load: { stretch: 0.2, ...load } })]
}

describe('one step in time, against cases worked out by hand', () => {
  it('speeds a load up by what is left over', () => {
    for (const end of [0, 0.4, 1.2]) {
      const m = momentOf(single(end))
      expect(m.settled).toBe(true)
      expect(m.moving[0].force.y).toBeCloseTo(W - end, 2)
      expect(pull(m, 'top')).toBeCloseTo(2 * end, 2)
    }
  })
  it('gains three to one, and free fall without a pull', () => {
    expect(momentOf(three({ end: 0.6 })).moving[0].force.y).toBeCloseTo(W - 1.8, 2)
    expect(momentOf(three({ end: 0 })).moving[0].acceleration).toBeCloseTo(9.81, 1)
  })
  it('has friction hold in between, and work against the way rope runs', () => {
    const wheel = { efficiency: 80 }
    expect(momentOf(single(undefined, wheel)).tension[0]).toEqual([expect.closeTo(W, 2), expect.closeTo(0.8 * W, 2)])
    for (const end of [0.82 * W, W, 1.2 * W]) expect(momentOf(single(end, wheel)).moving).toEqual([])
    expect(momentOf(single(1.5, wheel)).moving[0].force.y).toBeCloseTo(W - 0.8 * 1.5, 2)
    expect(momentOf(single(0.5, wheel)).moving[0].force.y).toBeCloseTo(W - 0.5 / 0.8, 2)
  })
  it('stops rope one way at a capture', () => {
    for (const lets of [undefined, 'end'] as const) {
      expect(momentOf(single(0, { ...none, lets }, 'pulley-capture')).moving).toEqual([])
      expect(momentOf(single(1.5, { ...none, lets }, 'pulley-capture')).moving[0].force.y).toBeCloseTo(W - 1.5, 2)
    }
    expect(momentOf(single(1.5, { ...none, lets: 'start' }, 'pulley-capture')).moving).toEqual([])
    expect(momentOf(single(0, { ...none, lets: 'start' }, 'pulley-capture')).moving[0].force.y).toBeCloseTo(W, 2)
  })
  it('sets a load in a sling off along the sling, whatever pulls at its top from the side', () => {
    // A ring between two ropes at 45 degrees, with the load 100 below it. Each rope carries W / √2 at rest.
    const a = seat('a', 'hanger', 'eye', v(-300, 0)), ring = seat('ring', 'maillon', 'top', v(0, 300)), m = seat('m', 'load', 'eye', v(0, 400)), top = v(300, 0)
    const at_ = (end?: number) => momentOf([a, ring, m, rope('l', [on(a, 'eye'), on(ring, 'top')], { load: { stretch: 0.2 } }), rope('r', [on(ring, 'top'), at(top.x, top.y)], { load: { stretch: 0.2, end } }), rope('s', [on(ring, 'bottom'), on(m, 'eye')], { load: { stretch: 0.2 } })])
    expect(at_().moving).toEqual([])
    // Half the pull: the ring weighs nothing and can only be in balance if the sling carries half as much, so half the weight is left.
    const { force } = at_(W / Math.SQRT2 / 2).moving[0]
    expect(force.x).toBeCloseTo(0, 1)
    expect(force.y).toBeCloseTo(W / 2, 1)
  })
  it('runs two loads against each other over a pulley', () => {
    const top = seat('top', 'pulley', 'eye', v(0, 0), { load: { fixed: true, ...none } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x - 11, 400)), c = seat('c', 'load', 'eye', v(hub.x + 11, 250), { load: { mass: 60 } })
    const l = momentOf([top, m, c, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(c, 'eye')], { load: { stretch: 0.5 } })])
    // a = g (m1 - m2) / (m1 + m2)
    expect(l.moving.map((x) => [x.id, x.acceleration])).toEqual([['m', expect.closeTo(9.81 / 4, 2)], ['c', expect.closeTo(9.81 / 4, 2)]])
    expect(l.tension[0][0]).toBeCloseTo((2 * 100 * 60 * 0.00981) / 160, 2)
  })
})

/** Where rope passes something, its tensions differ by more than friction takes there. */
function impossible({ net, tension, pose }: Moment): string[] {
  return net.runs.flatMap((r, i) => r.passes.flatMap((p, k) => {
    const [a, b, c] = r.places.slice(k, k + 3).map((q) => placeAt(net, pose, q)), u = [b.x - a.x, b.y - a.y], w = [c.x - b.x, c.y - b.y], l = Math.hypot(...u) * Math.hypot(...w) || 1
    const keeps = Math.pow(p.keeps, Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / l))) / Math.PI), [t, next] = [tension[i][k], tension[i][k + 1]], more = (x: number, y: number) => x * keeps > y * 1.02 + 0.015
    return ((!p.stops || p.lets === 1) && more(next, t)) || ((!p.stops || p.lets === -1) && more(t, next)) ? [`${p.id}: ${t} and ${next}`] : []
  }))
}
/** Where the app and this step tell of other motion, and why. A new entry needs a reason. */
const KNOWN = [
  // A load on a line that is pulled tighter goes a short way and rests again: the app tells of the first moment, the step of where it leads.
  /^pulleys 2, line\//,
  // The stretcher hangs in a short sling, which can only pull along itself. So it sets off straight up or down, as the
  // step says. The app holds it on the path it takes later on, where the sling leans.
  /^shaft-exit 1, (below|haul1)/,
]
describe('against what the app reckons', () => {
  const told = (items: Item[], h: Hand, pull: number) => items.map((i): Item => (i.id === h.gear ? ({ ...i, load: { ...(i as Gear).load, pull } } as Gear) : !h.gear && i.id === h.rope ? ({ ...i, load: { ...(i as Rope).load, [h.id.endsWith('start') ? 'start' : 'end']: pull } } as Rope) : i))
  it.each([...OWN, ...GEAR_EXAMPLES, { id: 'z-rig', design: zRigExample() }, ...CASES].map((c) => [c.id, c] as const))('%s', (_, c) => {
    c.design.steps.forEach((s, k) => {
      const same = (items: Item[], say: string) => {
        const l = loadsOf(items), m = momentOf(items)
        expect(m.settled, say).toBe(true)
        expect(impossible(m), say).toEqual([])
        if (KNOWN.some((r) => r.test(say))) return l
        for (const id of new Set([...l.moving, ...m.moving].map((x) => x.id))) {
          const [a, b] = [l, m].map((x) => x.moving.find((y) => y.id === id)?.force ?? { x: 0, y: 0 })
          expect(Math.hypot(a.x - b.x, a.y - b.y), `${say}: ${id}`).toBeLessThan(0.05)
        }
        return l
      }
      for (const h of same(s.items, `${c.id} ${k + 1}`).hauls) for (const f of [0, 0.5, 0.95, 1.5]) { const p = (h.blocked ? Math.max(h.holds, 1) : h.raises) * f; same(told(s.items, h.hand, p), `${c.id} ${k + 1}, ${h.hand.id} pulls ${p}`) }
    })
  }, 60000)
})
