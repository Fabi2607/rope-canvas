import { gearType } from './catalog'
import { LOOPS, knotLength, longerRange, loopEnd, withReach } from './knots'
import { productOf, shapeOf, wayOf } from './products'
import { REEVES, SLOTS, leadThrough, type Layer, type Led, type Slot, type DeviceWay, type Way } from './reeve'
import type { Arrow, Attach, Gear, Item, Rope, Vec } from './types'

export interface Box { x: number; y: number; w: number; h: number }

export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y })
export const mul = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k })
export const len = (a: Vec): number => Math.hypot(a.x, a.y)
export const dist = (a: Vec, b: Vec): number => len(sub(a, b))
export const mid = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
export const unit = (a: Vec): Vec => { const l = len(a); return l < 1e-9 ? { x: 1, y: 0 } : mul(a, 1 / l) }
const perp = (a: Vec): Vec => ({ x: -a.y, y: a.x })
const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x
export const rotate = (a: Vec, deg: number): Vec => {
  const r = (deg * Math.PI) / 180
  return { x: a.x * Math.cos(r) - a.y * Math.sin(r), y: a.x * Math.sin(r) + a.y * Math.cos(r) }
}

export const gearPoint = (g: Gear, p: Vec): Vec =>
  add(g, rotate({ x: p.x * g.scale * (g.flip ? -1 : 1), y: p.y * g.scale }, g.rot))

export interface WorldPort extends Vec { id: string; r: number; gear: string; bar?: true; hitch?: true; screw?: true; lock?: 'over' | 'behind'; post?: true; mouth?: true; lead?: Vec }

/** The other way round: a point of the drawing in the coordinates of a symbol. */
export const gearLocal = (g: Gear, p: Vec): Vec => { const q = rotate(sub(p, g), -g.rot); return { x: (q.x / g.scale) * (g.flip ? -1 : 1), y: q.y / g.scale } }

export const gearPorts = (g: Gear): WorldPort[] =>
  (shapeOf(g)?.ports ?? []).map((p) => ({ ...gearPoint(g, p), id: p.id, r: (p.r ?? 0) * g.scale, gear: g.id, bar: p.bar, ...(p.hitch && { hitch: true as const }), ...(p.screw && { screw: true as const }), ...(p.lock && { lock: p.lock }), ...(p.post && { post: true as const }), ...(p.mouth && { mouth: true as const }), ...(p.lead && { lead: unit(sub(gearPoint(g, add(p, p.lead)), gearPoint(g, p))) }) }))

/** Half the thickness of a connector's bar: its port lies as far out as rope in an eye does, 2.5 beyond the bar. */
export const barHalf = (c: Gear, bar: WorldPort): number => bar.r - 2.5 * c.scale
/** Where the bar of another connector lies when it is linked into this one: inside, against this bar. */
export function linkPoint(c: Gear, bar: WorldPort, half: number): Vec {
  const other = gearPorts(c).find((p) => p.bar && p.id !== bar.id)
  return other ? add(bar, mul(unit(sub(other, bar)), barHalf(c, bar) + half)) : bar
}

export function findPort(items: Item[], at: Attach): WorldPort | undefined {
  const it = items.find((i) => i.id === at.gear)
  if (it?.type === 'rope') return at.port === TAIL.start || at.port === TAIL.end ? knotTail(it, items, at.port === TAIL.start ? 'start' : 'end') : undefined
  return it?.type === 'gear' ? gearPorts(it).find((p) => p.id === at.port) : undefined
}

/** Ports on a rope: the tail of a knot at either end, for another rope to tie on. */
export const TAIL = { start: 'start-tail', end: 'end-tail' } as const
export const ropePorts = (rope: Rope, items: Item[]): WorldPort[] =>
  (['start', 'end'] as const).flatMap((tip) => knotTail(rope, items, tip) ?? [])

/** Where a rope keeps how much longer the loop at each end is. */
export const LOOP_KEY = { start: 'startLoop', end: 'endLoop' } as const
/** The room the knots at a rope's ends take. */
export const knotRooms = (r: Rope) => ({ start: (knotLength(r.start, r.startLoop) * strandWidth(r)) / 6, end: (knotLength(r.end, r.endLoop) * strandWidth(r)) / 6 })

/**
 * The handle on the loop at a rope's end: where the loop meets its knot. `longer` says how much longer the loop is when
 * the handle is dragged to a point; it clicks back to the usual length.
 */
export function endLoop(rope: Rope, items: Item[], tip: 'start' | 'end'): { at: Vec; longer: (p: Vec) => number } | undefined {
  const body = loopEnd(rope[tip])
  if (body === undefined || rope.nodes.length < 2) return undefined
  const nodes = resolveNodes(rope, items), shape = ropeShape(nodes, knotRooms(rope)), from = tip === 'start' ? nodes[0] : nodes[nodes.length - 1]
  const cut = tip === 'start' ? shape.startCut : shape.endCut, way = unit(sub(cut, from)), k = strandWidth(rope) / 6
  const [least, most] = longerRange(rope[tip])
  return {
    at: add(from, mul(way, (body + (rope[LOOP_KEY[tip]] ?? 0)) * k)),
    longer: (p) => { const d = sub(p, from), l = Math.round((d.x * way.x + d.y * way.y) / k - body); return Math.abs(l) < 3 ? 0 : Math.min(most, Math.max(least, l)) },
  }
}

