import { describe, expect, it } from 'vitest'
import { at, on, portOf, rope, seat, v } from '../cases/kit'
import { OWN } from '../examples/own'
import { zRigExample } from '../examples/z-rig'
import { newGear } from '../model/ops'
import type { Gear, GearLoad, Item, Rope, RopeLoad } from '../model/types'
import { loadsOf } from './loads'

const W = 0.981
const none: GearLoad = { efficiency: 100 }
const force = (items: Item[], id: string) => { const r = loadsOf(items).reactions.find((q) => q.id === id); return r ? Math.hypot(r.force.x, r.force.y) : 0 }

/** A load on a rope over a fixed pulley, down to a free end. */
function single(load: RopeLoad = {}, wheel: GearLoad = {}, kind = 'pulley'): Item[] {
  const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x, 400))
  return [top, m, rope('r', [on(m, 'eye'), on(top, 'wheel'), at(hub.x + 1, 400)], { load: { stretch: 0.5, ...load } })]
}
/** A 3:1 straight up: over the top pulley, back round the one on the rope grab, and up. */
function three(load: RopeLoad = {}, wheel: GearLoad = {}): Item[] {
  const top = seat('top', 'pulley', 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x, 600))
  const grab = seat('grab', 'rope-clamp', 'rope', v(hub.x, 400)), low = seat('low', 'pulley', 'eye', portOf(grab, 'eye'), { rot: 180, load: wheel }), link = seat('link', 'maillon', 'top', portOf(grab, 'eye'), { scale: 0.05 })
  return [top, m, grab, link, low, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(low, 'wheel'), at(portOf(low, 'wheel').x, -300)], { load: { stretch: 0.2, ...load } })]
}

