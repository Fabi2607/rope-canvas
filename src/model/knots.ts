import { KNOT_PATHS } from './knot-paths'
import type { RopeEnd, Vec } from './types'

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
  /** Of an eye that is sewn, not tied: where its seams lie along the rope. It has no tail to tie on to. */
  stitches?: number[]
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

/** An eye sewn into the end: the end lies flat on the rope and is held by seams across it. */
const sewn = (name: string): Knot => {
  const seam = 14, length = 34, r = 5.6
  const leg = (side: 1 | -1, n: number): P3 => { const t = n / 8, x = seam * t; return [x, side * r * (1 - t * t * (3 - 2 * t)) + (side > 0 ? 0.05 : 0), side < 0 ? 0 : -0.5] }
  const path: P3[] = [
    [length - 2, 0.05, -0.5], [(seam + length) / 2, 0.05, -0.5], ...Array.from({ length: 9 }, (_, i) => leg(1, 8 - i)),
    ...Array.from({ length: 11 }, (_, i): P3 => { const a = (Math.PI * (i + 1)) / 12; return [-r * Math.sin(a), r * Math.cos(a), 0] }),
    ...Array.from({ length: 9 }, (_, i) => leg(-1, i)), [seam + 4, 0, 0], [length, 0, 0], [length + 1.5, 0, 0],
  ]
  return { name, path, outline: toPath(path), length, runs: layered([path]), stitches: [seam + 7, seam + 11, seam + 15] }
}

export const KNOTS: Partial<Record<RopeEnd, Knot>> = {
  'eight-loop': build('Figure-eight on a bight', 'eight-loop'),
  'eight-loop-marked': build('Figure-eight, 1 stopper (traction)', 'eight-loop-marked'),
  'eight-loop-marked-twice': build('Figure-eight, 2 stoppers (belay)', 'eight-loop-marked-twice'),
  bowline: build('Bowline', 'bowline'),
  'overhand-loop': build('Overhand on a bight', 'overhand-loop'),
  'slip-loop': build('Slip knot', 'slip-loop'),
  'sewn-loop': sewn('Sewn eye'),
  'eight-stopper': build('Figure-eight stopper', 'eight-stopper'),
  'barrel-stopper': build('Double overhand stopper', 'barrel-stopper'),
}

/** Rope ends tied with an eye, which goes round what they are tied to. The others are stoppers. */
export const LOOPS: ReadonlySet<RopeEnd> = new Set<RopeEnd>(['eight-loop', 'eight-loop-marked', 'eight-loop-marked-twice', 'bowline', 'overhand-loop', 'slip-loop', 'sewn-loop'])

const stretched = new Map<string, Knot>()
/**
 * A loop knot whose eye reaches `reach` past the point it is tied at, to go round a thicker or thinner bar.
 * The knot itself stays in place, unless its loop is made `longer`: that moves it down the rope.
 */
export function withReach(end: RopeEnd, reach: number | null, longer = 0): Knot | undefined {
  const knot = KNOTS[end], more = !knot || reach === null ? 0 : Math.round((reach + Math.min(...knot.path.map((p) => p[0]))) * 10) / 10
  const by = LOOPS.has(end) ? Math.round(longer * 10) / 10 : 0
  if (!knot || (!more && !by)) return knot
  const key = `${end} ${more} ${by}`
  if (!stretched.has(key)) {
    // Only the two legs of the eye lie before the first crossing. They get longer, the turn keeps its shape.
    const body = bodyOf(knot)
    const path = knot.path.map(([x, y, z]): P3 => [x - more * Math.min(1, Math.max(0, (body - x) / body)) + by * Math.min(1, Math.max(0, x / body)), y, z])
    if (stretched.size > 200) stretched.clear()
    stretched.set(key, { ...knot, path, length: knot.length + by, ...(knot.stitches && { stitches: knot.stitches.map((x) => x + by) }), outline: toPath(path), runs: layered([path]) })
  }
  return stretched.get(key)
}
const posted = new Map<string, Knot & { hide: [number, number] }>()
/**
 * A knot at a rope's end whose loop lies round a post: from the knot to one side of it, behind it, and back from the other
 * side. The two sides, and which way is up, are in the knot's coordinates. `hide` says which points lie behind the post.
 */
