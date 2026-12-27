import type { Design, Gear, Item, Rope, Vec } from '../model/types'
import { add, mul, sub, unit } from '../model/geometry'
import { aim, arrow, at, cord, design, gear, inset, leave, on, portOf, rope, seat, slung, step, terrain, text, v } from '../cases/kit'

/*
 * How a pitch is rigged in a cave: the way to it, its head, and the places where the rope is led away from the rock.
 */

const BLUE = '#2196d3', GREEN = '#4caf50', ORANGE = '#f0932b'
const label = (id: string, x: number, y: number, t: string, size = 14) => text(id, x, y, t, { size, bold: true })

/** A bolt with a carabiner in it. */
const anchor = (id: string, p: Vec, rot = 0): [bolt: Gear, clip: Gear] => [seat(`${id}-bolt`, 'hanger', 'eye', p, { rot }), seat(`${id}-clip`, 'carabiner-lock', 'top', p, { rot, scale: 0.85 })]
/** Two bolts, and a double figure-eight between them that hangs from both. */
function yHang(id: string, knot: Vec, a: Vec, b: Vec, scale = 1): { gear: Gear[]; knot: Gear } {
  const all = [a, b].map((p, i) => [seat(`${id}-bolt${i}`, 'hanger', 'eye', p, { rot: aim(p, knot), scale }), seat(`${id}-clip${i}`, 'carabiner-lock', 'top', p, { rot: aim(p, knot), scale: 0.85 * scale })])
  const loops = Object.fromEntries(all.map(([, c], i) => [`eye${i + 1}`, mul(sub(portOf(c, 'bottom'), knot), 1 / scale)]))
  const tied = gear(`${id}-knot`, 'double-eight-loops', knot.x, knot.y, { color: BLUE, loops, scale })
  return { gear: [...all.flat(), tied], knot: tied }
}
/** A knot in the middle of the rope, in a carabiner. */
const knotIn = (id: string, kind: 'butterfly' | 'eight-loop', clip: Gear, scale = 1) => seat(id, kind, 'eye', portOf(clip, 'bottom'), { color: BLUE, scale })
/** The start of a traverse line, on two anchors: a figure-eight in the first, and a butterfly in the next. */
function lineStart(p: Vec): { items: Item[]; line: Rope['nodes'][0] } {
  const [first, second] = [anchor('start1', p), anchor('start2', v(p.x + 106, p.y - 4))], fly = knotIn('start-knot', 'butterfly', second[1])
  return { items: [...first, ...second, fly, rope('start-rope', [on(first[1], 'bottom', v(0, 4)), on(fly, 'line1')], { start: 'eight-loop', color: BLUE })], line: on(fly, 'line2') }
}
/** A person on the rope at this height, with a bobbin at the harness. The rope goes under the lower pulley and over the upper one. */
function goingDown(x: number, y: number): { gear: Gear[]; person: Gear; nodes: Rope['nodes'] } {
  const device = seat('device', 'bobbin', 'eye', v(x, y + 26), { scale: 0.65 }), link = seat('harness-link', 'maillon-half', 'top', portOf(device, 'eye'), { scale: 0.5 })
  const person = seat('person', 'rescuer-hanging', 'harness', portOf(link, 'bottom'))
  return { gear: [person, link, device], person, nodes: [on(device, 'lower'), on(device, 'upper')] }
}
/** A lanyard from a harness to a carabiner whose top is at a point. */
function lanyard(id: string, person: Gear, p: Vec, slack: Vec, rot = 0): { clip: Gear; cord: Rope } {
  const clip = seat(`${id}-clip`, 'carabiner', 'top', p, { scale: 0.65, rot })
  return { clip, cord: cord(id, [on(clip, 'bottom', slack), on(person, 'harness')], { color: ORANGE }) }
}

