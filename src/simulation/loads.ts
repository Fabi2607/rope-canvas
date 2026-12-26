import { add, dist, mul, resolveNodes, wheelSide } from '../model/geometry'
import { products, type Product } from '../model/products'
import { stretchAt } from '../model/stretch'
import type { Item, Rope, Vec } from '../model/types'
import { momentOf } from './moment'
import { GRAVITY, massOf, type Hand, type Place } from './network'
import { placeAt, pullAlong } from './solve'

/** A force on something firm: an anchor, a person on the ground, an edge, or an end held by hand. */
export interface Reaction { kind: 'gear' | 'end' | 'edge'; /** The gear, or the rope. */ id: string; /** At rest. */ at: Vec; /** As drawn. */ drawn: Vec; /** The pull on it, in kN. */ force: Vec }
export interface RunLoad { rope: string; /** The highest along it, in kN. */ tension: number; /** Where friction makes it differ, each tension once, with the longest stretch that has it. */ parts: { tension: number; /** The stretch of its line: from this point to the next. */ from: number; length: number }[]; /** Per cent. */ stretch: number; /** Unstretched, in the lengths of the drawing. */ length: number; /** Its line at rest. */ line: Vec[]; /** As drawn. */ drawn: Vec[] }
/** A load that is not in balance, as it begins to move. */
export interface Motion { id: string; /** At rest. */ at: Vec; /** As drawn. */ drawn: Vec; /** What all forces on it add up to, in kN: its mass times its acceleration. */ force: Vec; /** In m/s². */ acceleration: number }
export interface Loads {
  reactions: Reaction[]
  /** Loads that are not in balance. They are shown once they speed up evenly. */
  moving: Motion[]
  runs: RunLoad[]
  /** The force that goes through a piece of gear, in kN: the largest at any of its ports. */
  through: Map<string, number>
  /** The drawing at rest, with every rope as long as it is under load. */
  items: Item[]
  /** The drawing as it is. */
  drawn: Item[]
  /** Loads that nothing holds. */
  falling: string[]
  /** The pulls that were entered, in kN. */
  pulls: { hand: Hand; force: number }[]
  /** Loads went a short way with those pulls, to where they are at rest again: they are shown there. */
  shifted: boolean
  /** Progress captures that hold a load. */
  holding: string[]
  /** What hangs in the system, in kilograms. */
  mass: number
  /** False when no balance was found: then the values mean nothing. */
  settled: boolean
}

/** Forces below this do not show, in kN. */
export const LEAST = 0.005
const size = (v: Vec) => Math.hypot(v.x, v.y)

export function loadsOf(items: Item[]): Loads {
  const { net, rest, drive, shifted, pulls, holding } = momentOf(items)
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
    line.slice(1).forEach((b, i) => { const f = mul(pullAlong(line[i], b), ts[i]); push(r.places[i], f); push(r.places[i + 1], mul(f, -1)) })
    // Stretches with nearly the same tension share a label, on the longest of them.
    const parts: (RunLoad['parts'][number] & { first: number })[] = []
    ts.forEach((tension, i) => {
      const own = parts.at(-1)
      if (!own || Math.abs(own.first - tension) > 0.03 * Math.max(own.first, tension)) parts.push({ tension, from: i, length: ls[i], first: tension })
      else if (ls[i] > own.length) Object.assign(own, { tension, from: i, length: ls[i] })
    })
    return { rope: r.rope.id, tension: Math.max(...ts), parts: parts.map(({ tension, from, length }) => ({ tension, from, length })), stretch: whole ? ts.reduce((a, t, i) => a + stretchAt(r.give, t) * ls[i], 0) / whole : 0, length: r.length, line, drawn: r.places.map(asDrawn) }
  })

  const reactions: Reaction[] = [
    ...net.bodies.flatMap((b, i): Reaction[] => {
      if (!b.fixed || !on[i].size) return []
      const all = [...on[i].values()], force = all.map((x) => x.force).reduce(add), most = all.reduce((x, y) => (size(y.force) > size(x.force) ? y : x))
      return [{ kind: 'gear', id: b.gear.id, at: most.at, drawn: most.drawn, force }]
    }),
    ...net.holds.map((h, k): Reaction => ({ kind: h.kind, id: h.rope, at: h.at, drawn: h.at, force: held[k] })),
  ].filter((r) => size(r.force) > LEAST)

  const moving = net.bodies.flatMap((b, i): Motion[] => {
    const force = drive[i], centre = { body: i, at: b.centre }
    return force ? [{ id: b.gear.id, at: where(centre), drawn: asDrawn(centre), force, acceleration: (size(force) / b.weight) * GRAVITY }] : []
  })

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
    reactions, moving, runs, shifted, holding, pulls: [...pulls].map(([hand, force]) => ({ hand, force })), settled: rest.settled,
    through: new Map(net.bodies.map((b, i) => [b.gear.id, Math.max(0, ...[...on[i].values()].map((x) => size(x.force)))])),
    drawn: items,
    items: atRest.map((i, k) => (i.type === 'rope' && kept.has(i.id) ? onItsSide(i, items[k] as Rope) : i)),
    falling: net.bodies.filter((b, i) => rest.falling.has(i) && b.weight > 0).map((b) => b.gear.id),
    mass: net.bodies.filter((b, i) => !b.fixed && !rest.falling.has(i)).reduce((m, b) => m + massOf(b.gear), 0),
  }
}

/** With the products they were reckoned with: other packs may bring other ports. */
const known = new WeakMap<Item[], { loads: Loads; with: readonly Product[] }>()
export function knownLoads(items: Item[]): Loads | null {
  const k = known.get(items)
  return k && k.with === products() ? k.loads : null
}
/** Keeps what the worker reckoned. The drawing it was sent is a copy: `drawn` is the original again. */
export const keepLoads = (items: Item[], loads: Loads): void => { known.set(items, { loads: { ...loads, drawn: items }, with: products() }) }
/**
 * The same drawing is reckoned once, however many parts of the screen show it. Where it is not known yet this blocks
 * the page, so ask for it with `reckon` or `useLoads` before.
 */
export function loadsIn(items: Item[]): Loads {
  let l = knownLoads(items)
  if (!l) known.set(items, { loads: (l = loadsOf(items)), with: products() })
  return l
}
