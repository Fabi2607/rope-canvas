import { KNOTS } from '../model/knots'
import type { Gear, Item, Rope, RopeNode, Vec } from '../model/types'
import { aim, arrow, at, cord, design, dimension, gear, inset, leave, on, over, portOf, rope, seat, smooth, step, terrain, text, under, v, type Case, type Group } from './kit'

/** Every tip that Petzl lists under caving, with the facts of the tip and our own drawings and words. */
const source = 'Caving tech tip' as const
const BLUE = '#2196d3', ORANGE = '#f0932b', GREEN = '#4caf50', GREY = '#a9afb5'
const color = BLUE

const tip = (id: string, group: Group, figure: string, steps: ReturnType<typeof step>[], rest: Partial<Case> = {}): Case =>
  ({ id, group, source, figure, credit: `Petzl caving tech tip “${figure}”`, design: design(figure, steps), shows: [], ...rest })
const caution = (x: number, y: number, label = '') => gear('caution', 'caution', x, y, { scale: 1.5, label })
const correct = (x: number, y: number) => gear('correct', 'correct', x, y, { scale: 1.4 })

// ---- friction hitches
function frictionHitches(): Case {
  const tied = (kind: string): Item[] => {
    const hitch = gear('hitch', kind, 0, 0, { color: ORANGE })
    return [rope('rope', [at(0, -80), at(0, 120)]), hitch, seat('clip', 'carabiner-lock', 'top', portOf(hitch, 'eye'), { scale: 0.8 })]
  }
  // Round the rope: across the front to the right, and back to the left behind it.
  const turns = Array.from({ length: 5 }, (_, i) => {
    const y = -20 + i * 9
    return [over(at(-5.4, y)), over(at(0, y + 1.5)), at(5.4, y + 3.6), at(0, y + 6.3)]
  }).flat()
  return tip('friction-hitches', 'Caving: rigging and knots', 'Friction hitches', [
    step('Autoblock: wrap', [cord('loop', smooth([at(-48, -44), at(-22, -30), ...turns, over(at(-5.4, 25)), over(at(0, 26.5)), at(22, 34), at(46, 50)]), { color: ORANGE }), rope('rope', [at(0, -80), at(0, 120)]), arrow('turn', v(26, -34), v(30, 14), '', { bend: v(10, 0) })], 'A loop of thin cord is wound round the rope several times.'),
    step('Autoblock: clipped', tied('autoblock'), 'Both ends of the loop are clipped into one carabiner. The hitch is easy to release and holds in both directions.'),
    step('Prusik', tied('friction-hitch'), 'The loop is passed through itself several times. The hitch holds in both directions. More wraps hold better, fewer release more easily.'),
  ], { simplified: 'The wraps are shown without the second strand of the cord loop.' })
}

// ---- knots
function knots(): Case {
  const c = { color: ORANGE }
  const ring = seat('ring', 'maillon', 'top', v(0, 0), { scale: 1.2 })
  const hook = gear('clip', 'carabiner-lock', 0, 0, { scale: 1.2 })
  const pear = gear('clip', 'carabiner-pear', 0, 0, { scale: 1.3 })
  const bolt = seat('bolt', 'hanger', 'eye', portOf(hook, 'top')), bolt2 = seat('bolt', 'hanger', 'eye', portOf(pear, 'top'))
  const tied = (end: 'eight-loop' | 'bowline') => [ring, rope('rope', [at(0, -140), on(ring, 'top')], { ...c, end })]
  const hitch = (kind: string) => gear('hitch', kind, 0, portOf(pear, 'bottom').y, c)
  const onClip = (kind: string, b: Vec) => { const h = hitch(kind); return [bolt2, h, pear, rope('load', [on(h, 'line1'), at(portOf(h, 'line1').x, 190)], c), rope('tail', leave(h, 'line2', b), c)] }
  const bend = gear('bend', 'flat-overhand', 0, 0, c)
  const bowline = gear('two', 'bowline-bight', 0, 0, c)
  const [l, r] = [seat('left', 'carabiner-lock', 'top', v(-50, -110), { rot: 22 }), seat('right', 'carabiner-lock', 'top', v(50, -124), { rot: -22 })]
  const double = gear('double', 'double-eight', 0, 40, c)
  const ears = [rope('ear1', [on(double, 'leg1', v(3, 0)), on(l, 'bottom', v(-3, 0)), on(double, 'leg1')], c), rope('ear2', [on(double, 'leg2', v(3, 0)), on(r, 'bottom', v(-3, 0)), on(double, 'leg2')], c)]
  const butterfly = gear('butterfly', 'butterfly', 0, 0, { rot: 90, ...c })
  const a1 = v(-90, -190)
  const wide = gear('butterfly', 'butterfly', 10, 60, { rot: 76, ...c })
  const c1 = seat('c1', 'carabiner-lock', 'top', a1, { rot: -20 }), c2 = seat('c2', 'carabiner-lock', 'bottom', portOf(wide, 'eye'), { rot: 76 })
  const bolts = [seat('b1', 'hanger', 'eye', a1, { rot: -20 }), seat('b2', 'hanger', 'eye', portOf(c2, 'top'), { rot: 76 })]
  return tip('knots', 'Caving: rigging and knots', 'Knots', [
    step('Figure-eight, tying in', tied('eight-loop'), 'A figure-eight is followed back with the end of the rope, through the ring that is tied in.'),
    step('Figure-eight on a bight', [bolt, hook, rope('rope', [on(hook, 'bottom'), at(0, 210)], { ...c, start: 'eight-loop' })], 'Tied in a doubled rope and clipped to the anchor.'),
    step('Flat overhand bend', [bend, rope('one', [on(bend, 'line1'), at(8, 120)], c), rope('two', [on(bend, 'line2'), at(-4, 120)], { color: '#f9d0a5' }), dimension('tail', v(80, -130), v(80, -14), '30 cm min.'), rope('tail1', [on(bend, 'tail1'), at(12, -128)], c), rope('tail2', [on(bend, 'tail2'), at(-6, -124)], { color: '#f9d0a5' })], 'Joins two ropes. Both tails are at least 30 cm long.'),
    step('Bowline', [...tied('bowline'), text('backup', 26, -60, '+ backup knot')], 'Easier to untie than a figure-eight. It needs a backup knot in the tail.'),
    step('Clove hitch', onClip('clove-hitch', v(-44, 150)), 'A knot at the anchor whose length is quickly adjusted.'),
    step('Munter hitch', onClip('munter-hitch', v(70, 140)), 'A friction hitch on the carabiner. It brakes the rope but does not lock it.'),
    step('Double figure-eight', [l, r, double, ...ears, rope('line', [on(double, 'line1'), at(5, 170)], c), rope('tail', leave(double, 'line2', v(-40, 130)), c)], 'Two loops share the load between two anchors. Used for vertical ropes and traverse lines.'),
    step('Bowline on a bight', [bowline, rope('line', [on(bowline, 'line1'), at(2, -160)], c), rope('tail', leave(bowline, 'line2', v(-40, -130)), c)], 'Also gives two loops. It can be easier to untie after a heavy load.'),
    step('Butterfly', [butterfly, rope('up', leave(butterfly, 'line1', v(portOf(butterfly, 'line1').x, -120)), c), rope('down', leave(butterfly, 'line2', v(portOf(butterfly, 'line2').x, 120)), c)], 'A loop in the middle of the rope that costs little strength. It can also isolate a damaged piece of rope.'),
    step('Butterfly between two anchors', [...bolts, c1, wide, c2, rope('first', [on(c1, 'bottom'), on(wide, 'line1')], { color, start: 'eight-loop' }), rope('down', leave(wide, 'line2', v(22, 220)), { color })].map((i) => (i.id === 'butterfly' ? { ...i, color } : i)), 'With a figure-eight at the first anchor, a butterfly shares the load with a second anchor, even one far away.'),
  ], { shows: ['30 cm min.', '+ backup knot'], simplified: 'Only the tied knots are shown. The collar of the double figure-eight is left out.' })
}

