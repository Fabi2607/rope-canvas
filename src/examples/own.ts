import { add, mul, sub, unit } from '../model/geometry'
import type { Design, Gear, Item, Vec } from '../model/types'
import { aim, arrow, at, cord, design, gear, on, portOf, rope, seat, slung, step, terrain, text, v, type Group } from '../cases/kit'
import { CAVING_EXAMPLES, stagedHaul } from './caving'
import { GEAR_EXAMPLES } from './gear'
import { KNOT_EXAMPLES } from './knots'

/** Examples of our own. They follow no publication, so every build contains them. */
export interface OwnExample { id: string; group: Group; design: Design }

const BLUE = '#2196d3', GREEN = '#4caf50'
const caution = (x: number, y: number) => gear('caution', 'caution', x, y, { scale: 1.6 })

/** An anchor clip with a descender behind it, both pointing at where the rope goes. */
function braked(id: string, from: Vec, to: Vec): [clip: Gear, device: Gear] {
  const rot = aim(from, to)
  const clip = seat(`${id}-clip`, 'carabiner-lock', 'top', from, { rot, scale: 0.8 })
  return [clip, seat(`${id}-device`, 'descender', 'eye', portOf(clip, 'bottom'), { rot })]
}

function tripodLower(): Design {
  const GROUND = 143
  const ground = [
    terrain('left', 'rock', [[-470, GROUND], [-84, GROUND], [-74, 220], [-86, 380], [-72, 560], [-84, 640], [-470, 640]]),
    terrain('right', 'rock', [[470, GROUND], [84, GROUND], [78, 260], [88, 420], [76, 640], [470, 640]]),
  ]
  const tripod = gear('tripod', 'tripod', 0, 0, { scale: 1.7 })
  const plate = seat('plate', 'rigging-plate', 'top', portOf(tripod, 'head'), { scale: 1.2 })
  const side = (s: -1 | 1) => {
    const n = s < 0 ? 'main' : 'belay'
    const pulley = seat(`${n}-pulley`, 'pulley', 'eye', portOf(plate, s < 0 ? 'left' : 'right'), { scale: 0.9 })
    const boulder = gear(`${n}-boulder`, 'boulder', s * 322, GROUND - 28, { flip: s > 0 })
    const [clip, device] = braked(n, v(s * 262, GROUND - 26), portOf(pulley, 'wheel'))
    const operator = seat(`${n}-operator`, 'rescuer-standing', 'hand', v(s * 392, GROUND - 96), { flip: s > 0 })
    return { n, s, gear: [pulley, boulder, clip, slung(`${n}-sling`, clip, boulder), device, operator], pulley, device, operator }
  }
  const sides = [side(-1), side(1)]
  const lowered = (y: number): Item[] => {
    const person = seat('person', 'rescuer-hanging', 'harness', v(0, y))
    // Upside down: both ropes end at its two outer holes, and the rescuer hangs from the single one, with the plate overhead.
    const meet = seat('meet', 'rigging-plate', 'top', v(0, y - 92), { rot: 180 })
    return [...ground, tripod, plate, ...sides.flatMap((q) => q.gear), person, meet, cord('sling', [on(meet, 'top'), on(person, 'harness')]), ...sides.map(({ n, s, pulley, device, operator }) =>
      rope(n, [on(meet, s < 0 ? 'right' : 'left'), on(pulley, 'wheel'), on(device, 'cam'), on(operator, 'hand', v(s * 6, 34)), at(s * 462, GROUND - 4)], { start: 'eight-loop', color: s < 0 ? BLUE : GREEN }))]
  }
  const names = [text('main-name', -330, GROUND + 40, 'Main rope', { size: 20, bold: true }), text('belay-name', 230, GROUND + 40, 'Second rope', { size: 20, bold: true })]
  return design('Lowering from a tripod on two ropes', [
    step('Load both ropes', [...lowered(200), ...names], 'Each rope has its own pulley, anchor, descender and operator.\nThe rescuer sits down into the ropes over the shaft. Both operators hold.'),
    step('Lower', [...lowered(500), ...names, arrow('down', v(58, 230), v(58, 320))], 'The main rope operator lowers at a steady speed. The second rope is paid out with no slack.'),
  ])
}