const resolving = new Set<string>()
/**
 * Where the tail of the knot at one end of a rope ends, drawn as `Scene` draws the knot; rope tied on leaves along it.
 * A rope that hangs off its own tail, directly or through others, has none.
 */
export function knotTail(rope: Rope, items: Item[], tip: 'start' | 'end'): WorldPort | undefined {
  const knot = withReach(rope[tip], null, rope[LOOP_KEY[tip]])
  if (!knot || knot.stitches || rope.nodes.length < 2 || resolving.has(rope.id)) return undefined
  resolving.add(rope.id)
  try {
    const nodes = resolveNodes(rope, items)
    const shape = ropeShape(nodes, knotRooms(rope))
    const at = tip === 'start' ? nodes[0] : nodes[nodes.length - 1], cut = tip === 'start' ? shape.startCut : shape.endCut
    const scale = dist(at, cut) / knot.length
    if (scale < 0.05) return undefined
    const turn = (Math.atan2(cut.y - at.y, cut.x - at.x) * 180) / Math.PI
    const point = ([x, y]: [number, number, number]) => add(at, rotate({ x: x * scale, y: y * scale }, turn))
    const end = point(knot.path[0])
    return { ...end, id: TAIL[tip], r: 0, gear: rope.id, lead: unit(sub(end, point(knot.path[3]))) }
  } finally {
    resolving.delete(rope.id)
  }
}

// ---------------------------------------------------------------- rope path

export interface PathNode extends Vec {
  r: number; bend?: Vec; flip?: boolean; lead?: Vec
  /** The way through a device, from where the rope comes in to where it goes on. */
  way?: Led
}
/** Where the rope comes to a node, and where it goes on from there. */
const into = (n: PathNode): Vec => n.way?.points[0] ?? n
const outOf = (n: PathNode): Vec => n.way?.points.at(-1) ?? n
/** Both ends of the section that starts at node i. */
export const sectionEnds = (nodes: PathNode[], i: number): [Vec, Vec] => [outOf(nodes[i]), into(nodes[i + 1])]

const devices = Object.fromEntries(Object.entries(REEVES).map(([k, r]) => [k, { led: leadThrough(r.way), edge: r.edge }]))
const own = new WeakMap<Way, Led>()
/** The way through a device that has one of its own, if a rope takes it at this port. */
const ledBy = (way: DeviceWay | undefined, port: string, spur: boolean) => {
  if (!way?.ports.includes(port)) return undefined
  const line = (spur && way.spur) || way.line
  if (!own.has(line)) own.set(line, leadThrough(line))
  return { led: own.get(line)!, edge: undefined }
}
/**
 * Round a post: behind it from one side to the other, and straight on to where the rope comes from and goes. Of the two
 * ways round it takes the shorter one; `flip` takes the other, which is a full turn where the rope runs past.
 */
function roundPost(g: Gear, port: WorldPort, from: Vec, to: Vec, flip: boolean): Led {
  const at = (x: number, y = 0) => add(port, rotate({ x: x * (port.r - g.scale), y: y * g.scale }, g.rot))
  const way = ([-1, 1] as const).map((s) => ({ s, far: dist(from, at(s)) + dist(at(-s), to) })).sort((a, b) => a.far - b.far)[flip ? 1 : 0].s
  const [a, b] = [at(way), at(-way)], off = (p: Vec, q: Vec) => add(p, mul(unit(sub(q, p)), 0.5))
  const points = [off(a, from), a, at(way * 0.6, -2), at(0, -3), at(-way * 0.6, -2), b, off(b, to)]
  return { points, layers: ['over', 'behind', 'behind', 'behind', 'behind', 'over', 'over'] }
}
/** Where the rim of an open bag ends at the sides. */
const RIM = { x: 13, y: -19 }
/**
 * Out of a bag and over its rim, for a rope that goes on to the side or down. One that goes up leaves the bag freely.
 */
