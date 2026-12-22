import { KNOT_PATHS } from './knot-paths'
import type { RopeEnd } from './types'

/*
 * Knots as real rope paths. Each is a centre line with depth (z, higher is nearer to the
 * viewer), so strands pass over and under each other as they do in the tied knot.
 * The shapes come from `tools/knots`, which ties them loosely and pulls them tight.
 *
 * A knot at a rope's end has the port it is tied to at the origin, and the rope leaves along +x.
 * Units: a strand is 6 wide, including its outline.
 */
export type P3 = [x: number, y: number, z: number]

export interface KnotRun {
  /** Which rope of the knot this is a part of. */
  strand: number
  d: string
  /** A little longer than `d`, so that the colour closes over the seams. */
  core: string
  /** Distance along the rope where this run starts, to continue the twist marks. */
  from: number
}
export interface Knot {
  name: string
  /** Where the knot ends and the plain rope continues. */
  length: number
  /** In drawing order: what passes under comes first. */
  runs: KnotRun[]
  /** The whole strand, for halos. */
  outline: string
  /** From the tail to the standing part. */
  path: P3[]
}

const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1])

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

/** Moves the ends of a strand a little inwards. */
const shorter = (p: P3[], start: boolean, end: boolean): P3[] => {
  const pull = (a: P3, b: P3): P3 => { const l = dist(a, b) || 1, k = Math.min(0.6 / l, 0.5); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2]] }
  return p.map((q, i) => (start && !i ? pull(q, p[1]) : end && i === p.length - 1 ? pull(q, p[i - 1]) : q))
}
/** One stretch of a strand. Its outline overlaps the next one a little, its colour a little more. */
function runOf(p: P3[], strand: number, from: number, to: number): KnotRun {
  const part = (by: number) => p.slice(Math.max(0, from - by), to + by + 1)
  const at = p.slice(0, Math.max(0, from - 1) + 1).reduce((l, q, i, s) => l + (i ? dist(s[i - 1], q) : 0), 0)
  // At the ends of the strand the outline stops first, or it would show as a line across the rope that goes on.
  return { strand, d: toPath(shorter(part(1), from === 0, to >= p.length - 1)), core: toPath(part(2)), from: at }
}
const toPath = (p: P3[]) => `M${p.map(([x, y]) => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join('L')}`

interface Piece { run: KnotRun; from: number; to: number; z: number }

/**
 * Cuts all strands halfway between their crossings and puts the pieces in order: each is drawn
 * after everything it passes over.
 */
function inOrder(strands: P3[][]): Piece[] {
  const met = strands.flatMap((p, a) => strands.slice(a).flatMap((q, k) => crossingsOf(p, q).map((c) => ({ ...c, a, b: a + k }))))
  const pieces = strands.flatMap((p, n): Piece[] => {
    const at = met.flatMap((c) => [...(c.a === n ? [c.i] : []), ...(c.b === n ? [c.j] : [])]).sort((x, y) => x - y)
    const cuts = [0, ...at.slice(1).map((v, k) => Math.round((v + at[k]) / 2)), p.length - 1]
    return cuts.slice(1).flatMap((to, k) => {
      const from = cuts[k]
      return to > from ? [{ from, to, z: p.slice(from, to + 1).reduce((t, q) => t + q[2], 0) / (to - from + 1), run: runOf(p, n, from, to) }] : []
    })
  })
  const pieceAt = (strand: number, i: number) => pieces.findIndex((p) => p.run.strand === strand && i >= p.from && i <= p.to)
  const below = pieces.map(() => new Set<number>())
  for (const c of met) {
    const [a, b] = [pieceAt(c.a, c.i), pieceAt(c.b, c.j)]
    if (a !== b) below[c.iOver ? a : b].add(c.iOver ? b : a)
  }
  const left = new Set(pieces.keys())
  const order: Piece[] = []
  while (left.size) {
    const free = [...left].filter((n) => ![...below[n]].some((m) => left.has(m)))
    const next = (free.length ? free : [...left]).reduce((best, n) => (pieces[n].z < pieces[best].z ? n : best))
    left.delete(next)
    order.push(pieces[next])
  }
  return order
}
export const layered = (strands: P3[][]): KnotRun[] => inOrder(strands).map((p) => p.run)

