import { gearType } from './catalog'
import { locksOf, spineOf } from './bars'
import { listedName, productOf, ropeProductOf, shapeOf } from './products'
import { add, barHalf, dist, findPort, gearPorts, linkPoint, ropePorts, rotate, sub, type WorldPort } from './geometry'
import type { Attach, Design, Gear, Item, LayerId, Rope, Step, Vec } from './types'

let counter = 0
/** Unique across sessions; random enough for a single-user document. */
export const newId = (): string =>
  `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 7)}`

export const layerOf = (item: Item): LayerId => {
  switch (item.type) {
    case 'terrain': return 'terrain'
    case 'rope': return 'rope'
    case 'gear': return gearType(item.kind)?.category === 'Marks' ? 'notes' : 'gear'
    default: return 'notes'
  }
}

export const newStep = (items: Item[] = []): Step => ({ id: newId(), title: '', text: '', items })

export function newDesign(title = 'Untitled method'): Design {
  const on = { visible: true, locked: false }
  return {
    id: newId(), title, author: '', notes: '', updated: Date.now(),
    layers: { terrain: on, rope: on, gear: on, notes: on },
    sheet: { columns: 2, equipment: true, branding: true },
    steps: [newStep()],
  }
}

export const newGear = (kind: string, at: Vec, over: Partial<Gear> = {}): Gear => ({
  id: newId(), type: 'gear', kind, x: at.x, y: at.y, rot: 0, scale: 1, flip: false, label: '', labelSide: 'right', spec: '', ...over,
})

/** Puts one loop of a knot somewhere else; without a place it goes back to its usual one. */
export function setLoop(g: Gear, id: string, at?: Vec): Gear {
  const rest = Object.fromEntries(Object.entries(g.loops ?? {}).filter(([k]) => k !== id)), loops = at ? { ...rest, [id]: at } : rest
  return { ...g, loops: Object.keys(loops).length ? loops : undefined }
}

export const newRope = (nodes: Rope['nodes'], over: Partial<Rope> = {}): Rope => ({
  id: newId(), type: 'rope', nodes, color: ROPE_COLORS[0].value, weight: 'rope', start: 'none', end: 'none', label: '', ...over,
})

export const ROPE_COLORS = [
  { name: 'Grey, main line', value: '#a9afb5' },
  { name: 'Green, auxiliary', value: '#4caf50' },
  { name: 'Blue, traverse line', value: '#2196d3' },
  { name: 'Red, backup', value: '#d4252a' },
  { name: 'Orange, sling or cord', value: '#f0932b' },
]

// ---------------------------------------------------------------- editing items

export function moveItem(item: Item, d: Vec): Item {
  switch (item.type) {
    case 'gear':
    case 'text': return { ...item, ...add(item, d) }
    case 'inset': return { ...item, ...add(item, d) }
    case 'terrain': return { ...item, points: item.points.map((p) => add(p, d)) }
    case 'arrow': return { ...item, a: add(item.a, d), b: add(item.b, d) }
    // Attached nodes follow their gear, so only free nodes move.
    case 'rope': return { ...item, nodes: item.nodes.map((n) => (n.attach ? n : { ...n, ...add(n, d) })) }
  }
}

export const moveItems = (items: Item[], ids: ReadonlySet<string>, d: Vec): Item[] =>
  items.map((i) => (ids.has(i.id) ? moveItem(i, d) : i))

/** Removes items. Ropes that were attached to removed gear stay where they were drawn. */
export function removeItems(items: Item[], ids: ReadonlySet<string>): Item[] {
  return items.filter((i) => !ids.has(i.id)).map((i) => {
    if (i.type !== 'rope' || !i.nodes.some((n) => n.attach && ids.has(n.attach.gear))) return i
    return {
      ...i,
      nodes: i.nodes.map((n) => {
        if (!n.attach || !ids.has(n.attach.gear)) return n
        const { attach, ...free } = n
        const port = findPort(items, attach)
        return port ? { ...free, x: port.x, y: port.y } : free
      }),
    }
  })
}

