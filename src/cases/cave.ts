import type { Item, Vec } from '../model/types'
import { arrow, at, cord, design, dimension, gear, inset, legs, on, portOf, rope, seat, smooth, step, terrain, text, threePoint, v, type Case } from './kit'

/** Cases from the sample pages of the cave rescue handbook. */
const source = 'Cave rescue handbook' as const
const credit = (figure: number) => `Cave Rescue handbook, figure ${figure}`
const GREEN = '#4caf50', BLUE = '#2196d3', ORANGE = '#f0932b', GREY = '#a9afb5'

// ---- 17: carabiner strength by direction
function carabinerStrength(): Case {
  const big = (kind = 'carabiner') => gear('biner', kind, 0, 0, { rot: 90, scale: 3 })
  const pins = (a: Vec, b: Vec) => [gear('pin1', 'dot', a.x, a.y, { scale: 1.8 }), gear('pin2', 'dot', b.x, b.y, { scale: 1.8 })]
  const along = [...pins(v(-53, 0), v(58, 0)), arrow('left', v(-92, 0), v(-150, 0)), arrow('right', v(92, 0), v(150, 0))]
  return {
    id: 'carabiner-strength', group: 'Anchors and connectors', source, figure: '17', credit: credit(17),
    design: design('Minimum strength of a non-locking carabiner', [
      step('Along the major axis', [big(), ...along, text('kn', -24, 84, '20 kN', { bold: true }), gear('pin', 'dot', 70, 80, { label: 'd = 12 mm', scale: 1.8 })], 'The bars pull at both ends of the closed carabiner. The standard asks for at least 20 kN.'),
      step('Across the minor axis', [big(), ...pins(v(0, -22), v(0, 22)), arrow('up', v(0, -52), v(0, -105)), arrow('down', v(0, 52), v(0, 105)), text('kn', 60, 84, '7 kN', { bold: true })], 'The bars pull on the spine and the gate. The standard asks for at least 7 kN.'),
      step('Major axis, gate open', [big('carabiner-open'), ...along, text('kn', -20, 84, '7 kN', { bold: true })], 'The same pull as in step 1, with the gate open. The standard asks for at least 7 kN.'),
    ]),
    shows: ['20 kN', '7 kN', 'd = 12 mm'],
  }
}

// ---- 18: loading directions to avoid
function loadingDirections(): Case {
  const clip = (over = {}) => gear('clip', 'carabiner-lock', 0, 0, { scale: 2, ...over })
  const warn = (x: number, y: number) => gear('warn', 'caution', x, y, { scale: 1.6 })
  const hung = (rot: number, kind = 'carabiner-lock', over = {}) => {
    const h = gear('hanger', 'hanger', 0, -70, { scale: 2 })
    return [h, seat('clip', kind, 'top', portOf(h, 'eye'), { scale: 2, rot, ...over })]
  }
  return {
    id: 'loading-directions', group: 'Anchors and connectors', source, figure: '18', credit: credit(18),
    design: design('Loading directions with unknown strength', [
      step('Pulled three ways', [clip(), gear('p1', 'dot', 0, -38, { scale: 1.5 }), gear('p2', 'dot', -12, 34, { scale: 1.5 }), gear('p3', 'dot', 12, 34, { scale: 1.5 }), arrow('a', v(0, -62), v(0, -110)), arrow('b', v(-24, 56), v(-62, 92)), arrow('c', v(24, 56), v(62, 92)), warn(-74, -40)], 'Three loads pull on the carabiner at once.'),
      step('Bent over an edge', [terrain('edge', 'rock', [[-90, 0], [-14, -2], [-2, 12], [-8, 120], [-90, 120]]), ...hung(-25), arrow('a', v(40, 60), v(40, 110)), warn(70, -40)], 'The spine lies on a rock edge and is bent by the load.'),
      step('Sleeve on the edge', [terrain('edge', 'rock', [[-90, -12], [-30, -10], [-18, 2], [-14, 120], [-90, 120]]), ...hung(-12, 'carabiner-lock', { flip: true }), arrow('a', v(34, 70), v(34, 120)), warn(74, -40)], 'The locking sleeve lies on the rock edge.'),
      step('Loaded across the gate', [...hung(75), arrow('a', v(-40, 10), v(-40, 60)), warn(40, 50)], 'The carabiner has turned, and the load pulls across it.'),
      step('Gate caught on the hanger', [terrain('wall', 'rock', [[-70, -130], [-24, -126], [-28, 110], [-70, 110]]), ...hung(0, 'carabiner-open'), arrow('a', v(0, 70), v(0, 118)), warn(64, 0)], 'The gate has caught on the hanger and stays open.'),
    ]),
    shows: [],
  }
}

