import { describe, expect, it } from 'vitest'
import { at, on, portOf, rope, seat, v } from '../cases/kit'
import { CASES } from '../cases'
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

describe('a rope below a load that hangs from an anchor', () => {
  const deviation = OWN.find((e) => e.id === 'deviation')!.design.steps[1].items
  const tail = (end?: number) => deviation.map((i): Item => (i.id === 'main' ? ({ ...i, load: { end } } as Rope) : i))
  it('claims nothing when its tail is let go, and changes no force', () => {
    const l = loadsOf(tail(0))
    expect(l.settled).toBe(true)
    expect(l.pulled).toBeUndefined()
    expect(l.hauls).toEqual([])
    expect(force(tail(0), 'bolt')).toBeCloseTo(force(tail(), 'bolt'), 1)
  })
  it('hands a pull on its tail on to the anchors', () => {
    for (const pull of [0.3, 2]) {
      const l = loadsOf(tail(pull)), up = l.reactions.filter((r) => r.kind === 'gear').reduce((s, r) => s + r.force.y, 0), down = l.reactions.find((r) => r.kind === 'end')!
      expect(l.pulled).toBeUndefined()
      expect(up).toBeCloseTo(90 * 0.00981 - down.force.y, 3)
      expect(up).toBeGreaterThan(90 * 0.00981 + 0.9 * pull)
    }
  })
  it('still says that a load sinks when what holds it lets go', () => {
    expect(loadsOf(single({ end: 0 })).pulled).toMatchObject({ does: 'sinks' })
  })
})

describe('what would set loads moving, against cases worked out by hand', () => {
  const a = (l: ReturnType<typeof loadsOf>, id: string) => l.moving.find((m) => m.id === id)!
  const pair = (left: number, right: number) => {
    const top = seat('top', 'pulley', 'eye', v(0, 0), { load: { fixed: true, ...none } }), hub = portOf(top, 'wheel')
    return [top, seat('m', 'load', 'eye', v(hub.x - 11, 400), { load: { mass: left } }), seat('c', 'load', 'eye', v(hub.x + 11, 250), { load: { mass: right } })]
  }
  it('is nothing while the system is at rest', () => {
    expect(loadsOf(single({}, none)).moving).toEqual([])
    expect(loadsOf(single({ end: W }, none)).moving).toEqual([])
  })
  it('is weight and pull on a plain haul', () => {
    const up = a(loadsOf(single({ end: 1.2 }, none)), 'm'), down = a(loadsOf(single({ end: 0.5 }, none)), 'm'), free = a(loadsOf(single({ end: 0 }, none)), 'm')
    expect(up.force.y).toBeCloseTo(W - 1.2, 3)
    expect(up.acceleration).toBeCloseTo((1.2 - W) * 10, 2)
    expect(down.force.y).toBeCloseTo(W - 0.5, 3)
    expect(free.acceleration).toBeCloseTo(9.81, 2)
  })
  it('is shared by weight between two loads on one rope', () => {
    const [top, m, c] = pair(100, 60), l = loadsOf([top, m, c, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(c, 'eye')], { load: { stretch: 0.5 } })]), g = (9.81 * 40) / 160
    for (const id of ['m', 'c']) expect(a(l, id).acceleration).toBeCloseTo(g, 1)
    expect(a(l, 'm').force.y).toBeCloseTo((100 * g) / 1000, 2)
    expect(a(l, 'c').force.y).toBeCloseTo((-60 * g) / 1000, 2)
  })
  it('leaves out a load that is stuck, and lets what nothing holds fall', () => {
    const stuck = single({ end: 1.2 }, none).map((i): Item => (i.id === 'm' ? ({ ...i, load: { jammed: true } } as Gear) : i))
    expect(loadsOf(stuck).moving).toEqual([])
    const bolt = seat('b', 'hanger', 'eye', v(300, 0)), hung = seat('h', 'load', 'eye', v(300, 200)), [, m, c] = pair(100, 60)
    const l = loadsOf([bolt, hung, rope('s', [on(bolt, 'eye'), on(hung, 'eye')]), m, c, rope('r', [on(m, 'eye'), on(c, 'eye')])])
    expect(l.moving.map((x) => [x.id, x.acceleration])).toEqual([['m', expect.closeTo(9.81, 5)], ['c', expect.closeTo(9.81, 5)]])
  })
  it('adds up on every load: pulls, weight and what is left over', () => {
    const l = loadsOf(three({ end: 0.6 }, none))
    expect(a(l, 'm').force.y).toBeCloseTo(W - 1.8, 2)
  })
})

it('stays in balance with every pull, in our examples', () => {
  for (const { design } of [...OWN, { design: zRigExample() }]) for (const s of design.steps) for (const { hand, raises } of loadsOf(s.items).hauls) for (const k of [0, 0.5, 1.5]) {
    const pull = raises * k, items = s.items.map((i): Item => (i.id === hand.gear ? ({ ...i, load: { pull } } as Gear) : !hand.gear && i.id === hand.rope ? ({ ...i, load: { [hand.id.endsWith('start') ? 'start' : 'end']: pull } } as Rope) : i)), l = loadsOf(items)
    expect(l.settled, `${design.title} ${hand.id} ${pull}`).toBe(true)
    expect(l.pulled!.does).toBe(k > 1 ? 'raises' : l.pulled!.does)
  }
})

