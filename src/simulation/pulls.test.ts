import { describe, expect, it } from 'vitest'
import { at, on, portOf, rope, seat, v } from '../cases/kit'
import { CASES } from '../cases'
import { OWN } from '../examples/own'
import { zRigExample } from '../examples/z-rig'
import type { Gear, GearLoad, Item, Rope, RopeLoad } from '../model/types'
import { loadsOf, type Loads } from './loads'
import { GRAVITY, massIn, type Hand } from './network'

const W = 0.981, none: GearLoad = { efficiency: 100 }
const force = (l: Loads, id: string) => { const r = l.reactions.find((q) => q.id === id); return r ? Math.hypot(r.force.x, r.force.y) : 0 }
const tensions = (l: Loads, id = 'r') => l.runs.filter((r) => r.rope === id).flatMap((r) => r.parts.map((p) => p.tension))
/** How far the load furthest from its place has gone. */
const drift = (was: Item[], now: Item[], ids?: string[]) => Math.max(0, ...now.map((i) => { const o = was.find((x) => x.id === i.id); return i.type === 'gear' && o?.type === 'gear' && (!ids || ids.includes(i.id)) ? Math.hypot(i.x - o.x, i.y - o.y) : 0 }))

function single(load: RopeLoad, { kg = 100, kind = 'pulley', wheel = none }: { kg?: number; kind?: string; wheel?: GearLoad } = {}): Item[] {
  const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel')
  return [top, seat('m', 'load', 'eye', v(hub.x, 400), { load: { mass: kg } }), rope('r', [on(seat('m', 'load', 'eye', v(hub.x, 400)), 'eye'), on(top, 'wheel'), at(hub.x + 1, 400)], { load: { stretch: 0.5, ...load } })]
}
function three(load: RopeLoad, wheel: GearLoad = none, low_ = wheel, kind = 'pulley'): Item[] {
  const top = seat('top', kind, 'eye', v(0, 0), { load: { fixed: true, ...wheel } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x, 600))
  const grab = seat('grab', 'rope-clamp', 'rope', v(hub.x, 400)), low = seat('low', 'pulley', 'eye', portOf(grab, 'eye'), { rot: 180, load: low_ }), link = seat('link', 'maillon', 'top', portOf(grab, 'eye'), { scale: 0.05 })
  return [top, m, grab, link, low, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(low, 'wheel'), at(portOf(low, 'wheel').x, -300)], { load: { stretch: 0.2, ...load } })]
}
/** A load on a bolt of its own, 400 to the side. */
function hung(kg: number, load: GearLoad = {}, end?: number): Item[] {
  const b = seat('b', 'hanger', 'eye', v(400, 0)), h = seat('h', 'load', 'eye', v(400, 300), { load: { mass: kg, ...load } })
  return [b, h, rope('s', [on(b, 'eye'), on(h, 'eye'), ...(end === undefined ? [] : [at(400, 450)])], { load: { stretch: 1, end } })]
}

describe('letting go', () => {
  it('drops the load of a 3:1, though nothing leads it any more', () => {
    const l = loadsOf(three({ end: 0 }))
    expect(l.falling).toEqual([])
    expect(l.pulled).toMatchObject({ does: 'sinks', surplus: expect.closeTo(-W, 2) })
    expect(l.moving).toEqual([expect.objectContaining({ id: 'm', acceleration: expect.closeTo(9.81, 1) })])
  })
  it('leaves it to the capture where there is one', () => {
    const l = loadsOf(three({ end: 0 }, {}, {}, 'pulley-capture'))
    expect(l.pulled).toMatchObject({ does: 'stays', by: 'capture' })
    expect(force(l, 'top')).toBeCloseTo(W, 2)
    for (const s of OWN.find((e) => e.id === 'drop-loop')!.design.steps.slice(1)) {
      const d = loadsOf(s.items.map((i): Item => (i.id === 'hauler' ? ({ ...i, load: { pull: 0 } } as Gear) : i)))
      expect(d.pulled).toMatchObject({ does: 'stays', by: 'capture' })
      expect(d.falling).toEqual([])
      expect(force(d, 'fixed-bolt') + force(d, 'capture-bolt')).toBeCloseTo(W, 1)
    }
  })
  it('says how light loads go, too', () => {
    const l = loadsOf(single({ end: 0 }, { kg: 0.5 }))
    expect(l.pulled!.does).toBe('sinks')
    expect(l.moving[0].acceleration).toBeCloseTo(9.81, 1)
  })
})

