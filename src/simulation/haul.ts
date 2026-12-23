import { dist, sub } from '../model/geometry'
import { NEAR, linesAt, longOf, swingsOf } from './balance'
import { networkOf, type Hand, type Network } from './network'
import { placeAt, settle, type Ask, type Rest, type Way } from './solve'
import { stretchAt } from '../model/stretch'
import type { Gear, Item, Vec } from '../model/types'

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
  /** A progress capture stops the rope from being pulled this way. */
  blocked: boolean
  /** Something else carries the load as well, so it stays when this hand lets go. */
  shared: boolean
}
export interface Pulled {
  hand: Hand
  force: number
  /** What the pull does to the load. */
  does: 'raises' | 'sinks' | 'stays'
  /** What takes the difference while it stays. */
  by?: 'friction' | 'capture'
  /** What is left over to set the loads moving along their path, in kN: more than 0 on it, less than 0 back. */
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
export interface Outcome { balances: Balance[]; net: Network; rest: Rest; hauls: Haul[]; pulled?: Pulled; /** Pulls that were taken as held, as only one can move a load at a time. */ ignored: Hand[]; /** The paths along which loads are held back, in the order of `rest.surplus`. */ held: Way[][] }

interface Path { way: Way[]; /** For each run, which way rope runs past each place between its ends: 1 towards the last. */ flow: number[][]; /** The weight that moves, in kN. */ weight: number }
/** A state to start from: other hands pull as they are told in it. */
interface Frame { rest: Rest; lines: Vec[][]; also: Map<number, number> }
/** What moves when a hand takes rope in. `lifted`: something else carries the load until the hand has taken it over. */
interface Reach { path: Path; frame: Frame; lifted: boolean }
type Raising = { raising: number }
/** Rope that has run this far past something, in the lengths of the drawing, meets all of the friction there. */
const RUN = 0.5
/** What a hand may take in, to take over a load that something else carries. */
const TAKEN = [4, 10, 20, 40, NEAR]

/** The path of the loads between two states a little rope apart. `h` is the hand that takes it in. */
function pathFrom(net: Network, still: Rest, more: Rest, less: Rest, h?: Hand): Path | null {
  const all = net.bodies.flatMap((b, body) => {
    if (b.fixed || !b.weight || still.falling.has(body)) return []
    const p = { body, at: b.centre }, d = sub(placeAt(net, more, p), placeAt(net, less, p))
    return [{ body, at: placeAt(net, still, p), d, far: Math.hypot(d.x, d.y) }]
  })
  const most = Math.max(0, ...all.map((g) => g.far))
  if (most < 0.04 * BIT) return null
  // What hardly moves is not on the path. A load that is stuck on it takes all that is left over.
  const moving = all.filter((g) => g.far > 0.02 * most), stuck = moving.filter((g) => net.bodies[g.body].gear.load?.jammed), go = stuck.length ? stuck : moving
  const weigh = (g: (typeof go)[number]) => net.bodies[g.body].weight, whole = go.reduce((s, g) => s + g.far * weigh(g), 0)
  const [l1, l0] = [linesAt(net, more), linesAt(net, less)]
  return {
    weight: go.reduce((s, g) => s + weigh(g), 0),
    way: go.map((g) => ({ body: g.body, at: g.at, way: { x: (g.d.x * weigh(g)) / whole, y: (g.d.y * weigh(g)) / whole } })),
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
/** Forces below this are none for the loads of a path. */
const noneOf = (path: Path) => Math.min(NONE, 0.01 * path.weight)
/** The captures that stop the loads of a path from going along it (1) or back (-1). */
const stopsOn = (net: Network, path: Path, way: 1 | -1) => new Set(net.runs.flatMap((r, i) => r.passes.flatMap((p, k) => (p.stops && path.flow[i][k] && p.lets !== path.flow[i][k] * way ? [p.stops] : []))))

/** The share of each stretch in a run's tension. `runs` says for each place which way rope runs there, from -1 to 1 (towards the last), and in between where friction only keeps it still. */
const sharesBy = (net: Network, lines: Vec[][], runs: number[][], h?: Hand): Map<number, number[]> => new Map(net.runs.map((r, i): [number, number[]] => {
  const line = lines[i], c = [1]
  r.passes.forEach((pass, k) => {
    const [u, v] = [sub(line[k + 1], line[k]), sub(line[k + 2], line[k + 1])], l = Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y)
    const turn = l > 1e-6 ? Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / l))) : 0
    c.push(c[k] * Math.pow(pass.keeps, (-runs[i][k] * turn) / Math.PI))
  })
  const whole = longOf(line), mean = i === h?.run ? (h.last ? c.at(-1)! : c[0]) : c.reduce((s, x, k) => s + x * dist(line[k], line[k + 1]), 0) / (whole || 1)
  return [i, c.map((x) => x / mean)]
}))
/** With friction the rope is as long as it lies when everything is held. */
const lengthsOf = (net: Network, lines: Vec[][], shares: Map<number, number[]>) => new Map(net.runs.map((r, i): [number, number] => {
  const line = lines[i], whole = longOf(line)
  return [i, whole ? (r.length * line.slice(1).reduce((s, b, k) => s + shares.get(i)![k] * dist(line[k], b), 0)) / whole : r.length]
}))
const inHand = (rest: Rest, h: Hand) => { const t = rest.tension[h.run]; return t[h.last ? t.length - 1 : 0] ?? 0 }

