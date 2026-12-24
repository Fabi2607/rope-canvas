import { describe, expect, it } from 'vitest'
import { at, on, portOf, rope, seat, v } from '../cases/kit'
import { CASES } from '../cases'
import { GEAR_EXAMPLES } from '../examples/gear'
import { OWN } from '../examples/own'
import { zRigExample } from '../examples/z-rig'
import { gearType } from '../model/catalog'
import { newGear } from '../model/ops'
import type { Gear, GearLoad, Item, Rope, RopeLoad } from '../model/types'
import { loadsOf, type Loads } from './loads'
import { momentOf, type Moment } from './moment'
import { GRAVITY, massIn, type Hand } from './network'
import { placeAt } from './solve'

const W = 0.981, none: GearLoad = { efficiency: 100 }
const force = (l: Loads, id: string) => { const r = l.reactions.find((q) => q.id === id); return r ? Math.hypot(r.force.x, r.force.y) : 0 }
const tensions = (l: Loads, id = 'r') => l.runs.filter((r) => r.rope === id).flatMap((r) => r.parts.map((p) => p.tension))
/** What sets a load moving, downwards in kN. */
const down = (l: Loads, id = 'm') => l.moving.find((m) => m.id === id)?.force.y ?? 0
/** How far the load furthest from its place has gone. */
const drift = (was: Item[], now: Item[], ids?: string[]) => Math.max(0, ...now.map((i) => { const o = was.find((x) => x.id === i.id); return i.type === 'gear' && o?.type === 'gear' && (!ids || ids.includes(i.id)) ? Math.hypot(i.x - o.x, i.y - o.y) : 0 }))

/** A load on a rope over a fixed pulley, down to a free end. */
function single(end?: number, wheel: GearLoad = none, kind = 'pulley', kg = 100): Item[] {
  const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x, 400), { load: { mass: kg } })
  return [top, m, rope('r', [on(m, 'eye'), on(top, 'wheel'), at(hub.x + 1, 400)], { load: { stretch: 0.5, end } })]
}
/** A 3:1 straight up: over the top pulley, back round the one on the rope grab, and up. */
function three(load: RopeLoad, wheel: GearLoad = none, low_ = wheel, kind = 'pulley'): Item[] {
  const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x, 600))
  const grab = seat('grab', 'rope-clamp', 'rope', v(hub.x, 400)), low = seat('low', 'pulley', 'eye', portOf(grab, 'eye'), { rot: 180, load: low_ }), link = seat('link', 'maillon', 'top', portOf(grab, 'eye'), { scale: 0.05 })
  return [top, m, grab, link, low, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(low, 'wheel'), at(portOf(low, 'wheel').x, -300)], { load: { stretch: 0.2, ...load } })]
}
/** Two loads on a rope over a pulley, in kilograms. */
function over(a: number, b: number, wheel: GearLoad = none, kind = 'pulley'): Item[] {
  const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel')
  const m = seat('m', 'load', 'eye', v(hub.x - 11, 400), { load: { mass: a } }), c = seat('c', 'load', 'eye', v(hub.x + 11, 250), { load: { mass: b } })
  return [top, m, c, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(c, 'eye')], { load: { stretch: 0.5 } })]
}
/** A load on a bolt of its own, 400 to the side. */
function hung(kg: number, load: GearLoad = {}, end?: number): Item[] {
  const b = seat('b', 'hanger', 'eye', v(400, 0)), h = seat('h', 'load', 'eye', v(400, 300), { load: { mass: kg, ...load } })
  return [b, h, rope('s', [on(b, 'eye'), on(h, 'eye'), ...(end === undefined ? [] : [at(400, 450)])], { load: { stretch: 1, end } })]
}

