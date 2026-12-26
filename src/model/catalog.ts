import type { DeviceWay } from './reeve'
import { bobbinTiedOff } from './tied-off'
import { CARABINERS, type CarabinerKind } from './carabiners'
import { END_TIED, KNOTS, LOOPS, SHARING, TIED, withLoops, type P3, type Tied } from './knots'
import type { RopeEnd } from './types'
import type { Vec } from './types'

export type Category = 'Anchors' | 'Connectors' | 'Knots' | 'Pulleys' | 'Descenders' | 'Rope grabs' | 'People & loads' | 'Site & tools' | 'Marks'
export type Discipline = 'mountain' | 'cave'

export interface Port extends Vec {
  id: string
  /** Ports with a radius are round, like a sheave or a carabiner bar: rope passing through bends around them. */
  r?: number
  /** The bar of a connector. It also clips into other gear, which a sheave does not. */
  bar?: true
  /** The middle of a hitch: it goes onto the bar of a connector, and no rope is attached to it. */
  hitch?: true
  /** The mouth of a sleeve in the rock, or the bolt that is screwed into it: they go onto each other, and take nothing else. */
  screw?: true
  /** Something that stands upright and that rope is led or tied round, such as the trunk of a tree or a boulder; `r` reaches to the middle of the rope beside it. Connectors go into the sling. */
  post?: true
  /** An eye that connectors are clipped into: the radius of its opening. */
  hole?: number
  /** The eye is in the back part of a symbol whose body is a front part. */
  behind?: true
  /** Where the connector that holds the rope lies across a device: over it, or behind it. It takes nothing else. */
  lock?: 'over' | 'behind'
  /** The opening of a bag: rope ends in it, and nothing is clipped into it. */
  mouth?: true
  /** The way a strand leaves here. A rope that is attached goes on in this direction. */
  lead?: Vec
}

export interface GearType {
  kind: string
  name: string
  category: Category
  /** Omitted when the symbol belongs to both libraries. */
  only?: Discipline
  /** Bounding box in symbol coordinates: left, top, right, bottom. */
  box: [number, number, number, number]
  ports: Port[]
  /** Made of rope: the user picks its colour. */
  rope?: true
  /** Kept for the drawings that use it, and no longer offered. */
  old?: true
  /** The symbol this is another form of, with the same ports: a placed item can change between them, and drawings from before may name that one for a product of this one. */
  formOf?: string
  /** Its name in the equipment list, where this is the same thing in another state. */
  listed?: string
  /** The one way of a rope through it, whichever of these ports it is attached to. */
  way?: DeviceWay
  /** Searched in addition to the name. */
  also?: string
}

const p = (id: string, x: number, y: number, r?: number): Port => (r ? { id, x, y, r } : { id, x, y })
/** Where rope goes round a trunk or a rock. */
const post = (id: string, y: number, r: number, x = 0): Port => ({ id, x, y, r, post: true })
const eye = (id: string, x: number, y: number, hole = 4): Port => ({ id, x, y, hole })
/** Where a strand of a tied knot begins or ends. */
const tip = (id: string, s: P3[], at: 0 | -1): Port => {
  const [x, y] = s.at(at)!, [bx, by] = s.at(at ? -5 : 4)!
  const l = Math.hypot(x - bx, y - by)
  return { id, x, y, lead: { x: (x - bx) / l, y: (y - by) / l } }
}
const around = (t: Tied): GearType['box'] => {
  const [xs, ys] = [0, 1].map((c) => t.strands.flat().map((q) => q[c]))
  return [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4]
}
const { 'double-eight': double, 'double-eight-loops': doubleLoops, 'flat-overhand': flat, 'bowline-bight': twoLoops, butterfly, 'clove-hitch': clove, 'munter-hitch': munter, 'double-munter': doubleMunter, 'munter-tied-off': tiedOff, 'munter-mule-overhand': muleOverhand, 'girth-hitch': girth, halterbund, 'eight-three-loops': threeLoops, 'eight-bend-loop': loopedBend, 'load-sharing-knot': sharing, 'friction-hitch': prusik, autoblock } = TIED
/** Where the two legs of a friction hitch meet. */
const legsOf = (t: Tied): Port => { const [a, b] = [t.strands[0][0], t.strands[0][9]]; return p('eye', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 2) }
/** Where a hitch goes round its bar. */
const onBar: Port = { id: 'bar', x: 0, y: 0, hitch: true }
/** The ports in the loops of a knot. */
const eyesIn = (t: Tied): Port[] => t.loops.map((l) => p(l.id, l.at.x, l.at.y))
const sharingTop = around(sharing)[1]
/** Box and ports of a carabiner, from its frame. */
const body = (kind: CarabinerKind): Pick<GearType, 'box' | 'ports'> => ({ box: CARABINERS[kind].box, ports: CARABINERS[kind].ports })
/** The bolt of a hanger seen from the side, where it leaves the rock. */
const bolt: Port = { id: 'bolt', x: 0, y: 0, screw: true }
const bar = (id: string, y: number, r: number): Port => ({ id, x: 0, y, r, bar: true })