function overRim(g: Gear, port: WorldPort, to: Vec): Led | undefined {
  const q = gearLocal(g, to), start = gearLocal(g, port), s = q.x < 0 ? -1 : 1
  const r = 1 + 4 / g.scale, far = { x: q.x * s - RIM.x, y: q.y - RIM.y }
  if (far.y <= -0.6 * Math.abs(far.x) || len(far) <= r) return undefined
  // It leaves the rim where it points to where it goes, at most straight down.
  const leaves = Math.min(0, Math.atan2(far.y, far.x) - Math.acos(r / len(far))), comes = Math.min(leaves, -Math.PI / 2)
  const onRim = (a: number) => ({ x: RIM.x + r * Math.cos(a), y: RIM.y + r * Math.sin(a) }), top = onRim(comes)
  // Straight up from inside, then in a bend onto the rim.
  const up = { x: start.x * s, y: top.y + ((top.x - start.x * s) * Math.cos(comes)) / Math.sin(comes) }
  const rise = [0, 0.2, 0.4, 0.6, 0.8].map((t) => add(add(mul({ x: start.x * s, y: start.y }, (1 - t) ** 2), mul(up, 2 * t * (1 - t))), mul(top, t * t)))
  const over = comes < leaves ? Array.from({ length: 9 }, (_, i) => onRim(comes + ((leaves - comes) * i) / 8)) : [top]
  const points = [...rise, ...over, add(over.at(-1)!, mul({ x: -Math.sin(leaves), y: Math.cos(leaves) }, 0.5))].map((p) => gearPoint(g, { x: p.x * s, y: p.y }))
  return { points, layers: points.map(() => 'over' as const) }
}
/** So wide is a post with a knot in front of it. */
const SLIM = 14
/**
 * Where the loop of a knot is drawn from that lies round a post: so far towards where the rope goes that the knot lies
 * beside the post, or in front of a slim one.
 */
function besidePost(g: Gear, port: WorldPort, to: Vec): Vec {
  const way = unit(sub(to, port)), across = Math.abs(rotate(way, -g.rot).x)
  return add(port, mul(way, Math.min(across * port.r + (1 - across) * Math.max(0, port.r - SLIM * g.scale) * 0.7, dist(port, to) * 0.6)))
}
/** Whether a braking carabiner is clipped into its eye. */
const onSpur = (g: Gear, items: Item[]) => {
  const eye = gearPorts(g).find((p) => p.id === 'eye')
  return !!eye && items.some((c) => c.type === 'gear' && c.id !== g.id && gearType(c.kind)?.ports.some((p) => p.id === 'spur') && gearPorts(c).some((p) => p.bar && dist(p, eye) < 6 * g.scale))
}
/** More than this, a strand does not turn over an edge: it leaves straight away. */
const MOST = 4
/**
 * The way of a rope through a device. Either strand can be the one to the anchor, and the brake strand can leave on
 * either side: whatever turns the rope least. `flip` takes the other side, or the other strand where there is one side only.
 */
function wayThrough(g: Gear, port: string, from: Vec, to: Vec, flip: boolean, items: Item[]): Led | undefined {
  const product = productOf(g), slot = product ? undefined : SLOTS[`${g.kind}/${port}`]
  if (slot) return throughSlot(g, slot, from, to, flip)
  const device = product || wayOf(g) ? ledBy(wayOf(g), port, onSpur(g, items)) : devices[`${g.kind}/${port}`]
  if (!device) return undefined
  const [ex, ey, er] = device.edge ?? [0, 0, 0], r = er * g.scale
  const fits = (device.edge ? [1, -1] : [1]).flatMap((side) => [false, true].map((back) => {
    const [anchor, brake] = back ? [to, from] : [from, to]
    const points = device.led.points.map((p) => gearPoint(g, { x: p.x * side, y: p.y })), layers = [...device.led.layers]
    const c = gearPoint(g, { x: ex * side, y: ey }), first = points.at(-1)!, turn = side * (g.flip ? -1 : 1)
    // Round the edge until the strand points at where it goes.
    const a = Math.atan2(first.y - c.y, first.x - c.x), d = sub(brake, c)
    const round = device.edge && len(d) > r ? (((Math.atan2(d.y, d.x) - turn * Math.acos(r / len(d)) - a) * turn) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) : 0
    const sweep = round > MOST ? 0 : round, steps = Math.ceil(sweep / 0.15)
    for (let k = 1; k <= steps; k++) { points.push(add(c, rotate(sub(first, c), (turn * sweep * k * 180) / steps / Math.PI))); layers.push('over') }
    const bent = Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(anchor, points[0])), unit(sub(points[0], points[1]))))))
    // A layer belongs to the stretch after its point.
    if (back) { points.reverse(); layers.reverse(); layers.push(layers.shift()!) }
    return { side, way: { points, layers, ...(back ? { back } : {}) }, cost: bent * 2 + (round > MOST ? 2 * Math.PI : sweep) + (back ? 0.02 : 0) + (side < 0 ? 0.01 : 0) }
  })).sort((a, b) => a.cost - b.cost)
  return (flip ? (fits.find((f) => f.side !== fits[0].side) ?? fits[1]) : fits[0]).way
}
/** The strand that runs more along the device is the loaded one. `flip` takes the other. */
function throughSlot(g: Gear, slot: Slot, from: Vec, to: Vec, flip: boolean): Led {
  const [x0, y0, x1, y1] = gearType(g.kind)!.box, front = slot.strands === 'front'
  const lean = (p: Vec) => { const l = gearLocal(g, p); return Math.abs(l.x - slot.x) / (Math.hypot(l.x - slot.x, l.y) || 1) }
  const back = lean(to) < lean(from) - 1e-6 !== flip, [load, brake] = back ? [to, from] : [from, to]
  /** From the slot towards a point, until it is a little outside the device; or only the part outside. */
  const ray = (y: number, target: Vec, more: number, outer = false): Vec[] => {
    const a = { x: slot.x, y }, l = gearLocal(g, target), d = unit(sub(l, a))
    const out = Math.min(d.x ? ((d.x > 0 ? x1 : x0) - a.x) / d.x : Infinity, d.y ? ((d.y > 0 ? y1 : y0) - a.y) / d.y : Infinity)
    const end = Math.min(out + more, dist(a, l) * 0.8), start = outer ? Math.min(out, end) : 0
    return Array.from({ length: 9 }, (_, i) => gearPoint(g, add(a, mul(d, start + ((end - start) * i) / 8))))
  }
  const outside: Layer = front ? 'over' : 'behind', inside: Layer = front ? 'behind' : 'over'
  // Behind the device, the strands also stay behind a connector that hangs down in front of it.
  const beyond = front ? 2 : 24, a = ray(slot.top, load, beyond), b = ray(slot.bottom, brake, beyond)
  const inner = [0.25, 0.5, 0.75].map((t) => gearPoint(g, { x: slot.x, y: slot.top + (slot.bottom - slot.top) * t }))
  const points = [...[...a].reverse(), ...inner, ...b]
  const layers = points.map((_, i): Layer => (i < 8 || i > 11 ? outside : inside))
  if (back) { points.reverse(); layers.reverse(); layers.push(layers.shift()!) }
  return { points, layers, slot: { first: front !== back, upper: ray(front ? slot.top : slot.bottom, front ? load : brake, 16, !front), behind: front, turn: [a[0], ...inner, b[0]] } }
}
const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y
/** The stretches of a way in one layer. */
export function stretches(way: Led, layer: Layer): Vec[][] {
  const out: Vec[][] = []
  way.points.slice(0, -1).forEach((p, i) => {
    if (way.layers[i] !== layer) return
    if (i && way.layers[i - 1] === layer) out.at(-1)!.push(way.points[i + 1])
    else out.push([p, way.points[i + 1]])
  })
  return out
}