export function withPost(end: RopeEnd, sides: [Vec, Vec], up: Vec, longer = 0): (Knot & { hide: [number, number] }) | undefined {
  const knot = withReach(end, null, longer), body = knot && bodyOf(KNOTS[end]!) + longer
  if (!knot || !body) return undefined
  const key = `${end} ${longer} ${[...sides, up].map((v) => `${v.x.toFixed(2)} ${v.y.toFixed(2)}`).join(' ')}`, known = posted.get(key)
  if (known) return known
  // The loop: from where its first leg leaves the knot to where its second one comes back.
  const tip = knot.path.reduce((b, p, k) => (p[0] < knot.path[b][0] ? k : b), 0)
  let [i, j] = [tip, tip]
  while (i > 0 && knot.path[i][0] < body - 0.5) i--
  while (j < knot.path.length - 1 && knot.path[j][0] < body - 0.5) j++
  const at = (k: number): Vec => ({ x: knot.path[k][0], y: knot.path[k][1] }), [p, q] = [at(i), at(j)]
  const gap = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y), high = (v: Vec) => v.x * up.x + v.y * up.y
  // The legs do not cross. Where that leaves a choice, the lower one goes across the front to the far side.
  const cost = ([a, b]: [Vec, Vec]) => gap(p, a) + gap(q, b) + (gap(p, a) > gap(q, b) ? high(p) - high(q) : high(q) - high(p)) * 0.2
  const [a, b] = cost(sides) <= cost([sides[1], sides[0]]) ? sides : [sides[1], sides[0]]
  /** A leg that leaves the knot as before and then runs straight to the side of the post. */
  const leg = (from: number, out: number, to: Vec): Vec[] => {
    const s = at(from), t = at(from + out), l = gap(s, t) || 1, far = Math.min(8, gap(s, to) * 0.4), c = { x: s.x + ((t.x - s.x) / l) * far, y: s.y + ((t.y - s.y) / l) * far }
    return Array.from({ length: 12 }, (_, k) => { const u = (k + 1) / 12, w = 1 - u; return { x: w * w * s.x + 2 * u * w * c.x + u * u * to.x, y: w * w * s.y + 2 * u * w * c.y + u * u * to.y } })
  }
  const first = leg(i, 2, a), second = leg(j, -2, b).reverse()
  // Behind the post it lies away from the knot.
  const away = up.x > 0.5 ? -12 : 12
  const behind = [0.25, 0.5, 0.75].map((u): Vec => { const h = away * u * (1 - u); return { x: a.x + (b.x - a.x) * u + up.x * h, y: a.y + (b.y - a.y) * u + up.y * h } })
  const flat = (l: Vec[], z: number) => l.map((v): P3 => [v.x, v.y, z])
  const path = [...knot.path.slice(0, i + 1), ...flat(first, knot.path[i][2]), ...flat(behind, knot.path[tip][2]), ...flat(second, knot.path[j][2]), ...knot.path.slice(j)]
  const made = { ...knot, path, outline: toPath(path), runs: layered([path]), hide: [i + first.length, i + first.length + behind.length + 1] as [number, number] }
  if (posted.size > 200) posted.clear()
  posted.set(key, made)
  return made
}
const bodies = new Map<Knot, number>()
/** How far from the point a loop is tied at its knot begins. */
const bodyOf = (knot: Knot): number => {
  if (!bodies.has(knot)) bodies.set(knot, knot.stitches ? knot.stitches[0] - 7 : Math.min(...crossings(knot.path).map((c) => knot.path[Math.floor(c.i)][0])) - 1)
  return bodies.get(knot)!
}
/** Where the loop of a knot at a rope's end meets the knot. */
export const loopEnd = (end: RopeEnd): number | undefined => { const k = KNOTS[end]; return k && LOOPS.has(end) ? bodyOf(k) : undefined }
/** How much shorter and longer the loop at a rope's end can be made. */
export const longerRange = (end: RopeEnd): [number, number] => { const k = KNOTS[end]; return k && LOOPS.has(end) ? [-Math.round(bodyOf(k) * 4) / 10, 400] : [0, 0] }
/** The room that the knot at one end of a rope takes, in knot units. */
export const knotLength = (end: RopeEnd, longer = 0): number => (KNOTS[end]?.length ?? 0) + (LOOPS.has(end) ? longer : 0)

