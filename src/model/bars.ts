import { lineOf } from './carabiners'
import { gearType } from './catalog'
import { dist, gearLocal, gearPoint, gearPorts } from './geometry'
import { isHitch, onLine, withLoops, type Tied } from './knots'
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

/** A hitch as it lies on the connector it is on; undefined for all else. */
export function hitchOn(g: Gear, gear: Gear[]): Tied | undefined {
  const bar = isHitch(g.kind) ? barOf(g, gear) : undefined
  return bar && onLine(g.kind, g.loops, bar.line)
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
      const on = barOf(g, isHitch(g.kind) ? gear : [])?.on, eyes = knot.loops.filter((l) => l.threaded).map((l) => gearPoint(g, l.at))
      out.forEach((c, i) => {
        if (i < at && (c === on || (gearType(c.kind)?.category === 'Connectors' && gearPorts(c).some((p) => p.bar && eyes.some((e) => dist(e, p) < ON))))) at = i
      })
    }
    out.splice(at, 0, g)
  }
  return out
}
