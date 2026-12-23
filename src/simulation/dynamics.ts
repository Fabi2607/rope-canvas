import { dist, itemsBox } from '../model/geometry'
import { pullAt } from '../model/stretch'
import type { Item, Vec } from '../model/types'
import { GRAVITY, networkOf, type Hand, type Network, type Run } from './network'
import { placeAt, settle, unsupported, type Rest } from './solve'

/**
 * A second way to reckon what pulls do, to check `haul.ts` against; the app does not use it. It takes one small step in
 * time from rest, for all bodies and ropes at once: ropes only pull, rope slips past something once friction can take no
 * more, and a capture stops it one way. What gets under way shows by how far it goes in that step. Nothing here knows of
 * paths, or of which hand moves what. It shares with the app how a drawing is read and where it hangs with all hands holding.
 *
 * The step is that of implicit time-stepping: it ends where the energy, with what it takes to set masses moving, is least.
 */

/** How far a body falls freely in the step, in the lengths of the drawing. Loads hardly leave their place in it. */
const FALL = 2
/** Ropes are this much stiffer in the step than they are, so that what they stretch does not pass for motion. What share each takes stays the same. */
const STIFF = 3000
const JOINT = 2e4
/** So much slip, in lengths of rope, brings up all of the friction. */
const SLIP = 1e-3
/** Of what weighs nothing, to know where it goes, in kN. */
const LIGHT = 1e-5
const RADIUS = 20
const TIP = 0.2
/** Beyond this, rope that runs through something without a hand on it does not come to rest nearby. */
const NEAR = 60

export interface Motion { id: string; /** Mass times acceleration, in kN. */ force: Vec; /** In m/s². */ acceleration: number }
export interface Moment {
  settled: boolean
  moving: Motion[]
  /** For each run of the network, the tension of its stretches. */
  tension: number[][]
  /** The pull on what stands firm: gear, and ends and edges by their rope. */
  reactions: Map<string, Vec>
  /** How much rope each hand that pulls takes in, as a share of what a body falls freely. */
  taken: Map<string, number>
  net: Network
  /** Where everything is at the end of the step. */
  pose: Pick<Rest, 'moves'>
}

type Step = Moment & { state: State; pose: Rest }
interface State { tension: number[][]; friction: number[][] }

export function momentOf(items: Item[]): Moment {
  const net = networkOf(items), pose = poseOf(net, items)
  if (!pose) return { settled: false, moving: [], tension: [], reactions: new Map(), taken: new Map(), net, pose: { moves: [] } }
  const hanging = step(net, pose, new Map())
  const pulls = pullsOf(net, hanging.state)
  if (!hanging.settled || (!pulls.size && !hanging.moving.length)) return hanging
  return follow(net, pulls, pulls.size ? step(net, pose, pulls, hanging.state) : hanging)
}

/**
 * Light gear and slack rope find a new place first, which lets loads go a little way too. So the step is repeated, from
 * rest each time, until nothing moves any more, or a load has gone too far to call that settling. What moves then is told
 * as of the first step in which it did so as it does in the end.
 */
function follow(net: Network, pulls: Map<Hand, number>, first: Step): Step {
  const all = [first]
  let gone = 0
  for (let k = 0; k < 40 && gone < NEAR; k++) {
    const last = all.at(-1)!, next = last.settled && last.moving.length ? step(net, last.pose, pulls, last.state, 3 * FALL) : null
    if (!next) return last
    all.push(next)
    gone += Math.max(0, ...next.moving.map((m) => (m.acceleration / GRAVITY) * 3 * FALL))
  }
  const end = all.at(-1)!, like = (s: Step) => s.moving.length === end.moving.length && s.moving.every((m, i) => Math.hypot(m.force.x - end.moving[i].force.x, m.force.y - end.moving[i].force.y) < 0.1 * Math.hypot(end.moving[i].force.x, end.moving[i].force.y))
  return all.find(like)!
}

