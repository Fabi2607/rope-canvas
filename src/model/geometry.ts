import { gearType } from './catalog'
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

export interface WorldPort extends Vec { id: string; r: number; gear: string }

export const gearPorts = (g: Gear): WorldPort[] =>
  (gearType(g.kind)?.ports ?? []).map((p) => ({ ...gearPoint(g, p), id: p.id, r: (p.r ?? 0) * g.scale, gear: g.id }))

export function findPort(items: Item[], at: Attach): WorldPort | undefined {
  const g = items.find((i): i is Gear => i.id === at.gear && i.type === 'gear')
  return g && gearPorts(g).find((p) => p.id === at.port)
}

// ---------------------------------------------------------------- rope path

export interface PathNode extends Vec { r: number; bend?: Vec; flip?: boolean }

/** Rope nodes with attachments looked up. Rope ends always meet the port centre. */
export function resolveNodes(rope: Rope, items: Item[]): PathNode[] {
  return rope.nodes.map((n, i) => {
    const port = n.attach && findPort(items, n.attach)
    const inner = i > 0 && i < rope.nodes.length - 1
    return { x: port?.x ?? n.x, y: port?.y ?? n.y, r: inner ? (port?.r ?? 0) : 0, bend: n.bend, flip: n.flip }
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

const f = (n: number) => String(Math.round(n * 100) / 100)
const xy = (p: Vec) => `${f(p.x)} ${f(p.y)}`

/** `room` is the length to leave out of `d` at each end, for knots. Short ropes leave out less. */
export function ropeShape(nodes: PathNode[], room = { start: 0, end: 0 }): RopeShape {
  const empty: RopeShape = { d: '', mids: [], samples: nodes.map(({ x, y }) => ({ x, y })), segmentOf: nodes.map(() => 0), startDir: { x: 1, y: 0 }, endDir: { x: -1, y: 0 }, startCut: nodes[0] ?? { x: 0, y: 0 }, endCut: nodes[nodes.length - 1] ?? { x: 0, y: 0 } }
  if (nodes.length < 2) return empty

  const segs = nodes.length - 1
  const ctrl = (i: number): Vec | null => {
    const bend = nodes[i].bend
    return bend && len(bend) > 0.5 ? add(mid(nodes[i], nodes[i + 1]), mul(bend, 2)) : null
  }
  // Signed wheel radius per node. The natural side puts the wheel inside the turn.
  const signed = nodes.map((n, i) => {
    if (!n.r || i === 0 || i === segs) return 0
    const inDir = sub(n, ctrl(i - 1) ?? nodes[i - 1])
    const outDir = sub(ctrl(i) ?? nodes[i + 1], n)
    const side = cross(inDir, outDir) < 0 ? 1 : -1
    return n.r * (n.flip ? -side : side)
  })

  const samples: Vec[] = []
  const segmentOf: number[] = []
  const push = (p: Vec, s: number) => { samples.push(p); segmentOf.push(s) }
  const mids: Vec[] = []
  let d = ''
  let last: Vec | null = null
  let startDir = empty.startDir
  let endDir = empty.endDir
  let { startCut, endCut } = empty

  for (let i = 0; i < segs; i++) {
    const a = nodes[i], b = nodes[i + 1], c = ctrl(i)
    const [p, q] = c
      ? [tangent(a, signed[i], c, 0)[0], tangent(c, 0, b, signed[i + 1])[1]]
      : tangent(a, signed[i], b, signed[i + 1])

    const at = (t: number): Vec => c
      ? add(add(mul(p, (1 - t) ** 2), mul(c, 2 * t * (1 - t))), mul(q, t * t))
      : add(mul(p, 1 - t), mul(q, t))
    const most = dist(p, q) * (segs === 1 && room.start && room.end ? 0.45 : 0.85)
    let t0 = 0, t1 = 1
    if (i === 0) while (t0 < 0.9 && dist(at(t0), p) < Math.min(room.start, most)) t0 += 0.002
    if (i === segs - 1) while (t1 > t0 + 0.05 && dist(at(t1), q) < Math.min(room.end, most)) t1 -= 0.002
    const [from0, to1] = [at(t0), at(t1)]
    if (i === 0) startCut = from0
    if (i === segs - 1) endCut = to1

    if (!last) d += `M${xy(from0)}`
    else {
      const s = signed[i]
      const r = Math.abs(s)
      const from = Math.atan2(last.y - a.y, last.x - a.x)
      const to = Math.atan2(p.y - a.y, p.x - a.x)
      const turn = s > 0 ? -1 : 1 // +1 is clockwise on screen
      const sweep = ((((to - from) * turn) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      // A nearly full circle means the true turn is slightly negative: no real contact.
      if (r && dist(last, p) > 0.01 && sweep < 1.9 * Math.PI) {
        d += `A${f(r)} ${f(r)} 0 ${sweep > Math.PI ? 1 : 0} ${turn > 0 ? 1 : 0} ${xy(p)}`
        for (let t = 1; t < 8; t++) {
          const ang = from + (turn * sweep * t) / 8
          push({ x: a.x + r * Math.cos(ang), y: a.y + r * Math.sin(ang) }, i)
        }
      } else d += `L${xy(p)}`
    }

    if (c) {
      const part = add(add(mul(p, (1 - t0) * (1 - t1)), mul(c, t0 * (1 - t1) + t1 * (1 - t0))), mul(q, t0 * t1))
      d += `Q${xy(part)} ${xy(to1)}`
    } else d += `L${xy(to1)}`
    for (let t = 0; t <= 16; t++) push(at(t / 16), i)
    mids.push(at(0.5))
    if (i === 0) startDir = unit(sub(c ?? q, p))
    if (i === segs - 1) endDir = unit(sub(c ?? p, q))
    last = q
  }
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

export const GEAR_LABEL_SIZE = 13

export function gearBox(g: Gear): Box {
  const [l, t, r, b] = gearType(g.kind)?.box ?? [-15, -15, 15, 15]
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

export function itemBox(item: Item, items: Item[]): Box | null {
  switch (item.type) {
    case 'gear': {
      const own = gearBox(item)
      if (!item.label || labelInside(item.kind)) return own
      const at = gearLabelAnchor(item)
      return union([own, labelBox(at, at.anchor, item.label, GEAR_LABEL_SIZE)])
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
      return union([boxOf([item.a, item.b, m], 8), item.label ? labelBox({ x: m.x, y: m.y + 5 }, 'middle', item.label, 14) : null])
    }
    case 'inset': return boxOf([
      { x: item.x - item.r, y: item.y - item.r }, { x: item.x + item.r, y: item.y + item.r },
      sub(item.target, { x: item.r / item.zoom, y: item.r / item.zoom }), add(item.target, { x: item.r / item.zoom, y: item.r / item.zoom }),
    ], 2)
  }
}

export const itemsBox = (items: Item[], all = items): Box | null => union(items.map((i) => itemBox(i, all)))
