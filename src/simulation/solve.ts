import { pullAt } from '../model/stretch'
import type { Vec } from '../model/types'
import type { Network, Place } from './network'

/**
 * Finds where a system comes to rest: the state of least energy, of weights, stretched ropes and joints. Newton's method
 * with damping, so that it also settles from a drawing that is far from balance.
 */

/**
 * Of a joint, in kN per unit of the drawing. It is soft, so that gear can swing a long way in few steps. Each round then
 * adds the force that a joint has taken up to what it holds by itself, until its two sides meet.
 */
const JOINT = 1.5
const GAP = 0.002
const EASE = 1e-7
/** Forces this small, in kN, do not matter once they get no smaller. */
const NIL = 1e-5
/** Keeps the pull of a rope smooth where a pulley runs right up to what the rope comes from. */
const TIP = 0.2
/** How long a stretch counts, and so which way and how hard its rope pulls at its ends for each kN of tension. */
const long = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y, TIP)
export const pullAlong = (a: Vec, b: Vec): Vec => { const l = long(a, b); return { x: (b.x - a.x) / l, y: (b.y - a.y) / l } }
/** A turn counts as a move of this radius. */
const RADIUS = 20

export interface Rest {
  /** How far each body's pivot has moved, and how far it has turned about it (in radians). */
  moves: { x: number; y: number; turn: number }[]
  /** For each run, the tension of each of its stretches, in kN. */
  tension: number[][]
  /** The force on each side `a` of a joint. */
  joint: Vec[]
  settled: boolean
  /** Bodies that nothing holds: they fall out of the picture. */
  falling: Set<number>
}

/** What goes further than `limit` is lost. */
export function settle(net: Network, limit: number): Rest {
  const falling = unsupported(net)
  for (;;) {
    const rest = relax(net, falling, limit)
    if (!rest.lost.length) return { ...rest, falling }
    rest.lost.forEach((i) => falling.add(i))
  }
}

/** Where a place is when its system rests. */
export function placeAt(net: Network, rest: Pick<Rest, 'moves'>, p: Place): Vec {
  if (p.body === undefined) return p.at
  const { gear: g, pivot } = net.bodies[p.body], m = rest.moves[p.body], c = Math.cos(m.turn), d = Math.sin(m.turn), x = p.at.x - pivot.x, y = p.at.y - pivot.y
  return { x: g.x + pivot.x + m.x + x * c - y * d, y: g.y + pivot.y + m.y + x * d + y * c }
}

/** Bodies without a way to anything firm. */
export function unsupported({ bodies, joints, runs }: Network): Set<number> {
  const root = bodies.map((_, i) => i), loose = new Set<number>()
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  const FIRM = root.push(root.length) - 1
  const tie = (places: Place[]) => {
    const of = places.map((p) => (p.body === undefined || bodies[p.body].fixed ? FIRM : p.body))
    of.slice(1).forEach((b) => { root[find(b)] = find(of[0]) })
  }
  joints.forEach((j) => tie([j.a, j.b]))
  runs.forEach((r) => tie(r.places))
  bodies.forEach((b, i) => { if (!b.fixed && find(i) !== find(FIRM)) loose.add(i) })
  return loose
}

