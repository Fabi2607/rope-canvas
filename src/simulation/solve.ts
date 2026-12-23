import type { Vec } from '../model/types'
import type { Network, Place } from './network'

/**
 * Finds where a system comes to rest: the state of least energy, of weights, stretched ropes and stiff joints. Newton's
 * method with damping, so that it also settles from a drawing that is far from balance.
 */

/**
 * Of a joint, in kN per unit of the drawing. It is soft, so that gear can swing a long way in few steps. Each round then
 * adds the force that a joint has taken up to what it holds by itself, until its two sides meet.
 */
const JOINT = 1.5
const GAP = 0.002
const EASE = 1e-7

export interface Rest {
  /** How far each body's pivot has moved, and how far it has turned about it (in radians). */
  moves: { x: number; y: number; turn: number }[]
  ends: Vec[]
  /** In kN. */
  tension: number[]
  /** The force on each side `a` of a joint. */
  joint: Vec[]
  settled: boolean
  /** Bodies that nothing holds: they fall out of the picture. */
  falling: Set<number>
}

export function settle(net: Network, limit: number): Rest {
  const falling = unsupported(net), slipped = new Set<number>()
  for (;;) {
    const rest = relax(net, falling, slipped, limit)
    // An end cannot carry more than the pull on it: the rope has run out of what it goes through.
    const out = rest.lost.length ? [] : net.runs.flatMap((r, i) => (r.places.some((p) => p.free !== undefined && Math.abs(rest.tension[i] - Math.hypot(net.pulls[p.free].force.x, net.pulls[p.free].force.y)) > 0.01) && rest.tension[i] > 0.01 ? [i] : []))
    if (out.length) { out.forEach((i) => slipped.add(i)); unsupported({ ...net, runs: net.runs.filter((_, i) => !slipped.has(i)) }).forEach((i) => falling.add(i)); continue }
    if (!rest.lost.length) return { ...rest, falling }
    rest.lost.forEach((i) => falling.add(i))
  }
}

/** Bodies without a way to anything firm. */
function unsupported({ bodies, joints, runs }: Network): Set<number> {
  const root = bodies.map((_, i) => i), firm = new Set<number>()
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  const FIRM = root.push(root.length) - 1
  const tie = (places: Place[]) => {
    const of = places.filter((p) => p.free === undefined).map((p) => (p.body === undefined || bodies[p.body].fixed ? FIRM : p.body))
    of.slice(1).forEach((b) => { root[find(b)] = find(of[0]) })
  }
  joints.forEach((j) => tie([j.a, j.b]))
  runs.forEach((r) => tie(r.places))
  bodies.forEach((b, i) => { if (!b.fixed && find(i) !== find(FIRM)) firm.add(i) })
  return firm
}

