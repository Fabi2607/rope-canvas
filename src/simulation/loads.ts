import { add, dist, itemsBox, mid, mul, resolveNodes, rotate, sub, wheelSide } from '../model/geometry'
import type { Item, Rope, Vec } from '../model/types'
import { massOf, networkOf, type Place } from './network'
import { settle } from './solve'

/** A force on something firm: an anchor, a person on the ground, an edge, or an end held by hand. */
export interface Reaction { kind: 'gear' | 'end' | 'edge' | 'pull'; /** The gear, or the rope. */ id: string; /** At rest. */ at: Vec; /** The pull on it, in kN. */ force: Vec }
export interface RunLoad { rope: string; tension: number; /** Per cent. */ stretch: number; /** Unstretched, in the lengths of the drawing. */ length: number; /** Where a label goes, at rest. */ at: Vec; /** Its line at rest. */ line: Vec[] }
export interface Loads {
  reactions: Reaction[]
  runs: RunLoad[]
  /** The force that goes through a piece of gear, in kN: the largest at any of its ports. */
  through: Map<string, number>
  /** The drawing at rest, with every rope as long as it is under load. */
  items: Item[]
  /** Loads that nothing holds. */
  falling: string[]
  /** What hangs in the system, in kilograms. */
  mass: number
  /** False when no balance was found: then the values mean nothing. */
  settled: boolean
}

/** Forces below this do not show, in kN. */
export const LEAST = 0.005
const size = (v: Vec) => Math.hypot(v.x, v.y)

export function loadsOf(items: Item[]): Loads {
  const net = networkOf(items), box = itemsBox(items) ?? { x: 0, y: 0, w: 0, h: 0 }
  const rest = settle(net, Math.max(600, 1.5 * Math.hypot(box.w, box.h)))
  const turned = (i: number, p: Vec): Vec => { const { gear: g, pivot } = net.bodies[i], m = rest.moves[i]; return add(add(add(g, pivot), m), rotate(sub(p, pivot), (m.turn * 180) / Math.PI)) }
  const where = (p: Place): Vec => (p.free !== undefined ? add(p.at, rest.ends[p.free]) : p.body === undefined ? p.at : turned(p.body, p.at))

  // The forces on each piece of gear, by the place they act on, and on each firm point.
  const on = net.bodies.map(() => new Map<string, { at: Vec; force: Vec }>()), held = net.holds.map(() => ({ x: 0, y: 0 }))
  const push = (p: Place, f: Vec) => {
    if (p.body !== undefined) { const key = `${Math.round(p.at.x)} ${Math.round(p.at.y)}`, old = on[p.body].get(key); on[p.body].set(key, { at: where(p), force: add(old?.force ?? { x: 0, y: 0 }, f) }) }
    else if (p.free === undefined) { const k = net.holds.findIndex((h) => h.at === p.at); if (k >= 0) held[k] = add(held[k], f) }
  }
  net.joints.forEach((j, k) => { push(j.a, rest.joint[k]); push(j.b, mul(rest.joint[k], -1)) })
  const runs = net.runs.map((r, k): RunLoad => {
    const line = r.places.map(where), t = rest.tension[k]
    line.slice(1).forEach((b, i) => { const a = line[i], l = dist(a, b); if (l < 1e-6) return; const f = mul(sub(b, a), t / l); push(r.places[i], f); push(r.places[i + 1], mul(f, -1)) })
    const long = line.slice(1).reduce((best, b, i) => (dist(line[i], b) > dist(line[best], line[best + 1]) ? i : best), 0)
    return { rope: r.rope.id, tension: t, stretch: (100 * t) / r.stiff, length: r.length, at: mid(line[long], line[long + 1]), line }
  })

  const reactions: Reaction[] = [
    ...net.bodies.flatMap((b, i): Reaction[] => {
      if (!b.fixed || !on[i].size) return []
      const all = [...on[i].values()], force = all.map((x) => x.force).reduce(add), most = all.reduce((x, y) => (size(y.force) > size(x.force) ? y : x))
      return [{ kind: 'gear', id: b.gear.id, at: most.at, force }]
    }),
    ...net.holds.map((h, k): Reaction => ({ kind: h.kind, id: h.rope, at: h.at, force: held[k] })),
    ...net.pulls.map((p, k): Reaction => ({ kind: 'pull', id: p.rope, at: add(p.at, rest.ends[k]), force: mul(p.force, -1) })),
  ].filter((r) => size(r.force) > LEAST)

  const moved = new Map(net.bodies.map((b, i) => [b.gear.id, { ...b.gear, ...turned(i, { x: 0, y: 0 }), rot: b.gear.rot + (rest.moves[i].turn * 180) / Math.PI }]))
  const pulled = (rope: Rope) => net.pulls.findIndex((p) => p.rope === rope.id && dist(p.at, rope.nodes[0]) < 1e-6), pulledEnd = (rope: Rope) => net.pulls.findIndex((p) => p.rope === rope.id && dist(p.at, rope.nodes.at(-1)!) < 1e-6)
  /** For each rope, which of its points are left at rest. */
  const kept = new Map<string, number[]>()
  const atRest = items.map((i): Item => {
    if (i.type === 'gear') return moved.get(i.id) ?? i
    if (i.type !== 'rope' || i.ghost) return i
    const taut = runs.filter((r) => r.rope === i.id).every((r) => r.tension > LEAST), a = pulled(i), b = pulledEnd(i), last = i.nodes.length - 1
    const nodes = i.nodes.map((n, k) => ({ ...n, ...(k === 0 && a >= 0 && add(n, rest.ends[a])), ...(k === last && b >= 0 && add(n, rest.ends[b])), ...(taut && { bend: undefined }) }))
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
    reactions, runs, settled: rest.settled,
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