// ---- 46: legend
function legend(): Case {
  const row = (i: number, words: string) => text(`t${i}`, 70, 5 + i * 56, words)
  const sample = (id: string, y: number, color: string) => rope(id, [at(34, y + 26), at(4, y, v(6, -6)), at(-40, y - 4)], { color, start: 'eight-stopper' })
  return {
    id: 'legend', group: 'Symbols and communication', source, figure: '46', credit: credit(46),
    design: design('Symbols used', [step('Legend', [
      gear('ok', 'correct', 0, 0, { scale: 1.6 }), row(0, 'Correct step'),
      gear('no', 'avoid', 0, 56, { scale: 1.6 }), row(1, 'Avoid: dangerous'),
      sample('main', 112, GREY), row(2, 'Rope that moves the stretcher'),
      sample('aux', 168, GREEN), row(3, 'Auxiliary rope'),
      gear('hand', 'badge-rescuer', 0, 224, { scale: 1.6 }), row(4, 'Rescuer holding, lowering or hauling'),
      gear('load', 'badge-load', 0, 280, { scale: 1.6 }), row(5, 'Stretcher or other load'),
      gear('anchor', 'badge-anchor', 0, 336, { scale: 1.6 }), row(6, 'Anchor with two or three points'),
    ])]),
    shows: ['Correct step', 'Auxiliary rope', 'Stretcher or other load'],
  }
}

// ---- 51: tying the load-sharing anchor
function loadSharing(): Case {
  const M = v(0, 150)
  const a = threePoint(v(0, 0), M)
  const held = [...a.gear, ...legs(a.clips, M, [GREEN, ORANGE, GREEN]), gear('hand', 'hand', M.x, M.y, { scale: 1.5 })]
  const knot = gear('knot', 'load-sharing-knot', 0, 176)
  type Points = [number, number][]
  const bights = (...both: Points[]) => both.map((p, i) => rope(`bight${i}`, smooth(p.map(([x, y]) => at(x, y))), { color: [GREEN, ORANGE][i] }))
  const mirrored = (p: Points) => p.map(([x, y]): [number, number] => [-x, y])
  return {
    id: 'load-sharing-anchor', group: 'Anchors and connectors', source, figure: '51', credit: credit(51),
    design: design('Tying a load-sharing anchor', [
      step('Gather the loops', [...held, ...bights([[-5, 160], [-15, 215], [0, 252], [15, 215], [5, 160]], [[-2, 160], [-7, 212], [0, 238], [7, 212], [2, 160]])], 'Pull the sling down between the three points and hold all strands together.'),
      step('Pass the bight in front', [...held, ...bights([[6, 160], [34, 176], [72, 178], [96, 198], [72, 216], [26, 208], [-6, 160]], [[4, 160], [34, 185], [68, 188], [82, 198], [68, 206], [32, 200], [-2, 160]]), arrow('turn', v(80, 226), v(-70, 190), '', { bend: v(0, 26) })], 'Lead the bight across the front of the strands.'),
      step('Bring it round behind', [...held, ...bights(mirrored([[6, 160], [34, 176], [72, 178], [96, 198], [72, 216], [26, 208], [-6, 160]]), mirrored([[4, 160], [34, 185], [68, 188], [82, 198], [68, 206], [32, 200], [-2, 160]])), arrow('turn', v(-80, 226), v(70, 240), '', { bend: v(0, 22) })], 'Lead it on around the back.'),
      step('Knot tied', [...a.gear, ...a.clips.map((c, i) => rope(`leg${i}`, [on(knot, `leg${i + 1}`, v(-4, 0)), on(c, 'bottom', v(4, 0)), on(knot, `leg${i + 1}`)])), knot], 'The knot joins all three loops. Its eye is the master point.'),
    ]),
    shows: [],
  }
}

