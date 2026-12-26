import { spineOf } from '../model/bars'
import { barHalf, gearPorts, linkPoint } from '../model/geometry'
import type { Design, Gear, Item } from '../model/types'
import { at, cord, design, gear, on, portOf, rope, seat, slung, step, terrain, text, under, v } from '../cases/kit'

/*
 * Every kind of connector, and every kind of gear with an eye, clipped together. A connector lies with a `bar` port on
 * the port in the eye; two connectors are linked with `linked`.
 */

const BLUE = '#2196d3', ORANGE = '#f0932b'
/** A row of figures side by side, each with its name below. */
function row(gap: number, low: number, cells: [name: string, draw: (x: number, id: string) => Item[]][], ceiling: number | null = -62): Item[] {
  const x = (i: number) => (i - (cells.length - 1) / 2) * gap, half = (cells.length * gap) / 2 + 6
  return [
    ...(ceiling !== null ? [terrain('roof', 'rock', [[-half, ceiling], [half, ceiling], [half - 3, -14], [half * 0.4, -7], [-half * 0.3, -11], [-half + 4, -15]])] : []),
    ...cells.flatMap(([name, draw], i) => [...draw(x(i), `${i}`), ...name.split('\n').map((t, n) => text(`name${i}-${n}`, x(i) - t.length * 2.7, low + n * 13, t, { size: 10, bold: true }))]),
  ]
}
const bolt = (x: number, id: string, y = 0) => seat(`bolt${id}`, 'hanger', 'eye', v(x, y))
/** A connector whose upper end is linked into the lower end of another one. */
function linked(id: string, kind: string, upper: Gear): Gear {
  const g = gear(id, kind, 0, 0), top = gearPorts(g).find((p) => p.id === 'top')!, low = gearPorts(upper).find((p) => p.id === 'bottom')!
  const to = linkPoint(upper, low, barHalf(g, top))
  return { ...g, x: to.x - top.x, y: to.y - top.y }
}
/** Gear that hangs by its eye from a connector on a bolt. */
function hangs(x: number, id: string, kind: string, connector = 'carabiner-lock', port = 'eye', over: Partial<Gear> = {}): [bolt: Gear, clip: Gear, g: Gear] {
  const clip = seat(`clip${id}`, connector, 'top', v(x, 0))
  return [bolt(x, id), clip, seat(`gear${id}`, kind, port, portOf(clip, 'bottom'), over)]
}
/** A connector that hangs in an eye. */
const holds = (g: Gear, id: string, port = 'eye', connector = 'carabiner-lock') => seat(`hold${id}`, connector, 'top', portOf(g, port))

function connectors(): Design {
  const one = (kind: string) => (x: number, id: string): Item[] => {
    const clip = seat(`clip${id}`, kind, 'top', v(x, 0))
    return [bolt(x, id), clip, rope(`rope${id}`, [on(clip, 'bottom'), at(x, 150)], { start: 'eight-loop', color: BLUE })]
  }
  return design('Types of connectors', [
    step('Carabiners', row(76, 172, [['Snap gate', one('carabiner')], ['Oval', one('carabiner-lock')], ['D-shaped', one('carabiner-d')], ['Pear-shaped', one('carabiner-pear')], ['Via ferrata', one('carabiner-ferrata')], ['Braking', one('carabiner-braking')]]), 'Each carabiner goes through the eye of a bolt hanger, and a rope is tied to its other end.\nAn oval centres the load, a D-shape brings it close to the spine, and a pear gives room for a hitch. The braking carabiner has a second opening for the braking strand.'),
    step('Maillons, swivel and chain', row(92, 190, [
      ['Maillon', one('maillon')],
      ['Semicircular\nmaillon', one('maillon-half')],
      ['Swivel', (x, id) => { const [b, c, s] = hangs(x, id, 'swivel', 'carabiner-lock', 'top'); return [b, c, s, holds(s, id, 'bottom')] }],
      ['Carabiner\nin carabiner', (x, id) => { const clip = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)); return [bolt(x, id), clip, linked(`next${id}`, 'carabiner-d', clip)] }],
      ['Gate open', (x, id) => [bolt(x, id), seat(`clip${id}`, 'carabiner-open', 'top', v(x, 0))]],
    ]), 'A maillon is closed with a nut. The semicircular one takes pulls from three sides, as in the middle of a harness. A swivel between two carabiners lets the load turn without twisting the rope. Carabiners go through each other like the links of a chain.'),
  ])
}

