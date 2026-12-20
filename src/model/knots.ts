import type { RopeEnd } from './types'

/*
 * Knots as real rope paths. Each is a centre line with depth (z, higher is nearer to the
 * viewer), so strands pass over and under each other as they do in the tied knot.
 *
 * The rope's end (the port it is tied to) is at the origin and the rope leaves along +x.
 * Units: a strand is 6 wide, including its outline.
 */
type P3 = [x: number, y: number, z: number]

export interface KnotRun {
  d: string
  /** Distance along the rope where this run starts, to continue the twist marks. */
  from: number
}
export interface Knot {
  name: string
  /** Where the knot ends and the plain rope continues. */
  length: number
  halfWidth: number
  /** Runs passing under others, then runs passing over them: draw in this order. */
  under: KnotRun[]
  over: KnotRun[]
  /** The whole strand, for halos. */
  outline: string
  /** Sampled strand from the tail to the standing part. */
  path: P3[]
}

const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Centripetal Catmull-Rom: smooth, passes through every point, no overshoot loops. */
function spline(points: P3[], steps = 14): P3[] {
  const ext = (a: P3, b: P3): P3 => [2 * a[0] - b[0], 2 * a[1] - b[1], a[2]]
  const n = points.length
  const all = [ext(points[0], points[1]), ...points, ext(points[n - 1], points[n - 2])]
  const out: P3[] = [points[0]]
  for (let i = 1; i < n; i++) {
    const [a, b, c, d] = [all[i - 1], all[i], all[i + 1], all[i + 2]]
    const t1 = Math.sqrt(dist(a, b)), t2 = t1 + Math.sqrt(dist(b, c)), t3 = t2 + Math.sqrt(dist(c, d))
    const mix = (p: P3, q: P3, s: number, e: number, t: number): P3 => {
      const k = (t - s) / (e - s)
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]
    }
    for (let s = 1; s <= steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps
      const ab = mix(a, b, 0, t1, t), bc = mix(b, c, t1, t2, t), cd = mix(c, d, t2, t3, t)
      const p = mix(mix(ab, bc, 0, t2, t), mix(bc, cd, t1, t3, t), t1, t2, t)
      const k = s / steps
      out.push([p[0], p[1], b[2] + (c[2] - b[2]) * k])
    }
  }
  return out
}

export interface Crossing { i: number; j: number; iOver: boolean }

/** Where two strands cross. `i` is a position along the first, `j` along the second. */
export function crossingsOf(p: P3[], q: P3[]): Crossing[] {
  const found: Crossing[] = []
  for (let i = 0; i < p.length - 1; i++) for (let j = p === q ? i + 2 : 0; j < q.length - 1; j++) {
    const [a, b, c, d] = [p[i], p[i + 1], q[j], q[j + 1]]
    const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]
    const det = rx * sy - ry * sx
    if (Math.abs(det) < 1e-12) continue
    const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / det
    const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / det
    if (t < 0 || t >= 1 || u < 0 || u >= 1) continue
    found.push({ i: i + t, j: j + u, iOver: a[2] + (b[2] - a[2]) * t > c[2] + (d[2] - c[2]) * u })
  }
  return found
}
/** Where a strand crosses itself. */
export const crossings = (path: P3[]): Crossing[] => crossingsOf(path, path)

const toPath = (p: P3[]) => `M${p.map(([x, y]) => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join('L')}`

interface Cut { start: number; over: boolean }

/**
 * Cuts a strand halfway between its "over" and "under" crossings. Every crossing then has
 * one run in each pass, so drawing all under-runs first is always correct.
 */
function cutsOf(path: P3[], others: P3[][] = []): Cut[] {
  const met = [
    ...crossings(path).flatMap((c) => [{ at: c.i, over: c.iOver }, { at: c.j, over: !c.iOver }]),
    ...others.flatMap((o) => crossingsOf(path, o).map((c) => ({ at: c.i, over: c.iOver }))),
  ].sort((a, b) => a.at - b.at)
  const cuts: Cut[] = [{ start: 0, over: met[0]?.over ?? true }]
  met.forEach((v, k) => {
    const before = met[k - 1]
    if (before && before.over !== v.over) cuts.push({ start: Math.round((before.at + v.at) / 2), over: v.over })
  })
  return cuts
}