/** Copies with fresh ids. Attachments and groups inside the copied set are kept, others are cut. */
export function cloneItems(picked: Item[], all: Item[], offset: Vec): Item[] {
  const ids = new Map(picked.map((i) => [i.id, newId()]))
  const groups = new Map<string, string>()
  const outside = new Set(all.filter((i) => !ids.has(i.id)).map((i) => i.id))
  return picked.map((i) => {
    const [free] = i.type === 'rope' ? removeItems([i, ...all.filter((o) => o.id !== i.id)], outside) : [i]
    const moved = moveItem(free, offset)
    if (moved.group && !groups.has(moved.group)) groups.set(moved.group, newId())
    const base = { ...moved, id: ids.get(i.id)!, ...(moved.group ? { group: groups.get(moved.group)! } : {}) }
    if (base.type !== 'rope') return base
    return { ...base, nodes: base.nodes.map((n) => (n.attach ? { ...n, attach: { ...n.attach, gear: ids.get(n.attach.gear) ?? n.attach.gear } } : n)) }
  })
}

export function reorder(items: Item[], ids: ReadonlySet<string>, to: 'front' | 'back'): Item[] {
  const picked = items.filter((i) => ids.has(i.id))
  const rest = items.filter((i) => !ids.has(i.id))
  return to === 'front' ? [...rest, ...picked] : [...picked, ...rest]
}

export const withGroups = (items: Item[], ids: Iterable<string>): Set<string> => {
  const set = new Set(ids)
  const groups = new Set(items.filter((i) => set.has(i.id) && i.group).map((i) => i.group))
  return new Set(items.filter((i) => set.has(i.id) || (i.group && groups.has(i.group))).map((i) => i.id))
}

/** Gear whose ports sit on each other, followed from one item onwards. */
export function connectedGear(items: Item[], start: string): Set<string> {
  const gear = items.filter((i): i is Gear => i.type === 'gear').map((g) => ({ id: g.id, ports: gearPorts(g) }))
  const seen = new Set([start]), locks = locksOf(items.filter((i): i is Gear => i.type === 'gear'))
  const queue = [start]
  while (queue.length) {
    const here = gear.find((g) => g.id === queue.pop())
    if (!here) continue
    for (const other of gear) {
      if (seen.has(other.id)) continue
      if (locks.some((l) => [l.device.id, l.connector.id].includes(here.id) && [l.device.id, l.connector.id].includes(other.id)) || here.ports.some((a) => other.ports.some((b) => dist(a, b) < joinReach(a, b)))) { seen.add(other.id); queue.push(other.id) }
    }
  }
  return seen
}

/**
 * Changes gear into another version, whose ports may lie elsewhere. The port it is held by stays where it is, so it
 * stays clipped in: the one towards an anchor, or else the uppermost. What is joined to its other ports goes with them.
 * Gear on its own keeps its eye in place. What is on a port that the new version does not have goes to its nearest eye.
 */