function anchors(): Design {
  const placed = (kind: string, port: string, y: number, connector: string, rot = 0) => (x: number, id: string): Item[] => { const g = seat(`gear${id}`, kind, port, v(x, y), { rot }); return [g, holds(g, id, port, connector)] }
  /** A natural anchor with a sling round it, and a connector `low` below its middle. */
  const round = (kind: string, low: number) => (x: number, id: string): Item[] => { const g = gear(`gear${id}`, kind, x, 0), clip = seat(`hold${id}`, 'carabiner-lock', 'top', v(x, low)); return [g, clip, slung(`sling${id}`, clip, g)] }
  const plate = (kind: string, ports: string[]) => (x: number, id: string): Item[] => { const [b, c, g] = hangs(x, id, kind, 'carabiner-lock', 'top'); return [b, c, g, ...ports.map((q, n) => holds(g, `${id}-${n}`, q, n % 2 ? 'carabiner-d' : 'carabiner-lock'))] }
  /** In a hole in a wall, whose face is at the symbol's x = 0. */
  const inWall = (kind: string, ex?: number, ey = 0) => (x: number, id: string): Item[] => {
    const g = gear(`gear${id}`, kind, x + 16, 0)
    return [terrain(`wall${id}`, 'rock', [[x - 52, -52], [x + 16, -52], [x + 16, 76], [x - 48, 76]]), g, ...(ex === undefined ? [] : [seat(`hold${id}`, 'carabiner-lock', 'top', v(x + 16 + ex, ey))])]
  }
  /** A hanger whose bolt is in a self-drilling anchor. */
  const onSleeve = (kind: string) => (x: number, id: string): Item[] => {
    const all = inWall('self-drilling-anchor')(x, id), g = seat(`plate${id}`, kind, 'bolt', portOf(all[1] as Gear, 'thread'))
    return [...all, g, holds(g, id, 'eye', 'carabiner-lock')]
  }
  /** Between two sides of rock, `half` away from the middle at the top. */
  const inCrack = (kind: string, half: number) => (x: number, id: string): Item[] => {
    const g = gear(`gear${id}`, kind, x, 0), low = kind === 'nut' ? half - 5 : half
    return [terrain(`left${id}`, 'rock', [[x - 48, -56], [x - half - 2, -56], [x - low, -8], [x - low - 2, 10], [x - 46, 12]]), terrain(`right${id}`, 'rock', [[x + 48, -56], [x + half + 2, -56], [x + low, -8], [x + low + 2, 10], [x + 46, 12]]), g, holds(g, id, 'eye', 'carabiner')]
  }
  return design('Anchors with a carabiner', [
    step('Bolts', row(76, 74, [['Hanger', placed('hanger', 'eye', 0, 'carabiner')], ['With a ring', placed('ring-bolt', 'eye', 0, 'carabiner-lock')], ['Glue-in ring', placed('glue-in', 'eye', 0, 'carabiner-lock')], ['Glue-in, from\nthe side', placed('glue-in-side', 'eye', 0, 'carabiner-d')]], -92), 'The carabiner goes through the eye: one side of it lies in front of the rim and the other side behind it.'),
    step('Bolts in a wall, from the side', row(130, 96, [['Expansion bolt', inWall('expansion-bolt-side', 14, 13)], ['Self-drilling\nanchor', inWall('self-drilling-anchor')], ['Removable bolt', inWall('removable-bolt', 18, 0)], ['Glue-in with\ndrop eye', inWall('glue-in-drop', 22.5, 16)]], null), 'The nut pulls the cone of an expansion bolt into its clip, which presses against the hole. A self-drilling anchor is driven onto its cone, and takes the bolt of a hanger. A removable bolt is wedged by its pull and comes out again with its trigger. A glue-in anchor is held by resin along its rough shank.'),
    step('Hangers on a self-drilling anchor', row(130, 96, [['Angled', onSleeve('hanger-angled-side')], ['Twisted', onSleeve('hanger-twisted-side')], ['With a ring', onSleeve('hanger-ring-side')]], null), 'The bolt of the hanger is screwed into the sleeve, whose end the cone has spread.'),
    step('Slings round rock', row(120, 128, [['Rock spike', round('rock-spike', 52)], ['Rock thread', round('rock-thread', 52)], ['Stalagmite', round('stalagmite', 52)], ['Boulder', round('boulder', 62)]], null), 'A sling lies round a spike, a stalagmite or a boulder, or goes through the rock behind a column. The carabiner hangs in the sling.'),
    step('In a crack', row(110, 96, [['Nut', inCrack('nut', 9)], ['Camming device', inCrack('cam', 17)]], null), 'A nut is wedged where the crack gets narrower. The lobes of a camming device press against both sides when it is pulled.'),
    step('Ice and tripod', row(140, 110, [['Ice screw', placed('ice-screw', 'eye', 0, 'carabiner', 90)], ['Tripod', placed('tripod', 'head', -66, 'carabiner-lock')]], null), 'An ice screw and the head of a tripod have an eye of their own.'),
    step('Round a tree', (() => {
      const tall = gear('tall', 'tree-tall', 0, 0), low = gear('low', 'tree', 170, 0)
      const high = seat('high-clip', 'carabiner-lock', 'top', v(46, -62)), clip = seat('low-clip', 'carabiner-lock', 'top', v(216, 40), { rot: -84 })
      return [terrain('ground', 'rock', [[-150, 57], [250, 57], [250, 84], [-150, 84]]), tall, low, high, clip,
        slung('high-sling', high, tall, 'high'), slung('low-sling', clip, low, 'trunk'),
        rope('tied', [on(tall, 'middle'), at(-140, -8)], { start: 'bowline', color: BLUE }), rope('round', [at(-140, 48), on(tall, 'trunk'), at(110, 48)], { color: '#4caf50' })]
    })(), 'Rope goes round the trunk: a sling with a carabiner in it, a rope tied round it with a bowline, or a rope led past it. The tall tree takes rope at three heights.'),
    step('On a tube', (() => {
      const hook = gear('hook', 'scaffold-hook', 0, 0)
      return [gear('tube', 'dot', 0, -37, { scale: 2.4 }), hook, holds(hook, 'one', 'eye', 'carabiner-lock')]
    })(), 'The scaffold hook opens wide enough for a tube, seen here from its end, or for the rung of a ladder.'),
    step('Rigging plates', row(176, 156, [['4 holes', plate('rigging-plate', ['left', 'right'])], ['8 holes', plate('rigging-plate-8', ['left-2', 'mid', 'right-2'])], ['12 holes', plate('rigging-plate-12', ['left-3', 'left', 'right', 'right-3'])]]), 'A plate hangs from its main hole. Everything else gets a hole of its own.'),
  ])
}