/** Width of a strand as drawn, with its outline. */
export const strandWidth = (r: Rope) => (r.weight === 'cord' ? 4.4 : r.weight === 'tape' ? 7 : 6)
/** Knots with an eye that a connector goes through. */
export { LOOPS }
/**
 * How far from the centre of a bar the rope lies. The port's radius leaves 2.5 for the rope at scale 1.
 * Ropes that share a bar lie side by side: the first one is next to the bar.
 */
export function onBar(rope: Rope, items: Item[], at: Attach, port: WorldPort): number {
  const w = strandWidth(rope), scale = items.find((i): i is Gear => i.id === at.gear && i.type === 'gear')!.scale
  let first = 0
  for (const i of items) {
    if (i.id === rope.id) break
    if (i.type !== 'rope' || !i.ghost !== !rope.ghost) continue
    const closed = isSling(i)
    if (i.nodes.some((n, k) => n.attach?.gear === at.gear && n.attach.port === at.port && (closed || (k > 0 && k < i.nodes.length - 1) || LOOPS.has(k ? i.end : i.start)))) first += strandWidth(i)
  }
  return port.r - 2.5 * scale + w / 2 + first
}
/** A rope that comes back to where it starts, without ends. */
export const isSling = (r: Rope) => {
  const [a, b] = [r.nodes[0]?.attach, r.nodes[r.nodes.length - 1]?.attach]
  return r.nodes.length > 2 && r.start === 'none' && r.end === 'none' && !!a && a.gear === b?.gear && a.port === b.port
}