export function changeVersion(items: Item[], id: string, to: { kind: string; model?: string }): Item[] {
  const old = items.find((i): i is Gear => i.id === id && i.type === 'gear')
  if (!old) return items
  const others = items.filter((i) => i.id !== id), gear = others.filter((i): i is Gear => i.type === 'gear')
  const joined = gearPorts(old).flatMap((port) => {
    const on = gear.filter((g) => gearPorts(g).some((p) => dist(p, port) < joinReach(p, port)))
    if (!on.length) return []
    const group = new Set(on.flatMap((g) => [...connectedGear(others, g.id)]))
    return [{ port, group, firm: gear.some((g) => group.has(g.id) && gearType(g.kind)?.category === 'Anchors') }]
  }).sort((a, b) => Number(b.firm) - Number(a.firm) || a.port.y - b.port.y)
  const known = gearType(old.kind)?.ports.find((p) => p.hole || p.bar), held = joined[0]?.port ?? gearPorts(old).find((p) => p.id === known?.id)
  const turned: Gear = { ...old, model: undefined, ...to }, was = shapeOf(old)?.ports ?? [], is = shapeOf(turned)?.ports ?? []
  const lost = new Map(was.filter((p) => !is.some((q) => q.id === p.id)).flatMap((p) => {
    const eyes = is.filter((q) => gearType(turned.kind)?.ports.some((k) => k.id === q.id && k.hole)), near = eyes.sort((a, b) => dist(a, p) - dist(b, p))[0]
    return near ? [[p.id, near.id] as const] : []
  }))
  const place = (g: Gear, port: string) => gearPorts(g).find((p) => p.id === (g === old ? port : lost.get(port) ?? port))
  const there = held && place(turned, held.id), by = held && there ? sub(held, there) : { x: 0, y: 0 }
  const now: Gear = { ...turned, x: old.x + by.x, y: old.y + by.y }
  const moves = new Map<string, Vec>()
  for (const { port, group } of joined.slice(1)) {
    const p = place(now, port.id)
    // What also hangs from the port that stays cannot follow.
    if (p) for (const g of group) if (!joined[0].group.has(g) && !moves.has(g)) moves.set(g, sub(p, port))
  }
  return items.map((i) => {
    if (i.id === id) return now
    if (i.type === 'rope' && lost.size) return { ...i, nodes: i.nodes.map((n) => (n.attach?.gear === id && lost.has(n.attach.port) ? { ...n, attach: { ...n.attach, port: lost.get(n.attach.port)! } } : n)) }
    const d = moves.get(i.id)
    return d && i.type === 'gear' ? { ...i, x: i.x + d.x, y: i.y + d.y } : i
  })
}

export function rotateItems(items: Item[], ids: ReadonlySet<string>, center: Vec, deg: number): Item[] {
  const turn = (p: Vec) => add(center, rotate(sub(p, center), deg))
  return items.map((i) => (ids.has(i.id) && i.type === 'gear' ? { ...i, ...turn(i), rot: (((i.rot + deg) % 360) + 360) % 360 } : i))
}

/** Ports this close count as joined. Bars allow more: older drawings have them at the inner edge of the bar. */
export function joinReach(a: WorldPort, b: WorldPort): number {
  const slack = (p: WorldPort) => (p.bar ? p.r * 0.6 : 0)
  return 1.5 + slack(a) + slack(b)
}

// ---------------------------------------------------------------- snapping

export interface Snap { at: Vec; attach?: Attach }

export function nearestPort(items: Item[], p: Vec, reach: number, skip?: ReadonlySet<string>): Snap | null {
  let best: Snap | null = null
  let bestD = Infinity
  for (const i of items) {
    if ((i.type !== 'gear' && i.type !== 'rope') || skip?.has(i.id)) continue
    for (const port of i.type === 'gear' ? gearPorts(i) : ropePorts(i, items)) {
      if (('hitch' in port && port.hitch) || ('screw' in port && port.screw) || ('lock' in port && port.lock)) continue
      const d = dist(port, p)
      if (d <= Math.max(reach, port.r) && d < bestD) {
        bestD = d
        best = { at: { x: port.x, y: port.y }, attach: { gear: i.id, port: port.id } }
      }
    }
  }
  return best
}

export interface MoveSnap { delta: Vec; guides: { axis: 'x' | 'y'; at: number }[]; port?: Vec }

