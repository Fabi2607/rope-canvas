import { locksOf } from './bars'
import { gearType } from './catalog'
import { LOOPS, LOOP_KEY, add, boxOf, dist, gearBox, gearPorts, knotRooms, len, mul, onBar, overlaps, resolveNodes, ropeShape, rotate, stretches, strandWidth, sub, unit, type Box, type WorldPort } from './geometry'
import { KNOTS, crossings, withPost, withReach, type Knot } from './knots'
import type { Gear, Item, Rope, Vec } from './types'

/** Where a rope goes through gear: over one side, and behind the other. */
export interface Pass {
  gear: Gear
  /** The stretch of rope that the gear covers. */
  hidden: Vec[]
  /** The stretch that lies over the gear, and the distance along the rope where it starts. */
  front?: { points: Vec[]; from: number }
  /** The rope beside it is in front of all gear, so this is drawn after that. */
  raised: boolean
}

const inBox = (p: Vec, b: Box) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y

/** The part of a line from point `k` on, until it is `reach` away from `c` or comes to point `stop`. */
function leg(line: Vec[], k: number, step: 1 | -1, c: Vec, reach: number, stop: number): Vec[] {
  const out = [line[k]]
  for (let i = k + step; line[i] && (stop - i) * step >= 0; i += step) {
    const a = line[i - step], b = line[i], da = dist(a, c), db = dist(b, c)
    if (db > reach) return [...out, add(a, mul(sub(b, a), db > da ? Math.max(0, (reach - da) / (db - da)) : 0))]
    out.push(b)
  }
  return out
}

/** The gear that a loop is tied to, or that a rope runs round. A loop can also just lie on a connector. */
function holds(rope: Rope, i: number, at: Vec, items: Item[]): { gear: Gear; port?: WorldPort } | null {
  const { attach } = rope.nodes[i]
  const knot = !i ? rope.start : i === rope.nodes.length - 1 ? rope.end : 'none'
  const gear = items.find((o): o is Gear => o.type === 'gear' && (attach ? o.id === attach.gear : LOOPS.has(knot) && gearType(o.kind)?.category === 'Connectors' && inBox(at, gearBox(o))))
  const port = gear && attach && gearPorts(gear).find((p) => p.id === attach.port)
  return gear && (!attach || port?.bar) ? { gear, port } : null
}
/** The post that a rope is tied or led round at node i. */
function postAt(rope: Rope, i: number, items: Item[]): { gear: Gear; port: WorldPort } | undefined {
  const { attach } = rope.nodes[i], gear = attach && items.find((o): o is Gear => o.type === 'gear' && o.id === attach.gear), port = gear && gearPorts(gear).find((p) => p.id === attach!.port)
  return port?.post ? { gear: gear!, port } : undefined
}
/** The line of a knot at a rope's end that is tied at `c`, where the rope goes on at `cut`. */
function eyeOf({ path, length }: Pick<Knot, 'path' | 'length'>, c: Vec, cut: Vec): Vec[] {
  const x = unit(sub(cut, c)), scale = dist(cut, c) / length
  return path.map(([px, py]) => add(c, mul({ x: x.x * px - x.y * py, y: x.y * px + x.x * py }, scale)))
}
/** A line that lies behind a post from point `a` to `b`. Where it comes out on either side, it lies over the post again. */
function behindPost(gear: Gear, port: WorldPort, line: Vec[], a: number, b: number): Pass[] {
  const lengthTo = (j: number) => line.slice(1, j + 1).reduce((l, p, k) => l + dist(line[k], p), 0), reach = Math.max(16 * gear.scale, port.r), hidden = line.slice(a, b + 1)
  const back = leg(line, a, -1, line[a], reach, 0).reverse(), on = leg(line, b, 1, line[b], reach, line.length - 1)
  const fronts = [{ points: back, from: Math.max(0, lengthTo(a) - back.slice(1).reduce((l, p, k) => l + dist(back[k], p), 0)) }, { points: on, from: lengthTo(b) }]
  return fronts.filter((f) => f.points.length > 1).map((front) => ({ gear, hidden, front, raised: false }))
}
/** The knot at one end of a rope whose loop lies round a post. */
function postKnot(rope: Rope, tip: 'start' | 'end', items: Item[], { gear, port }: { gear: Gear; port: WorldPort }) {
  const nodes = resolveNodes(rope, items), shape = ropeShape(nodes, knotRooms(rope)), c = tip === 'start' ? nodes[0] : nodes[nodes.length - 1], cut = tip === 'start' ? shape.startCut : shape.endCut
  const x = unit(sub(cut, c)), scale = dist(cut, c) / (KNOTS[rope[tip]]!.length + (rope[LOOP_KEY[tip]] ?? 0)) || 1, r = port.r - gear.scale
  const into = (p: Vec): Vec => ({ x: (p.x * x.x + p.y * x.y) / scale, y: (p.y * x.x - p.x * x.y) / scale })
  const side = (s: number) => into(sub(add(port, rotate({ x: s * r, y: 0 }, gear.rot)), c))
  return withPost(rope[tip], [side(-1), side(1)], unit(into(rotate({ x: 0, y: -1 }, gear.rot))), rope[LOOP_KEY[tip]])
}
/** The knot at one end of a rope. The eye of a loop reaches round the bar it is tied to. */
export function knotAt(rope: Rope, tip: 'start' | 'end', items: Item[]): Knot | undefined {
  const i = tip === 'start' ? 0 : rope.nodes.length - 1, n = rope.nodes[i]
  const on = LOOPS.has(rope[tip]) ? holds(rope, i, n, items) : null, post = LOOPS.has(rope[tip]) ? postAt(rope, i, items) : undefined
  const w = strandWidth(rope)
  if (post) return postKnot(rope, tip, items, post)
  const reach = !on ? 0 : on.port && n.attach ? onBar(rope, items, n.attach, on.port) : (gearPorts(on.gear).find((p) => p.bar)?.r ?? 6.5 * on.gear.scale) - 2.5 * on.gear.scale + w / 2
  return withReach(rope[tip], on ? (reach * 6) / w : null, rope[LOOP_KEY[tip]])
}

