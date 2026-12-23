import { add, dist, itemsBox, mid, mul, resolveNodes, sub, wheelSide } from '../model/geometry'
import { stretchAt } from '../model/stretch'
import type { Item, Rope, Vec } from '../model/types'
import { pullOn, type Balance, type Haul, type Pulled } from './haul'
import { massOf, type Place } from './network'
import { placeAt } from './solve'

/** A force on something firm: an anchor, a person on the ground, an edge, or an end held by hand. */
export interface Reaction { kind: 'gear' | 'end' | 'edge'; /** The gear, or the rope. */ id: string; /** At rest. */ at: Vec; /** As drawn. */ drawn: Vec; /** The pull on it, in kN. */ force: Vec }
export interface RunLoad { rope: string; /** The highest along it, in kN. */ tension: number; /** Where friction makes it differ, each tension once, and where its label goes. */ parts: { tension: number; at: Vec; /** As drawn. */ drawn: Vec; length: number }[]; /** Per cent. */ stretch: number; /** Unstretched, in the lengths of the drawing. */ length: number; /** Its line at rest. */ line: Vec[] }
export interface Loads {
  reactions: Reaction[]
  runs: RunLoad[]
  /** The force that goes through a piece of gear, in kN: the largest at any of its ports. */
  through: Map<string, number>
  /** The drawing at rest, with every rope as long as it is under load. */
  items: Item[]
  /** Loads that nothing holds. */
  falling: string[]
  /** For whoever holds a rope that carries something: the pulls that hold and raise it. */
  hauls: Haul[]
  /** Loads that balance each other over a pulley. */
  balances: Balance[]
  /** The pull that was entered, and what it does. */
  pulled?: Pulled
  /** People and ends whose pull is not shown, as they are taken to hold. */
  ignored: Haul['hand'][]
  /** What hangs in the system, in kilograms. */
  mass: number
  /** False when no balance was found: then the values mean nothing. */
  settled: boolean
}

/** Forces below this do not show, in kN. */
export const LEAST = 0.005
const size = (v: Vec) => Math.hypot(v.x, v.y)

