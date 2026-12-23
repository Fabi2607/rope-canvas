import { dist, sub } from '../model/geometry'
import type { Vec } from '../model/types'
import { networkOf, type Hand, type Network } from './network'
import { placeAt, settle, type Ask, type Rest } from './solve'
import type { Gear, Item } from '../model/types'

/**
 * Pulling on a rope without moving the system. The load is held back along the path that it would take, and only there,
 * so that a guide line carries what it really carries. The path comes from taking in and letting out a little rope.
 * Friction works against the way each rope runs on that path: less pull than without it holds the load, more raises it.
 *
 * Without a pull the system has settled under its load: ropes have stretched, and rope has run towards the load. Friction
 * worked against that, so it helps to hold. Where rope would run back and forth, it takes just what keeps it still.
 */

/** Forces below this are none, in kN. */
const NONE = 0.005
/** So much rope is taken in and let out, in the lengths of the drawing. */
const BIT = 1

export interface Haul {
  hand: Hand
  /** The pull that just keeps the load from sinking, and the one from which it rises, in kN. */
  holds: number
  raises: number
  /** A progress capture holds the load, whoever lets go. */
  captured: boolean
}
export interface Pulled {
  hand: Hand
  force: number
  /** What the pull does to the load. */
  does: 'raises' | 'sinks' | 'stays'
  /** What takes the difference while it stays. */
  by?: 'friction' | 'capture'
  /** In kN along the path of the load: more than 0 pulls it on, less than 0 lets it sink. */
  surplus: number
}
export interface Outcome { net: Network; rest: Rest; hauls: Haul[]; pulled?: Pulled; /** Pulls that were taken as held, as only one can be shown. */ ignored: Hand[] }

interface Path { way: NonNullable<Ask['path']>; /** For each run, which way rope runs past each place between its ends: 1 towards the last. */ flow: number[][] }
type Way = { raising: number }
/** Rope that has run this far past something, in the lengths of the drawing, meets all of the friction there. */
const RUN = 0.5