/** Bobbins: each also comes tied off, for letting go with both hands. */
const BOBBINS: GearType[] = [
  { kind: 'bobbin', name: 'Bobbin descender', category: 'Descenders', only: 'cave', box: [-11, -52, 12, 35], ports: [p('upper', 0, -32, 9), p('lower', 0, -10, 9), eye('eye', 0, 26)], also: 'abseil rappel' },
  { kind: 'bobbin-braking', name: 'Self-braking bobbin descender', category: 'Descenders', only: 'cave', formOf: 'bobbin', box: [-26, -52, 12, 35], ports: [p('upper', 0, -32, 9), p('lower', 0, -10, 9), eye('eye', 0, 26)], also: 'abseil rappel handle cam' },
]
/** Spacing of a rigging plate's holes. */
export const PLATE_PITCH = 21
/**
 * The holes of a rigging plate: a row of `upper` (the middle one is the main hole, `top`) above a row of `lower`. Named
 * from the middle outwards, so a larger plate has the ports of a smaller one: `top`, `top-left`, `top-right-2`; `mid`,
 * `left`, `right-3`.
 */
export function plateHoles(upper: number, lower: number): Port[] {
  const row = (n: number, y: number, middle: string, side: (s: string) => string) => Array.from({ length: n }, (_, i) => {
    const k = i - (n - 1) / 2, far = Math.abs(k)
    return eye(k === 0 ? middle : side(`${k < 0 ? 'left' : 'right'}${far > 1 ? `-${far}` : ''}`), k * PLATE_PITCH, y, 4.6)
  })
  return [...row(upper, -12, 'top', (s) => `top-${s}`), ...row(lower, 11, 'mid', (s) => s)]
}

/**
 * The stretcher with its bridle, tilted head up by `angle` degrees: the bridle's short leg goes to the head end, the long
 * one to the side of the litter towards the foot, and the master point hangs above the middle.
 */
export const INCLINED = (() => {
  const angle = 50, a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  const turn = (x: number, y: number) => ({ x: Math.round((x * c - y * s) * 10) / 10, y: Math.round((x * s + y * c) * 10) / 10 })
  const master = { x: 0, y: -96 }
  const corners = [turn(-84, -18), turn(84, -18), turn(84, 20), turn(-84, 20), master]
  const box: GearType['box'] = [Math.floor(Math.min(...corners.map((q) => q.x))), master.y - 6, Math.ceil(Math.max(...corners.map((q) => q.x))), Math.ceil(Math.max(...corners.map((q) => q.y)))]
  return { angle, master, headLeg: turn(-62, -12), footLeg: turn(40, -12), head: turn(-76, 2), foot: turn(76, 2), box }
})()