function build(name: string, id: string): Knot {
  const raw = KNOT_PATHS[id][0]
  const end = raw[raw.length - 1]
  // Turned a little, so that the rope leaves exactly along the axis.
  const l = Math.hypot(end[0], end[1]), c = end[0] / l, s = -end[1] / l
  const strand = raw.map(([x, y, z]): P3 => [x * c - y * s, x * s + y * c, z])
  // It lies a little over the start of the plain rope, so the joint does not show.
  const length = l + 3
  const path: P3[] = [...strand, [length, 0, 0], [length + 1.5, 0, 0]]
  return { name, path, outline: toPath(path), length, runs: layered([path]) }
}

export const KNOTS: Partial<Record<RopeEnd, Knot>> = {
  'eight-loop': build('Figure-eight on a bight', 'eight-loop'),
  'eight-loop-marked': build('Figure-eight, 1 stopper (traction)', 'eight-loop-marked'),
  'eight-loop-marked-twice': build('Figure-eight, 2 stoppers (belay)', 'eight-loop-marked-twice'),
  bowline: build('Bowline', 'bowline'),
  'overhand-loop': build('Overhand on a bight', 'overhand-loop'),
  'slip-loop': build('Slip knot', 'slip-loop'),
  'eight-stopper': build('Figure-eight stopper', 'eight-stopper'),
  'barrel-stopper': build('Double overhand stopper', 'barrel-stopper'),
}

/** Rope ends tied with an eye, which goes round what they are tied to. The others are stoppers. */
export const LOOPS: ReadonlySet<RopeEnd> = new Set<RopeEnd>(['eight-loop', 'eight-loop-marked', 'eight-loop-marked-twice', 'bowline', 'overhand-loop', 'slip-loop'])

const stretched = new Map<string, Knot>()
/**
 * A loop knot whose eye reaches `reach` past the point it is tied at, to go round a thicker or thinner bar.
 * The knot itself stays in place.
 */
export function withReach(end: RopeEnd, reach: number | null): Knot | undefined {
  const knot = KNOTS[end]
  if (!knot || reach === null) return knot
  const more = Math.round((reach + Math.min(...knot.path.map((p) => p[0]))) * 10) / 10
  if (!more) return knot
  const key = `${end} ${more}`
  if (!stretched.has(key)) {
    // Only the two legs of the eye lie before the first crossing. They get longer, the turn keeps its shape.
    const body = Math.min(...crossings(knot.path).map((c) => knot.path[Math.floor(c.i)][0])) - 1
    const path = knot.path.map(([x, y, z]): P3 => [x - more * Math.min(1, Math.max(0, (body - x) / body)), y, z])
    if (stretched.size > 200) stretched.clear()
    stretched.set(key, { ...knot, path, outline: toPath(path), runs: layered([path]) })
  }
  return stretched.get(key)
}