/**
 * Finds where a rope goes through connectors. A loop tied to a bar, or a rope bending round one,
 * has two legs: one lies over the bar and one behind it. `over` and `under` sections decide which.
 * A section marked `under` lies behind all gear it crosses.
 */
export function passesOf(rope: Rope, items: Item[]): Pass[] {
  const nodes = resolveNodes(rope, items), end = nodes.length - 1
  if (end < 1) return []
  const shape = ropeShape(nodes, knotRooms(rope))
  const closed = end > 1 && rope.start === 'none' && rope.end === 'none' && dist(nodes[0], nodes[end]) < 0.01
  const gear = items.filter((i): i is Gear => i.type === 'gear')
  const passes: Pass[] = []

  rope.nodes.forEach((n, i) => {
    const tip = !i || i === end
    const knot = !tip ? 'none' : i ? rope.end : rope.start
    if (closed ? i === end : tip && !LOOPS.has(knot)) return
    const c = nodes[i], on = holds(rope, i, c, items), post = LOOPS.has(knot) ? postAt(rope, i, items) : undefined
    if (post) {
      const made = postKnot(rope, i ? 'end' : 'start', items, post)
      if (made) passes.push(...behindPost(post.gear, post.port, eyeOf(made, c, i ? shape.endCut : shape.startCut), ...made.hide))
      return
    }
    if (!on) return
    const g = on.gear
    // Beyond the rope's own turn, far enough to cross the curve of the bar.
    const reach = 13 * g.scale + Math.max(nodes[i].r, 2 * strandWidth(rope))
    const before = rope.nodes[closed && !i ? end - 1 : i - 1], raised = !!(n.over || before?.over)

    let line: Vec[], k = 0, low = 0, high: number, way: Vec, offset = 0
    if (LOOPS.has(knot)) {
      const cut = i ? shape.endCut : shape.startCut, { path, length } = knotAt(rope, i ? 'end' : 'start', items)!
      const x = unit(sub(cut, c)), scale = dist(cut, c) / length
      if (scale < 0.05) return
      way = x
      line = eyeOf({ path, length }, c, cut)
      path.forEach((p, j) => { if (p[0] < path[k][0]) k = j })
      // The eye ends where the knot begins.
      high = line.length - 1
      for (const at of crossings(path).flatMap((q) => [q.i, q.j])) {
        if (at < k) low = Math.max(low, Math.ceil(at))
        else high = Math.min(high, Math.floor(at))
      }
    } else {
      const toPrev = unit(sub(nodes[i - 1] ?? nodes[end - 1], c)), toNext = unit(sub(nodes[i + 1], c))
      way = add(toPrev, toNext)
      if (len(way) < 0.2) return // straight past the bar
      // The rope changes from the front to the back inside the opening, also when it is pulled to one side.
      const inside = unit(sub(g, c)), deep = dot(way, inside) < 0 ? inside : mul(unit(way), -1)
      // A sling has no ends: begin far from this bar.
      offset = closed && !i ? Math.floor(shape.samples.length / 2) : 0
      line = [...shape.samples.slice(offset), ...shape.samples.slice(0, offset)]
      const own = line.map((p, j) => ({ j, d: dist(p, c), s: dot(sub(p, c), deep) })).filter((p) => p.d <= reach)
      if (!own.length) return
      k = own.reduce((a, b) => (b.s > a.s + 1e-6 ? b : a)).j
      high = line.length - 1
    }
    // A strand can lie behind a thick bar right up to the knot. In front, the knot itself is drawn already.
    const short = LOOPS.has(knot) ? 2 : 0
    const legs = (by: number) => [leg(line, k, -1, c, reach, low + by), leg(line, k, 1, c, reach, high - by)]
    const [back, ahead] = legs(short), behind = legs(short && -1)
    if (back.length < 2 || ahead.length < 2) return
    const side = (l: Vec[]) => dot(unit(sub(l[l.length - 1], c)), { x: -way.y, y: way.x })
    const wish = tip && !closed ? 0 : Number(!!n.under) + Number(!!before?.over) - Number(!!before?.under) - Number(!!n.over)
    const hideOn = wish ? wish > 0 : side(ahead) > side(back)
    const points = hideOn ? back.reverse() : ahead
    const at = hideOn ? k - points.length + 1 : k
    const lengthTo = (j: number) => line.slice(1, Math.max(0, j) + 1).reduce((l, p, q) => l + dist(line[q], p), 0)
    // The first point of the leg behind may be cut short of a point of the line.
    const from = hideOn ? lengthTo(k) - points.slice(1).reduce((l, p, q) => l + dist(points[q], p), 0) : lengthTo(at)
    passes.push({ gear: g, hidden: behind[hideOn ? 1 : 0], front: { points, from }, raised })
  })

  // Inside a device, some stretches lie behind it, and some behind the connector it is clipped to.
  nodes.forEach(({ way }, i) => {
    const g = way && gear.find((o) => o.id === rope.nodes[i].attach?.gear)
    if (!g) return
    const post = postAt(rope, i, items)
    if (post) {
      const [hidden] = stretches(way, 'behind'), own = shape.samples.findIndex((_, j) => shape.segmentOf[j] === i - 0.5), nearest = (p: Vec) => shape.samples.reduce((b, q, j) => (j >= own && dist(q, p) < dist(shape.samples[b], p) ? j : b), Math.max(0, own))
      passes.push(...behindPost(g, post.port, shape.samples, nearest(hidden[0]), nearest(hidden.at(-1)!)))
      return
    }
    const behind = stretches(way, 'behind'), turned = shape.samples.findIndex((_, j) => shape.segmentOf[j] === i - 0.5) + Math.floor(way.points.length / 2)
    /** The marks on the rope go on where they are: so far along the rope this piece begins. */
    const front = (points: Vec[], first: boolean) => {
      const line = first ? shape.samples.slice(0, turned + 1) : shape.samples, near = (p: Vec) => line.reduce((b, q, j) => (j >= (first ? 0 : turned) && dist(q, p) < dist(line[b], p) ? j : b), line.length - 1)
      const [a, b] = [near(points[0]), near(points.at(-1)!)], run = b < a ? [...points].reverse() : points, k = Math.min(a, b)
      const along = line.slice(1, k + 1).reduce((l, p, j) => l + dist(line[j], p), 0), next = unit(sub(run[1], run[0])), off = sub(run[0], line[k])
      return { points: run, from: Math.max(0, along + off.x * next.x + off.y * next.y) }
    }
    if (way.slot) {
      // The strands on one side of the device, the connector and the turn round it on the other.
      const { slot } = way, back = passes.length
      for (const hidden of behind) passes.push({ gear: g, hidden, raised: false })
      passes[back].front = front(slot.upper, slot.first)
      if (!slot.behind) for (const { connector } of locksOf(gear).filter((l) => l.device === g)) {
        for (const hidden of behind) passes.push({ gear: connector, hidden, raised: false })
        passes.at(-1)!.front = front(slot.turn, false)
      }
      return
    }
    // Turns that lie side by side: the gear is drawn again over a strand behind it, and those in front once more over that.
    const w = strandWidth(rope), first = passes.length, own = shape.samples.findIndex((_, j) => shape.segmentOf[j] === i - 0.5)
    const over = stretches(way, 'over'), beside = over.filter((s) => behind.some((b) => dist(b[0], s.at(-1)!) > 0.01 && dist(b.at(-1)!, s[0]) > 0.01 && b.some((p) => s.some((q) => dist(p, q) < w))))
    for (const hidden of behind) passes.push({ gear: g, hidden, raised: false })
    const raised = beside.slice(0, behind.length)
    // A strand that is led across one of these later on, on its way behind the device, still lies over it.
    const after = (a: Vec[], b: Vec[]) => way.points.indexOf(a[0]) > way.points.indexOf(b[0]) !== !!way.back
    const crossing = over.filter((s) => !beside.includes(s) && raised.some((r) => after(s, r) && r.some((p) => s.some((q) => dist(p, q) < w))))
    if (way.back) crossing.reverse()
    ;[...raised, ...crossing].forEach((points, k) => {
      const start = shape.samples.findIndex((p, j) => j >= own && dist(p, points[0]) < 0.01)
      if (k >= behind.length) passes.push({ gear: g, hidden: behind[behind.length - 1], raised: false })
      passes[first + k].front = { points, from: shape.samples.slice(1, start + 1).reduce((l, p, j) => l + dist(shape.samples[j], p), 0) }
    })
    const eyes = gearPorts(g).filter((p) => p.id === 'eye'), clipped = gear.filter((o) => !o.ghost === !g.ghost && gearPorts(o).some((p) => p.bar && eyes.some((e) => dist(e, p) < 6 * g.scale)))
    for (const hidden of stretches(way, 'clip')) for (const c of clipped) passes.push({ gear: c, hidden, raised: false })
  })

  rope.nodes.forEach((n, s) => {
    if (!n.under || s === end) return
    const hidden = shape.samples.filter((_, j) => shape.segmentOf[j] === s)
    const box = boxOf(hidden, 3)
    const ends = [n, rope.nodes[s + 1]].map((q) => q.attach?.gear)
    for (const g of gear) {
      const kind = gearType(g.kind)?.category
      if (!box || kind === 'Knots' || kind === 'Marks' || ends.includes(g.id) || !overlaps(box, gearBox(g))) continue
      passes.push({ gear: g, hidden, raised: false })
    }
  })
  return passes
}