/** Of a person in the middle of a rope, the pull goes to the side that carries more, or else to where something hangs. */
function pullsOf(net: Network, s: State): Map<Hand, number> {
  const all = new Map<Hand, number>(), t = (h: Hand) => s.tension[h.run].at(h.last ? -1 : 0)! + (net.runs[h.run].places.at(h.last ? 0 : -1)!.body === undefined ? 0 : 1e-3)
  for (const id of new Set(net.hands.map((h) => h.id))) {
    const own = net.hands.filter((h) => h.id === id && h.pull !== undefined)
    if (own.length) { const h = own.reduce((a, b) => (t(b) > t(a) ? b : a)); all.set(h, h.pull!) }
  }
  return all
}

/** Where everything hangs with all hands holding. Rope that would run on and on is held where it is drawn. */
function poseOf(net: Network, items: Item[]): Rest | null {
  const box = itemsBox(items) ?? { w: 0, h: 0 }, limit = 6000 + 1.5 * Math.hypot(box.w, box.h), alone = unsupported(net)
  const locks = net.runs.map(() => new Set<number>())
  for (let round = 0; round < 12; round++) {
    const runs = net.runs.flatMap((r, i) => split(r, locks[i])), rest = settle({ ...net, runs }, limit)
    if (rest.falling.size > alone.size) {
      if (net.runs.every((r, i) => locks[i].size === r.passes.length)) return null
      net.runs.forEach((r, i) => r.passes.forEach((_, k) => locks[i].add(k)))
      continue
    }
    if (!rest.settled) return null
    let most = 0, at: [number, number] | null = null
    net.runs.forEach((r, i) => {
      if (!r.passes.length || r.places.some((p) => p.body !== undefined && rest.falling.has(p.body))) return
      const line = r.places.map((p) => placeAt(net, rest, p)), ls = line.slice(1).map((b, k) => dist(line[k], b)), all = ls.reduce((a, b) => a + b, 0) || 1
      let gone = 0
      r.passes.forEach((_, k) => { gone += r.parts[k] - (ls[k] * r.length) / all; const far = Math.abs(gone) - NEAR - Math.max(0, all - r.length); if (!locks[i].has(k) && far > most) { most = far; at = [i, k] } })
    })
    if (!at) return rest
    locks[at[0]].add(at[1])
  }
  return null
}
function split(r: Run, locks: Set<number>): Run[] {
  const cuts = [0, ...[...locks].sort((a, b) => a - b).map((k) => k + 1), r.places.length - 1]
  return cuts.slice(1).map((b, i) => { const a = cuts[i], parts = r.parts.slice(a, b); return { ...r, places: r.places.slice(a, b + 1), parts, length: parts.reduce((x, y) => x + y, 0), passes: r.passes.slice(a, b - 1) } })
}