/** Adjusts a drag: ports onto ports first, then alignment with other gear, then the grid. */
const gearById = (gear: Gear[], id: string): Gear => gear.find((g) => g.id === id)!
export function snapMove(items: Item[], ids: ReadonlySet<string>, delta: Vec, reach: number, grid: number): MoveSnap {
  const moving = items.filter((i): i is Gear => i.type === 'gear' && ids.has(i.id))
  const still = items.filter((i): i is Gear => i.type === 'gear' && !ids.has(i.id))
  const targets = still.flatMap(gearPorts).filter((p) => (!p.r || p.bar) && !p.mouth)
  let best: { d: number; shift: Vec; port: Vec } | null = null
  // The long side of a connector goes across a device that it holds the rope in.
  const across = (connectors: Gear[], devices: Gear[]) => devices.flatMap(gearPorts).filter((p) => p.lock).flatMap((lock) => connectors.flatMap((c) => { const s = gearPorts(c).some((p) => p.bar) && spineOf(c); return s ? [{ s, lock }] : [] }))
  for (const [from, to] of [...across(moving, still).map((x) => [x.s, x.lock]), ...across(still, moving).map((x) => [x.lock, x.s])]) {
    const shift = sub(to, add(from, delta)), d = Math.hypot(shift.x, shift.y)
    if (d < reach && (!best || d < best.d)) best = { d, shift, port: { x: to.x, y: to.y } }
  }
  for (const a of moving.flatMap(gearPorts)) {
    if ((a.r && !a.bar) || a.mouth) continue
    const at = add(a, delta)
    for (const b of targets) {
      // A hitch goes onto a bar, and onto nothing else.
      if (((a.hitch || a.lock) && !b.bar) || ((b.hitch || b.lock) && !a.bar)) continue
      if (!a.screw !== !b.screw) continue
      // Two connectors go through each other, like the links of a chain.
      const to = a.bar && b.bar ? linkPoint(gearById(still, b.gear), b, barHalf(gearById(moving, a.gear), a)) : { x: b.x, y: b.y }
      const d = Math.min(dist(at, b), dist(at, to))
      if (d < reach && (!best || d < best.d)) best = { d, shift: sub(to, at), port: to }
    }
  }
  if (best) return { delta: add(delta, best.shift), guides: [], port: best.port }

  const out: MoveSnap = { delta: { ...delta }, guides: [] }
  const lead = moving[0] ?? items.find((i): i is Extract<Item, { x: number }> => ids.has(i.id) && 'x' in i)
  if (!lead) return out
  for (const axis of ['x', 'y'] as const) {
    const at = lead[axis] + delta[axis]
    const near = still.map((s) => s[axis]).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0]
    if (near !== undefined && Math.abs(near - at) < reach / 2) {
      out.delta[axis] = near - lead[axis]
      out.guides.push({ axis, at: near })
    } else if (grid) out.delta[axis] = Math.round(at / grid) * grid - lead[axis]
  }
  return out
}

// ---------------------------------------------------------------- steps

export const updateStep = (d: Design, id: string, fn: (s: Step) => Step): Design =>
  ({ ...d, steps: d.steps.map((s) => (s.id === id ? fn(s) : s)) })

/** New steps start from the previous figure. Item ids are kept so steps can be compared and synced. */
export function addStepAfter(d: Design, id: string): { design: Design; stepId: string } {
  const i = d.steps.findIndex((s) => s.id === id)
  const items = (d.steps[i]?.items ?? []).map((it) => (it.highlight ? { ...it, highlight: false } : it))
  const step = newStep(items)
  return { design: { ...d, steps: [...d.steps.slice(0, i + 1), step, ...d.steps.slice(i + 1)] }, stepId: step.id }
}

export const removeStep = (d: Design, id: string): Design =>
  d.steps.length < 2 ? d : { ...d, steps: d.steps.filter((s) => s.id !== id) }

export function moveStep(d: Design, id: string, by: -1 | 1): Design {
  const i = d.steps.findIndex((s) => s.id === id)
  const j = i + by
  if (i < 0 || j < 0 || j >= d.steps.length) return d
  const steps = [...d.steps]
  ;[steps[i], steps[j]] = [steps[j], steps[i]]
  return { ...d, steps }
}