/** One pitch, rigged step by step from the way to it down to its foot, and then as a whole. */
function wholePitch(): Design {
  const rock = [
    terrain('left', 'rock', [[-700, -190], [330, -190], [326, -30], [200, -16], [60, -26], [-80, -12], [-250, -24], [-420, -12], [-560, -24], [-680, -12], [-680, 220], [-104, 220], [-90, 262], [-108, 400], [-70, 500], [45, 584], [45, 650], [-56, 740], [-84, 940], [-50, 1050], [330, 1060], [330, 1110], [-700, 1110]]),
    terrain('right', 'rock', [[330, -190], [420, -190], [420, 1110], [330, 1110], [318, 930], [270, 790], [250, 630], [226, 470], [204, 357], [220, 230], [268, 90], [326, -30]]),
  ]
  // The traverse line: its start, two anchors along the wall, and the head of the pitch.
  const start = lineStart(v(-640, -80)), one = anchor('one', v(-350, -84)), two = anchor('two', v(-150, -88))
  const knot1 = knotIn('one-knot', 'butterfly', one[1]), knot2 = knotIn('two-knot', 'butterfly', two[1]), head = yHang('head', v(46, 50), v(-6, -84), v(104, -88))
  const line = (id: string, a: Rope['nodes'][0], held: Gear[], b: Rope['nodes'][0]) => rope(id, [held.length ? a : { ...a, bend: v(0, 10) }, ...held.map((g) => on(g, 'top')), b], { color: BLUE })
  const span1 = (...held: Gear[]) => line('span1', start.line, held, on(knot1, 'line1')), span2 = (...held: Gear[]) => line('span2', on(knot1, 'line2'), held, on(knot2, 'line1'))
  /** The rope that is still to be rigged, hanging from the last knot. */
  const rest = (k: Gear, x: number) => rope('rest', [...leave(k, 'line2', v(x, 120)), at(x - 12, 208)], { color: BLUE })
  const link = rope('link', [on(head.knot, 'line1', v(-8, 40)), on(knot2, 'line2')], { color: BLUE })
  const standing = (x: number) => gear('waiting', 'rescuer-standing', x, 146)
  const first = standing(-450), firstClip = lanyard('own', first, v(-442, -12), v(10, 0))
  const passing = standing(-360), short = lanyard('short', passing, v(-416, -12), v(-8, 0)), long = lanyard('long', passing, v(-278, -12), v(14, 0))
  const next = standing(-262), nextClip = lanyard('own', next, v(-254, -12), v(10, 0))
  const rigged = [...rock, ...start.items, ...one, knot1, ...two, knot2, ...head.gear, link], waits = [next, nextClip.clip, nextClip.cord, span1(), span2(nextClip.clip)]

  // The deviation: the sling runs where the two legs of the rope pull the carabiner.
  const from = on(head.knot, 'line2'), x = portOf(head.knot, 'line2').x, bend = v(122, 370), pull = unit(add(unit(sub(portOf(head.knot, 'line2'), bend)), v(0, 1)))
  const eye = add(bend, mul(pull, -86)), rot = aim(eye, bend), ring = seat('side-clip', 'carabiner', 'top', bend, { rot: rot + 180, scale: 0.8 }), sideBolt = seat('side-bolt', 'hanger', 'eye', eye, { rot })
  const side = [sideBolt, ring, cord('side-sling', [on(sideBolt, 'eye'), on(ring, 'bottom')])]
  const [reBolt, reClip] = anchor('re', v(26, 640)), re = knotIn('re-knot', 'eight-loop', reClip), tail = portOf(re, 'tail'), low = portOf(re, 'line').x
  const upper = rope('upper', [from, on(ring, 'top'), at(112, 806, v(0, 24)), at(tail.x + 24, 816, v(-6, 4)), on(re, 'tail')], { color: BLUE })
  const down1 = goingDown(x, 300), down2 = goingDown(bend.x, 500), down3 = goingDown(low, 860)
  const name = (id: string, lx: number, y: number, t: string) => label(id, lx, y, t, 22)
  return design('A pitch rigged from top to bottom', [
    step('Start the traverse line', [...rock, ...start.items, ...one, knot1, first, firstClip.clip, firstClip.cord, span1(firstClip.clip), rest(knot1, -310)], 'The traverse line begins at two anchors well back from the edge: a figure-eight in the first, a butterfly in the second.\nThe first person ties the line to the next anchor, and stays clipped to it with a lanyard.'),
    step('Go along the wall', [...rock, ...start.items, ...one, knot1, ...two, knot2, passing, short.clip, short.cord, long.clip, long.cord, span1(short.clip), span2(long.clip), rest(knot2, -126)], 'The line is tied to every anchor, so a fall loads only the span between two of them.\nTo pass an anchor, move the first lanyard over the knot, and then the second one. One of them is always clipped to the line.'),
    step('Rig the pitch head', [...rigged, ...waits, rope('pitch', [from, at(x + 2, 1000)], { end: 'barrel-stopper', color: BLUE })], 'A double figure-eight hangs from two anchors above the open shaft. The rope from the traverse line comes to it with some slack.\nThe other end goes down the pitch, with a knot at its end.'),
    step('Go down', [...rigged, ...waits, ...down1.gear, rope('pitch', [from, ...down1.nodes, at(x + 2, 1000)], { end: 'barrel-stopper', color: BLUE }), arrow('rubs', v(150, 610), v(68, 610)), name('rubs-name', 90, 660, 'Rope on rock')], 'The first person goes down clear of the edge, and looks for places where the rope would lie on the rock. The next one waits at the traverse line, away from falling stones.'),
    step('Place a deviation', [...rigged, ...waits, ...side, ...down2.gear, rope('pitch', [from, on(ring, 'top'), ...down2.nodes, at(bend.x + 4, 1000)], { end: 'barrel-stopper', color: BLUE })], 'A sling to an anchor in the other wall holds a carabiner, and the rope runs through it. This pulls the rope away from the rock.'),
    step('Tie a rebelay', [...rigged, ...waits, ...side, reBolt, reClip, re, upper, ...down3.gear, rope('lower', [on(re, 'line'), ...down3.nodes, at(low + 5, 1010)], { end: 'barrel-stopper', color: BLUE })], 'Below the bulge the rope is tied to a new anchor, from which it hangs free down to the foot of the pitch. A loop of slack above the knot lets a person change over from one rope to the other.'),
    step('The whole pitch', [...rigged, span1(), span2(), ...side, reBolt, reClip, re, upper, rope('lower', [on(re, 'line'), at(low, 1000)], { end: 'barrel-stopper', color: BLUE }), name('n1', -640, 90, '1  Traverse line'), name('n2', 96, 40, '2  Pitch head'), name('n3', 262, 420, '3  Deviation'), name('n4', -190, 680, '4  Rebelay'), name('n5', 70, 1000, '5  Stopper knot')], '1: The traverse line begins at two anchors well back from the edge.\n2: Two anchors share the load at the head of the pitch.\n3: A sling to the other wall pulls the rope away from the rock.\n4: The rope is tied to a new anchor, with a loop of slack above it.\n5: A knot at the end stops a descender.'),
  ])
}