function runsOf(path: P3[], cuts: Cut[]): Pick<Knot, 'under' | 'over'> {
  const lengthTo = [0]
  for (let i = 1; i < path.length; i++) lengthTo.push(lengthTo[i - 1] + dist(path[i - 1], path[i]))
  const runs = cuts.map((c, k) => {
    // Under-runs reach a little below their neighbours, so no seam shows at the cuts.
    const lap = c.over ? 0 : 1
    const from = Math.max(0, c.start - lap)
    const top = Math.max(...path.slice(from, (cuts[k + 1]?.start ?? path.length - 1) + 1).map((p) => p[2]))
    return { over: c.over, top, run: { d: toPath(path.slice(from, (cuts[k + 1]?.start ?? path.length - 1) + 1 + lap)), from: lengthTo[from] } }
  })
  return {
    under: runs.filter((r) => !r.over).map((r) => r.run),
    // Where three strands lie on top of each other, the highest comes last.
    over: runs.filter((r) => r.over).sort((a, b) => a.top - b.top).map((r) => r.run),
  }
}

/** `strand` has to end on the axis, where the plain rope continues. */
function build(name: string, strand: P3[]): Knot {
  const length = strand[strand.length - 1][0]
  // Lies over the start of the plain rope, so the joint does not show.
  const path: P3[] = [...strand, [length + 1.5, 0, 0]]
  return { name, path, outline: toPath(path), length, halfWidth: Math.max(...path.map((p) => Math.abs(p[1]))) + 3, ...runsOf(path, cutsOf(path)) }
}

/** The inner strand of a tight bend folds into a tiny loop; cut it off. */
function withoutKinks(path: P3[]): P3[] {
  const kink = crossings(path).find((c) => c.j - c.i < 15)
  return kink ? withoutKinks([...path.slice(0, Math.floor(kink.i) + 1), ...path.slice(Math.floor(kink.j) + 1)]) : path
}

/** A strand beside another one, at a distance to its left (+) or right (-). */
const beside = (c: P3[], by: number): P3[] => withoutKinks(c.map((p, i) => {
  const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)]
  const l = dist(a, b) || 1
  return [p[0] - ((b[1] - a[1]) / l) * by, p[1] + ((b[0] - a[0]) / l) * by, p[2]]
}))

/** Ties a knot in a doubled rope: the same path followed twice, joined by the loop. */
function onABight(name: string, centre: P3[], loop: P3[], gap: number, tail: number): Knot {
  const c = spline(centre)
  // `centre` runs from the loop to the standing part.
  const standing = beside(c, -gap), back = beside(c, gap).reverse()
  const end = standing[standing.length - 1]
  const reach = end[0]
  // Beyond the knot the standing strand swings onto the axis and the tail lies beside it.
  const out: P3[] = [[reach + 5, -0.9, 0], [reach + 10, 0, 0], [reach + 14, 0, 0]]
  const tip = back[0]
  const tailPart = spline([[reach + tail, tip[1] + 4, 0], [reach + tail / 2, tip[1] + 1.6, 0], tip], 6)
  const first = back[back.length - 1], last = standing[0]
  const bight = spline([first, ...loop, last])
  return build(name, [...tailPart.slice(0, -1), ...back, ...bight.slice(1, -1), ...standing, ...spline([end, ...out], 6).slice(1)])
}

const shift = (p: P3[], dx: number): P3[] => p.map(([x, y, z]) => [x + dx, y, z])

// Figure of eight: in through one lobe, around the other, back across, around, and out.
const EIGHT: P3[] = [
  [-21, 0, 0], [-13.5, 0.4, 1], [-5, 3, 0], [1, 6.6, -1], [8, 9, 0], [14.5, 1, 1], [9, -8.4, 0], [3.5, -4, -1],
  [0, 0, 0], [-3.5, 4, 1], [-9, 8.4, 0], [-14.5, -1, -1], [-8, -9, 0], [-1, -6.6, 1], [5, -3, 0], [13.5, -0.4, -1], [21, 0, 0],
]
const OVERHAND: P3[] = [
  [-18, 0, 0], [-11, 1, 1], [-4, -1, 0], [0, -4, -1], [6, -8, 0], [11.5, 0, 1], [6, 7.6, 0], [0, 9, 0], [-6, 7.6, 0],
  [-11.5, 0, -1], [-6, -8, 0], [0, -4, 1], [4, -1, 0], [11, 1, -1], [18, 0, 0],
]
const LOOP: P3[] = [[10, 7, 0], [1, 6.5, 0], [-4, 0, 0], [1, -6.5, 0], [10, -7, 0]]

