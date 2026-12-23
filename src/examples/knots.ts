import type { Design, Gear, Item, RopeEnd, Vec } from '../model/types'
import { aim, arrow, at, cord, design, gear, leave, on, portOf, rope, seat, step, terrain, text, under, v } from '../cases/kit'

/*
 * Knots and hitches on carabiners. Hitches are placed by their `bar` port on the bar of a carabiner, and follow it.
 * Loops are placed, or led with `loops`, onto the ports of the carabiners they are clipped to.
 */

const BLUE = '#2196d3', GREEN = '#4caf50'
const roof = (half: number) => terrain('roof', 'rock', [[-half, -62], [half, -62], [half - 3, -14], [half * 0.4, -7], [-half * 0.3, -11], [-half + 4, -15]])

/** Mirrored: the brake strand of a munter hitch runs on the side of the spine, away from the gate. */
const SPINE: Partial<Gear> = { flip: true }

/** A pear carabiner with its narrow end in a bolt, and the hitch round its wide end. */
function hung(kind: string, over: Partial<Gear> = {}): [bolt: Gear, clip: Gear, hitch: Gear] {
  const bolt = seat('bolt', 'hanger', 'eye', v(0, 0))
  const clip = seat('clip', 'carabiner-pear', 'top', v(0, 0))
  return [bolt, clip, seat('hitch', kind, 'bar', portOf(clip, 'bottom'), { color: BLUE, ...over })]
}
const below = (g: Gear, port: string, x: number, y: number) => leave(g, port, v(x, y))
const name = (id: string, x: number, y: number, t: string) => text(id, x, y, t, { size: 11, bold: true })

function hitches(): Design {
  const base = (kind: string, over: Partial<Gear> = {}) => { const all = hung(kind, over); return { all: [roof(90), ...all] as Item[], hitch: all[2] } }
  const clove = base('clove-hitch'), munter = base('munter-hitch', SPINE), twice = base('double-munter'), girth = base('girth-hitch')
  return design('Hitches on a carabiner', [
    step('Clove hitch', [...clove.all, rope('one', below(clove.hitch, 'line1', 5, 190), { color: BLUE }), rope('two', below(clove.hitch, 'line2', -40, 170), { color: BLUE })], 'Two turns round the bar, with the rope crossing over itself between them.\nThe length can be changed without taking the hitch off the carabiner.'),
    step('Munter hitch', [...munter.all, rope('load', below(munter.hitch, 'line1', 4, 190), { color: BLUE }), rope('brake', below(munter.hitch, 'line2', -48, 160), { color: BLUE }), name('load-name', 14, 186, 'Load'), name('brake-name', -84, 160, 'Brake')], 'The rope runs round the bar and round its own loaded strand. The wide end of a pear-shaped carabiner leaves room for the hitch to turn over. The brake strand runs on the side of the spine, away from the gate.'),
    step('Double munter hitch', [...twice.all, rope('load', below(twice.hitch, 'line1', 4, 190), { color: BLUE }), rope('brake', below(twice.hitch, 'line2', -52, 160), { color: BLUE }), name('load-name', 14, 186, 'Load'), name('brake-name', -88, 160, 'Brake')], 'One more turn round the bar and the loaded strand adds friction.'),
    step('Girth hitch', [...girth.all, rope('one', below(girth.hitch, 'line1', -9, 170), { color: BLUE }), rope('two', below(girth.hitch, 'line2', 9, 170), { color: BLUE })], 'A loop laid round the bar, with both strands pulled through it.'),
  ])
}