function rebelay(): Design {
  const rock = terrain('rock', 'rock', [[-300, -170], [260, -170], [256, -30], [150, -14], [20, -24], [-50, -6], [-62, 110], [-34, 200], [0, 262], [2, 320], [-26, 372], [-62, 450], [-74, 760], [-300, 760]])
  const [topBolt, topClip] = anchor('top', v(70, -78)), [lowBolt, lowClip] = anchor('low', v(-14, 270)), knot = knotIn('knot', 'eight-loop', lowClip)
  const base = [rock, topBolt, topClip, lowBolt, lowClip, knot], tail = portOf(knot, 'tail'), line = portOf(knot, 'line')
  const lower = rope('lower', [on(knot, 'line'), at(line.x, 740)], { color: BLUE })
  const loop = [at(62, 420, v(0, 22)), at(tail.x + 24, 430, v(-5, 4)), on(knot, 'tail')]
  const free = rope('upper', [on(topClip, 'bottom'), ...loop], { start: 'eight-loop', color: BLUE })
  const here = goingDown(70, 262), link = lanyard('own', here.person, add(portOf(lowClip, 'bottom'), v(0, -3)), v(4, 14), -50)
  const below = goingDown(line.x, 530)
  return design('Rebelay', [
    step('Rope at a new anchor', [...base, free, lower, arrow('slack', v(150, 420), v(84, 420), 'Slack')], 'Where the rope would lie on the rock, it is tied to a new anchor. Below it the rope hangs free again.\nThe loop above the knot is long enough for a person on the upper rope to reach the anchor and to change over.'),
    step('Clip in at the anchor', [...base, ...here.gear, link.clip, link.cord, rope('upper', [on(topClip, 'bottom'), ...here.nodes, at(84, 420, v(-10, 26)), at(tail.x + 24, 430, v(-5, 4)), on(knot, 'tail')], { start: 'eight-loop', color: BLUE }), lower], 'The person stops level with the anchor and clips a lanyard into it.\nWith the weight on the lanyard, the descender comes off the upper rope and goes onto the rope below the knot.'),
    step('Go on below', [...base, ...below.gear, free, rope('lower', [on(knot, 'line'), ...below.nodes, at(line.x + 6, 740)], { color: BLUE })], 'The person tries the descender on the lower rope, takes off the lanyard and goes on. The upper rope is now free for the next person.'),
  ])
}