export function pullOn(items: Item[], limit: number): Outcome {
  const net = networkOf(items), still = settle(net, limit)
  if (!still.settled) return { net, rest: still, hauls: [], ignored: [] }
  const at = (rest: Rest) => net.runs.map((r) => r.places.map((p) => placeAt(net, rest, p))), lines = at(still)
  const sum = (line: Vec[]) => line.slice(1).reduce((l, b, k) => l + dist(line[k], b), 0)
  const inHand = (h: Hand) => { const t = still.tension[h.run]; return t[h.last ? t.length - 1 : 0] }

  /** What moves when rope is taken in at a hand. */
  const pathOf = (h: Hand): Path | null => {
    const { stiff } = net.runs[h.run], taut = sum(lines[h.run]) / (1 + Math.max(inHand(h), 1e-4) / stiff)
    const [more, less] = [BIT, -BIT].map((d) => settle(net, limit, { lengths: new Map([[h.run, taut - d]]) }, still))
    if (!more.settled || !less.settled) return null
    const stuck = net.bodies.some((b) => b.gear.load?.jammed && b.weight > 0)
    const go = net.bodies.flatMap((b, body) => {
      if (b.fixed || !b.weight || still.falling.has(body) || (stuck && !b.gear.load?.jammed)) return []
      const p = { body, at: b.centre }, d = sub(placeAt(net, more, p), placeAt(net, less, p))
      return [{ body, at: placeAt(net, still, p), way: { x: d.x * b.weight, y: d.y * b.weight } }]
    })
    const all = go.reduce((s, g) => s + Math.hypot(g.way.x, g.way.y), 0), weight = go.reduce((s, g) => s + net.bodies[g.body].weight, 0)
    if (all < 0.02 * BIT * weight || !all) return null
    const [l1, l0] = [at(more), at(less)]
    return {
      way: go.map((g) => ({ ...g, way: { x: g.way.x / all, y: g.way.y / all } })),
      flow: net.runs.map((r, i) => r.passes.map((_, k) => {
        // Rope that is missing on one side of a place has run past it to the other.
        const [near, far] = [[0, k + 2], [k + 1, r.places.length]].map(([a, b]) => sum(l1[i].slice(a, b)) - sum(l0[i].slice(a, b)))
        const run = i === h.run && !h.last ? far : -near
        return Math.abs(run) < 0.04 * BIT ? 0 : Math.sign(run)
      })),
    }
  }

  /** The share of each stretch in a run's tension. `runs` says for each place which way rope runs there, from -1 to 1 (towards the last), and in between where friction only keeps it still. */
  const sharesBy = (runs: number[][], h?: Hand): Map<number, number[]> => new Map(net.runs.map((r, i): [number, number[]] => {
    const line = lines[i], c = [1]
    r.passes.forEach((pass, k) => {
      const [u, v] = [sub(line[k + 1], line[k]), sub(line[k + 2], line[k + 1])], l = Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y)
      const turn = l > 1e-6 ? Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / l))) : 0
      c.push(c[k] * Math.pow(pass.keeps, (-runs[i][k] * turn) / Math.PI))
    })
    const whole = sum(line), mean = i === h?.run ? (h.last ? c.at(-1)! : c[0]) : c.reduce((s, x, k) => s + x * dist(line[k], line[k + 1]), 0) / (whole || 1)
    return [i, c.map((x) => x / mean)]
  }))
  /** `raising` is 1 when the load begins to rise, -1 when it begins to sink, and in between while friction holds it. What does not run then keeps the friction it settled with. */
  const sharesOf = (path: Path, { raising }: Way, h: Hand) => sharesBy(path.flow.map((f, i) => f.map((way, k) => (way ? way * raising : settled.runs[i][k]))), h)
  /** With friction the rope is as long as it lies when everything is held. */
  const lengthsOf = (shares: Map<number, number[]>) => new Map(net.runs.map((r, i): [number, number] => {
    const line = lines[i], whole = sum(line)
    return [i, whole ? (r.length * line.slice(1).reduce((s, b, k) => s + shares.get(i)![k] * dist(line[k], b), 0)) / whole : r.length]
  }))
  /** The system after it has settled under its load, with the friction that rope met on the way. */
  const settleIn = (pulled?: Map<number, number>): { rest: Rest; runs: number[][] } => {
    const runs = net.runs.map((r) => r.passes.map(() => 0)), pace = runs.map((r) => r.map(() => 1)), last = runs.map((r) => r.map(() => 0))
    const start = pulled?.size ? settle(net, limit, { pulled }, still) : still
    let rest = start
    if (!runs.some((r) => r.length)) return { rest, runs }
    for (let round = 0; round < 24; round++) {
      let change = 0
      at(rest).forEach((line, i) => {
        // How much rope lies in each stretch now, and so how much has run past each place.
        const { stiff, parts, length } = net.runs[i], own = line.slice(1).map((b, k) => dist(line[k], b) / (1 + rest.tension[i][k] / stiff)), all = own.reduce((a, b) => a + b, 0) || 1
        let gone = 0
        runs[i].forEach((f, k) => {
          gone += parts[k] - (own[k] * length) / all
          const off = (rest.tension[i][k] + rest.tension[i][k + 1] < 2 * NONE ? 0 : Math.max(-1, Math.min(1, gone / RUN))) - f
          // Smaller steps once it goes back and forth.
          if (off * last[i][k] < 0) pace[i][k] *= 0.4
          last[i][k] = off
          runs[i][k] = f + pace[i][k] * off
          change = Math.max(change, Math.abs(pace[i][k] * off))
        })
      })
      if (change < 0.01) break
      const shares = sharesBy(runs), next = settle(net, limit, { pulled, shares, lengths: lengthsOf(shares) }, rest)
      if (!next.settled) return { rest: start, runs: runs.map((r) => r.map(() => 0)) }
      rest = next
    }
    return { rest, runs }
  }
  const settled = settleIn()
  const tried = new Map<string, Rest>()
  const pull = (h: Hand, path: Path, way: Way, force: number): Rest => {
    const key = `${h.id} ${h.run} ${way.raising} ${force}`, old = tried.get(key)
    if (old) return old
    const shares = sharesOf(path, way, h), rest = settle(net, limit, { pulled: new Map([...idle, [h.run, force]]), shares, lengths: lengthsOf(shares), path: path.way }, still)
    tried.set(key, rest)
    return rest
  }
  /** The pull with which nothing is left over. The rest changes evenly with the pull, or nearly so. */
  const balance = (h: Hand, path: Path, way: Way): number => {
    let a = Math.max(0.05, inHand(h)), fa = pull(h, path, way, a).surplus, b = a * 1.3, fb = pull(h, path, way, b).surplus
    for (let k = 0; k < 8 && Math.abs(fb) > 1e-4 && Math.abs(fb - fa) > 1e-9; k++) {
      const next = Math.max(0, b - (fb * (b - a)) / (fb - fa));
      [a, fa] = [b, fb]
      b = next; fb = pull(h, path, way, b).surplus
      if (b === 0) break
    }
    return b
  }
  const stops = (path: Path) => net.runs.flatMap((r, i) => r.passes.flatMap((p, k) => (p.stops && path.flow[i][k] ? [p.stops] : [])))

  // Ends that move no load are pulled as they are told, such as a loose tail.
  const idle = new Map<number, number>(), paths = new Map<Hand, Path>()
  for (const h of net.hands) {
    if (h.pull === undefined && inHand(h) < NONE) continue
    const path = pathOf(h)
    if (path) paths.set(h, path)
    else if (h.pull !== undefined && !net.hands.some((o) => o !== h && o.id === h.id)) idle.set(h.run, h.pull)
  }
  const hauls = [...paths].filter(([h]) => inHand(h) >= NONE).slice(0, 4).map(([hand, path]): Haul => {
    const captured = stops(path).length > 0
    return { hand, captured, holds: captured ? 0 : balance(hand, path, { raising: -1 }), raises: balance(hand, path, { raising: 1 }) }
  })
  const [active, ...others] = [...paths].filter(([h]) => h.pull !== undefined), ignored = others.map(([h]) => h)
  if (!active) return { net, rest: idle.size ? settleIn(idle).rest : settled.rest, hauls, ignored }

  const [hand, path] = active, force = hand.pull!
  const up = pull(hand, path, { raising: 1 }, force)
  if (up.surplus > -NONE || !up.settled) return { net, rest: up, hauls, ignored, pulled: { hand, force, does: up.surplus > 2 * NONE ? 'raises' : 'stays', surplus: up.surplus, ...(up.surplus <= 2 * NONE && { by: 'friction' }) } }
  const caught = new Set(stops(path))
  if (caught.size) {
    // The capture holds the rope: what is behind it hangs there, whatever the pull.
    const held = networkOf(items.map((i) => (i.type === 'gear' && caught.has(i.id) ? ({ ...i, load: { ...i.load, grip: true } } as Gear) : i)))
    const own = held.hands.filter((h) => h.id === hand.id), mine = own.find((h) => h.last === hand.last && h.rope === hand.rope && held.runs[h.run].places.some((p) => p.body !== undefined && !held.bodies[p.body].fixed)) ?? own[0]
    const rest = settle(held, limit, { pulled: new Map(mine ? [[mine.run, force]] : []) }, { ...still, tension: [] })
    return { net: held, rest, hauls, ignored, pulled: { hand, force, does: 'stays', by: 'capture', surplus: 0 } }
  }
  const down = pull(hand, path, { raising: -1 }, force)
  if (down.surplus < NONE) return { net, rest: down, hauls, ignored, pulled: { hand, force, does: down.surplus < -2 * NONE ? 'sinks' : 'stays', surplus: down.surplus, ...(down.surplus >= -2 * NONE && { by: 'friction' }) } }
  // In between, friction takes just what is needed.
  let [low, high] = [-1, 1], rest = up
  for (let k = 0; k < 14; k++) {
    const raising = (low + high) / 2
    rest = pull(hand, path, { raising }, force)
    if (Math.abs(rest.surplus) < 0.001) break
    if (rest.surplus > 0) low = raising
    else high = raising
  }
  return { net, rest, hauls, ignored, pulled: { hand, force, does: 'stays', by: 'friction', surplus: 0 } }
}