/** A loop of a knot symbol, which the author may make longer and turn. */
export interface Loop {
  /** The port in it, where the bar of a connector lies. */
  id: string
  at: Vec
  /** Where the strands that make the loop turn: most have one. */
  turns: Turn[]
  /** One side of it lies behind the connector. */
  threaded: boolean
  /** Which stretches do, on the connector it is clipped to; without it, those next to the turns. */
  behind?: Stretch[]
}
interface Turn { strand: number; tip: number }
interface Stretch { strand: number; from: number; to: number }

/** A knot drawn as a symbol, in symbol coordinates. */
export interface Tied {
  strands: P3[][]
  runs: KnotRun[]
  /** What passes behind the bar that a hitch goes round, or behind the connector in an eye. */
  behind: KnotRun[]
  loops: Loop[]
  /** A hitch round a bar that lies along the x axis. */
  hitch?: true
  /** Ties it again with its strands led another way, where that takes more than putting them in order. */
  again?: (strands: P3[][], loops: Loop[]) => Tied
}
/** Puts stretches of strands behind, so that a connector in the loop lies over them and under the rest. */
const split = (t: Tied, pieces: Piece[], ...stretches: Stretch[]): Tied => {
  const part = (p: Piece, from: number, to: number): Piece[] => (to > from ? [{ ...p, from, to, run: runOf(t.strands[p.run.strand], p.run.strand, from, to) }] : [])
  const front = stretches.reduce((left, { strand, from, to }) => left.flatMap((p) => p.run.strand !== strand || p.to <= from || p.from >= to ? [p] : [...part(p, p.from, Math.max(p.from, from)), ...part(p, Math.min(p.to, to), p.to)]), pieces)
  return { ...t, runs: front.map((p) => p.run), behind: [...t.behind, ...stretches.map(({ strand, from, to }) => runOf(t.strands[strand], strand, from, to))] }
}
/** The sides of loops that lie behind what is clipped in. */
const threads = (strands: P3[][], loops: Loop[]) => loops.filter((l) => l.threaded).flatMap((l) => l.behind ?? l.turns.map((q): Stretch => (wayBehind(strands, l, q) > 0 ? { strand: q.strand, from: q.tip + 1, to: q.tip + 9 } : { strand: q.strand, from: q.tip - 9, to: q.tip - 1 })))
/** Which way along the strand its side behind the connector lies: the same side for all turns of a loop. */
const wayBehind = (strands: P3[][], l: Loop, q: Turn): 1 | -1 => {
  const side = ({ strand, tip }: Turn) => { const s = strands[strand], a = s[tip - 8], b = s[tip + 8], c = s[tip]; return Math.sign((b[0] - a[0]) * (l.at.y - c[1]) - (b[1] - a[1]) * (l.at.x - c[0])) }
  return q === l.turns[0] || side(q) === side(l.turns[0]) ? 1 : -1
}
const dressed = (strands: P3[][], loops: Loop[] = []): Tied =>
  split({ strands, runs: [], behind: [], loops }, inOrder(strands), ...threads(strands, loops))
const tied = (id: string, fn: (p: P3) => P3 = (p) => p, loops?: (strands: P3[][]) => Loop[]): Tied => {
  const strands = KNOT_PATHS[id].map((s) => s.map(fn))
  return dressed(strands, loops?.(strands))
}