function natural(): Design {
  const rock = [
    terrain('wall', 'rock', [[-420, -190], [320, -190], [320, 600], [236, 600], [250, 380], [222, 190], [238, 20], [180, 6], [40, 18], [-120, -6], [-420, 4]]),
    terrain('ledge', 'rock', [[-420, 220], [-66, 220], [-52, 262], [-68, 420], [-56, 600], [-420, 600]]),
  ]
  const spike = gear('stalagmite', 'stalagmite', -300, 186, { scale: 1.6 }), thread = gear('thread', 'rock-thread', 60, -78, { scale: 1.3 })
  const back = seat('back-clip', 'carabiner-lock', 'top', v(-246, 189), { rot: -112, scale: 0.85 }), main = seat('main-clip', 'carabiner-lock', 'top', v(60, -38), { scale: 0.85 })
  const fly = knotIn('knot', 'butterfly', main), base = [...rock, spike, thread, back, main, slung('back-sling', back, spike), slung('main-sling', main, thread), fly]
  const link = rope('link', [on(back, 'bottom', v(0, 14)), on(fly, 'line1')], { start: 'eight-loop', color: BLUE })
  const out = portOf(fly, 'line2'), x = out.x + 12, down = goingDown(x, 300)
  return design('Pitch rigged on natural anchors', [
    step('Two anchors', [...base, link, rope('pitch', [...leave(fly, 'line2', v(x, out.y + 50)), at(x, 560)], { end: 'barrel-stopper', color: BLUE }), label('main-name', 112, 0, 'Rock thread'), label('back-name', -396, 60, 'Stalagmite')], 'A sling through the rock carries the pitch. The rope begins at a second sling, round the foot of a stalagmite, which holds if the first one fails.\nThere is little slack between them, so that nobody falls far.'),
    step('Go down', [...base, link, ...down.gear, rope('pitch', [...leave(fly, 'line2', v(x, out.y + 50)), ...down.nodes, at(x + 6, 560)], { end: 'barrel-stopper', color: BLUE })], 'The rope hangs free of the edge, with the weight on the thread.'),
  ])
}

/**
 * A stretcher raised out of a deep pit by three stations, one above the other, each with a person as counterweight.
 * The pulleys of the stations hang to the left and to the right in turn, so that the stretcher passes beside each one.
 * At the top a 3:1 haul draws it into the passage, which runs on out of the picture. There the stretcher hangs on the
 * side of the passage, so that neither the haul nor the stretcher crosses the counterweight's strand.
 */
