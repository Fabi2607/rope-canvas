import type { Design, Gear, Item, Vec } from '../model/types'
import { aim, arrow, cord, design, gear, leave, on, portOf, rope, seat, step, terrain, text, v } from '../cases/kit'

/*
 * Knots and hitches on carabiners. Hitches are placed by their `bar` port on the bar of a carabiner, and follow it.
 * Loops are placed, or led with `loops`, onto the ports of the carabiners they are clipped to.
 */

const BLUE = '#2196d3', GREEN = '#4caf50'
const roof = (half: number) => terrain('roof', 'rock', [[-half, -62], [half, -62], [half - 3, -14], [half * 0.4, -7], [-half * 0.3, -11], [-half + 4, -15]])

/** A pear carabiner on a bolt, its wide end down, and the hitch round that end. */
function hung(kind: string, over: Partial<Gear> = {}): [bolt: Gear, clip: Gear, hitch: Gear] {
  const bolt = seat('bolt', 'hanger', 'eye', v(0, 0))
  const clip = seat('clip', 'carabiner-pear', 'bottom', v(0, 0), { rot: 180 })
  return [bolt, clip, seat('hitch', kind, 'bar', portOf(clip, 'top'), { color: BLUE, ...over })]
}
const below = (g: Gear, port: string, x: number, y: number) => leave(g, port, v(x, y))
const name = (id: string, x: number, y: number, t: string) => text(id, x, y, t, { size: 11, bold: true })

function hitches(): Design {
  const base = (kind: string) => { const all = hung(kind); return { all: [roof(90), ...all] as Item[], hitch: all[2] } }
  const clove = base('clove-hitch'), munter = base('munter-hitch'), twice = base('double-munter'), girth = base('girth-hitch')
  return design('Hitches on a carabiner', [
    step('Clove hitch', [...clove.all, rope('one', below(clove.hitch, 'line1', 5, 190), { color: BLUE }), rope('two', below(clove.hitch, 'line2', -40, 170), { color: BLUE })], 'Two turns round the bar, with the rope crossing over itself between them.\nThe length can be changed without taking the hitch off the carabiner.'),
    step('Munter hitch', [...munter.all, rope('load', below(munter.hitch, 'line1', -4, 190), { color: BLUE }), rope('brake', below(munter.hitch, 'line2', 48, 160), { color: BLUE }), name('load-name', -44, 186, 'Load'), name('brake-name', 56, 160, 'Brake')], 'The rope runs round the bar and round its own loaded strand. The wide end of a pear-shaped carabiner leaves room for the hitch to turn over.'),
    step('Double munter hitch', [...twice.all, rope('load', below(twice.hitch, 'line1', 4, 190), { color: BLUE }), rope('brake', below(twice.hitch, 'line2', -52, 160), { color: BLUE }), name('load-name', 14, 186, 'Load'), name('brake-name', -88, 160, 'Brake')], 'One more turn round the bar and the loaded strand adds friction.'),
    step('Girth hitch', [...girth.all, rope('one', below(girth.hitch, 'line1', -9, 170), { color: BLUE }), rope('two', below(girth.hitch, 'line2', 9, 170), { color: BLUE })], 'A loop laid round the bar, with both strands pulled through it.'),
  ])
}

function tieOff(): Design {
  const running = hung('munter-hitch'), slip = hung('munter-tied-off'), backed = hung('munter-mule-overhand')
  const load = (h: Gear, port: string) => rope('load', below(h, port, portOf(h, port).x, 230), { color: BLUE })
  return design('Tying off a munter hitch', [
    step('Hold the load', [roof(90), ...running, load(running[2], 'line1'), rope('brake', below(running[2], 'line2', 52, 170), { color: BLUE }), name('load-name', -44, 226, 'Load'), name('brake-name', 60, 170, 'Brake')], 'The munter hitch holds the load as long as a hand holds the brake strand.'),
    step('Tie a slip loop', [roof(90), ...slip, load(slip[2], 'line'), rope('brake', below(slip[2], 'tail', 62, 150), { color: BLUE })], 'Tie the brake strand round the loaded strand with a loop. The hitch is now blocked, and a pull on the brake strand undoes it.'),
    step('Secure the loop', [roof(90), ...backed, load(backed[2], 'line'), rope('brake', below(backed[2], 'tail', 62, 150), { color: BLUE })], 'Tie an overhand knot with the loop round the loaded strand, so that the slip loop cannot come undone by itself.\nTo release the load, untie the overhand first, then pull the brake strand.'),
  ])
}

/** Bolts with carabiners that point at a knot, which leads a loop to each of them. */
function toAnchors(kind: string, knot: Vec, anchors: Vec[]): Item[] {
  const bolts = anchors.map((a, i) => seat(`bolt${i}`, 'hanger', 'eye', a, { rot: aim(a, knot) }))
  const clips = anchors.map((a, i) => seat(`clip${i}`, 'carabiner-lock', 'top', a, { rot: aim(a, knot) }))
  const loops = Object.fromEntries(clips.map((c, i) => { const p = portOf(c, 'bottom'); return [`eye${i + 1}`, v(p.x - knot.x, p.y - knot.y)] }))
  const tied = gear('knot', kind, knot.x, knot.y, { color: BLUE, loops })
  return [roof(anchors[1].x + 50), ...bolts, ...clips, tied, rope('load', below(tied, 'line2', portOf(tied, 'line2').x, knot.y + 130), { color: BLUE }), rope('end', below(tied, 'line1', portOf(tied, 'line1').x + 22, knot.y + 62), { color: BLUE })]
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
  const [bolt, clip, hitch] = hung('halterbund', { color: GREEN })
  const [a, b] = [portOf(hitch, 'line1'), portOf(hitch, 'line2')], x = (a.x + b.x) / 2
  const low = seat('low', 'carabiner-lock', 'top', v(x, 190))
  const link = cord('link', [on(hitch, 'line1'), on(low, 'top'), on(hitch, 'line2')], { color: GREEN })
  const load = rope('load', [on(low, 'bottom'), v(x, 390)], { start: 'eight-loop', color: BLUE })
  return design('Releasable link with a Halterbund', [
    step('Link two carabiners', [roof(90), bolt, clip, hitch, low, link, load, arrow('pull', v(x + 34, 320), v(x + 34, 372))], 'A cord runs through the lower carabiner. Both strands together are tied to the upper one with a munter hitch, wrapped round the loaded strands, and the ends are clamped between them.\nIt can be undone under load, and the munter hitch then lowers the load.'),
  ])
}

export const KNOT_EXAMPLES: { id: string; design: Design }[] = [
  { id: 'hitches', design: hitches() },
  { id: 'munter-tie-off', design: tieOff() },
  { id: 'clipped-loops', design: loops() },
  { id: 'releasable-link', design: releasable() },
]
