import { memo, useCallback, useEffect, useRef, useState, type DragEvent, type PointerEvent as RPointerEvent } from 'react'
import { Scene, terrainPath } from '../draw/Scene'
import {
  LOOP_KEY, add, arrowCtrl, boxOf, dist, endLoop, findPort, gearBox, gearLocal, gearPoint, gearPorts, itemBox, itemsBox, mid, overlaps, resolveNodes, ropePorts, ropeShape, sectionEnds, sectionPoints, sub, type Box,
} from '../model/geometry'
import { itemsIn } from '../model/documents'
import { usePacks } from '../packs/content'
import { defaultEnd, loopAt, loopsOf } from '../model/knots'
import { moveItems, nearestPort, newGear, newId, newRope, nextSectionLayer, sectionLayer, setLoop, setSectionLayer, snapMove, connectedGear, type MoveSnap } from '../model/ops'
import { choiceOf, productOf } from '../model/products'
import type { Arrow, Gear, Item, Rope, RopeNode, Vec } from '../model/types'
import { onKey } from './shortcuts'
import {
  addItem, commitDraft, designOf, dropDraft, editItem, editItems, editable, getState, langOf, previewItems, select, set, setTool, stepOf, translating, useStore,
} from './store'
import { useCoarse, useCompact } from './device'
import { Forces } from '../draw/Forces'
import { useLoads } from './use-loads'
import { CANVAS_ID, clampZoom, fitView, zoomBy, resized } from './view'

const GRID = 10
export const DRAG_TYPE = 'application/x-ropecanvas-gear'

type Drag =
  | { kind: 'pan'; px: Vec; view: Vec }
  | { kind: 'marquee'; from: Vec; keep: string[]; click: string[] }
  | { kind: 'move'; from: Vec; ids: ReadonlySet<string>; moved: boolean }
  | { kind: 'handle'; name: string; index: number; id: string; from: Vec }
  | { kind: 'create'; from: Vec }
  // A finger: lifted where it went down it acts, moved it pans the view.
  | { kind: 'tap'; px: Vec; view: View; moved: boolean; act: () => void }

type View = { x: number; y: number; z: number }

const patch = <T extends Item>(id: string, fn: (i: T) => T) => (items: Item[]) => items.map((i) => (i.id === id ? fn(i as T) : i))
const distToSegment = (p: Vec, a: Vec, b: Vec) => {
  const d = sub(b, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / (d.x * d.x + d.y * d.y || 1)))
  return dist(p, { x: a.x + d.x * t, y: a.y + d.y * t })
}