// ---- 52: a badly equalised anchor
function badlyEqualised(): Case {
  const M = v(0, 150)
  const a = threePoint(v(0, 0), M)
  const master = seat('master', 'carabiner-lock', 'top', M)
  const warn = gear('warn', 'caution', 46, 160, { scale: 1.5 })
  const [l, c, r] = a.clips
  // The failed left point falls away; the middle and right points hold what is left.
  const pair = [a.hangers[1], a.hangers[2], c, r]
  const low = seat('master', 'carabiner-lock', 'top', v(54, 290))
  const failed: Item[] = [
    a.hangers[1], a.hangers[2], c, r, { ...a.hangers[0], x: a.hangers[0].x - 70, y: a.hangers[0].y + 10, rot: 60, ghost: true }, master,
    gear('bang', 'failure', -110, 70, { scale: 1.5 }), warn,
    rope('freed', [on(master, 'top', v(-34, 14)), at(-92, 96, v(10, -30)), on(master, 'top')], { color: ORANGE }),
    rope('middle', [on(master, 'top', v(-10, 0)), on(c, 'bottom', v(10, 0)), on(master, 'top')], { color: GREEN }),
    rope('right', [on(master, 'top', v(-8, -4)), on(r, 'bottom', v(8, 4)), on(master, 'top')]),
    arrow('run', v(-84, 124), v(-18, 186), '', { bend: v(-10, 22) }), inset('detail', v(0, 152), v(-190, 220), 78, 2.4),
  ]
  return {
    id: 'badly-equalised-anchor', group: 'Anchors and connectors', source, figure: '52', credit: credit(52),
    design: design('A point failing on a badly equalised anchor', [
      step('Loop through three points', [...a.gear, rope('loop', [on(l, 'bottom', v(0, 14)), on(c, 'bottom', v(0, 14)), on(r, 'bottom', v(0, 190)), on(l, 'bottom')])], 'A sling runs through all three carabiners.'),
      step('Strands pulled down', [...a.gear, ...legs(a.clips, M)], 'The strands between the points are pulled down to one place.'),
      step('Master carabiner clipped', [...a.gear, master, ...legs(a.clips, master), warn], 'The master carabiner is clipped without a knot or twist. Nothing limits the strands.'),
      step('Left point fails', failed, 'The left point breaks. Its loop is free to run through the master carabiner.'),
      step('Strand runs through', [...pair, { ...a.hangers[0], x: -150, y: 150, rot: 100, ghost: true }, low, rope('loop', [on(c, 'bottom'), on(r, 'bottom', v(8, 0)), on(low, 'top', v(-8, 0)), on(c, 'bottom')]), gear('warn', 'caution', -40, 230, { scale: 1.5 })], 'The master point drops until the sling is tight between the two remaining points.'),
    ]),
    shows: [],
  }
}

