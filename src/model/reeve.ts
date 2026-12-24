import type { Vec } from './types'

/**
 * Where a strand lies: over the back of the gear (and under its front part, if it has one), behind the gear, behind what
 * is clipped into its eye, or in front of all of it.
 */
export const LAYERS = ['over', 'behind', 'clip', 'front'] as const
export type Layer = (typeof LAYERS)[number]
/** A way through a device: x and y in symbol coordinates, and what the strand lies behind until the next point. */
export type Way = [x: number, y: number, layer?: Layer][]

export interface Reeve {
  way: Way
  /**
   * The round edge that the brake strand leaves over, going up on its left side: centre and radius to the middle of the
   * rope. A device without one takes the rope on one side only, and the brake strand leaves straight.
   */
  edge?: [x: number, y: number, r: number]
  /** The port at which the rope pulls on the device, where that is another one. */
  pulls?: string
}
/**
 * A slot that rope goes through and back, round a connector that lies across it. The strand under load goes in above the
 * brake strand and presses on it. Both leave straight towards where they go.
 */
export interface Slot {
  x: number
  /** Where the loaded strand goes in, and where the brake strand comes out. */
  top: number
  bottom: number
  /** Which side of the device the strands are on. The connector lies on the other side. */
  strands: 'front' | 'back'
}

/** How a rope runs through a device it is attached to, from the strand to the anchor to the brake strand. */
const EIGHT: Reeve = { way: [[-4, -20], [-4.6, -14.5, 'behind'], [-6.8, -6, 'behind'], [-8.6, 1.8], [-6.4, 6], [0, 7.4], [6.4, 6], [8.6, 1.8, 'behind'], [6.8, -6, 'behind'], [5.4, -13]], edge: [12.4, -13, 7] }
/** In at the window from behind, down over the lower bar, behind the neck, up into the window again and behind the arm to its lower notch. */
const HOOK: Way = [[-12.8, -50, 'behind'], [-12.4, -43, 'behind'], [-11.2, -34], [-12, -16], [-15, 1], [-14.6, 10], [-10, 16, 'behind'], [0, 18, 'behind'], [10, 16], [14.6, 10], [14, -2], [10.6, -14], [12.5, -18.5, 'behind'], [19, -12, 'behind']]
/** From the upper notch behind the arm and the outer nose. */
const LEAVE: Way = [[35.5, -23, 'behind'], [38.5, -8, 'behind'], [44, 10, 'behind'], [49, 27]]
export const REEVES: Record<string, Reeve> = {
  // Through the ring from the front, behind its lower edge, round the neck, and out over the side of the ring.
  'figure-eight/ring': EIGHT, 'figure-eight-horns/ring': EIGHT,
  // Once round the arm, so that the rope runs; or three times, which holds it.
  'radeberger-haken/rope': { way: [...HOOK, [26, -3, 'behind'], [31.5, 9], [34, 9.5], [33, -4], [30.5, -20], [31, -28.5, 'behind'], ...LEAVE] },
  'radeberger-haken/locked': { way: [...HOOK, [24, -3, 'behind'], [29.5, 10.5], [31.5, 9], [28.5, -8], [26, -24], [27, -28.5, 'behind'], [29.5, -20, 'behind'], [33.5, 10], [35.2, 8.5], [32, -8], [29.3, -24], [30.3, -28.5, 'behind'], [33, -20, 'behind'], [37.2, 9], [39, 7], [35.5, -9], [32.6, -24], [33.5, -28.5, 'behind'], ...LEAVE], pulls: 'rope' },
  // Down through the slot, round the carabiner, up again, and over the edge.
  'belay-plate/slot': { way: [[-3.6, -13], [-3.6, 4], [-3.6, 17], [-2.8, 22.6], [0, 24.4, 'clip'], [2.8, 22.6, 'clip'], [3.6, 17, 'clip'], [3.6, 4], [4, -12]], edge: [10.5, -12, 6.5] },
}

export const SLOTS: Record<string, Slot> = Object.fromEntries((['left', 'right'] as const).flatMap((id, i) => {
  const x = i ? 6 : -6
  return [[`guide-plate/${id}`, { x, top: -4, bottom: 9, strands: 'front' }], [`belay-rigging-plate/${id}`, { x, top: -11, bottom: 11, strands: 'back' }]] as [string, Slot][]
}))

export interface Led {
  points: Vec[]; layers: Layer[]
  /** The rope was drawn from its brake end: of strands that cross, the one it comes to first is on top. */
  back?: boolean
  /** In a slot, `upper`: the strand that lies over the other one outside it, which is the incoming one if `first`; and whether the connector lies behind the device. */
  slot?: { first: boolean; upper: Vec[]; behind: boolean; turn: Vec[] }
}

/**
 * The way of a rope that runs over any of these ports, from the strand to the anchor to the brake strand: once through the
 * device, whichever of the ports it is attached to. `spur` is the way with a braking carabiner in its eye.
 */
export interface DeviceWay { ports: string[]; line: Way; spur?: Way }

/** The way as a smooth line. */
export function leadThrough(way: Way): Led {
  const at = (i: number) => way[Math.min(way.length - 1, Math.max(0, i))], points: Vec[] = [], layers: Layer[] = []
  for (let i = 0; i < way.length - 1; i++) {
    const q = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    // Tangents by distance, so that close points make no loops.
    const gap = (a: Way[number], b: Way[number]) => Math.max(0.01, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])))
    const [d0, d1, d2] = [gap(q[0], q[1]), gap(q[1], q[2]), gap(q[2], q[3])]
    const slope = (c: 0 | 1, a: number, b: number, e: number, da: number, db: number) => ((q[b][c] - q[a][c]) / da - (q[e][c] - q[a][c]) / (da + db) + (q[e][c] - q[b][c]) / db)
    const m1 = ([0, 1] as const).map((c) => (i ? slope(c, 0, 1, 2, d0, d1) * d1 : q[2][c] - q[1][c]))
    const m2 = ([0, 1] as const).map((c) => (i < way.length - 2 ? slope(c, 1, 2, 3, d1, d2) * d1 : q[2][c] - q[1][c]))
    for (let k = 0; k < 8; k++) {
      const t = k / 8, h = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2]
      const c = (n: 0 | 1) => h[0] * q[1][n] + h[1] * m1[n] + h[2] * q[2][n] + h[3] * m2[n]
      points.push({ x: c(0), y: c(1) }); layers.push(layerAt(way, i))
    }
  }
  const [x, y] = at(way.length - 1)
  points.push({ x, y }); layers.push(layerAt(way, way.length - 1))
  return { points, layers }
}
const layerAt = (way: Way, i: number): Layer => way[i][2] ?? 'over'