// ---- a rebelay: one knot at the anchor, the rope above hanging into it as a slack loop
const WALL = terrain('wall', 'rock', [[40, -230], [52, -160], [26, -80], [12, -24], [20, 50], [78, 120], [92, 230], [84, 340], [100, 430], [170, 430], [170, -230]])
const bolt = seat('bolt', 'hanger', 'eye', v(0, 0), { scale: 0.9 })
const clip = seat('clip', 'carabiner-lock', 'top', v(0, 0), { scale: 0.8 })
/** Where the tail leaves the knot at the anchor: the slack loop goes on from there. */
const [tailX, tailY] = KNOTS['eight-loop']!.path[0]
const KNOT_END = v(portOf(clip, 'bottom').x - tailY, portOf(clip, 'bottom').y + tailX - 3)
/** A slack loop that hangs from a point to the knot, down to some level. */
const slackLoop = (p: Vec, low: number): RopeNode[] => {
  const x = (p.x + KNOT_END.x) / 2
  return [at(p.x, p.y, v((p.x - x) / 4, (low - p.y) / 4)), at(x, low, v((KNOT_END.x - x) / 4, (low - KNOT_END.y) / 4)), at(KNOT_END.x, KNOT_END.y)]
}
const BOTTOM = 420
/** A lanyard or foot loop with its own small carabiner in the anchor. It hangs beside the main knot. */
const clipped = (id: string, rot: number, to: RopeNode, over: Partial<Rope> = {}): Item[] => {
  const c = seat(`${id}-clip`, 'carabiner', 'top', v(0, 0), { scale: 0.6, rot, flip: rot > 0 })
  return [c, cord(id, [on(c, 'bottom', v(rot > 0 ? -6 : 12, 10)), to], { start: 'eight-loop', ...over })]
}
/** A caver whose harness or chest lies on a point. */
const caver = (port: string, p: Vec, over: Partial<Gear> = {}) => seat('caver', 'rescuer-hanging', port, p, { scale: 1.25, ...over })
const stop = (p: Vec) => seat('stop', 'bobbin', 'eye', p, { model: 'petzl-stop', scale: 0.75 })
const lower = (nodes: RopeNode[] = []) => rope('lower', [on(clip, 'bottom'), ...nodes, at(0, BOTTOM)], { color, start: 'eight-loop' })

function rebelayDown(): Case {
  const p1 = v(-76, 40), s1 = stop(p1)
  const hang = v(-2, 236), s2 = stop(hang), low = stop(v(-2, 320))
  const short = (g: Gear, over: Partial<Rope> = {}) => clipped('cowstail', 35, on(g, 'harness'), { color: ORANGE, ...over })
  const slack = (from: Vec) => rope('upper', [at(from.x, -230), ...slackLoop(v(from.x, 0), 140)], { color })
  const sitting = caver('harness', hang)
  const through = (s: Gear) => [on(s, 'upper'), on(s, 'lower')]
  const lowered = caver('harness', v(-2, 320))
  return tip('rebelay-descent', 'Caving: moving on rope', 'Passing a rebelay on descent', [
    step('Clip in at the anchor', [WALL, bolt, clip, caver('harness', p1), s1, rope('upper', [at(-76, -230), ...through(s1), ...slackLoop(v(-80, 100), 160)], { color }), lower(), ...short(caver('harness', p1), { highlight: true })], 'Level with the anchor, clip the short lanyard to it. Tie off the descender first if both hands are needed.'),
    step('Move the descender', [WALL, bolt, clip, sitting, { ...s2, highlight: true }, ...short(sitting), slack(v(-90, 0)), lower([at(-2, 150), ...through(s2), at(-24, 300, v(-12, -5))])], 'Descend until the lanyard takes your weight. Take the descender off and put it on the rope below the anchor.'),
    step('Take up the slack', [WALL, bolt, clip, sitting, s2, ...short(sitting), slack(v(-90, 0)), lower([at(-2, 150), ...through(s2), at(-30, 290, v(-16, -8))]), ...clipped('foot-loop', -35, at(portOf(sitting, 'harness').x + 34, portOf(sitting, 'harness').y + 60), { color: GREEN, label: 'Foot loop' }), arrow('pull', v(-96, 300), v(-96, 250))], 'Stand up and pull the slack through the descender until it holds you. Where the rock is slippery or overhanging, use a foot loop in the anchor or a knee in the slack rope.'),
    step('Unclip', [WALL, bolt, clip, sitting, s2, slack(v(-90, 0)), lower([at(-2, 150), ...through(s2), at(-30, 306, v(-14, -5))]), { ...cord('cowstail', [on(sitting, 'harness', v(-8, 20)), at(-56, 260)], { color: ORANGE }), highlight: true }, gear('brake', 'hand', -30, 306, { rot: 90, scale: 0.9 })], 'Check the descender and the rope. Hold the brake strand, then take the lanyard off the anchor.'),
    step('Go on', [WALL, bolt, clip, lowered, low, slack(v(-90, 0)), lower([...through(low), at(-16, 390, v(-4, 8))]), arrow('down', v(-96, 330), v(-96, 390)), text('free', -166, -170, 'Rope free')], 'Continue down. The rope above the anchor is free for the next person.'),
  ], { shows: ['Foot loop', 'Rope free'] })
}