function step(net: Network, pose: Rest, pulls: Map<Hand, number>, from?: State, fall = FALL): Step {
  const { bodies } = net
  let n = 0
  const slot = bodies.map((b) => (b.fixed || (from && b.gear.load?.jammed) ? -1 : (n += 3) - 3)), slips = net.runs.map((r) => (n += r.passes.length) - r.passes.length)
  const x = new Float64Array(n)
  /** A place, how it moves with the turn of its body, and that once more. */
  const spot = (p: { body?: number; at: Vec }, v: Float64Array) => {
    if (p.body === undefined) return { ...p.at, s: -1, tx: 0, ty: 0 }
    const s = slot[p.body], b = bodies[p.body], m = pose.moves[p.body], turn = m.turn + (s < 0 ? 0 : v[s + 2] / RADIUS), c = Math.cos(turn), d = Math.sin(turn), ax = p.at.x - b.pivot.x, ay = p.at.y - b.pivot.y, rx = ax * c - ay * d, ry = ax * d + ay * c
    return { x: b.gear.x + b.pivot.x + m.x + (s < 0 ? 0 : v[s]) + rx, y: b.gear.y + b.pivot.y + m.y + (s < 0 ? 0 : v[s + 1]) + ry, s, tx: -ry / RADIUS, ty: rx / RADIUS }
  }
  type Spot = ReturnType<typeof spot>
  const centres = bodies.map((b, i) => ({ body: i, at: b.centre })), start = centres.map((c) => spot(c, x))
  const gaps = net.joints.map((j) => { const a = spot(j.a, x), b = spot(j.b, x); return { x: a.x - b.x, y: a.y - b.y } })
  const pulled = new Map([...pulls].map(([h, t]) => [`${h.run}/${h.last ? net.runs[h.run].parts.length - 1 : 0}`, t]))
  const ropes = net.runs.map((r, i) => {
    const spots = r.places.map((p) => spot(p, x)), long = r.parts.map((_, k) => Math.hypot(spots[k + 1].x - spots[k].x, spots[k + 1].y - spots[k].y, TIP)), own = r.parts.map((p) => Math.max(p, 1))
    // What rope there is more of than its way hangs slack in all stretches alike.
    const over = r.parts.map((p, k) => (from ? stretchFor(r.give, from.tension[i][k]) * own[k] / 100 : long[k] - Math.hypot(p, TIP)))
    if (from && from.tension[i].every((t) => t < 1e-6)) { const slack = Math.min(0, long.reduce((a, b) => a + b, 0) - r.length); over.forEach((_, k) => { over[k] = slack * own[k] / own.reduce((a, b) => a + b, 0) }) }
    const keeps = r.passes.map((p, k) => {
      const [a, b, c] = spots.slice(k, k + 3), u = { x: b.x - a.x, y: b.y - a.y }, w = { x: c.x - b.x, y: c.y - b.y }, l = Math.hypot(u.x, u.y) * Math.hypot(w.x, w.y)
      return Math.pow(p.keeps, (l > 1e-6 ? Math.acos(Math.max(-1, Math.min(1, (u.x * w.x + u.y * w.y) / l))) : 0) / Math.PI)
    })
    return { r, long, own, over, keeps, most: r.passes.map(() => [0, 0]), was: from?.friction[i] ?? r.passes.map(() => 0), pull: r.parts.map((_, k) => pulled.get(`${i}/${k}`)) }
  })
  const stretchOf = (i: number, k: number, long: number, v: Float64Array) => { const o = ropes[i], s = slips[i]; return o.over[k] + STIFF * (long - o.long[k]) + (k < o.r.passes.length ? v[s + k] : 0) - (k ? v[s + k - 1] : 0) }
  const tensionOf = (i: number, k: number, over: number) => {
    const o = ropes[i], fixed = o.pull[k]
    if (fixed !== undefined) return { t: fixed, e: fixed * over, k: 0 }
    if (over <= 0) return { t: 0, e: 0, k: 0 }
    const scale = 100 / o.own[k], at = pullAt(o.r.give, over * scale), next = pullAt(o.r.give, over * scale + 1e-4)
    return { t: at.force, e: at.work / scale, k: ((next.force - at.force) / 1e-4) * scale }
  }
  let slip = SLIP
  /** What friction adds from one stretch to the next once rope has slipped so far, and how much more with more slip. */
  const drag = (i: number, k: number, s: number) => {
    const o = ropes[i], { lets, stops } = o.r.passes[k], [back, on] = o.most[k], steep = Math.max(0.1, back, on) / slip, f = o.was[k] + steep * s
    const low = stops && lets !== -1 ? -Infinity : -back, high = stops && lets !== 1 ? Infinity : on
    // Where friction is less than before, it goes down to that at once.
    const a = Math.max(low, Math.min(high, f))
    const edge = (a - o.was[k]) / steep
    return { f: a, k: a === f ? steep : 0, e: a === f ? o.was[k] * s + (steep * s * s) / 2 : o.was[k] * edge + (steep * edge * edge) / 2 + a * (s - edge) }
  }

  const energy = (v: Float64Array, g?: Float64Array, h?: Float64Array): number => {
    let e = 0
    /** A force `f` between two places along `u`, that grows by `k` along it, and turns with them. */
    const pair = (a: Spot, b: Spot, fx: number, fy: number, kxx: number, kxy: number, kyy: number) => {
      if (!g || !h) return
      const ends = [[a, -1], [b, 1]] as const
      for (const [p, sp] of ends) {
        if (p.s < 0) continue
        g[p.s] += sp * fx; g[p.s + 1] += sp * fy; g[p.s + 2] += sp * (fx * p.tx + fy * p.ty)
        // A place on a turning body goes round its pivot.
        h[(p.s + 2) * n + p.s + 2] += (sp * (-fx * p.ty + fy * p.tx)) / RADIUS
        for (const [q, sq] of ends) {
          if (q.s < 0) continue
          const s = sp * sq, col = [[kxx, kxy], [kxy, kyy], [kxx * q.tx + kxy * q.ty, kxy * q.tx + kyy * q.ty]]
          for (let j = 0; j < 3; j++) { const [cx, cy] = col[j]; h[p.s * n + q.s + j] += s * cx; h[(p.s + 1) * n + q.s + j] += s * cy; h[(p.s + 2) * n + q.s + j] += s * (cx * p.tx + cy * p.ty) }
        }
      }
    }
    bodies.forEach((b, i) => {
      if (slot[i] < 0) return
      const c = spot(centres[i], v), o: Spot = { ...start[i], s: -1, tx: 0, ty: 0 }, w = Math.max(b.weight, LIGHT) / fall, dx = c.x - o.x, dy = c.y - o.y, s = slot[i]
      e += (w * (dx * dx + dy * dy)) / 2 - b.weight * dy + (w * v[s + 2] ** 2) / 2
      pair(o, c, w * dx, w * dy - b.weight, w, 0, w)
      if (g && h) { g[s + 2] += w * v[s + 2]; h[(s + 2) * n + s + 2] += w }
    })
    net.joints.forEach((j, k) => {
      const a = spot(j.a, v), b = spot(j.b, v), dx = b.x - a.x + gaps[k].x, dy = b.y - a.y + gaps[k].y
      e += (JOINT * (dx * dx + dy * dy)) / 2
      pair(a, b, JOINT * dx, JOINT * dy, JOINT, 0, JOINT)
    })
    ropes.forEach(({ r }, i) => {
      const spots = r.places.map((p) => spot(p, v)), at = slips[i]
      r.parts.forEach((_, k) => {
        const [a, b] = [spots[k], spots[k + 1]], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy, TIP), ux = dx / l, uy = dy / l, { t, e: own, k: stiff } = tensionOf(i, k, stretchOf(i, k, l, v))
        // The work in the lengths of the drawing.
        e += own / STIFF
        if (!g || !h) return
        const c = stiff * STIFF, q = t / l
        pair(a, b, t * ux, t * uy, c * ux * ux + q * (1 - ux * ux), (c - q) * ux * uy, c * uy * uy + q * (1 - uy * uy))
        const slip = [[k < r.passes.length ? at + k : -1, 1], [k ? at + k - 1 : -1, -1]] as const
        for (const [s, sign] of slip) {
          if (s < 0) continue
          g[s] += (sign * t) / STIFF
          for (const [z, other] of slip) if (z >= 0) h[s * n + z] += (sign * other * stiff) / STIFF
          for (const [p, sp] of [[a, -1], [b, 1]] as const) if (p.s >= 0) [ux, uy, ux * p.tx + uy * p.ty].forEach((c, j) => { const y = sign * sp * stiff * c; h[s * n + p.s + j] += y; h[(p.s + j) * n + s] += y })
        }
      })
      r.passes.forEach((_, k) => { const s = at + k, d = drag(i, k, v[s]); e += d.e / STIFF; if (g && h) { g[s] += d.f / STIFF; h[s * n + s] += d.k / STIFF } })
    })
    return e
  }
  const tensions = (v: Float64Array) => ropes.map(({ r }, i) => { const s = r.places.map((p) => spot(p, v)); return r.parts.map((_, k) => tensionOf(i, k, stretchOf(i, k, Math.hypot(s[k + 1].x - s[k].x, s[k + 1].y - s[k].y, TIP), v)).t) })

  // Slip is reckoned in other lengths than motion.
  const unit = Float64Array.from({ length: n }, (_, i) => (i >= (slips[0] ?? n) ? Math.sqrt(STIFF) : 1)), spare = new Float64Array(n), room = new Float64Array(n * n)
  const forces = (v: Float64Array) => { spare.fill(0); energy(v, spare, room); return missing(spare) }
  /** The largest force that is out of balance, of friction to a tenth as fine. */
  const missing = (g: Float64Array) => g.reduce((m, f, i) => Math.max(m, Math.abs(f) * (unit[i] > 1 ? STIFF / 10 : 1)), 0)
  // Each rope starts with the same tension all along.
  if (!from) ropes.forEach((o, i) => {
    const all = o.over.reduce((a, b) => a + b, 0) / o.own.reduce((a, b) => a + b, 0)
    let s = 0
    o.r.passes.forEach((_, k) => { s += all * o.own[k] - o.over[k]; x[slips[i] + k] = s })
  })
  /** The least energy, with the most that friction can take as it is known so far. */
  const least = (): boolean => {
    const g = new Float64Array(n), h = new Float64Array(n * n)
    let damp = 1e-9, best = Infinity, idle = 0
    for (let turn = 0; turn < 300; turn++) {
      g.fill(0); h.fill(0)
      const e = energy(x, g, h)
      const worst = missing(g)
      for (let i = 0; i < n; i++) { g[i] *= unit[i]; for (let j = 0; j < n; j++) h[i * n + j] *= unit[i] * unit[j] }
      idle = worst < best / 2 ? 0 : idle + 1
      best = Math.min(best, worst)
      // As near as the numbers allow.
      if (worst < 1e-8 || (worst < 1e-6 && idle > 3) || (worst < 1e-4 && idle > 12)) return true
      let moved = false
      for (let tries = 0; tries < 30 && !moved; tries++) {
        const d = solve(h, g, n, damp)
        if (d) for (let k = 1; k > 1e-4 && !moved; k /= 2) {
          const next = x.map((s, i) => s - k * d[i] * unit[i])
          let gain = 0
          for (let i = 0; i < n; i++) gain += d[i] * g[i]
          const after = energy(next)
          // Where the energy hardly differs, the forces tell which is nearer.
          if (after <= e - 1e-4 * k * gain || (Math.abs(after - e) < 1e-10 && forces(next) < worst)) { x.set(next); moved = true; 
            // Short steps mean that ropes go slack and taut on the way: then with more care.
            damp = k < 0.2 ? Math.min(1, Math.max(1e-8, damp * 10)) : Math.max(1e-10, damp / 10)
          }
        }
        if (!moved) damp *= 10
      }
      if (!moved) return worst < 1e-4
    }
    return false
  }
  // How much friction takes depends on the tension, and that on the friction.
  let settled = n === 0, t = tensions(x)
  for (let round = 0; round < 80 && !settled; round++) {
    let off = 0
    ropes.forEach((o, i) => o.r.passes.forEach((_, k) => {
      const next = [t[i][k] * (1 - o.keeps[k]), t[i][k + 1] * (1 - o.keeps[k])]
      next.forEach((m, z) => { off = Math.max(off, Math.abs(m - o.most[k][z])); o.most[k][z] = m })
    }))
    if (round && off < 1e-4) { settled = true; break }
    // The edges of friction are sharp, so it starts out softer.
    if (!round) for (slip = 1000 * SLIP; slip > 2 * SLIP; slip /= 10) least()
    slip = SLIP
    if (!least()) break
    t = tensions(x)
  }

  const reactions = new Map<string, Vec>(), add = (p: { body?: number; at: Vec }, fx: number, fy: number) => {
    const id = p.body === undefined ? net.holds.find((h) => h.at === p.at)?.rope : bodies[p.body].fixed ? bodies[p.body].gear.id : undefined
    if (id !== undefined) { const f = reactions.get(id) ?? { x: 0, y: 0 }; reactions.set(id, { x: f.x + fx, y: f.y + fy }) }
  }
  net.joints.forEach((j, k) => { const a = spot(j.a, x), b = spot(j.b, x), fx = JOINT * (b.x - a.x + gaps[k].x), fy = JOINT * (b.y - a.y + gaps[k].y); add(j.a, fx, fy); add(j.b, -fx, -fy) })
  net.runs.forEach((r, i) => { const s = r.places.map((p) => spot(p, x)); t[i].forEach((f, k) => { const dx = s[k + 1].x - s[k].x, dy = s[k + 1].y - s[k].y, l = Math.hypot(dx, dy, TIP); add(r.places[k], (f * dx) / l, (f * dy) / l); add(r.places[k + 1], (-f * dx) / l, (-f * dy) / l) }) })
  const taken = new Map([...pulls].map(([h]): [string, number] => {
    const k = h.last ? net.runs[h.run].parts.length - 1 : 0, s = [k, k + 1].map((z) => spot(net.runs[h.run].places[z], x))
    return [h.id, (ropes[h.run].over[k] - stretchOf(h.run, k, Math.hypot(s[1].x - s[0].x, s[1].y - s[0].y, TIP), x)) / STIFF / fall]
  }))
  // What is tied to nothing is only drawn there.
  const tied = new Set([...net.joints.flatMap((j) => [j.a, j.b]), ...net.runs.flatMap((r) => r.places)].map((p) => p.body))
  return {
    net, settled, tension: t, reactions, taken,
    moving: bodies.flatMap((b, i): Motion[] => {
      if (!b.weight || slot[i] < 0 || !tied.has(i)) return []
      const c = spot(centres[i], x), force = { x: ((c.x - start[i].x) / fall) * b.weight, y: ((c.y - start[i].y) / fall) * b.weight }, f = Math.hypot(force.x, force.y)
      return f > 0.01 * b.weight ? [{ id: b.gear.id, force, acceleration: (f / b.weight) * GRAVITY }] : []
    }),
    pose: { ...pose, moves: pose.moves.map((m, i) => (slot[i] < 0 ? m : { x: m.x + x[slot[i]], y: m.y + x[slot[i] + 1], turn: m.turn + x[slot[i] + 2] / RADIUS })) },
    state: { tension: t, friction: t.map((r) => r.slice(1).map((f, k) => f - r[k])) },
  }
}