// Bowline, from the tail: down through the small loop, around behind the standing part,
// back through, around the main loop, then the small loop itself and the standing part.
const BOWLINE: P3[] = [
  [13, -3.4, 0], [20, -3, -1], [25, -3, 0], [31, -5, 1], [38, -7, 1], [45, -7, 0], [49, 0, -1], [45, 6, 0], [38, 4.6, 1], [29, 2.6, 0], [20, 2.4, -1],
  [12, 5, 0], [3, 7, 0], [-4, 0, 0], [2, -8, 0], [12, -10.6, 0], [24, -12, 0], [34, -11, 0], [38.5, -5, 0], [38, 4, 0], [31, 10, 0], [23, 8.6, 0], [20, 0, 0.5],
  [23, -7, 0], [30, -7.4, 0], [36, -3, -1], [42, 0, 0], [49, 0, 0], [56, 0, 0],
]

// Double overhand: the strand wraps around itself and the tail passes through the wraps.
// Two wraps show on this side; the others run behind.
const BARREL: P3[] = [
  [-5, -3.4, 0], [4, -2.8, 0], [16, -2.4, 0], [23, -2.6, 0], [27.5, -5, -0.5], [26, -8, -1], [23.4, 0, -2], [21, 8.6, 0], [18.6, 0, 2], [16.4, -8.6, 0],
  [14.4, 0, -2], [12.8, 8.6, 0], [10.4, 0, 2], [8.2, -8.6, 0], [6.4, 0, -2], [4, 7.4, -1], [0, 6.6, 0], [0.6, 2.8, 0], [8, 2.2, 0], [16, 2.2, 0], [26, 1, 0], [35, 0, 0],
]

// Slip knot, from the tail: in under the crossing and over the rim of the overhand, around the
// loop, back the same way, and then the overhand itself. Pulling the tail takes the loop out.
const SLIP: P3[] = [
  [66, -29, 0], [58, -22, 0], [49, -14, 0], [42.5, -7.4, -1], [38, -4.4, 0], [31, -3, 1], [23, -5, 0], [12, -7, 0], [2, -6, 0], [-4, 0, 0], [2, 6, 0], [12, 7, 0], [23, 4.6, 0],
  [31, 3.4, 1], [39, 1.6, 0], [46, -2.6, -1], [52, -6.4, 0], [57, 0.6, 1], [51, 9, 0], [44, 10.6, 0], [36.5, 8.6, 0], [31, 0, -1], [36.5, -9.4, 0], [44, -4.6, 1], [49, -0.6, 0], [57, 1, -1], [64, 0, 0], [68, 0, 0],
]

export const KNOTS: Partial<Record<RopeEnd, Knot>> = {
  'eight-loop': onABight('Figure-eight on a bight', shift(EIGHT, 36), LOOP, 2.5, 13),
  bowline: build('Bowline', spline(BOWLINE)),
  'overhand-loop': onABight('Overhand on a bight', shift(OVERHAND, 33), LOOP, 2.5, 13),
  'slip-loop': build('Slip knot', spline(SLIP)),
  'eight-stopper': build('Figure-eight stopper', spline([[-6, 0, 0], ...shift(EIGHT, 18)])),
  'barrel-stopper': build('Double overhand stopper', spline(BARREL)),
}

/**
 * The load-sharing knot: a figure of eight tied in three loops at once, so in six strands.
 * The loops form the eye at the origin. Their other ends leave below the last turn, at `legs`.
 */