describe('pulling, against cases worked out by hand', () => {
  it('sets a load off by what is left over, from where it is', () => {
    for (const end of [0, 0.4, 1.2]) {
      const items = single(end), l = loadsOf(items)
      expect(down(l)).toBeCloseTo(W - end, 2)
      expect(l.moving[0].acceleration).toBeCloseTo(Math.abs(W - end) * 10, 1)
      // The pulley carries both strands.
      expect(force(l, 'top')).toBeCloseTo(2 * end, 2)
      expect(drift(items, l.items)).toBeLessThan(8)
      expect(l.pulls).toEqual([expect.objectContaining({ force: end })])
    }
    expect(loadsOf(single()).moving).toEqual([])
    expect(loadsOf(single(W)).moving).toEqual([])
  })
  it('multiplies the pull on a 3:1', () => {
    expect(down(loadsOf(three({ end: 0.6 })))).toBeCloseTo(W - 1.8, 2)
    // F (1 + e + e²) = W with an efficiency e in both pulleys, and the other way round to let it down.
    const raises = W / (1 + 0.9 + 0.81), holds = W / (1 + 1 / 0.9 + 1 / 0.81), goes = (end: number) => Math.sign(down(loadsOf(three({ end }, { efficiency: 90 }))))
    expect([holds * 0.95, holds * 1.05, raises * 0.95, raises * 1.05].map(goes)).toEqual([1, 0, 0, -1])
  })
  it('has friction hold in between, and work against the way rope runs', () => {
    const wheel = { efficiency: 80 }, at_ = (end?: number) => loadsOf(single(end, wheel))
    for (const end of [0.82 * W, W, 1.2 * W]) { expect(at_(end).moving).toEqual([]); expect(tensions(at_(end)).at(-1)).toBeCloseTo(end, 2); expect(force(at_(end), 'top')).toBeCloseTo(W + end, 2) }
    expect(down(at_(1.5))).toBeCloseTo(W - 0.8 * 1.5, 2)
    expect(down(at_(0.5))).toBeCloseTo(W - 0.5 / 0.8, 2)
    // It helps whoever just holds: rope has run towards the load as it stretched.
    expect(tensions(at_())).toEqual([expect.closeTo(W, 2), expect.closeTo(0.8 * W, 2)])
  })
  it('has no friction where rope does not run', () => {
    // A carabiner in the middle of a sling between two bolts: both legs pull alike.
    const a = seat('a', 'hanger', 'eye', v(-100, 0)), b = seat('b', 'hanger', 'eye', v(100, 0)), clip = seat('clip', 'carabiner-lock', 'top', v(0, 150)), m = seat('m', 'load', 'eye', portOf(clip, 'bottom'))
    const l = loadsOf([a, b, clip, m, rope('sling', [on(a, 'eye'), on(clip, 'top'), on(b, 'eye')])])
    expect(force(l, 'a')).toBeCloseTo(force(l, 'b'), 3)
    expect(l.runs[0].parts).toHaveLength(1)
  })
  it('loads the anchor with the whole pull when the load is stuck', () => {
    const l = loadsOf(three({ end: 2 }).map((i) => (i.id === 'm' ? ({ ...i, load: { jammed: true } } as Gear) : i)))
    expect(l.moving).toEqual([])
    expect(force(l, 'top')).toBeCloseTo(4, 1)
  })
  it('sets off a load in a sling by what the sling leaves over', () => {
    // A ring between two ropes at 45 degrees, with the load 100 below it. Each rope carries W / √2 at rest.
    const a = seat('a', 'hanger', 'eye', v(-300, 0)), ring = seat('ring', 'maillon', 'top', v(0, 300)), m = seat('m', 'load', 'eye', v(0, 400)), top = v(300, 0)
    const at_ = (end?: number) => loadsOf([a, ring, m, rope('l', [on(a, 'eye'), on(ring, 'top')], { load: { stretch: 0.2 } }), rope('r', [on(ring, 'top'), at(top.x, top.y)], { load: { stretch: 0.2, end } }), rope('s', [on(ring, 'bottom'), on(m, 'eye')], { load: { stretch: 0.2 } })])
    expect(at_().moving).toEqual([])
    // With less pull or more, the ring weighs nothing, so what pulls on it is in balance while the load is under way, and
    // the load is driven by what the sling and its weight leave over.
    for (const end of [0.35, 1.2]) {
      const l = at_(end), to = (id: string, k: 0 | 1) => { const r = l.runs.find((x) => x.rope === id)!, [p, q] = k ? [r.line[1], r.line[0]] : r.line, d = Math.hypot(q.x - p.x, q.y - p.y); return { x: (r.tension * (q.x - p.x)) / d, y: (r.tension * (q.y - p.y)) / d } }
      const pulls = [to('l', 1), to('r', 0), to('s', 0)], sling = to('s', 1), { force } = l.moving[0]
      for (const axis of ['x', 'y'] as const) expect(pulls.reduce((f, p) => f + p[axis], 0)).toBeCloseTo(0, 2)
      expect(force.x).toBeCloseTo(sling.x, 2)
      expect(force.y).toBeCloseTo(W + sling.y, 2)
      expect(Math.sign(force.y)).toBe(end < W / Math.SQRT2 ? 1 : -1)
    }
  })
  /** A trolley on a steep line, pulled up along it by a rope from its upper end. */
  function incline(pull?: number, tension = 12, cord = 0): Item[] {
    const a = seat('a', 'hanger', 'eye', v(-400, -300)), b = seat('b', 'hanger', 'eye', v(400, 300)), turn = seat('turn', 'hanger', 'eye', v(-400, -300 + 12))
    const trolley = newGear('trolley', { x: 0, y: 0 }, { id: 't', rot: 36.87, load: none }), eye = portOf(trolley, 'eye'), m = seat('m', 'load', 'eye', v(eye.x, eye.y + cord))
    return [a, b, turn, trolley, m, ...(cord ? [rope('cord', [on(trolley, 'eye'), on(m, 'eye')], { load: { stretch: 0.3 } })] : []), rope('line', [on(a, 'eye'), on(trolley, 'left'), on(trolley, 'right'), on(b, 'eye')], { load: { stretch: 0.3, tension } }),
      rope('up', [on(trolley, 'eye'), at(eye.x - 320, eye.y - 240)], { load: { stretch: 0.3, end: pull } })]
  }
  it('pulls a load along a guide line, which keeps carrying it', () => {
    const line = (items: Item[]) => tensions(loadsOf(items), 'line')[0], slope = 0.6 * W
    // On a tight line the rope takes the part of the weight that points along it.
    expect(loadsOf(incline(slope * 0.8)).moving[0].force.x).toBeGreaterThan(0)
    expect(loadsOf(incline(slope * 1.2)).moving[0].force.x).toBeLessThan(0)
    expect(line(incline(1.2)) / line(incline())).toBeCloseTo(1, 1)
  })
  it('does so just the same with the load on a cord below the trolley', () => {
    // Along the line P - 0.6 W are left over, and the line carries 0.8 W across, whatever the cord. The cord takes both.
    for (const cord of [20, 50]) for (const pull of [0, 0.3, 1, 2]) {
      const l = loadsOf(incline(pull, 12, cord)), say = `cord ${cord}, pull ${pull}`, up = pull - 0.6 * W, [m] = l.moving
      expect(Math.hypot(m.force.x + 0.8 * up, m.force.y + 0.6 * up), say).toBeLessThan(0.04 * (pull + W))
      expect(Math.abs(tensions(l, 'cord')[0] - Math.hypot(pull, 0.8 * W)), say).toBeLessThan(0.03 * (pull + W))
      expect(Math.abs(tensions(l, 'line')[0] / tensions(loadsOf(incline(undefined, 12, cord)), 'line')[0] - 1), say).toBeLessThan(0.05)
    }
  })
  it('moves the stretcher of the guided lower along its line, and pulls that no tighter', () => {
    for (const { items } of OWN.find((e) => e.id === 'guided-lower')!.design.steps) {
      const told = (pull?: number) => loadsOf(items.map((i): Item => (i.id === 'operator' ? ({ ...i, load: { pull } } as Gear) : i.id === 'line' ? ({ ...i, load: { tension: 2 } } as Rope) : i.type === 'gear' && gearType(i.kind)?.category === 'Descenders' ? ({ ...i, load: { grip: false } } as Gear) : i)))
      const rests = tensions(told(), 'line')[0]
      for (const [pull, way] of [[0, 1], [3, -1]]) {
        const l = told(pull), { force } = l.moving[0]
        expect([Math.sign(force.x), Math.sign(force.y)], `pull ${pull}`).toEqual([way, way])
        expect(Math.abs(Math.max(...tensions(l, 'line')) / rests - 1), `pull ${pull}`).toBeLessThan(0.05)
      }
    }
  })
  it('lets a tight line give way to a pull from the side as it does to a weight', () => {
    const line = (tension: number, kg: number, pull?: number): Item[] => {
      const a = seat('a', 'hanger', 'eye', v(-400, 0)), b = seat('b', 'hanger', 'eye', v(400, 0)), t = newGear('trolley', { x: 0, y: 0 }, { id: 't', load: none }), eye = portOf(t, 'eye')
      return [a, b, t, seat('m', 'load', 'eye', eye, { load: { mass: kg } }), rope('line', [on(a, 'eye'), on(t, 'left'), on(t, 'right'), on(b, 'eye')], { load: { stretch: 3, tension } }), ...(pull ? [rope('p', [on(t, 'eye'), at(eye.x, 700)], { load: { stretch: 0.5, end: pull } })] : [])]
    }
    for (const tension of [1, 5, 12]) for (const pull of [0.3, 1]) {
      const l = loadsOf(line(tension, 100, pull))
      expect(l.moving).toEqual([])
      expect(tensions(l, 'line')[0]).toBeCloseTo(tensions(loadsOf(line(tension, 100 + pull / 0.00981)), 'line')[0], 2)
    }
  })
  it('hands a pull below a load on an anchor on to the anchor', () => {
    const tail = (end?: number) => loadsOf(OWN.find((e) => e.id === 'deviation')!.design.steps[1].items.map((i): Item => (i.id === 'main' ? ({ ...i, load: { end } } as Rope) : i)))
    expect(tail(0).moving).toEqual([])
    expect(force(tail(0), 'bolt')).toBeCloseTo(force(tail(), 'bolt'), 1)
    for (const pull of [0.3, 2]) {
      const l = tail(pull), up = l.reactions.filter((r) => r.kind === 'gear').reduce((s, r) => s + r.force.y, 0), hand = l.reactions.find((r) => r.kind === 'end')!
      expect(l.moving).toEqual([])
      expect(up).toBeCloseTo(90 * 0.00981 - hand.force.y, 2)
      expect(up).toBeGreaterThan(90 * 0.00981 + 0.9 * pull)
    }
  })
  it('tells of loads that go a short way and rest again', () => {
    const items = GEAR_EXAMPLES.find((e) => e.id === 'pulleys')!.design.steps[1].items.map((i): Item => (i.id === 'line' ? ({ ...i, load: { ...(i as Rope).load, end: 2.17 } } as Rope) : i)), l = loadsOf(items)
    expect(l.moving).toEqual([])
    expect(l.shifted).toBe(true)
    expect(loadsOf(single(W)).shifted).toBe(false)
  })
})