describe('pulling, against cases worked out by hand', () => {
  it('gives what is left over on a plain haul, and leaves the load where it is', () => {
    const items = single({ end: 1.2 }, none), l = loadsOf(items), y = (all: Item[]) => all.find((i): i is Gear => i.id === 'm')!.y
    expect(l.pulled).toMatchObject({ does: 'raises' })
    expect(l.pulled!.surplus).toBeCloseTo(1.2 - W, 3)
    expect(Math.abs(y(l.items) - y(items))).toBeLessThan(6)
    // The pulley carries both strands.
    expect(force(items, 'top')).toBeCloseTo(2.4, 3)
    const less = loadsOf(single({ end: 0.4 }, none)).pulled!
    expect(less.does).toBe('sinks')
    expect(less.surplus).toBeCloseTo(0.4 - W, 3)
  })
  it('needs more to raise and less to hold, by the efficiency of the pulley', () => {
    const [h] = loadsOf(single({}, { efficiency: 80 })).hauls
    expect(h.raises).toBeCloseTo(W / 0.8, 2)
    expect(h.holds).toBeCloseTo(W * 0.8, 2)
  })
  it('keeps the load still in between, with the friction that it takes', () => {
    const items = single({ end: 1.05 }, { efficiency: 80 }), l = loadsOf(items)
    expect(l.pulled).toMatchObject({ does: 'stays', by: 'friction' })
    expect(force(items, 'top')).toBeCloseTo(W + 1.05, 2)
    expect(l.runs[0].parts.map((p) => p.tension)).toEqual([expect.closeTo(W, 2), expect.closeTo(1.05, 2)])
  })
  it('has friction help to hold a load that nobody pulls on', () => {
    // Just what the hand needs to hold: rope has run towards the load as it stretched.
    const items = single({}, { efficiency: 80 }), l = loadsOf(items), held = l.reactions.find((r) => r.kind === 'end')!
    expect(Math.abs(held.force.y)).toBeCloseTo(W * 0.8, 2)
    expect(l.hauls[0].holds).toBeCloseTo(W * 0.8, 2)
    expect(force(items, 'top')).toBeCloseTo(W * 1.8, 2)
    const t = loadsOf(three({}, { efficiency: 90 })).runs.at(-1)!.parts.at(-1)!.tension
    expect(t / (W / (1 + 1 / 0.9 + 1 / 0.81))).toBeCloseTo(1, 1)
  })
  it('has no friction where rope does not run', () => {
    // A carabiner in the middle of a sling between two bolts: both legs pull alike.
    const a = seat('a', 'hanger', 'eye', v(-100, 0)), b = seat('b', 'hanger', 'eye', v(100, 0)), clip = seat('clip', 'carabiner-lock', 'top', v(0, 150)), m = seat('m', 'load', 'eye', portOf(clip, 'bottom'))
    const items = [a, b, clip, m, rope('sling', [on(a, 'eye'), on(clip, 'top'), on(b, 'eye')])]
    expect(force(items, 'a')).toBeCloseTo(force(items, 'b'), 3)
    expect(loadsOf(items).runs[0].parts).toHaveLength(1)
  })
  it('multiplies the pull on a 3:1', () => {
    const p = loadsOf(three({ end: 0.5 }, none))
    expect(p.pulled!.surplus / (3 * 0.5 - W)).toBeCloseTo(1, 1)
    // F (1 + e + e²) = W with an efficiency e in both pulleys.
    const [h] = loadsOf(three({}, { efficiency: 90 })).hauls
    expect(h.raises / (W / (1 + 0.9 + 0.81))).toBeCloseTo(1, 1)
    expect(h.holds / (W / (1 + 1 / 0.9 + 1 / 0.81))).toBeCloseTo(1, 1)
  })
  it('loads the anchor with the whole pull when the load is stuck', () => {
    const items = three({ end: 2 }, none).map((i) => (i.id === 'm' ? ({ ...i, load: { jammed: true } } as Gear) : i)), l = loadsOf(items)
    expect(l.pulled!.surplus / (6 - W)).toBeCloseTo(1, 1)
    expect(force(items, 'top') / 4).toBeCloseTo(1, 1)
  })

  /** A trolley on a steep line, pulled up along it by a rope from its upper end. */
  function incline(pull?: number, tension = 12): Item[] {
    const a = seat('a', 'hanger', 'eye', v(-400, -300)), b = seat('b', 'hanger', 'eye', v(400, 300)), turn = seat('turn', 'hanger', 'eye', v(-400, -300 + 12))
    const trolley = newGear('trolley', { x: 0, y: 0 }, { id: 't', rot: 36.87, load: none }), m = seat('m', 'load', 'eye', portOf(trolley, 'eye'))
    const eye = portOf(trolley, 'eye')
    return [a, b, turn, trolley, m, rope('line', [on(a, 'eye'), on(trolley, 'left'), on(trolley, 'right'), on(b, 'eye')], { load: { stretch: 0.3, tension } }),
      rope('up', [on(trolley, 'eye'), at(eye.x - 320, eye.y - 240)], { load: { stretch: 0.3, end: pull } })]
  }
  it('holds the load along a guide line only, so that the line keeps carrying it', () => {
    const line = (items: Item[]) => loadsOf(items).runs.find((r) => r.rope === 'line')!.tension
    const [h] = loadsOf(incline()).hauls, slope = 0.6 * W
    // On a tight line the rope takes the part of the weight that points along it.
    expect(h.raises).toBeGreaterThan(slope * 0.85)
    expect(h.raises).toBeLessThan(slope * 1.15)
    const pulled = loadsOf(incline(1.2))
    expect(pulled.pulled).toMatchObject({ does: 'raises' })
    expect(pulled.pulled!.surplus).toBeCloseTo(1.2 - h.raises, 1)
    expect(line(incline(1.2)) / line(incline())).toBeCloseTo(1, 1)
  })

  it('leaves the load to the progress capture when the team lets go', () => {
    const items = single({ end: 0 }, {}, 'pulley-capture'), l = loadsOf(items)
    expect(l.pulled).toMatchObject({ does: 'stays', by: 'capture' })
    expect(force(items, 'top')).toBeCloseTo(W, 3)
    expect(l.hauls[0]).toMatchObject({ captured: true, holds: 0 })
    expect(loadsOf(single({ end: 0 }, { grip: false }, 'pulley-capture')).pulled!.does).toBe('sinks')
  })
  it('lets people pull on the rope in their hands', () => {
    const items = zRigExample().steps[1].items, with_ = (pull: number) => items.map((i) => (i.id === 'haul1' ? ({ ...i, load: { pull } } as Gear) : i))
    const l = loadsOf(items), [h] = l.hauls
    expect(h.hand.gear).toBe('haul1')
    expect(h.raises).toBeGreaterThan((190 * 0.00981) / 3)
    expect(loadsOf(with_(h.raises * 1.3)).pulled!.does).toBe('raises')
    expect(loadsOf(with_(h.raises * 0.8)).pulled).toMatchObject({ does: 'stays', by: 'capture' })
  })
})

it('stays in balance with every pull, in our examples', () => {
  for (const { design } of [...OWN, { design: zRigExample() }]) for (const s of design.steps) for (const { hand, raises } of loadsOf(s.items).hauls) for (const k of [0, 0.5, 1.5]) {
    const pull = raises * k, items = s.items.map((i): Item => (i.id === hand.gear ? ({ ...i, load: { pull } } as Gear) : !hand.gear && i.id === hand.rope ? ({ ...i, load: { [hand.id.endsWith('start') ? 'start' : 'end']: pull } } as Rope) : i)), l = loadsOf(items)
    expect(l.settled, `${design.title} ${hand.id} ${pull}`).toBe(true)
    expect(l.pulled!.does).toBe(k > 1 ? 'raises' : l.pulled!.does)
  }
})