const chest = (p: Vec) => seat('croll', 'chest-ascender', 'rope', p, { model: 'petzl-croll-s', scale: 0.75 })
const grip = (p: Vec) => seat('basic', 'hand-ascender', 'rope', p, { scale: 0.75 })
/** Ties of a climbing caver: ascender to harness, and the foot loop. */
const ties = (g: Gear, b: Gear): Item[] => [
  cord('lanyard', [on(b, 'eye', v(6, 10)), on(g, 'harness')], { color: ORANGE }),
  cord('foot-loop', [on(b, 'eye'), at(g.x + 36 * g.scale, g.y + 34 * g.scale)], { color: GREEN }),
]
function rebelayUp(): Case {
  const body = caver('chest', v(-2, 222)), c = chest(v(-2, 222)), b = grip(v(-2, 136))
  const side = caver('chest', v(-66, 170)), c2 = chest(v(-96, 160)), b1 = grip(v(-2, 136)), b2 = grip(v(-92, 40))
  const c3 = chest(v(-88, 170)), hung = caver('chest', v(-88, 170))
  const loop = (y: number) => rope('upper', [at(-84, -230), ...slackLoop(v(-86, y), y + 90)], { color })
  const short = (g: Gear, over: Partial<Rope> = {}) => clipped('cowstail', 35, on(g, 'harness'), { color: ORANGE, ...over })
  const start = caver('chest', v(0, 60)), c4 = chest(v(0, 60)), b4 = grip(v(8, -60))
  return tip('rebelay-ascent', 'Caving: moving on rope', 'Passing rebelays when ascending ropes', [
    step('Up to the knot', [WALL, bolt, clip, body, c, b, ...ties(body, b), loop(60), lower(), ...short(body, { highlight: true })], 'Push the hand ascender up to just below the knot, but not against it, so that the cam can still open. Stand in the foot loop, clip the short lanyard to the anchor and take the chest ascender off.'),
    step('Chest ascender above', [WALL, bolt, clip, side, { ...c2, highlight: true }, b1, ...ties(side, b1), rope('upper', [at(-84, -230), ...slackLoop(v(-96, 160), 204)], { color }), lower(), ...short(side)], 'Hang from the lanyard and put the chest ascender on the rope above the anchor.'),
    step('Hand ascender above', [WALL, bolt, clip, hung, c3, { ...b2, highlight: true }, ...ties(hung, b2), rope('upper', [at(-94, -230), ...slackLoop(v(-88, 170), 222)], { color }), lower(), arrow('pull', v(-150, 200), v(-150, 260))], 'Move the hand ascender above the chest ascender. Pull the slack rope through until both hold you, check that they lock, then take off the lanyard and climb on.'),
    step('Starting on a slanting rope', [terrain('roof', 'rock', [[-280, -180], [120, -180], [90, -150], [-20, -140], [-100, -60], [-280, -50]]), terrain('floor', 'rock', [[-280, 190], [-120, 186], [-60, 200], [120, 206], [120, 240], [-280, 240]]),
      start, c4, b4, ...ties(start, b4), rope('rope', [at(24, -146), on(b4, 'rope'), on(c4, 'rope'), ...smooth([at(5, 96), at(-22, 118), at(-230, 60)], v(2, 70))], { color }), gear('far', 'hanger', -236, 56, { rot: 90, scale: 0.7 })], 'Where the rope comes in at an angle from below, lead it over one leg. The rope then runs straight into the chest ascender.'),
  ])
}

// ---- moving down on two ascenders
function shortDown(): Case {
  const scene = (x: number, chestY: number, handY: number, active: 'croll' | 'basic'): Item[] => {
    const body = caver('chest', v(x, chestY)), c = chest(v(x, chestY)), b = grip(v(x, handY))
    const id = (i: Item): Item => ({ ...i, id: `${i.id}${x}`, highlight: i.id === active }) as Item
    const [tie, foot] = ties(body, b)
    const fix = (i: Item): Item => (i.type === 'rope' ? { ...id(i), nodes: i.nodes.map((n) => (n.attach ? { ...n, attach: { ...n.attach, gear: `${n.attach.gear}${x}` } } : n)) } as Item : id(i))
    return [rope(`rope${x}`, [at(x, -190), at(x, 170)]), ...[body, c, b, tie, foot].map(fix)]
  }
  const level = (id: string, y: number, a: number, b: number) => arrow(id, v(a, y), v(b, y), '', { style: 'line' })
  const cam = (kind: string, model: string | undefined, words: string, open: boolean): Item[] => {
    const g = gear('ascender', kind, 0, 0, { scale: 3, ...(model ? { model } : {}) })
    const r = portOf(g, 'rope')
    return [rope('rope', [at(r.x, -150), at(r.x, 150)]), g, text('name', -150, -120, words, { bold: true }), ...(open ? [arrow('open', v(-36, 12), v(-92, 34), '', { bend: v(0, 10) }), caution(110, -70)] : [arrow('press', v(6, -112), v(-4, -40)), correct(110, -70)])]
  }
  return tip('short-down-climb', 'Caving: moving on rope', 'Short down-climb on ascenders', [
    step('Chest ascender one step down', [...scene(0, 10, -90, 'croll'), ...scene(190, 46, -90, 'croll'), level('from', 10, 24, 250), level('to', 46, 120, 250), arrow('down', v(258, 4), v(258, 52))], 'Stand in the foot loop. Release the cam of the chest ascender without opening it and move it down one step.'),
    step('Hand ascender after it', [...scene(0, 46, -90, 'basic'), ...scene(190, 46, -34, 'basic'), level('from', -90, 24, 250), level('to', -34, 120, 250), arrow('down', v(258, -96), v(258, -28))], 'Sit on the chest ascender. Release the cam of the hand ascender and move it down to just above the chest ascender.'),
    step('Release the cam', cam('chest-ascender', 'petzl-croll-s', 'CROLL', false), 'Press on the top of the cam. If the finger does not fit, push the safety catch against the frame without opening it.'),
    step('Not the safety catch', cam('chest-ascender', 'petzl-croll-s', 'CROLL', true), 'Avoid opening the safety catch completely: the rope could come out of the ascender.'),
  ], { shows: ['CROLL'], simplified: 'The moving cam and the fingers on it are shown as arrows.' })
}