describe('letting go', () => {
  it('drops the load of a 3:1, though nothing leads it any more', () => {
    const l = loadsOf(three({ end: 0 }))
    expect(l.falling).toEqual([])
    expect(l.moving).toEqual([expect.objectContaining({ id: 'm', acceleration: expect.closeTo(9.81, 1) })])
  })
  it('leaves it to the capture where there is one', () => {
    const l = loadsOf(three({ end: 0 }, {}, {}, 'pulley-capture'))
    expect(l).toMatchObject({ moving: [], holding: ['top'] })
    expect(force(l, 'top')).toBeCloseTo(W, 2)
    const steps = [...OWN.find((e) => e.id === 'drop-loop')!.design.steps.slice(1), ...zRigExample().steps.slice(1)]
    for (const s of steps) expect(loadsOf(s.items.map((i): Item => (['hauler', 'haul1'].includes(i.id) ? ({ ...i, load: { pull: 0 } } as Gear) : i))), s.title).toMatchObject({ moving: [], falling: [], holding: ['capture'] })
  })
  it('says how light loads go, too', () => {
    expect(loadsOf(single(0, none, 'pulley', 0.5)).moving[0].acceleration).toBeCloseTo(9.81, 1)
  })
  it('lets what nothing holds fall', () => {
    const [, m, c, r] = over(100, 60)
    expect(loadsOf([...hung(100), m, c, { ...(r as Rope), nodes: [(r as Rope).nodes[0], (r as Rope).nodes[2]] }]).moving.map((x) => [x.id, x.acceleration])).toEqual([['m', expect.closeTo(9.81, 2)], ['c', expect.closeTo(9.81, 2)]])
  })
})

