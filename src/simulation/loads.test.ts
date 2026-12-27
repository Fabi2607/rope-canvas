import { describe, expect, it } from 'vitest'
import { at, gear, on, portOf, rope, seat, v } from '../cases/kit'
import { GEAR_EXAMPLES } from '../examples/gear'
import { KNOT_EXAMPLES } from '../examples/knots'
import { OWN } from '../examples/own'
import { zRigExample } from '../examples/z-rig'
import { resolveNodes, wheelSide } from '../model/geometry'
import { parseFile, toFile } from '../model/file-format'
import { newDesign, newGear } from '../model/ops'
import { stretchAt } from '../model/stretch'
import type { Gear, Item, Rope } from '../model/types'
import { loadsOf } from './loads'
import { ROPE_KINDS, STRETCH } from './network'

const kN = (kg: number) => (kg * 9.81) / 1000
/** Without friction, to compare with plain sums. */
const free = { load: { efficiency: 100 } }
const load = (id: string, kind: string, port: string, x: number, y: number, over: Partial<Gear> = {}) => seat(id, kind, port, v(x, y), over)
const pull = (items: Item[], id: string) => { const r = loadsOf(items).reactions.find((q) => q.id === id); return r ? Math.hypot(r.force.x, r.force.y) : 0 }
const tensions = (items: Item[], id: string) => loadsOf(items).runs.filter((r) => r.rope === id).map((r) => r.tension)