/** The stretch in per cent at a tension, from the curve the step uses. */
function stretchFor(give: number, t: number): number {
  let [low, high] = [0, 100]
  if (t <= 0) return 0
  while (pullAt(give, high).force < t) high *= 2
  for (let k = 0; k < 60; k++) { const m = (low + high) / 2; if (pullAt(give, m).force < t) low = m; else high = m }
  return high
}
/** Solves (h + damp) d = g by Cholesky's method, each unknown in a scale of its own. Null when that is not positive definite. */
function solve(h: Float64Array, g: Float64Array, n: number, damp: number): Float64Array | null {
  const l = new Float64Array(n * n), d = new Float64Array(n), size = Float64Array.from({ length: n }, (_, i) => 1 / Math.sqrt(Math.max(Math.abs(h[i * n + i]), 1e-9)))
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = h[i * n + j] * size[i] * size[j] + (i === j ? damp : 0)
    for (let k = 0; k < j; k++) s -= l[i * n + k] * l[j * n + k]
    if (i === j) { if (s <= 1e-13) return null; l[i * n + i] = Math.sqrt(s) } else l[i * n + j] = s / l[j * n + j]
  }
  for (let i = 0; i < n; i++) { let s = g[i] * size[i]; for (let k = 0; k < i; k++) s -= l[i * n + k] * d[k]; d[i] = s / l[i * n + i] }
  for (let i = n - 1; i >= 0; i--) { let s = d[i]; for (let k = i + 1; k < n; k++) s -= l[k * n + i] * d[k]; d[i] = s / l[i * n + i] }
  return d.map((v, i) => v * size[i])
}