describe('several hands on one load', () => {
  const two = (a?: number, b?: number): Item[] => {
    const m = seat('m', 'load', 'eye', v(0, 400))
    return [m, ...([['a', -20, a], ['b', 20, b]] as const).flatMap(([id, x, end]) => { const t = seat(id, 'pulley', 'eye', v(x, 0), { load: { fixed: true, ...none } }); return [t, rope(`r${id}`, [on(m, 'eye'), on(t, 'wheel'), at(3 * x, 300)], { load: { stretch: 4, end } })] })]
  }
  it('reckons with all pulls together', () => {
    // Both ropes lead up at a slope of 1 in 20 or so.
    expect(down(loadsOf(two(0.3, 0.3)))).toBeCloseTo(W - 0.6, 2)
    expect(down(loadsOf(two(0.6, 0.6)))).toBeCloseTo(W - 1.2, 2)
    expect(loadsOf(two(0.6, 0.6)).pulls).toHaveLength(2)
  })
  it('raises with one rope only once that rope takes all of the load', () => {
    expect(loadsOf(two(0.9)).moving).toEqual([])
    expect(down(loadsOf(two(1.3)))).toBeLessThan(-0.2)
  })
  it('takes a pull in the middle of a rope on the side of the load', () => {
    const b = seat('b', 'hanger', 'eye', v(0, 0)), m = seat('m', 'load', 'eye', v(0, 300)), h = seat('h', 'hand', 'rope', v(0, 500), { load: { pull: 1 } })
    const l = loadsOf([b, m, h, rope('r', [on(b, 'eye'), on(m, 'eye'), on(h, 'rope'), at(0, 600)])])
    expect(force(l, 'b')).toBeCloseTo(W + 1, 2)
  })
})

