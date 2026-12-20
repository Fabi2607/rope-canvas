import type { Gear, Item, Step, Vec } from '../model/types'
import { arrow, at, cord, design, dimension, gear, on, portOf, rope, seat, step, text, v, type Case } from './kit'

/** Cases from the tech tip on tensioning a tyrolean. Values are the published measurements. */

export const PX_PER_M = 26
const SPAN = 14 * PX_PER_M + 40
const BLUE = '#2196d3'
const source = 'Tyrolean tech tip' as const

/** Near anchor with descender on the left, plain anchor on the right. The line lies at y = 0. */
function ends(model?: string) {
  const near = seat('near', 'hanger', 'eye', v(0, 0), { rot: -90 })
  const nearClip = seat('near-clip', 'carabiner-lock', 'top', v(0, 0), { rot: -90 })
  const device = seat('device', 'descender', 'eye', portOf(nearClip, 'bottom'), { rot: -90, ...(model ? { model } : {}) })
  const far = seat('far', 'hanger', 'eye', v(SPAN, 0), { rot: 90 })
  const farClip = seat('far-clip', 'carabiner-lock', 'top', v(SPAN, 0), { rot: 90 })
  return { near, nearClip, device, far, farClip, all: [near, nearClip, device, far, farClip] }
}
/** The product drawing for a device, where there is one for exactly that product. */
const MODELS: Record<string, string> = { MAESTRO: 'petzl-maestro-s', 'MAESTRO S': 'petzl-maestro-s', "I'D S": 'petzl-id-s', "RIG / I'D S": 'petzl-id-s' }

const force = (t: string) => text('force', 22, -34, t, { bold: true })
const deviceName = (t: string) => text('device-name', -20, -74, t)
const HALFWAY = 230

/** The line with nothing on it. */
function tight(kn: string, device = ''): Item[] {
  const e = ends(MODELS[device])
  return [...e.all, rope('line', [on(e.farClip, 'bottom'), on(e.device, 'cam', v(-8, 4)), at(72, 70)], { color: BLUE, start: 'eight-loop' }), force(kn)]
}
/** The line loaded in the middle. `sag` is measured from the anchors to the lowest point of the rope. */
function loaded(kn: string, kg: string, sag: number, label = '', device = ''): Item[] {
  const e = ends(MODELS[device])
  const wheel = v(HALFWAY, sag * PX_PER_M - 14)
  const carriage = seat('carriage', 'pulley', 'wheel', wheel, { rot: 180 })
  const load = seat('load', 'load', 'eye', portOf(carriage, 'eye'), { label: kg, scale: 1.2 })
  return [
    ...e.all, carriage, load, force(kn),
    rope('line', [on(e.farClip, 'bottom'), on(carriage, 'wheel'), on(e.device, 'cam', v(-8, 4)), at(72, 70)], { color: BLUE, start: 'eight-loop' }),
    ...(label ? [arrow('level', v(HALFWAY + 60, 0), v(SPAN + 50, 0), '', { style: 'line' as const }), dimension('sag', v(SPAN + 62, 0), v(SPAN + 62, sag * PX_PER_M), label)] : []),
  ]
}

/** Clamp on the line with a travelling pulley: three strands pull on it. */
function threeToOne(tail: (e: ReturnType<typeof ends>) => { gear: Gear[]; nodes: ReturnType<typeof at>[] }, device = ''): Item[] {
  const e = ends(MODELS[device])
  const t = tail(e)
  const clamp = gear('clamp', 'rope-clamp', 220, -5, { rot: 90 })
  const travel = gear('travel', 'pulley', 146, 24, { rot: 110 })
  return [
    ...e.all, ...t.gear, clamp, travel, cord('link', [on(clamp, 'eye'), on(travel, 'eye')]),
    rope('line', [on(e.farClip, 'bottom'), on(e.device, 'cam'), on(travel, 'wheel'), ...t.nodes], { color: BLUE, start: 'eight-loop' }),
    gear('shortened', 'shortened', 266, -3),
  ]
}
/** People hang on the strand, redirected over a pulley at the anchor. */
const suspended = (people: 1 | 2, device = '') => threeToOne((e) => {
  const redirect = seat('redirect', 'pulley', 'eye', portOf(e.near, 'eye'))
  const x = redirect.x - 14
  const team = Array.from({ length: people }, (_, i) => seat(`person${i}`, 'rescuer-hanging', 'hand', v(x, 130 + i * 150)))
  return { gear: [redirect, ...team], nodes: [on(redirect, 'wheel'), ...team.flatMap((g) => [on(g, 'hand'), on(g, 'harness')]), at(x - 4, 130 + people * 150, v(-4, 10)), at(x + 18, 160 + people * 150)] }
}, device)
const down = (x = -60) => arrow('pull', v(x, 60), v(x, 110))
const THREE = { moving: ['clamp', 'travel'], count: 3 }