function pulleys(): Design {
  const over = (kind: string, connector: string, extra: (g: Gear, x: number, id: string) => Item[] = () => []) => (x: number, id: string): Item[] => {
    const all = hangs(x, id, kind, connector), wheel = kind === 'pulley-double' ? 'outer' : 'wheel'
    return [...all, rope(`rope${id}`, [at(x - 17, 190), on(all[2], wheel), at(x + 17, 190)], { color: BLUE }), ...extra(all[2], x, id)]
  }
  return design('Pulleys and trolleys on a carabiner', [
    step('Hanging from an anchor', row(100, 212, [['Pulley', over('pulley', 'carabiner-lock')], ['Double pulley', over('pulley-double', 'carabiner-d', (g, x, id) => [rope(`second${id}`, [at(x - 8, 190), on(g, 'inner'), at(x + 8, 190)], { color: ORANGE })])], ['Progress capture', over('pulley-capture', 'carabiner-pear')]]), 'The pulley hangs from the carabiner by its eye. The double pulley has two wheels side by side, each with a rope of its own.'),
    step('Riding on a line', (() => {
      const car = gear('trolley', 'trolley', 0, 0), hold = holds(car, 'one', 'eye', 'carabiner-lock')
      return [car, hold, seat('load', 'load', 'eye', portOf(hold, 'bottom')), rope('line', [at(-150, -12), on(car, 'left'), on(car, 'right'), at(150, -12)])]
    })(), 'The wheels of the trolley run on top of the line. The load hangs from the eye below them.'),
    step('Ropes to both sides', (() => {
      const car = gear('trolley', 'trolley', 0, 0), hold = holds(car, 'one', 'eye', 'carabiner-lock')
      const side = (s: 1 | -1, name: string) => {
        const bolt = seat(`${name}-bolt`, 'hanger', 'eye', v(210 * s, -26)), clip = seat(`${name}-clip`, 'carabiner-lock', 'top', v(210 * s, -26), { rot: 82 * s, scale: 0.8 })
        const pull = seat(`${name}-pull`, 'carabiner-lock', 'top', portOf(car, `eye-${name}`), { rot: -72 * s, scale: 0.8 })
        return { bolt, clip, items: [bolt, clip, pull, rope(`${name}-rope`, [on(pull, 'bottom'), at(210 * s, 74)], { start: 'eight-loop', color: BLUE })] }
      }
      const [left, right] = [side(-1, 'left'), side(1, 'right')]
      return [car, hold, seat('load', 'load', 'eye', portOf(hold, 'bottom')), ...left.items, ...right.items,
        rope('line', [on(left.clip, 'bottom'), on(car, 'left'), on(car, 'right'), on(right.clip, 'bottom')], { start: 'eight-loop', end: 'eight-loop' })]
    })(), 'The lower opening has room for three carabiners: the load hangs in the middle, and the ropes that pull the trolley to either side lie in the corners.'),
    step('Control rope at the upper hole', (() => {
      const [high, low, top] = [v(-210, -74), v(210, 50), v(-210, -134)], slope = (Math.atan2(low.y - high.y, low.x - high.x) * 180) / Math.PI
      const car = gear('trolley', 'trolley', 10, 2, { rot: slope }), hold = seat('one', 'carabiner-lock', 'top', portOf(car, 'eye'))
      const back = seat('back', 'carabiner-lock', 'bottom', portOf(car, 'top'), { rot: -58, scale: 0.8 })
      const bolts = [seat('line-bolt', 'hanger', 'eye', high), seat('far-bolt', 'hanger', 'eye', low), seat('control-bolt', 'hanger', 'eye', top)]
      const [a, b, c] = [seat('line-clip', 'carabiner-lock', 'top', high, { rot: slope - 90, scale: 0.8 }), seat('far-clip', 'carabiner-lock', 'top', low, { rot: slope + 90, scale: 0.8 }), seat('control-clip', 'carabiner-lock', 'top', top, { rot: slope - 80, scale: 0.8 })]
      return [...bolts, a, b, c, car, hold, back, seat('load', 'load', 'eye', portOf(hold, 'bottom')),
        rope('line', [on(a, 'bottom'), on(car, 'left'), on(car, 'right'), on(b, 'bottom')], { start: 'eight-loop', end: 'eight-loop' }),
        rope('control', [on(back, 'top'), on(c, 'bottom')], { start: 'eight-loop', end: 'eight-loop', color: BLUE })]
    })(), 'On a sloping line, a control rope holds the trolley back. It is clipped into the upper hole, between the wheels, and stays clear of the load.'),
  ])
}