/** Rope nodes with attachments looked up. Rope ends meet the port centre, except on a sling: that has no ends. */
export function resolveNodes(rope: Rope, items: Item[]): PathNode[] {
  const sling = isSling(rope)
  const found = rope.nodes.map((n) => (n.attach && findPort(items, n.attach)) ?? n)
  /** A way takes in all ports of the product that come one after the other: up to which node, from node i. */
  const last = (g: Gear, i: number) => { let k = i; while (k + 2 < rope.nodes.length && rope.nodes[k + 1].attach?.gear === g.id && wayOf(g)?.ports.includes(rope.nodes[k + 1].attach!.port)) k++; return k }
  /** A bent section comes from where its bend is. */
  const by = (a: Vec, b: Vec, bend?: Vec) => (bend && len(bend) > 0.5 ? add(mid(a, b), mul(bend, 2)) : undefined)
  let done: { to: number; way: Led } | undefined
  return rope.nodes.map((n, i) => {
    const port = n.attach && findPort(items, n.attach)
    const inner = sling || (i > 0 && i < rope.nodes.length - 1)
    const r = port?.bar && n.attach ? onBar(rope, items, n.attach, port) : (port?.r ?? 0)
    const x = port?.x ?? n.x, y = port?.y ?? n.y
    const post = port?.post && items.find((o): o is Gear => o.type === 'gear' && o.id === port.gear)
    if (post && !(i > 0 && i < rope.nodes.length - 1)) {
      // A sling that begins here is drawn from one side to the other; what lies between is behind the post.
      const end = rope.nodes.length - 1, first = by(port, found[1], rope.nodes[0].bend) ?? found[1], final = by(found[end - 1], port, rope.nodes[end - 1].bend) ?? found[end - 1]
      if (sling) return { ...roundPost(post, port, final, first, !!rope.nodes[0].flip).points[i ? 1 : 5], r: 0, bend: n.bend }
      if (LOOPS.has(i ? rope.end : rope.start)) return { ...besidePost(post, port, i ? final : first), r: 0, bend: n.bend }
    }
    if (port?.mouth && !inner && rope.nodes.length > 1 && (i ? rope.end : rope.start) === 'none') {
      const g = items.find((o): o is Gear => o.type === 'gear' && o.id === port.gear)!, k = i ? i - 1 : 0
      const way = overRim(g, port, by(found[k], found[k + 1], rope.nodes[k].bend) ?? found[i ? k : 1])
      if (way) return { x, y, r: 0, bend: n.bend, way: i ? { ...way, points: [...way.points].reverse() } : way }
    }
    if (port && inner && (!sling || post)) {
      const g = items.find((o): o is Gear => o.type === 'gear' && o.id === port.gear)
      if (done && i <= done.to) {
        // Its way is behind it already: it goes on from the end.
        const [a, b] = done.way.points.slice(-2)
        return { x, y, r: 0, way: { points: [b, add(b, mul(unit(sub(b, a)), 0.5))], layers: ['over', 'over'] } }
      }
      const k = g ? last(g, i) : i, out = rope.nodes[k].bend
      const before = by(found[i - 1], port, rope.nodes[i - 1].bend) ?? found[i - 1], after = by(found[k], found[k + 1], out) ?? found[k + 1]
      const way = g && port.post ? roundPost(g, port, before, after, !!n.flip) : g && wayThrough(g, port.id, before, after, !!n.flip, items)
      if (way && k > i) { done = { to: k, way }; return { x, y, r: 0, flip: n.flip, way } }
      if (way) return { x, y, r: 0, bend: n.bend, flip: n.flip, way }
    }
    return { x, y, r: inner ? r : 0, bend: n.bend, flip: n.flip, lead: inner ? undefined : port?.lead }
  })
}

export interface RopeShape {
  d: string
  /** Midpoint of each segment as drawn, where the bend handle sits. */
  mids: Vec[]
  /** Points along the drawn rope, for bounds and hit tests. */
  samples: Vec[]
  /** Segment index for each sample. */
  segmentOf: number[]
  /** Unit vectors pointing from each end into the rope. */
  startDir: Vec
  endDir: Vec
  /** Where the plain rope begins and ends when room for knots was asked for. */
  startCut: Vec
  endCut: Vec
}

/**
 * Common tangent of two directed circles. `sa`/`sb` say on which side of the
 * travel direction the rope touches: +1 is perp(direction), -1 the other side.
 */
function tangent(a: Vec, ra: number, b: Vec, rb: number): [Vec, Vec] {
  const d = sub(b, a)
  const D = len(d)
  const u = unit(d)
  const k = D < 1e-9 ? 2 : (ra - rb) / D
  if (Math.abs(k) >= 1) return [a, b] // circles overlap: no tangent exists
  const n = add(mul(u, k), mul(perp(u), Math.sqrt(1 - k * k)))
  return [add(a, mul(n, ra)), add(b, mul(n, rb))]
}

/** Rope does not fold at a waypoint. This is how far before and after it the curve begins. */
const CORNER = 9
/** Within this length a rope turns from the way a knot's strand leaves to its own. */
const LEAD = 34
/** It starts this much inside the knot, so that the joint does not show. */
const LAP = 1.5

const f = (n: number) => String(Math.round(n * 100) / 100)
const xy = (p: Vec) => `${f(p.x)} ${f(p.y)}`

/** The point that a bent section is drawn towards. */
const ctrlOf = (nodes: PathNode[], i: number): Vec | null => {
  const bend = nodes[i].bend
  return bend && len(bend) > 0.5 ? add(mid(...sectionEnds(nodes, i)), mul(bend, 2)) : null
}
/** The side of its way on which a rope has the wheel at node i, coming by section `before` and going on by `after`: naturally inside the turn. */
export function wheelSide(nodes: PathNode[], i: number, before = i - 1, after = i): 1 | -1 {
  const inDir = sub(nodes[i], ctrlOf(nodes, before) ?? outOf(nodes[before])), outDir = sub(ctrlOf(nodes, after) ?? into(nodes[after + 1]), nodes[i])
  return cross(inDir, outDir) < 0 !== !!nodes[i].flip ? 1 : -1
}

