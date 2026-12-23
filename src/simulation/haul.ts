import { dist, sub } from '../model/geometry'
import { NEAR, linesAt, longOf, swingsOf } from './balance'
import { networkOf, type Hand, type Network } from './network'
import { placeAt, settle, type Rest, type Way } from './solve'
import { stretchAt } from '../model/stretch'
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
export const NONE = 0.005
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
/** Loads that balance each other over a pulley. */
export interface Balance {
  rope: string
  does: 'runs' | 'stays'
  by?: 'friction' | 'capture'
  /** The loads that go down and up if it runs, or would with a little more weight. */
  down: string[]
  up: string[]
  /** In kN, what is left over once friction has taken its part. */
  surplus: number
}
export interface Outcome { balances: Balance[]; net: Network; rest: Rest; hauls: Haul[]; pulled?: Pulled; /** Pulls that were taken as held, as only one can be shown. */ ignored: Hand[]; /** The paths along which loads are held back, in the order of `rest.surplus`. */ held: Way[][] }

interface Path { way: Way[]; /** For each run, which way rope runs past each place between its ends: 1 towards the last. */ flow: number[][] }
type Raising = { raising: number }
/** Rope that has run this far past something, in the lengths of the drawing, meets all of the friction there. */
const RUN = 0.5

/** The path of the loads between two states a little rope apart. `h` is the hand that takes it in. */
function pathFrom(net: Network, still: Rest, more: Rest, less: Rest, h?: Hand): Path | null {
  const stuck = net.bodies.some((b) => b.gear.load?.jammed && b.weight > 0)
  const go = net.bodies.flatMap((b, body) => {
    if (b.fixed || !b.weight || still.falling.has(body) || (stuck && !b.gear.load?.jammed)) return []
    const p = { body, at: b.centre }, d = sub(placeAt(net, more, p), placeAt(net, less, p))
    return [{ body, at: placeAt(net, still, p), way: { x: d.x * b.weight, y: d.y * b.weight } }]
  })
  const all = go.reduce((s, g) => s + Math.hypot(g.way.x, g.way.y), 0), weight = go.reduce((s, g) => s + net.bodies[g.body].weight, 0)
  if (all < 0.02 * BIT * weight || !all) return null
  const [l1, l0] = [linesAt(net, more), linesAt(net, less)]
  return {
    way: go.map((g) => ({ ...g, way: { x: g.way.x / all, y: g.way.y / all } })),
    flow: net.runs.map((r, i) => r.passes.map((_, k) => {
      // Rope that is missing on one side of a place has run past it to the other.
      const [near, far] = [[0, k + 2], [k + 1, r.places.length]].map(([a, b]) => longOf(l1[i].slice(a, b)) - longOf(l0[i].slice(a, b)))
      const run = h && i === h.run && !h.last ? far : -near
      return Math.abs(run) < 0.04 * BIT ? 0 : Math.sign(run)
    })),
  }
}
/** The loads that go down and up along a path. */
function sides(net: Network, path: Path, surplus: number): Pick<Balance, 'down' | 'up'> {
  const go = path.way.map((w) => ({ id: net.bodies[w.body].gear.id, y: w.way.y * (surplus < 0 ? -1 : 1) })), some = 0.05 * Math.max(...go.map((g) => Math.abs(g.y)))
  return { down: go.filter((g) => g.y > some).map((g) => g.id), up: go.filter((g) => g.y < -some).map((g) => g.id) }
}