function dropLoop(): Design {
  const FLOOR = 520, TOP = -200
  const rock = [
    terrain('roof', 'rock', [[-250, TOP - 80], [430, TOP - 80], [430, TOP - 44], [190, TOP - 34], [60, TOP - 22], [-90, TOP - 24], [-250, TOP - 36]]),
    terrain('ledge', 'rock', [[430, 0], [132, 0], [124, 40], [136, 240], [128, FLOOR], [-250, FLOOR], [-250, FLOOR + 26], [430, FLOOR + 26]]),
  ]
  const scale = 1.4
  const bolts = [seat('fixed-bolt', 'hanger', 'eye', v(-20, TOP)), seat('capture-bolt', 'hanger', 'eye', v(42, TOP))]
  const clip = seat('fixed-clip', 'carabiner-lock', 'top', v(-20, TOP), { scale: 0.8 })
  const capture = seat('capture', 'pulley-capture', 'eye', v(42, TOP), { scale })
  const hauler = seat('hauler', 'rescuer-hauling', 'hand', v(222, -104), { flip: true })
  const pulleyAt = (y: number) => seat('travel', 'pulley', 'eye', v(0, y), { rot: 180, scale })
  const line = (p: Gear) => rope('main', [on(clip, 'bottom'), on(p, 'wheel'), on(capture, 'wheel'), on(hauler, 'hand', v(8, 34)), at(370, -5)], { start: 'eight-loop', color: BLUE })
  const base = [...rock, ...bolts, clip, capture, hauler]
  const helper = gear('helper', 'rescuer-standing', -150, FLOOR - 74)
  const low = pulleyAt(300)
  const hung = (y: number): Item[] => {
    const p = pulleyAt(y), join = seat('join', 'carabiner-lock', 'top', v(0, y), { scale: 0.8 })
    const load = seat('stretcher', 'stretcher', 'master', portOf(join, 'bottom'))
    return [...base, p, join, load, line(p)]
  }
  const strands = [gear('one', 'number', -46, 60, { label: '1' }), gear('two', 'number', 46, 60, { label: '2' })]
  return design('2:1 haul with a dropped loop', [
    step('Drop the loop', [...base, low, line(low), gear('stretcher', 'stretcher', 0, FLOOR - 20), helper, arrow('down', v(62, 190), v(62, 270))], 'Fix the end of the rope at the anchor. Run the other strand through a progress-capture pulley.\nLower the loop with a pulley on it.'),
    step('Clip the load', [...hung(FLOOR - 124), helper], 'The helper clips the pulley to the stretcher. No rope end has to reach the load.'),
    step('Haul', [...hung(210), helper, ...strands, arrow('up', v(106, 400), v(106, 300)), arrow('pull', v(312, -84), v(412, -84), 'PULL')], 'Two strands carry the load. For 1 m of lift, 2 m of rope come in. The progress-capture pulley holds between pulls.'),
  ])
}

function deviation(): Design {
  const left = terrain('left', 'rock', [[-200, -120], [-16, -120], [-10, -40], [-18, 40], [-10, 130], [4, 190], [2, 240], [-26, 300], [-40, 420], [-34, 560], [-200, 560]])
  const right = terrain('right', 'rock', [[330, -120], [236, -120], [226, 0], [216, 110], [208, 190], [222, 280], [240, 420], [232, 560], [330, 560]])
  const bolt = seat('bolt', 'hanger', 'eye', v(6, -60)), clip = seat('clip', 'carabiner-lock', 'top', v(6, -60), { scale: 0.8 })
  const start = portOf(clip, 'bottom'), bend = v(78, 196)
  // The carabiner points along the pull of the rope, towards the middle between its two strands.
  const pull = unit(add(unit(sub(start, bend)), v(0, 1)))
  const eye = add(bend, mul(pull, -126)), rot = aim(eye, bend)
  const side = seat('side-bolt', 'hanger', 'eye', eye, { rot, scale: 0.9 })
  // Its wide end holds the rope.
  const ring = seat('side-clip', 'carabiner', 'top', bend, { rot: rot + 180, scale: 0.8 })
  const person = seat('person', 'rescuer-hanging', 'chest', v(78, 400), { flip: true })
  return design('Deviation that keeps the rope off the rock', [
    step('Rope on the rock', [left, right, bolt, clip, rope('main', [on(clip, 'bottom'), at(6, 190), at(4, 540)], { start: 'eight-loop', color: BLUE }), caution(62, 212)], 'From the anchor the rope hangs against a bulge. It would rub there with every movement.'),
    step('Deviation placed', [left, right, bolt, clip, side, ring, cord('side-sling', [on(side, 'eye'), on(ring, 'bottom')]), rope('main', [on(clip, 'bottom'), on(ring, 'top'), on(person, 'chest'), at(78, 540)], { start: 'eight-loop', color: BLUE }), person], 'A sling on the other wall pulls the rope aside. Below the carabiner it hangs free.\nOn the way down, unclip the carabiner and clip it back in above you.'),
  ])
}