function relax(net: Network, falling: Set<number>, slipped: Set<number>, limit: number): Omit<Rest, 'falling'> & { lost: number[] } {
  const { bodies, pulls } = net
  // Three numbers for each body that can move, two for each end that is pulled. A turn counts as a move of this radius.
  const RADIUS = 20
  let n = 0
  const slot = bodies.map((b, i) => (b.fixed || falling.has(i) ? -1 : (n += 3) - 3)), endSlot = pulls.map(() => (n += 2) - 2)
  const gone = (p: Place) => p.body !== undefined && falling.has(p.body)
  const joints = net.joints.map((j) => (gone(j.a) || gone(j.b) ? null : j)), runs = net.runs.map((r, i) => (slipped.has(i) || r.places.some(gone) ? null : r))
  const x = new Float64Array(n), taken = joints.map((): Vec => ({ x: 0, y: 0 }))

  const where = (p: Place, v: Float64Array): Vec => {
    if (p.free !== undefined) { const s = endSlot[p.free]; return { x: p.at.x + v[s], y: p.at.y + v[s + 1] } }
    if (p.body === undefined) return p.at
    const { gear: g, pivot } = bodies[p.body], s = slot[p.body], ax = p.at.x - pivot.x, ay = p.at.y - pivot.y
    if (s < 0) return { x: g.x + p.at.x, y: g.y + p.at.y }
    const c = Math.cos(v[s + 2] / RADIUS), d = Math.sin(v[s + 2] / RADIUS)
    return { x: g.x + pivot.x + v[s] + ax * c - ay * d, y: g.y + pivot.y + v[s + 1] + ax * d + ay * c }
  }
  /** Adds the slope of the energy at a place to those of what it belongs to. */
  const put = (p: Place, fx: number, fy: number, v: Float64Array, out: Float64Array) => {
    if (p.free !== undefined) { const s = endSlot[p.free]; out[s] += fx; out[s + 1] += fy; return }
    if (p.body === undefined || slot[p.body] < 0) return
    const { pivot } = bodies[p.body], ax = p.at.x - pivot.x, ay = p.at.y - pivot.y
    const s = slot[p.body], c = Math.cos(v[s + 2] / RADIUS), d = Math.sin(v[s + 2] / RADIUS)
    out[s] += fx; out[s + 1] += fy
    out[s + 2] += (fx * (-ax * d - ay * c) + fy * (ax * c - ay * d)) / RADIUS
  }
  const weights = bodies.map((b, i): Place => ({ body: i, at: b.centre }))
  const pull = (r: Network['runs'][number], pts: Vec[]) => {
    let l = 0
    for (let k = 1; k < pts.length; k++) l += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y)
    return { more: Math.max(0, l - r.length), t: (r.stiff * Math.max(0, l - r.length)) / r.length }
  }
  const energy = (v: Float64Array, slope?: Float64Array): number => {
    let e = 0
    bodies.forEach((b, i) => {
      if (slot[i] < 0 || !b.weight) return
      e -= b.weight * (where(weights[i], v).y - b.gear.y)
      if (slope) put(weights[i], 0, -b.weight, v, slope)
    })
    pulls.forEach((p, i) => { const s = endSlot[i]; e -= p.force.x * v[s] + p.force.y * v[s + 1]; if (slope) { slope[s] -= p.force.x; slope[s + 1] -= p.force.y } })
    for (const [k, j] of joints.entries()) {
      if (!j) continue
      const own = taken[k]
      const a = where(j.a, v), b = where(j.b, v), dx = a.x - b.x, dy = a.y - b.y
      e += (JOINT * (dx * dx + dy * dy)) / 2 + own.x * dx + own.y * dy
      if (slope) { const fx = own.x + JOINT * dx, fy = own.y + JOINT * dy; put(j.a, fx, fy, v, slope); put(j.b, -fx, -fy, v, slope) }
    }
    for (const r of runs) {
      if (!r) continue
      const pts = r.places.map((p) => where(p, v)), { more, t } = pull(r, pts)
      e += (t * more) / 2
      if (!slope || !t) continue
      for (let k = 1; k < pts.length; k++) {
        const dx = pts[k].x - pts[k - 1].x, dy = pts[k].y - pts[k - 1].y, l = Math.hypot(dx, dy)
        if (l < 1e-6) continue
        put(r.places[k], (t * dx) / l, (t * dy) / l, v, slope); put(r.places[k - 1], (-t * dx) / l, (-t * dy) / l, v, slope)
      }
    }
    return e
  }

  let damp = 1e-3, settled = n === 0, rounds = 0
  let e = energy(x), ease = EASE
  const g = new Float64Array(n), h = new Float64Array(n * n)
  for (let turn = 0; turn < 400 && !settled; turn++) {
    g.fill(0); energy(x, g)
    let worst = 0
    for (const s of g) worst = Math.max(worst, Math.abs(s))
    if (worst < ease) {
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
    if (lost.length) return { moves: [], ends: [], tension: [], joint: [], settled: false, lost }
  }
  return {
    moves: slot.map((s) => (s < 0 ? { x: 0, y: 0, turn: 0 } : { x: x[s], y: x[s + 1], turn: x[s + 2] / RADIUS })),
    ends: endSlot.map((s) => ({ x: x[s], y: x[s + 1] })),
    tension: runs.map((r) => (r ? pull(r, r.places.map((p) => where(p, x))).t : 0)),
    joint: joints.map((j, k) => { if (!j) return { x: 0, y: 0 }; return { x: -taken[k].x, y: -taken[k].y } }),
    settled, lost: [],
  }
}

/** Solves (h + damp) d = g by Cholesky's method. Null when that is not positive definite. */
function solveSym(h: Float64Array, g: Float64Array, n: number, damp: number): Float64Array | null {
  const l = new Float64Array(n * n), d = new Float64Array(n)
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = (h[i * n + j] + h[j * n + i]) / 2 + (i === j ? damp : 0)
    for (let k = 0; k < j; k++) s -= l[i * n + k] * l[j * n + k]
    if (i === j) { if (s <= 1e-12) return null; l[i * n + i] = Math.sqrt(s) } else l[i * n + j] = s / l[j * n + j]
  }
  for (let i = 0; i < n; i++) { let s = g[i]; for (let k = 0; k < i; k++) s -= l[i * n + k] * d[k]; d[i] = s / l[i * n + i] }
  for (let i = n - 1; i >= 0; i--) { let s = d[i]; for (let k = i + 1; k < n; k++) s -= l[k * n + i] * d[k]; d[i] = s / l[i * n + i] }
  return d
}