export function pullOn(items: Item[], limit: number): Outcome {
  const net = networkOf(items), at = (rest: Rest) => linesAt(net, rest), sum = longOf
  // What balances over a pulley is held along its path from the start, or it would run to the end.
  const swings = swingsOf(net, limit).flatMap((s) => { const path = pathFrom(net, s.at, s.more, s.less); return path ? [{ ...s, path, raising: 0 }] : [] }), base = swings.map((s) => s.path.way)
  const still = settle(net, limit, { paths: base }, swings.length ? { ...swings[0].at, surplus: [], tension: [] } : undefined)
  if (!still.settled) return { net, rest: still, hauls: [], ignored: [], balances: [], held: [] }
  const caughtBy = (path: Path) => new Set(net.runs.flatMap((r, i) => r.passes.flatMap((p, k) => (p.stops && path.flow[i][k] ? [p.stops] : []))))
  const gripped = (ids: Set<string>) => items.map((i) => (i.type === 'gear' && ids.has(i.id) ? ({ ...i, load: { ...i.load, grip: true } } as Gear) : i))
  for (const s of swings) {
    // A drawing does not say which way a capture lets the rope run, so it holds a counterweight either way.
    const caught = caughtBy(s.path)
    if (!caught.size) continue
    const held = pullOn(gripped(caught), limit)
    return { ...held, balances: [...held.balances, { rope: net.runs[s.lock.run].rope.id, does: 'stays', by: 'capture', surplus: 0, ...sides(net, s.path, still.surplus[swings.indexOf(s)]) }] }
  }
  const lines = at(still)
  const inHand = (h: Hand) => { const t = still.tension[h.run]; return t[h.last ? t.length - 1 : 0] }

  /**
   * Whether a hand holds up nothing: the loads stay close by when it lets go, and also when it pulls as it is told. Then
   * ropes only stretch, as when someone pulls on the tail below a load that hangs from an anchor, and nothing travels
   * that would have to be held back.
   */
  const holdsNothing = (h: Hand, more: Rest, less: Rest): boolean => {
    const tight = (rest: Rest) => { const t = rest.tension[h.run]; return t[h.last ? t.length - 1 : 0] }
    // Where a load travels, the tension hardly changes with a little rope.
    if (((tight(more) - tight(less)) / (2 * BIT)) * NEAR < tight(more)) return false
    return [...new Set([0, h.pull ?? 0])].every((force) => {
      const rest = settle(net, limit, { pulled: new Map([[h.run, force]]), paths: base }, still)
      if (!rest.settled || rest.falling.size > still.falling.size) return false
      const most = (r: Rest, i: number) => stretchAt(net.runs[i].give, Math.max(...r.tension[i])), longer = net.runs.reduce((s, r, i) => s + (r.length * Math.max(0, most(rest, i) - most(still, i))) / 100, 0)
      return net.bodies.every((b, i) => !b.weight || Math.hypot(rest.moves[i].x - still.moves[i].x, rest.moves[i].y - still.moves[i].y) < NEAR + longer)
    })
  }
  /** What moves when rope is taken in at a hand, if a load travels then. */
  const pathOf = (h: Hand): Path | null => {
    const taut = sum(lines[h.run]) / (1 + stretchAt(net.runs[h.run].give, Math.max(inHand(h), 1e-4)) / 100)
    const [more, less] = [BIT, -BIT].map((d) => settle(net, limit, { lengths: new Map([[h.run, taut - d]]), paths: base }, still))
    if (!more.settled || !less.settled || holdsNothing(h, more, less)) return null
    return pathFrom(net, still, more, less, h)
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
  const sharesOf = (path: Path, { raising }: Raising, h: Hand) => sharesBy(path.flow.map((f, i) => f.map((way, k) => (way ? way * raising : settled.runs[i][k]))), h)
  /** With friction the rope is as long as it lies when everything is held. */
  const lengthsOf = (shares: Map<number, number[]>) => new Map(net.runs.map((r, i): [number, number] => {
    const line = lines[i], whole = sum(line)
    return [i, whole ? (r.length * line.slice(1).reduce((s, b, k) => s + shares.get(i)![k] * dist(line[k], b), 0)) / whole : r.length]
  }))
  /** The system after it has settled under its load, with the friction that rope met on the way. */
  const settleIn = (pulled?: Map<number, number>): { rest: Rest; runs: number[][] } => {
    const runs = net.runs.map((r) => r.passes.map(() => 0)), pace = runs.map((r) => r.map(() => 1)), last = runs.map((r) => r.map(() => 0))
    const start = pulled?.size ? settle(net, limit, { pulled, paths: base }, still) : still
    let rest = start
    if (!runs.some((r) => r.length)) return { rest, runs }
    const bound = net.runs.map((r, i) => r.passes.map((_, k) => swings.find((s) => s.path.flow[i][k])))
    runs.forEach((r, i) => r.forEach((_, k) => { const s = bound[i][k]; if (s) r[k] = s.path.flow[i][k] * s.raising }))
    for (let round = 0; round < 24; round++) {
      let change = 0
      at(rest).forEach((line, i) => {
        // How much rope lies in each stretch now, and so how much has run past each place.
        const { give, parts, length } = net.runs[i], own = line.slice(1).map((b, k) => dist(line[k], b) / (1 + stretchAt(give, rest.tension[i][k]) / 100)), all = own.reduce((a, b) => a + b, 0) || 1
        let gone = 0
        runs[i].forEach((f, k) => {
          gone += parts[k] - (own[k] * length) / all
          if (bound[i][k]) { if (!round) change = 1; return }
          const off = (rest.tension[i][k] + rest.tension[i][k + 1] < 2 * NONE ? 0 : Math.max(-1, Math.min(1, gone / RUN))) - f
          // Smaller steps once it goes back and forth.
          if (off * last[i][k] < 0) pace[i][k] *= 0.4
          last[i][k] = off
          runs[i][k] = f + pace[i][k] * off
          change = Math.max(change, Math.abs(pace[i][k] * off))
        })
      })
      if (change < 0.01) break
      const shares = sharesBy(runs), next = settle(net, limit, { pulled, shares, lengths: lengthsOf(shares), paths: base }, rest)
      if (!next.settled) return { rest: start, runs: runs.map((r) => r.map(() => 0)) }
      rest = next
    }
    return { rest, runs }
  }
  let settled = settleIn()
  // How far friction can keep each balance still: all of it one way, all of it the other, or just what is needed.
  swings.forEach((s, k) => {
    const left = (raising: number) => { s.raising = raising; settled = settleIn(); return settled.rest.surplus[k] }
    if (left(1) > -NONE / 5 || left(-1) < NONE / 5) return
    let [low, high] = [-1, 1]
    for (let n = 0; n < 14; n++) {
      const now = (low + high) / 2, over = left(now)
      if (Math.abs(over) < 0.001) break
      if (over > 0) low = now
      else high = now
    }
  })
  const balances = swings.map((s, k): Balance => {
    const surplus = settled.rest.surplus[k], runs = Math.abs(surplus) > 2 * NONE
    return { rope: net.runs[s.lock.run].rope.id, does: runs ? 'runs' : 'stays', surplus: Math.abs(surplus), ...(!runs && { by: 'friction' }), ...sides(net, s.path, runs ? surplus : still.surplus[k]) }
  })
  const tried = new Map<string, Rest>()
  /** What is left over along the path that is pulled. */
  const over = (rest: Rest) => rest.surplus.at(-1) ?? 0
  const pull = (h: Hand, path: Path, way: Raising, force: number): Rest => {
    const key = `${h.id} ${h.run} ${way.raising} ${force}`, old = tried.get(key)
    if (old) return old
    const shares = sharesOf(path, way, h), rest = settle(net, limit, { pulled: new Map([...idle, [h.run, force]]), shares, lengths: lengthsOf(shares), paths: [...base, path.way] }, still)
    tried.set(key, rest)
    return rest
  }
  /** The pull with which nothing is left over. The rest changes evenly with the pull, or nearly so. */
  const balance = (h: Hand, path: Path, way: Raising): number => {
    let a = Math.max(0.05, inHand(h)), fa = over(pull(h, path, way, a)), b = a * 1.3, fb = over(pull(h, path, way, b))
    for (let k = 0; k < 8 && Math.abs(fb) > 1e-4 && Math.abs(fb - fa) > 1e-9; k++) {
      const next = Math.max(0, b - (fb * (b - a)) / (fb - fa));
      [a, fa] = [b, fb]
      b = next; fb = over(pull(h, path, way, b))
      if (b === 0) break
    }
    return b
  }

  // Ends that move no load are pulled as they are told, such as a loose tail.
  const idle = new Map<number, number>(), paths = new Map<Hand, Path>()
  for (const h of net.hands) {
    if (h.pull === undefined && inHand(h) < NONE) continue
    const path = pathOf(h)
    if (path) paths.set(h, path)
    else if (h.pull !== undefined && !net.hands.some((o) => o !== h && o.id === h.id)) idle.set(h.run, h.pull)
  }
  const hauls = [...paths].filter(([h]) => inHand(h) >= NONE).slice(0, 4).map(([hand, path]): Haul => {
    const captured = caughtBy(path).size > 0
    return { hand, captured, holds: captured ? 0 : balance(hand, path, { raising: -1 }), raises: balance(hand, path, { raising: 1 }) }
  })
  const [active, ...others] = [...paths].filter(([h]) => h.pull !== undefined), ignored = others.map(([h]) => h)
  if (!active) return { held: base, balances, net, rest: idle.size ? settleIn(idle).rest : settled.rest, hauls, ignored }

  const [hand, path] = active, force = hand.pull!, along = [...base, path.way]
  const up = pull(hand, path, { raising: 1 }, force)
  if (over(up) > -NONE || !up.settled) return { held: along, balances, net, rest: up, hauls, ignored, pulled: { hand, force, does: over(up) > 2 * NONE ? 'raises' : 'stays', surplus: over(up), ...(over(up) <= 2 * NONE && { by: 'friction' }) } }
  const caught = caughtBy(path)
  if (caught.size) {
    // The capture holds the rope: what is behind it hangs there, whatever the pull.
    const held = networkOf(gripped(caught))
    const own = held.hands.filter((h) => h.id === hand.id), mine = own.find((h) => h.last === hand.last && h.rope === hand.rope && held.runs[h.run].places.some((p) => p.body !== undefined && !held.bodies[p.body].fixed)) ?? own[0]
    const rest = settle(held, limit, { pulled: new Map(mine ? [[mine.run, force]] : []), paths: base }, { ...still, tension: [] })
    return { held: base, balances, net: held, rest, hauls, ignored, pulled: { hand, force, does: 'stays', by: 'capture', surplus: 0 } }
  }
  const down = pull(hand, path, { raising: -1 }, force)
  if (over(down) < NONE) return { held: along, balances, net, rest: down, hauls, ignored, pulled: { hand, force, does: over(down) < -2 * NONE ? 'sinks' : 'stays', surplus: over(down), ...(over(down) >= -2 * NONE && { by: 'friction' }) } }
  // In between, friction takes just what is needed.
  let [low, high] = [-1, 1], rest = up
  for (let k = 0; k < 14; k++) {
    const raising = (low + high) / 2
    rest = pull(hand, path, { raising }, force)
    if (Math.abs(over(rest)) < 0.001) break
    if (over(rest) > 0) low = raising
    else high = raising
  }
  return { held: along, balances, net, rest, hauls, ignored, pulled: { hand, force, does: 'stays', by: 'friction', surplus: 0 } }
}