/**
 * `room` is the length to leave out of `d` at each end, for knots. Short ropes leave out less.
 * A rope that returns to where it began is a closed sling.
 */
export function ropeShape(nodes: PathNode[], room = { start: 0, end: 0 }): RopeShape {
  const empty: RopeShape = { d: '', mids: [], samples: nodes.map(({ x, y }) => ({ x, y })), segmentOf: nodes.map(() => 0), startDir: { x: 1, y: 0 }, endDir: { x: -1, y: 0 }, startCut: nodes[0] ?? { x: 0, y: 0 }, endCut: nodes[nodes.length - 1] ?? { x: 0, y: 0 } }
  if (nodes.length < 2) return empty

  const segs = nodes.length - 1
  const closed = segs > 1 && !room.start && !room.end && dist(nodes[0], nodes[segs]) < 0.01
  const ctrl = (i: number) => ctrlOf(nodes, i)
  // Signed wheel radius per node.
  const signed = nodes.map((n, i) => {
    const end = i === 0 || i === segs
    if (!n.r || (end && !closed)) return 0
    return n.r * wheelSide(nodes, i, end ? segs - 1 : i - 1, end ? 0 : i)
  })

  const samples: Vec[] = []
  const segmentOf: number[] = []
  const push = (p: Vec, s: number) => { samples.push(p); segmentOf.push(s) }
  const mids: Vec[] = []
  let d = ''
  let last: Vec | null = null
  let lastWay: Vec = { x: 1, y: 0 }
  let firstWay: Vec = lastWay
  let startDir = empty.startDir
  let endDir = empty.endDir
  let { startCut, endCut } = empty
  let first: Vec | null = null
  /** Ways into and out of a waypoint. Where they agree, the rope is smooth already. */
  const ways = (i: number): [Vec, Vec] => {
    const before = i ? i - 1 : segs - 1, after = i < segs ? i : 0
    return [unit(sub(nodes[i], ctrl(before) ?? outOf(nodes[before]))), unit(sub(ctrl(after) ?? into(nodes[after + 1]), nodes[i]))]
  }
  const rounded = (i: number) => {
    if (signed[i] || nodes[i].way || !(closed || (i > 0 && i < segs))) return false
    const [a, b] = ways(i)
    return a.x * b.x + a.y * b.y < 0.996
  }

  /** Leads the rope round node i, from the end of one segment to the start of the next. */
  const turnAt = (i: number, from: Vec, to: Vec, seg: number, wayIn: Vec, wayOut: Vec) => {
    const way = nodes[i].way?.points
    if (way) {
      d += way.map((p) => `L${xy(p)}`).join('')
      for (const p of way) push(p, seg - 0.5) // part of neither section
      return
    }
    let c: Vec = nodes[i]
    if (rounded(i)) {
      // Bent sections do not point at the waypoint: turn where their directions meet.
      const k = cross(wayIn, wayOut), gap = sub(to, from)
      const [p, q] = Math.abs(k) < 0.05 ? [0, 0] : [cross(gap, wayOut) / k, cross(gap, wayIn) / -k]
      if (p > 0 && q > 0 && p < 3 * CORNER && q < 3 * CORNER) c = add(from, mul(wayIn, p))
      d += `Q${xy(c)} ${xy(to)}`
      for (const t of [0.25, 0.5, 0.75]) push(add(add(mul(from, (1 - t) ** 2), mul(c, 2 * t * (1 - t))), mul(to, t * t)), seg)
      return
    }
    const s = signed[i]
    const r = Math.abs(s)
    const a0 = Math.atan2(from.y - c.y, from.x - c.x)
    const a1 = Math.atan2(to.y - c.y, to.x - c.x)
    const turn = s > 0 ? -1 : 1 // +1 is clockwise on screen
    const sweep = ((((a1 - a0) * turn) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
    // A nearly full circle means the true turn is slightly negative: no real contact.
    if (r && dist(from, to) > 0.01 && sweep < 1.9 * Math.PI) {
      d += `A${f(r)} ${f(r)} 0 ${sweep > Math.PI ? 1 : 0} ${turn > 0 ? 1 : 0} ${xy(to)}`
      const parts = Math.max(8, Math.ceil((sweep * r) / 2))
      for (let t = 1; t < parts; t++) {
        const ang = a0 + (turn * sweep * t) / parts
        push({ x: c.x + r * Math.cos(ang), y: c.y + r * Math.sin(ang) }, seg)
      }
    } else d += `L${xy(to)}`
  }

  for (let i = 0; i < segs; i++) {
    const [a, b] = sectionEnds(nodes, i), c = ctrl(i), from = nodes[i], to = nodes[i + 1]
    const [p, q] = c
      ? [tangent(a, signed[i], c, 0)[0], tangent(c, 0, b, signed[i + 1])[1]]
      : tangent(a, signed[i], b, signed[i + 1])

    const at = (t: number): Vec => c
      ? add(add(mul(p, (1 - t) ** 2), mul(c, 2 * t * (1 - t))), mul(q, t * t))
      : add(mul(p, 1 - t), mul(q, t))
    const most = dist(p, q) * (segs === 1 && room.start && room.end ? 0.45 : 0.85)
    const corner = Math.min(CORNER, dist(p, q) * 0.35)
    const lead = Math.min(LEAD, dist(p, q) * 0.35)
    const leadIn = from.way ? unit(sub(from.way.points.at(-1)!, from.way.points.at(-2)!)) : i === 0 && !closed && !room.start ? from.lead : undefined
    const leadOut = to.way ? unit(sub(to.way.points[0], to.way.points[1])) : i === segs - 1 && !closed && !room.end ? to.lead : undefined
    const cut0 = rounded(i) ? corner : leadIn ? lead : i === 0 ? Math.min(room.start, most) : 0
    const cut1 = rounded(i + 1) ? corner : leadOut ? lead : i === segs - 1 ? Math.min(room.end, most) : 0
    let t0 = 0, t1 = 1
    while (t0 < 0.9 && dist(at(t0), p) < cut0) t0 += 0.002
    while (t1 > t0 + 0.05 && dist(at(t1), q) < cut1) t1 -= 0.002
    const [from0, to1] = [at(t0), at(t1)]
    if (i === 0) startCut = from0
    if (i === segs - 1) endCut = to1

    // A cubic that starts along the strand and ends along the rope: no corner at either end.
    const along = (t: number) => unit(c ? add(mul(sub(c, p), 1 - t), mul(sub(q, c), t)) : sub(q, p))
    const cubic = (pts: [Vec, Vec, Vec, Vec]) => {
      for (const t of [0, 0.2, 0.4, 0.6, 0.8]) push(pts.reduce((s, v, k) => add(s, mul(v, [1, 3, 3, 1][k] * (1 - t) ** (3 - k) * t ** k)), { x: 0, y: 0 }), i)
      return `C${xy(pts[1])} ${xy(pts[2])} ${xy(pts[3])}`
    }
    if (leadIn && from.way) {
      if (!i) d += `M${xy(from.way.points[0])}`
      turnAt(i, last!, p, i, lastWay, leadIn)
      d += cubic([p, add(p, mul(leadIn, lead * 0.4)), sub(from0, mul(along(t0), lead * 0.4)), from0])
    } else if (leadIn) d += `M${xy(sub(p, mul(leadIn, LAP)))}L${xy(p)}${cubic([p, add(p, mul(leadIn, lead * 0.4)), sub(from0, mul(along(t0), lead * 0.4)), from0])}`
    else if (!last) { d += `M${xy(from0)}`; first = from0; firstWay = along(t0) }
    else turnAt(i, last, from0, i, lastWay, along(t0))

    if (c) {
      const part = add(add(mul(p, (1 - t0) * (1 - t1)), mul(c, t0 * (1 - t1) + t1 * (1 - t0))), mul(q, t0 * t1))
      d += `Q${xy(part)} ${xy(to1)}`
    } else d += `L${xy(to1)}`
    for (let t = 0; t <= 16; t++) push(at(rounded(i) || rounded(i + 1) || leadIn || leadOut ? t0 + ((t1 - t0) * t) / 16 : t / 16), i)
    mids.push(at(0.5))
    if (i === 0) startDir = unit(sub(c ?? q, p))
    if (i === segs - 1) endDir = unit(sub(c ?? p, q))
    if (leadOut) { d += cubic([to1, add(to1, mul(along(t1), lead * 0.4)), add(q, mul(leadOut, lead * 0.4)), q]); if (!to.way) d += `L${xy(sub(q, mul(leadOut, LAP)))}`; push(q, i) }
    last = to1
    lastWay = along(t1)
  }
  if (!closed && nodes[segs].way) turnAt(segs, last!, last!, segs, lastWay, lastWay)
  if (closed && last && first) turnAt(segs, last, first, segs - 1, lastWay, firstWay)
  return { d, mids, samples, segmentOf, startDir, endDir, startCut, endCut }
}

// ---------------------------------------------------------------- bounds

export function boxOf(points: Vec[], pad = 0): Box | null {
  if (!points.length) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of points) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y)
  }
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad }
}

