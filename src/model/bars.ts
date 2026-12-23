import { lineOf } from './carabiners'
import { gearType } from './catalog'
import { barHalf, dist, gearLocal, gearPoint, gearPorts, mid, sub, unit } from './geometry'
import { isHitch, onConnectors, withLoops, type BarIn, type Tied } from './knots'
import { productOf } from './products'
import type { Gear, Vec } from './types'

/** So close to the middle of a bar, a hitch is on it. */
const ON = 7

/** The middle of a connector's bar, all the way round. A product follows its generic symbol, moved to its own ports. */
function lines(c: Gear): Vec[][] {
  const line = lineOf(c.kind), generic = gearType(c.kind)?.ports.filter((p) => p.bar) ?? []
  if (!line) return []
  const own = productOf(c)?.ports
  return generic.map((g) => {
    const p = own?.find((q) => q.id === g.id) ?? g
    return line.map(([x, y]) => gearPoint(c, { x: x + p.x - g.x, y: y + p.y - g.y }))
  })
}

/** A connector through the eye of a piece of gear, or through another connector. */
export interface Clip {
  /** The one on top on the left side of `at`; on the right side it goes behind `gear`. */
  connector: Gear
  gear: Gear
  /** Which way the right side is. */
  side: Vec
  at: Vec
  /** The opening, where the connector shows all the way across. */
  hole: number
  /** The bar of the connector, all the way round. */
  ring: Vec[]
  /** How far the rim reaches, where the eye is a ring or a loop on something big: the connector lies in front of the rest. */
  rim?: number
  /** The rim is in the back part of the gear. */
  low?: true
  /** The bars of connectors that lie across the gear, over its rim. */
  above?: Vec[][]
}
const BIG = new Set(['boulder', 'tree'])
/** So wide is an eye whose size is not known, such as an own hole of a product. */
const HOLE = 3.5

/** Finds every connector that goes through an eye or through another connector. Pale and solid gear do not touch. */
export function clipsOf(gear: Gear[]): Clip[] {
  const solid = gear.filter((g) => !g.ghost), connectors = solid.filter((g) => gearType(g.kind)?.ports.some((p) => p.bar)), out: Clip[] = []
  const across = new Map(locksOf(solid).filter((l) => !l.behind).map((l) => [l.device, lines(l.connector)]))
  const eyes = solid.flatMap((g) => {
    const known = gearType(g.kind)!
    if (!known || known.category === 'Knots' || known.category === 'Marks') return []
    return gearPorts(g).flatMap((p) => { const rim = known.category === 'People & loads' || BIG.has(g.kind); const own = known.ports.find((q) => q.id === p.id); return own?.hole ? [{ g, p, hole: (productOf(g) ? Math.min(own.hole, HOLE) : own.hole) * g.scale, ...(rim && { rim: (own.hole + (BIG.has(g.kind) ? 4 : 2.8)) * g.scale }), ...(own.behind && { low: true as const }) }] : [] })
  })
  connectors.forEach((c, k) => {
    const right = gearPoint(c, { x: 1, y: 0 }), side = unit(sub(right, c)), bars = gearPorts(c).filter((p) => p.bar)
    bars.forEach((bar, n) => {
      const ring = lines(c)[n]
      if (!ring) return
      for (const { g, p, hole, rim, low } of eyes) if (g !== c && dist(p, bar) < ON * 0.8 * Math.max(c.scale, g.scale)) out.push({ connector: c, gear: g, side, at: { x: p.x, y: p.y }, hole, ring, ...(rim && { rim }), ...(low && { low }), ...(across.has(g) && { above: across.get(g) }) })
      for (const other of connectors.slice(k + 1)) for (const p of gearPorts(other).filter((q) => q.bar)) {
        if (dist(p, bar) < 1.5 * (barHalf(c, bar) + barHalf(other, p))) out.push({ connector: c, gear: other, side, at: mid(p, bar), hole: 0, ring })
      }
    })
  })
  return out
}

/** The middle of a connector's long side, opposite the gate: this side lies across a device that it holds the rope in. */
export function spineOf(c: Gear): Vec | undefined {
  const line = lineOf(c.kind)
  if (!line) return undefined
  // Where the line crosses the middle on the left.
  const crossed = line.flatMap(([x, y], i) => { const [u, w] = line[(i + 1) % line.length]; return y > 0 !== w > 0 ? [x + ((u - x) * y) / (y - w)] : [] })
  return crossed.length ? gearPoint(c, { x: Math.min(...crossed), y: 0 }) : undefined
}
/** Connectors that lie across a device, with a rope round them, by their long side or by one end. */
export function locksOf(gear: Gear[]): { device: Gear; connector: Gear; behind: boolean }[] {
  return gear.flatMap((device) => gearPorts(device).filter((p) => p.lock).flatMap((p) => gear
    .filter((c) => c !== device && !c.ghost === !device.ghost && [spineOf(c), ...gearPorts(c).filter((q) => q.bar)].some((q) => q && dist(q, p) < ON * Math.max(device.scale, c.scale)))
    .map((connector) => ({ device, connector, behind: p.lock === 'behind' }))))
}