describe('forces, against cases worked out by hand', () => {
  it('hangs a load from one anchor', () => {
    const bolt = load('bolt', 'hanger', 'eye', 0, 0), mass = load('mass', 'load', 'eye', 0, 200)
    const items = [bolt, mass, rope('r', [on(bolt, 'eye'), on(mass, 'eye')])], l = loadsOf(items)
    expect(l.settled).toBe(true)
    expect(l.reactions).toHaveLength(1)
    expect(l.reactions[0].force.x).toBeCloseTo(0, 5)
    expect(l.reactions[0].force.y).toBeCloseTo(kN(100), 5)
    // Along 200, by the usual rope's stretch.
    const longer = stretchAt(STRETCH.rope, kN(100))
    expect(l.runs[0].stretch).toBeCloseTo(longer, 4)
    const low = l.items.find((i): i is Gear => i.id === 'mass')!
    expect(low.y - mass.y).toBeCloseTo(2 * longer, 3)
  })

  it('takes the mass entered, or the one written on the load', () => {
    const bolt = load('bolt', 'hanger', 'eye', 0, 0)
    const with_ = (over: Partial<Gear>) => { const m = load('mass', 'load', 'eye', 0, 200, over); return [bolt, m, rope('r', [on(bolt, 'eye'), on(m, 'eye')])] }
    expect(pull(with_({ label: '200 kg' }), 'bolt')).toBeCloseTo(kN(200), 4)
    expect(pull(with_({ label: '200 kg', load: { mass: 80 } }), 'bolt')).toBeCloseTo(kN(80), 4)
  })

  it('shares a load between two anchors by their angle', () => {
    // Stiff ropes at 60 degrees to each other: W / (2 cos 30).
    const a = load('a', 'hanger', 'eye', -100, 0), b = load('b', 'hanger', 'eye', 100, 0), m = load('m', 'load', 'eye', 0, 100 * Math.sqrt(3)), stiff: Partial<Rope> = { load: { stretch: 0.01 } }
    const items = [a, b, m, rope('l', [on(a, 'eye'), on(m, 'eye')], stiff), rope('r', [on(b, 'eye'), on(m, 'eye')], stiff)]
    expect(pull(items, 'a')).toBeCloseTo(kN(100) / (2 * Math.cos(Math.PI / 6)), 3)
    expect(pull(items, 'b')).toBeCloseTo(pull(items, 'a'), 5)
  })

  it('doubles the force on a pulley that turns a rope', () => {
    const top = load('top', 'hanger', 'eye', 0, 0), clip = seat('clip', 'carabiner-lock', 'top', v(0, 0)), wheel = seat('wheel', 'pulley', 'eye', portOf(clip, 'bottom'), free), hub = portOf(wheel, 'wheel')
    const m = load('m', 'load', 'eye', hub.x, 300)
    // The other end is held right next to the load, so both strands hang down.
    const items = [top, clip, wheel, m, rope('r', [on(m, 'eye'), on(wheel, 'wheel'), at(hub.x + 1, 300)])], l = loadsOf(items)
    expect(pull(items, 'top')).toBeCloseTo(2 * kN(100), 3)
    expect(l.reactions.find((q) => q.kind === 'end')!.force.y).toBeCloseTo(-kN(100), 3)
    expect(l.through.get('clip')).toBeCloseTo(2 * kN(100), 3)
  })

  it('hauls with a third of the load on a 3:1', () => {
    // A vertical one: up from the load, over the top pulley, down round the one on the rope grab, and up to the hand.
    const top = load('top', 'pulley', 'eye', 0, 0, { load: { fixed: true, efficiency: 100 } }), hub = portOf(top, 'wheel'), m = load('m', 'load', 'eye', hub.x, 600)
    const grab = seat('grab', 'rope-clamp', 'rope', v(hub.x, 400)), low = seat('low', 'pulley', 'eye', portOf(grab, 'eye'), { rot: 180, ...free }), link = seat('link', 'maillon', 'top', portOf(grab, 'eye'), { scale: 0.05 })
    const items = [top, m, grab, link, low, rope('r', [on(m, 'eye'), on(top, 'wheel'), on(low, 'wheel'), at(portOf(low, 'wheel').x, -200)], { load: { stretch: 0.05 } })]
    const l = loadsOf(items), t = l.runs.map((r) => r.tension)
    expect(l.settled).toBe(true)
    expect(t[0]).toBeCloseTo(kN(100), 2)
    expect(t[1] / kN(100)).toBeGreaterThan(0.32)
    expect(t[1] / kN(100)).toBeLessThan(0.35)
  })

  it('loads the anchors of a tensioned line by its sag', () => {
    const a = load('a', 'hanger', 'eye', -500, 0), b = load('b', 'hanger', 'eye', 500, 0), trolley = newGear('trolley', { x: 0, y: 26 }, { id: 't', ...free }), clip = seat('c', 'carabiner-lock', 'top', portOf(trolley, 'eye')), m = seat('m', 'load', 'eye', portOf(clip, 'bottom'))
    const line = (tension: number) => [a, b, trolley, clip, m, rope('line', [on(a, 'eye'), on(trolley, 'left'), on(trolley, 'right'), on(b, 'eye')], { load: { tension } })] as Item[]
    const sag = (items: Item[]) => { const l = loadsOf(items), wheel = l.runs[0].line[1]; return { depth: wheel.y, half: wheel.x + 500, t: l.runs[0].tension } }
    const loose = sag(line(0.5)), tight = sag(line(3))
    expect(tight.depth).toBeLessThan(loose.depth)
    expect(tight.t).toBeGreaterThan(loose.t)
    // Both strands carry the load by their slope: 2 T sin = W.
    for (const s of [loose, tight]) expect(2 * s.t * (s.depth / Math.hypot(s.depth, s.half))).toBeCloseTo(kN(100), 3)
  })

  it('keeps the tension of a line that carries nothing', () => {
    const a = load('a', 'hanger', 'eye', -500, 0), b = load('b', 'hanger', 'eye', 500, 0)
    expect(tensions([a, b, rope('line', [on(a, 'eye'), on(b, 'eye')], { load: { tension: 2 } })], 'line')[0]).toBeCloseTo(2, 5)
  })

  describe('a line on slings that give way', () => {
    /** Two slings at each end, drawn at angles at which they never hang, and a line between them. */
    const rig = (line: Partial<Rope['load'] & object>, more: Item[] = [], through: Rope['nodes'] = []): Item[] => {
      const ends = [-1, 1].map((side) => {
        const ring = load(`ring${side}`, 'carabiner-lock', 'top', side * 300, 0, { rot: side * 90 }), bolts = [-40, 60].map((y) => load(`bolt${side}${y}`, 'hanger', 'eye', side * 380, y))
        return { ring, all: [ring, ...bolts, ...bolts.map((b) => rope(`sling-${b.id}`, [on(b, 'eye'), on(ring, 'top')], { weight: 'cord' }))] as Item[] }
      })
      return [...ends.flatMap((e) => e.all), ...more, rope('line', [on(ends[0].ring, 'bottom'), ...through, on(ends[1].ring, 'bottom')], { load: line })]
    }
    it.each([[0.3, undefined], [2.5, undefined], [2.5, 0.3], [8, 0.3]])('has the tension entered before it is loaded: %s kN, stretch %s', (tension, stretch) => {
      const l = loadsOf(rig({ tension, stretch }))
      expect(l.settled).toBe(true)
      expect(l.runs.find((r) => r.rope === 'line')!.tension).toBeCloseTo(tension, 3)
    })
    it('has it with a trolley that weighs nothing, and more with a load', () => {
      const trolley = newGear('trolley', { x: 0, y: 20 }, { id: 't' }), m = (mass: number) => seat('m', 'load', 'eye', portOf(trolley, 'eye'), { load: { mass } })
      const t = (mass: number) => tensions(rig({ tension: 2.5 }, [trolley, m(mass)], [on(trolley, 'left'), on(trolley, 'right')]), 'line')[0]
      expect(t(0)).toBeCloseTo(2.5, 2)
      expect(t(100)).toBeGreaterThan(2.6)
    })
    it('keeps the length drawn where nothing holds against the line', () => {
      const top = load('top', 'hanger', 'eye', 0, 0), side = load('side', 'hanger', 'eye', 400, 200), m = load('m', 'load', 'eye', 0, 200)
      const l = loadsOf([top, side, m, rope('up', [on(top, 'eye'), on(m, 'eye')]), rope('line', [on(m, 'eye'), on(side, 'eye')], { load: { tension: 0.5 } })])
      expect(l.settled).toBe(true)
      expect(l.runs.find((r) => r.rope === 'line')!.length).toBeGreaterThan(380)
    })
  })

  it('gives the stiffer of two ropes more of the load', () => {
    const a = load('a', 'hanger', 'eye', -2, 0), b = load('b', 'hanger', 'eye', 2, 0), m = load('m', 'load', 'eye', 0, 300)
    const items = [a, b, m, rope('soft', [on(a, 'eye'), on(m, 'eye')], { load: { stretch: 9 } }), rope('firm', [on(b, 'eye'), on(m, 'eye')], { load: { stretch: 3 } })]
    // Both get longer by the same: on the curve, that takes just over three times the force in the firm one.
    const firm = tensions(items, 'firm')[0], soft = tensions(items, 'soft')[0]
    expect(stretchAt(3, firm)).toBeCloseTo(stretchAt(9, soft), 2)
    expect(firm / soft).toBeGreaterThan(3)
    expect(firm + soft).toBeCloseTo(kN(100), 3)
  })

  it('holds a load on a device, and lets it run when told so', () => {
    const bolt = load('bolt', 'hanger', 'eye', 0, 0), dev = load('dev', 'descender', 'cam', 0, 200), clip = seat('clip', 'carabiner-lock', 'top', portOf(dev, 'eye')), m = seat('m', 'load', 'eye', portOf(clip, 'bottom'))
    const items = (d: Gear) => [bolt, d, clip, m, rope('r', [on(bolt, 'eye'), on(d, 'cam'), at(0, 400)], { load: { end: 0 } })]
    expect(pull(items(dev), 'bolt')).toBeCloseTo(kN(100), 4)
    expect(loadsOf(items({ ...dev, load: { grip: false } })).moving[0].force.y).toBeCloseTo(kN(100), 2)
  })
})