// ---- equipping a pitch
function equipping(): Case {
  const cave = (deep: number) => [
    terrain('top', 'cave', [[-300, -150], [760, -150], [760, 60], [690, 48], [560, 56], [420, 50], [340, 40], [250, -20], [150, -70], [0, -92], [-300, -96]]),
    terrain('bottom', 'cave', [[-300, 10], [-60, 14], [60, 70], [150, 150], [230, 200], [250, 330], ...(deep > 400 ? [[232, 480], [280, 640], [262, deep]] as [number, number][] : []), [-300, deep > 400 ? deep : 330]]),
    terrain('side', 'cave', [[760, 60], [650, 130], [640, 330], ...(deep > 400 ? [[668, 420], [640, 520], [650, 700], [640, deep]] as [number, number][] : []), [760, deep > 400 ? deep : 330]]),
  ]
  const spots = [v(-60, -50), v(-20, -50), v(90, -36), v(200, 40), v(300, 92), v(370, 100), v(440, 98), v(510, 100)]
  const head = [v(572, 92), v(616, 84)]
  const bolts = (n: number) => spots.slice(0, n).map((p, i) => seat(`bolt${i}`, 'hanger', 'eye', p, { scale: 0.6 }))
  const line = (n: number, taut: boolean) => spots.slice(0, n).map((p) => at(p.x, p.y, v(0, taut ? 5 : 14)))
  const leader = (p: Vec, flip = false) => [caver('harness', p, { scale: 0.62, flip }), gear('bag', 'bag', p.x - 8, p.y + 58, { scale: 0.7 }), cord('bag-cord', [at(p.x, p.y), at(p.x - 8, p.y + 36)])]
  const y = (id: string, p: Vec): { gear: Item[]; knot: Gear } => {
    const knot = gear(`${id}-knot`, 'double-eight', p.x, p.y + 62, { scale: 0.85, color })
    const ends = [v(p.x - 22, p.y + 8), v(p.x + 22, p.y)]
    return { knot, gear: [...ends.map((e, i) => seat(`${id}-bolt${i}`, 'hanger', 'eye', e, { scale: 0.6 })), knot, ...ends.map((e, i) => rope(`${id}-ear${i}`, [on(knot, `leg${i + 1}`, v(2, 0)), at(e.x, e.y, v(-2, 0)), on(knot, `leg${i + 1}`)], { color }))] }
  }
  const pitch = y('head', v((head[0].x + head[1].x) / 2, 84)), reb = y('rebelay', v(580, 500))
  // Details, drawn large beside the figure.
  const fly = gear('detail-knot', 'butterfly', 480, -250, { scale: 1.2, color })
  const flyClip = seat('detail-clip', 'carabiner-lock', 'bottom', portOf(fly, 'eye'))
  const detail = [fly, flyClip, rope('detail-left', leave(fly, 'line1', v(380, -236)), { color }), rope('detail-right', leave(fly, 'line2', v(580, -236)), { color }), text('detail-name', 360, -190, 'Butterfly at each anchor', { size: 22 })]
  return tip('equipping-a-pitch', 'Caving: rigging and knots', 'Techniques for equipping a pitch', [
    step('Traverse line for walking', [...cave(330), ...bolts(4), rope('line', [...line(4, false), at(262, 104)], { color }), ...leader(v(262, 104)), text('slack', -190, -50, 'Fixed line', { size: 22 })], 'The first person installs the line from anchor to anchor. They stay in tension on the descender and never let go of the brake strand. The others walk clipped to the line.'),
    step('Traverse line for climbing along', [...cave(330), ...bolts(8), rope('line', [...line(8, true).slice(0, -1), at(510, 100)], { color }), ...leader(v(520, 128)), ...detail], 'Where the line is used to pull on, anchors are close together and the rope is tight. A butterfly at each anchor makes the tension easy to set.'),
    step('Pitch head', [...cave(330), ...bolts(8), ...pitch.gear, rope('line', [...line(8, true), on(pitch.knot, 'line2')], { color }), rope('pitch', [on(pitch.knot, 'line1'), at(596, 280, v(-10, 20)), at(570, 280, v(-4, -10)), at(566, 190)], { color }), ...leader(v(566, 190)), inset('detail', v(594, 132), v(860, 130), 120, 2.2)], 'A pitch head needs two anchors. A knot with two loops spreads the load and sets the direction of the rope.'),
    step('Rebelay', [...cave(740), ...bolts(8), ...pitch.gear, ...reb.gear, rope('line', [...line(8, true), on(pitch.knot, 'line2')], { color }), rope('pitch', [on(pitch.knot, 'line1'), at(556, 500, v(-4, 22)), on(reb.knot, 'line2')], { color }),
      rope('next', [on(reb.knot, 'line1'), at(584, 720)], { color, end: 'eight-stopper' }), caver('harness', v(552, 440), { scale: 0.62, flip: true }), inset('detail', v(580, 546), v(860, 490), 120, 2.1), text('end', 420, 716, 'Knot at the end', { size: 22 })], 'A rebelay splits the pitch. It reduces stretch and rubbing, and lets several people move at once, one on each section. The rope ends in a knot.'),
  ], { shows: ['Fixed line', 'Butterfly at each anchor', 'Knot at the end'] })
}

// ---- tying off the STOP
function tyingOff(): Case {
  const P = v(0, 0)
  const device = gear('stop', 'bobbin', P.x, P.y, { model: 'petzl-stop', scale: 2 })
  const eye = portOf(device, 'eye')
  const top: RopeNode[] = [at(-24, -170), on(device, 'lower'), on(device, 'upper')]
  const brake = seat('harness-clip', 'carabiner-braking', 'top', eye, { scale: 1.5 })
  const plain = seat('harness-clip', 'carabiner-lock', 'top', eye, { scale: 1.5 })
  const extra = seat('extra', 'carabiner-pear', 'top', eye, { scale: 1.6, rot: 84 })
  const line = (...nodes: RopeNode[]) => {
    // Smooth from where the rope leaves the upper wheel.
    const [lead, ...rest] = smooth([at(30, -51), ...nodes], v(10, -56))
    return rope('rope', [...top, lead, ...rest], { color })
  }
  const hand = (x: number, y: number, rot = 90) => gear('hand', 'hand', x, y, { rot, scale: 1.7 })
  // Down across the front, behind the spur, and up in front of it. Then behind the device to the right.
  const toSpur: RopeNode[] = [over(at(40, -34)), over(at(6, 24)), under(at(-51, 78)), at(-24, 98)]
  const behind: RopeNode[] = [at(-34, 34), at(-28, -18), at(24, -8)]
  return tip('tying-off-the-stop', 'Caving: moving on rope', 'Tying off the STOP descender', [
    step('Quick: round the spur', [device, brake, line(...toSpur, at(54, 180)), hand(40, 164, 60)], 'A quick tie-off is for short stops where a slip would do no harm, such as clipping in at an anchor. With a braking carabiner, lead the brake strand across the front and round its spur.'),
    step('Quick: behind the device', [device, brake, line(...toSpur, ...behind, at(52, 60), at(58, 200)), correct(110, -60)], 'Lead the rope up again and behind the descender, and pull it down tight. Stay with your weight on the descender, so that the loop cannot come loose.'),
    step('Quick, without spur: loop', [device, plain, line(at(34, 0), over(at(30, 60)), over(at(-10, 84)), at(-56, 40), at(-50, -70), at(10, -120), at(74, -80), at(60, 40), at(64, 200))], 'STOP made before 2019, without a braking carabiner: lead the brake strand under the handle and lay a loop over the top of the descender.'),
    step('Quick, without spur: tight', [device, plain, line(at(34, 0), over(at(30, 50)), over(at(-8, 74)), at(-46, 36), at(-30, -14), at(24, -10), at(56, 60), at(62, 200)), correct(110, -60)], 'Pull the loop down behind the descender until it is tight.'),
    step('Quick, extra carabiner', [device, plain, extra, line(over(at(30, -20)), over(at(6, 34)), under(at(-44, 70)), at(-46, 10), at(-26, -24), at(24, -10), at(54, 60), at(60, 200)), correct(110, -60)], 'STOP made since 2019, without a braking carabiner: clip an extra carabiner to the descender. Lead the rope through it, then up and behind the descender.'),
    step('Hands free: twice round', [device, brake, line(...toSpur, ...behind, over(at(44, 20)), over(at(0, 56)), under(at(-54, 88)), at(-24, 108), at(-46, 30), at(-36, -34), at(26, -24), at(60, 60), at(66, 200)), correct(110, -60)], 'Where a slip could end in a fall, use a complete tie-off. With a braking carabiner, take the rope round the spur and behind the descender a second time.'),
    step('Hands free: loop through the carabiner', [device, plain, line(at(64, 0), at(50, 92), under(at(0, 106)), at(-70, 92), at(-92, 110), under(at(-70, 126)), at(0, 122), at(96, 160)), arrow('push', v(30, 150), v(-60, 154))], 'Without a braking carabiner, push a loop of the brake strand through the carabiner on the harness.'),
    step('Hands free: loop over the top', [device, plain, line(at(46, 20), at(30, 88), under(at(0, 102)), at(-38, 70), at(-40, 0), at(-20, -34), at(30, -30), over(at(44, 4)), over(at(0, 46)), under(at(-44, 100)), at(0, 120), at(90, 160)), correct(110, -60)], 'Open the loop, put it over the top of the descender and pull it tight.'),
  ], { simplified: 'One drawing stands for all versions of the STOP. With the extra carabiner, the complete tie-off adds the loop over the top as well.' })
}