it('takes no part of the load in a backup that hangs slack', () => {
  const backed = GEAR_EXAMPLES.find((e) => e.id === 'rope-grabs')!.design.steps.at(-1)!, l = loadsOf(backed.items)
  expect(l.settled).toBe(true)
  expect(tensions(l, 'main')[0]).toBeCloseTo(90 * 0.00981, 3)
  for (const id of ['second', 'lanyard']) expect(Math.max(...tensions(l, id)), id).toBeLessThan(0.005)
  // Without the main rope, it is the second one that holds.
  const lost = loadsOf(backed.items.filter((i) => i.id !== 'main'))
  expect(lost).toMatchObject({ settled: true, falling: [] })
  expect(tensions(lost, 'second')[0]).toBeCloseTo(90 * 0.00981, 2)
})

describe('a progress capture', () => {
  it('leaves the pull behind it to friction', () => {
    const [load, back, haul] = tensions(loadsOf(three({ end: 0.45 }, {}, { efficiency: 55 }, 'pulley-capture')))
    expect(load).toBeCloseTo(W, 2)
    // The rope turns by half a turn at the lower pulley.
    expect(back + 0.45 * 0.55 + 0.45).toBeCloseTo(W, 1)
    expect(haul).toBeGreaterThan(0.24)
  })
  it('leaves other pulls as they are', () => {
    const l = loadsOf([...single(0, {}, 'pulley-capture'), ...hung(100, {}, 1.5)])
    expect(l).toMatchObject({ moving: [], holding: ['top'] })
    expect(force(l, 'b')).toBeCloseTo(W + 1.5, 2)
  })
  const wheel = (lets: GearLoad['lets'], end: number) => loadsOf(single(end, { ...none, lets }, 'pulley-capture'))
  it('lets rope run one way only, towards who pulls', () => {
    for (const lets of [undefined, 'end'] as const) {
      expect(wheel(lets, 0)).toMatchObject({ moving: [], holding: ['top'] })
      expect(down(wheel(lets, 1.5))).toBeCloseTo(W - 1.5, 2)
    }
  })
  it('stops the pull when it is put in the other way round, and lets the load go', () => {
    expect(down(wheel('start', 0))).toBeCloseTo(W, 2)
    expect(wheel('start', 1.5)).toMatchObject({ moving: [], holding: ['top'] })
    expect(force(wheel('start', 1.5), 'top')).toBeCloseTo(W + 1.5, 2)
  })
  it('makes a 2:1 of a 3:1 where it stops the rope at the anchor', () => {
    // The rope cannot run on over the top, so the lower pulley hangs in two strands with the pull of the hand each.
    const l = loadsOf(three({ end: 0.8 }, { ...none, lets: 'start' }, none, 'pulley-capture'))
    expect(l.holding).toEqual(['top'])
    expect(down(l)).toBeCloseTo(W - 1.6, 2)
  })
  it('does nothing when it is told so', () => {
    expect(down(loadsOf(single(0, { grip: false }, 'pulley-capture')))).toBeCloseTo(W, 2)
  })
  it('holds a counterweight one way only', () => {
    expect(loadsOf(over(100, 60, { ...none, lets: 'end' }, 'pulley-capture'))).toMatchObject({ moving: [], holding: ['top'] })
    expect(down(loadsOf(over(60, 100, { ...none, lets: 'end' }, 'pulley-capture')), 'c')).toBeGreaterThan(0.2)
  })
})