function relax(net: Network, falling: Set<number>, limit: number): Omit<Rest, 'falling'> & { lost: number[] } {
  const { bodies } = net
  // Three numbers for each body that can move.
  let n = 0
  const slot = bodies.map((b, i) => (b.fixed || falling.has(i) ? -1 : (n += 3) - 3))
  const gone = (p: Place) => p.body !== undefined && falling.has(p.body)
  const joints = net.joints.map((j) => (gone(j.a) || gone(j.b) ? null : j))
  const runs = net.runs.map((r) => (r.places.some(gone) ? null : r))
  const x = new Float64Array(n), taken = joints.map((): Vec => ({ x: 0, y: 0 }))

  const where = (p: Place, v: Float64Array): Vec => {
    if (p.body === undefined) return p.at
    const { gear: g, pivot } = bodies[p.body], s = slot[p.body], ax = p.at.x - pivot.x, ay = p.at.y - pivot.y
    if (s < 0) return { x: g.x + p.at.x, y: g.y + p.at.y }
    const c = Math.cos(v[s + 2] / RADIUS), d = Math.sin(v[s + 2] / RADIUS)
    return { x: g.x + pivot.x + v[s] + ax * c - ay * d, y: g.y + pivot.y + v[s + 1] + ax * d + ay * c }
  }
  /** Adds the slope of the energy at a place to those of what it belongs to. */
  const put = (p: Place, fx: number, fy: number, v: Float64Array, out: Float64Array) => {
    if (p.body === undefined || slot[p.body] < 0) return
    const { pivot } = bodies[p.body], ax = p.at.x - pivot.x, ay = p.at.y - pivot.y
    const s = slot[p.body], c = Math.cos(v[s + 2] / RADIUS), d = Math.sin(v[s + 2] / RADIUS)
    out[s] += fx; out[s + 1] += fy
    out[s + 2] += (fx * (-ax * d - ay * c) + fy * (ax * c - ay * d)) / RADIUS
  }
  const weights = bodies.map((b, i): Place => ({ body: i, at: b.centre }))
  type Live = NonNullable<(typeof runs)[number]>
  const pull = (r: Live, pts: Vec[]) => {
    let l = 0
    // What the smoothing adds to a stretch as drawn is no stretch of the rope.
    for (let k = 1; k < pts.length; k++) l += long(pts[k - 1], pts[k]) - Math.hypot(r.parts[k - 1], TIP) + r.parts[k - 1]
    if (r.held !== undefined) return { e: r.held * l, t: r.held }
    const { force: t, work } = pullAt(r.give, (100 * (l - r.length)) / r.length)
    return { e: (work * r.length) / 100, t }
  }
  const energy = (v: Float64Array, slope?: Float64Array): number => {
    let e = 0
    bodies.forEach((b, i) => {
      if (slot[i] < 0 || !b.weight) return
      e -= b.weight * (where(weights[i], v).y - b.gear.y)
      if (slope) put(weights[i], 0, -b.weight, v, slope)
    })
    for (const [k, j] of joints.entries()) {
      if (!j) continue
      const own = taken[k]
      const a = where(j.a, v), b = where(j.b, v), dx = a.x - b.x, dy = a.y - b.y
      e += (JOINT * (dx * dx + dy * dy)) / 2 + own.x * dx + own.y * dy
      if (slope) { const fx = own.x + JOINT * dx, fy = own.y + JOINT * dy; put(j.a, fx, fy, v, slope); put(j.b, -fx, -fy, v, slope) }
    }
    for (const r of runs) {
      if (!r) continue
      const pts = r.places.map((p) => where(p, v)), { e: own, t } = pull(r, pts)
      e += own
      if (!slope || !t) continue
      for (let k = 1; k < pts.length; k++) {
        const u = pullAlong(pts[k - 1], pts[k])
        put(r.places[k], t * u.x, t * u.y, v, slope); put(r.places[k - 1], -t * u.x, -t * u.y, v, slope)
      }
    }
    return e
  }

  let damp = 1e-3, settled = n === 0, rounds = 0
  let e = energy(x), ease = EASE, best = Infinity, idle = 0
  const g = new Float64Array(n), h = new Float64Array(n * n)
  for (let turn = 0; turn < 400 && !settled; turn++) {
    g.fill(0); energy(x, g)
    let worst = 0
    for (const s of g) worst = Math.max(worst, Math.abs(s))
    idle = worst < best / 2 ? 0 : idle + 1
    best = Math.min(best, worst)
    // Gear on slack ropes has no place of its own, and may go round and round with next to no force on it.
    if (worst < ease || (worst < NIL && idle > 30)) {
      best = Infinity; idle = 0
      let gap = 0
      joints.forEach((j, k) => {
        if (!j) return
        const a = where(j.a, x), b = where(j.b, x), dx = a.x - b.x, dy = a.y - b.y
        gap = Math.max(gap, Math.hypot(dx, dy))
        taken[k] = { x: taken[k].x + JOINT * dx, y: taken[k].y + JOINT * dy }
      })
      if (gap < GAP) { settled = true; break }
      if (++rounds > 60) break
      e = energy(x)
      continue
    }
    // How the slope changes, from small steps to both sides.
    const step = 1e-4, one = new Float64Array(n), two = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      const keep = x[i]
      one.fill(0); two.fill(0)
      x[i] = keep + step; energy(x, one)
      x[i] = keep - step; energy(x, two)
      x[i] = keep
      for (let k = 0; k < n; k++) h[i * n + k] = (one[k] - two[k]) / (2 * step)
    }
    let moved = false
    for (let tries = 0; tries < 40; tries++) {
      const d = solveSym(h, g, n, damp)
      if (d) {
        let far = 0
        for (const s of d) far = Math.max(far, Math.abs(s))
        const k = far > 30 ? 30 / far : 1, next = x.map((s, i) => s - k * d[i]), after = energy(next)
        if (after < e - 1e-14 * Math.abs(e) || (far < 1e-6 && after <= e + 1e-9)) {
          x.set(next); e = after; damp = Math.max(1e-9, damp / 8); moved = true
          break
        }
      }
      damp = Math.max(damp * 6, 1e-9)
    }
    // As near as the numbers allow: the rounds go on from here.
    if (!moved) { if (worst > 1e-4) break; ease = worst * 1.5; continue }
    const lost = bodies.flatMap((_, i) => (slot[i] >= 0 && Math.hypot(x[slot[i]], x[slot[i] + 1]) > limit ? [i] : []))
    if (lost.length) return { moves: [], tension: [], joint: [], settled: false, lost }
  }
  return {
    moves: slot.map((s) => (s < 0 ? { x: 0, y: 0, turn: 0 } : { x: x[s], y: x[s + 1], turn: x[s + 2] / RADIUS })),
    tension: net.runs.map((o, i) => { const r = runs[i], t = r ? pull(r, r.places.map((p) => where(p, x))).t : 0; return o.parts.map(() => t) }),
    joint: joints.map((j, k) => (j ? { x: -taken[k].x, y: -taken[k].y } : { x: 0, y: 0 })),
    settled, lost: [],
  }
}