function devices(): Design {
  const threaded = (kind: string, port: string | string[], connector: string) => (x: number, id: string): Item[] => {
    const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), g = gear(`gear${id}`, kind, x, 172)
    return [bolt(x, id), top, g, holds(g, id, 'eye', connector), rope(`rope${id}`, [on(top, 'bottom'), ...[port].flat().map((p) => on(g, p)), at(x + 36, 290)], { start: 'eight-loop', color: BLUE })]
  }
  const abseiling = (kind: string, ...ports: string[]) => (x: number, id: string): Item[] => {
    const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), person = gear(`person${id}`, 'rescuer-hanging', x - 10, 262)
    // Smaller than elsewhere, so that the device fits the person.
    const link = seat(`hold${id}`, 'carabiner-pear', 'bottom', portOf(person, 'harness'), { scale: 0.45 }), g = seat(`gear${id}`, kind, 'eye', portOf(link, 'top'), { scale: 0.6 })
    return [bolt(x, id), top, person, link, g, rope(`rope${id}`, [on(top, 'bottom'), ...ports.map((port) => on(g, port)), at(x + 48, 360)], { start: 'eight-loop', color: BLUE })]
  }
  return design('Descenders on a carabiner', [
    step('Descenders', row(84, 142, [
      ['Self-braking', (x, id) => hangs(x, id, 'descender')], ['Bobbin', (x, id) => hangs(x, id, 'bobbin', 'carabiner-d', 'eye', { rot: 180 })],
      ['Figure-eight', (x, id) => hangs(x, id, 'figure-eight', 'carabiner-pear', 'eye', { rot: 180 })], ['Belay plate', (x, id) => hangs(x, id, 'belay-plate', 'carabiner-pear', 'eye', { rot: 180 })],
    ]), 'The carabiner goes through the eye of each device. It connects the device to an anchor, or to the harness of the person who goes down the rope.'),
    step('With horns, and assisted braking', row(130, 314, [['With horns', threaded('figure-eight-horns', 'ring', 'carabiner-pear')], ['Assisted braking', (x, id) => {
      const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), g = gear(`gear${id}`, 'assisted-braking', x, 172)
      return [bolt(x, id), top, g, holds(g, id, 'eye', 'carabiner-pear'), rope(`rope${id}`, [on(top, 'bottom'), on(g, 'cam'), at(x - 40, 240), at(x - 42, 290)], { start: 'eight-loop', color: BLUE })]
    }]]), 'The horns keep the rope from sliding up over the large ring, and hold it when the device is tied off. In the assisted-braking device a cam pinches the rope when it is pulled fast.'),
    step('Radeberger Haken', row(170, 366, [['Rope runs', (x, id) => {
      const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), g = gear(`gear${id}`, 'radeberger-haken', x + 13, 190)
      return [bolt(x, id), top, g, seat(`left${id}`, 'carabiner-d', 'top', portOf(g, 'left'), { rot: 10, flip: true }), seat(`right${id}`, 'carabiner-d', 'top', portOf(g, 'right'), { rot: -10 }), rope(`rope${id}`, [on(top, 'bottom'), on(g, 'rope'), at(x + 68, 340)], { start: 'eight-loop', color: BLUE })]
    }], ['Rope tied off', (x, id) => {
      const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), g = gear(`gear${id}`, 'radeberger-haken', x + 13, 190)
      return [bolt(x, id), top, g, holds(g, id, 'eye', 'carabiner-d'), rope(`rope${id}`, [on(top, 'bottom'), on(g, 'locked'), at(x + 68, 340)], { start: 'eight-loop', color: BLUE })]
    }]]), 'The rope comes through the window from behind, goes round the neck and through the window again, and then round the arm with the brake horns. More turns round the arm brake more, until they hold the rope. The horns are on the right, and the uppermost eye stays free.'),
    step('Rope in the device', row(130, 314, [['Figure-eight', threaded('figure-eight', 'ring', 'carabiner-pear')], ['Belay plate', threaded('belay-plate', 'slot', 'carabiner-pear')]]), 'Figure-eight: a loop of rope goes through the large ring and over the small one, so that it lies round the neck.\nBelay plate: a loop of rope goes through the slot, and the carabiner goes through the loop and the wire of the plate.\nThe brake strand leaves over the edge of the device.'),
    step('Going down a rope', row(150, 384, [['Figure-eight', abseiling('figure-eight', 'ring')], ['Belay plate', abseiling('belay-plate', 'slot')]]), 'The carabiner connects the device to the harness. The hand on the brake strand below the device controls the speed.'),
    step('Going down with a bobbin', row(150, 384, [['Bobbin', abseiling('bobbin', 'lower', 'upper')], ['Self-braking', abseiling('bobbin-braking', 'lower', 'upper')]]), 'The rope goes under the lower pulley and over the upper one. The self-braking bobbin has a handle: when it is let go, a cam presses the rope against the upper pulley.'),
    step('Bobbin tied off', row(140, 334, [['Through the carabiner', threaded('bobbin-tied', ['lower', 'upper'], 'carabiner-lock')], ['Round the spur', threaded('bobbin-braking-tied', ['lower', 'upper'], 'carabiner-braking')]]), 'Tied off, a bobbin holds without a hand on the rope.\nWith an ordinary carabiner: a loop of the brake strand goes through the carabiner, up behind the device and over it, and is pulled tight.\nWith a braking carabiner: the brake strand goes across the front, round the spur and up behind the device, twice.'),
  ])
}

function plates(): Design {
  /** The connector that lies across both slots of a plate, by its long side: its gate is away from what the plate is clipped to. */
  const lock = (g: Gear, id: string, connector: string, turn = 90): Gear => {
    const c = gear(`lock${id}`, connector, 0, 0, { rot: g.rot + turn, scale: g.scale }), side = spineOf(c)!, to = portOf(g, 'lock')
    return { ...c, x: to.x - side.x, y: to.y - side.y }
  }
  const second = (id: string, g: Gear, slot: 'left' | 'right', x: number, to: number, color: string) => rope(`rope${id}`, [at(x, 236), on(g, slot), at(x + to, 206)], { color })
  const anchored = (kind: string, ropes: 1 | 2) => (x: number, id: string): Item[] => {
    const all = hangs(x, id, kind), g = all[2]
    return [...all, lock(g, id, 'carabiner-lock'), second(id, g, 'right', portOf(g, 'right').x, 44, BLUE), ...(ropes > 1 ? [second(`${id}b`, g, 'left', portOf(g, 'left').x, -44, ORANGE)] : [])]
  }
  const rigging = (x: number, id: string): Item[] => {
    const all = hangs(x, id, 'belay-rigging-plate')
    return [...all, ...([['low-left', 35], ['low', 0], ['low-right', -35]] as const).map(([q, rot], n) => seat(`hold${id}-${n}`, 'carabiner-lock', 'top', portOf(all[2], q), { rot }))]
  }
  const lowering = (x: number, id: string): Item[] => {
    const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), g = gear(`gear${id}`, 'belay-rigging-plate', x, 168)
    return [bolt(x, id), top, g, holds(g, id, 'low', 'carabiner-pear'), lock(g, id, 'carabiner-lock', 270), rope(`rope${id}`, [on(top, 'bottom'), on(g, 'right'), at(x + 56, 250)], { start: 'eight-loop', color: BLUE })]
  }
  return design('Belaying with a plate at the anchor', [
    step('Guide mode', row(150, 262, [['One rope', anchored('guide-plate', 1)], ['Two ropes', anchored('guide-plate', 2)]]), 'The plate hangs from the anchor by its large eye. A loop of rope goes through the slot, and a carabiner behind the plate goes through the loop.\nThe loaded strand lies over the brake strand and presses on it.'),
    step('Belay and rigging plate', row(150, 262, [['One rope', anchored('belay-rigging-plate', 1)], ['Two ropes', anchored('belay-rigging-plate', 2)]]), 'The strands run behind the plate, and the carabiner lies across the slots in front of it. The loaded strand goes in above the brake strand.'),
    step('Other uses of this plate', row(150, 292, [['Distributing loads', rigging], ['Going down a rope', lowering]]), 'As a rigging plate it hangs from its wide eye, and up to three connectors go into the holes below.\nFor going down a rope it is connected to the harness by its lower hole.'),
  ])
}