describe('a counterweight over a pulley, against cases worked out by hand', () => {
  it('sets off on the heavier side, from where it is drawn', () => {
    const items = over(100, 60), l = loadsOf(items)
    // a = g (m₁ - m₂) / (m₁ + m₂), and the rope carries 2 m₁ m₂ g / (m₁ + m₂).
    expect(l.moving.map((x) => [x.id, Math.sign(x.force.y), x.acceleration])).toEqual([['m', 1, expect.closeTo(9.81 / 4, 1)], ['c', -1, expect.closeTo(9.81 / 4, 1)]])
    expect(tensions(l)[0]).toBeCloseTo((2 * 100 * 60 * 0.00981) / 160, 2)
    expect(drift(items, l.items)).toBeLessThan(14)
  })
  it('is held by friction while the difference is small', () => {
    const l = loadsOf(over(100, 95, { efficiency: 90 }))
    expect(l.moving).toEqual([])
    expect(tensions(l)).toEqual([expect.closeTo(0.981, 2), expect.closeTo(0.932, 2)])
    expect(loadsOf(over(100, 91, { efficiency: 90 })).moving).toEqual([])
    expect(loadsOf(over(100, 87, { efficiency: 90 })).moving).toHaveLength(2)
  })
  it('works at half the weight on a load with a pulley of its own', () => {
    // From an anchor down round a pulley on the load, up over the top and down to the counterweight.
    const a = seat('a', 'hanger', 'eye', v(-40, 0)), top = seat('top', 'pulley', 'eye', v(0, 0), { load: { fixed: true, ...none } }), hub = portOf(top, 'wheel')
    const low = seat('low', 'pulley', 'eye', v(-25, 400), { rot: 180, load: none }), m = seat('m', 'load', 'eye', portOf(low, 'eye')), c = seat('c', 'load', 'eye', v(hub.x + 11, 250), { load: { mass: 70 } })
    const l = loadsOf([a, top, low, m, c, rope('r', [on(a, 'eye'), on(low, 'wheel'), on(top, 'wheel'), on(c, 'eye')], { load: { stretch: 0.5 } })])
    // 70 kg on the rope lift 140 kg, so the counterweight goes down.
    expect(down(l, 'c')).toBeGreaterThan(0)
    expect(down(l)).toBeLessThan(0)
  })
  it('runs on two ropes side by side', () => {
    const [m, c] = [seat('m', 'load', 'eye', v(0, 400)), seat('c', 'load', 'eye', v(60, 250), { load: { mass: 60 } })], [t, u] = [0, 60].map((x) => seat(`t${x}`, 'pulley', 'eye', v(x, 0), { load: { fixed: true, ...none } }))
    const l = loadsOf([m, c, t, u, ...['r', 's'].map((id) => rope(id, [on(m, 'eye'), on(t, 'wheel'), on(u, 'wheel'), on(c, 'eye')], { load: { stretch: 2 } }))])
    expect(down(l)).toBeCloseTo(W / 4, 2)
    expect(tensions(l)[0]).toBeCloseTo(tensions(l, 's')[0], 3)
  })
  it('leaves a sling to find its middle', () => {
    const a = seat('a', 'hanger', 'eye', v(0, 0)), clip = seat('clip', 'carabiner-lock', 'top', v(0, 0)), bar = seat('m', 'stretcher', 'master', v(0, 200))
    expect(loadsOf([a, clip, bar, rope('r', [on(bar, 'head'), on(clip, 'bottom'), on(bar, 'foot')])]).moving).toEqual([])
  })
  it('hangs from slings that are knotted to a master point', () => {
    const { design } = CASES.find((c) => c.id === 'counterweight-haul')!
    for (const s of design.steps.slice(1)) {
      const l = loadsOf(s.items)
      expect(l).toMatchObject({ settled: true, falling: [], mass: 280 })
      expect(l.reactions.filter((r) => r.id.startsWith('hanger')).reduce((f, r) => f + r.force.y, 0)).toBeGreaterThan(2.6)
    }
  })
})