export function Canvas() {
  const s = useStore()
  const { view, tool, selected } = s
  const drawn = stepOf(s).items, loading = s.mode === 'loads', still = loading || s.viewing
  // The load view shows the drawing as it hangs, and changes nothing in it.
  const { loads, old } = useLoads(loading ? drawn : null, `${designOf(s).id} ${s.stepId}`)
  const items = loads?.settled && s.settled ? loads.items : drawn
  const { layers } = designOf(s)
  const packs = usePacks()
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)
  const space = useRef(false)
  const [path, setPath] = useState<RopeNode[]>([])
  const pathRef = useRef<RopeNode[]>([])
  const [cursor, setCursor] = useState<Vec | null>(null)
  const [marquee, setMarquee] = useState<Box | null>(null)
  const [snap, setSnap] = useState<MoveSnap | null>(null)
  const [created, setCreated] = useState<Item | null>(null)
  const [panning, setPanning] = useState(false)
  const touches = useRef(new Map<number, Vec>())
  const pinch = useRef<{ d: number; m: Vec; view: View } | null>(null)
  const coarse = useCoarse()
  const compact = useCompact()

  useEffect(() => {
    let last: { width: number; height: number } | null = null
    const watch = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      // Hidden, as while printing, it has no size.
      if (!width || !height) return
      if (last && (last.width !== width || last.height !== height)) resized(last, { width, height })
      last = { width, height }
    })
    watch.observe(svg.current!)
    return () => watch.disconnect()
  }, [])

  const updatePath = useCallback((p: RopeNode[]) => { pathRef.current = p; setPath(p) }, [])
  const local = (e: { clientX: number; clientY: number }): Vec => {
    const r = svg.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const world = (e: { clientX: number; clientY: number }): Vec => {
    const p = local(e)
    const v = getState().view
    return { x: (p.x - v.x) / v.z, y: (p.y - v.y) / v.z }
  }
  const toGrid = (p: Vec, free: boolean): Vec =>
    getState().grid && !free ? { x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID } : { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }
  // How close a port must be to catch a point: further for a finger.
  const reach = (coarse ? 22 : 12) / view.z

  /** A rope point: on a port if one is near, else on the grid. Alt turns snapping off. */
  const ropePoint = (p: Vec, free: boolean, own?: string): RopeNode => {
    // A rope does not snap to the tail of its own knots.
    const hit = free ? null : nearestPort(getState().history.now.steps.find((x) => x.id === stepOf(getState()).id)!.items.filter((i) => layers.gear.visible || i.type !== 'gear'), p, reach, own ? new Set([own]) : undefined)
    return hit ? { ...hit.at, attach: hit.attach } : toGrid(p, free)
  }

  const finishPath = useCallback(() => {
    const p = pathRef.current
    updatePath([])
    const t = getState().tool
    if (t === 'rope' && p.length > 1) {
      // An end tied into gear gets a figure-eight on a bight; other ends stay plain.
      const { items } = stepOf(getState())
      const knot = (n: RopeNode) => defaultEnd(n.attach && findPort(items, n.attach))
      addItem(newRope(p, { start: knot(p[0]), end: knot(p[p.length - 1]) }))
    }
    if (t === 'terrain' && p.length > 2) addItem({ id: newId(), type: 'terrain', fill: 'rock', points: p.map(({ x, y }) => ({ x, y })) })
    setTool('select')
    const added = stepOf(getState()).items.at(-1)
    if (added && ((t === 'rope' && p.length > 1) || (t === 'terrain' && p.length > 2))) select([added.id])
  }, [updatePath])

  useEffect(() => { updatePath([]); setCreated(null) }, [tool, s.stepId, updatePath])

  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest('input, textarea, select, dialog')
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return
      if (e.key === ' ') {
        if (!(e.target instanceof HTMLButtonElement)) { space.current = true; e.preventDefault() }
        return
      }
      if (pathRef.current.length) {
        if (e.key === 'Enter') { e.preventDefault(); finishPath(); return }
        if (e.key === 'Escape') { updatePath([]); return }
        if (e.key === 'Backspace') { e.preventDefault(); updatePath(pathRef.current.slice(0, -1)); return }
      }
      if (e.key === 'Escape' && drag.current) { drag.current = null; dropDraft(); setSnap(null); setMarquee(null); setCreated(null); return }
      if (drag.current) return
      if (!e.ctrlKey && !e.metaKey && e.key === '0') { fitView(); return }
      if (!e.ctrlKey && !e.metaKey && (e.key === '+' || e.key === '-')) { zoomBy(e.key === '+' ? 1.25 : 0.8); return }
      if (onKey(e)) e.preventDefault()
    }
    const up = (e: KeyboardEvent) => { if (e.key === ' ') space.current = false }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [finishPath, updatePath])

  // React attaches wheel listeners as passive, which would let the page zoom.
  useEffect(() => {
    const el = svg.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY * (Math.abs(e.deltaY) < 50 ? 0.01 : 0.002)), { x: e.clientX - r.left, y: e.clientY - r.top })
      else {
        const v = getState().view
        set({ view: { ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey ? 0 : e.deltaY) } })
      }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const place = (key: string, p: Vec, stay = false) => {
    const { kind, model } = choiceOf(key)
    const numbers = items.filter((i): i is Gear => i.type === 'gear' && i.kind === 'number').map((g) => parseInt(g.label) || 0)
    const g = newGear(kind, toGrid(p, false), kind === 'number' ? { label: String(Math.max(0, ...numbers) + 1) } : model ? { model } : {})
    // Let a port of the new item click onto a nearby port.
    const shift = snapMove([...items, g], new Set([g.id]), { x: 0, y: 0 }, reach, 0)
    addItem(shift.port ? { ...g, x: g.x + shift.delta.x, y: g.y + shift.delta.y } : g)
    if (!stay) { const ids = getState().selected; setTool('select'); set({ selected: ids }) }
  }

  const addText = (p: Vec) => {
    addItem({ id: newId(), type: 'text', ...p, text: 'Text', size: 16, bold: false })
    const ids = getState().selected
    setTool('select')
    // On a small screen the text field is in the properties panel.
    set({ selected: ids, ...(compact ? { panel: 'inspector' } : {}) })
  }
  const addPoint = (p: Vec) => {
    const node = tool === 'rope' ? ropePoint(p, false) : toGrid(p, false)
    const last = pathRef.current.at(-1)
    // A double tap may also arrive as two taps: one point is enough.
    if (!last || dist(last, node) * view.z > 2) updatePath([...pathRef.current, node])
  }
  const cancel = () => { drag.current = null; dropDraft(); setSnap(null); setMarquee(null); setCreated(null); setPanning(false) }

  const onPointerDown = (e: RPointerEvent) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    const p = world(e)
    if (e.pointerType === 'touch') {
      const at = touches.current.set(e.pointerId, local(e))
      svg.current!.setPointerCapture(e.pointerId)
      // A second finger turns whatever the first one started into a pinch.
      if (at.size === 2) {
        cancel()
        const [a, b] = [...at.values()]
        pinch.current = { d: Math.max(dist(a, b), 1), m: mid(a, b), view: getState().view }
        return
      }
      if (at.size > 2 || pinch.current) return
      const tap = (act: () => void) => { drag.current = { kind: 'tap', px: local(e), view, moved: false, act } }
      if (tool === 'rope' || tool === 'terrain') return tap(() => addPoint(p))
      if (tool === 'place') return tap(() => place(s.placing!, p))
      if (tool === 'text') return tap(() => addText(toGrid(p, false)))
    }
    if (e.button === 1 || (e.button === 0 && space.current)) {
      e.preventDefault()
      drag.current = { kind: 'pan', px: local(e), view }
      setPanning(true)
      svg.current!.setPointerCapture(e.pointerId)
      return
    }
    if (e.button !== 0) return
    if (tool === 'rope' || tool === 'terrain') {
      if (e.detail > 1) return // second press of a double click finishes instead
      const node = tool === 'rope' ? ropePoint(p, e.altKey) : toGrid(p, e.altKey)
      updatePath([...pathRef.current, node])
      return
    }
    if (tool === 'place') { place(s.placing!, p, e.shiftKey); return }
    if (tool === 'text') { addText(toGrid(p, e.altKey)); return }
    svg.current!.setPointerCapture(e.pointerId)
    if (still) {
      if (!loading) { drag.current = { kind: 'tap', px: local(e), view, moved: false, act: () => undefined }; return }
      const id = (e.target as Element).closest<SVGElement>('[data-item]')?.dataset.item
      const item = items.find((i) => i.id === id && (i.type === 'gear' || i.type === 'rope'))
      drag.current = { kind: 'tap', px: local(e), view, moved: false, act: () => set({ selected: new Set(item ? [item.id] : []), ...(item && compact ? { panel: 'inspector' } : {}) }) }
      return
    }
    if (tool !== 'select') { drag.current = { kind: 'create', from: toGrid(p, e.altKey) }; return }

    const tag = (e.target as Element).closest<SVGElement>('[data-section]')
    const rope = tag && items.find((i): i is Rope => i.id === [...selected][0] && i.type === 'rope')
    if (rope) {
      // A section's tag puts it in front of gear, then behind, then back to normal.
      const i = Number(tag.dataset.section)
      editItem<Rope>(rope.id, { nodes: setSectionLayer(rope, i, nextSectionLayer(sectionLayer(rope, i))) })
      return
    }
    const el = (e.target as Element).closest<SVGElement>('[data-handle], [data-item]')
    if (el?.dataset.handle) {
      drag.current = { kind: 'handle', name: el.dataset.handle, index: Number(el.dataset.index ?? 0), id: [...selected][0], from: p }
      return
    }
    const id = el?.dataset.item
    const item = items.find((i) => i.id === id)
    // Rock often fills the background: dragging over it draws a selection box unless it is selected.
    if (!item || (item.type === 'terrain' && !selected.has(item.id))) {
      // A finger moves the view; drawing a box needs a mouse or pen.
      if (e.pointerType === 'touch') { const pick = item ? [item.id] : []; drag.current = { kind: 'tap', px: local(e), view, moved: false, act: () => select(pick) }; return }
      drag.current = { kind: 'marquee', from: p, keep: e.shiftKey ? [...selected] : [], click: item ? [item.id] : [] }
      return
    }
    if (e.shiftKey) {
      if (selected.has(item.id)) { const rest = new Set(selected); rest.delete(item.id); set({ selected: rest }); return }
      select([...selected, item.id])
    } else if (!selected.has(item.id)) select([item.id])
    drag.current = { kind: 'move', from: p, ids: getState().selected, moved: false }
  }

  /** A loop goes to the bar of a connector when one is near, from twice as far as other things, as it is meant to go there; close to its usual place it clicks back. */
  const dragLoop = (g: Gear, index: number, p: Vec, free: boolean, base: Item[]): Gear => {
    const loop = loopsOf(g.kind)[index]
    const bars = base.filter((i): i is Gear => i.type === 'gear' && i.id !== g.id).flatMap(gearPorts).filter((q) => q.bar && dist(q, p) < 2 * reach)
    const bar = bars.sort((a, b) => dist(a, p) - dist(b, p))[0]
    const usual = !free && !bar && dist(gearPoint(g, loop.at), p) < 6 / getState().view.z
    return setLoop(g, loop.id, usual ? undefined : loopAt(g.kind, loop.id, gearLocal(g, free ? p : (bar ?? toGrid(p, false)))))
  }

  const dragHandle = (d: Extract<Drag, { kind: 'handle' }>, p: Vec, free: boolean) => {
    const base = getState().history.now.steps.find((x) => x.id === getState().stepId)!.items
    switch (d.name) {
      case 'node': return previewItems(patch<Rope>(d.id, (r) => ({
        ...r, nodes: r.nodes.map((n, i) => {
          if (i !== d.index) return n
          const { bend, flip } = n
          return { ...ropePoint(p, free, d.id), ...(bend ? { bend } : {}), ...(flip ? { flip } : {}) }
        }),
      })))
      case 'bend': return previewItems(patch<Rope>(d.id, (r) => {
        const nodes = resolveNodes(r, base)
        const [a, b] = sectionEnds(nodes, d.index), off = sub(p, mid(a, b))
        // Near the straight line the rope clicks back to taut.
        const taut = distToSegment(p, a, b) < 5 / getState().view.z
        return { ...r, nodes: r.nodes.map((n, i) => (i === d.index ? { ...n, bend: taut ? undefined : off } : n)) }
      }))
      case 'loop': return previewItems(patch<Gear>(d.id, (g) => dragLoop(g, d.index, p, free, base)))
      case 'end-loop': return previewItems(patch<Rope>(d.id, (r) => {
        const tip = d.index ? 'end' : 'start', longer = endLoop(r, base, tip)?.longer(p)
        return { ...r, [LOOP_KEY[tip]]: longer || undefined }
      }))
      case 'corner': return previewItems(patch(d.id, (t) => (t.type === 'terrain' ? { ...t, points: t.points.map((q, i) => (i === d.index ? toGrid(p, free) : q)) } : t)))
      case 'a': case 'b': return previewItems(patch<Arrow>(d.id, (a) => ({ ...a, [d.name]: toGrid(p, free) })))
      case 'arrow-bend': return previewItems(patch<Arrow>(d.id, (a) => ({ ...a, bend: distToSegment(p, a.a, a.b) < 6 / getState().view.z ? { x: 0, y: 0 } : sub(p, mid(a.a, a.b)) })))
      case 'target': return previewItems(patch(d.id, (i) => (i.type === 'inset' ? { ...i, target: toGrid(p, free) } : i)))
      case 'radius': return previewItems(patch(d.id, (i) => (i.type === 'inset' ? { ...i, r: Math.max(20, Math.round(dist(i, p))) } : i)))
      case 'rotate': return previewItems(patch<Gear>(d.id, (g) => {
        const raw = (Math.atan2(p.y - g.y, p.x - g.x) * 180) / Math.PI + 90
        const rot = free ? Math.round(raw) : Math.round(raw / 5) * 5
        return { ...g, rot: ((rot % 360) + 360) % 360 }
      }))
      case 'scale': return previewItems(patch<Gear>(d.id, (g) => ({ ...g, scale: Math.min(6, Math.max(0.2, Math.round(g.scale * (dist(g, p) / Math.max(1, dist(g, d.from))) * 20) / 20)) })))
    }
  }

  const make = (from: Vec, to: Vec): Item => {
    const small = dist(from, to) < 12
    if (tool === 'inset') {
      const out = small ? add(from, { x: 130, y: -110 }) : to
      return { id: 'new', type: 'inset', target: from, x: out.x, y: out.y, r: 70, zoom: 2 }
    }
    return { id: 'new', type: 'arrow', style: tool === 'dimension' ? 'dimension' : 'arrow', a: from, b: small ? add(from, { x: 80, y: 0 }) : to, bend: { x: 0, y: 0 }, label: '' }
  }

  const onPointerMove = (e: RPointerEvent) => {
    const p = world(e)
    const d = drag.current
    if (e.pointerType === 'touch') {
      if (!touches.current.has(e.pointerId)) return
      touches.current.set(e.pointerId, local(e))
      const z0 = pinch.current
      if (z0) {
        const [a, b] = [...touches.current.values()]
        if (!b) return
        // Zoom by the change in finger distance, and keep the point under the fingers under them.
        const z = clampZoom(z0.view.z * (dist(a, b) / z0.d))
        const m = mid(a, b)
        set({ view: { z, x: m.x - ((z0.m.x - z0.view.x) / z0.view.z) * z, y: m.y - ((z0.m.y - z0.view.y) / z0.view.z) * z } })
        return
      }
    } else if (tool === 'rope') setCursor(ropePoint(p, e.altKey))
    else if (tool !== 'select') setCursor(toGrid(p, e.altKey))
    if (!d) return
    if (d.kind === 'tap') {
      const q = local(e)
      if (!d.moved && dist(q, d.px) < 8) return
      if (!d.moved) { d.moved = true; setPanning(true) }
      set({ view: { ...d.view, x: d.view.x + q.x - d.px.x, y: d.view.y + q.y - d.px.y } })
    } else if (d.kind === 'pan') { const q = local(e); set({ view: { ...view, x: d.view.x + q.x - d.px.x, y: d.view.y + q.y - d.px.y } }) }
    else if (d.kind === 'marquee') {
      if (dist(p, d.from) * view.z > 4) setMarquee(boxOf([d.from, p]))
    } else if (d.kind === 'move') {
      if (!d.moved && dist(p, d.from) * view.z < (e.pointerType === 'touch' ? 8 : 3)) return
      d.moved = true
      const base = getState().history.now.steps.find((x) => x.id === getState().stepId)!.items
      const raw = sub(p, d.from)
      const fixed = e.altKey ? { delta: raw, guides: [] } : snapMove(base, d.ids, raw, reach, getState().grid ? GRID : 0)
      setSnap(fixed)
      previewItems((all) => moveItems(all, d.ids, fixed.delta))
    } else if (d.kind === 'handle') dragHandle(d, p, e.altKey)
    else setCreated(make(d.from, toGrid(p, e.altKey)))
  }

  const onPointerUp = (e: RPointerEvent) => {
    if (e.pointerType === 'touch') {
      touches.current.delete(e.pointerId)
      if (pinch.current) { if (!touches.current.size) pinch.current = null; return }
    }
    const d = drag.current
    drag.current = null
    setPanning(false); setSnap(null)
    if (!d) return
    if (d.kind === 'tap') { if (!d.moved) d.act(); return }
    if (d.kind === 'marquee') {
      const inside = marquee ? editable(getState()).filter((i) => {
        const b = itemBox(i, items)
        return b && (i.type === 'terrain' ? b.x >= marquee.x && b.y >= marquee.y && b.x + b.w <= marquee.x + marquee.w && b.y + b.h <= marquee.y + marquee.h : overlaps(b, marquee))
      }).map((i) => i.id) : d.click
      select([...d.keep, ...inside])
      setMarquee(null)
    } else if (d.kind === 'move' || d.kind === 'handle') commitDraft()
    else if (d.kind === 'create') {
      addItem({ ...make(d.from, toGrid(world(e), e.altKey)), id: newId() })
      const ids = getState().selected
      setTool('select'); set({ selected: ids }); setCreated(null)
    }
  }

  const onDoubleClick = (e: React.MouseEvent) => {
    if (still) return
    if (tool === 'rope' || tool === 'terrain') { finishPath(); return }
    const p = world(e)
    // The canvas captures the pointer on a press, so the event itself names the canvas and not what is under it.
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGElement>('[data-handle], [data-item]')
    const one = items.find((i) => i.id === (el?.dataset.item ?? (el ? [...selected][0] : '')))
    if (!one) return
    if (el?.dataset.handle === 'node' && one.type === 'rope' && one.nodes.length > 2) {
      editItems(patch<Rope>(one.id, (r) => ({ ...r, nodes: r.nodes.filter((_, i) => i !== Number(el.dataset.index)) })))
    } else if (el?.dataset.handle === 'corner' && one.type === 'terrain' && one.points.length > 3) {
      editItems(patch(one.id, (t) => (t.type === 'terrain' ? { ...t, points: t.points.filter((_, i) => i !== Number(el.dataset.index)) } : t)))
    } else if (el?.dataset.handle === 'loop' && one.type === 'gear') {
      const id = loopsOf(one.kind)[Number(el.dataset.index)].id
      editItems(patch<Gear>(one.id, (g) => setLoop(g, id)))
    } else if (el?.dataset.handle === 'end-loop' && one.type === 'rope') {
      editItems(patch<Rope>(one.id, (r) => ({ ...r, [LOOP_KEY[Number(el.dataset.index) ? 'end' : 'start']]: undefined })))
    } else if (el?.dataset.handle) return
    else if (one.type === 'rope') {
      const shape = ropeShape(resolveNodes(one, items))
      let best = 0
      shape.samples.forEach((q, i) => { if (dist(q, p) < dist(shape.samples[best], p)) best = i })
      const at = shape.segmentOf[best]
      editItems(patch<Rope>(one.id, (r) => {
        const nodes = r.nodes.map((n, i) => (i === at ? { ...n, bend: undefined } : n))
        return { ...r, nodes: [...nodes.slice(0, at + 1), ropePoint(p, e.altKey, r.id), ...nodes.slice(at + 1)] }
      }))
    } else if (one.type === 'terrain') {
      const n = one.points.length
      let best = 0
      for (let i = 1; i < n; i++) if (distToSegment(p, one.points[i], one.points[(i + 1) % n]) < distToSegment(p, one.points[best], one.points[(best + 1) % n])) best = i
      if (distToSegment(p, one.points[best], one.points[(best + 1) % n]) * view.z < 12) editItems(patch(one.id, (t) => (t.type === 'terrain' ? { ...t, points: [...t.points.slice(0, best + 1), toGrid(p, true), ...t.points.slice(best + 1)] } : t)))
    } else if (one.type === 'gear') select(connectedGear(items, one.id))
    else document.getElementById('first-field')?.focus()
  }

  const onDrop = (e: DragEvent) => {
    const kind = e.dataTransfer.getData(DRAG_TYPE)
    if (!kind || still) return
    e.preventDefault()
    place(kind, world(e))
  }

  const px = 1 / view.z
  // Handles a finger can hit.
  const hpx = coarse ? 1.7 * px : px
  const picked = items.filter((i) => selected.has(i.id))
  const single = picked.length === 1 && tool === 'select' ? picked[0] : null
  const showPorts = tool === 'rope' || (drag.current?.kind === 'handle' && drag.current.name === 'node')
  const canEdit = new Set(editable(s).map((i) => i.id))
  const ahead = cursor ? [...path, cursor as RopeNode] : path
  const pending = tool === 'rope' && path.length && ahead.length > 1 ? ropeShape(resolveNodes(newRope(ahead), items)).d : null
  const drawing = (tool === 'rope' || tool === 'terrain') && path.length > 0

  return (
    <>
    <svg
      id={CANVAS_ID} ref={svg} className="canvas" role="application" aria-label="Drawing canvas"
      style={{ cursor: panning ? 'grabbing' : tool === 'select' ? 'default' : 'crosshair' }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={(e) => { touches.current.delete(e.pointerId); pinch.current = null; cancel() }}
      // Keeps focus in the field that opens for a newly placed text.
      onMouseDown={(e) => e.preventDefault()}
      onPointerLeave={() => setCursor(null)} onDoubleClick={onDoubleClick} onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault() }} onDrop={onDrop}
    >
      {s.grid && view.z > 0.45 && (
        <>
          <pattern id="grid" width={GRID * 2 * view.z} height={GRID * 2 * view.z} x={view.x} y={view.y} patternUnits="userSpaceOnUse"><circle cx={1} cy={1} r={0.8} fill="#cdd3d8" /></pattern>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </>
      )}
      <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
        <g pointerEvents="none"><Scene items={translating(s) ? itemsIn(designOf(s), langOf(s), items) : items} layers={layers} />{created && <Scene items={[created]} />}</g>

        {tool === 'select' && (loading || !s.viewing) && <g className="hits">{[...items].sort((a, b) => depth(a) - depth(b)).filter((i) => canEdit.has(i.id)).map((i) => <Hit key={i.id} item={i} items={items} px={hpx} packs={packs} />)}</g>}

        <g pointerEvents="none">
          {picked.length > 0 && (!single || loading) && picked.map((i) => { const b = itemBox(i, items); return b && <rect key={i.id} {...rect(b)} className="outline" strokeWidth={px} /> })}
          {picked.length > 1 && (() => { const b = itemsBox(picked, items); return b && <rect {...rect(b, 6 * px)} className="outline strong" strokeWidth={1.5 * px} /> })()}
          {showPorts && items.map((i) => i.type === 'gear' && layers.gear.visible && gearPorts(i).filter((p) => !p.hitch && !p.screw).map((p) => <circle key={i.id + p.id} cx={p.x} cy={p.y} r={p.r || 5 * px} className="port" strokeWidth={1.5 * px} />))}
          {showPorts && items.map((i) => i.type === 'rope' && ropePorts(i, items).map((p) => <circle key={i.id + p.id} cx={p.x} cy={p.y} r={5 * px} className="port tail" data-tail={p.id} strokeWidth={1.5 * px} />))}
          {tool === 'rope' && cursor && <circle cx={cursor.x} cy={cursor.y} r={4 * px} className={(cursor as RopeNode).attach ? 'cursor on' : 'cursor'} />}
          {pending && <path d={pending} className="pending" strokeWidth={2.5 * px} />}
          {tool === 'terrain' && path.length > 0 && <path d={`M${[...path, ...(cursor ? [cursor] : [])].map((p) => `${p.x} ${p.y}`).join('L')}`} className="pending" strokeWidth={2 * px} />}
          {path.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3.5 * px} className="cursor on" />)}
          {snap?.guides.map((g) => g.axis === 'x'
            ? <path key="x" d={`M${g.at} ${-view.y * px}v${4000 * px}`} className="guide" strokeWidth={px} />
            : <path key="y" d={`M${-view.x * px} ${g.at}h${6000 * px}`} className="guide" strokeWidth={px} />)}
          {snap?.port && <circle cx={snap.port.x} cy={snap.port.y} r={8 * px} className="joined" strokeWidth={2.5 * px} />}
          {marquee && <rect {...rect(marquee)} className="marquee" strokeWidth={px} />}
        </g>
        {loads && <g className={old ? 'old-loads' : undefined}><Forces loads={loads} px={px} drawn={!s.settled} shows={s.shows} /></g>}
        {single && !loading && canEdit.has(single.id) && <Handles item={single} items={items} px={hpx} lit={s.section?.rope === single.id ? s.section.index : null} />}
      </g>
    </svg>
    {drawing && (
      <div className="path-bar" role="group" aria-label={tool === 'rope' ? 'Rope being drawn' : 'Outline being drawn'}>
        <button className="primary" onClick={finishPath} disabled={path.length < (tool === 'rope' ? 2 : 3)}>Finish</button>
        <button onClick={() => updatePath(pathRef.current.slice(0, -1))}>Undo point</button>
        <button onClick={() => updatePath([])}>Cancel</button>
      </div>
    )}
    </>
  )
}