/** A knot drawn as a symbol, in symbol coordinates. */
export interface Tied {
  strands: P3[][]
  runs: KnotRun[]
  /** What passes behind the bar that a hitch goes round, or behind the connector in an eye. */
  behind: KnotRun[]
}
const tied = (id: string, fn: (p: P3) => P3 = (p) => p): Tied => {
  const strands = KNOT_PATHS[id].map((s) => s.map(fn))
  return { strands, runs: layered(strands), behind: [] }
}
/** Puts a stretch of the first strand behind, so that a connector in the loop lies over it and under the rest. */
const split = (t: Tied, pieces: Piece[], from: number, to: number): Tied => {
  const cut = (a: number, b: number) => (b > a ? [runOf(t.strands[0], 0, a, b)] : [])
  const front = pieces.flatMap((p) => p.run.strand || p.to <= from || p.from >= to ? [p.run] : [...cut(p.from, Math.max(p.from, from)), ...cut(Math.min(p.to, to), p.to)])
  return { ...t, runs: front, behind: [...t.behind, ...cut(from, to)] }
}
/** A knot with one eye at the top: one side of the eye lies behind what is clipped in. */
const withEye = (t: Tied): Tied => {
  const top = t.strands[0].reduce((best, q, i, s) => (q[1] < s[best][1] ? i : best), 0)
  return split(t, inOrder(t.strands), top + 1, top + 9)
}
/** A hitch round the x axis, placed by `fn` in the symbol. Its loaded strand is the first end. */
const hitch = (id: string, fn: (p: P3) => P3 = (p) => p, loose = KNOT_PATHS[id], back = 0): Tied => {
  const strands = loose.map((s) => s.map(fn))
  const bar: P3[] = Array.from({ length: 41 }, (_, i) => fn([i * 2 - 40, 0.01, 0]))
  const all = inOrder([...strands, bar]).filter((p) => p.run.strand < strands.length)
  const behind = (p: Piece) => loose[p.run.strand].some((q, i, s) => i >= p.from && i < p.to && q[1] * s[i + 1][1] < 0 && q[2] < 0)
  const t: Tied = { strands, runs: [], behind: all.filter(behind).map((p) => p.run) }
  const front = all.filter((p) => !behind(p)), end = strands[0].length - 1
  return back ? split(t, front, end - back, end) : { ...t, runs: front.map((p) => p.run) }
}
/** The load-sharing knot has six strands, so it is drawn with thinner ones. Its eye hangs at the bottom. */
export const SHARING = { scale: 0.62, eye: 46 }

/** Cord is thinner than the rope it holds, so friction hitches are drawn smaller. They go round a rope along the y axis. */
export const CORD = 0.74
const onRope = ([x, y, z]: P3): P3 => [-y * CORD, x * CORD, z]

/** A friction hitch tied with a loop of cord. Its legs meet round the connector: one lies behind the bar. */
const cordLoop = (id: string): Tied => {
  const [p] = KNOT_PATHS[id], [a, b] = [p[0], p.at(-1)!]
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r = Math.max(3, Math.abs(a[1] - b[1]) / 2), s = Math.sign(a[1] - b[1])
  const round = Array.from({ length: 9 }, (_, i): P3 => { const t = (Math.PI * (i + 0.2)) / 9; return [c[0] + r * Math.sin(t), c[1] - s * r * Math.cos(t), a[2]] })
  return hitch(id, onRope, [[...round.slice(4), ...p, ...round.slice(0, 6)]], 14)
}

export const TIED = {
  'double-eight': tied('double-eight'), 'bowline-bight': tied('bowline-bight'), butterfly: withEye(tied('butterfly', ([x, y, z]) => [x, y + 30, z])), 'flat-overhand': tied('flat-overhand'),
  'clove-hitch': hitch('clove-hitch'), 'munter-hitch': hitch('munter-hitch', ([x, y, z]) => [x - 5, y, z]),
  'friction-hitch': cordLoop('friction-hitch'), autoblock: cordLoop('autoblock'),
  'load-sharing-knot': tied('load-sharing-knot', ([x, y, z]) => [y * SHARING.scale, SHARING.eye - x * SHARING.scale, z]),
}

/**
 * The knots for rope ends as symbols, to place on their own: upright, with the eye (or the knot) at the top round the
 * origin and the rope leaving downwards. The tail is the first end of the strand, the rope the last.
 */
export const END_TIED = Object.fromEntries(Object.entries(KNOTS).map(([end, k]) => {
  const strands = [k.path.map(([x, y, z]): P3 => [-y, x, z])]
  const t: Tied = { strands, runs: layered(strands), behind: [] }
  return [end, LOOPS.has(end as RopeEnd) ? withEye(t) : t]
})) as Record<string, Tied>

/** Ports that rope runs through or that hold it without a knot. */
const UNTIED = new Set(['hand', 'rope', 'slot', 'leg1', 'leg2', 'leg3', 'line', 'line1', 'line2', 'tail', 'tail1', 'tail2', 'start-tail', 'end-tail'])
export const defaultEnd = (port: { id: string; r: number } | undefined): RopeEnd =>
  port && !port.r && !UNTIED.has(port.id) ? 'eight-loop' : 'none'