function grabs(): Design {
  /** A rope from a bolt down through a rope grab, which holds a connector. */
  const onRope = (kind: string, connector: string, to: number, over: Partial<Gear> = {}) => (x: number, id: string): Item[] => {
    const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), g = gear(`gear${id}`, kind, x, 158, over)
    return [bolt(x, id), top, g, holds(g, id, 'eye', connector), rope(`rope${id}`, [on(top, 'bottom'), under(on(g, 'rope')), at(x + to, 262)], { start: 'eight-loop', color: BLUE })]
  }
  const climbing = (): Item[] => {
    const top = seat('top', 'carabiner-lock', 'top', v(0, 0)), person = gear('person', 'rescuer-hanging', -14, 306)
    // Smaller than elsewhere, so that the devices fit the person.
    const link = seat('link', 'maillon-half', 'bottom', portOf(person, 'harness'), { scale: 0.5 }), chest = seat('chest', 'chest-ascender', 'eye', portOf(link, 'top'), { scale: 0.6 })
    const line = portOf(chest, 'rope').x, hand = seat('hand', 'hand-ascender', 'rope', v(line, 158), { scale: 0.8 }), clip = seat('hold', 'carabiner', 'top', portOf(hand, 'eye'), { scale: 0.6 }), foot = seat('foot', 'foot-ascender', 'rope', v(line, 349), { scale: 0.6 })
    return [
      terrain('roof', 'rock', [[-110, -62], [110, -62], [106, -14], [44, -7], [-36, -11], [-106, -15]]), bolt(0, ''), top, person, link, chest, hand, clip, foot,
      rope('main', [on(top, 'bottom'), under(on(hand, 'rope')), under(on(chest, 'rope')), under(on(foot, 'rope')), at(line, 410)], { start: 'eight-loop', color: BLUE }),
      cord('lanyard', [on(clip, 'bottom'), at(40, 268, v(0, 26)), on(person, 'harness')], { color: ORANGE }),
      text('hand-name', 34, 170, 'Hand ascender', { size: 11, bold: true }), text('chest-name', 54, 290, 'Chest ascender', { size: 11, bold: true }), text('foot-name', 40, 366, 'Foot ascender', { size: 11, bold: true }),
    ]
  }
  const backedUp = (): Item[] => {
    const clips = [-24, 62].map((x, n) => seat(`top${n}`, 'carabiner-lock', 'top', v(x, 0))), person = gear('person', 'rescuer-hanging', -34, 306)
    const link = seat('link', 'maillon-half', 'bottom', portOf(person, 'harness'), { scale: 0.5 }), device = seat('device', 'descender', 'eye', portOf(link, 'top'), { rot: 180, scale: 0.7 })
    const grab = seat('grab', 'lever-grab', 'rope', v(62, 214), { flip: true, scale: 0.9 }), clip = seat('hold', 'carabiner-lock', 'top', portOf(grab, 'eye'), { scale: 0.6 })
    return [
      terrain('roof', 'rock', [[-110, -62], [130, -62], [126, -14], [54, -7], [-36, -11], [-106, -15]]), bolt(-24, '0'), bolt(62, '1'), ...clips, person, link, device, grab, clip,
      rope('main', [on(clips[0], 'bottom'), on(device, 'cam'), at(-70, 330), at(-72, 410)], { start: 'eight-loop', color: BLUE }),
      rope('second', [on(clips[1], 'bottom'), under(on(grab, 'rope')), at(62, 410)], { start: 'eight-loop', color: '#d4252a', load: { end: 0 } }),
      cord('lanyard', [on(clip, 'bottom'), at(24, 296), on(person, 'chest')], { color: ORANGE }),
      text('main-name', -100, 120, 'Main rope', { size: 11, bold: true }), text('second-name', 74, 120, 'Second rope', { size: 11, bold: true }), text('grab-name', 78, 218, 'Rope grab', { size: 11, bold: true }),
    ]
  }
  return design('Rope grabs', [
    step('Devices', row(96, 286, [['Hand ascender', onRope('hand-ascender', 'carabiner', -6)], ['Chest ascender', onRope('chest-ascender', 'maillon', -5)], ['Rope clamp', onRope('rope-clamp', 'carabiner-lock', 0)], ['With a lever', onRope('lever-grab', 'carabiner-lock', 0)]]), 'Each device sits on the rope, and a connector in its eye takes the load.'),
    step('Friction hitches', row(110, 286, [['Prusik', onRope('friction-hitch', 'carabiner-lock', 0, { color: ORANGE })], ['Autoblock', onRope('autoblock', 'carabiner-lock', 0, { color: ORANGE })]]), 'A loop of thinner cord wound round the rope does the work of a device. The carabiner goes through the ends of the loop.'),
    step('Going up a rope', climbing(), 'The chest ascender is linked to the harness with a semicircular maillon. The foot ascender sits on one boot, so that the leg pushes along the rope. The hand ascender is pushed up the rope above it, and a lanyard connects the carabiner in its eye to the harness.'),
    step('Backed up on a second rope', backedUp(), 'The person goes down on the main rope. The rope grab with a lever runs along on the second rope. A pull on its ring clamps the rope, so it takes the load if the main rope is lost.'),
  ])
}