describe('what else is in the drawing', () => {
  it('does not change a haul', () => {
    for (const other of [hung(100), hung(100, { jammed: true }), hung(5000)]) expect(down(loadsOf([...single(1.2), ...other]))).toBeCloseTo(W - 1.2, 2)
  })
  it('does not send a load off along its line', () => {
    const line = (y: number) => { const [a, b] = [seat('a', 'hanger', 'eye', v(0, 0)), seat('b', 'hanger', 'eye', v(900, y))], t = seat('t', 'trolley', 'left', v(440, y / 2)), m = seat('m', 'load', 'eye', portOf(t, 'eye')), items = [a, b, t, m, rope('r', [on(a, 'eye'), on(t, 'left'), on(t, 'right'), on(b, 'eye')])]; return { l: loadsOf(items), items } }
    const { l, items } = line(300)
    expect(l.moving.map((x) => x.id)).toEqual(['m'])
    // The line bends a good way down under it, but it stays in the middle.
    const x = (all: Item[]) => all.find((i): i is Gear => i.id === 'm')!.x
    expect(Math.abs(x(l.items) - x(items))).toBeLessThan(80)
    expect(line(0).l.moving).toEqual([])
  })
  it('has no force in a rope that is just as long as its way, however short', () => {
    for (const x of [5, 20]) { const a = seat('a', 'hanger', 'eye', v(0, 0)), b = seat('b', 'hanger', 'eye', v(x, 0)); expect(loadsOf([a, b, rope('r', [on(a, 'eye'), on(b, 'eye')], { load: { stretch: 0.01 } })]).reactions).toEqual([]) }
  })
})