// ---- one ascender or two
function singleAscender(): Case {
  const anchor = seat('anchor', 'hanger', 'eye', v(0, -220))
  const body = caver('chest', v(0, 40)), c = chest(v(0, 40)), b = grip(v(0, -80))
  const ledge = terrain('ledge', 'rock', [[-200, 136], [-70, 130], [-50, 142], [-56, 230], [-200, 230]])
  const standing = gear('person', 'rescuer-standing', -100, 62)
  const waist = portOf(standing, 'harness')
  const slackRope = (end: Vec) => rope('slack', [on(anchor, 'eye', v(12, 36)), at(end.x, end.y)], { color, start: 'eight-loop' })
  const passage = [terrain('roof', 'cave', [[-330, -260], [330, -260], [330, -40], [150, -50], [60, -110], [-60, -180], [-330, -190]]), terrain('floor', 'cave', [[-330, -60], [-170, -56], [-60, 10], [40, 90], [140, 130], [330, 134], [330, 220], [-330, 220]])]
  const walker = gear('person', 'rescuer-standing', -70, -32, { scale: 0.62, flip: true }), w = portOf(walker, 'harness')
  const self = seat('basic', 'hand-ascender', 'rope', v(-124, -104), { scale: 0.5, rot: -40 })
  const climber = gear('person', 'rescuer-standing', -24, 60), cw = portOf(climber, 'harness')
  const upper = gear('asc1', 'rope-clamp', 0, 26, { scale: 0.7 }), second = gear('asc2', 'rope-clamp', 0, 66, { scale: 0.7 })
  return tip('single-ascender', 'Caving: moving on rope', 'Using a single ascender?', [
    step('Climbing the rope: two ascenders', [anchor, body, c, b, ...ties(body, b), rope('rope', [on(anchor, 'eye'), at(0, 220)], { color, start: 'eight-loop' }), correct(90, -120), text('t1', 24, -84, 'Hand ascender'), text('t2', 60, 30, 'Chest ascender')], 'One ascender alone is not reliable: the catch can open, mud or ice can keep the cam from gripping, or the carabiner can open. Use two, both connected to the harness.'),
    step('Slack above the chest ascender', [anchor, ledge, standing, seat('croll', 'chest-ascender', 'rope', waist, { scale: 0.7, model: 'petzl-croll-s' }), slackRope(waist), rope('below', [at(waist.x, waist.y), at(-84, 240)], { color }), caution(60, 60)], 'A loop of slack rope between ascender and anchor is the height of a possible fall. Keep it out while you climb.'),
    step('Above the ascender', [anchor, ledge, standing, grip(v(0, 120)), rope('rope', [on(anchor, 'eye'), at(0, 240)], { color, start: 'eight-loop' }), cord('lanyard', [at(waist.x, waist.y, v(-8, 44)), on(grip(v(0, 120)), 'eye')], { color: ORANGE, highlight: true }), caution(60, 60)], 'On a lanyard, you can end up above the ascender. The slack lanyard then allows a free fall.'),
    step('Slack above the hand ascender', [anchor, ledge, standing, grip(v(-40, -20)), slackRope(v(-40, -20)), rope('below', [at(-40, -20), at(-38, 240)], { color }), cord('lanyard', [at(waist.x, waist.y, v(0, 12)), on(grip(v(-40, -20)), 'eye')], { color: ORANGE }), caution(60, 60)], 'The rope above an ascender on a lanyard has to stay tight as well.'),
    step('Along a fixed rope', [...passage, ...[v(-290, -150), v(-260, -150), v(-200, -140)].map((p, i) => seat(`bolt${i}`, 'hanger', 'eye', p, { scale: 0.6 })), walker, self, rope('rope', [at(-290, -150, v(0, 8)), at(-260, -150, v(0, 10)), at(-200, -140), on(self, 'rope'), at(w.x + 10, w.y + 10, v(-8, 8)), at(40, 84), at(160, 126), at(260, 128)], { color }), cord('lanyard', [on(self, 'eye', v(0, 8)), on(walker, 'harness')], { color: ORANGE })], 'With the weight on the feet and little chance of a fall, one ascender is possible. Slide it along and keep slack out of the rope.'),
    step('Self-belayed climbing', [anchor, climber, upper, second, rope('rope', [on(anchor, 'eye'), on(upper, 'rope'), on(second, 'rope'), at(4, 240)], { color, start: 'eight-loop' }), cord('tie1', [on(upper, 'eye', v(-4, 4)), at(cw.x, cw.y)], { color: ORANGE }), cord('tie2', [on(second, 'eye', v(-4, 4)), at(cw.x, cw.y)], { color: ORANGE }), gear('two', 'number', 60, 40, { label: '2' })], 'Here a fall is likely and the hands are busy climbing. Use two ascenders, both connected to the harness.'),
  ], { shows: ['Hand ascender', 'Chest ascender'] })
}

