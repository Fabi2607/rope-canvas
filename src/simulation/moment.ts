import { dist, itemsBox } from '../model/geometry'
import { pullAt, stretchAt } from '../model/stretch'
import type { Item, Vec } from '../model/types'
import { networkOf, type Hand, type Network, type Run } from './network'
import { cholesky, placeAt, settle, unsupported, type Rest } from './solve'

/**
 * What happens at the moment when hands pull or let go. It takes small steps in time, each from rest, for all bodies and
 * ropes at once: ropes only pull, rope slips past something once friction can take no more, and a capture stops it one
 * way. What gets under way shows by how far it goes in that step.
 *
 * The step is that of implicit time-stepping: it ends where the energy, with what it takes to set masses moving, is least.
 */

/** How far a body falls freely in the step, in the lengths of the drawing. Loads hardly leave their place in it. */
const FALL = 2
/** How far loads go in each further step. */
const GO = 6
/** The longest of those steps, as a free fall. */
const MOST = 300
/** The part of the weight under which a system hangs before it is loaded. */
const SLIGHT = 0.05
const JOINT = 2e4
/** So much slip, in lengths of rope, brings up all of the friction. */
const SLIP = 1e-3
/** Of what weighs nothing, to know where it goes, in kN. */
const LIGHT = 1e-5
const RADIUS = 20
const TIP = 0.2
/** Beyond this, rope that runs through something without a hand on it does not come to rest nearby. */
const NEAR = 60
/** Motion is even when the force that drives each load changes by no more than this share of its weight from step to step. */
const EVEN = 0.01
/** And when it stays so for this far. A load that falls until its rope is tight speeds up evenly too, but not for long. */
const LASTS = 30
/** A load that goes less far than this stays where it is, as far as one can see. */
const SHORT = 5

export interface Moment {
  net: Network
  rest: Rest
  /** The force that sets each body moving, in kN: its mass times its acceleration. Null for what stays. */
  drive: (Vec | null)[]
  /** Loads went a short way before they came to rest there. */
  shifted: boolean
  /** The hands that pull, and how hard in kN. */
  pulls: Map<Hand, number>
  /** Progress captures that hold more than friction would. */
  holding: string[]
}

interface State { tension: number[][]; friction: number[][] }
interface Step { rest: Rest; drive: (Vec | null)[]; state: State; holding: string[] }

export function momentOf(items: Item[]): Moment {
  const drawn = networkOf(items), read = { ...drawn, runs: tightened(drawn, items) }, net = { ...read, runs: rigged(read, items) }, pose = poseOf(net, items), none = net.bodies.map(() => null)
  if (!pose) return { net, rest: { moves: net.bodies.map(() => ({ x: 0, y: 0, turn: 0 })), tension: net.runs.map((r) => r.parts.map(() => 0)), joint: net.joints.map(() => ({ x: 0, y: 0 })), settled: false, falling: unsupported(net) }, drive: none, shifted: false, pulls: new Map(), holding: [] }
  const laden = step(net, pose, new Map()), hanging = follow(net, laden), pulls = pullsOf(net, hanging.state)
  // Of what does not rest without the pulls, they take hold where it is drawn.
  const from = hanging.drive.some(Boolean) ? laden : hanging, end = pulls.size && from.rest.settled ? follow(net, step(net, from.rest, pulls, from.state), pulls) : hanging
  const start = (pulls.size ? from.rest : pose).moves, shifted = !end.drive.some(Boolean) && net.bodies.some((b, i) => b.weight > 0 && !b.fixed && Math.hypot(end.rest.moves[i].x - start[i].x, end.rest.moves[i].y - start[i].y) > SHORT)
  return { net, rest: end.rest, drive: end.drive, shifted, pulls, holding: end.holding }
}