/** The place along a strand that lies furthest in a direction. */
const furthest = (path: P3[], x: number, y: number, from = 0, to = path.length) => {
  let best = from
  for (let i = from; i < to; i++) if (path[i][0] * x + path[i][1] * y > path[best][0] * x + path[best][1] * y) best = i
  return best
}
/** One eye at the top of the first strand. */
const eyeAtTop = (at: Vec) => ([path]: P3[][]): Loop[] => [{ id: 'eye', at, turns: [{ strand: 0, tip: furthest(path, 0, -1) }], threaded: true }]
/** Where a bar lies against the inside of a turn. */
const inTurn = (path: P3[], tip: number): Vec => {
  const [a, b, c] = [path[tip], path[tip - 8], path[tip + 8]], u = (b[0] + c[0]) / 2 - a[0], v = (b[1] + c[1]) / 2 - a[1], l = Math.hypot(u, v)
  return { x: a[0] + (u / l) * 6, y: a[1] + (v / l) * 6 }
}
/** Two loops side by side at the top, left and right. A third is the end of the bight between them, and hangs beside the ropes. */
const eyes = (count: 2 | 3) => ([path]: P3[][]): Loop[] => {
  const middle = Math.floor(path.length / 2)
  const tops = [furthest(path, 0, -1, 0, middle), furthest(path, 0, -1, middle)].sort((a, b) => path[a][0] - path[b][0])
  const third = furthest(path, 0, 1, Math.min(...tops), Math.max(...tops))
  return [...tops, ...(count === 3 ? [third] : [])].map((tip, n) => ({ id: `eye${n + 1}`, at: inTurn(path, tip), turns: [{ strand: 0, tip }], threaded: true }))
}