/** Solves (h + damp) d = g. Null when that is not positive definite. */
function solveSym(h: Float64Array, g: Float64Array, n: number, damp: number): Float64Array | null {
  const l = new Float64Array(n * n)
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) l[i * n + j] = (h[i * n + j] + h[j * n + i]) / 2 + (i === j ? damp : 0)
  return cholesky(l, g, n, 1e-12)
}
/**
 * Solves a symmetric system by Cholesky's method, from its lower half, which is overwritten. Null when it is not positive definite.
 * What has nothing to do with each other leaves zeros at the start of a row. They stay zero, and are left out.
 */
export function cholesky(l: Float64Array, g: Float64Array, n: number, least: number): Float64Array | null {
  const d = new Float64Array(n), first = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    let f = 0
    while (f < i && l[i * n + f] === 0) f++
    first[i] = f
    for (let j = f; j <= i; j++) {
      let s = l[i * n + j]
      for (let k = Math.max(f, first[j]); k < j; k++) s -= l[i * n + k] * l[j * n + k]
      if (i === j) { if (s <= least) return null; l[i * n + i] = Math.sqrt(s) } else l[i * n + j] = s / l[j * n + j]
    }
  }
  for (let i = 0; i < n; i++) { let s = g[i]; for (let k = first[i]; k < i; k++) s -= l[i * n + k] * d[k]; d[i] = s / l[i * n + i] }
  for (let i = n - 1; i >= 0; i--) { d[i] /= l[i * n + i]; for (let k = first[i]; k < i; k++) d[k] -= l[i * n + k] * d[i] }
  return d
}