export const CATALOG: GearType[] = [
  { kind: 'hanger', name: 'Bolt hanger', category: 'Anchors', box: [-14, -22, 14, 22], ports: [eye('eye', 0, 12, 4.6)], also: 'plate anchor' },
  { kind: 'glue-in', name: 'Glue-in ring', category: 'Anchors', box: [-12, -24, 12, 22], ports: [eye('eye', 0, 12, 5.5)], also: 'bolt resin' },
  { kind: 'glue-in-side', name: 'Glue-in anchor, side view', category: 'Anchors', box: [-13, -62, 13, 25], ports: [eye('eye', 0, 12, 6)], also: 'bolt resin shank' },
  { kind: 'glue-in-drop', name: 'Glue-in anchor with drop eye, side view', category: 'Anchors', box: [-56, -5, 37, 29], ports: [eye('eye', 22.5, 16, 4.4)], also: 'bolt resin bent bar shank' },
  { kind: 'ring-bolt', name: 'Bolt with fixed ring', category: 'Anchors', box: [-14, -16, 14, 25], ports: [eye('eye', 0, 11, 6.5)], also: 'abseil lower-off' },
  { kind: 'expansion-bolt-side', name: 'Expansion bolt and hanger, side view', category: 'Anchors', box: [-56, -17, 27, 26], ports: [eye('eye', 14, 13, 4.6)], also: 'wedge anchor stud angled' },
  { kind: 'self-drilling-anchor', name: 'Self-drilling anchor with cone, side view', category: 'Anchors', box: [-60, -11, 4, 11], ports: [{ id: 'thread', x: 0, y: 0, screw: true }], also: 'spit sleeve hand drilled' },
  { kind: 'hanger-angled-side', name: 'Angled hanger with bolt, side view', category: 'Anchors', box: [-24, -14, 27, 30], ports: [eye('eye', 14, 17, 4.6), bolt], also: 'spit plate bent' },
  { kind: 'hanger-twisted-side', name: 'Twisted hanger with bolt, side view', category: 'Anchors', box: [-24, -14, 22, 37], ports: [eye('eye', 11, 25, 4.6), bolt], also: 'spit plate' },
  { kind: 'hanger-ring-side', name: 'Ring hanger with bolt, side view', category: 'Anchors', box: [-24, -21, 32, 21], ports: [eye('eye', 15, 10.4, 4.4), bolt], also: 'spit d-ring bent bar' },
  { kind: 'removable-bolt', name: 'Removable bolt, side view', category: 'Anchors', box: [-56, -13, 30, 13], ports: [eye('eye', 18, 0, 5.4)], also: 'reusable temporary' },
  { kind: 'rigging-plate', name: 'Rigging plate, 4 holes', category: 'Anchors', box: [-32, -22, 32, 22], ports: plateHoles(1, 3), also: 'small' },
  { kind: 'rigging-plate-8', name: 'Rigging plate, 8 holes', category: 'Anchors', box: [-53, -22, 53, 22], ports: plateHoles(3, 5), also: 'medium' },
  { kind: 'rigging-plate-12', name: 'Rigging plate, 12 holes', category: 'Anchors', box: [-74, -22, 74, 22], ports: plateHoles(5, 7), also: 'large' },
  { kind: 'boulder', name: 'Boulder', category: 'Anchors', box: [-42, -30, 42, 28], ports: [post('sling', 7, 42, -1)], also: 'natural anchor rock' },
  { kind: 'tree', name: 'Tree', category: 'Anchors', only: 'mountain', box: [-38, -84, 38, 60], ports: [post('trunk', 36, 11.5)], also: 'natural anchor' },
  { kind: 'tree-tall', name: 'Tall tree', category: 'Anchors', only: 'mountain', box: [-52, -258, 52, 60], ports: [post('trunk', 34, 14), post('middle', -32, 13), post('high', -98, 12)], listed: 'Tree', also: 'natural anchor high' },
  { kind: 'rock-spike', name: 'Rock spike', category: 'Anchors', box: [-37, -45, 37, 26], ports: [post('sling', -5, 15.5, -1)], also: 'natural anchor horn flake sling' },
  { kind: 'rock-thread', name: 'Rock thread', category: 'Anchors', box: [-41, -33, 41, 25], ports: [post('sling', -4, 15.5)], also: 'natural anchor hole column hourglass sling' },
  { kind: 'stalagmite', name: 'Stalagmite', category: 'Anchors', only: 'cave', box: [-29, -66, 29, 22], ports: [post('sling', -2, 15)], also: 'natural anchor dripstone flowstone sling' },
  { kind: 'nut', name: 'Nut', category: 'Anchors', box: [-12, -33, 12, 31], ports: [eye('eye', 0, 21, 4)], also: 'chock wedge wire clean protection' },
  { kind: 'cam', name: 'Camming device', category: 'Anchors', box: [-20, -33, 20, 31], ports: [eye('eye', 0, 21, 4.6)], also: 'spring loaded crack clean protection' },
  { kind: 'scaffold-hook', name: 'Scaffold hook', category: 'Anchors', box: [-24, -52, 24, 38], ports: [eye('eye', 0, 29, 5)], also: 'rebar ladder rung tube large connector' },
  { kind: 'ice-screw', name: 'Ice screw', category: 'Anchors', only: 'mountain', box: [-12, -24, 12, 34], ports: [eye('eye', 0, -14)] },
  { kind: 'tripod', name: 'Tripod', category: 'Anchors', box: [-72, -92, 72, 84], ports: [eye('head', 0, -76)] },

  { kind: 'carabiner', name: 'Carabiner', category: 'Connectors', ...body('carabiner'), also: 'non-locking snap' },
  { kind: 'carabiner-open', name: 'Carabiner, gate open', category: 'Connectors', ...body('carabiner-open') },
  { kind: 'carabiner-lock', name: 'Locking carabiner', category: 'Connectors', ...body('carabiner-lock'), also: 'screwgate oval' },
  { kind: 'maillon', name: 'Maillon', category: 'Connectors', box: [-13, -23, 13, 23], ports: [bar('top', -20, 5.5), bar('bottom', 20, 5.5)], also: 'quick link' },
  { kind: 'maillon-half', name: 'Semicircular maillon', category: 'Connectors', box: [-22, -17, 22, 18], ports: [bar('top', -13, 5.5), bar('bottom', 13, 5.5)], also: 'quick link half round d harness central' },
  { kind: 'swivel', name: 'Swivel', category: 'Connectors', box: [-11, -25, 11, 25], ports: [eye('top', 0, -16, 5), eye('bottom', 0, 16, 5)] },
  { kind: 'quickdraw-sling', name: 'Quickdraw sling', category: 'Connectors', box: [-8, -31, 8, 31], ports: [eye('top', 0, -23, 5), eye('bottom', 0, 23, 5)], also: 'express dogbone webbing sewn short' },
  { kind: 'carabiner-pear', name: 'Pear-shaped locking carabiner', category: 'Connectors', ...body('carabiner-pear'), also: 'screwgate hms' },
  { kind: 'carabiner-d', name: 'D-shaped locking carabiner', category: 'Connectors', ...body('carabiner-d'), also: 'screwgate asymmetric' },
  { kind: 'carabiner-ferrata', name: 'Via ferrata carabiner', category: 'Connectors', only: 'mountain', ...body('carabiner-ferrata'), also: 'klettersteig cable palm large automatic' },
  { kind: 'carabiner-braking', name: 'Braking carabiner', category: 'Connectors', only: 'cave', ...body('carabiner-braking'), also: 'friction spur' },

  { kind: 'load-sharing-knot', name: 'Load-sharing knot', category: 'Knots', rope: true, box: around(sharing), ports: [p('eye', 0, SHARING.eye), ...[1, 2, 3].map((n) => p(`leg${n}`, (n - 2) * 9, sharingTop + 14))], also: 'anchor three-point equalized master sling figure eight' },
  // The knots for rope ends, on their own: a connector clips into the eye; ropes tie on at the line and the tail.
  ...Object.entries(END_TIED).map(([end, t]): GearType => ({
    kind: end, name: KNOTS[end as RopeEnd]!.name, category: 'Knots', rope: true, box: around(t),
    ports: [...(LOOPS.has(end as RopeEnd) ? [p('eye', 0, 0)] : []), tip('line', t.strands[0], -1), tip('tail', t.strands[0], 0)],
    also: 'rope end',
  })),
  { kind: 'double-eight-loops', name: 'Double figure-eight', category: 'Knots', rope: true, box: around(doubleLoops), ports: [...eyesIn(doubleLoops), tip('line1', doubleLoops.strands[0], 0), tip('line2', doubleLoops.strands[0], -1)], also: 'bunny ears y-knot two loops hasenohr doppelter achter schlaufen' },
  { kind: 'double-eight', name: 'Double figure-eight, loops drawn as ropes', category: 'Knots', rope: true, old: true, box: around(double), ports: [tip('line1', double.strands[0], 0), tip('line2', double.strands[1], 0), p('leg1', double.strands[1].at(-1)![0], double.strands[1].at(-1)![1] + 2), p('leg2', double.strands[0].at(-1)![0], double.strands[0].at(-1)![1] + 2)], also: 'bunny ears y-knot two loops' },
  { kind: 'bowline-bight', name: 'Bowline on a bight', category: 'Knots', rope: true, box: around(twoLoops), ports: [p('eye', 0, 0), tip('line1', twoLoops.strands[0], 0), tip('line2', twoLoops.strands[0], -1)], also: 'two loops y-knot' },
  { kind: 'butterfly', name: 'Butterfly knot', category: 'Knots', rope: true, box: around(butterfly), ports: [p('eye', 0, -14), tip('line1', butterfly.strands[0], 0), tip('line2', butterfly.strands[0], -1)], also: 'alpine traverse line' },
  { kind: 'flat-overhand', name: 'Flat overhand bend', category: 'Knots', rope: true, box: around(flat), ports: [tip('line1', flat.strands[0], -1), tip('line2', flat.strands[1], -1), tip('tail1', flat.strands[0], 0), tip('tail2', flat.strands[1], 0)], also: 'join two ropes' },
  { kind: 'clove-hitch', name: 'Clove hitch', category: 'Knots', rope: true, box: around(clove), ports: [onBar, tip('line1', clove.strands[0], 0), tip('line2', clove.strands[0], -1)], also: 'anchor adjust' },
  { kind: 'munter-hitch', name: 'Munter hitch', category: 'Knots', rope: true, box: around(munter), ports: [onBar, tip('line1', munter.strands[0], 0), tip('line2', munter.strands[0], -1)], also: 'italian friction hms halbmastwurf' },
  { kind: 'double-munter', name: 'Double munter hitch', category: 'Knots', rope: true, box: around(doubleMunter), ports: [onBar, tip('line1', doubleMunter.strands[0], 0), tip('line2', doubleMunter.strands[0], -1)], also: 'italian friction hms super munter lowering doppelter halbmastwurf' },
  { kind: 'munter-tied-off', name: 'Munter hitch, tied off', category: 'Knots', rope: true, box: around(tiedOff), ports: [onBar, ...eyesIn(tiedOff), tip('line', tiedOff.strands[0], 0), tip('tail', tiedOff.strands[0], -1)], also: 'italian hms mule slip releasable halbmastwurf schleifknoten' },
  { kind: 'munter-mule-overhand', name: 'Munter mule overhand', category: 'Knots', rope: true, box: around(muleOverhand), ports: [onBar, ...eyesIn(muleOverhand), tip('line', muleOverhand.strands[0], 0), tip('tail', muleOverhand.strands[0], -1)], also: 'mmo italian hms tied off releasable backup halbmastwurf schleifknoten sackstich' },
  { kind: 'girth-hitch', name: 'Girth hitch', category: 'Knots', rope: true, box: around(girth), ports: [onBar, tip('line1', girth.strands[0], 0), tip('line2', girth.strands[0], -1)], also: 'lark cow sling anchor ankerstich' },
  { kind: 'halterbund', name: 'Halterbund', category: 'Knots', rope: true, box: around(halterbund), ports: [onBar, ...[0, 1].flatMap((n) => [tip(`line${n + 1}`, halterbund.strands[n], 0), tip(`tail${n + 1}`, halterbund.strands[n], -1)])], also: 'releasable hitch cord doubled munter' },
  { kind: 'eight-three-loops', name: 'Figure-eight with three loops', category: 'Knots', rope: true, box: around(threeLoops), ports: [...eyesIn(threeLoops), tip('line1', threeLoops.strands[0], 0), tip('line2', threeLoops.strands[0], -1)], also: 'triple y-knot anchor achter drei schlaufen' },
  { kind: 'eight-bend-loop', name: 'Figure-eight bend with a loop', category: 'Knots', rope: true, box: around(loopedBend), ports: [p('eye', 0, 0), tip('line1', loopedBend.strands[0], -1), tip('line2', loopedBend.strands[1], 0), tip('tail1', loopedBend.strands[0], 0), tip('tail2', loopedBend.strands[1], -1)], also: 'join two ropes knot passing flemish achter' },

  { kind: 'pulley', name: 'Pulley', category: 'Pulleys', box: [-19, -32, 19, 26], ports: [eye('eye', 0, -24), p('wheel', 0, 6, 14)] },
  { kind: 'pulley-double', name: 'Double pulley', category: 'Pulleys', box: [-21, -36, 21, 40], ports: [eye('eye', 0, -28), p('outer', 0, 2, 17), p('inner', 0, 2, 10), eye('becket', 0, 32)] },
  { kind: 'pulley-capture', name: 'Progress-capture pulley', category: 'Pulleys', box: [-21, -32, 21, 28], ports: [eye('eye', 0, -24), p('wheel', 0, 6, 14)], also: 'ratchet self-jamming' },
  { kind: 'trolley', name: 'Tyrolean trolley', category: 'Pulleys', box: [-34, -20, 34, 27], ports: [p('left', -19, -6, 10), p('right', 19, -6, 10), eye('eye', 0, 18), eye('eye-left', -10, 9), eye('eye-right', 10, 9), eye('top', 0, -7, 4.5)], also: 'carriage' },
  { kind: 'edge-roller', name: 'Edge roller', category: 'Pulleys', box: [-26, -16, 26, 20], ports: [p('roller', 0, -2, 12)], also: 'protection' },

  { kind: 'descender', name: 'Self-braking descender', category: 'Descenders', box: [-20, -32, 24, 32], ports: [eye('eye', 0, -24), p('cam', 0, 2, 9)], also: 'lowering device' },
  ...BOBBINS,
  ...BOBBINS.map((t): GearType => ({ ...t, kind: `${t.kind}-tied`, name: `${t.name}, tied off`, listed: t.name, formOf: 'bobbin', way: bobbinTiedOff(0, -32, -10, 9, -8), also: `${t.also} hands free lock` })),
  { kind: 'figure-eight', name: 'Figure-eight descender', category: 'Descenders', box: [-19, -34, 19, 32], ports: [p('ring', 0, -14, 16), eye('eye', 0, 20, 5.5)] },
  { kind: 'figure-eight-horns', name: 'Figure-eight descender with horns', category: 'Descenders', box: [-26, -34, 26, 32], ports: [p('ring', 0, -14, 16), eye('eye', 0, 20, 5.5)], also: 'rescue eight ears' },
  { kind: 'radeberger-haken', name: 'Radeberger Haken', category: 'Descenders', box: [-33, -60, 52, 57], ports: [p('rope', 0, -24, 12), p('locked', 31, -8, 8), eye('eye', 0, 41), eye('left', -14.5, 41), eye('right', 14.5, 41), eye('middle', 0, 2), eye('safety', 0, -47)], also: 'rescue hook abseil lower brake horns' },
  { kind: 'assisted-braking', name: 'Assisted-braking belay device', category: 'Descenders', box: [-20, -24, 27, 28], ports: [p('cam', 0, -4, 9), eye('eye', 0, 20, 4.5)], also: 'half automatic cam locking lead' },
  { kind: 'belay-plate', name: 'Belay plate', category: 'Descenders', only: 'mountain', box: [-17, -14, 17, 26], ports: [p('slot', 0, 0, 12), { ...eye('eye', 0, 18, 4.5), behind: true }], also: 'tube atc abseil rappel' },
  { kind: 'guide-plate', name: 'Belay plate, guide mode', category: 'Descenders', only: 'mountain', box: [-17, -25, 17, 25], ports: [p('left', -6, 3, 5), p('right', 6, 3, 5), eye('eye', 0, -16, 5), p('release', 0, 20.5), { id: 'lock', x: 0, y: 3, lock: 'behind' }], also: 'tube self-locking belay second seconds' },
  { kind: 'belay-rigging-plate', name: 'Belay and rigging plate', category: 'Descenders', box: [-22, -36, 22, 32], ports: [p('left', -6, 0, 5), p('right', 6, 0, 5), eye('eye', 0, -24, 6), eye('low-left', -13, 17.5, 4.8), eye('low', 0, 22.5, 4.8), eye('low-right', 13, 17.5, 4.8), { id: 'lock', x: 0, y: 0, lock: 'over' }], also: 'multi anchor brake abseil rappel' },

  { kind: 'hand-ascender', name: 'Hand ascender', category: 'Rope grabs', box: [-16, -32, 18, 34], ports: [p('rope', -6, -18), eye('eye', 2, 27, 3.4)], also: 'jammer' },
  { kind: 'chest-ascender', name: 'Chest ascender', category: 'Rope grabs', only: 'cave', box: [-15, -23, 15, 23], ports: [p('rope', -5, 0), eye('eye', 3, 17, 3.6)] },
  { kind: 'rope-clamp', name: 'Rope clamp', category: 'Rope grabs', box: [-9, -26, 24, 20], ports: [p('rope', 0, -5), eye('eye', 15, 10)], also: 'rope grab cam' },
  { kind: 'lever-grab', name: 'Rope grab with lever', category: 'Rope grabs', box: [-11, -31, 25, 27], ports: [p('rope', 0, -4), eye('eye', 17, 3)], also: 'cam self-belay backup second rope sliding abseil' },
  { kind: 'foot-ascender', name: 'Foot ascender', category: 'Rope grabs', only: 'cave', box: [-10, -18, 42, 29], ports: [p('rope', 0, -1)], also: 'jammer boot' },
  { kind: 'lanyard-adjuster', name: 'Lanyard adjuster', category: 'Rope grabs', box: [-10, -17, 25, 17], ports: [p('rope', 0, 0), eye('eye', 16, 0, 4.6)], also: 'adjustable work positioning cowstail length' },
  { kind: 'friction-hitch', name: 'Friction hitch', category: 'Rope grabs', rope: true, box: around(prusik), ports: [p('rope', 0, 0), legsOf(prusik)], also: 'prusik knot cord' },
  { kind: 'autoblock', name: 'Autoblock', category: 'Rope grabs', rope: true, box: around(autoblock), ports: [p('rope', 0, 0), legsOf(autoblock)], also: 'friction hitch machard french prusik cord' },

  { kind: 'rescuer-standing', name: 'Rescuer, standing', category: 'People & loads', box: [-24, -82, 36, 74], ports: [eye('harness', 7, -6, 4.2), p('hand', 30, -22)], also: 'belayer controller' },
  { kind: 'rescuer-hauling', name: 'Rescuer, hauling', category: 'People & loads', box: [-50, -80, 44, 74], ports: [eye('harness', -8, -4, 4.2), p('hand', 38, -30)], also: 'pulling' },
  { kind: 'rescuer-hanging', name: 'Rescuer, on rope', category: 'People & loads', box: [-20, -78, 46, 62], ports: [eye('harness', 10, -4, 4.2), eye('chest', 10, -26, 4.2), p('hand', 16, -62)], also: 'attendant counterweight' },
  { kind: 'stretcher', name: 'Stretcher with bridle', category: 'People & loads', box: [-84, -72, 84, 20], ports: [eye('master', 0, -66, 4.2), eye('head', -76, 2, 4.2), eye('foot', 76, 2, 4.2)], also: 'litter patient' },
  { kind: 'stretcher-plain', name: 'Stretcher', category: 'People & loads', box: [-84, -20, 84, 20], ports: [eye('head', -76, 2, 4.2), eye('foot', 76, 2, 4.2), eye('side', 40, -15, 4.2)], also: 'litter patient tyrolean' },
  { kind: 'stretcher-vertical', name: 'Stretcher, vertical', category: 'People & loads', box: [-20, -84, 18, 84], ports: [eye('head', -2, -76, 4.2), eye('foot', -2, 76, 4.2)], also: 'litter patient upright' },
  { kind: 'stretcher-inclined', name: 'Stretcher with bridle, inclined', category: 'People & loads', box: INCLINED.box, ports: [eye('master', INCLINED.master.x, INCLINED.master.y, 4.2), eye('head', INCLINED.head.x, INCLINED.head.y, 4.2), eye('foot', INCLINED.foot.x, INCLINED.foot.y, 4.2)], also: 'litter patient tilted near-vertical' },
  { kind: 'stretcher-tyrolean', name: 'Stretcher with two hangers', category: 'People & loads', box: [-84, -65, 84, 20], ports: [eye('hanger-head', -46, -58, 4.2), eye('hanger-foot', 46, -58, 4.2), eye('head', -76, 2, 4.2), eye('foot', 76, 2, 4.2)], also: 'litter patient suspension horizontal line' },
  { kind: 'stretcher-top', name: 'Stretcher, from above', category: 'People & loads', box: [-84, -27, 84, 27], ports: [eye('head', -76, 0, 4.2), eye('foot', 76, 0, 4.2)], also: 'litter patient basket lashing' },
  { kind: 'pulka', name: 'Pulka with handles', category: 'People & loads', only: 'mountain', box: [-122, -40, 122, 22], ports: [eye('head', -68, -4, 4.2), eye('foot', 74, 1, 4.2)], also: 'rescue sled toboggan snow patient cover brake' },
  { kind: 'pulka-drawbar', name: 'Pulka with drawbar', category: 'People & loads', only: 'mountain', box: [-84, -33, 132, 17], ports: [eye('head', -68, -4, 4.2), eye('tow', 126, 10, 4.2)], also: 'rescue sled toboggan snow patient cover snowmobile tow' },
  { kind: 'sled', name: 'Rescue sled with handles', category: 'People & loads', only: 'mountain', box: [-104, -25, 104, 20], ports: [eye('head', -73, 3, 4.2), eye('foot', 73, 3, 4.2)], also: 'toboggan snow patient' },
  { kind: 'rescue-bag', name: 'Patient in a rescue bag', category: 'People & loads', box: [-74, -68, 68, 18], ports: [eye('master', 0, -62, 4.2)], also: 'bivouac lifting sack' },
  { kind: 'patient-triangle', name: 'Patient in a rescue triangle', category: 'People & loads', box: [-20, -78, 42, 40], ports: [eye('eye', 13, -34, 4.2)], also: 'evacuation harness seat diaper' },
  { kind: 'patient-sling', name: 'Patient in a rescue sling', category: 'People & loads', box: [-20, -103, 22, 74], ports: [eye('eye', 0, -96, 4.2)], also: 'chest loop lifting strop' },
  { kind: 'person-sitting', name: 'Person, sitting', category: 'People & loads', box: [-28, -74, 52, 16], ports: [eye('harness', -3, -4, 4.2)], also: 'patient resting' },
  { kind: 'person-lying', name: 'Person, lying', category: 'People & loads', box: [-60, -20, 84, 16], ports: [eye('harness', 7, -4, 4.2)], also: 'patient injured' },
  { kind: 'person-crawling', name: 'Person, crawling', category: 'People & loads', box: [-62, -46, 52, 24], ports: [eye('harness', -20, -10, 4.2)], also: 'narrow passage' },
  { kind: 'load', name: 'Load', category: 'People & loads', box: [-22, -29, 22, 22], ports: [eye('eye', 0, -21, 4.5)], also: 'mass weight' },
  { kind: 'bag', name: 'Rope bag', category: 'People & loads', box: [-15, -42, 15, 30], ports: [{ ...eye('eye', 0, -32, 5), behind: true }, { ...p('mouth', 3.5, -10), mouth: true, lead: { x: 0.12, y: -0.99 } }], also: 'tackle sack stuff' },
  // Rope that is put away, or what is left of a rope that is in use: a drawn rope ends in it at `line`.
  { kind: 'rope-coil', name: 'Butterfly coil', category: 'People & loads', rope: true, box: [-21, -60, 21, 61], ports: [{ ...eye('eye', 0, -49, 5), behind: true }, { ...p('line', 16, -26), lead: { x: 0.95, y: -0.3 } }], also: 'coiled rope bundle hank mountaineers alpine backpack spare surplus put away' },
  { kind: 'rope-coil-ground', name: 'Rope in rings on the ground', category: 'People & loads', rope: true, box: [-42, -25, 46, 21], ports: [{ ...p('line', 43, -17), lead: { x: 0.93, y: -0.37 } }], also: 'coiled coil pile heap spare surplus flaked' },

  { kind: 'hand', name: 'Gripping hand', category: 'Site & tools', box: [-15, -13, 15, 13], ports: [p('rope', 0, 0)], also: 'fist hold' },
  { kind: 'spineboard', name: 'Spineboard', category: 'Site & tools', box: [-80, -20, 80, 20], ports: [], also: 'backboard patient immobilisation' },
  { kind: 'scoop-stretcher', name: 'Scoop stretcher', category: 'Site & tools', box: [-80, -21, 80, 21], ports: [], also: 'patient split' },
  { kind: 'vacuum-mattress', name: 'Vacuum mattress', category: 'Site & tools', box: [-80, -25, 80, 25], ports: [], also: 'patient immobilisation' },
  { kind: 'foot-loop', name: 'Foot loop', category: 'Site & tools', box: [-20, -40, 20, 24], ports: [eye('eye', 0, -32, 4.6)], also: 'etrier stirrup step webbing climbing aid' },
  { kind: 'rope-protector', name: 'Rope protector', category: 'Site & tools', box: [-9, -36, 9, 36], ports: [], also: 'sleeve edge abrasion cover padding' },
  { kind: 'rock', name: 'Loose rock', category: 'Site & tools', box: [-17, -14, 17, 14], ports: [], also: 'rubble stone rockfall' },
  { kind: 'drill', name: 'Drill', category: 'Site & tools', box: [-62, -20, 40, 48], ports: [p('tip', -60, 0)], also: 'bolting hammer' },
  { kind: 'hammer', name: 'Hammer', category: 'Site & tools', box: [-20, -34, 24, 40], ports: [], also: 'bolting piton' },
  { kind: 'wedge', name: 'Wedge', category: 'Site & tools', box: [-12, -26, 12, 26], ports: [], also: 'splitting rock timber' },
  { kind: 'bolt-setter', name: 'Setting tool for self-drilling anchors', category: 'Site & tools', box: [-46, -12, 46, 12], ports: [], also: 'spit driver hand drilling' },
  { kind: 'helicopter', name: 'Helicopter', category: 'Site & tools', only: 'mountain', box: [-150, -58, 112, 50], ports: [eye('winch', 22, -22, 4.2), eye('hook', 0, 38, 4.2)], also: 'hoist longline air rescue' },
  { kind: 'landing-site', name: 'Landing site', category: 'Site & tools', only: 'mountain', box: [-20, -20, 20, 20], ports: [], also: 'helicopter pad h' },
  { kind: 'telephone', name: 'Cave telephone', category: 'Site & tools', only: 'cave', box: [-18, -25, 18, 22], ports: [p('line', 0, 19)], also: 'communication intercom wire' },
  { kind: 'cable-reel', name: 'Cable reel', category: 'Site & tools', only: 'cave', box: [-22, -30, 22, 24], ports: [p('line', 16, 8)], also: 'telephone wire drum' },
  { kind: 'heated-shelter', name: 'Heated shelter', category: 'Site & tools', box: [-46, -44, 46, 26], ports: [], also: 'warm point tent bivouac patient hypothermia' },
  { kind: 'radio-node', name: 'Radio node', category: 'Site & tools', box: [-13, -13, 13, 13], ports: [p('line', 0, 0)], also: 'communication repeater' },

  { kind: 'number', name: 'Step number', category: 'Marks', box: [-13, -13, 13, 13], ports: [], also: 'callout' },
  { kind: 'correct', name: 'Correct', category: 'Marks', box: [-13, -13, 13, 13], ports: [], also: 'check' },
  { kind: 'avoid', name: 'Avoid', category: 'Marks', box: [-13, -13, 13, 13], ports: [], also: 'cross wrong' },
  { kind: 'caution', name: 'Caution', category: 'Marks', box: [-15, -14, 15, 13], ports: [], also: 'warning triangle' },
  { kind: 'failure', name: 'Failure', category: 'Marks', box: [-24, -18, 24, 18], ports: [], also: 'break burst' },
  { kind: 'dot', name: 'Load point', category: 'Marks', box: [-5, -5, 5, 5], ports: [], also: 'pin' },
  { kind: 'shortened', name: 'Shortened rope', category: 'Marks', box: [-7, -11, 7, 11], ports: [], also: 'break long' },
  { kind: 'badge-anchor', name: 'Anchor badge', category: 'Marks', box: [-13, -13, 13, 13], ports: [], also: 'role' },
  { kind: 'badge-load', name: 'Load badge', category: 'Marks', box: [-13, -13, 13, 13], ports: [], also: 'role' },
  { kind: 'badge-rescuer', name: 'Rescuer badge', category: 'Marks', box: [-13, -13, 13, 13], ports: [], also: 'role hand holding' },
  { kind: 'radio-reach', name: 'Radio reach', category: 'Marks', box: [-50, -50, 50, 50], ports: [], also: 'range circle' },
]

const byKind = new Map(CATALOG.map((t) => [t.kind, t]))
export const gearType = (kind: string): GearType | undefined => byKind.get(kind)
export const CATEGORIES = [...new Set(CATALOG.map((t) => t.category))]

export function searchCatalog(query: string, discipline: Discipline | 'all'): GearType[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return CATALOG.filter((t) => {
    if (t.old) return false
    if (discipline !== 'all' && t.only && t.only !== discipline) return false
    const hay = `${t.name} ${t.category} ${t.also ?? ''}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** Size and ports of a knot whose loops the author has moved. */
export function loopedShape(kind: string, loops: Record<string, Vec>): Pick<GearType, 'box' | 'ports'> | undefined {
  const type = gearType(kind), t = withLoops(kind, loops)
  if (!type || !t) return type
  return { box: around(t), ports: type.ports.map((q) => { const l = t.loops.find((x) => x.id === q.id); return l ? { ...q, ...l.at } : q }) }
}