/** A hitch round a bar. `loose` are its strands with the bar along the x axis, which tell what passes behind it. */
const round = (strands: P3[][], loose: P3[][], bar: P3[], loops: Loop[] = [], back = 0): Tied => {
  const all = inOrder([...strands, bar]).filter((p) => p.run.strand < strands.length)
  const behind = (p: Piece) => loose[p.run.strand].some((q, i, s) => i >= p.from && i < p.to && q[1] * s[i + 1][1] < 0 && q[2] < 0)
  const t: Tied = { strands, runs: [], behind: all.filter(behind).map((p) => p.run), loops }
  const end = strands[0].length - 1
  return split(t, all.filter((p) => !behind(p)), ...threads(strands, loops), ...(back ? [{ strand: 0, from: end - back, to: end }] : []))
}
const BAR: P3[] = Array.from({ length: 41 }, (_, i) => [i * 2 - 40, 0.01, 0])
/** A hitch round the x axis, placed by `fn` in the symbol. Its loaded strand is the first end. */
const hitch = (id: string, fn: (p: P3) => P3 = (p) => p, loose = KNOT_PATHS[id], back = 0): Tied => ({ ...round(loose.map((s) => s.map(fn)), loose, BAR.map(fn), [], back), ...(back ? {} : { hitch: true as const }) })
/** A hitch tied off with a slip loop, which hangs down beside the loaded strand. */
const tiedOff = (id: string): Tied => {
  const again = (strands: P3[][], loops: Loop[]): Tied => ({ ...round(strands, strands, BAR, loops), again, hitch: true })
  const strands = KNOT_PATHS[id].map((s) => s.map(([x, y, z]): P3 => [x - 5, y, z])), [path] = strands
  // The loaded strand may reach further down than the loop.
  const tip = furthest(path, 0, 1, Math.floor(path.length / 3))
  return again(strands, [{ id: 'eye', at: inTurn(path, tip), turns: [{ strand: 0, tip }], threaded: true }])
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

/** Turned so that the eye is at the top. */
const upright = ([x, y, z]: P3): P3 => [-y, x, z]

export const TIED = {
  'double-eight': tied('double-eight'), 'flat-overhand': tied('flat-overhand'),
  'bowline-bight': tied('bowline-bight', undefined, ([path]) => {
    const middle = Math.floor(path.length / 2)
    return [{ id: 'eye', at: { x: 0, y: 0 }, turns: [furthest(path, 0, 1, 0, middle), furthest(path, 0, 1, middle)].map((tip) => ({ strand: 0, tip })), threaded: true }]
  }),
  butterfly: tied('butterfly', ([x, y, z]) => [x, y + 30, z], eyeAtTop({ x: 0, y: -14 })),
  'clove-hitch': hitch('clove-hitch'), 'munter-hitch': hitch('munter-hitch', ([x, y, z]) => [x - 5, y, z]),
  'double-munter': hitch('double-munter', ([x, y, z]) => [x + 4, y, z]), 'munter-tied-off': tiedOff('munter-tied-off'), 'girth-hitch': hitch('girth-hitch'),
  'munter-mule-overhand': tiedOff('munter-mule-overhand'),
  halterbund: hitch('halterbund', ([x, y, z]) => [(x - 5) * CORD, y * CORD, z]),
  'double-eight-loops': tied('double-eight-loops', upright, eyes(2)), 'eight-three-loops': tied('eight-three-loops', upright, eyes(3)),
  'eight-bend-loop': tied('eight-bend-loop', upright, eyeAtTop({ x: 0, y: 0 })),
  'friction-hitch': cordLoop('friction-hitch'), autoblock: cordLoop('autoblock'),
  'load-sharing-knot': tied('load-sharing-knot', ([x, y, z]) => [y * SHARING.scale, SHARING.eye - x * SHARING.scale, z],
    (strands) => [{ id: 'eye', at: { x: 0, y: SHARING.eye }, turns: strands.map((path, strand) => ({ strand, tip: furthest(path, 0, 1) })), threaded: true }]),
}

/**
 * The knots for rope ends as symbols, to place on their own: upright, with the eye (or the knot) at the top round the
 * origin and the rope leaving downwards. The tail is the first end of the strand, the rope the last.
 */
export const END_TIED = Object.fromEntries(Object.entries(KNOTS).filter(([, k]) => !k.stitches).map(([end, k]) => {
  const strands = [k.path.map(([x, y, z]): P3 => [-y, x, z])]
  return [end, dressed(strands, LOOPS.has(end as RopeEnd) ? eyeAtTop({ x: 0, y: 0 })(strands) : [])]
})) as Record<string, Tied>

// ---------------------------------------------------------------- loops the author has moved

const symbolOf = (kind: string): Tied | undefined => (Object.hasOwn(TIED, kind) ? TIED[kind as keyof typeof TIED] : Object.hasOwn(END_TIED, kind) ? END_TIED[kind] : undefined)
/** The loops of a knot symbol that can be moved, where they are by default. */
export const loopsOf = (kind: string): Loop[] => symbolOf(kind)?.loops ?? []

interface Neck { x: number; y: number; ends: [number, number][] }
const necks = new Map<Loop, Neck>()
/** Where a loop leaves its knot: between the last crossings before and after its turn. Turns that share a bar cross there too. */
function neckOf(t: Tied, loop: Loop): Neck {
  const known = necks.get(loop)
  if (known) return known
  const atBar = (strand: number, i: number) => loop.turns.some((q) => q.strand === strand && Math.abs(q.tip - i) < 9)
  const ends = loop.turns.map(({ strand, tip }): [number, number] => {
    let low = 0, high = t.strands[strand].length - 1
    t.strands.forEach((o, m) => {
      for (const c of crossingsOf(t.strands[strand], o)) {
        if (atBar(strand, c.i) && atBar(m, c.j)) continue
        for (const at of m === strand ? [c.i, c.j] : [c.i]) {
          if (at < tip) low = Math.max(low, Math.ceil(at) + 1)
          else high = Math.min(high, Math.floor(at) - 1)
        }
      }
    })
    return [low, high]
  })
  const at = ends.flatMap((e, n) => e.map((i) => t.strands[loop.turns[n].strand][i]))
  const neck = { x: at.reduce((s, p) => s + p[0], 0) / at.length, y: at.reduce((s, p) => s + p[1], 0) / at.length, ends }
  necks.set(loop, neck)
  return neck
}

/** How short and how long a loop can be made, compared to the tied knot. */
export const LOOP_RANGE = { least: 0.6, most: 12 } as const
/** Where the bar of a moved loop lies: no nearer to the knot, and no further from it, than the loop allows. */
export function loopAt(kind: string, id: string, wish: Vec): Vec {
  const t = symbolOf(kind), loop = t?.loops.find((l) => l.id === id)
  if (!t || !loop) return wish
  const n = neckOf(t, loop), full = Math.hypot(loop.at.x - n.x, loop.at.y - n.y)
  const l = Math.hypot(wish.x - n.x, wish.y - n.y), k = Math.min(full * LOOP_RANGE.most, Math.max(full * LOOP_RANGE.least, l)) / (l || 1)
  return k === 1 ? wish : l < 1e-6 ? loop.at : { x: n.x + (wish.x - n.x) * k, y: n.y + (wish.y - n.y) * k }
}
/** The length of a loop compared to the tied knot, and where its bar lies at another length in the same direction. */
export function loopLength(kind: string, id: string, at?: Vec): number {
  const t = symbolOf(kind)!, loop = t.loops.find((l) => l.id === id)!, n = neckOf(t, loop), p = at ?? loop.at
  return Math.hypot(p.x - n.x, p.y - n.y) / Math.hypot(loop.at.x - n.x, loop.at.y - n.y)
}
export function loopOfLength(kind: string, id: string, at: Vec | undefined, length: number): Vec {
  const t = symbolOf(kind)!, loop = t.loops.find((l) => l.id === id)!, n = neckOf(t, loop), p = at ?? loop.at
  const k = length / loopLength(kind, id, p)
  return loopAt(kind, id, { x: n.x + (p.x - n.x) * k, y: n.y + (p.y - n.y) * k })
}

/**
 * Leads the strands of one loop from its neck to where its bar lies now. The turn round the bar keeps its shape; the
 * legs get longer, and bend just outside the knot into the new direction.
 */
function moveLoop(t: Tied, loop: Loop, to: Vec, lift: number): { strands: P3[][]; loops: Loop[] } {
  const n = neckOf(t, loop), full = Math.hypot(loop.at.x - n.x, loop.at.y - n.y)
  const d = { x: (loop.at.x - n.x) / full, y: (loop.at.y - n.y) / full }
  // The middle of the loop: a curve that leaves the neck as the loop did.
  const bend = Math.min(full * 0.35, 14), c = { x: n.x + d.x * bend, y: n.y + d.y * bend }
  const mid = Array.from({ length: 61 }, (_, i) => {
    const u = (i / 60) ** 2, v = 1 - u
    return { x: v * v * n.x + 2 * u * v * c.x + u * u * to.x, y: v * v * n.y + 2 * u * v * c.y + u * u * to.y }
  })
  const upTo = mid.reduce<number[]>((l, p, i) => [...l, i ? l[i - 1] + Math.hypot(p.x - mid[i - 1].x, p.y - mid[i - 1].y) : 0], [])
  const all = upTo[60], cap = Math.min(10, full / 2), stretch = (all - cap) / (full - cap)
  const place = ([x, y, z]: P3): P3 => {
    const s = (x - n.x) * d.x + (y - n.y) * d.y, side = (y - n.y) * d.x - (x - n.x) * d.y
    if (s <= 0) return [x, y, z]
    const along = s > full - cap ? all - (full - s) : s * stretch
    const i = Math.max(1, Math.min(60, upTo.findIndex((l) => l >= along) + 1 || 60)), a = mid[i - 1], b = mid[i], l = upTo[i] - upTo[i - 1]
    const e = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, on = along - upTo[i - 1]
    return [a.x + e.x * on - e.y * side, a.y + e.y * on + e.x * side, z + lift * Math.min(1, s / 6)]
  }
  const tips = new Map<string, number>()
  const strands = t.strands.map((path, strand) => {
    const spans = loop.turns.flatMap((q, k) => (q.strand === strand ? [n.ends[k]] : []))
    const out: P3[] = []
    path.forEach((p, i) => {
      const inside = (j: number) => spans.some(([a, b]) => j >= a && j <= b)
      tips.set(`${strand} ${i}`, out.length)
      out.push(inside(i) ? place(p) : p)
      // Longer legs get more points, so that they stay round.
      if (inside(i) && inside(i + 1)) for (let k = 1, m = Math.ceil(stretch); k < m; k++) out.push(place(p.map((v, q) => v + ((path[i + 1][q] - v) * k) / m) as P3))
    })
    return out
  })
  return { strands, loops: t.loops.map((l) => ({ ...l, at: l === loop ? to : l.at, turns: l.turns.map((q) => ({ ...q, tip: tips.get(`${q.strand} ${q.tip}`)! })) })) }
}

const moved = new Map<string, Tied>()
/** A knot symbol with its loops where the author put them. */
export function withLoops(kind: string, at: Record<string, Vec> | undefined): Tied | undefined {
  const base = symbolOf(kind), wishes = base?.loops.filter((l) => at?.[l.id])
  if (!base || !at || !wishes?.length) return base
  const key = `${kind} ${wishes.map((l) => `${l.id} ${at[l.id].x} ${at[l.id].y}`).join(' ')}`
  let made = moved.get(key)
  if (!made) {
    // Each moved loop lies over the knot, and over the loops before it.
    const next = wishes.reduce<{ strands: P3[][]; loops: Loop[] }>((t, { id }, n) => {
      const loop = t.loops.find((l) => l.id === id)!
      return moveLoop({ ...base, ...t }, loop, loopAt(kind, id, at[id]), 8 * (n + 1))
    }, base)
    made = (base.again ?? dressed)(next.strands, next.loops)
    if (moved.size > 200) moved.clear()
    moved.set(key, made)
  }
  return made
}

/** Whether a symbol is a hitch, which goes round the bar of a connector. */
export const isHitch = (kind: string): boolean => !!symbolOf(kind)?.hitch

/**
 * A hitch on a bar that is not straight, as at the end of a carabiner. `line` is the centre of the bar in symbol
 * coordinates, from left to right. What goes round the bar follows it; further down, and at its ends, where rope is
 * tied on, the hitch stays as it is.
 */
function onLine(t: Tied, line: Vec[], clip: Clip): Tied {
  const at = line.reduce<number[]>((l, p, i) => [...l, i ? l[i - 1] + Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y) : 0], [])
  const foot = line.reduce((best, p, i) => (Math.hypot(p.x, p.y) < Math.hypot(line[best].x, line[best].y) ? i : best), 0)
  const point = (s: number): Vec => {
    const i = Math.max(1, Math.min(line.length - 1, at.findIndex((l) => l >= s + at[foot]) === -1 ? line.length - 1 : at.findIndex((l) => l >= s + at[foot]))), a = line[i - 1], b = line[i], u = (s + at[foot] - at[i - 1]) / (at[i] - at[i - 1] || 1)
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }
  }
  const smooth = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c) }
  // The turns lean with the bar only a little: they hang down from it.
  const lead = (p: P3, share: number): P3 => {
    const c = point(p[0]), a = point(p[0] - 3), b = point(p[0] + 3), lean = 0.3 * Math.atan2(b.y - a.y, b.x - a.x), w = share * (1 - smooth((p[1] - 6) / 18))
    const x = c.x - Math.sin(lean) * p[1], y = c.y + Math.cos(lean) * p[1]
    return [p[0] + (x - p[0]) * w, p[1] + (y - p[1]) * w, p[2]]
  }
  const strands = t.strands.map((s) => {
    const run = s.reduce<number[]>((l, p, i) => [...l, i ? l[i - 1] + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1], p[2] - s[i - 1][2]) : 0], []), all = run[run.length - 1]
    return s.map((p, i) => lead(p, smooth(Math.min(run[i], all - run[i]) / 14)))
  })
  return { ...round(strands, t.strands, BAR.map((p) => lead(p, 1)), clip(strands, t.loops)), hitch: true as const }
}