function fivePull(): Item[] {
  const e = ends()
  const clamp = gear('clamp', 'rope-clamp', 232, -2, { rot: 90 })
  const second = seat('second', 'hanger', 'eye', v(0, 84), { rot: -90 })
  const fixed = seat('fixed', 'pulley-double', 'eye', v(0, 84), { rot: -90 })
  const travel = gear('travel', 'pulley-double', 166, 62, { rot: 70 })
  const puller = seat('puller', 'rescuer-hauling', 'hand', v(40, 190))
  const helper = seat('helper', 'rescuer-standing', 'hand', v(92, -122))
  return [
    ...e.all, clamp, second, fixed, travel, puller, helper, cord('link', [on(clamp, 'eye'), on(travel, 'eye')]),
    rope('line', [on(e.farClip, 'bottom'), on(e.device, 'cam'), on(helper, 'hand', v(5, -8)), at(112, -34)], { color: BLUE, start: 'eight-loop' }),
    rope('tackle', [on(travel, 'becket'), on(fixed, 'inner'), on(travel, 'inner'), on(fixed, 'outer'), on(travel, 'outer'), on(puller, 'hand', v(-10, 24)), at(-40, 262)], { color: '#4caf50' }),
    arrow('pull', v(140, 160), v(90, 190)), gear('shortened', 'shortened', 276, -1),
  ]
}

function simplePull(): Item[] {
  const e = ends()
  const team = [0, 1, 2, 3].map((i) => seat(`person${i}`, 'rescuer-hauling', 'hand', v(130 + i * 72, 66 + i * 22), { flip: true }))
  return [
    ...e.all, ...team, arrow('pull', v(70, 80), v(112, 93)), gear('shortened', 'shortened', 230, -4),
    rope('line', [on(e.farClip, 'bottom'), on(e.device, 'cam'), ...team.slice(0, -1).map((g) => on(g, 'hand')), on(team[3], 'hand', v(-10, 30)), at(440, 210)], { color: BLUE, start: 'eight-loop' }),
  ]
}

const tensioning = (id: string, title: string, items: Item[], words: string, rest: Partial<Case>): Case =>
  ({ id, group: 'Tensioning a tyrolean', source, figure: 'Section 1', credit: 'Petzl tyrolean tech tip, section 1', design: design(title, [step('Tensioning the line', items, words)]), shows: [], ...rest })

function release(device: string, people: 1 | 2, before: string, after: string, mark: 'correct' | 'caution'): Case {
  const operator = seat('operator', 'rescuer-standing', 'hand', v(71, 92))
  const freed = loaded('', '250 kg', 3.4, '', device).filter((i) => i.id !== 'force').map((i) => (i.type === 'rope' && i.id === 'line' ? { ...i, nodes: [...i.nodes.slice(0, -1), at(74, 118)] } : i))
  const steps: Step[] = [
    step('Tension', [...suspended(people, device), down(), deviceName(device)], `${people === 1 ? 'One person hangs' : 'Two people hang'} on the haul strand of the 3:1. Test line: 25 m of AXIS 11 mm, 85 kg per person.`),
    step('Line tensioned', [...tight(before, device), deviceName(device)], `Force at the anchor: ${before}.`),
    step('Line loaded', [...loaded(after, '250 kg', 2.2, '', device), deviceName(device)], `With 250 kg on the line, the force at the anchor is ${after}.`),
    step('Release', [...freed, operator, gear('mark', mark, 84, -34, { scale: 1.3 }), arrow('lower', v(HALFWAY, 170), v(HALFWAY, 215))], mark === 'correct' ? 'The line can be released under load.' : 'Above 5 kN these devices are hard to release in a controlled way.'),
  ]
  return { id: `release-${people}-${device.toLowerCase().replace(/[^a-z]+/g, '-')}`, group: 'Tensioning a tyrolean', source, figure: 'Section 2', credit: 'Petzl tyrolean tech tip, section 2', design: design(`Tension and release: ${device}, ${people === 1 ? 'one person' : 'two people'}`, steps), shows: [device, before, after, '250 kg'], strands: THREE }
}