export const corners = (b: Box): Vec[] => [
  { x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h },
]

export const union = (boxes: (Box | null)[]): Box | null =>
  boxOf(boxes.filter((b): b is Box => !!b).flatMap(corners))

export const overlaps = (a: Box, b: Box): boolean =>
  a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h

/** Text is measured by estimate so bounds work without a browser. */
export const textWidth = (text: string, size: number): number =>
  Math.max(...text.split('\n').map((l) => [...l].reduce((w, c) => w + (/[A-ZÄÖÜMmWw@%]/.test(c) ? 0.76 : 0.56), 0))) * size

export const arrowCtrl = (a: Arrow): Vec => add(mid(a.a, a.b), mul(a.bend, 2))

export const ARROW_LABEL_SIZE = 14
/** Centre of an arrow's label. It sits on the line, or beside it when it would hide a short arrow. */
export function arrowLabelAt(a: Arrow): Vec & { beside: boolean } {
  const m = add(mid(a.a, a.b), a.bend)
  const dir = unit(sub(a.b, a.a))
  const w = textWidth(a.label, ARROW_LABEL_SIZE) + 8, h = 20
  const heads = a.style === 'arrow' ? 44 : a.style === 'dimension' ? 36 : 12
  if (dist(a.a, a.b) >= Math.abs(dir.x) * w + Math.abs(dir.y) * h + heads) return { ...m, beside: false }
  const n = len(a.bend) > 1 ? unit(a.bend) : Math.abs(dir.y) > Math.abs(dir.x) ? { x: 1, y: 0 } : { x: 0, y: -1 }
  return { ...add(m, mul(n, (Math.abs(n.x) * w + Math.abs(n.y) * h) / 2 + 7)), beside: true }
}

