import type { Item, Vec } from '../model/types'
import { arrow, at, cord, design, dimension, gear, inset, legs, on, portOf, rope, seat, step, terrain, text, threePoint, v, type Case } from './kit'

/** Cases from the sample pages of the cave rescue handbook. */
const source = 'Cave rescue handbook' as const
const GREEN = '#4caf50', BLUE = '#2196d3', ORANGE = '#f0932b', GREY = '#a9afb5'

// ---- 17: carabiner strength by direction
function carabinerStrength(): Case {
  const big = (kind = 'carabiner') => gear('biner', kind, 0, 0, { rot: 90, scale: 3 })
  const pins = (a: Vec, b: Vec) => [gear('pin1', 'dot', a.x, a.y, { scale: 1.8 }), gear('pin2', 'dot', b.x, b.y, { scale: 1.8 })]
  const along = [...pins(v(-58, 0), v(58, 0)), arrow('left', v(-92, 0), v(-150, 0)), arrow('right', v(92, 0), v(150, 0))]
  return {
    id: 'carabiner-strength', source, figure: '17',
    design: design('Minimum strength of a non-locking carabiner', [
      step('Along the major axis', [big(), ...along, text('kn', -24, 84, '20 kN', { bold: true }), gear('pin', 'dot', 70, 80, { label: 'd = 12 mm', scale: 1.8 })]),
      step('Across the minor axis', [big(), ...pins(v(0, -22), v(0, 22)), arrow('up', v(0, -52), v(0, -105)), arrow('down', v(0, 52), v(0, 105)), text('kn', 60, 84, '7 kN', { bold: true })]),
      step('Major axis, gate open', [big('carabiner-open'), ...along, text('kn', -20, 84, '7 kN', { bold: true })]),
    ]),
    shows: ['20 kN', '7 kN', 'd = 12 mm'],
  }
}

// ---- 18: loading directions to avoid
function loadingDirections(): Case {
  const clip = (over = {}) => gear('clip', 'carabiner-lock', 0, 0, { scale: 2, ...over })
  const warn = (x: number, y: number) => gear('warn', 'caution', x, y, { scale: 1.6 })
  const ledge = terrain('edge', 'rock', [[-90, 20], [-20, 16], [-4, 30], [-8, 120], [-90, 120]])
  const hung = (rot: number, kind = 'carabiner-lock') => {
    const h = gear('hanger', 'hanger', 0, -70, { scale: 2 })
    return [h, seat('clip', kind, 'top', portOf(h, 'eye'), { scale: 2, rot })]
  }
  return {
    id: 'loading-directions', source, figure: '18',
    design: design('Loading directions with unknown strength', [
      step('Pulled three ways', [clip(), gear('p1', 'dot', 0, -38, { scale: 1.5 }), gear('p2', 'dot', -12, 34, { scale: 1.5 }), gear('p3', 'dot', 12, 34, { scale: 1.5 }), arrow('a', v(0, -62), v(0, -110)), arrow('b', v(-24, 56), v(-62, 92)), arrow('c', v(24, 56), v(62, 92)), warn(-74, -40)]),
      step('Bent over an edge', [ledge, ...hung(-25), arrow('a', v(40, 60), v(40, 110)), warn(70, -40)]),
      step('Sleeve on the edge', [ledge, ...hung(-12), arrow('a', v(34, 70), v(34, 120)), warn(74, -40)]),
      step('Loaded across the gate', [...hung(75), arrow('a', v(-40, 10), v(-40, 60)), warn(40, 50)]),
      step('Gate caught on the hanger', [terrain('wall', 'rock', [[-70, -130], [-24, -126], [-28, 110], [-70, 110]]), ...hung(0, 'carabiner-open'), arrow('a', v(0, 70), v(0, 118)), warn(64, 0)]),
    ]),
    shows: [],
  }
}