const rect = (b: Box, pad = 0) => ({ x: b.x - pad, y: b.y - pad, width: b.w + 2 * pad, height: b.h + 2 * pad })
// Same stacking as Scene, with ropes on top of gear so a thin rope stays easy to grab.
const depth = (i: Item) => ({ terrain: 0, gear: 1, rope: 2, inset: 3, arrow: 4, text: 5 })[i.type]

/** Where an item can be grabbed. Panning leaves these as they are. */
const Hit = memo(function Hit({ item, items, px }: { item: Item; items: Item[]; px: number; packs: unknown }) {
  const grab = Math.max(12 * px, 9)
  const data = { 'data-item': item.id }
  switch (item.type) {
    case 'gear': { const b = gearBox(item); const least = Math.max(0, (16 * px - Math.min(b.w, b.h)) / 2); return <rect {...rect(b, least)} {...data} data-kind={item.kind} data-model={item.model} /> }
    case 'rope': return <path d={ropeShape(resolveNodes(item, items)).d} className="line" strokeWidth={grab} {...data} data-kind="rope" />
    case 'terrain': return <path d={terrainPath(item)} {...data} data-kind="terrain" />
    case 'arrow': { const c = arrowCtrl(item); return <path d={`M${item.a.x} ${item.a.y}Q${c.x} ${c.y} ${item.b.x} ${item.b.y}`} className="line" strokeWidth={grab * 1.3} {...data} data-kind="arrow" /> }
    case 'inset': return <circle cx={item.x} cy={item.y} r={item.r} {...data} data-kind="inset" />
    case 'text': return <rect {...rect(itemBox(item, items)!)} {...data} data-kind="text" />
  }
})