export const LOAD_SHARING = (() => {
  const SIZE = 1.9, GAP = 2.7
  const full = spline(shift(EIGHT.map(([x, y, z]): P3 => [x * SIZE, y * SIZE, z]), 60), 10)
  // Ends under the last turn, where the loops to the anchor points take over.
  const centre = full.slice(0, -8)
  // The bundle is wide, so it changes level where it is furthest from what it crosses before and after.
  const met = crossings(full).flatMap((c) => [{ at: c.i, other: c.j, over: c.iOver }, { at: c.j, other: c.i, over: !c.iOver }]).sort((a, b) => a.at - b.at)
  const room = (i: number, other: number) => Math.min(...full.filter((_, k) => Math.abs(k - other) < 14).map((p) => dist(p, full[i])))
  const bands: Cut[] = met.map((m, k) => {
    if (!k) return { start: 0, over: m.over }
    const between = full.map((_, i) => i).filter((i) => i > met[k - 1].at && i < m.at)
    const free = (i: number) => Math.min(room(i, met[k - 1].other), room(i, m.other))
    return { start: between.reduce((best, i) => (free(i) > free(best) ? i : best)), over: m.over }
  })
  // All strands are cut on the same lines across the bundle, so they change level side by side.
  const cutNear = (strand: P3[], by: number) => bands.slice(1).map(({ start }) => {
    const [a, b, c] = [centre[start - 1], centre[start + 1], centre[start]]
    const l = dist(a, b)
    const at: P3 = [c[0] - ((b[1] - a[1]) / l) * by, c[1] + ((b[0] - a[0]) / l) * by, 0]
    return strand.reduce((best, p, i) => (Math.abs(i - start) < 25 && dist(p, at) < dist(strand[best], at) ? i : best), Math.min(start, strand.length - 1))
  })
  const tied = [0.5, 1.5, 2.5].map((n) => {
    const a = beside(centre, -GAP * n), b = beside(centre, GAP * n)
    const w = 4 + GAP * n, tip = -3 - GAP * (n - 0.5)
    const eye = spline([b[0], [12, w * 0.93, 0], [5, w, 0], [tip + 2 + n * 0.6, w * 0.72, 0], [tip, 0, 0], [tip + 2 + n * 0.6, -w * 0.72, 0], [5, -w, 0], [12, -w * 0.93, 0], a[0]], 8).slice(1, -1)
    const strand: P3[] = [...[...b].reverse(), ...eye, ...a]
    const cuts: Cut[] = [
      { start: 0, over: bands[bands.length - 1].over },
      ...cutNear(b, GAP * n).map((at, k) => ({ start: b.length - 1 - at, over: bands[k].over })).reverse(),
      ...cutNear(a, -GAP * n).map((at, k) => ({ start: b.length + eye.length + at, over: bands[k + 1].over })),
    ]
    return { strand, cuts, ...runsOf(strand, cuts) }
  })
  return {
    strands: tied.map((t) => t.strand), cuts: tied.map((t) => t.cuts), centre,
    length: centre[centre.length - 1][0], legs: 2 * GAP, outline: tied.map((t) => toPath(t.strand)).join(''),
    under: tied.flatMap((t) => t.under), over: tied.flatMap((t) => t.over),
  }
})()

/** A knot drawn as a symbol, in symbol coordinates. One entry per rope. */
export interface TiedStrand { path: P3[]; under: KnotRun[]; over: KnotRun[] }
const tie = (strands: P3[][]): TiedStrand[] =>
  strands.map((path, i) => ({ path, ...runsOf(path, cutsOf(path, strands.filter((_, k) => k !== i))) }))
const place = (p: P3[], fn: (x: number, y: number) => [number, number]): P3[] => p.map(([x, y, z]) => [...fn(x, y), z])

/** Figure of eight in two strands. Both loops leave below the last turn, at the top. */
const DOUBLE_EIGHT = (() => {
  const c = spline(EIGHT).slice(0, -20)
  return tie([2.6, -2.6].map((by) => place(beside(c, by), (x, y) => [y * 1.12, -x * 1.12])))
})()

/**
 * Bowline on a bight: a bowline followed by both strands. The collar behind the standing
 * part is one strand, and from it each side leads through the small loop and round its own main loop.
 */
