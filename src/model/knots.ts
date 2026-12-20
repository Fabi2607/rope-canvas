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

/** Where the strand crosses itself. `i` and `j` are positions along the path. */
export function crossings(path: P3[]): Crossing[] {
  const found: Crossing[] = []
  for (let i = 0; i < path.length - 1; i++) for (let j = i + 2; j < path.length - 1; j++) {
    const [a, b, c, d] = [path[i], path[i + 1], path[j], path[j + 1]]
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

const toPath = (p: P3[]) => `M${p.map(([x, y]) => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join('L')}`

/** `strand` has to end on the axis, where the plain rope continues. */
function build(name: string, strand: P3[]): Knot {
  const length = strand[strand.length - 1][0]
  // Lies over the start of the plain rope, so the joint does not show.
  const path: P3[] = [...strand, [length + 1.5, 0, 0]]
  const visits = crossings(path)
    .flatMap((c) => [{ at: c.i, over: c.iOver }, { at: c.j, over: !c.iOver }])
    .sort((a, b) => a.at - b.at)
  // Cut the strand halfway between an "over" and an "under" visit. Every crossing then has
  // one run in each pass, so drawing all under-runs first is always correct.
  const cuts: { start: number; over: boolean }[] = [{ start: 0, over: visits[0]?.over ?? true }]
  visits.forEach((v, k) => {
    const before = visits[k - 1]
    if (before && before.over !== v.over) cuts.push({ start: Math.round((before.at + v.at) / 2), over: v.over })
  })
  const lengthTo = [0]
  for (let i = 1; i < path.length; i++) lengthTo.push(lengthTo[i - 1] + dist(path[i - 1], path[i]))
  // Under-runs reach a little below their neighbours, so no seam shows at the cuts.
  const lap = (c: { over: boolean }) => (c.over ? 0 : 1)
  const runs = cuts.map((c, k) => ({
    over: c.over,
    run: { d: toPath(path.slice(Math.max(0, c.start - lap(c)), (cuts[k + 1]?.start ?? path.length - 1) + 1 + lap(c))), from: lengthTo[Math.max(0, c.start - lap(c))] },
  }))
  return {
    name, path, outline: toPath(path),
    length,
    halfWidth: Math.max(...path.map((p) => Math.abs(p[1]))) + 3,
    under: runs.filter((r) => !r.over).map((r) => r.run),
    over: runs.filter((r) => r.over).map((r) => r.run),
  }
}

/** The inner strand of a tight bend folds into a tiny loop; cut it off. */
function withoutKinks(path: P3[]): P3[] {
  const kink = crossings(path).find((c) => c.j - c.i < 15)
  return kink ? withoutKinks([...path.slice(0, Math.floor(kink.i) + 1), ...path.slice(Math.floor(kink.j) + 1)]) : path
}

/** Ties a knot in a doubled rope: the same path followed twice, joined by the loop. */
function onABight(name: string, centre: P3[], loop: P3[], gap: number, tail: number): Knot {
  const c = spline(centre)
  const side = (s: number): P3[] => withoutKinks(c.map((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)]
    const l = dist(a, b) || 1
    return [p[0] - ((b[1] - a[1]) / l) * gap * s, p[1] + ((b[0] - a[0]) / l) * gap * s, p[2]]
  }))
  // `centre` runs from the loop to the standing part.
  const standing = side(-1), back = side(1).reverse()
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

export const KNOTS: Partial<Record<RopeEnd, Knot>> = {
  'eight-loop': onABight('Figure-eight on a bight', shift(EIGHT, 36), LOOP, 2.5, 13),
  bowline: build('Bowline', spline(BOWLINE)),
  'overhand-loop': onABight('Overhand on a bight', shift(OVERHAND, 33), LOOP, 2.5, 13),
  'eight-stopper': build('Figure-eight stopper', spline([[-6, 0, 0], ...shift(EIGHT, 18)])),
  'barrel-stopper': build('Double overhand stopper', spline(BARREL)),
}

/** Centre lines of the knots tied on a bight, for checking them. */
export const CENTRES = { eight: spline(EIGHT), overhand: spline(OVERHAND) }

/** Ports that rope runs through or that hold it without a knot. */
const UNTIED = new Set(['hand', 'rope', 'slot'])
export const defaultEnd = (port: { id: string; r: number } | undefined): RopeEnd =>
  port && !port.r && !UNTIED.has(port.id) ? 'eight-loop' : 'none'