// ---- two people on one progress-capture pulley
function workingLoad(): Case {
  const shaft = [terrain('roof', 'rock', [[-200, -250], [330, -250], [330, -222], [-200, -222]]), terrain('left', 'rock', [[-200, -70], [-120, -70], [-120, 330], [-200, 330]]), terrain('right', 'rock', [[130, -70], [330, -70], [330, 330], [130, 330]])]
  const pulley = seat('pulley', 'pulley-capture', 'eye', v(0, -200))
  const [hangers, back] = [seat('bolt', 'hanger', 'eye', v(0, -200)), seat('belay-bolt', 'hanger', 'eye', v(50, -200))]
  const litter = seat('stretcher', 'stretcher', 'master', v(14, 190))
  const doctor = gear('attendant', 'rescuer-hanging', 88, 262, { scale: 0.9, flip: true })
  const hauler = gear('hauler', 'rescuer-hanging', -60, -84, { scale: 0.8 })
  const belayer = gear('belayer', 'rescuer-standing', 240, -128, { scale: 0.78, flip: true })
  const clip = seat('belay-clip', 'carabiner-lock', 'top', v(50, -200), { scale: 0.8 })
  const common = [...shaft, hangers, pulley, litter, doctor, hauler, cord('attendant-cord', [on(litter, 'master'), on(doctor, 'harness')], { color: ORANGE })]
  return tip('emergency-load', 'Hauling and lowering', 'Working load in emergency situations', [
    step('Second rope and no slack', [...common, back, clip, belayer, rope('main', [on(litter, 'master'), on(pulley, 'wheel'), on(hauler, 'harness')], { color, start: 'eight-loop' }), rope('belay', [on(litter, 'master', v(4, 0)), on(clip, 'bottom', v(0, 10)), on(belayer, 'hand', v(4, 20)), at(264, -76)], { start: 'eight-loop' }), arrow('up', v(-60, 150), v(-60, 80)), text('load', -190, 360, 'PRO TRAXION: 140 kg, one person. Two people: about 200 kg.')], 'The pulley is made for one person, 140 kg. A rescuer and a patient together can exceed 200 kg. Belay both on a second rope and keep the hauling rope tight.'),
    step('Slack rope', [...common, rope('main', [on(litter, 'master', v(26, 0)), at(10, 10, v(-24, 0)), on(pulley, 'wheel'), on(hauler, 'harness')], { color, start: 'eight-loop', highlight: true }), caution(76, 60)], 'With this load, even a small jerk comes close to the force at which the rope tears. Any slack is a possible fall.'),
  ], { shows: ['140 kg', '200 kg'] })
}

// ---- carabiners
/** One small picture of a loading direction, with everything around a centre. */
const DIRECTIONS: Record<string, (p: Vec, n: string) => Item[]> = {
  open: (p, n) => [gear(n, 'carabiner-open', p.x, p.y, { scale: 1.3 }), ...pull(p, n, [[0, -1], [0, 1]])],
  minor: (p, n) => [gear(n, 'carabiner-lock', p.x, p.y, { scale: 1.3, rot: 90 }), ...pull(p, n, [[0, -1], [0, 1]], 24)],
  three: (p, n) => [gear(n, 'carabiner-lock', p.x, p.y, { scale: 1.3 }), ...pull(p, n, [[0, -1], [-0.7, 0.8], [0.7, 0.8]])],
  edge: (p, n) => [terrain(`${n}rock`, 'rock', [[p.x - 60, p.y - 8], [p.x - 14, p.y - 8], [p.x - 2, p.y + 6], [p.x - 6, p.y + 60], [p.x - 60, p.y + 60]]), gear(n, 'carabiner-lock', p.x + 2, p.y - 4, { scale: 1.3, rot: -35 }), arrow(`${n}a`, v(p.x - 26, p.y - 40), v(p.x - 48, p.y - 66)), arrow(`${n}b`, v(p.x + 26, p.y + 36), v(p.x + 26, p.y + 68))],
  wide: (p, n) => [terrain(`${n}strap`, 'rock', [[p.x + 2, p.y + 20], [p.x + 22, p.y + 12], [p.x + 34, p.y + 44], [p.x + 14, p.y + 50]]), gear(n, 'carabiner-lock', p.x, p.y, { scale: 1.3, rot: -12, flip: true }), ...pull(p, n, [[0, -1], [0, 1]])],
  lever: (p, n) => [terrain(`${n}wall`, 'rock', [[p.x - 60, p.y - 50], [p.x - 42, p.y - 50], [p.x - 42, p.y + 50], [p.x - 60, p.y + 50]]), gear(`${n}pin`, 'dot', p.x - 24, p.y - 5, { scale: 2 }), gear(n, 'carabiner-lock', p.x - 4, p.y, { scale: 1.3, rot: 100 }), arrow(`${n}b`, v(p.x + 24, p.y + 24), v(p.x + 24, p.y + 62))],
  squeeze: (p, n) => [gear(n, 'carabiner-lock', p.x, p.y, { scale: 1.3 }), arrow(`${n}a`, v(p.x - 62, p.y), v(p.x - 26, p.y)), arrow(`${n}b`, v(p.x + 62, p.y), v(p.x + 26, p.y))],
  sleeve: (p, n) => [gear(n, 'carabiner-lock', p.x, p.y, { scale: 1.3, flip: true }), ...[[-50, -24, -28, -8], [-56, 0, -28, 0], [-50, 24, -28, 8]].map(([a, b, c, d], i) => arrow(`${n}${i}`, v(p.x + a, p.y + b), v(p.x + c, p.y + d)))],
  bar: (p, n) => [gear(n, 'carabiner-lock', p.x, p.y, { scale: 1.3 }), cord(`${n}bar`, [at(p.x + 14, p.y + 16), at(p.x + 46, p.y - 44)], { color: GREY, weight: 'rope' }), arrow(`${n}a`, v(p.x + 56, p.y - 50), v(p.x + 14, p.y - 60), '', { bend: v(-4, -8) })],
}
function pull(p: Vec, n: string, dirs: [number, number][], from = 42): Item[] {
  return dirs.map(([x, y], i) => arrow(`${n}pull${i}`, v(p.x + x * from, p.y + y * from), v(p.x + x * (from + 30), p.y + y * (from + 30))))
}
const directions = (names: string[], columns = 3): Item[] => names.flatMap((n, i) => DIRECTIONS[n](v((i % columns) * 170, Math.floor(i / columns) * 180), n))
const majorAxis = (): Item[] => [gear('clip', 'carabiner-lock', 0, 0, { scale: 2 }), ...pull(v(0, 0), 'major', [[0, -1], [0, 1]], 62), correct(80, -60)]
const warned = (names: string[], columns = 3): Item[] => [...directions(names, columns), caution((Math.min(columns, names.length) - 1) * 170 + 84, (Math.ceil(names.length / columns) - 1) * 180 + 70)]

/** Carabiners side by side, each holding the same thing. */
function choices(list: [label: string, kind: string, model?: string][], hold: (clip: Gear, i: number) => Item[]): Item[] {
  const wide = (label: string) => Math.max(...label.split('\n').map((l) => l.length)) * 9
  const gap = Math.max(110, ...list.map(([label]) => wide(label) + 24))
  return list.flatMap(([label, kind, model], i) => {
    const eye = v(i * gap, 0)
    const c = seat(`clip${i}`, kind, 'top', eye, { scale: 1.3, ...(model && { model }) })
    return [seat(`bolt${i}`, 'hanger', 'eye', eye, { scale: 1.1 }), c, ...hold(c, i), text(`name${i}`, eye.x - wide(label) * 0.46, 204, label)]
  })
}
const knotted = (c: Gear, i: number) => [rope(`rope${i}`, [on(c, 'bottom'), at(c.x, 180)], { start: 'eight-loop' })]