describe('several hands on one load', () => {
  const two = (a?: number, b?: number): Item[] => {
    const m = seat('m', 'load', 'eye', v(0, 400))
    return [m, ...([['a', -20, a], ['b', 20, b]] as const).flatMap(([id, x, end]) => { const t = seat(id, 'pulley', 'eye', v(x, 0), { load: { fixed: true, ...none } }); return [t, rope(`r${id}`, [on(m, 'eye'), on(t, 'wheel'), at(3 * x, 300)], { load: { stretch: 4, end } })] })]
  }
  it('reckons with all pulls together', () => {
    // Both ropes lead up at a slope of 1 in 20 or so.
    expect(loadsOf(two(0.3, 0.3)).pulled).toMatchObject({ does: 'sinks', surplus: expect.closeTo(0.6 - W, 2) })
    const up = loadsOf(two(0.6, 0.6))
    expect(up.pulled).toMatchObject({ does: 'raises', surplus: expect.closeTo(1.2 - W, 2) })
    expect(drift(two(), up.items, ['m'])).toBeLessThan(60)
  })
  it('raises with one rope only once that rope takes all of the load', () => {
    for (const h of loadsOf(two()).hauls) expect(h).toMatchObject({ shared: true, holds: 0, raises: expect.closeTo(W, 2) })
    expect(loadsOf(two(0.95)).pulled).toBeUndefined()
    expect(loadsOf(two(1.1)).pulled!.does).toBe('raises')
  })
  it('takes a pull in the middle of a rope on the side of the load', () => {
    const b = seat('b', 'hanger', 'eye', v(0, 0)), m = seat('m', 'load', 'eye', v(0, 300)), h = seat('h', 'hand', 'rope', v(0, 500), { load: { pull: 1 } })
    const l = loadsOf([b, m, h, rope('r', [on(b, 'eye'), on(m, 'eye'), on(h, 'rope'), at(0, 600)])])
    expect(force(l, 'b')).toBeCloseTo(W + 1, 2)
  })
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
    const l = loadsOf([...single({ end: 0 }, { kind: 'pulley-capture' }), ...hung(100, {}, 1.5)])
    expect(l.pulled).toMatchObject({ does: 'stays', by: 'capture' })
    expect(force(l, 'b')).toBeCloseTo(W + 1.5, 2)
  })
  const over = (lets: GearLoad['lets'], end: number) => loadsOf(single({ end }, { kind: 'pulley-capture', wheel: { ...none, lets } }))
  it('lets rope run one way only, towards who pulls', () => {
    for (const lets of [undefined, 'end'] as const) {
      expect(over(lets, 0).pulled).toMatchObject({ does: 'stays', by: 'capture' })
      expect(over(lets, 1.5).pulled).toMatchObject({ does: 'raises', surplus: expect.closeTo(1.5 - W, 2) })
    }
  })
  it('stops the pull when it is put in the other way round, and lets the load go', () => {
    expect(over('start', 0).pulled!.does).toBe('sinks')
    const l = over('start', 1.5)
    expect(l.pulled).toMatchObject({ does: 'stays', by: 'capture' })
    expect(force(l, 'top')).toBeCloseTo(W + 1.5, 2)
    expect(l.hauls[0]).toMatchObject({ blocked: true, captured: false })
  })
  it('holds a counterweight one way only', () => {
    const pair = (a: number, b: number) => {
      const top = seat('top', 'pulley-capture', 'eye', v(0, 0), { load: { fixed: true, ...none, lets: 'end' } }), hub = portOf(top, 'wheel'), m = seat('m', 'load', 'eye', v(hub.x - 11, 400), { load: { mass: a } }), c = seat('c', 'load', 'eye', v(hub.x + 11, 250), { load: { mass: b } })
      return loadsOf([top, m, c, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(c, 'eye')], { load: { stretch: 0.5 } })]).balances[0]
    }
    expect(pair(100, 60)).toMatchObject({ does: 'stays', by: 'capture' })
    expect(pair(60, 100)).toMatchObject({ does: 'runs', down: ['c'] })
  })
})