/**
 * Light gear and slack rope find a new place first, which lets loads go a little way too. So the step is repeated, from
 * rest each time, until nothing moves any more, or a load has gone too far to call that settling.
 *
 * In the first moment of setting off, light gear runs ahead of what hangs from it, and that pulls ropes tight or lets
 * them go slack for just that moment. As speed is dropped after each step, this dies out, and what is left is the motion
 * in which everything speeds up together. That one is told, from the first step after which it stays the same for a while.
 */
function follow(net: Network, first: Step, pulls = new Map<Hand, number>()): Step {
  // Without pulls the system takes up its load in one go: friction comes from how far rope has run since it was drawn.
  const loaded = pulls.size > 0
  /** The most that a load speeds up, as a share of free fall. */
  const pace = (s: Step) => Math.max(0, ...s.drive.map((f, i) => (f ? Math.hypot(f.x, f.y) / net.bodies[i].weight : 0)))
  /** How much the drive of a load differs, at most, as a share of its weight. */
  const differs = (a: Step, b: Step) => Math.max(0, ...net.bodies.map((o, i) => (o.weight ? Math.hypot((a.drive[i]?.x ?? 0) - (b.drive[i]?.x ?? 0), (a.drive[i]?.y ?? 0) - (b.drive[i]?.y ?? 0)) / o.weight : 0)))
  /** The first step of the motion that is even so far, how far loads had gone by then, and whether it has lasted. */
  let now = first, even = first, since = 0, lasts = false, gone = 0, fall = FALL
  for (let k = 0; k < 40 && gone < (lasts ? NEAR : 2 * NEAR); k++) {
    // About as far each time, however slowly it goes.
    const was = fall
    fall = Math.min(MOST, GO / pace(now))
    // What is left over in the end is small, but it counts once more, in a step long enough to use it up.
    if (!now.rest.settled || (!pace(now) && was === MOST)) return now
    const next = step(net, now.rest, pulls, loaded ? now.state : undefined, fall)
    gone += pace(next) * fall
    if (!lasts && differs(now, next) > EVEN) { even = next; since = gone }
    if (gone - since > LASTS) lasts = true
    now = next
  }
  return gone < NEAR ? now : even
}

/**
 * Lines have the tension entered for them once they hang on their anchors, before anything weighs on them. Slings
 * stretch and gear lines up with the pull, so the ends of a line come closer than drawn. This finds where they are while
 * the line is pulled with that force, and from the way that is left how long its rope is.
 */
function tightened(net: Network, items: Item[]): Run[] {
  const light = net.bodies.map((b) => ({ ...b, weight: 0 })), apart = jointed(net), over = new Set<number>()
  // Rope between two pieces of gear that are joined, such as the tail of a line, cannot be tightened.
  net.runs.forEach((r, i) => { const [a, b] = [r.places[0].body, r.places.at(-1)!.body]; if (!r.line || (a !== undefined && b !== undefined && apart(a) === apart(b) && !net.bodies[a].fixed)) over.add(i) })
  while (over.size < net.runs.length) {
    const pose = poseOf({ ...net, bodies: light, runs: net.runs.map((r, i) => (over.has(i) ? r : { ...r, held: r.line })) }, items)
    if (!pose) break
    const still = { moves: net.bodies.map(() => ({ x: 0, y: 0, turn: 0 })) }
    // Nothing holds against a line whose end runs off: it keeps the length that fits the drawing.
    const lost = net.runs.flatMap((r, i) => (!over.has(i) && (r.places.some((p) => p.body !== undefined && pose.falling.has(p.body)) || [r.places[0], r.places.at(-1)!].some((p) => dist(placeAt(net, pose, p), placeAt(net, still, p)) > NEAR)) ? [i] : []))
    if (lost.length) { lost.forEach((i) => over.add(i)); continue }
    return net.runs.map((r, i) => {
      if (over.has(i)) return r
      const line = r.places.map((p) => placeAt(net, pose, p)), way = line.slice(1).reduce((l, p, k) => l + dist(line[k], p), 0), length = way / (1 + stretchAt(r.give, r.line!) / 100)
      return { ...r, length, parts: r.parts.map((p) => (p * length) / r.length) }
    })
  }
  return net.runs
}
/** For each body, one number for all that are joined with it without rope. */
function jointed({ bodies, joints }: Network): (i: number) => number {
  const root = bodies.map((_, i) => i), find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  for (const { a, b } of joints) if (a.body !== undefined && b.body !== undefined && !bodies[a.body].fixed && !bodies[b.body].fixed) root[find(a.body)] = find(b.body)
  return find
}