function tieOff(): Design {
  const running = hung('munter-hitch', SPINE), slip = hung('munter-tied-off', SPINE), backed = hung('munter-mule-overhand', SPINE)
  const load = (h: Gear, port: string) => rope('load', below(h, port, portOf(h, port).x, 230), { color: BLUE })
  // The carabiner hangs in the slip loop, and the loaded strand runs through it: over its upper side and behind its lower one.
  const clipped = hung('munter-tied-off', { ...SPINE, loops: { eye: v(-18, 80) } }), strand = portOf(clipped[2], 'line')
  const secure = seat('secure', 'carabiner-lock', 'top', portOf(clipped[2], 'eye'), { rot: 32 })
  const through = rope('load', [on(clipped[2], 'line'), under(at(strand.x, secure.y)), at(strand.x, 230)], { color: BLUE })
  return design('Tying off a munter hitch', [
    step('Hold the load', [roof(90), ...running, load(running[2], 'line1'), rope('brake', below(running[2], 'line2', -52, 170), { color: BLUE }), name('load-name', 14, 226, 'Load'), name('brake-name', -88, 170, 'Brake')], 'The munter hitch holds the load as long as a hand holds the brake strand.'),
    step('Tie a slip loop', [roof(90), ...slip, load(slip[2], 'line'), rope('brake', below(slip[2], 'tail', -62, 150), { color: BLUE })], 'Tie the brake strand round the loaded strand with a loop. The hitch is now blocked, and a pull on the brake strand undoes it.'),
    step('Secure the loop', [roof(90), ...backed, load(backed[2], 'line'), rope('brake', below(backed[2], 'tail', -62, 150), { color: BLUE })], 'Tie an overhand knot with the loop round the loaded strand, so that the slip loop cannot come undone by itself.\nTo release the load, untie the overhand first, then pull the brake strand.'),
    step('Or secure it with a carabiner', [roof(90), ...clipped, secure, through, rope('brake', below(clipped[2], 'tail', -62, 150), { color: BLUE })], 'Instead of the overhand knot, clip a carabiner into the slip loop and round the loaded strand, and lock it.\nTo release the load, take the carabiner out first, then pull the brake strand.'),
  ])
}

/** Bolts with carabiners that point at a knot, which leads a loop to each of them. */
function toAnchors(kind: string, knot: Vec, anchors: Vec[], side: 1 | -1 = 1): Item[] {
  const bolts = anchors.map((a, i) => seat(`bolt${i}`, 'hanger', 'eye', a, { rot: aim(a, knot) }))
  const clips = anchors.map((a, i) => seat(`clip${i}`, 'carabiner-lock', 'top', a, { rot: aim(a, knot) }))
  const loops = Object.fromEntries(clips.map((c, i) => { const p = portOf(c, 'bottom'); return [`eye${i + 1}`, v(p.x - knot.x, p.y - knot.y)] }))
  const tied = gear('knot', kind, knot.x, knot.y, { color: BLUE, loops })
  return [roof(anchors[1].x + 50), ...bolts, ...clips, tied, rope('load', below(tied, 'line2', portOf(tied, 'line2').x, knot.y + 130), { color: BLUE }), rope('end', below(tied, 'line1', portOf(tied, 'line1').x + side * 22, knot.y + 62), { color: BLUE })]
}

function loops(): Design {
  const bolt = seat('bolt', 'hanger', 'eye', v(0, 0)), clip = seat('clip', 'carabiner-lock', 'top', v(0, 0))
  const left = v(-150, 0), right = v(150, 0)
  const knot = gear('knot', 'butterfly', 0, 96, { rot: 180, color: BLUE })
  const hold = seat('hold', 'carabiner-lock', 'top', portOf(knot, 'eye'))
  const ends = [left, right].map((p, i) => seat(`end${i}`, 'hanger', 'eye', p, { rot: aim(p, v(0, 96)) / 2 }))
  const clips = ends.map((_, i) => seat(`end-clip${i}`, 'carabiner-lock', 'top', [left, right][i], { rot: aim([left, right][i], v(0, 96)), scale: 0.8 }))
  return design('Loops clipped to carabiners', [
    step('One loop', [roof(90), bolt, clip, rope('main', [on(clip, 'bottom'), v(0, 200)], { start: 'eight-loop', color: BLUE })], 'A figure-eight loop at the end of the rope. One strand of the loop lies in front of the bar and one behind it.'),
    step('Two loops', toAnchors('double-eight-loops', v(0, 150), [v(-58, 0), v(58, 0)]), 'A double figure-eight has two loops, one for each anchor. Their lengths are set so that both carry the load.'),
    step('A loop in the middle of the rope', [roof(210), ...ends, ...clips, knot, hold,
      rope('left', [on(clips[0], 'bottom'), on(knot, 'line2')], { start: 'eight-loop', color: BLUE }), rope('right', [on(clips[1], 'bottom'), on(knot, 'line1')], { start: 'eight-loop', color: BLUE })], 'A butterfly knot gives a loop between two anchors. The rope can be loaded on both sides and at the loop.'),
  ])
}