/** Writes the picked items into every later step, replacing items with the same id. */
export function applyToLaterSteps(d: Design, stepId: string, ids: ReadonlySet<string>): Design {
  const at = d.steps.findIndex((s) => s.id === stepId)
  const picked = d.steps[at]?.items.filter((i) => ids.has(i.id)) ?? []
  return {
    ...d,
    steps: d.steps.map((s, i) => {
      if (i <= at) return s
      const fresh = new Map(picked.map((p) => [p.id, p]))
      const items = s.items.map((it) => { const p = fresh.get(it.id); fresh.delete(it.id); return p ?? it })
      return { ...s, items: [...items, ...fresh.values()] }
    }),
  }
}

// ---------------------------------------------------------------- equipment list

const COILS = new Set(['rope-coil', 'rope-coil-ground'])
export interface PartRow { name: string; detail: string; count: number }

/** Everything used anywhere in the method. An item that appears in several steps counts once. */
export function equipment(d: Design): { gear: PartRow[]; people: PartRow[] } {
  const unique = new Map<string, Item>()
  for (const s of d.steps) for (const i of s.items) if (!i.ghost) unique.set(i.id, i)
  // A coil that a drawn rope ends in is the rest of that rope, which is counted already.
  const tiedTo = new Set([...unique.values()].flatMap((i) => (i.type === 'rope' ? i.nodes.flatMap((n) => (n.attach ? [n.attach.gear] : [])) : [])))
  const gear = new Map<string, PartRow>()
  const people = new Map<string, PartRow>()
  const count = (to: Map<string, PartRow>, name: string, detail: string) => {
    const key = `${name}\n${detail}`
    const row = to.get(key)
    to.set(key, { name, detail, count: (row?.count ?? 0) + 1 })
  }
  for (const i of unique.values()) {
    if (i.type === 'rope') {
      const p = ropeProductOf(i)
      count(gear, p ? `${p.brand} ${p.name}` : i.weight === 'tape' ? 'Webbing sling or lanyard' : i.weight === 'cord' ? 'Cord or sling' : 'Rope', i.label || (p?.spec ?? ''))
    }
    if (i.type !== 'gear') continue
    const t = gearType(i.kind)
    if (COILS.has(i.kind) && !tiedTo.has(i.id)) count(gear, 'Rope', i.label)
    if (!t || t.category === 'Marks' || t.rope || t.kind === 'rock' || t.kind === 'hand') continue
    if (['boulder', 'tree', 'tree-tall', 'rock-spike', 'rock-thread', 'stalagmite'].includes(t.kind)) count(gear, `Natural anchor (${(t.listed ?? t.name).toLowerCase()})`, i.spec)
    else count(t.category === 'People & loads' && t.kind !== 'bag' ? people : gear, listedName(i), i.spec || (productOf(i)?.spec ?? ''))
  }
  const rows = (m: Map<string, PartRow>) => [...m.values()].sort((a, b) => a.name.localeCompare(b.name) || a.detail.localeCompare(b.detail))
  return { gear: rows(gear), people: rows(people) }
}

/** Where a rope section is drawn: as usual between a symbol's back and front, in front of all gear, or behind it. */
export type SectionLayer = 'auto' | 'front' | 'behind'
export const sectionLayer = (r: Rope, i: number): SectionLayer => (r.nodes[i]?.over ? 'front' : r.nodes[i]?.under ? 'behind' : 'auto')
export function setSectionLayer(r: Rope, i: number, layer: SectionLayer): Rope['nodes'] {
  return r.nodes.map((n, k) => {
    if (k !== i) return n
    const rest = { ...n }
    delete rest.over
    delete rest.under
    return layer === 'front' ? { ...rest, over: true } : layer === 'behind' ? { ...rest, under: true } : rest
  })
}
const LAYER_CYCLE: Record<SectionLayer, SectionLayer> = { auto: 'front', front: 'behind', behind: 'auto' }
export const nextSectionLayer = (l: SectionLayer): SectionLayer => LAYER_CYCLE[l]