/**
 * How the rope of each run lies on its stretches before it takes its load: as tight all along, while the system hangs
 * under a small part of its weight. As drawn, gear may lie at an angle at which it never hangs, and what it moves until
 * it hangs straight must not count as rope that has run.
 */
function rigged(net: Network, items: Item[]): Run[] {
  const light = poseOf({ ...net, bodies: net.bodies.map((b) => ({ ...b, weight: b.weight * SLIGHT })) }, items)
  if (!light) return net.runs
  return net.runs.map((r) => {
    const line = r.places.map((p) => placeAt(net, light, p)), ways = line.slice(1).map((p, k) => Math.max(dist(line[k], p), 1e-3)), all = ways.reduce((a, b) => a + b, 0)
    return { ...r, parts: ways.map((w) => (w * r.length) / all) }
  })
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
  const stretchOf = (i: number, k: number, long: number, v: Float64Array) => { const o = ropes[i], s = slips[i]; return o.over[k] + long - o.long[k] + (k < o.r.passes.length ? v[s + k] : 0) - (k ? v[s + k - 1] : 0) }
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
        e += own
        if (!g || !h) return
        const c = stiff, q = t / l
        pair(a, b, t * ux, t * uy, c * ux * ux + q * (1 - ux * ux), (c - q) * ux * uy, c * uy * uy + q * (1 - uy * uy))
        const slip = [[k < r.passes.length ? at + k : -1, 1], [k ? at + k - 1 : -1, -1]] as const
        for (const [s, sign] of slip) {
          if (s < 0) continue
          g[s] += sign * t
          for (const [z, other] of slip) if (z >= 0) h[s * n + z] += sign * other * stiff
          for (const [p, sp] of [[a, -1], [b, 1]] as const) if (p.s >= 0) [ux, uy, ux * p.tx + uy * p.ty].forEach((c, j) => { const y = sign * sp * stiff * c; h[s * n + p.s + j] += y; h[(p.s + j) * n + s] += y })
        }
      })
      r.passes.forEach((_, k) => { const s = at + k, d = drag(i, k, v[s]); e += d.e; if (g && h) { g[s] += d.f; h[s * n + s] += d.k } })
    })
    return e
  }
  const tensions = (v: Float64Array) => ropes.map(({ r }, i) => { const s = r.places.map((p) => spot(p, v)); return r.parts.map((_, k) => tensionOf(i, k, stretchOf(i, k, Math.hypot(s[k + 1].x - s[k].x, s[k + 1].y - s[k].y, TIP), v)).t) })

  const spare = new Float64Array(n), room = new Float64Array(n * n)
  /** The largest force that is out of balance. */
  const missing = (g: Float64Array) => g.reduce((m, f) => Math.max(m, Math.abs(f)), 0)
  const forces = (v: Float64Array) => { spare.fill(0); energy(v, spare, room); return missing(spare) }
  // Each rope starts with the same tension all along.
  if (!from) ropes.forEach((o, i) => {
    const all = o.over.reduce((a, b) => a + b, 0) / o.own.reduce((a, b) => a + b, 0)
    let s = 0
    o.r.passes.forEach((_, k) => { s += all * o.own[k] - o.over[k]; x[slips[i] + k] = s })
  })
  /** The least energy, with the most that friction can take as it is known so far. */
  const least = (turns = 300): boolean => {
    const g = new Float64Array(n), h = new Float64Array(n * n)
    let damp = 1e-9, best = Infinity, idle = 0
    for (let turn = 0; turn < turns; turn++) {
      g.fill(0); h.fill(0)
      const e = energy(x, g, h)
      const worst = missing(g)
      idle = worst < best / 2 ? 0 : idle + 1
      best = Math.min(best, worst)
      // As near as the numbers allow.
      if (worst < 1e-8 || (worst < 1e-6 && idle > 3) || (worst < 1e-4 && idle > 12)) return true
      let moved = false
      for (let tries = 0; tries < 30 && !moved; tries++) {
        const d = solve(h, g, n, damp)
        if (d) for (let k = 1; k > 1e-12 && !moved; k /= 4) {
          const next = x.map((s, i) => s - k * d[i])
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
  let settled = n === 0, fine = true, t = tensions(x)
  // A first guess: the tension of a rope goes the way of the pull on it.
  for (const [h, pull] of pulls) { const was = from?.tension[h.run].at(h.last ? -1 : 0) ?? 0; if (was > pull) t[h.run] = t[h.run].map((f) => (f * pull) / was) }
  for (let round = 0; round < 80 && !settled; round++) {
    let off = 0
    ropes.forEach((o, i) => o.r.passes.forEach((_, k) => {
      const next = [t[i][k] * (1 - o.keeps[k]), t[i][k + 1] * (1 - o.keeps[k])]
      next.forEach((m, z) => { off = Math.max(off, Math.abs(m - o.most[k][z])); o.most[k][z] = m })
    }))
    if (round && fine && off < 1e-4) { settled = true; break }
    // The edges of friction are sharp, so it starts out softer, and does so again where that does not get there.
    const soften = (by: number) => { for (slip = 1000 * SLIP; slip > 1.5 * SLIP; slip /= by) least(40); slip = SLIP; return least() }
    // Not every round has to get there, as the next one knows friction better.
    fine = (round ? least() : soften(10)) || soften(3)
    t = tensions(x)
  }

  // What is tied to nothing is only drawn there.
  const tied = new Set([...net.joints.flatMap((j) => [j.a, j.b]), ...net.runs.flatMap((r) => r.places)].map((p) => p.body))
  return {
    rest: {
      settled, tension: t, falling: pose.falling,
      moves: pose.moves.map((m, i) => (slot[i] < 0 ? m : { x: m.x + x[slot[i]], y: m.y + x[slot[i] + 1], turn: m.turn + x[slot[i] + 2] / RADIUS })),
      joint: net.joints.map((j, k) => { const a = spot(j.a, x), b = spot(j.b, x); return { x: JOINT * (b.x - a.x + gaps[k].x), y: JOINT * (b.y - a.y + gaps[k].y) } }),
    },
    drive: bodies.map((b, i) => {
      if (!b.weight || slot[i] < 0 || !tied.has(i)) return null
      const c = spot(centres[i], x), f = { x: ((c.x - start[i].x) / fall) * b.weight, y: ((c.y - start[i].y) / fall) * b.weight }
      return Math.hypot(f.x, f.y) > 0.01 * b.weight ? f : null
    }),
    holding: ropes.flatMap((o, i) => o.r.passes.flatMap((p, k) => { const [a, b] = [t[i][k], t[i][k + 1]], more = (x: number, y: number) => x * o.keeps[k] > y * 1.02 + 0.005; return p.stops && ((p.lets !== -1 && more(a, b)) || (p.lets !== 1 && more(b, a))) ? [p.stops] : [] })),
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
/** Solves (h + damp) d = g, each unknown in a scale of its own. Null when that is not positive definite. */
function solve(h: Float64Array, g: Float64Array, n: number, damp: number): Float64Array | null {
  const l = new Float64Array(n * n), size = Float64Array.from({ length: n }, (_, i) => 1 / Math.sqrt(Math.max(Math.abs(h[i * n + i]), 1e-9)))
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) l[i * n + j] = h[i * n + j] * size[i] * size[j] + (i === j ? damp : 0)
  return cholesky(l, g.map((v, i) => v * size[i]), n, 1e-13)?.map((v, i) => v * size[i]) ?? null
}