export function Handles({ item, items, px, lit }: { item: Item; items: Item[]; px: number; lit: number | null }) {
  const dot = (name: string, p: Vec, index = 0, extra = '') => <circle key={name + index} cx={p.x} cy={p.y} r={5.5 * px} strokeWidth={2 * px} className={`handle ${extra}`} data-handle={name} data-index={index} />
  const diamond = (name: string, p: Vec, index = 0) => <rect key={name + index} x={p.x - 4.5 * px} y={p.y - 4.5 * px} width={9 * px} height={9 * px} strokeWidth={1.8 * px} transform={`rotate(45 ${p.x} ${p.y})`} className="handle bend" data-handle={name} data-index={index}><title>{name.endsWith('loop') ? 'Drag to move the loop' : 'Drag to bend'}</title></rect>
  switch (item.type) {
    case 'gear': {
      const b = gearBox({ ...item, x: 0, y: 0, rot: 0 })
            // The handle keeps pointing along the symbol's own axis through its origin.
      const top = gearPoint(item, { x: 0, y: (b.y - 24 * px) / item.scale })
      const edge = gearPoint(item, { x: 0, y: b.y / item.scale })
      const corner = gearPoint({ ...item, flip: false }, { x: (b.x + b.w) / item.scale, y: (b.y + b.h) / item.scale })
      return (
        <g>
          <g transform={`translate(${item.x} ${item.y}) rotate(${item.rot})`} pointerEvents="none"><rect {...rect(b)} className="outline strong" strokeWidth={1.5 * px} /></g>
          <path d={`M${edge.x} ${edge.y}L${top.x} ${top.y}`} className="outline strong" strokeWidth={1.5 * px} />
          {dot('rotate', top, 0, 'turn')}
          <rect x={corner.x - 5 * px} y={corner.y - 5 * px} width={10 * px} height={10 * px} strokeWidth={2 * px} className="handle size" data-handle="scale" />
          {!productOf(item) && loopsOf(item.kind).map((l, i) => { const at = gearPorts(item).find((q) => q.id === l.id); return at && diamond('loop', at, i) })}
        </g>
      )
    }
    case 'rope': {
      const nodes = resolveNodes(item, items)
      const shape = ropeShape(nodes)
      const litPoints = lit === null ? [] : sectionPoints(shape, lit)
      return (
        <g>
          <path d={shape.d} className="outline strong" strokeWidth={1.5 * px} pointerEvents="none" />
          {litPoints.length > 1 && <path d={`M${litPoints.map((p) => `${p.x} ${p.y}`).join('L')}`} className="section-lit" strokeWidth={10 * px} pointerEvents="none" />}
          {shape.mids.map((m, i) => diamond('bend', m, i))}
          {nodes.map((n, i) => dot('node', n, i, item.nodes[i].attach ? 'on' : ''))}
          {(['start', 'end'] as const).map((tip, i) => { const loop = endLoop(item, items, tip); return loop && diamond('end-loop', loop.at, i) })}
          {shape.mids.map((m, i) => <SectionTag key={`s${i}`} at={tagAt(shape, i, m, 16 * px)} index={i} layer={sectionLayer(item, i)} px={px} />)}
        </g>
      )
    }
    case 'terrain': return <g><path d={terrainPath(item)} className="outline strong" strokeWidth={1.5 * px} pointerEvents="none" />{item.points.map((p, i) => dot('corner', p, i))}</g>
    case 'arrow': return <g>{diamond('arrow-bend', add(mid(item.a, item.b), item.bend))}{dot('a', item.a)}{dot('b', item.b)}</g>
    case 'inset': return <g>{dot('target', item.target)}{dot('radius', { x: item.x + item.r, y: item.y })}</g>
    case 'text': return <rect {...rect(itemBox(item, items)!, 4 * px)} className="outline strong" strokeWidth={1.5 * px} pointerEvents="none" />
  }
}