// ---- 94: opening steps of a counterweight haul
function counterweight(): Case {
  const M = v(0, 130)
  const a = threePoint(v(0, 0), M)
  const top = seat('top', 'pulley', 'eye', M, { scale: 1.2 })
  const FLOOR = 640
  const base = [...a.gear, ...legs(a.clips, M), top]
  const ground = terrain('floor', 'rock', [[-170, FLOOR], [220, FLOOR], [220, FLOOR + 22], [-170, FLOOR + 22]])
  const controller = gear('controller', 'rescuer-hanging', -78, 250)
  const other = gear('counterweight', 'rescuer-hanging', 128, 318, { flip: true })
  const bag = gear('bag', 'bag', -20, 340)
  const cowstail = cord('cowstail', [at(M.x, M.y), on(controller, 'harness')], { color: ORANGE })
  const bagCord = cord('bag-cord', [on(controller, 'harness'), on(bag, 'eye')], { color: GREEN })
  const low = seat('stretcher', 'stretcher', 'master', v(22, FLOOR - 88))
  const high = seat('stretcher', 'stretcher', 'master', v(22, FLOOR - 180))
  const down = (s: typeof low) => rope('main', [on(s, 'master'), on(top, 'wheel'), on(other, 'harness')], { start: 'eight-loop', end: 'eight-loop' })
  return {
    id: 'counterweight-haul', group: 'Hauling and lowering', source, figure: '94', credit: credit(94),
    design: design('Opening steps of a counterweight haul', [
      step('Rope down the shaft', [ground, ...base, controller, bag, cowstail, bagCord, rope('main', [at(62, FLOOR - 4, v(-10, 7.5)), at(22, FLOOR - 34), on(top, 'wheel'), on(controller, 'hand')]), gear('n', 'number', -130, 560, { label: '1' }), text('floor-name', -160, FLOOR - 10, 'Shaft floor')], 'The controller hangs at the anchor. The rope runs over the pulley down to the shaft floor.'),
      step('Stretcher attached', [ground, ...base, controller, other, cowstail, low, gear('attendant', 'rescuer-standing', -104, FLOOR - 73), down(low), gear('n', 'number', -130, 500, { label: '2' }), inset('detail', v(0, 165), v(-190, 110), 66, 2), arrow('turn', v(-220, 206), v(-160, 206), '90°', { bend: v(0, 12) }), arrow('up', v(80, 470), v(80, 400)), text('state', -40, FLOOR + 44, 'STRETCHER ATTACHED', { bold: true })], 'The stretcher is tied to the rope. The counterweight is tied to the other strand.'),
      step('Stretcher clear', [ground, ...base, controller, { ...other, highlight: true }, cowstail, high, down(high), gear('n', 'number', -130, 500, { label: '3' }), arrow('up', v(90, 480), v(90, 410)), text('state', -40, FLOOR + 44, 'STRETCHER CLEAR', { bold: true })], 'The counterweight goes down, and the stretcher leaves the floor.'),
    ]),
    shows: ['Shaft floor', 'STRETCHER ATTACHED', 'STRETCHER CLEAR', '90°'],
  }
}