function sagTest(line: string, initial: string, after: string, sag: number): Case {
  return {
    id: `sag-${line.split(' ')[0].toLowerCase()}-${initial[0]}`, group: 'Tyrolean: sag under load', source, figure: 'Section 3', credit: 'Petzl tyrolean tech tip, section 3',
    design: design(`Sag under load: ${line}, ${initial}`, [
      step('Initial tension', [...tight(initial, 'MAESTRO'), deviceName(line)], `14 m line, tensioned to ${initial}.`),
      step('200 kg on the line', [...loaded(after, '200 kg', sag, `${sag} m`, 'MAESTRO'), deviceName(line)], `The line sags ${sag} m. The force at the anchor rises to ${after}.`),
    ]),
    shows: [line, initial, after, '200 kg', `${sag} m`], sag: [null, sag],
  }
}

function fallTest(test: 1 | 2, device: string, line: string, initial: string, peak: string, sag: number, slip: number, damaged = false): Case {
  const e = ends(MODELS[device])
  const carriage = seat('carriage', 'pulley', 'wheel', v(HALFWAY, -14), { rot: 180 })
  const eye: Vec = portOf(carriage, 'eye')
  const load = seat('load', 'load', 'eye', v(eye.x, eye.y + 24), { label: '200 kg', scale: 1.2 })
  const title = `${device} + ${line}`
  const ready: Item[] = [
    ...e.all, carriage, load, force(initial), deviceName(title),
    // The wheel rides on the line, so the rope passes under it.
    rope('line', [on(e.farClip, 'bottom'), { ...on(carriage, 'wheel'), flip: true }, on(e.device, 'cam', v(-8, 4)), at(72, 70)], { color: BLUE, start: 'eight-loop' }),
    cord('slack', [on(carriage, 'eye', v(20, 8)), on(load, 'eye')], { color: '#4caf50' }),
    text('drop', HALFWAY - 36, 118, 'Fall 50 cm'),
  ]
  const caught: Item[] = [
    ...loaded(peak, '200 kg', sag, `${sag} m max`, device), deviceName(title), text('slip', 4, 106, `slippage\n+ ${slip} cm`),
    ...(slip ? [arrow('slipping', v(96, 46), v(134, 60))] : []),
    ...(damaged ? [gear('damage', 'caution', 22, 150, { label: 'Sheath damaged', scale: 1.3 })] : []),
  ]
  return {
    id: `fall${test}-${title.toLowerCase().replace(/[^a-z0-9<]+/g, '-').replace('<', 'before-')}-${initial[0]}`, group: 'Tyrolean: fall tests', source, figure: `Section 4, test ${test}`, credit: `Petzl tyrolean tech tip, section 4, test ${test}`,
    design: design(`Fall test ${test}: ${title}, ${initial}`, [
      step('Before the fall', ready, `14 m line, tensioned to ${initial}. The load hangs on a slack sling and drops 50 cm.`),
      step('Fall caught', caught, `The force at the anchor peaks at ${peak}. The line sags up to ${sag} m. ${slip ? `The rope slips ${slip} cm through the device.` : 'The rope does not slip in the device.'}${damaged ? ' The sheath is damaged.' : ''}`),
    ]),
    shows: [title, initial, peak, 'Fall 50 cm', `+ ${slip} cm`, `${sag} m max`], sag: [null, sag],
  }
}

