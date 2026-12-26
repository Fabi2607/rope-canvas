import { describe, expect, it } from 'vitest'
import { commit, redo, startHistory, undo } from './history'
import { gearPorts, resolveNodes } from './geometry'
import { addStepAfter, applyToLaterSteps, cloneItems, connectedGear, equipment, moveItems, moveStep, newDesign, newGear, newRope, nearestPort, removeItems, removeStep, snapMove, withGroups } from './ops'
import { asRope, installRopes } from './products'
import { fromLabel } from './stretch'
import type { Design, Gear, Item, Rope } from './types'

const hanger = newGear('hanger', { x: 0, y: 0 }, { id: 'hanger' })
const clip = newGear('carabiner', { x: 0, y: 35.5 }, { id: 'clip' }) // top port sits on the hanger's eye
const rope: Rope = newRope([{ x: 0, y: 0, attach: { gear: 'clip', port: 'bottom' } }, { x: 0, y: 200 }], { id: 'rope' })
const items = [hanger, clip, rope]

describe('items', () => {
  it('moves attached rope ends with their gear and leaves free ends', () => {
    const moved = moveItems(items, new Set(['clip']), { x: 10, y: 0 })
    const nodes = resolveNodes(moved[2] as Rope, moved)
    expect(nodes.map((n) => n.x)).toEqual([10, 0])
    expect((items[1] as Gear).x).toBe(0)
  })
  it('keeps a rope in place when its gear is deleted', () => {
    const before = resolveNodes(rope, items)
    const left = removeItems(items, new Set(['clip']))
    expect((left[1] as Rope).nodes[0].attach).toBeUndefined()
    expect(resolveNodes(left[1] as Rope, left)).toEqual(before)
  })
  it('copies attachments inside the selection and cuts those outside', () => {
    const both = cloneItems([clip, rope], items, { x: 5, y: 5 })
    expect((both[1] as Rope).nodes[0].attach?.gear).toBe(both[0].id)
    const alone = cloneItems([rope], items, { x: 5, y: 5 })[0] as Rope
    expect(alone.nodes[0]).toMatchObject({ x: 5, y: 64 })
    expect(alone.nodes[0].attach).toBeUndefined()
  })
  it('extends a selection to groups and to gear joined at ports', () => {
    expect(withGroups([{ ...hanger, group: 'g' }, { ...clip, group: 'g' }], ['clip']).size).toBe(2)
    expect([...connectedGear(items, 'hanger')]).toEqual(['hanger', 'clip'])
  })
  it('still joins carabiners in drawings made with the old port spacing', () => {
    expect([...connectedGear([hanger, { ...clip, y: 32 }], 'hanger')]).toEqual(['hanger', 'clip'])
    expect([...connectedGear([hanger, { ...clip, y: 50 }], 'hanger')]).toEqual(['hanger'])
  })
  it('snaps ports onto ports', () => {
    const loose = { ...clip, x: 40 }
    const s = snapMove([hanger, loose], new Set(['clip']), { x: -36, y: 3 }, 12, 10)
    const [placed] = moveItems([loose], new Set(['clip']), s.delta) as Gear[]
    expect(s.port).toBeDefined()
    expect(gearPorts(placed)[0]).toMatchObject({ x: 0, y: 12 })
  })
})