/** The bar that a loop is clipped to, in symbol coordinates: its centre, closed, and half its thickness. */
export interface BarIn { ring: Vec[]; half: number }
type Clip = (strands: P3[][], loops: Loop[]) => Loop[]
/** How far a point lies from the middle of the bar: more than 0 in the opening of the connector, less outside. */
function depth([x, y]: P3, { ring }: BarIn): number {
  let inside = false, d = Infinity
  ring.forEach((b, i) => {
    const a = ring[(i || ring.length) - 1], u = b.x - a.x, v = b.y - a.y
    if (a.y > y !== b.y > y && x < (u * (y - a.y)) / v + a.x) inside = !inside
    const t = Math.min(1, Math.max(0, ((x - a.x) * u + (y - a.y) * v) / (u * u + v * v || 1)))
    d = Math.min(d, Math.hypot(a.x + u * t - x, a.y + v * t - y))
  })
  return inside ? d : -d
}
/** Half the thickness of the rope of a knot symbol. */
const HALF = 3
/** The place in a turn that lies deepest in the opening. */
const deepest = (path: P3[], tip: number, bar: BarIn) => {
  let best = tip
  for (let i = Math.max(1, tip - 8); i <= Math.min(path.length - 2, tip + 8); i++) if (depth(path[i], bar) > depth(path[best], bar) + 1e-6) best = i
  return best
}