export function pullOn(items: Item[], limit: number): Outcome {
  const net = networkOf(items)
  // What balances over a pulley is held along its path from the start, or it would run to the end.
  const swings = swingsOf(net, limit).flatMap((s) => { const path = pathFrom(net, s.at, s.more, s.less); return path ? [{ ...s, path, raising: 0 }] : [] }), base = swings.map((s) => s.path.way)
  const still = settle(net, limit, { paths: base }, swings.length ? { ...swings[0].at, surplus: [], tension: [] } : undefined)
  if (!still.settled) return { net, rest: still, hauls: [], ignored: [], balances: [], held: [] }
  const gripped = (ids: Set<string>) => items.map((i) => (i.type === 'gear' && ids.has(i.id) ? ({ ...i, load: { ...i.load, grip: true } } as Gear) : i))
  for (const [k, s] of swings.entries()) {
    const over = still.surplus[k], caught = Math.abs(over) < noneOf(s.path) ? new Set([...stopsOn(net, s.path, 1), ...stopsOn(net, s.path, -1)]) : stopsOn(net, s.path, over > 0 ? 1 : -1)
    if (!caught.size) continue
    const held = pullOn(gripped(caught), limit)
    return { ...held, balances: [...held.balances, { rope: net.runs[s.lock.run].rope.id, does: 'stays', by: 'capture', surplus: 0, ...sides(net, s.path, over) }] }
  }

  const free: Frame = { rest: still, lines: linesAt(net, still), also: new Map() }
  const go = (f: Frame, ask: Ask, from = f.rest) => settle(net, limit, { ...ask, pulled: new Map([...f.also, ...(ask.pulled ?? [])]), paths: [...base, ...(ask.paths ?? [])] }, from)
  /** Whether all loads are where they were, but for what ropes stretch, and which are not. */
  const strayed = (from: Rest, rest: Rest): number[] => {
    const most = (r: Rest, i: number) => stretchAt(net.runs[i].give, Math.max(0, ...(r.tension[i] ?? []))), longer = net.runs.reduce((s, r, i) => s + (r.length * Math.max(0, most(rest, i) - most(from, i))) / 100, 0)
    return net.bodies.flatMap((b, i) => (b.weight && !b.fixed && !from.falling.has(i) && (rest.falling.has(i) || Math.hypot(rest.moves[i].x - from.moves[i].x, rest.moves[i].y - from.moves[i].y) >= NEAR + longer) ? [i] : []))
  }
  const near = (from: Rest, rest: Rest) => rest.settled && !strayed(from, rest).length

  /** What moves when rope is taken in at a hand, if a load travels then. */
  const reachOf = (h: Hand, f: Frame): Reach | null => {
    const long = longOf(f.lines[h.run]) / (1 + stretchAt(net.runs[h.run].give, Math.max(inHand(f.rest, h), 1e-4)) / 100)
    const around = (at: Rest, taken: number) => [BIT, -BIT].map((d) => go(f, { lengths: new Map([[h.run, long - taken - d]]) }, at)), sound = (a: Rest[]) => a.every((r) => r.settled && r.falling.size === f.rest.falling.size)
    // On a load that travels, the tension hardly changes with a little rope.
    const soft = ([more, less]: Rest[]) => ((inHand(more, h) - inHand(less, h)) / (2 * BIT)) * NEAR < inHand(more, h)
    const first = around(f.rest, 0)
    if (!sound(first)) return null
    // A hand that lets go and nothing happens holds up nothing, as at the tail below a load on an anchor. It moves a load only if it can take it over.
    const alone = !near(f.rest, go(f, { pulled: new Map([[h.run, 0]]) }))
    if (alone || (soft(first) && inHand(first[0], h) > NONE)) { const path = pathFrom(net, f.rest, first[0], first[1], h); return path && { path, frame: f, lifted: !alone } }
    let at = f.rest
    for (const taken of TAKEN) {
      at = go(f, { lengths: new Map([[h.run, long - taken]]) }, at)
      if (!sound([at])) return null
      const next = around(at, taken)
      if (!sound(next)) return null
      if (soft(next)) { const path = pathFrom(net, at, next[0], next[1], h); return path && { path, frame: { rest: at, lines: linesAt(net, at), also: f.also }, lifted: true } }
    }
    return null
  }

  // Hands that pull as told, one after the other: one after which all loads stay near is shown as it is. Of a person whose
  // hands lie in the middle of a rope, the pull goes to the side that carries more, or else to where something hangs.
  const far = (h: Hand) => { const p = net.runs[h.run].places.at(h.last ? 0 : -1)!; return p.body === undefined ? 0 : 1 }
  const pulling = [...new Set(net.hands.filter((h) => h.pull !== undefined).map((h) => h.id))].map((id) => net.hands.filter((h) => h.id === id).reduce((a, b) => { const d = inHand(still, b) - inHand(still, a); return d > NONE || (Math.abs(d) <= NONE && far(b) > far(a)) ? b : a }))
  let frame = free
  const waiting: Hand[] = []
  for (const h of pulling) {
    const also = new Map([...frame.also, [h.run, h.pull!]]), rest = go(frame, { pulled: also })
    if (near(still, go(frame, { pulled: new Map([[h.run, 0]]) })) && near(still, rest)) frame = { rest, lines: linesAt(net, rest), also }
    else waiting.push(h)
  }

  /** The system after it has settled under its load, with the friction that rope met on the way. */
  const settleIn = (f: Frame): { rest: Rest; runs: number[][] } => {
    const runs = net.runs.map((r) => r.passes.map(() => 0)), pace = runs.map((r) => r.map(() => 1)), last = runs.map((r) => r.map(() => 0))
    let rest = f.rest
    if (!runs.some((r) => r.length)) return { rest, runs }
    const bound = net.runs.map((r, i) => r.passes.map((_, k) => swings.find((s) => s.path.flow[i][k])))
    runs.forEach((r, i) => r.forEach((_, k) => { const s = bound[i][k]; if (s) r[k] = s.path.flow[i][k] * s.raising }))
    for (let round = 0; round < 24; round++) {
      let change = 0
      linesAt(net, rest).forEach((line, i) => {
        // How much rope lies in each stretch now, and so how much has run past each place.
        const { give, parts, length } = net.runs[i], own = line.slice(1).map((b, k) => dist(line[k], b) / (1 + stretchAt(give, rest.tension[i][k]) / 100)), all = own.reduce((a, b) => a + b, 0) || 1
        let gone = 0
        runs[i].forEach((r, k) => {
          gone += parts[k] - (own[k] * length) / all
          if (bound[i][k]) { if (!round) change = 1; return }
          const off = (rest.tension[i][k] + rest.tension[i][k + 1] < 2 * NONE ? 0 : Math.max(-1, Math.min(1, gone / RUN))) - r
          // Smaller steps once it goes back and forth.
          if (off * last[i][k] < 0) pace[i][k] *= 0.4
          last[i][k] = off
          runs[i][k] = r + pace[i][k] * off
          change = Math.max(change, Math.abs(pace[i][k] * off))
        })
      })
      if (change < 0.01) break
      const shares = sharesBy(net, f.lines, runs), next = go(f, { shares, lengths: lengthsOf(net, f.lines, shares) }, rest)
      if (!next.settled || next.falling.size > f.rest.falling.size) return { rest: f.rest, runs: runs.map((r) => r.map(() => 0)) }
      rest = next
    }
    return { rest, runs }
  }
  let settled = settleIn(frame)
  // How far friction can keep each balance still: all of it one way, all of it the other, or just what is needed.
  swings.forEach((s, k) => {
    const left = (raising: number) => { s.raising = raising; settled = settleIn(frame); return settled.rest.surplus[k] }, none = noneOf(s.path)
    if (left(1) > -none / 5 || left(-1) < none / 5) return
    let [low, high] = [-1, 1]
    for (let n = 0; n < 14; n++) {
      const now = (low + high) / 2, over = left(now)
      if (Math.abs(over) < none / 5) break
      if (over > 0) low = now
      else high = now
    }
  })
  const balances = swings.map((s, k): Balance => {
    const surplus = settled.rest.surplus[k], runs = Math.abs(surplus) > 2 * noneOf(s.path)
    return { rope: net.runs[s.lock.run].rope.id, does: runs ? 'runs' : 'stays', surplus: Math.abs(surplus), ...(!runs && { by: 'friction' }), ...sides(net, s.path, runs ? surplus : still.surplus[k]) }
  })

  interface Tug { rest: Rest; /** What is left over along the path. */ over: number; held: Way[][] }
  const tried = new Map<string, Tug>()
  /**
   * A pull, with the loads held back along their path. `raising` is 1 when they begin to go along it, -1 when they begin to
   * go back, and in between while friction holds them. What does not run then keeps the friction it settled with.
   */
  const pull = (h: Hand, { path, frame: f }: Reach, { raising }: Raising, force: number): Tug => {
    const key = `${h.id} ${h.run} ${raising} ${force} ${[...f.also].join()}`, old = tried.get(key)
    if (old) return old
    const shares = sharesBy(net, f.lines, path.flow.map((r, i) => r.map((way, k) => (way ? way * raising : settled.runs[i][k]))), h)
    const ask = { pulled: new Map([[h.run, force]]), shares, lengths: lengthsOf(net, f.lines, shares) }
    let held = [path.way], rest = go(f, { ...ask, paths: held }), over = rest.surplus.at(-1) ?? 0
    // Where nothing leads a load, as on slack ropes, it would slide off across its path: then it is held in place, and all that is kept back sets it moving.
    const away = strayed(f.rest, rest)
    if (away.length) {
      const all = [...new Set([...path.way.map((w) => w.body), ...away])], from = base.length
      held = all.flatMap((body) => { const at = placeAt(net, f.rest, { body, at: net.bodies[body].centre }); return [[{ body, at, way: { x: 1, y: 0 } }], [{ body, at, way: { x: 0, y: 1 } }]] })
      rest = go(f, { ...ask, paths: held })
      over = path.way.reduce((s, w) => { const k = from + 2 * all.indexOf(w.body), l = Math.hypot(w.way.x, w.way.y); return s + ((rest.surplus[k] ?? 0) * w.way.x + (rest.surplus[k + 1] ?? 0) * w.way.y) / l }, 0)
    }
    const tug = { rest, over, held: [...base, ...held] }
    tried.set(key, tug)
    return tug
  }
  /** The pull with which nothing is left over. The rest changes evenly with the pull, or nearly so. */
  const balance = (h: Hand, r: Reach, way: Raising): number => {
    const over = (force: number) => { const t = pull(h, r, way, force); return t.rest.settled ? t.over : NaN }
    let a = Math.max(Math.min(0.05, r.path.weight / 4), inHand(r.frame.rest, h)), fa = over(a), b = a * 1.3, fb = over(b)
    for (let k = 0; k < 10 && Math.abs(fb) > Math.min(1e-4, 1e-3 * r.path.weight) && Math.abs(fb - fa) > 1e-9; k++) {
      const next = Math.max(0, b - (fb * (b - a)) / (fb - fa));
      [a, fa] = [b, fb]
      b = next; fb = over(b)
      if (b === 0) break
    }
    return Number.isNaN(fb) ? NaN : b
  }
  /** The system while captures hold the rope: what is behind them hangs there, and the pull meets the friction on its side. Null where the loads do not stay. */
  const onCapture = (h: Hand, { path, frame: f }: Reach, caught: Set<string>, force: number): { net: Network; rest: Rest } | null => {
    const held = networkOf(gripped(caught)), same = (x: Hand) => held.hands.find((o) => o.id === x.id && o.last === x.last && o.rope === x.rope), mine = same(h)
    const ways = new Map(net.runs.flatMap((r, i) => r.passes.map((p, k): [string, [number, number]] => [p.id, [path.flow[i][k], settled.runs[i][k]]])))
    const lines = linesAt(held, f.rest), shares = sharesBy(held, lines, held.runs.map((r, i) => r.passes.map((p) => { const [flow, was] = ways.get(p.id) ?? [0, 0]; return i === mine?.run && flow ? flow : was })), mine)
    const pulled = new Map([...f.also].flatMap(([run, t]) => { const o = net.hands.find((x) => x.run === run && x.pull === t), s = o && same(o); return s ? [[s.run, t] as [number, number]] : [] }))
    if (mine) pulled.set(mine.run, force)
    const rest = settle(held, limit, { pulled, shares, lengths: lengthsOf(held, lines, shares), paths: base }, { ...f.rest, surplus: f.rest.surplus.slice(0, base.length), tension: [] })
    return rest.settled && !strayed(f.rest, { ...rest, tension: f.rest.tension }).length ? { net: held, rest } : null
  }

  const hauls = net.hands.flatMap((h): Haul[] => {
    const f = frame.also.has(h.run) ? (() => { const also = new Map([...frame.also].filter(([k]) => k !== h.run)), rest = go({ ...free, also }, {}); return { rest, lines: linesAt(net, rest), also } })() : frame
    if (inHand(f.rest, h) < NONE) return []
    const r = reachOf(h, f)
    if (!r) return []
    const back = stopsOn(net, r.path, -1), blocked = stopsOn(net, r.path, 1).size > 0, captured = !r.lifted && back.size > 0 && !!onCapture(h, r, back, 0)
    const holds = r.lifted || captured ? 0 : balance(h, r, { raising: -1 }), raises = blocked ? Infinity : balance(h, r, { raising: 1 })
    if (Number.isNaN(holds) || Number.isNaN(raises)) return []
    // Where the loads only find another balance close by, no pull raises them.
    if (r.lifted && !blocked && near(still, go(f, { pulled: new Map([[h.run, 1.5 * raises]]) }))) return []
    return [{ hand: h, captured, blocked, shared: r.lifted, holds, raises }]
  })

  const reached = waiting.map((h) => [h, reachOf(h, frame)] as const), active = reached.find(([, r]) => r), ignored = waiting.filter((h) => h !== active?.[0])
  if (!active) return { held: base, balances, net, rest: settled.rest, hauls, ignored }

  const [hand, reach] = active as [Hand, Reach], force = hand.pull!, none = noneOf(reach.path), common = { balances, hauls, ignored }
  const shown = (t: Tug): Outcome => {
    const does = Math.abs(t.over) <= 2 * none ? 'stays' : t.over > 0 ? 'raises' : 'sinks'
    return { ...common, held: t.held, net, rest: t.rest, pulled: { hand, force, does, surplus: t.over, ...(does === 'stays' && { by: 'friction' }) } }
  }
  const stopped = (way: 1 | -1): Outcome | null => {
    const caught = stopsOn(net, reach.path, way)
    if (!caught.size) return null
    const at = onCapture(hand, reach, caught, force)
    if (at) return { ...common, held: base, ...at, pulled: { hand, force, does: 'stays', by: 'capture', surplus: 0 } }
    // The capture holds its rope, but the loads still go somewhere else.
    return { ...pullOn(gripped(caught), limit), hauls }
  }
  const up = pull(hand, reach, { raising: 1 }, force)
  if (!up.rest.settled) return shown(up)
  if (up.over > -none) return (up.over > 2 * none && stopped(1)) || shown(up)
  const caught = stopped(-1)
  if (caught) return caught
  const down = pull(hand, reach, { raising: -1 }, force)
  if (down.over < none) return shown(down)
  // In between, friction takes just what is needed.
  let [low, high] = [-1, 1], tug = up
  for (let k = 0; k < 14; k++) {
    const raising = (low + high) / 2
    tug = pull(hand, reach, { raising }, force)
    if (Math.abs(tug.over) < none / 5) break
    if (tug.over > 0) low = raising
    else high = raising
  }
  return shown({ ...tug, over: 0 })
}