// ---- 46: legend
function legend(): Case {
  const row = (i: number, words: string) => text(`t${i}`, 70, 5 + i * 56, words)
  const sample = (id: string, y: number, color: string) => rope(id, [at(34, y + 26), at(4, y, v(6, -6)), at(-40, y - 4)], { color, start: 'eight-stopper' })
  return {
    id: 'legend', source, figure: '46',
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
  return {
    id: 'load-sharing-anchor', source, figure: '51',
    design: design('Tying a load-sharing anchor', [
      step('Gather the loops', [...held, rope('bight1', [at(0, 165, v(-16, 0)), at(0, 262, v(16, 0)), at(0, 165)], { color: GREEN }), rope('bight2', [at(0, 165, v(-8, 0)), at(0, 246, v(8, 0)), at(0, 165)], { color: ORANGE })]),
      step('Pass the bight in front', [...held, rope('bight1', [at(4, 168, v(-34, 16)), at(90, 196, v(10, -24)), at(-8, 168)], { color: GREEN }), rope('bight2', [at(6, 172, v(-18, 12)), at(76, 192, v(6, -14)), at(0, 170)], { color: ORANGE }), arrow('turn', v(80, 226), v(-70, 190), '', { bend: v(0, 26) })]),
      step('Bring it round behind', [...held, rope('bight1', [at(-4, 168, v(34, 16)), at(-90, 196, v(-10, -24)), at(8, 168)], { color: GREEN }), rope('bight2', [at(-6, 172, v(18, 12)), at(-76, 192, v(-6, -14)), at(0, 170)], { color: ORANGE }), arrow('turn', v(-80, 226), v(70, 240), '', { bend: v(0, 22) })]),
      step('Knot tied', [...a.gear, ...legs(a.clips, v(0, 140)), rope('knot', [at(0, 216), at(0, 138)], { start: 'eight-loop' })]),
    ]),
    shows: [], simplified: 'The finished knot shows as a figure-eight on a bight below three pairs of strands.',
  }
}

// ---- 52: a badly equalised anchor
function badlyEqualised(): Case {
  const M = v(0, 150)
  const a = threePoint(v(0, 0), M)
  const master = seat('master', 'carabiner-lock', 'top', M)
  const warn = gear('warn', 'caution', 46, 160, { scale: 1.5 })
  const [l, c, r] = a.clips
  const pair = [a.hangers[0], a.hangers[2], l, r]
  const failed: Item[] = [
    a.hangers[1], a.hangers[2], c, r, { ...a.hangers[0], x: a.hangers[0].x - 70, y: a.hangers[0].y + 10, rot: 60, ghost: true }, master,
    gear('bang', 'failure', -110, 70, { scale: 1.5 }), warn,
    rope('freed', [at(0, 152, v(-40, 10)), at(-92, 96, v(10, -30)), at(0, 148)], { color: ORANGE }),
    rope('middle', [at(0, 150, v(-10, 0)), on(c, 'bottom', v(10, 0)), at(0, 150)], { color: GREEN }),
    rope('right', [at(0, 150, v(-8, -4)), on(r, 'bottom', v(8, 4)), at(0, 150)]),
    arrow('run', v(-84, 124), v(-18, 186), '', { bend: v(-10, 22) }), inset('detail', v(0, 152), v(-190, 220), 78, 2.4),
  ]
  return {
    id: 'badly-equalised-anchor', source, figure: '52',
    design: design('A point failing on a badly equalised anchor', [
      step('Loop through three points', [...a.gear, rope('loop', [on(l, 'bottom', v(0, 14)), on(c, 'bottom', v(0, 14)), on(r, 'bottom', v(0, 190)), on(l, 'bottom')])]),
      step('Strands pulled down', [...a.gear, ...legs(a.clips, M)]),
      step('Master carabiner clipped', [...a.gear, ...legs(a.clips, M), master, warn]),
      step('Left point fails', failed),
      step('Strand runs through', [...pair, rope('loop', [on(l, 'bottom'), on(r, 'bottom', v(14, 100)), at(0, 268, v(-14, 100)), on(l, 'bottom')]), seat('master', 'carabiner-lock', 'top', v(0, 264)), gear('warn', 'caution', -110, 160, { scale: 1.5 })]),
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
  const other = gear('counterweight', 'rescuer-hanging', 92, 262, { flip: true })
  const bag = gear('bag', 'bag', -20, 340)
  const cowstail = cord('cowstail', [at(M.x, M.y), on(controller, 'harness')], { color: ORANGE })
  const bagCord = cord('bag-cord', [on(controller, 'harness'), on(bag, 'eye')], { color: GREEN })
  const low = seat('stretcher', 'stretcher', 'master', v(22, FLOOR - 88))
  const high = seat('stretcher', 'stretcher', 'master', v(22, FLOOR - 180))
  const down = (s: typeof low) => rope('main', [on(s, 'master'), on(top, 'wheel'), on(other, 'harness')], { start: 'eight-loop', end: 'eight-loop' })
  return {
    id: 'counterweight-haul', source, figure: '94',
    design: design('Opening steps of a counterweight haul', [
      step('Rope down the shaft', [ground, ...base, controller, bag, cowstail, bagCord, rope('main', [at(60, FLOOR - 4), at(22, FLOOR - 4, v(6, 0)), on(top, 'wheel'), on(controller, 'hand')]), gear('n', 'number', -130, 560, { label: '1' }), text('floor-name', -160, FLOOR - 10, 'Shaft floor')]),
      step('Stretcher attached', [ground, ...base, controller, other, cowstail, low, gear('attendant', 'rescuer-standing', -104, FLOOR - 73), down(low), gear('n', 'number', -130, 500, { label: '2' }), inset('detail', v(0, 165), v(-190, 110), 66, 2), arrow('turn', v(-220, 206), v(-160, 206), '90°', { bend: v(0, 12) }), arrow('up', v(150, 360), v(150, 290)), text('state', -40, FLOOR + 44, 'STRETCHER ATTACHED', { bold: true })]),
      step('Stretcher clear', [ground, ...base, controller, { ...other, highlight: true }, cowstail, high, down(high), gear('n', 'number', -130, 500, { label: '3' }), arrow('up', v(130, 480), v(130, 400)), text('state', -40, FLOOR + 44, 'STRETCHER CLEAR', { bold: true })]),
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
  const boulder = gear('boulder', 'boulder', 270, 372)
  const clip = seat('clip', 'carabiner-lock', 'top', portOf(boulder, 'sling'), { rot: -90 })
  const capture = seat('capture', 'pulley-capture', 'eye', portOf(clip, 'bottom'), { rot: -90 })
  const clamp = gear('clamp', 'rope-clamp', 540, 381, { rot: 92 })
  const travel = gear('travel', 'pulley', 450, 340, { rot: 112 })
  const team = [seat('haul1', 'rescuer-hauling', 'hand', v(206, 296)), seat('haul2', 'rescuer-hauling', 'hand', v(140, 300))]
  const rubble = [[612, 388], [636, 404], [592, 384], [655, 426], [628, 432], [650, 456]].map(([x, y], i) => gear(`rubble${i}`, 'rock', x, y, { rot: i * 50 }))
  const falling = [[690, 560], [676, 650], [700, 740]].flatMap(([x, y], i) => [gear(`fall${i}`, 'rock', x, y, { rot: i * 70 }), arrow(`speed${i}`, v(x, y - 56), v(x, y - 22), '', { style: 'line' })])
  return {
    id: 'shaft-exit', source, figure: '120',
    design: design('Z-rig at a shaft exit with loose rock', [step('Not usable here', [
      terrain('roof', 'rock', [[0, 0], [560, 6], [556, 90], [572, 170], [420, 190], [200, 186], [0, 196]]),
      terrain('floor', 'rock', [[0, 404], [160, 398], [420, 404], [570, 396], [640, 440], [650, 560], [640, 700], [654, 960], [0, 960]]),
      terrain('ground', 'rock', [[654, 960], [920, 956], [920, 980], [0, 980], [0, 960]]),
      ...a.gear, ...legs(a.clips, M), top, controller, below, stretcher, boulder, clip, capture, clamp, travel, ...team, ...rubble, ...falling,
      cord('link', [on(clamp, 'eye'), on(travel, 'eye')]), cord('cowstail', [at(M.x, M.y), on(controller, 'harness')]),
      rope('main', [on(stretcher, 'head'), on(capture, 'wheel'), on(travel, 'wheel'), on(team[0], 'hand'), on(team[1], 'hand', v(-12, 26)), at(30, 394)], { start: 'eight-loop' }),
      rope('shaft', [on(stretcher, 'head'), on(top, 'wheel'), on(below, 'hand', v(-16, 30)), at(850, 950)], { start: 'eight-loop' }),
      gear('danger', 'caution', 900, 480, { scale: 3 }),
    ])]),
    shows: [], strands: { moving: ['clamp', 'travel'], count: 3 },
  }
}

// ---- 157: notch for a glue-in anchor
function notch(): Case {
  const block = (id: string, cut: [number, number][]) => terrain(id, 'cave', [[-200, -110], [0, -110], [0, -8], [-130, -8], [-136, 0], [-130, 8], ...cut, [0, 110], [-200, 110]])
  return {
    id: 'glue-in-notch', source, figure: '157',
    design: design('Notch for the eye of a glue-in anchor', [
      step('Hole drilled', [block('rock', [[0, 8], [0, 30], [-24, 30], [-24, 40], [0, 40]]), dimension('depth', v(-24, 134), v(0, 134), ''), text('d', -78, 162, '6 mm < D < 10 mm')]),
      step('Cut the notch', [block('rock', [[-24, 8], [-24, 46], [0, 46]]), seat('drill', 'drill', 'tip', v(-16, 36), { rot: 45, scale: 1.6 }), arrow('angle', v(0, 100), v(44, 92), '45°', { style: 'line', bend: v(4, 8) })]),
      step('Anchor set flush', [block('rock', [[-24, 8], [-24, 46], [0, 46]]), gear('anchor', 'glue-in', 4, 0, { rot: -90, scale: 2 })]),
    ]),
    simplified: 'The anchor has the generic ring shape, without its long bonded shank.',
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
    id: 'shaft-teams', source, figure: '194',
    design: design('Teams stacked in a shaft', [step('One team per pitch', [
      terrain('left', 'cave', [[-60, 0], [60, 0], [48, 120], [84, 240], [56, 400], [110, 520], [70, 700], [24, 840], [50, 1000], [40, 1130], [-60, 1130]]),
      terrain('right', 'cave', [[440, 0], [350, 0], [360, 130], [330, 260], [372, 400], [400, 560], [366, 720], [330, 860], [376, 1000], [360, 1130], [440, 1130]]),
      ...items, dimension('depth', v(480, 0), v(480, 1130), '100 m'),
    ])]),
    shows: ['100 m'],
  }
}

// ---- 219: radio nodes along a cave
function mesh(): Case {
  const nodes: [number, number][] = [[60, 170], [190, 170], [330, 150], [470, 190], [700, 250], [780, 275], [860, 262]]
  const n = nodes.map(([x, y], i) => gear(`node${i}`, 'radio-node', x, y))
  return {
    id: 'mesh-network', source, figure: '219',
    design: design('Radio nodes along a cave', [step('Plan view', [
      terrain('rock', 'rock', [[0, 0], [940, 0], [940, 380], [0, 380]]),
      terrain('passage', 'open', [[0, 130], [110, 140], [220, 120], [290, 40], [400, 60], [480, 130], [530, 190], [570, 270], [610, 200], [680, 225], [760, 250], [850, 215], [910, 250], [900, 300], [830, 300], [770, 305], [690, 280], [640, 262], [570, 320], [520, 240], [460, 220], [430, 280], [330, 300], [240, 250], [200, 210], [0, 210]]),
      ...nodes.filter((_, i) => i !== 3).map(([x, y], i) => gear(`reach${i}`, 'radio-reach', x, y, { scale: x < 400 ? 1.5 : 1 })),
      ...n, cord('cable', [on(n[3], 'line', v(6, -10)), at(530, 216), at(570, 296, v(-6, -8)), at(624, 230, v(10, -8)), on(n[4], 'line')], { color: '#a0522d' }),
      text('in', 14, 116, 'Entrance'), text('hall', 330, 270, 'Chamber'), text('m', 540, 350, 'Meander'), text('site', 820, 336, 'Accident site'), text('plan', 770, 40, 'Plan view', { bold: true }),
    ])]),
    shows: ['Entrance', 'Meander', 'Accident site'],
  }
}

export const CAVE: Case[] = [carabinerStrength(), loadingDirections(), legend(), loadSharing(), badlyEqualised(), counterweight(), shaftExit(), notch(), shaftTeams(), mesh()]
