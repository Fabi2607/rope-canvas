import { gearPoint, gearPorts } from '../model/geometry'
import { shapeOf } from '../model/products'
import { newDesign, newGear, newRope } from '../model/ops'
import type { Arrow, Design, Gear, Inset, Item, Rope, RopeNode, Step, Terrain, Text, Vec } from '../model/types'

/**
 * A reference figure as a test case. Cases show the same technique with our own symbols
 * and our own layout; the reference artwork is not reproduced.
 */
export interface Case {
  id: string
  source: 'Cave rescue handbook' | 'Tyrolean tech tip' | 'Caving tech tip'
  /** Figure number, section, or title where the source has no numbers. */
  figure: string
  design: Design
  /** Words and values from the figure that have to appear in the drawing. */
  shows: string[]
  /** Haul systems: strands that pull on the moving gear in the first step. */
  strands?: { moving: string[]; count: number }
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
export const text = (id: string, x: number, y: number, t: string, over: Partial<Text> = {}): Text => ({ id, type: 'text', x, y, text: t, size: 15, bold: false, ...over })
export const arrow = (id: string, a: Vec, b: Vec, label = '', over: Partial<Arrow> = {}): Arrow => ({ id, type: 'arrow', style: 'arrow', a, b, bend: v(0, 0), label, ...over })
export const dimension = (id: string, a: Vec, b: Vec, label: string) => arrow(id, a, b, label, { style: 'dimension' })
export const inset = (id: string, target: Vec, to: Vec, r: number, zoom: number): Inset => ({ id, type: 'inset', target, x: to.x, y: to.y, r, zoom })
export const terrain = (id: string, fill: Terrain['fill'], points: [number, number][]): Terrain => ({ id, type: 'terrain', fill, points: points.map(([x, y]) => v(x, y)) })
/** A rope section that passes in front of gear. */
export const over = (n: RopeNode): RopeNode => ({ ...n, over: true })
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
  const end = (bend?: Vec) => ('kind' in to ? on(to, 'top', bend) : at(to.x, to.y, bend))
  return clips.map((c, i) => rope(`leg${i}`, [end(v(-4, 0)), on(c, 'bottom', v(4, 0)), end()], { color: colors[i] }))
}