it('keeps what was entered in a project file, within its limits', () => {
  const m = load('m', 'load', 'eye', 0, 0, { load: { mass: 85, fixed: false, grip: true } }), r = rope('r', [at(0, 0), at(0, 9)], { model: 'some-rope', load: { stretch: 9, tension: 2, length: 40, start: 0, end: 0.5, dynamic: true } })
  const back = (items: Item[]) => parseFile(toFile({ ...newDesign(), steps: [{ id: 's', title: '', text: '', items }] })).steps[0].items
  expect(back([m, r])).toEqual([m, r])
  expect(back([{ ...m, load: { mass: 1e9 } }, { ...r, load: { stretch: -1, tension: NaN } }]).map((i) => 'load' in i && i.load)).toEqual([{ mass: 5000 }, { stretch: 0.01 }])
})

it('keeps a trolley on the line that bends under it, whichever way the line was drawn', () => {
  const trolley = newGear('trolley', { x: 0, y: 6 }, { id: 't' }), a = load('a', 'hanger', 'eye', -400, 10), b = load('b', 'hanger', 'eye', 400, 10), m = seat('m', 'load', 'eye', portOf(trolley, 'eye'))
  const nodes = [on(a, 'eye'), { ...on(trolley, 'left'), flip: true }, { ...on(trolley, 'right'), flip: true }, on(b, 'eye')]
  for (const way of [nodes, [...nodes].reverse()]) for (const flips of [[true, true], [false, false], [true, false], [false, true]]) {
    const line = rope('line', way.map((n, k) => (k === 1 || k === 2 ? { ...n, flip: flips[k - 1] || undefined } : n)))
    const sideOf = (items: Item[]) => { const now = resolveNodes(items.find((i): i is Rope => i.id === 'line')!, items); return [1, 2].map((k) => wheelSide(now, k)) }
    const items = [a, b, trolley, m, line]
    expect(sideOf(loadsOf(items).items)).toEqual(sideOf(items))
  }
})

