import { add, dist, gearPoint, gearPorts, mid, mul, sub, unit } from '../model/geometry'
import { shapeOf } from '../model/products'
import { newDesign, newGear, newRope } from '../model/ops'
import type { Arrow, Design, Gear, Inset, Item, Rope, RopeNode, Step, Terrain, Text, Vec } from '../model/types'

/** Our groups in the examples library, in this order; content packs add groups of their own after them. */
export const GROUPS = ['Hauling and lowering', 'Anchors and connectors', 'Knots and hitches', 'Caving: rigging and knots'] as const
export type Group = (typeof GROUPS)[number]

/** The scale of drawings that show lengths, such as the sag of a line: pixels per metre. */
export const PX_PER_M = 26

/**
 * A reference figure as a test case. Cases show the same technique with our own symbols
 * and our own layout; the reference artwork is not reproduced.
 */
export interface Strands { moving: string[]; count: number }
export interface Case {
  id: string
  /** The publication, short; `credit` names it in full. */
  source: string
  /** Figure number, section, or title where the source has no numbers. */
  figure: string
  /** Where it stands in the examples library, and the source shown there. */
  group: string
  credit: string
  design: Design
  /** Words and values from the figure that have to appear in the drawing. */
  shows: string[]
  /** Haul systems: strands that pull on the moving gear in the first step, or in each step (null: not counted). */
  strands?: Strands | (Strands | null)[]
  /** Tyroleans: sag in metres per step (null: not measured) at `PX_PER_M`. */
  sag?: (number | null)[]
  /** What our drawing simplifies. */
  simplified?: string
}

export const v = (x: number, y: number): Vec => ({ x, y })
export const gear = (id: string, kind: string, x: number, y: number, over: Partial<Gear> = {}): Gear => newGear(kind, v(x, y), { id, ...over })

/** Places gear so that one of its ports lies exactly on a point. */
export function seat(id: string, kind: string, port: string, at: Vec, over: Partial<Gear> = {}): Gear {
  const g = gear(id, kind, 0, 0, over)
  const p = gearPoint(g, shapeOf(g)!.ports.find((q) => q.id === port)!)
  return { ...g, x: at.x - p.x, y: at.y - p.y }
}
export function portOf(g: Gear, id: string): Vec {
  const p = gearPorts(g).find((q) => q.id === id)
  if (!p) throw new Error(`${g.kind} has no port ${id}`)
  return v(p.x, p.y)
}
export const on = (g: Gear, port: string, bend?: Vec): RopeNode => ({ ...portOf(g, port), attach: { gear: g.id, port }, ...(bend ? { bend } : {}) })
export const at = (x: number, y: number, bend?: Vec): RopeNode => ({ x, y, ...(bend ? { bend } : {}) })
export const rope = (id: string, nodes: RopeNode[], over: Partial<Rope> = {}): Rope => newRope(nodes, { id, ...over })
export const cord = (id: string, nodes: RopeNode[], over: Partial<Rope> = {}): Rope => rope(id, nodes, { weight: 'cord', color: '#f0932b', ...over })
/** A sling round a tree or rock, with a connector in it. */
export const slung = (id: string, clip: Gear, anchor: Gear, port = 'sling'): Rope => cord(id, [on(clip, 'top'), on(anchor, port), on(clip, 'top')], { color: '#f0932b' })
export const text = (id: string, x: number, y: number, t: string, over: Partial<Text> = {}): Text => ({ id, type: 'text', x, y, text: t, size: 15, bold: false, ...over })
export const arrow = (id: string, a: Vec, b: Vec, label = '', over: Partial<Arrow> = {}): Arrow => ({ id, type: 'arrow', style: 'arrow', a, b, bend: v(0, 0), label, ...over })
export const dimension = (id: string, a: Vec, b: Vec, label: string) => arrow(id, a, b, label, { style: 'dimension' })
export const inset = (id: string, target: Vec, to: Vec, r: number, zoom: number): Inset => ({ id, type: 'inset', target, x: to.x, y: to.y, r, zoom })
export const terrain = (id: string, fill: Terrain['fill'], points: [number, number][]): Terrain => ({ id, type: 'terrain', fill, points: points.map(([x, y]) => v(x, y)) })
/**
 * A rope that runs smoothly through all points. Each section becomes two curves that meet without a
 * corner. `before` is where the rope comes from, if it does not begin here.
 */