export function stagedHaul(): Design {
  const FLOOR = 1700
  const rock = [
    terrain('roof', 'rock', [[-880, -380], [340, -380], [336, -246], [190, -260], [20, -248], [-110, -258], [-150, -220], [-172, -90], [-210, 2], [-390, -8], [-560, 6], [-720, -6], [-880, 4]]),
    terrain('left', 'rock', [
      [-880, 200], [-136, 200], [-128, 232], [-150, 296], [-232, 350], [-264, 480], [-240, 640], [-264, 760], [-150, 838], [2, 868], [12, 912], [4, 962],
      [-120, 952], [-260, 964], [-390, 954], [-390, 1160], [-136, 1160], [-128, 1192], [-152, 1260], [-214, 1310], [-236, 1450], [-222, 1600], [-240, FLOOR], [340, FLOOR], [340, FLOOR + 50], [-880, FLOOR + 50],
    ]),
    terrain('right', 'rock', [
      [340, -380], [420, -380], [420, FLOOR + 50], [340, FLOOR + 50], [340, FLOOR], [252, 1640], [230, 1500], [260, 1300], [236, 1100], [264, 960], [226, 826], [150, 780], [128, 712], [136, 680], [390, 680], [390, 474], [260, 484], [120, 472], [-4, 482],
      [-12, 432], [-2, 386], [150, 342], [258, 300], [240, 200], [264, 60], [246, -110], [336, -246],
    ]),
  ]
  /** A station whose roof is at a height, with its ledge below on the left (-1) or the right (1): three anchors that share the load, a pulley, and the controller, who hangs there and has the counterweight's strand in hand. That strand runs down on the side of the ledge, or on the other one (`free`). */
  const station = (n: number, y: number, side: 1 | -1, floor = y + 200, x = side * 63, free = side) => {
    const spots = [-1, 0, 1].map((k) => { const p = v(x + k * 44, y - 66); return anchor(`s${n}-${'abc'[k + 1]}`, p, aim(p, v(x, y + 34))) })
    const master = seat(`s${n}-master`, 'carabiner-lock', 'top', v(x, y + 34), { scale: 0.9 }), pulley = seat(`s${n}-pulley`, 'pulley', 'eye', portOf(master, 'bottom'), { scale: 1.2 })
    const slings = spots.map(([, clip], i) => cord(`s${n}-sling${i}`, [on(clip, 'bottom'), on(master, 'top')], { color: ORANGE }))
    const wheel = portOf(pulley, 'wheel'), inner = wheel.x - free * 17, outer = wheel.x + free * 17
    const controller = seat(`s${n}-controller`, 'rescuer-hanging', 'hand', v(outer, wheel.y + 40), { flip: free > 0 })
    const own = cord(`s${n}-controller-own`, [on(master, 'bottom'), on(controller, 'harness')], { color: ORANGE })
    /** Somebody on the ledge, who is the counterweight until it is their turn. */
    const ledge = (id: string, x = 280, own = bolt): Item[] => {
      const helper = gear(id, 'rescuer-standing', side * x, floor - 74, { flip: side > 0 }), tether = lanyard(`${id}-own`, helper, portOf(own, 'eye'), v(-side * 6, 20))
      return [own, helper, tether.clip, tether.cord]
    }
    const bolt = seat(`s${n}-bolt`, 'hanger', 'eye', v(side * 289, floor - 226), { scale: 0.8 })
    /** The person on the free strand at a height, who weighs it down. */
    const riding = (at: number) => {
      const chest = seat(`s${n}-chest`, 'chest-ascender', 'rope', v(outer, at), { scale: 0.6, flip: free < 0 }), link = seat(`s${n}-link`, 'maillon-half', 'top', portOf(chest, 'eye'), { scale: 0.5 })
      const person = seat(`s${n}-counterweight`, 'rescuer-hanging', 'harness', portOf(link, 'bottom'), { flip: free < 0 })
      return { on: [on(controller, 'hand'), on(chest, 'rope')], all: [person, link, chest] as Item[] }
    }
    return { base: [...spots.flat(), ...slings, controller, master, pulley, own] as Item[], idle: ledge(`s${n}-counterweight`), ledge, bolt, pulley, controller, riding, near: spots[side < 0 ? 2 : 0][1], inner, outer, y, side, free }
  }
  const one = station(1, 960, -1), two = station(2, 480, 1), three = station(3, -250, -1, 200, -80, 1), all = [one, two, three]
  type Station = typeof one
  const stretcherAt = (x: number, head: number, over: Partial<Gear> = {}) => seat('stretcher', 'stretcher-vertical', 'head', v(x, head), over)
  const hook = (n: number, s: Gear, rot = 0) => seat(`hook${n}`, 'carabiner-lock', 'bottom', portOf(s, 'head'), { scale: 0.7, rot })
  /** The rope of a station: from the stretcher, or an end that waits, over the pulley and down on the other side, held by a counterweight and the controller, or by a bobbin. */
  const haul = (n: number, s: Station, from: Rope['nodes'], tail: Vec, held?: Rope['nodes']) => rope(`rope${n}`, [...from, on(s.pulley, 'wheel'), ...(held ?? []), at(tail.x, tail.y)], { start: 'eight-loop', end: 'barrel-stopper', color: BLUE })
  const below = (s: Station, y: number) => v(s.outer + s.free * 3, y)
  const waiting = (n: number, s: Station, end: number) => haul(n, s, [at(s.inner, end)], below(s, s === three ? 500 : s.y + 500))
  /** The bobbin at the harness of somebody who has changed over from the ascender. The strand runs down past the controller. */
  const bobbin = (n: number, s: Station, person: Gear) => {
    const link = seat(`s${n}-link`, 'maillon-half', 'bottom', portOf(person, 'harness'), { scale: 0.5 }), device = seat(`s${n}-bobbin`, 'bobbin-braking', 'eye', portOf(link, 'top'), { scale: 0.65 })
    return { on: [at(s.outer, portOf(s.controller, 'hand').y), on(device, 'lower'), on(device, 'upper')], all: [link, device] as Item[] }
  }
  /** The counterweight of a station, hanging from the nearer anchor of the station below. */
  const attached = (n: number, s: Station, to: Station, harness: Vec) => {
    const person = seat(`s${n}-counterweight`, 'rescuer-hanging', 'harness', harness, { flip: s.side < 0 })
    return { person, all: [person, cord(`s${n}-counterweight-own`, [on(to.near, 'bottom'), on(person, 'harness')], { color: ORANGE })] as Item[] }
  }
  const up = (id: string, x: number, y: number) => arrow(id, v(x, y), v(x, y - 90)), down = (id: string, x: number, y: number) => arrow(id, v(x, y), v(x, y + 90))
  const name = (id: string, x: number, y: number, t: string) => label(id, x, y, t, 24)
  const names = [name('name1', -400, 1230, 'Station 1'), name('name2', 270, 750, 'Station 2'), name('name3', -400, 270, 'Station 3')]

  const ground = stretcherAt(one.inner, FLOOR - 18, { rot: -90, load: { fixed: true } }), g1 = hook(1, ground)
  const s1 = stretcherAt(one.inner, 1500), h1 = hook(1, s1), r1 = one.riding(1360)
  const s2 = stretcherAt(one.inner, 1290), a2 = hook(1, s2), b2 = hook(2, s2, 34), r2 = one.riding(1540)
  const s3 = stretcherAt(two.inner, 1270), a3 = hook(1, s3, -40), b3 = hook(2, s3), r3 = two.riding(866)
  const foot = gear('s1-counterweight', 'rescuer-standing', one.outer + 7, FLOOR - 74, { flip: true }), d1 = bobbin(1, one, foot)
  const s4 = stretcherAt(two.inner, 1040), h4 = hook(2, s4), r4 = two.riding(900)
  const s5 = stretcherAt(two.inner, 810), a5 = hook(2, s5), b5 = hook(3, s5, -34), r5 = two.riding(1010)
  const s6 = stretcherAt(three.inner, 660), a6 = hook(2, s6, 40), b6 = hook(3, s6), r6 = three.riding(386)
  const hung1 = attached(2, two, one, v(2, 1130)), d2 = bobbin(2, two, hung1.person)
  const s7 = stretcherAt(three.inner, 36), h7 = hook(3, s7), r7 = three.riding(640)
  const s8 = stretcherAt(-368, 182, { rot: -90, load: { fixed: true } }), h8 = hook(3, s8, 50), hung2 = attached(3, three, two, v(-2, 650)), d3 = bobbin(3, three, hung2.person)

  // The 3:1 haul in the passage: the rope runs from the stretcher round a progress capture at the boulder, back round a pulley on a rope clamp, and to the hand.
  const boulder = gear('boulder', 'boulder', -816, 171), link = seat('pull-anchor', 'carabiner-lock', 'top', v(-752, 173), { rot: -90, scale: 0.8 })
  const fixed = seat('pull-fixed', 'pulley-capture', 'eye', portOf(link, 'bottom'), { rot: -90 }), pullBase = [link, slung('pull-sling', link, boulder), fixed]
  /** With the clamp and the hauler's hand at these places along the passage. */
  const pull = (load: Gear, grab: number, x: number) => {
    const tied = seat('pull-tied', 'carabiner-lock', 'bottom', portOf(load, 'head'), { rot: -97, scale: 0.7 }), start = portOf(tied, 'top'), wheel = portOf(fixed, 'wheel')
    // The clamp sits on the strand from the stretcher to the underside of the capture.
    const end = v(wheel.x, wheel.y + 14), along = (grab - end.x) / (start.x - end.x), slope = aim(start, end) - 90
    const clamp = seat('pull-clamp', 'rope-clamp', 'rope', v(grab, end.y + (start.y - end.y) * along), { rot: 90 + slope, flip: true })
    const held = seat('pull-held', 'carabiner-lock', 'top', portOf(clamp, 'eye'), { rot: 100, scale: 0.7 }), moving = seat('pull-moving', 'pulley', 'eye', portOf(held, 'bottom'), { rot: 100 })
    const hauler = seat('hauler', 'rescuer-hauling', 'hand', v(x, 96))
    return [...pullBase, tied, clamp, held, moving, hauler, rope('pull', [on(tied, 'top'), on(fixed, 'wheel'), on(moving, 'wheel'), on(hauler, 'hand', v(-20, 14)), at(x - 110, 194)], { start: 'eight-loop', color: GREEN })] as Item[]
  }
  const base = [...rock, ...all.flatMap((x) => x.base), ...names, boulder], receiver = (x: number, bolt = -222) => three.ledge('receiver', x, seat('receiver-bolt', 'hanger', 'eye', v(bolt, -26), { scale: 0.8 }))
  // Where the counterweights stay when their part is done.
  const done1 = [one.bolt, foot], done2 = [two.bolt, ...hung1.all]
  return design('Raising a stretcher out of a deep pit in stages', [
    step('Three stations', [...base, ...all.flatMap((x) => x.idle), ground, g1, gear('attendant', 'rescuer-standing', 176, FLOOR - 74, { flip: true }), haul(1, one, [on(g1, 'top')], below(one, FLOOR - 30)), waiting(2, two, 1130), waiting(3, three, 650)], 'Three stations stand one above the other. Each has three anchors that share the load, a pulley and its own rope.\nThe controller of each station hangs at the anchor beside the pulley. A second person is the counterweight and waits on the ledge. The rope of station 1 is clipped to the head end of the stretcher, which lies at the foot of the pit.'),
    step('First stage', [...base, one.bolt, ...two.idle, ...three.idle, s1, h1, ...r1.all, haul(1, one, [on(h1, 'top')], below(one, FLOOR - 30), r1.on), waiting(2, two, 1130), waiting(3, three, 650), up('up', 60, 1610), down('down', -180, 1450)], 'The counterweight hangs from the free strand by an ascender and goes down with it. The stretcher rises, first its head end and then all of it.\nThe controller has the free strand in hand: they help the counterweight down, or hold it back.'),
    step('Clip in the rope of station 2', [...base, one.bolt, ...two.idle, ...three.idle, s2, a2, b2, ...r2.all, haul(1, one, [on(a2, 'top')], below(one, FLOOR - 30), r2.on), haul(2, two, [on(b2, 'top', v(6, -20)), at(52, 1156, v(0, 30))], below(two, two.y + 500)), waiting(3, three, 650), inset('detail', v(-28, 1256), v(258, 1470), 128, 2.3)], 'The stretcher hangs just below station 1. Its counterweight and controller hold it there, and the rope of station 2 is clipped to it as well.'),
    step('Transfer the load to station 2', [...base, one.bolt, foot, ...d1.all, ...r3.all, two.bolt, ...three.idle, s3, a3, b3, haul(1, one, [on(a3, 'top', v(-16, 10)), at(-24, 1262, v(-20, 0))], v(-150, FLOOR - 12), d1.on), haul(2, two, [on(b3, 'top')], below(two, two.y + 500), r3.on), waiting(3, three, 650), down('down', -180, 1450)], 'The counterweight of station 2 is now on their rope. The one of station 1 changes over from the ascender to the bobbin and goes down to the ground.\nStanding there, they let rope run through the bobbin until the stretcher hangs from station 2. Only then is the rope of station 1 unclipped.'),
    step('Second stage', [...base, ...done1, two.bolt, ...three.idle, s4, h4, ...r4.all, waiting(1, one, 1340), haul(2, two, [on(h4, 'top')], below(two, two.y + 860), r4.on), waiting(3, three, 650), up('up', -4, 1250), down('down', 180, 960)], 'The counterweight of station 2 raises the stretcher past station 1. The controller of station 1 guides it past.\nAs the strand runs down, the counterweight climbs up it, and so stays above station 1.'),
    step('Clip in the rope of station 3', [...base, ...done1, two.bolt, ...three.idle, s5, a5, b5, ...r5.all, waiting(1, one, 1340), haul(2, two, [on(a5, 'top')], below(two, two.y + 860), r5.on), haul(3, three, [on(b5, 'top', v(-6, -20)), at(-100, 676, v(0, 30))], below(three, 500)), inset('detail', v(28, 776), v(-262, 640), 128, 2.3)], 'Station 2 holds the stretcher, and the rope of station 3 is clipped to it as well.'),
    step('Transfer the load to station 3', [...base, ...done1, two.bolt, ...hung1.all, ...d2.all, three.bolt, ...r6.all, s6, a6, b6, waiting(1, one, 1340), haul(2, two, [on(a6, 'top', v(16, 10)), at(20, 670, v(18, 0))], v(52, two.y + 860), d2.on), haul(3, three, [on(b6, 'top')], below(three, 500), r6.on), down('down', 180, 960)], 'The counterweight of station 2 changes over to the bobbin, goes down to station 1 and attaches to its anchor with a lanyard.\nHanging there, they let rope run through the bobbin until the stretcher hangs from station 3.'),
    step('Last stage', [...base, ...done1, ...done2, three.bolt, ...pullBase, ...receiver(222), s7, h7, ...r7.all, waiting(1, one, 1340), waiting(2, two, 940), haul(3, three, [on(h7, 'top')], below(three, 840), r7.on), up('up', three.inner, 330), down('down', -150, 640)], 'Station 3 raises the stretcher until all of it is above the edge. Its pulley hangs high enough for that, and the stretcher hangs on the side of the passage, clear of the strand of the counterweight.\nIn the passage a pulley with a progress capture is ready at a boulder, and a helper waits at the edge.'),
    step('Clip in the 3:1 haul', [...base, ...done1, ...done2, three.bolt, ...receiver(330, -345), s7, h7, ...r7.all, ...pull(s7, -420, -590), waiting(1, one, 1340), waiting(2, two, 940), haul(3, three, [on(h7, 'top')], below(three, 840), r7.on), inset('detail', v(-460, 110), v(-600, 520), 190, 2.6)], 'The rope of the haul is tied to the head end of the stretcher. It runs through the progress capture at the boulder, back round a pulley on a rope clamp, and to the hands of the person who pulls. The clamp grips the strand to the stretcher, so three strands draw on it.\nStation 3 still carries it.'),
    step('Draw the stretcher in', [...base, ...done1, ...done2, three.bolt, ...receiver(186), s8, h8, ...pull(s8, -500, -640), ...hung2.all, ...d3.all, waiting(1, one, 1340), waiting(2, two, 940), haul(3, three, [on(h8, 'top', v(30, -10)), at(-170, 150, v(26, 40))], v(-60, 800), d3.on), arrow('in', v(-250, 110), v(-340, 110)), inset('detail', v(-530, 170), v(-600, 520), 190, 2.6)], 'The counterweight of station 3 changes over to the bobbin, goes down to station 2 and attaches to its anchor.\nThey let rope run through the bobbin while the haul draws the stretcher into the passage. When the clamp reaches the boulder, the progress capture holds, and the clamp is moved forward again. The helper guides the stretcher over the edge. The ropes are unclipped only when it lies on firm ground.'),
  ])
}

export const CAVING_EXAMPLES: { id: string; design: Design }[] = [
  { id: 'whole-pitch', design: wholePitch() },
  { id: 'rebelay', design: rebelay() },
  { id: 'natural-anchors', design: natural() },
]
