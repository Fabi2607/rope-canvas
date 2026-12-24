import { connectedGear, moveItems, newId, reorder, rotateItems } from '../model/ops'
import { itemsBox } from '../model/geometry'
import { copySelected, deleteSelected, dropDraft, duplicateSelected, editItems, editable, getState, paste, redoEdit, select, set, setTool, stepOf, undoEdit, type Tool } from './store'

const TOOL_KEYS: Record<string, Tool> = { v: 'select', r: 'rope', t: 'text', a: 'arrow', d: 'dimension', g: 'terrain', i: 'inset' }

export function groupSelected(): void {
  const { selected } = getState()
  if (selected.size < 2) return
  const group = newId()
  editItems((items) => items.map((i) => (selected.has(i.id) ? { ...i, group } : i)))
}
export function ungroupSelected(): void {
  const { selected } = getState()
  editItems((items) => items.some((i) => selected.has(i.id) && i.group) ? items.map((i) => (selected.has(i.id) ? { ...i, group: undefined } : i)) : items)
}
export function turnSelected(deg: number): void {
  const { selected } = getState()
  const { items } = stepOf(getState())
  const gear = items.filter((i) => selected.has(i.id) && i.type === 'gear')
  if (!gear.length) return
  const box = itemsBox(gear, items)!
  const one = gear.length === 1 && gear[0].type === 'gear' ? gear[0] : null
  editItems((all) => rotateItems(all, selected, one ?? { x: box.x + box.w / 2, y: box.y + box.h / 2 }, deg))
}
export const selectConnected = () => {
  const ids = [...getState().selected]
  const { items } = stepOf(getState())
  select(ids.flatMap((id) => [...connectedGear(items, id)]))
}
export const sendTo = (to: 'front' | 'back') => editItems((items) => (getState().selected.size ? reorder(items, getState().selected, to) : items))

/** Returns true when the key was used. Rope and terrain drawing handle Enter, Escape and Backspace first. */
export function onKey(e: KeyboardEvent): boolean {
  const s = getState()
  const key = e.key.toLowerCase()
  const run = (fn: () => void) => { fn(); return true }
  // The load view leaves the drawing as it is, and so does looking at an example.
  if ((s.mode === 'loads' || s.viewing) && !(key === 'escape' || ((e.ctrlKey || e.metaKey) && 'zy'.includes(key)))) return false
  if (e.ctrlKey || e.metaKey) {
    switch (key) {
      case 'z': return run(e.shiftKey ? redoEdit : undoEdit)
      case 'y': return run(redoEdit)
      case 'c': return run(copySelected)
      case 'x': return run(() => { copySelected(); deleteSelected() })
      case 'v': return run(paste)
      case 'd': return run(duplicateSelected)
      case 'a': return run(() => { setTool('select'); select(editable(getState()).map((i) => i.id)) })
      case 'g': return run(e.shiftKey ? ungroupSelected : groupSelected)
    }
    return false
  }
  if (e.altKey) return false
  if (key.startsWith('arrow') && s.selected.size) {
    const n = e.shiftKey ? 10 : 1
    const d = { x: key === 'arrowleft' ? -n : key === 'arrowright' ? n : 0, y: key === 'arrowup' ? -n : key === 'arrowdown' ? n : 0 }
    return run(() => editItems((items) => moveItems(items, s.selected, d), `nudge ${[...s.selected].join()}`))
  }
  switch (key) {
    case 'delete': case 'backspace': return run(deleteSelected)
    case 'escape': return run(() => { dropDraft(); if (s.tool !== 'select') setTool('select'); else set({ selected: new Set() }) })
    case '[': return run(() => turnSelected(-15))
    case ']': return run(() => turnSelected(15))
    case 'c': return run(selectConnected)
  }
  if (TOOL_KEYS[key] && !e.shiftKey) return run(() => setTool(TOOL_KEYS[key]))
  return false
}