describe('steps', () => {
  const d: Design = { ...newDesign(), steps: [{ id: 'a', title: '', text: '', items }] }
  it('starts a step from the previous figure', () => {
    const { design, stepId } = addStepAfter(d, 'a')
    expect(design.steps[1]).toMatchObject({ id: stepId, items })
  })
  it('copies changes to later steps only, replacing the same item', () => {
    const { design, stepId } = addStepAfter(d, 'a')
    const changed = { ...design, steps: design.steps.map((s) => (s.id === 'a' ? { ...s, items: moveItems(s.items, new Set(['hanger']), { x: 99, y: 0 }) } : s)) }
    const out = applyToLaterSteps(changed, 'a', new Set(['hanger']))
    expect(out.steps[1].items).toHaveLength(3)
    expect(out.steps[1].items[0]).toMatchObject({ x: 99 })
    expect(applyToLaterSteps(changed, stepId, new Set(['hanger'])).steps).toEqual(changed.steps)
  })
  it('reorders within bounds and never removes the last step', () => {
    expect(moveStep(d, 'a', -1)).toBe(d)
    expect(removeStep(d, 'a')).toBe(d)
  })
  it('lists a real rope by name, and keeps its stretch without its pack', () => {
    installRopes([{ id: 'acme-line', brand: 'Acme', name: 'Line 11 mm', elongation: 3, spec: 'EN 1891 type A' }])
    const plain = newRope([{ x: 0, y: 0 }, { x: 0, y: 9 }], { load: { tension: 2, dynamic: true, stretch: 9 } }), r = { ...plain, ...asRope(plain, 'acme-line') }
    const list = () => equipment({ ...newDesign(), steps: [{ id: 's', title: '', text: '', items: [r] }] }).gear
    expect(r.load).toEqual({ tension: 2, stretch: fromLabel(3) })
    expect(list()).toEqual([{ name: 'Acme Line 11 mm', detail: 'EN 1891 type A', count: 1 }])
    installRopes([])
    expect(list()).toEqual([{ name: 'Rope', detail: '', count: 1 }])
    expect(asRope(r)).toEqual({ model: undefined, load: { tension: 2 } })
  })
  it('lists a coil as a rope, unless it is the rest of a rope that is drawn', () => {
    const coil = newGear('rope-coil', { x: 0, y: 0 }, { label: '60 m' }), pile = newGear('rope-coil-ground', { x: 90, y: 0 })
    const r = newRope([{ x: 0, y: 0 }, { x: 9, y: 9, attach: { gear: pile.id, port: 'line' } }])
    const list = (items: Item[]) => equipment({ ...newDesign(), steps: [{ id: 's', title: '', text: '', items }] })
    expect(list([coil, pile, r])).toEqual({ gear: [{ name: 'Rope', detail: '', count: 1 }, { name: 'Rope', detail: '60 m', count: 1 }], people: [] })
    expect(list([pile]).gear).toEqual([{ name: 'Rope', detail: '', count: 1 }])
  })
  it('counts an item used in several steps once, and skips faded ones', () => {
    const { design, stepId } = addStepAfter(d, 'a')
    const extra = { ...design, steps: design.steps.map((s) => (s.id === stepId ? { ...s, items: [...s.items, newGear('hanger', { x: 9, y: 9 }), newGear('pulley', { x: 0, y: 0 }, { ghost: true }), newGear('load', { x: 0, y: 0 })] } : s)) }
    const list = equipment(extra)
    expect(list.gear.map((r) => [r.name, r.count])).toEqual([['Bolt hanger', 2], ['Carabiner', 1], ['Rope', 1]])
    expect(list.people.map((r) => r.name)).toEqual(['Load'])
  })
})

describe('history', () => {
  it('undoes, redoes and drops the redo branch after an edit', () => {
    let h = commit(commit(startHistory(1), 2), 3)
    h = undo(h)
    expect(h.now).toBe(2)
    expect(redo(h).now).toBe(3)
    expect(redo(commit(h, 9)).now).toBe(9)
  })
  it('merges typing in one field into one step', () => {
    const h = commit(commit(commit(startHistory('a'), 'ab', 'title'), 'abc', 'title'), 'x', 'other')
    expect(undo(h).now).toBe('abc')
    expect(undo(undo(h)).now).toBe('a')
  })
})

describe('rope sections', () => {
  it('puts one section in front of gear, behind it or back to normal', async () => {
    const { sectionLayer, setSectionLayer, nextSectionLayer } = await import('./ops')
    const r = newRope([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }])
    const front = { ...r, nodes: setSectionLayer(r, 1, 'front') }
    expect(front.nodes[1]).toMatchObject({ over: true })
    expect(sectionLayer(front, 0)).toBe('auto')
    const behind = { ...front, nodes: setSectionLayer(front, 1, nextSectionLayer('front')) }
    expect(behind.nodes[1]).toEqual({ x: 10, y: 0, under: true })
    expect(setSectionLayer(behind, 1, 'auto')[1]).toEqual({ x: 10, y: 0 })
  })
})

it('screws a hanger into a self-drilling anchor, and clips nothing in there', () => {
  const sleeve = newGear('self-drilling-anchor', { x: 100, y: 100 }, { id: 'sleeve' }), moved = (kind: string) => { const g = newGear(kind, { x: 106, y: 97 }, { id: 'g' }); return snapMove([sleeve, g], new Set(['g']), { x: 0, y: 0 }, 12, 0) }
  for (const kind of ['hanger-angled-side', 'hanger-twisted-side', 'hanger-ring-side']) expect(moved(kind), kind).toMatchObject({ delta: { x: -6, y: 3 }, port: { x: 100, y: 100 } })
  expect(moved('hanger').port).toBeUndefined()
  expect(nearestPort([sleeve], { x: 100, y: 100 }, 12)).toBeNull()
})