export const GEAR_LABEL_SIZE = 13

export function gearBox(g: Gear): Box {
  const [l, t, r, b] = shapeOf(g)?.box ?? [-15, -15, 15, 15]
  return boxOf([{ x: l, y: t }, { x: r, y: t }, { x: r, y: b }, { x: l, y: b }].map((p) => gearPoint(g, p)))!
}

/** Marks and loads print their label inside the symbol. */
export const labelInside = (kind: string) => kind === 'number' || kind === 'load'

export function gearLabelAnchor(g: Gear): Vec & { anchor: 'start' | 'middle' | 'end' } {
  const b = gearBox(g)
  const cy = b.y + b.h / 2 + 4
  switch (g.labelSide) {
    case 'left': return { x: b.x - 6, y: cy, anchor: 'end' }
    case 'above': return { x: b.x + b.w / 2, y: b.y - 7, anchor: 'middle' }
    case 'below': return { x: b.x + b.w / 2, y: b.y + b.h + 16, anchor: 'middle' }
    default: return { x: b.x + b.w + 6, y: cy, anchor: 'start' }
  }
}

const labelBox = (at: Vec, anchor: 'start' | 'middle' | 'end', text: string, size: number): Box => {
  const w = textWidth(text, size)
  return { x: at.x - (anchor === 'start' ? 0 : anchor === 'end' ? w : w / 2), y: at.y - size, w, h: size * 1.3 }
}

/** The words beside a piece of gear. */
export function captionBox(g: Gear): Box | null {
  if (!g.label || labelInside(g.kind)) return null
  const at = gearLabelAnchor(g)
  return labelBox(at, at.anchor, g.label, GEAR_LABEL_SIZE)
}
export function itemBox(item: Item, items: Item[]): Box | null {
  switch (item.type) {
    case 'gear': {
      return union([gearBox(item), captionBox(item)])
    }
    case 'rope': {
      const s = ropeShape(resolveNodes(item, items))
      const at = s.mids[Math.floor(s.mids.length / 2)]
      return union([boxOf(s.samples, item.start === 'none' && item.end === 'none' ? 6 : 18), item.label && at ? labelBox(add(at, { x: 9, y: -7 }), 'start', item.label, GEAR_LABEL_SIZE) : null])
    }
    case 'terrain': return boxOf(item.points, 2)
    case 'text': return { x: item.x, y: item.y - item.size, w: textWidth(item.text, item.size), h: item.text.split('\n').length * item.size * 1.25 + item.size * 0.15 }
    case 'arrow': {
      const m = add(mid(item.a, item.b), item.bend)
      return union([boxOf([item.a, item.b, m], 8), item.label ? labelBox(add(arrowLabelAt(item), { x: 0, y: 5 }), 'middle', item.label, ARROW_LABEL_SIZE) : null])
    }
    case 'inset': return boxOf([
      { x: item.x - item.r, y: item.y - item.r }, { x: item.x + item.r, y: item.y + item.r },
      sub(item.target, { x: item.r / item.zoom, y: item.r / item.zoom }), add(item.target, { x: item.r / item.zoom, y: item.r / item.zoom }),
    ], 2)
  }
}

export const itemsBox = (items: Item[], all = items): Box | null => union(items.map((i) => itemBox(i, all)))

/** The drawn points of one rope section (between node i and i + 1), joined to the section before it. */
export function sectionPoints(shape: RopeShape, i: number): Vec[] {
  const from = shape.segmentOf.indexOf(i), to = shape.segmentOf.lastIndexOf(i)
  return from < 0 ? [] : shape.samples.slice(Math.max(0, from - 1), to + 1)
}