const BOWLINE_BIGHT = (() => {
  const around: P3[] = [
    [13, 6, 0], [3, 8.5, 0], [-6, 0, 0], [2, -11, 0], [14, -14.5, 0], [27, -16, 0], [39, -13, 0], [44.5, -5, 0], [44, 5, 0], [36, 12.5, 0], [25, 10, 0], [20, 0, 0.5],
    [25, -8, 0], [34, -8, 0], [43, -3, -1], [51, 0, 0], [60, 0, 0], [66, 0, 0],
  ]
  const half = (by: number, leg: P3[]): P3[] => spline([...leg, ...beside(spline(around, 4), by).filter((_, i) => i % 4 === 0)], 8)
  const a = half(-2.8, [[59, 0, -1], [56, 10, 0], [46, 8.5, 1], [33, 4, 0.5], [22, 4, -1]])
  const b = half(2.8, [[59, 0, -1], [56, -10, 0], [46, -9.5, 1], [33, -2.5, 0.5], [22, -2, -1]])
  return tie([place([...b].reverse().concat(a.slice(1)), (x, y) => [y, -x])])
})()

/** Butterfly: two half twists, then the loop is laid over the standing strands and led up through the middle. */
const BUTTERFLY_HALF: P3[] = [
  [-42, 3, 0], [-21, 3, 0], [0, 8, 0.4], [11, 24, 0], [0, 40, -0.4], [-12, 47, 0], [-21, 37, 0], [-21.5, 14, 1], [-16, -4, 1],
  [-7, -8, 0], [-3.2, 1, -1], [-3.2, 15, -1], [-3.2, 34, 1], [-3.2, 50, 1], [-8, 64, 0], [0, 76, 0],
]
const BUTTERFLY = tie([place(spline([...BUTTERFLY_HALF, ...BUTTERFLY_HALF.slice(0, -1).reverse().map(([x, y, z]): P3 => [-x, y, z === -0.4 || z === 0.4 ? 0 : z])], 8), (x, y) => [x * 0.8, 10 - y * 0.8])])

/** Flat overhand: both ropes tied side by side in one overhand. Their tails lie at the top. */
const FLAT_OVERHAND = tie([2.6, -2.6].map((by) => place(beside(spline([[-30, 0, 0], ...OVERHAND, [24, 0, 0]]), by), (x, y) => [y * 1.15, x * 1.15])))

/** Hitches on a bar that lies across the symbol at y = 0: `under` runs pass behind it, `over` runs in front. */
const onBar = (behind: P3[][], infront: P3[][]): TiedStrand[] => {
  const runs = (list: P3[][]) => list.map((p, i): KnotRun => ({ d: toPath(spline(p)), from: i * 2 }))
  return [{ path: [], under: runs(behind), over: runs(infront) }]
}
const CLOVE = onBar(
  [[[-3.5, -8, 0], [-7.5, -9.5, 0], [-10.5, -4, 0], [-10.5, 9, 0]], [[10.5, -9, 0], [9, -10, 0], [5, -2, 0], [4, 10, 0], [4, 26, 0]]],
  [[[-3.5, 26, 0], [-3.5, 8, 0], [-3.5, -4, 0], [-5, -8.5, 0]], [[-10.5, 7, 0], [-9, 10.5, 0], [-4, 7, 0], [5, -3, 0], [10, -9.5, 0]]],
)
const MUNTER = onBar(
  [[[-3.5, -8, 0], [-7, -10, 0], [-11, -5, 0], [-11, 10, 0]], [[3.5, -8, 0], [7, -10, 0], [11, -5, 0], [11, 10, 0]]],
  [[[-3.5, 28, 0], [-3.5, 10, 0], [-3.5, -4, 0], [-5, -8.5, 0]], [[3.5, 28, 0], [3.5, 10, 0], [3.5, -4, 0], [5, -8.5, 0]], [[-11, 8, 0], [-9.5, 13.5, 0], [0, 16, 0], [9.5, 13.5, 0], [11, 8, 0]]],
)
export const TIED = { 'double-eight': DOUBLE_EIGHT, 'bowline-bight': BOWLINE_BIGHT, butterfly: BUTTERFLY, 'flat-overhand': FLAT_OVERHAND, 'clove-hitch': CLOVE, 'munter-hitch': MUNTER }

/** Centre lines of the knots tied on a bight, for checking them. */
export const CENTRES = { eight: spline(EIGHT), overhand: spline(OVERHAND) }

/** Ports that rope runs through or that hold it without a knot. */
const UNTIED = new Set(['hand', 'rope', 'slot', 'leg1', 'leg2', 'leg3', 'line1', 'line2'])
export const defaultEnd = (port: { id: string; r: number } | undefined): RopeEnd =>
  port && !port.r && !UNTIED.has(port.id) ? 'eight-loop' : 'none'