function loads(): Design {
  const hung = (kind: string, port: string, connector: string) => (x: number, id: string): Item[] => hangs(x, id, kind, connector, port)
  const worn = (kind: string, ports: [string, string][]) => (x: number, id: string): Item[] => { const g = gear(`gear${id}`, kind, x, 60); return [g, ...ports.map(([q, c], n) => seat(`hold${id}-${n}`, c, 'bottom', portOf(g, q)))] }
  const lying = (kind: string, clips: [port: string, connector: string, end: 'top' | 'bottom', rot: number][], y = 0) => (x: number, id: string): Item[] => { const g = gear(`gear${id}`, kind, x, y); return [g, ...clips.map(([q, c, end, rot], n) => seat(`hold${id}-${n}`, c, end, portOf(g, q), { rot }))] }
  const together = (): Item[] => {
    const top = seat('top', 'carabiner-lock', 'top', v(0, 0)), device = gear('device', 'descender', 0, 168, { rot: 180, scale: 0.9 }), clip = seat('clip', 'carabiner-pear', 'top', portOf(device, 'eye'))
    const rescuer = gear('rescuer', 'rescuer-hanging', -50, 324), patient = gear('patient', 'patient-triangle', 44, 352, { flip: true }), sling = { weight: 'tape', color: ORANGE, start: 'sewn-loop', end: 'sewn-loop' } as const
    return [
      terrain('roof', 'rock', [[-110, -62], [110, -62], [106, -14], [44, -7], [-36, -11], [-106, -15]]), bolt(0, ''), top, device, clip, rescuer, patient,
      rope('main', [on(top, 'bottom'), on(device, 'cam'), at(-92, 250), at(-96, 420)], { start: 'eight-loop', color: BLUE }),
      rope('to-rescuer', [on(clip, 'bottom'), on(rescuer, 'harness')], { ...sling, color: '#d4252a' }), rope('to-patient', [on(clip, 'bottom'), on(patient, 'eye')], sling),
      text('patient-name', 74, 300, 'Patient', { size: 11, bold: true }), text('rescuer-name', -150, 300, 'Rescuer', { size: 11, bold: true }),
    ]
  }
  const onLine = (): Item[] => {
    const litter = gear('litter', 'stretcher-tyrolean', 0, 150)
    const side = (n: string, port: string): Item[] => { const c = seat(`clip-${n}`, 'carabiner-lock', 'bottom', portOf(litter, port)); return [seat(`wheel-${n}`, 'pulley', 'eye', portOf(c, 'top'), { rot: 180 }), c] }
    const all = [...side('head', 'hanger-head'), ...side('foot', 'hanger-foot')], wheels = all.filter((i): i is Gear => i.type === 'gear' && i.kind === 'pulley'), y = portOf(wheels[0], 'wheel').y - 6
    const end = (n: string, s: 1 | -1): Item[] => [terrain(`wall-${n}`, 'rock', [[s * 272, y - 70], [s * 340, y - 74], [s * 344, y + 190], [s * 278, y + 186]]), seat(`bolt-${n}`, 'hanger', 'eye', v(s * 268, y), { rot: s * 90 }), seat(`end-${n}`, 'carabiner-lock', 'top', v(s * 268, y), { rot: s * 90 })]
    const left = end('left', -1), right = end('right', 1)
    return [...left, ...right, ...all, litter, rope('line', [on(left[2] as Gear, 'bottom'), on(wheels[0], 'wheel'), on(wheels[1], 'wheel'), on(right[2] as Gear, 'bottom')], { start: 'eight-loop', end: 'eight-loop' })]
  }
  const coiled = (): Item[] => {
    const [b0, c0, spare] = hangs(-110, '0', 'rope-coil', 'carabiner', 'eye', { color: '#3a9d5d' }), [b1, c1, rest] = hangs(58, '1', 'rope-coil', 'carabiner', 'eye', { flip: true, color: ORANGE })
    const top = seat('top', 'carabiner-lock', 'top', v(0, 0)), pile = gear('pile', 'rope-coil-ground', 100, 236, { color: BLUE }), second = seat('second', 'carabiner-lock', 'top', v(130, 0))
    return [
      terrain('roof', 'rock', [[-160, -62], [170, -62], [166, -14], [80, -7], [-46, -11], [-156, -15]]), terrain('floor', 'rock', [[-160, 256], [180, 256], [178, 290], [-158, 290]]),
      b0, c0, spare, b1, c1, rest, bolt(0, '2'), top, pile,
      rope('short', [on(top, 'bottom'), at(16, 92), on(rest, 'line')], { start: 'eight-loop', color: ORANGE }),
      rope('long', [on(second, 'bottom'), at(146, 160), on(pile, 'line')], { start: 'eight-loop', color: BLUE }), second, bolt(130, '3'),
      ...[[-130, 'On its own'], [-28, 'Rest at the anchor'], [68, 'Rest on the ground']].map(([x, t], n) => text(`name${n}`, x as number, 278, t as string, { size: 10, bold: true })),
    ]
  }
  const bagged = (): Item[] => {
    const [b0, c0, hung] = hangs(-70, '0', 'bag', 'carabiner', 'eye'), first = seat('first', 'carabiner-lock', 'top', v(-120, 0)), second = seat('second', 'carabiner-lock', 'top', v(60, 0)), stood = gear('stood', 'bag', 84, 227)
    return [
      terrain('roof', 'rock', [[-160, -62], [130, -62], [126, -14], [40, -7], [-46, -11], [-156, -15]]), terrain('floor', 'rock', [[-160, 256], [140, 256], [138, 290], [-158, 290]]),
      b0, c0, hung, bolt(-120, '1'), first, bolt(60, '2'), second, stood,
      rope('short', [on(first, 'bottom'), at(-102, 128), on(hung, 'mouth')], { start: 'eight-loop', color: ORANGE }),
      rope('long', [on(second, 'bottom'), on(stood, 'mouth')], { start: 'eight-loop', color: BLUE }),
      ...[[-126, 'Hung at the anchor'], [44, 'On the ground']].map(([x, t], n) => text(`name${n}`, x as number, 278, t as string, { size: 10, bold: true })),
    ]
  }
  return design('People and loads on a carabiner', [
    step('Harnesses', row(120, 152, [['Standing', worn('rescuer-standing', [['harness', 'carabiner-lock']])], ['Hauling', worn('rescuer-hauling', [['harness', 'carabiner']])], ['On rope, hips', worn('rescuer-hanging', [['harness', 'maillon']])], ['On rope, chest', worn('rescuer-hanging', [['chest', 'carabiner-d']])]], null), 'A carabiner is clipped into the ring of the harness, at the hips or at the chest.'),
    step('Stretchers', [
      ...row(230, 60, [['With a bridle', lying('stretcher', [['master', 'carabiner-pear', 'bottom', 0]])], ['Without a bridle', lying('stretcher-plain', [['head', 'carabiner-lock', 'bottom', -90], ['side', 'carabiner', 'bottom', 0], ['foot', 'carabiner-lock', 'bottom', 90]])]], null),
      ...row(230, 350, [['Upright', lying('stretcher-vertical', [['head', 'carabiner-lock', 'bottom', 0]], 236)], ['Inclined', lying('stretcher-inclined', [['master', 'carabiner-d', 'bottom', 0]], 258)]], null).map((i) => ({ ...i, id: `low-${i.id}` })),
    ], 'A bridle brings its legs together in one ring. A stretcher without one has rings at both ends and at the side.'),
    step('Patients', row(140, 128, [['Rescue triangle', hung('patient-triangle', 'eye', 'carabiner-lock')], ['Rescue sling', hung('patient-sling', 'eye', 'carabiner-lock')], ['Rescue bag', hung('rescue-bag', 'master', 'carabiner-pear')]]).map((i) => (i.type === 'text' ? { ...i, y: i.y + 100 } : i)), 'The triangle is a seat of cloth, closed in front of the chest. The sling lies under the arms. In the bag the patient lies, and its straps meet in one ring.'),
    step('Rescuer and patient on one rope', together(), 'Both hang from the carabiner of the descender, each on their own lanyard. The descender carries the weight of two people.'),
    step('Stretcher on a line', onLine(), 'Each hanger is linked to a pulley of its own, so the stretcher hangs level between the anchors of the line.'),
    step('From above, and on snow', [
      ...row(310, 60, [['Lashed patient', lying('stretcher-top', [['head', 'carabiner-lock', 'bottom', -90], ['foot', 'carabiner', 'bottom', 90]])], ['Rescue sled', lying('sled', [['head', 'carabiner-lock', 'bottom', -90], ['foot', 'carabiner', 'bottom', 90]])]], null),
      ...row(190, 170, [['Spineboard', lying('spineboard', [], 120)], ['Scoop stretcher', lying('scoop-stretcher', [], 120)], ['Vacuum mattress', lying('vacuum-mattress', [], 120)]], null).map((i) => ({ ...i, id: `low-${i.id}` })),
    ], 'The lashing runs across the patient from side to side of the stretcher.'),
    step('Pulka', row(300, 60, [['With handles', lying('pulka', [['foot', 'carabiner-lock', 'top', 0]])], ['With drawbar', lying('pulka-drawbar', [['tow', 'carabiner-lock', 'bottom', 90]])]], null), 'The handles are for work on foot or on skis, and the brake claws are always at the back. The drawbar goes to a snowmobile.'),
    step('Sitting, lying and crawling', row(170, 60, [['Sitting', lying('person-sitting', [['harness', 'carabiner-lock', 'bottom', 60]])], ['Lying', lying('person-lying', [['harness', 'carabiner-lock', 'bottom', 0]])], ['Crawling', lying('person-crawling', [['harness', 'carabiner-lock', 'bottom', 0]])]], null), 'Each has a ring at the harness to clip into.'),
    step('Under a helicopter', (() => {
      const machine = gear('helicopter', 'helicopter', 0, 0), top = holds(machine, 'top', 'hook'), person = gear('person', 'rescuer-hanging', -10, 330), low = seat('low', 'carabiner-lock', 'bottom', portOf(person, 'harness'))
      return [machine, top, seat('spare', 'carabiner', 'top', portOf(machine, 'winch'), { scale: 0.7 }), person, low, rope('line', [on(top, 'bottom'), on(low, 'top')], { start: 'eight-loop', end: 'eight-loop', color: BLUE }), gear('pad', 'landing-site', 150, 340)]
    })(), 'A fixed rope hangs from the hook below the cabin, and the cable of a winch from the one beside the door.'),
    step('Load and bag', row(90, 124, [['Load', hung('load', 'eye', 'carabiner-lock')], ['Rope bag', hung('bag', 'eye', 'carabiner')]]), 'A bag hangs by its handle, a load by its ring.'),
    step('Coiled rope', coiled(), 'A butterfly coil hangs by the bight through its fold. A rope that is longer than needed ends in a coil, which hangs beside the anchor or lies on the ground.'),
    step('Rope in a bag', bagged(), 'Spare rope runs into a bag, which hangs beside the anchor by its handle or stands on the ground.'),
  ])
}