describe('a counterweight over a pulley, against cases worked out by hand', () => {
  /** Two loads on a rope over a pulley, in kilograms. */
  function over(a: number, b: number, wheel: GearLoad = {}, kind = 'pulley'): Item[] {
    const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel')
    const m = seat('m', 'load', 'eye', v(hub.x - 11, 400), { load: { mass: a } }), c = seat('c', 'rescuer-hanging', 'harness', v(hub.x + 11, 250), { load: { mass: b } })
    return [top, m, c, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(c, 'harness')], { load: { stretch: 0.5 } })]
  }
  const y = (all: Item[], id: string) => all.find((i): i is Gear => i.id === id)!.y
  it('stays where it is drawn, and says which side goes down', () => {
    const items = over(100, 60, none), l = loadsOf(items)
    expect(l.settled).toBe(true)
    expect(l.balances).toEqual([expect.objectContaining({ does: 'runs', down: ['m'], up: ['c'], surplus: expect.closeTo(40 * 0.00981, 3) })])
    for (const id of ['m', 'c']) expect(Math.abs(y(l.items, id) - y(items, id))).toBeLessThan(6)
    // As it begins to run, the rope carries 2 m₁ m₂ g / (m₁ + m₂), and the pulley twice that.
    expect(l.runs[0].tension).toBeCloseTo((2 * 100 * 60 * 0.00981) / 160, 3)
    expect(force(items, 'top')).toBeCloseTo((4 * 100 * 60 * 0.00981) / 160, 2)
    expect(loadsOf(over(60, 100, none)).balances[0]).toMatchObject({ down: ['c'], up: ['m'] })
  })
  it('is held by friction while the difference is small', () => {
    const items = over(100, 95, { efficiency: 90 }), l = loadsOf(items)
    expect(l.balances[0]).toMatchObject({ does: 'stays', by: 'friction' })
    // Each side carries its own load.
    expect(l.runs[0].parts.map((p) => p.tension)).toEqual([expect.closeTo(0.981, 2), expect.closeTo(0.932, 2)])
    expect(force(items, 'top')).toBeCloseTo(195 * 0.00981, 2)
    expect(loadsOf(over(100, 91, { efficiency: 90 })).balances[0].does).toBe('stays')
    expect(loadsOf(over(100, 88, { efficiency: 90 })).balances[0].does).toBe('runs')
    expect(loadsOf(over(100, 100, none)).balances[0].does).toBe('stays')
  })
  it('is held by a progress capture', () => {
    const items = over(100, 60, {}, 'pulley-capture'), l = loadsOf(items)
    expect(l.settled).toBe(true)
    expect(l.balances).toEqual([expect.objectContaining({ does: 'stays', by: 'capture' })])
    expect(force(items, 'top')).toBeCloseTo(160 * 0.00981, 2)
  })
  it('works at half the weight on a load with a pulley of its own', () => {
    // From an anchor down round a pulley on the load, up over the top and down to the counterweight.
    const a = seat('a', 'hanger', 'eye', v(-40, 0)), top = seat('top', 'pulley', 'eye', v(0, 0), { load: { fixed: true, ...none } }), hub = portOf(top, 'wheel')
    const low = seat('low', 'pulley', 'eye', v(-25, 400), { rot: 180, load: none }), m = seat('m', 'load', 'eye', portOf(low, 'eye')), c = seat('c', 'load', 'eye', v(hub.x + 11, 250), { load: { mass: 70 } })
    const l = loadsOf([a, top, low, m, c, rope('r', [on(a, 'eye'), on(low, 'wheel'), on(top, 'wheel'), on(c, 'eye')], { load: { stretch: 0.5 } })])
    expect(l.settled).toBe(true)
    // 70 kg on the rope lift 140 kg, so the counterweight goes down.
    expect(l.balances[0]).toMatchObject({ does: 'runs', down: ['c'], up: ['m'] })
  })
  it('leaves a sling to find its middle', () => {
    const a = seat('a', 'hanger', 'eye', v(0, 0)), clip = seat('clip', 'carabiner-lock', 'top', v(0, 0)), bar = seat('m', 'stretcher', 'master', v(0, 200))
    expect(loadsOf([a, clip, bar, rope('r', [on(bar, 'head'), on(clip, 'bottom'), on(bar, 'foot')])]).balances).toEqual([])
  })
  it('hangs from slings that are knotted to a master point', () => {
    const { design } = CASES.find((c) => c.id === 'counterweight-haul')!
    for (const s of design.steps.slice(1)) {
      const l = loadsOf(s.items), up = (k: string) => l.reactions.filter((r) => r.id.startsWith(k)).reduce((f, r) => f + r.force.y, 0)
      expect(l.settled).toBe(true)
      expect(l.falling).toEqual([])
      expect(l.balances).toHaveLength(1)
      expect(l.mass).toBe(280)
      expect(up('hanger')).toBeGreaterThan(2.6)
    }
  })
})