// ---- 120: a Z-rig at a shaft exit with loose rock
function shaftExit(): Case {
  const M = v(800, 190)
  const a = threePoint(v(800, 60), M, 80)
  const top = seat('top', 'pulley', 'eye', M, { scale: 1.1 })
  const controller = gear('controller', 'rescuer-hanging', 862, 330, { flip: true })
  const below = gear('below', 'rescuer-standing', 770, 887)
  const stretcher = gear('stretcher', 'stretcher-plain', 690, 446, { rot: 58, scale: 0.75 })
  // Both ropes and the stretcher meet at a plate.
  const plate = gear('plate', 'rigging-plate', 634, 366, { scale: 0.7, rot: 8 })
  const boulder = gear('boulder', 'boulder', 270, 372)
  const clip = seat('clip', 'carabiner-lock', 'top', portOf(boulder, 'sling'), { rot: -90 })
  const capture = seat('capture', 'pulley-capture', 'eye', portOf(clip, 'bottom'), { rot: -90 })
  const clamp = gear('clamp', 'rope-clamp', 540, 381, { rot: 92, flip: true })
  const link = seat('link', 'carabiner-lock', 'top', portOf(clamp, 'eye'), { rot: 108 }), travel = seat('travel', 'pulley', 'eye', portOf(link, 'bottom'), { rot: 108 })
  const team = [seat('haul1', 'rescuer-hauling', 'hand', v(206, 296)), seat('haul2', 'rescuer-hauling', 'hand', v(140, 300))]
  const rubble = [[612, 388], [636, 404], [592, 384], [655, 426], [628, 432], [650, 456]].map(([x, y], i) => gear(`rubble${i}`, 'rock', x, y, { rot: i * 50 }))
  const falling = [[690, 560], [676, 650], [700, 740]].flatMap(([x, y], i) => [gear(`fall${i}`, 'rock', x, y, { rot: i * 70 }), arrow(`speed${i}`, v(x, y - 56), v(x, y - 22), '', { style: 'line' })])
  return {
    id: 'shaft-exit', group: 'Hauling and lowering', source, figure: '120', credit: credit(120),
    design: design('Z-rig at a shaft exit with loose rock', [step('Not usable here', [
      terrain('roof', 'rock', [[0, 0], [560, 6], [556, 90], [572, 170], [420, 190], [200, 186], [0, 196]]),
      terrain('floor', 'rock', [[0, 404], [160, 398], [420, 404], [570, 396], [640, 440], [650, 560], [640, 700], [654, 960], [0, 960]]),
      terrain('ground', 'rock', [[654, 960], [920, 956], [920, 980], [0, 980], [0, 960]]),
      ...a.gear, ...legs(a.clips, M), top, controller, below, stretcher, boulder, clip, capture, clamp, link, travel, ...team, ...rubble, ...falling, plate,
      cord('tie-in', [on(plate, 'mid'), on(stretcher, 'head')]), cord('cowstail', [at(M.x, M.y), on(controller, 'harness')]),
      rope('main', [on(plate, 'left'), on(capture, 'wheel'), on(travel, 'wheel'), on(team[0], 'hand'), on(team[1], 'hand', v(-12, 26)), at(30, 394)], { start: 'eight-loop' }),
      rope('shaft', [on(plate, 'right'), on(top, 'wheel'), on(below, 'hand', v(-16, 30)), at(850, 950)], { start: 'eight-loop' }),
      gear('danger', 'caution', 900, 480, { scale: 3 }),
    ], 'The haul rope pulls the stretcher over loose rock at the edge. Falling rock endangers the person below.')]),
    shows: [], strands: { moving: ['clamp', 'travel'], count: 3 },
  }
}

// ---- 157: notch for a glue-in anchor
function notch(): Case {
  const block = (id: string, cut: [number, number][]) => terrain(id, 'cave', [[-200, -110], [0, -110], [0, -8], [-130, -8], [-136, 0], [-130, 8], ...cut, [0, 110], [-200, 110]])
  return {
    id: 'glue-in-notch', group: 'Anchors and connectors', source, figure: '157', credit: credit(157),
    design: design('Notch for the eye of a glue-in anchor', [
      step('Hole drilled', [block('rock', [[0, 8], [0, 30], [-24, 30], [-24, 40], [0, 40]]), dimension('depth', v(-24, 134), v(0, 134), ''), text('d', -78, 162, '6 mm < D < 10 mm')], 'The main hole is finished. A thinner bit, 6 to 10 mm, starts a second hole below it.'),
      step('Cut the notch', [block('rock', [[-24, 8], [-24, 46], [0, 46]]), seat('drill', 'drill', 'tip', v(-16, 36), { rot: 45, scale: 1.6 }), arrow('level', v(6, 36), v(104, 36), '', { style: 'line' }), arrow('angle', v(84, 36), v(67, 82), '45°', { style: 'line', bend: v(7, 3) })], 'The thinner bit works at 45° to cut away the rock between the holes.'),
      step('Anchor set flush', [block('rock', [[-24, 8], [-24, 46], [0, 46]]), gear('anchor', 'glue-in-side', -14, 0, { rot: -90, scale: 1.9 })], 'The eye of the anchor sits in the notch, so it cannot turn.'),
    ]),
    shows: ['6 mm &lt; D &lt; 10 mm', '45°'],
  }
}