/** Beside the middle of a section, off to one side of the rope. */
function tagAt(shape: ReturnType<typeof ropeShape>, i: number, m: Vec, off: number): Vec {
  const pts = sectionPoints(shape, i)
  const k = Math.floor(pts.length / 2), a = pts[Math.max(0, k - 1)] ?? m, b = pts[Math.min(pts.length - 1, k + 1)] ?? m
  const d = dist(a, b) || 1
  return { x: m.x - ((b.y - a.y) / d) * off, y: m.y + ((b.x - a.x) / d) * off }
}

const TAG_NAMES = { auto: 'normal', front: 'in front of gear', behind: 'behind gear' }
/** A section's number, with its layer: tap to put it in front of gear, behind it, or back to normal. */
function SectionTag({ at, index, layer, px }: { at: Vec; index: number; layer: ReturnType<typeof sectionLayer>; px: number }) {
  const r = 8 * px
  return (
    <g className={`section-tag ${layer}`} data-section={index} transform={`translate(${at.x} ${at.y})`}>
      <title>{`Section ${index + 1}: ${TAG_NAMES[layer]}. Click to change.`}</title>
      <circle r={r} strokeWidth={1.5 * px} />
      <text fontSize={9 * px} dy={3.2 * px} textAnchor="middle">{index + 1}</text>
    </g>
  )
}