const placed = new Map<string, Tied>()
/**
 * A knot as it lies on connectors: a hitch along its bar (`line`), and loops round the bars they are clipped to (`bars`,
 * by loop). A strand passes from the front to the back where it lies deepest in the opening, and comes out from behind
 * the bar where it is clear of it. Round a thick bar the loop reaches further.
 */
export function onConnectors(kind: string, loops: Record<string, Vec> | undefined, line: Vec[] | undefined, bars: Record<string, BarIn>): Tied | undefined {
  let t = withLoops(kind, loops)
  if (!t) return undefined
  const flat = (l: Vec[]) => l.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const key = `${kind} ${JSON.stringify(loops ?? 0)} ${line ? flat(line) : ''} ${Object.entries(bars).map(([id, b]) => `${id} ${b.half.toFixed(1)} ${flat(b.ring)}`).join(' ')}`
  const known = placed.get(key)
  if (known) return known
  const more = t.loops.flatMap((l): [string, Vec][] => {
    const bar = bars[l.id], { strand, tip } = l.turns[0], path = t!.strands[strand]
    const short = bar ? bar.half + HALF - depth(path[deepest(path, tip, bar)], bar) : 0, away = { x: path[tip][0] - l.at.x, y: path[tip][1] - l.at.y }, d = Math.hypot(away.x, away.y)
    return short > 0.6 && short < 12 && d > 0.1 ? [[l.id, loopAt(kind, l.id, { x: l.at.x + (away.x / d) * short, y: l.at.y + (away.y / d) * short })]] : []
  })
  if (more.length) t = withLoops(kind, { ...loops, ...Object.fromEntries(more) })!
  const clip: Clip = (strands, all) => all.map((l) => {
    const bar = bars[l.id]
    // A loop that comes from the other side does not go through the opening.
    if (!bar || !l.threaded || l.turns.some((q) => depth(strands[q.strand][q.tip], bar) <= 0)) return l
    return { ...l, behind: l.turns.map((q): Stretch => {
      const path = strands[q.strand], way = wayBehind(strands, l, q), from = deepest(path, q.tip, bar)
      // As far as the knot itself, which lies in front.
      // Turns of one loop may cross each other in the eye.
      const turning = (strand: number, i: number) => l.turns.some((o) => o.strand === strand && Math.abs(o.tip - i) < 16)
      const met = strands.flatMap((s, n) => crossingsOf(path, s).flatMap((c) => [...(turning(n, c.j) ? [] : [c.i]), ...(n === q.strand && !turning(n, c.i) ? [c.j] : [])])).filter((i) => (i - from) * way > 4)
      const stop = way > 0 ? Math.min(path.length - 2, ...met.map((i) => Math.floor(i) - 2)) : Math.max(1, ...met.map((i) => Math.ceil(i) + 2))
      let to = from + way
      while ((stop - to) * way > 0 && depth(path[to], bar) > -(bar.half + HALF + 0.5)) to += way
      return way > 0 ? { strand: q.strand, from, to } : { strand: q.strand, from: to, to: from }
    }) }
  })
  const made = line && t.hitch ? onLine(t, line, clip) : (t.again ?? dressed)(t.strands, clip(t.strands, t.loops))
  if (placed.size > 200) placed.clear()
  placed.set(key, made)
  return made
}

/** Ports that rope runs through or that hold it without a knot. */
const UNTIED = new Set(['mouth', 'hand', 'rope', 'slot', 'leg1', 'leg2', 'leg3', 'line', 'line1', 'line2', 'tail', 'tail1', 'tail2', 'start-tail', 'end-tail'])
export const defaultEnd = (port: { id: string; r: number } | undefined): RopeEnd =>
  port && !port.r && !UNTIED.has(port.id) ? 'eight-loop' : 'none'