export function smooth(nodes: RopeNode[], before?: Vec): RopeNode[] {
  // At each point the rope has the direction of the circle through it and its neighbours.
  const way = nodes.map((n, i) => {
    const a = nodes[i - 1] ?? before, c = nodes[i + 1]
    if (!a || !c) return unit(sub(c ?? n, a ?? n))
    return unit(add(mul(unit(sub(n, a)), dist(n, c)), mul(unit(sub(c, n)), dist(a, n))))
  })
  // An open end goes on in the same curve.
  const mirror = (w: Vec, chord: Vec) => { const u = unit(chord); return sub(mul(u, 2 * (u.x * w.x + u.y * w.y)), w) }
  const last = nodes.length - 1
  if (last > 1) {
    way[last] = mirror(way[last - 1], sub(nodes[last], nodes[last - 1]))
    if (!before) way[0] = mirror(way[1], sub(nodes[1], nodes[0]))
  }
  return nodes.flatMap((b, i) => {
    const c = nodes[i + 1]
    if (!c) return [b]
    const turn = Math.acos(Math.max(-1, Math.min(1, way[i].x * way[i + 1].x + way[i].y * way[i + 1].y)))
    const h = dist(b, c) / (4 * Math.cos(turn / 4) ** 2)
    const p = add(b, mul(way[i], h)), q = sub(c, mul(way[i + 1], h)), m = mid(p, q)
    const via = (from: Vec, by: Vec, to: Vec) => mul(sub(by, mid(from, to)), 0.5)
    return [{ ...b, bend: via(b, p, m) }, { ...m, ...(b.over ? { over: true } : b.under ? { under: true } : {}), bend: via(m, q, c) }]
  })
}
/** A rope that leaves a knot the way its strand points, and then bends towards `to`. */
export const leave = (g: Gear, port: string, to: Vec): RopeNode[] => {
  const p = gearPorts(g).find((q) => q.id === port)!
  const by = add(p, mul(p.lead ?? unit(sub(to, p)), dist(p, to) * 0.5))
  return [on(g, port, mul(sub(by, mid(p, to)), 0.5)), at(to.x, to.y)]
}
/** A rope section that passes in front of gear. */
export const over = (n: RopeNode): RopeNode => ({ ...n, over: true })
/** A rope section that passes behind gear, such as one side of a carabiner. */
export const under = (n: RopeNode): RopeNode => ({ ...n, under: true })
export const step = (title: string, items: Item[], words = ''): Step => ({ id: title, title, text: words, items })
export const design = (title: string, steps: Step[]): Design => ({ ...newDesign(title), id: title, notes: 'Test case for drawing. Not operational guidance.', steps })

/** Degrees that turn gear hanging straight down so that it points from a to b. */
export const aim = (a: Vec, b: Vec) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI - 90

/** Three hangers with carabiners, all pointing at one master point. */
export function threePoint(top: Vec, master: Vec, spread = 100) {
  const eyes = [v(top.x - spread, top.y + 16), top, v(top.x + spread, top.y + 16)]
  const hangers = eyes.map((e, i) => seat(`hanger${i}`, 'hanger', 'eye', e, { rot: aim(e, master) }))
  const clips = eyes.map((e, i) => seat(`clip${i}`, 'carabiner-lock', 'top', e, { rot: aim(e, master), scale: 0.8 }))
  return { hangers, clips, gear: [...hangers, ...clips] }
}
/** Both strands of a loop from each carabiner down to a point, or round the top of a master carabiner. */
export const legs = (clips: Gear[], to: Vec | Gear, colors = ['#a9afb5', '#a9afb5', '#a9afb5']): Rope[] => {
  return clips.map((c, i) => {
    if ('kind' in to) return rope(`leg${i}`, [on(to, 'top', v(-4, 0)), on(c, 'bottom', v(4, 0)), on(to, 'top')], { color: colors[i] })
    // Nothing holds the loop here: its end is round.
    const down = unit(sub(to, portOf(c, 'bottom'))), side = v(-down.y * 4.5, down.x * 4.5), top = sub(to, mul(down, 5))
    const [a, b] = [add(top, side), sub(top, side)]
    return rope(`leg${i}`, [at(a.x, a.y, v(-2, 0)), on(c, 'bottom', v(2, 0)), at(b.x, b.y, mul(down, 5)), at(a.x, a.y)], { color: colors[i] })
  })
}