export function loadsOf(items: Item[]): Loads {
  const box = itemsBox(items) ?? { x: 0, y: 0, w: 0, h: 0 }
  const { net, rest, hauls, balances, pulled, ignored } = pullOn(items, Math.max(600, 1.5 * Math.hypot(box.w, box.h)))
  const where = (p: Place): Vec => placeAt(net, rest, p), still = { moves: net.bodies.map(() => ({ x: 0, y: 0, turn: 0 })) }, asDrawn = (p: Place): Vec => placeAt(net, still, p)

  // The forces on each piece of gear, by the place they act on, and on each firm point.
  const on = net.bodies.map(() => new Map<string, { at: Vec; drawn: Vec; force: Vec }>()), held = net.holds.map(() => ({ x: 0, y: 0 }))
  const push = (p: Place, f: Vec) => {
    if (p.body !== undefined) { const key = `${Math.round(p.at.x)} ${Math.round(p.at.y)}`, old = on[p.body].get(key); on[p.body].set(key, { at: where(p), drawn: asDrawn(p), force: add(old?.force ?? { x: 0, y: 0 }, f) }) }
    else { const k = net.holds.findIndex((h) => h.at === p.at); if (k >= 0) held[k] = add(held[k], f) }
  }
  net.joints.forEach((j, k) => { push(j.a, rest.joint[k]); push(j.b, mul(rest.joint[k], -1)) })
  const runs = net.runs.map((r, k): RunLoad => {
    const line = r.places.map(where), ts = rest.tension[k], ls = line.slice(1).map((b, i) => dist(line[i], b)), whole = ls.reduce((a, b) => a + b, 0)
    line.slice(1).forEach((b, i) => { if (ls[i] < 1e-6) return; const f = mul(sub(b, line[i]), ts[i] / ls[i]); push(r.places[i], f); push(r.places[i + 1], mul(f, -1)) })
    // Stretches with nearly the same tension share a label, on the longest of them.
    const parts: (RunLoad['parts'][number] & { first: number })[] = []
    ts.forEach((tension, i) => {
      const at = mid(line[i], line[i + 1]), drawn = mid(asDrawn(r.places[i]), asDrawn(r.places[i + 1])), own = parts.at(-1)
      if (!own || Math.abs(own.first - tension) > 0.03 * Math.max(own.first, tension)) parts.push({ tension, at, drawn, length: ls[i], first: tension })
      else if (ls[i] > own.length) Object.assign(own, { tension, at, drawn, length: ls[i] })
    })
    return { rope: r.rope.id, tension: Math.max(...ts), parts: parts.map(({ tension, at, drawn, length }) => ({ tension, at, drawn, length })), stretch: whole ? ts.reduce((a, t, i) => a + stretchAt(r.give, t) * ls[i], 0) / whole : 0, length: r.length, line }
  })

  const reactions: Reaction[] = [
    ...net.bodies.flatMap((b, i): Reaction[] => {
      if (!b.fixed || !on[i].size) return []
      const all = [...on[i].values()], force = all.map((x) => x.force).reduce(add), most = all.reduce((x, y) => (size(y.force) > size(x.force) ? y : x))
      return [{ kind: 'gear', id: b.gear.id, at: most.at, drawn: most.drawn, force }]
    }),
    ...net.holds.map((h, k): Reaction => ({ kind: h.kind, id: h.rope, at: h.at, drawn: h.at, force: held[k] })),
  ].filter((r) => size(r.force) > LEAST)

  const moved = new Map(net.bodies.map((b, i) => [b.gear.id, { ...b.gear, ...where({ body: i, at: { x: 0, y: 0 } }), rot: b.gear.rot + (rest.moves[i].turn * 180) / Math.PI }]))
  /** For each rope, which of its points are left at rest. */
  const kept = new Map<string, number[]>()
  const atRest = items.map((i): Item => {
    if (i.type === 'gear') return moved.get(i.id) ?? i
    if (i.type !== 'rope' || i.ghost) return i
    const taut = runs.filter((r) => r.rope === i.id).every((r) => r.tension > LEAST), last = i.nodes.length - 1
    // Ends that are knotted together move with their knot.
    const ends = net.runs.filter((r) => r.rope.id === i.id), knot = [ends[0]?.places[0], ends.at(-1)?.places.at(-1)].map((p) => (p?.body !== undefined && !items.some((g) => g.id === net.bodies[p.body!].gear.id) ? rest.moves[p.body] : undefined))
    const nodes = i.nodes.map((n, k) => ({ ...n, ...(!n.attach && (k === 0 || k === last) && knot[k ? 1 : 0] && add(n, knot[k ? 1 : 0]!)), ...(taut && { bend: undefined }) }))
    const keep = nodes.flatMap((n, k) => (!taut || k === 0 || k === last || n.attach || net.holds.some((h) => h.kind === 'edge' && h.rope === i.id && dist(h.at, n) < 1e-6) ? [k] : []))
    kept.set(i.id, keep)
    return { ...i, nodes: keep.map((k) => nodes[k]) }
  })
  /** A line that bends under load still lies on the side of a wheel on which it was drawn, such as under a trolley's wheels. */
  const onItsSide = (rope: Rope, was: Rope): Rope => {
    const now = resolveNodes(rope, atRest), before = resolveNodes(was, items), keep = kept.get(rope.id)!
    return { ...rope, nodes: rope.nodes.map((n, k) => (k === 0 || k === now.length - 1 || !now[k].r || now[k].way || wheelSide(now, k) === wheelSide(before, keep[k]) ? n : { ...n, flip: !n.flip })) }
  }
  return {
    reactions, runs, hauls, balances, pulled, ignored, settled: rest.settled,
    through: new Map(net.bodies.map((b, i) => [b.gear.id, Math.max(0, ...[...on[i].values()].map((x) => size(x.force)))])),
    items: atRest.map((i, k) => (i.type === 'rope' && kept.has(i.id) ? onItsSide(i, items[k] as Rope) : i)),
    falling: net.bodies.filter((b, i) => rest.falling.has(i) && b.weight > 0).map((b) => b.gear.id),
    mass: net.bodies.filter((b, i) => !b.fixed && !rest.falling.has(i)).reduce((m, b) => m + massOf(b.gear), 0),
  }
}

const known = new WeakMap<Item[], Loads>()
/** The same drawing is reckoned once, however many parts of the screen show it. */
export function loadsIn(items: Item[]): Loads {
  let l = known.get(items)
  if (!l) known.set(items, (l = loadsOf(items)))
  return l
}