function carabinerBasics(): Case {
  return tip('carabiner-basics', 'Caving: choosing carabiners', 'Carabiner basics', [
    step('Along the major axis', majorAxis(), 'A carabiner is made to be loaded along its length, with the gate closed and the sleeve locked. Only this strength value applies in use.'),
    step('Other ways of loading', warned(['open', 'minor', 'three', 'edge', 'wide', 'lever', 'squeeze', 'sleeve', 'bar']), 'Gate open, across, in three directions, over an edge, with a wide item, as a lever, squeezed, pressed on the sleeve, and with something levering on the gate: a carabiner is weaker in each case or can open.'),
    step('Easy to open or hard to open', [...choices([['Quick link\ntightened with a tool', 'maillon'], ['Screw sleeve', 'carabiner-lock'], ['No lock', 'carabiner']], () => []).map((i) => (i.type === 'text' ? { ...i, y: 100 } : i)), arrow('scale', v(0, 152), v(400, 152)), text('more', 150, 178, 'Easier to open')], 'A locked quick link hardly ever opens by accident but is slow to use. Quick operation also adds to safety. Choose the balance for each use.'),
  ], { shows: ['Quick link', 'Easier to open'] })
}
function ropeToAnchor(): Case {
  const [a, b] = [v(-40, -30), v(70, -110)]
  const knot = gear('knot', 'double-eight', 10, 170)
  const clips = [a, b].map((p, i) => seat(`clip${i}`, 'carabiner-lock', 'top', p, { rot: aim(p, v(10, 150)), scale: 1.2 }))
  const bolts = [a, b].map((p, i) => seat(`bolt${i}`, 'hanger', 'eye', p))
  /** The sleeve closes towards the nose. With the nose down, gravity holds it closed. */
  const held = (x: number, noseUp: boolean): Item[] => {
    const c = seat(`clip${x}`, 'carabiner-lock', noseUp ? 'bottom' : 'top', v(x, 0), { scale: 1.5, rot: noseUp ? 180 : 0 })
    return [seat(`bolt${x}`, 'hanger', 'eye', v(x, 0)), c, rope(`rope${x}`, [on(c, noseUp ? 'top' : 'bottom'), at(x, 200)], { start: 'eight-loop' })]
  }
  return tip('carabiners-for-anchors', 'Caving: choosing carabiners', 'Choice of carabiners for attaching the rope to the anchor', [
    step('Rope on two anchors', [...bolts, ...clips, knot, ...clips.map((c, i) => rope(`ear${i}`, [on(knot, `leg${i + 1}`, v(4, 0)), on(c, 'bottom', v(-4, 0)), on(knot, `leg${i + 1}`)])), rope('down', [on(knot, 'line1'), at(13, 320)]), rope('in', leave(knot, 'line2', v(-110, 256)))], 'These carabiners stay in place for a long time and are hard to watch. Several items often hang in them, and some anchors are reached with one hand only.'),
    step('Main risks', warned(['open', 'minor', 'three', 'edge', 'lever', 'squeeze']), 'Gate open, loaded across, in three directions, over an edge, as a lever, or squeezed against the rock.'),
    step('Light: aluminium, screw sleeve', choices([['OK', 'carabiner-lock', 'petzl-ok-screw'], ['WILLIAM', 'carabiner-pear', 'petzl-william-screw'], ['ATTACHE', 'carabiner-pear', 'petzl-attache'], ["Am'D", 'carabiner-d', 'petzl-amd-screw'], ['SPIRIT', 'carabiner-d']], knotted), 'A screw sleeve is locked once, at the end, and works with one hand. Choose the shape for what is attached.'),
    step('Robust: steel, screw sleeve', choices([['OXAN', 'carabiner-lock', 'petzl-oxan-screw'], ['VULCAN', 'carabiner-d', 'petzl-vulcan-screw']], knotted), 'Steel stands up to heavy systems and frequent use.'),
    step('Sleeve and vibration', [...held(0, true), gear('shake', 'caution', -76, 30, { scale: 1.4 }), arrow('undo', v(-42, 22), v(-42, 64)), ...held(150, false), gear('ok', 'correct', 206, 30, { scale: 1.3 })], 'Vibration can unscrew a sleeve. Turn the carabiner so that gravity closes the sleeve instead of opening it.'),
  ], { shows: ['WILLIAM', 'VULCAN'], simplified: 'The SPIRIT with a screw sleeve is drawn as a general D shape.' })
}
function hauling(): Case {
  const pulleyOn = (c: Gear, i: number) => { const p = seat(`pulley${i}`, 'pulley', 'eye', portOf(c, 'bottom'), { scale: 1.1 }); return [p, rope(`rope${i}`, [at(p.x - 16, 178), on(p, 'wheel'), at(p.x + 16, 178)])] }
  const two = (x: number, good: boolean): Item[] => {
    const c = seat(`clip${x}`, 'carabiner-pear', 'top', v(x, 0), { scale: 2 })
    // The spine is on the left of the symbol, the gate on the right.
    const [heavy, light] = good ? [-15, 17] : [17, -15]
    const y = portOf(c, 'bottom').y
    const p = seat(`pulley${x}`, 'pulley', 'eye', v(x + heavy, y))
    const load = seat(`heavy${x}`, 'load', 'eye', v(p.x, 300), { scale: 1.5 }), small = seat(`light${x}`, 'load', 'eye', v(x + light * 2.4, 250), { scale: 0.9 })
    return [c, p, load, small, rope(`main${x}`, [on(load, 'eye'), on(p, 'wheel'), at(p.x + 14, 210)], { color }), rope(`second${x}`, [at(x + light, y), on(small, 'eye')], { start: 'eight-loop' }), gear(`mark${x}`, good ? 'correct' : 'caution', x + 66, 20, { scale: 1.4 })]
  }
  return tip('carabiners-for-hauling', 'Caving: choosing carabiners', 'Choice of carabiners for hauling systems and pulley attachment', [
    step('Pulley in line', choices([['OK', 'carabiner-lock', 'petzl-ok-screw']], pulleyOn), 'Hauling needs good pulleys that hang exactly in line with the load.'),
    step('Main risks', warned(['open', 'minor', 'three', 'wide', 'sleeve']), 'Gate open, loaded across, in three directions, held off by a wide item, or pressed on the sleeve.'),
    step('In line or roomy', choices([['OK: in line', 'carabiner-lock', 'petzl-ok-screw'], ['WILLIAM: roomy', 'carabiner-pear', 'petzl-william-screw'], ['ATTACHE: roomy', 'carabiner-pear', 'petzl-attache']], pulleyOn), 'A symmetrical carabiner keeps wide pulleys in line. A pear-shaped one has room for several items.'),
    step('Heavier load on the spine', [...two(0, false), ...two(190, true)], 'With several items in one carabiner, the heavier load goes on the spine side and the lighter one on the gate side.'),
  ], { shows: ['OK', 'WILLIAM: roomy'] })
}
function lanyardEnd(): Case {
  const lanyard = (c: Gear, i: number) => [cord(`lanyard${i}`, [on(c, 'bottom'), at(c.x, 180)], { color: ORANGE, weight: 'rope', start: 'eight-loop' })]
  return tip('carabiners-for-lanyards', 'Caving: choosing carabiners', 'Choice of lanyard end carabiner for a rock climbing or via ferrata lanyard', [
    step('End of the lanyard', choices([["Am'D", 'carabiner-d', 'petzl-amd-triact']], lanyard), 'This carabiner moves from anchor to anchor all the time. It has to be quick to clip and fit anchors of many sizes.'),
    step('Main risks', warned(['open', 'minor', 'edge', 'lever', 'squeeze']), 'Gate open, loaded across, over an edge, as a lever, or squeezed against the rock.'),
    step('Caving and climbing', choices([["Am'D\nTWIST-LOCK", 'carabiner-d', 'petzl-amd-triact'], ["Am'D TWIST-LOCK\n+ TANGA", 'carabiner-d', 'petzl-amd-triact'], ['SPIRIT SCREW-LOCK\n+ STRING', 'carabiner-d']], lanyard), 'A twist sleeve is a good balance of speed and security. A screw sleeve is more reliable in mud, sand and ice, but must not be forgotten. TANGA and STRING hold the carabiner in position.'),
    step('Via ferrata', choices([['VERTIGO WIRE-LOCK\n+ STRING', 'carabiner-pear'], ['SCORPIO EASHOOK', 'carabiner-pear']], lanyard), 'On a cable the carabiner needs a wide opening and a quick double-action lock. One of the two arms always stays clipped in.'),
  ], { shows: ['TWIST-LOCK', 'SCORPIO EASHOOK'], simplified: 'The SPIRIT with a screw sleeve is drawn as a general D shape. Our symbols show neither the positioning accessories nor the special via ferrata locks.' })
}
function dangerousLoading(): Case {
  const big = (kind = 'carabiner-lock', over: Partial<Gear> = {}) => seat('clip', kind, 'top', v(0, 0), { scale: 2, ...over })
  const anchor = seat('bolt', 'hanger', 'eye', v(0, 0), { scale: 1.2 })
  const load = (c: Gear, y = 210) => rope('rope', [on(c, 'bottom'), at(portOf(c, 'bottom').x, y)], { start: 'eight-loop' })
  const open = big('carabiner-open'), over = big('carabiner-lock', { rot: -35 }), pear = big('carabiner-pear')
  const turned = gear('clip', 'carabiner-lock', 0, 60, { scale: 2, rot: 90 })
  const three = gear('clip', 'carabiner-lock', 0, 40, { scale: 2 })
  const lever = gear('clip', 'carabiner-lock', 14, 12, { scale: 2, rot: -70 })
  const sleeve = big('carabiner-lock'), rub = big('carabiner-lock')
  return tip('dangerous-loading', 'Caving: choosing carabiners', 'Examples of dangerous carabiner loading', [
    step('Gate open', [anchor, open, load(open), caution(80, 40), text('kn', 60, 90, '30 %', { bold: true })], 'Something caught in the gate, or rock, rope or gear pressing on it, can open it. An open carabiner holds about 30 % of its strength, for example 7 kN instead of 27 kN.'),
    step('Across the minor axis', [cord('sling', [at(0, -110), at(0, 41)], { weight: 'rope', end: 'eight-loop' }), turned, rope('rope', [at(0, 79), at(0, 230)], { start: 'eight-loop' }), caution(90, 10), text('kn', 80, 60, '35 %', { bold: true })], 'The carabiner has turned on its side. It holds about 35 % of its strength, for example 8 kN instead of 27 kN.'),
    step('Several directions', [three, rope('up', [at(0, -120), at(0, -7)], { end: 'eight-loop' }), rope('left', [at(-9, 85), at(-100, 190)], { start: 'eight-loop' }), rope('right', [at(9, 85), at(100, 190)], { start: 'eight-loop' }), caution(80, 20)], 'Three loads pull at the same time. How much strength is lost depends on the angles between them.'),
    step('Over an edge', [terrain('edge', 'rock', [[-120, 24], [0, 20], [18, 36], [10, 220], [-120, 220]]), anchor, over, load(over), caution(110, 20), text('kn', 100, 70, '30 %', { bold: true })], 'The edge bends the carabiner. It holds about 30 % of its strength, for example 6 kN instead of 23 kN. Where exactly the edge lies makes a great difference.'),
    step('Load on the gate side', [anchor, pear, rope('rope', [at(18, 92), at(18, 220)], { start: 'eight-loop' }), caution(90, 30), text('kn', 80, 80, '30 %', { bold: true })], 'A carabiner is strongest with the load close to the spine. On the gate side, a pear-shaped one holds about 30 %, for example 7 kN instead of 27 kN.'),
    step('As a lever', [terrain('wall', 'rock', [[-110, -80], [-36, -76], [-40, 120], [-110, 120]]), seat('bolt', 'hanger', 'eye', v(-24, -2), { scale: 1.2 }), lever, rope('rope', [on(lever, 'bottom'), at(portOf(lever, 'bottom').x, 200)], { start: 'eight-loop' }), caution(100, -30)], 'The carabiner stands off the anchor and is bent. It can hold less than 30 % of its strength, and the anchor can be damaged too.'),
    step('Pressure on the sleeve', [terrain('wall', 'rock', [[28, -80], [110, -80], [110, 220], [34, 220]]), anchor, sleeve, load(sleeve), arrow('press', v(86, 47), v(36, 47)), caution(-70, 40), text('kn', -96, 90, '1 kN', { bold: true })], 'The sleeve is the weakest part. The European standards ask for 1 kN against pressure from outside, a force that is easily reached.'),
    step('Rubbing on the sleeve', [anchor, rub, load(rub), rope('moving', [at(36, -90), at(32, 160)], { color }), arrow('up', v(62, 90), v(62, 10)), caution(-70, 40)], 'A rope or the rock rubbing along the sleeve can unscrew it and open the gate.'),
  ], { shows: ['30 %', '35 %', '1 kN'] })
}

export const CAVING: Case[] = [
  frictionHitches(), knots(), rebelayDown(), shortDown(), equipping(), tyingOff(), singleAscender(),
  carabinerBasics(), ropeToAnchor(), hauling(), lanyardEnd(), dangerousLoading(), rebelayUp(), workingLoad(),
]