// ---- 194: teams stacked in a shaft
function shaftTeams(): Case {
  const spots = [v(150, 70), v(210, 330), v(290, 590), v(140, 860)]
  const colors = [BLUE, GREEN, BLUE, GREEN]
  const items: Item[] = spots.flatMap((p, i) => {
    const anchor = seat(`bolt${i}`, 'hanger', 'eye', p)
    const pulley = seat(`pulley${i}`, 'pulley', 'eye', p)
    const pair = [gear(`left${i}`, 'rescuer-hanging', p.x - 34, p.y + 84, { scale: 0.6 }), gear(`right${i}`, 'rescuer-hanging', p.x + 34, p.y + 84, { scale: 0.6, flip: true })]
    const next = spots[i + 1] ?? v(p.x + 10, 1120)
    return [anchor, pulley, ...pair, ...pair.map((g, k) => cord(`tie${i}${k}`, [at(p.x, p.y), on(g, 'harness')])),
      rope(`working${i}`, [on(pair[1], 'hand'), on(pulley, 'wheel', i < 3 ? v(-26, 70) : v(0, 0)), at(next.x - 6, next.y)], { color: colors[i] }),
      ...(i < 3 ? [rope(`spare${i}`, [at(p.x + 6, p.y, v(44, 40)), at(next.x + 6, next.y)])] : [])]
  })
  return {
    id: 'shaft-teams', group: 'Hauling and lowering', source, figure: '194', credit: credit(194),
    design: design('Teams stacked in a shaft', [step('One team per pitch', [
      terrain('left', 'cave', [[-60, 0], [60, 0], [48, 120], [84, 240], [56, 400], [110, 520], [70, 700], [24, 840], [50, 1000], [40, 1130], [-60, 1130]]),
      terrain('right', 'cave', [[440, 0], [350, 0], [360, 130], [330, 260], [372, 400], [400, 560], [366, 720], [330, 860], [376, 1000], [360, 1130], [440, 1130]]),
      ...items, dimension('depth', v(480, 0), v(480, 1130), '100 m'),
    ], 'Four teams hang one below the other. Each works its own rope down to the next team.')]),
    shows: ['100 m'],
  }
}

// ---- 219: radio nodes along a cave
function mesh(): Case {
  const nodes: [number, number][] = [[60, 170], [190, 170], [330, 150], [470, 190], [700, 250], [780, 275], [860, 262]]
  const n = nodes.map(([x, y], i) => gear(`node${i}`, 'radio-node', x, y))
  return {
    id: 'mesh-network', group: 'Symbols and communication', source, figure: '219', credit: credit(219),
    design: design('Radio nodes along a cave', [step('Plan view', [
      terrain('rock', 'rock', [[0, 0], [940, 0], [940, 380], [0, 380]]),
      terrain('passage', 'open', [[0, 130], [110, 140], [220, 120], [290, 40], [400, 60], [480, 130], [530, 190], [570, 270], [610, 200], [680, 225], [760, 250], [850, 215], [910, 250], [900, 300], [830, 300], [770, 305], [690, 280], [640, 262], [570, 320], [520, 240], [460, 220], [430, 280], [330, 300], [240, 250], [200, 210], [0, 210]]),
      ...nodes.filter((_, i) => i !== 3).map(([x, y], i) => gear(`reach${i}`, 'radio-reach', x, y, { scale: x < 400 ? 1.5 : 1 })),
      ...n, cord('cable', [on(n[3], 'line', v(6, -10)), at(530, 216), at(570, 296, v(-6, -8)), at(624, 230, v(10, -8)), on(n[4], 'line')], { color: '#a0522d' }),
      text('in', 14, 116, 'Entrance'), text('hall', 330, 270, 'Chamber'), text('m', 540, 350, 'Meander'), text('site', 820, 336, 'Accident site'), text('plan', 770, 40, 'Plan view', { bold: true }),
    ], 'Each node reaches the next one. Where the radio signal does not pass the meander, a cable joins two nodes.')]),
    shows: ['Entrance', 'Meander', 'Accident site'],
  }
}

export const CAVE: Case[] = [carabinerStrength(), loadingDirections(), legend(), loadSharing(), badlyEqualised(), counterweight(), shaftExit(), notch(), shaftTeams(), mesh()]