function slings(): Design {
  const tape = (id: string, nodes: Parameters<typeof rope>[1], over: Parameters<typeof rope>[2] = {}) => rope(id, nodes, { weight: 'tape', color: ORANGE, ...over })
  const sewn = { start: 'sewn-loop', end: 'sewn-loop' } as const
  const name = (id: string, x: number, y: number, t: string) => text(id, x, y, t, { size: 11, bold: true })
  const single = (x: number, id: string): Item[] => {
    const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), low = gear(`low${id}`, 'carabiner-lock', x, 172)
    return [bolt(x, id), top, low, tape(`sling${id}`, [on(top, 'bottom'), on(low, 'top'), on(top, 'bottom')])]
  }
  const quickdraw = (x: number, id: string): Item[] => {
    const top = seat(`clip${id}`, 'carabiner', 'top', v(x, 0)), g = seat(`gear${id}`, 'quickdraw-sling', 'top', portOf(top, 'bottom')), low = holds(g, id, 'bottom', 'carabiner')
    return [bolt(x, id), top, g, low, rope(`rope${id}`, [at(x - 14, 196), on(low, 'bottom'), at(x + 14, 196)], { color: BLUE })]
  }
  const eyes = (x: number, id: string): Item[] => {
    const top = seat(`clip${id}`, 'carabiner-lock', 'top', v(x, 0)), low = gear(`low${id}`, 'carabiner-lock', x, 172)
    return [bolt(x, id), top, low, tape(`sling${id}`, [on(top, 'bottom'), on(low, 'top')], sewn)]
  }
  /** A person between two bolts, with room for lanyards from the harness. */
  const wall = (person: Gear): Item[] => [terrain('roof', 'rock', [[-140, -62], [140, -62], [136, -14], [54, -7], [-46, -11], [-136, -15]]), person]
  const twoLengths = (): Item[] => {
    const person = gear('person', 'rescuer-hanging', -10, 196), short = seat('short-clip', 'carabiner-lock', 'top', v(40, 0)), long = gear('long-clip', 'carabiner', 92, 92, { rot: 24 })
    return [...wall(person), bolt(40, '0'), short, long,
      tape('short', [on(short, 'bottom'), on(person, 'harness')], { ...sewn, color: '#d4252a' }), tape('long', [on(long, 'bottom'), at(66, 226), on(person, 'harness')], sewn),
      name('short-name', -36, 104, 'Short'), name('long-name', 84, 176, 'Long')]
  }
  const adjustable = (): Item[] => {
    const person = gear('person', 'rescuer-hanging', -10, 236), clip = seat('clip', 'carabiner-lock', 'top', v(40, 0)), device = seat('device', 'lanyard-adjuster', 'eye', portOf(clip, 'bottom'), { rot: 270 })
    return [...wall(person), bolt(40, '0'), clip, device,
      rope('lanyard', [on(person, 'harness'), under(on(device, 'rope')), at(66, 130), at(70, 200)], { start: 'sewn-loop', end: 'barrel-stopper', color: BLUE }),
      name('device-name', 72, 86, 'Lanyard adjuster')]
  }
  const forked = (): Item[] => {
    const person = gear('person', 'rescuer-hanging', 0, 236), left = seat('left', 'carabiner-lock', 'top', v(-64, 0)), right = seat('right', 'carabiner-lock', 'top', v(64, 0))
    return [...wall(person), bolt(-64, '0'), bolt(64, '1'), left, right,
      tape('one', [on(left, 'bottom'), on(person, 'harness')], sewn), tape('two', [on(right, 'bottom'), on(person, 'harness')], sewn)]
  }
  const step2 = (): Item[] => {
    const top = seat('top', 'carabiner-lock', 'top', v(0, 0)), hand = seat('hand', 'hand-ascender', 'rope', v(0, 120)), clip = seat('hold', 'carabiner-lock', 'top', portOf(hand, 'eye'), { scale: 0.8 }), foot = gear('foot', 'foot-loop', portOf(clip, 'bottom').x, 364), link = seat('link', 'maillon', 'bottom', portOf(foot, 'eye'), { scale: 0.6 })
    return [...wall(foot), bolt(0, ''), top, hand, clip, link, cord('cord', [on(clip, 'bottom'), on(link, 'top')], { start: 'eight-loop', end: 'eight-loop', color: ORANGE }),
      rope('main', [on(top, 'bottom'), under(on(hand, 'rope')), at(0, 420)], { start: 'eight-loop', color: BLUE }), name('foot-name', 40, 372, 'Foot loop'), name('hand-name', 34, 140, 'Hand ascender')]
  }
  const edge = (): Item[] => [
    terrain('ground', 'rock', [[-150, 0], [-50, 0], [6, 58], [2, 150], [10, 230], [-150, 230]]),
    rope('main', [at(-140, -8), at(-46, -8), at(15, 56), at(17, 226)], { color: BLUE }), gear('cover', 'rope-protector', -15.5, 24, { rot: -43.6 }),
    name('cover-name', 24, 20, 'Rope protector'),
  ]
  return design('Slings, lanyards and rope protection', [
    step('Slings', row(90, 226, [['Sewn sling', single], ['Quickdraw', quickdraw], ['With sewn eyes', eyes]]), 'Webbing is flat and closed with a seam. A quickdraw is a short sling between two carabiners, here with the rope running through the lower one.'),
    step('Two lengths', twoLengths(), 'Both lanyards are linked to the harness. The person hangs from the short one, and the long one is free to clip the next anchor.'),
    step('Adjustable', adjustable(), 'The rope of the lanyard runs through the adjuster, which holds it under load. A stopper knot at the end keeps the rope from running out.'),
    step('To two anchors', forked(), 'One lanyard goes to each anchor, so the person stays connected while one of them is moved.'),
    step('Foot loop', step2(), 'The foot loop hangs from the hand ascender. Its length decides how far each step goes.'),
    step('Rope protector', edge(), 'The protector is closed round the rope where it would rub on rock.'),
  ])
}