/** The bar that a hitch goes round: the connector, and its bar in the hitch's coordinates, from left to right. */
function barOf(h: Gear, gear: Gear[]): { on: Gear; line: Vec[] } | undefined {
  let best: { on: Gear; line: Vec[]; d: number } | undefined
  for (const c of gear) {
    if (gearType(c.kind)?.category !== 'Connectors' || !c.ghost !== !h.ghost) continue
    gearPorts(c).filter((p) => p.bar).forEach((port, n) => {
      if (dist(port, h) > 24 * c.scale) return
      const ring = lines(c)[n]?.map((p) => gearLocal(h, p))
      if (!ring) return
      const foot = ring.reduce((b, p, i) => (Math.hypot(p.x, p.y) < Math.hypot(ring[b].x, ring[b].y) ? i : b), 0), d = Math.hypot(ring[foot].x, ring[foot].y)
      if (d > ON || (best && d >= best.d)) return
      // Opened opposite the hitch, so that the bar goes on to both sides of it.
      const half = Math.floor(ring.length / 2), open = Array.from({ length: ring.length - 1 }, (_, i) => ring[(foot - half + i + ring.length) % ring.length])
      const [a, b] = [open[half - 2], open[half + 2]], along = (b.x - a.x) / (Math.hypot(b.x - a.x, b.y - a.y) || 1)
      // Turned across the bar, it is not tied round it.
      if (Math.abs(along) < 0.7) return
      best = { on: c, line: along < 0 ? open.reverse() : open, d }
    })
  }
  return best
}

/** The bars that the loops of a knot are clipped to, by loop, in the knot's coordinates. */
function barsIn(g: Gear, knot: Tied, gear: Gear[]): Record<string, { on: Gear; bar: BarIn }> {
  return Object.fromEntries(knot.loops.filter((l) => l.threaded).flatMap((l) => {
    const eye = gearPoint(g, l.at)
    let best: { on: Gear; bar: BarIn; d: number } | undefined
    for (const c of gear) {
      if (gearType(c.kind)?.category !== 'Connectors' || !c.ghost !== !g.ghost || dist(c, eye) > 60 * c.scale) continue
      gearPorts(c).filter((p) => p.bar).forEach((port, n) => {
        const d = dist(port, eye), ring = d < ON && (!best || d < best.d) ? lines(c)[n] : undefined
        // A port lies as far out as rope in an eye does, 2.5 beyond the bar.
        if (ring) best = { on: c, d, bar: { ring: ring.map((p) => gearLocal(g, p)), half: barHalf(c, port) / g.scale } }
      })
    }
    return best ? [[l.id, { on: best.on, bar: best.bar }]] : []
  }))
}

/** A knot as it lies on the connectors it is on: a hitch round a bar, or loops clipped to them. Undefined for all else. */
export function knotOn(g: Gear, gear: Gear[]): Tied | undefined {
  const knot = gearType(g.kind)?.category === 'Knots' ? withLoops(g.kind, g.loops) : undefined
  if (!knot) return undefined
  const bar = isHitch(g.kind) ? barOf(g, gear) : undefined, clipped = Object.entries(barsIn(g, knot, gear))
  return bar || clipped.length ? onConnectors(g.kind, g.loops, bar?.line, Object.fromEntries(clipped.map(([id, c]) => [id, c.bar]))) : undefined
}

/**
 * Gear in the order its back parts are drawn. What a knot has behind a connector comes before that connector, whichever
 * of them was placed first.
 */
export function backOrder(gear: Gear[]): Gear[] {
  const out: Gear[] = []
  for (const g of gear) {
    const knot = gearType(g.kind)?.category === 'Knots' ? withLoops(g.kind, g.loops) : undefined
    let at = out.length
    if (knot?.behind.length) {
      const on = [...(isHitch(g.kind) ? [barOf(g, gear)?.on] : []), ...Object.values(barsIn(g, knot, gear)).map((c) => c.on)]
      const first = out.findIndex((c) => on.includes(c))
      if (first >= 0) at = first
    }
    out.splice(at, 0, g)
  }
  for (const { device, connector, behind } of locksOf(gear)) {
    const [i, j] = [out.indexOf(device), out.indexOf(connector)]
    if (behind && j < i) continue
    out.splice(j, 1)
    // In front, it also lies over what is clipped into the device.
    if (behind) out.splice(out.indexOf(device), 0, connector)
    else out.push(connector)
  }
  return out
}