it('reads the weight in a label', () => {
  for (const [label, kg] of [['85 kg', 85], ['85,5 kg', 85.5], ['1,000 kg', 1000], ['1.200 kg', 1200], ['1 200 kg', 1200], ['Load 1 200 kg', 200], ['2 x 80 kg', 160], ['2 × 80,5kg', 161], ['Load', undefined]] as const) expect(massIn(label), label).toBe(kg)
})

/** Where rope passes something, its tensions differ by more than friction takes there. */
function impossible({ net, rest: { tension, moves } }: Moment): string[] {
  return net.runs.flatMap((r, i) => r.passes.flatMap((p, k) => {
    const [a, b, c] = r.places.slice(k, k + 3).map((q) => placeAt(net, { moves }, q)), u = [b.x - a.x, b.y - a.y], w = [c.x - b.x, c.y - b.y], l = Math.hypot(...u) * Math.hypot(...w) || 1
    const keeps = Math.pow(p.keeps, Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / l))) / Math.PI), [t, next] = [tension[i][k], tension[i][k + 1]], more = (x: number, y: number) => x * keeps > y * 1.02 + 0.015
    return ((!p.stops || p.lets === 1) && more(next, t)) || ((!p.stops || p.lets === -1) && more(t, next)) ? [`${p.id}: ${t} and ${next}`] : []
  }))
}
describe('any pull, in every drawing of ours', () => {
  const told = (items: Item[], h: Hand, pull: number) => items.map((i): Item => (i.id === h.gear ? ({ ...i, load: { ...(i as Gear).load, pull } } as Gear) : !h.gear && i.id === h.rope ? ({ ...i, load: { ...(i as Rope).load, [h.id.endsWith('start') ? 'start' : 'end']: pull } } as Rope) : i))
  it.each([...OWN, ...GEAR_EXAMPLES, { id: 'z-rig', design: zRigExample() }, ...CASES].map((c) => [c.id, c] as const))('%s', (_, c) => {
    for (const s of c.design.steps) {
      const was = loadsOf(s.items), loads = s.items.flatMap((i) => (i.type === 'gear' && was.through.get(i.id) && /load|stretcher|rescuer/.test(i.kind) ? [i.id] : [])), { net } = momentOf(s.items)
      const hands = [...new Map(net.hands.map((h) => [h.id, h])).values()].filter((h) => was.runs[h.run].tension > 0.01)
      for (const [hand, pull] of [[null, 0], ...hands.flatMap((h) => [0, 0.5, 0.95, 1.5].map((k) => [h, k * was.runs[h.run].tension] as const))] as const) {
        const items = hand ? told(s.items, hand, pull) : s.items, l = loadsOf(items), say = hand ? `${s.title}: ${hand.id} pulls ${pull}` : s.title
        expect(l.settled, say).toBe(true)
        expect(l.falling, say).toEqual(was.falling)
        expect(drift(was.items, l.items, loads), say).toBeLessThan(90)
        expect(impossible(momentOf(items)), say).toEqual([])
        // What does not set a load moving arrives at the firm points.
        const held = l.reactions.reduce((f, r) => f + r.force.y, 0) + l.moving.filter((m) => !l.falling.includes(m.id)).reduce((f, m) => f + m.force.y, 0)
        expect(Math.abs(held - (l.mass * GRAVITY) / 1000), say).toBeLessThan(0.03)
      }
    }
  }, 60000)
})