function tools(): Design {
  const placed = (kind: string) => (x: number, id: string): Item[] => [gear(`tool${id}`, kind, x, 0)]
  return design('Tools and equipment on site', [
    step('Setting anchors', row(120, 66, [['Hammer', placed('hammer')], ['Wedge', placed('wedge')], ['Setting tool', placed('bolt-setter')], ['Drill', placed('drill')]], null), 'The setting tool holds a self-drilling anchor while it is hammered into the rock and turned.'),
    step('In the cave', [
      ...row(150, 60, [['Telephone', placed('telephone')], ['Cable reel', placed('cable-reel')], ['Heated shelter', placed('heated-shelter')]], null),
      cord('wire', [on(gear('tool0', 'telephone', 0, 0), 'line'), at(-96, 34), on(gear('tool1', 'cable-reel', 0, 0), 'line')], { color: '#4caf50' }),
    ], 'The telephone hangs on a wire that is laid out from the reel. In the shelter a patient is kept warm.'),
  ])
}

export const GEAR_EXAMPLES: { id: string; design: Design }[] = [
  { id: 'connectors', design: connectors() },
  { id: 'anchors', design: anchors() },
  { id: 'pulleys', design: pulleys() },
  { id: 'devices', design: devices() },
  { id: 'plates', design: plates() },
  { id: 'rope-grabs', design: grabs() },
  { id: 'slings', design: slings() },
  { id: 'loads', design: loads() },
  { id: 'tools', design: tools() },
]