function guidedLower(): Design {
  const land = [
    terrain('water', 'water', [[-176, 474], [470, 474], [470, 540], [-176, 540]]),
    terrain('cliff', 'rock', [[-470, -380], [-322, -380], [-310, -240], [-316, -90], [-312, 0], [-184, 0], [-172, 40], [-186, 240], [-166, 420], [-176, 540], [-470, 540]]),
    terrain('bank', 'rock', [[400, 540], [420, 470], [446, 424], [740, 420], [740, 540]]),
  ]
  const high = v(-296, -302), boulder = gear('boulder', 'boulder', 632, 394, { flip: true }), far = v(566, 396)
  const slope = aim(high, far)
  const top = [seat('line-bolt', 'hanger', 'eye', high), seat('control-bolt', 'hanger', 'eye', v(-296, -236))]
  const a = seat('line-clip', 'carabiner-lock', 'top', high, { rot: slope, scale: 0.8 })
  const b = seat('far-clip', 'carabiner-lock', 'top', far, { rot: aim(far, high), scale: 0.8 })
  const operator = seat('operator', 'rescuer-standing', 'hand', v(-222, -92), { scale: 0.9, flip: true })
  const receiver = gear('receiver', 'rescuer-standing', 706, 346, { flip: true })
  const [from, to] = [portOf(a, 'bottom'), portOf(b, 'bottom')]
  const ride = (t: number): Item[] => {
    const trolley = gear('trolley', 'trolley', 0, 0, { rot: slope + 90 })
    // Both wheels ride on the line, 6 above the middle of the trolley and 10 in radius.
    const along = unit(sub(to, from)), up = v(along.y, -along.x), rail = add(from, mul(sub(to, from), t)), c = add(rail, mul(up, -4))
    const car: Gear = { ...trolley, x: c.x, y: c.y }
    const load = seat('stretcher', 'stretcher', 'master', add(portOf(car, 'eye'), v(0, 26)), { scale: 0.85 })
    const [clip, device] = braked('control', v(-296, -236), portOf(car, 'eye'))
    return [...land, ...top, a, b, boulder, slung('far-sling', b, boulder), operator, receiver, clip, device, car, load,
      rope('line', [on(a, 'bottom'), { ...on(car, 'left'), flip: true }, { ...on(car, 'right'), flip: true }, on(b, 'bottom')], { start: 'eight-loop', end: 'eight-loop', load: { tension: 1 } }),
      rope('control', [on(car, 'eye'), on(device, 'cam'), on(operator, 'hand', v(-8, 30)), at(-204, -4)], { start: 'eight-loop', color: BLUE }),
      cord('hang', [on(car, 'eye'), on(load, 'master')])]
  }
  return design('Guided lower across water', [
    step('Leave the cliff', [...ride(0.34), text('line-name', 136, 16, 'Guide line', { size: 22, bold: true }), text('control-name', -172, 100, 'Control rope', { size: 22, bold: true })], 'The guide line runs from the cliff to the far bank. The stretcher hangs from a trolley on it.\nThe control rope holds the stretcher back.'),
    step('Arrive at the bank', [...ride(0.7), arrow('travel', v(0, 60), v(90, 133))], 'The operator lets the control rope out through the descender. The receiver waits clear of the line and takes the stretcher at the bank.'),
  ])
}

export const OWN: OwnExample[] = [
  { id: 'tripod-lower', group: 'Hauling and lowering', design: tripodLower() },
  { id: 'drop-loop', group: 'Hauling and lowering', design: dropLoop() },
  { id: 'guided-lower', group: 'Hauling and lowering', design: guidedLower() },
  { id: 'staged-haul', group: 'Hauling and lowering', design: stagedHaul() },
  { id: 'deviation', group: 'Caving: rigging and knots', design: deviation() },
  ...CAVING_EXAMPLES.map((e): OwnExample => ({ ...e, group: 'Caving: rigging and knots' })),
  ...GEAR_EXAMPLES.map((e): OwnExample => ({ ...e, group: 'Anchors and connectors' })),
  ...KNOT_EXAMPLES.map((e): OwnExample => ({ ...e, group: 'Knots and hitches' })),
]