function releasable(): Design {
  const [bolt, clip, hitch] = hung('halterbund', { color: GREEN, ...SPINE })
  const [a, b] = [portOf(hitch, 'line1'), portOf(hitch, 'line2')], x = (a.x + b.x) / 2
  const low = seat('low', 'carabiner-lock', 'top', v(x, 190))
  const link = cord('link', [on(hitch, 'line1'), on(low, 'top'), on(hitch, 'line2')], { color: GREEN })
  const load = rope('load', [on(low, 'bottom'), v(x, 390)], { start: 'eight-loop', color: BLUE })
  return design('Releasable link with a Halterbund', [
    step('Link two carabiners', [roof(90), bolt, clip, hitch, low, link, load, arrow('pull', v(x + 34, 320), v(x + 34, 372))], 'A cord runs through the lower carabiner. Both strands together are tied to the upper one with a munter hitch, wrapped round the loaded strands, and the ends are clamped between them.\nIt can be undone under load, and the munter hitch then lowers the load.'),
  ])
}

/** Knots at the end of a rope, side by side, each on a bolt of its own. */
function ends(): Design {
  const row = (all: [end: RopeEnd, name: string][]): Item[] => {
    const x = (i: number) => (i - (all.length - 1) / 2) * 110
    return [roof(all.length * 58), ...all.flatMap(([end, words], i) => {
      const bolt = seat(`bolt${i}`, 'hanger', 'eye', v(x(i), 0)), clip = seat(`clip${i}`, 'carabiner-lock', 'top', v(x(i), 0))
      return [bolt, clip, rope(`rope${i}`, [on(clip, 'bottom'), at(x(i), 210)], { start: end, color: BLUE }), name(`name${i}`, x(i) - words.length * 2.9, 232, words)]
    })]
  }
  const stopped = ([['eight-stopper', 'Figure-eight'], ['barrel-stopper', 'Double overhand']] as [RopeEnd, string][]).flatMap(([end, words], i): Item[] => {
    const x = i ? 60 : -60, bolt = seat(`bolt${i}`, 'hanger', 'eye', v(x, 0)), clip = seat(`clip${i}`, 'carabiner-lock', 'top', v(x, 0))
    return [bolt, clip, rope(`rope${i}`, [on(clip, 'bottom'), at(x, 200)], { start: 'eight-loop', end, color: BLUE }), name(`name${i}`, x - words.length * 2.9, 238, words)]
  })
  return design('Knots at the end of a rope', [
    step('Loops that keep their size', row([['eight-loop', 'Figure-eight'], ['bowline', 'Bowline'], ['overhand-loop', 'Overhand']]), 'Three loops that do not close under load. The figure-eight and the overhand are tied on a bight or followed back, the bowline is tied with the end of the rope.'),
    step('A loop that closes', row([['slip-loop', 'Slip knot']]), 'The loop of a slip knot runs along the rope and pulls tight round what it holds.'),
    step('Marked ropes', row([['eight-loop-marked', 'Traction rope'], ['eight-loop-marked-twice', 'Belay rope']]), 'Overhand knots in the tail tell ropes apart: here one marks the traction rope, and two mark the belay rope.'),
    step('Stopper knots', [roof(120), ...stopped], 'A knot at the lower end of a rope keeps it from running through a device.'),
  ])
}

/** Knots that give more than one loop, or bring several together. */
function shared(): Design {
  const bolt = seat('bolt', 'hanger', 'eye', v(0, 0)), clip = seat('clip', 'carabiner-lock', 'top', v(0, 0))
  const twin = seat('knot', 'bowline-bight', 'eye', portOf(clip, 'bottom'), { rot: 180, color: BLUE })
  const three = toAnchors('eight-three-loops', v(0, 150), [v(-62, 0), v(62, 0)], -1), knot = three.find((i): i is Gear => i.id === 'knot')!
  const third = seat('third', 'carabiner-lock', 'top', portOf(knot, 'eye3'))
  const master = v(0, 190), load = gear('knot', 'load-sharing-knot', master.x, master.y, { color: GREEN })
  const eyes = [v(-90, 8), v(0, 0), v(90, 8)], bolts = eyes.map((e, i) => seat(`bolt${i}`, 'hanger', 'eye', e, { rot: aim(e, master) }))
  const clips = eyes.map((e, i) => seat(`clip${i}`, 'carabiner-lock', 'top', e, { rot: aim(e, master) }))
  return design('One knot with several loops', [
    step('Bowline on a bight', [roof(90), bolt, clip, twin, rope('one', below(twin, 'line1', portOf(twin, 'line1').x, 210), { color: BLUE }), rope('two', below(twin, 'line2', portOf(twin, 'line2').x + 34, 180), { color: BLUE })], 'Two loops that lie side by side, tied in the middle of the rope without using its ends.'),
    step('Figure-eight with three loops', [...three, third], 'Two loops go to the anchors. The third one stands free beside the rope, for a carabiner.'),
    step('Load-sharing knot', [roof(140), ...bolts, ...clips, ...[0, 1, 2].map((i) => rope(`leg${i}`, [on(load, `leg${i + 1}`, v(-3, 0)), on(clips[i], 'bottom'), on(load, `leg${i + 1}`)], { color: GREEN })), load, seat('master', 'carabiner-lock', 'top', portOf(load, 'eye'))], 'A sling is clipped to three anchors, its strands are pulled together towards the load, and all of them are tied into one knot. Its eye is the central point.'),
  ])
}