describe('what else is in the drawing', () => {
  it('does not change a haul', () => {
    const alone = loadsOf(single({ end: 1.2 })).pulled!.surplus
    for (const other of [hung(100), hung(100, { jammed: true }), hung(5000)]) {
      const l = loadsOf([...single({ end: 1.2 }), ...other])
      expect(l.pulled).toMatchObject({ does: 'raises', surplus: expect.closeTo(alone, 3) })
      expect(l.falling).toEqual([])
    }
  })
  it('finds a counterweight on two ropes side by side', () => {
    const [m, c] = [seat('m', 'load', 'eye', v(0, 400)), seat('c', 'load', 'eye', v(60, 250), { load: { mass: 60 } })], [t, u] = [0, 60].map((x) => seat(`t${x}`, 'pulley', 'eye', v(x, 0), { load: { fixed: true, ...none } }))
    const l = loadsOf([m, c, t, u, ...['r', 's'].map((id) => rope(id, [on(m, 'eye'), on(t, 'wheel'), on(u, 'wheel'), on(c, 'eye')], { load: { stretch: 2 } }))])
    expect(l.balances).toEqual([expect.objectContaining({ does: 'runs', down: ['m'], up: ['c'], surplus: expect.closeTo(40 * GRAVITY / 1000, 2) })])
    expect(tensions(l)[0]).toBeCloseTo(tensions(l, 's')[0], 3)
  })
  it('tells of a load that runs off along its rope', () => {
    const line = (y: number) => { const [a, b] = [seat('a', 'hanger', 'eye', v(0, 0)), seat('b', 'hanger', 'eye', v(900, y))], t = seat('t', 'trolley', 'left', v(440, y / 2)), m = seat('m', 'load', 'eye', portOf(t, 'eye')); return loadsOf([a, b, t, m, rope('r', [on(a, 'eye'), on(t, 'left'), on(t, 'right'), on(b, 'eye')])]) }
    expect(line(300).ran).toEqual(['m'])
    expect(line(0).ran).toEqual([])
  })
  it('has no force in a rope that is just as long as its way, however short', () => {
    for (const x of [5, 20]) { const a = seat('a', 'hanger', 'eye', v(0, 0)), b = seat('b', 'hanger', 'eye', v(x, 0)); expect(loadsOf([a, b, rope('r', [on(a, 'eye'), on(b, 'eye')], { load: { stretch: 0.01 } })]).reactions).toEqual([]) }
  })
})

it('reads the weight in a label', () => {
  for (const [label, kg] of [['85 kg', 85], ['85,5 kg', 85.5], ['1,000 kg', 1000], ['1.200 kg', 1200], ['1 200 kg', 1200], ['Load 1 200 kg', 200], ['2 x 80 kg', 160], ['2 × 80,5kg', 161], ['Load', undefined]] as const) expect(massIn(label), label).toBe(kg)
})

describe('any pull, in every drawing of ours', () => {
  const told = (items: Item[], h: Hand, pull: number) => items.map((i): Item => (i.id === h.gear ? ({ ...i, load: { ...(i as Gear).load, pull } } as Gear) : !h.gear && i.id === h.rope ? ({ ...i, load: { ...(i as Rope).load, [h.id.endsWith('start') ? 'start' : 'end']: pull } } as Rope) : i))
  it.each([...OWN, { id: 'z-rig', design: zRigExample() }, ...CASES].map((c) => [c.id, c] as const))('%s', (_, c) => {
    for (const s of c.design.steps) {
      const was = loadsOf(s.items), loads = s.items.flatMap((i) => (i.type === 'gear' && was.through.get(i.id) && /load|stretcher|rescuer/.test(i.kind) ? [i.id] : []))
      for (const { hand, holds, raises, blocked } of was.hauls) for (const k of [0, 0.5, 0.95, 1.05, 2]) {
        const pull = k * (blocked ? Math.max(holds, 1) : raises), l = loadsOf(told(s.items, hand, pull)), say = `${s.title}: ${hand.id} pulls ${pull}`
        expect(l.settled, say).toBe(true)
        expect(l.falling.filter((id) => !was.falling.includes(id)), say).toEqual([])
        expect(drift(was.items, l.items, loads), say).toBeLessThan(90)
        if (k > 1 && !blocked) expect(l.pulled?.does, say).toBe('raises')
        // What does not set a load moving arrives at the firm points.
        const held = l.reactions.reduce((f, r) => f + r.force.y, 0) + l.moving.reduce((f, m) => f + m.force.y, 0)
        expect(Math.abs(held - (l.mass * GRAVITY) / 1000), say).toBeLessThan(0.03)
      }
    }
  }, 30000)
})