describe('our examples', () => {
  const steps = [...GEAR_EXAMPLES, ...KNOT_EXAMPLES, ...OWN, { id: 'z-rig', design: zRigExample() }].flatMap((e) => e.design.steps.map((s, i) => ({ name: `${e.id} ${i + 1}`, items: s.items })))
  it.each(steps)('comes to rest: $name', ({ items }) => {
    const l = loadsOf(items)
    expect(l.settled).toBe(true)
    // What pulls on the anchors is the weight that hangs there, and nothing else.
    // What hangs from one point does not turn.
    for (const id of ['stretcher', 'attendant']) { const was = items.find((i) => i.id === id), is = l.items.find((i) => i.id === id); if (was?.type === 'gear' && is?.type === 'gear') expect(is.rot).toBeCloseTo(was.rot, 3) }
    const down = l.reactions.reduce((s, r) => s + r.force.y, 0)
    expect(down).toBeCloseTo(kN(l.mass), 2)
  })
})

it('tells every kind of rope by its stretch', () => {
  const keys = ROPE_KINDS.map((k) => `${k.stretch} ${!!k.dynamic}`)
  expect(new Set(keys).size).toBe(keys.length)
  // About 1 % for Dyneema and 1.2 % for aramid, at 30 % of what the cord breaks at.
  const one = (name: string) => ROPE_KINDS.find((k) => k.name === name)!.stretch
  expect(stretchAt(one('Dyneema cord, 5 mm'), 0.3 * 11)).toBeCloseTo(1, 0)
  expect(stretchAt(one('Aramid cord, 5.5 mm'), 0.3 * 17)).toBeCloseTo(1.2, 1)
})

it.each(['rope', 'locked'])('hangs a Radeberger Haken straight, also with turns round its arm: %s', (port) => {
  const b = gear('b', 'hanger', 0, 0), c = seat('c', 'carabiner-lock', 'top', portOf(b, 'eye')), g = gear('g', 'radeberger-haken', 0, 200), k = seat('k', 'carabiner-lock', 'top', portOf(g, 'eye')), l = seat('l', 'load', 'eye', portOf(k, 'bottom'))
  const got = loadsOf([b, c, g, k, l, gear('h', 'hand', 70, 380), rope('r', [on(c, 'bottom'), on(g, port), at(70, 380)], { start: 'eight-loop' })])
  expect(got.settled).toBe(true)
  expect(got.runs[0].tension).toBeCloseTo(0.98, 2)
  expect(got.items.find((i): i is Gear => i.id === 'g')!.rot).toBeCloseTo(0, 1)
})

it('hangs a coil straight when a slack rope goes on from it', () => {
  const b = gear('b', 'hanger', 0, 0), c = seat('c', 'carabiner', 'top', portOf(b, 'eye')), k = seat('k', 'rope-coil', 'eye', portOf(c, 'bottom')), other = gear('o', 'hanger', 60, 0)
  const got = loadsOf([b, c, k, other, rope('r', [on(k, 'line'), at(45, 160), on(other, 'eye')])])
  expect(got.settled).toBe(true)
  expect(Math.abs(got.items.find((i): i is Gear => i.id === 'k')!.rot)).toBeLessThan(1)
  expect(got.reactions.reduce((s, r) => s + r.force.y, 0)).toBeCloseTo(kN(4), 3)
})

describe('a bag that rope runs into', () => {
  const b = gear('b', 'hanger', 0, 0), c = seat('c', 'carabiner-lock', 'top', portOf(b, 'eye')), other = gear('o', 'hanger', 60, 0)
  it('stands on the ground and does not hang from the rope', () => {
    const bag = gear('bag', 'bag', 0, 200), got = loadsOf([b, c, bag, rope('r', [on(c, 'bottom'), on(bag, 'mouth')], { start: 'eight-loop' })])
    expect(got.settled).toBe(true)
    expect(got.items.find((i): i is Gear => i.id === 'bag')).toMatchObject({ x: 0, y: 200 })
    expect(got.mass).toBe(0)
  })
  it('hangs straight by its handle', () => {
    const bag = seat('bag', 'bag', 'eye', portOf(c, 'bottom')), got = loadsOf([b, c, bag, other, rope('r', [on(bag, 'mouth'), at(50, 120), on(other, 'eye')])])
    expect(got.settled).toBe(true)
    expect(Math.abs(got.items.find((i): i is Gear => i.id === 'bag')!.rot)).toBeLessThan(1.5)
    expect(got.reactions.reduce((s, r) => s + r.force.y, 0)).toBeCloseTo(kN(10), 3)
  })
})