/** The second rope of a bend is drawn lighter, as its knot is. */
const PALE = '#9bd0eb'
function bends(): Design {
  const flat = gear('knot', 'flat-overhand', 0, 0, { color: BLUE })
  const bolt = seat('bolt', 'hanger', 'eye', v(-3, -245)), clip = seat('clip', 'carabiner-lock', 'top', v(-3, -245))
  // The loop hangs down, beside the lower rope.
  const bend = gear('knot', 'eight-bend-loop', 0, 0, { rot: 180, color: BLUE }), tail = (id: string, x: number, color: string) => rope(id, below(bend, id, x, -112), { color })
  const wall = terrain('roof', 'rock', [[-93, -307], [87, -307], [84, -259], [33, -252], [-30, -256], [-89, -260]])
  return design('Joining two ropes', [
    step('Flat overhand bend', [flat, rope('one', below(flat, 'line1', 120, 90), { color: BLUE }), rope('two', below(flat, 'line2', -120, 90), { color: PALE }), rope('tail-one', below(flat, 'tail1', 16, -74), { color: BLUE }), rope('tail-two', below(flat, 'tail2', -16, -74), { color: PALE })], 'Both ropes are tied together in one overhand knot. Under load it lies flat on one side of the ropes, which helps it over an edge when the rope is pulled down. The tails stay long.'),
    step('Figure-eight bend with a loop', [wall, bolt, clip, rope('upper', [on(clip, 'bottom'), on(bend, 'line1')], { start: 'eight-loop', color: BLUE }), rope('lower', below(bend, 'line2', 10, 190), { color: PALE }), tail('tail1', 7, BLUE), tail('tail2', 24, PALE), bend], 'The second rope follows the figure-eight of the first one. The loop hangs beside the lower rope, as a place to clip in while passing the knot.'),
  ])
}

/** Hitches tied with a loop of cord, on a hanging rope. */
function friction(): Design {
  const on1 = (kind: string): Item[] => {
    const bolt = seat('bolt', 'hanger', 'eye', v(0, 0)), clip = seat('clip', 'carabiner-lock', 'top', v(0, 0))
    const hitch = gear('hitch', kind, 0, 160, { color: '#f0932b' })
    return [roof(90), bolt, clip, hitch, seat('hold', 'carabiner-lock', 'top', portOf(hitch, 'eye')), rope('main', [on(clip, 'bottom'), at(0, 290)], { start: 'eight-loop', color: BLUE })]
  }
  return design('Friction hitches on a rope', [
    step('Prusik', on1('friction-hitch'), 'A loop of thinner cord is passed through itself round the rope, and clipped to a carabiner. It slides by hand and grips when the carabiner is loaded.'),
    step('Autoblock', on1('autoblock'), 'The cord is wound round the rope, and both its ends are clipped into the carabiner.'),
  ])
}

export const KNOT_EXAMPLES: { id: string; design: Design }[] = [
  { id: 'hitches', design: hitches() },
  { id: 'munter-tie-off', design: tieOff() },
  { id: 'clipped-loops', design: loops() },
  { id: 'releasable-link', design: releasable() },
  { id: 'rope-ends', design: ends() },
  { id: 'several-loops', design: shared() },
  { id: 'bends', design: bends() },
  { id: 'friction-hitches', design: friction() },
]