function stopper(): Case {
  const e = ends()
  const clip = gear('knot-clip', 'carabiner', 150, 116, { rot: -40 })
  return {
    id: 'stopper-knot', group: 'Tensioning a tyrolean', source, figure: 'Section 4, stopper knot', credit: 'Petzl tyrolean tech tip, section 4, stopper knot',
    design: design('Stopper knot behind the descender', [step('Knot tied close to the device', [
      ...e.all, clip, gear('shortened', 'shortened', 260, -4),
      rope('line', [on(e.farClip, 'bottom'), on(e.device, 'cam'), on(clip, 'top')], { color: BLUE, start: 'eight-loop', end: 'slip-loop' }),
    ], 'A knot that can be released under load sits close behind the descender.')]),
    shows: [], simplified: 'The long tail of the slip knot is cut short.',
  }
}

const AXIS = 'AXIS 11 mm', VECTOR = 'VECTOR 12.5 mm'
export const TYROLEAN: Case[] = [
  tensioning('tension-direct', 'Direct pull by a team', simplePull(), 'Three to five people pull directly on the strand behind the descender.', {}),
  tensioning('tension-3-1', '3:1 pulled by two people', [...threeToOne(() => {
    const team = [seat('person0', 'rescuer-hauling', 'hand', v(96, 104)), seat('person1', 'rescuer-hauling', 'hand', v(24, 130))]
    return { gear: team, nodes: [on(team[0], 'hand'), on(team[1], 'hand', v(-12, 26)), at(-60, 206)] }
  }), arrow('pull', v(170, 90), v(126, 108))], 'One or two people pull. A rope clamp and a travelling pulley make three strands.', { strands: THREE }),
  tensioning('tension-5-1', '5:1 pulled by one person', fivePull(), 'One person pulls on a separate 5:1 tackle, here in green. A second person takes in the slack behind the descender.', { strands: { moving: ['travel'], count: 5 } }),
  tensioning('tension-hang-1', '3:1 with one person hanging', [...suspended(1), down()], 'One person hangs on the haul strand, redirected at the anchor.', { strands: THREE }),
  tensioning('tension-hang-2', '3:1 with two people hanging', [...suspended(2), down()], 'Two people hang on the haul strand, redirected at the anchor.', { strands: THREE }),
  release("RIG / I'D S", 1, '1.6 kN', '4.8 kN', 'correct'),
  release("RIG / I'D S", 2, '2.5 - 2.8 kN', '5 - 5.5 kN', 'caution'),
  release('MAESTRO', 2, '3.4 kN', '5.8 kN', 'correct'),
  sagTest(AXIS, '1 kN', '3.4 kN', 2.2), sagTest(AXIS, '3 kN', '5.4 kN', 1.4),
  sagTest(VECTOR, '1 kN', '3.6 kN', 2), sagTest(VECTOR, '3 kN', '5.4 kN', 1.4),
  fallTest(1, 'MAESTRO S', AXIS, '1 kN', '6.9 kN', 3.45, 0), fallTest(1, 'MAESTRO S', AXIS, '2 kN', '7.9 kN', 2.7, 0), fallTest(1, 'MAESTRO S', AXIS, '3 kN', '10.3 kN', 2.6, 0),
  fallTest(1, 'MAESTRO L', VECTOR, '1 kN', '9.2 kN', 3.15, 0), fallTest(1, 'MAESTRO L', VECTOR, '2 kN', '10.4 kN', 2.6, 0),
  fallTest(2, 'MAESTRO S', AXIS, '2 kN', '7.9 kN', 2.7, 0), fallTest(2, 'MAESTRO L', VECTOR, '2 kN', '10.4 kN', 2.6, 0),
  fallTest(2, "I'D S", AXIS, '2 kN', '7.7 kN', 3.7, 95), fallTest(2, "I'D L", VECTOR, '2 kN', '9.1 kN', 3.05, 30),
  fallTest(2, "I'D S < 2019", AXIS, '2 kN', '6.9 kN', 3.95, 120), fallTest(2, "I'D L < 2019", VECTOR, '2 kN', '9.1 kN', 3.05, 35),
  fallTest(2, 'RIG', AXIS, '2 kN', '8.6 kN', 3.7, 0, true),
  stopper(),
]
