import { forceKinds, USUAL_FORCES, type ForceKind } from '../model/forces'
import { useSyncExternalStore } from 'react'
import { commit, redo, startHistory, undo, type History } from '../model/history'
import { cloneItems, layerOf, newDesign, removeItems, updateStep, withGroups } from '../model/ops'
import type { Design, Item, Lang, Step } from '../model/types'

export type Tool = 'select' | 'rope' | 'terrain' | 'arrow' | 'dimension' | 'text' | 'inset' | 'place'
/** On a small screen one panel at a time opens over the canvas. */
export type Panel = 'library' | 'steps' | 'inspector' | null

export interface State {
  history: History<Design>
  /** Shown instead of the committed design while a drag is in progress. */
  draft: Design | null
  stepId: string
  selected: ReadonlySet<string>
  tool: Tool
  /** Library choice to place while tool is 'place': a symbol kind or a product id. */
  placing: string | null
  /** 'loads' shows the forces in the drawing and leaves it as it is. */
  mode: 'draw' | 'loads' | 'sheet'
  /** In the load view: show the drawing as it hangs under load. */
  settled: boolean
  /** In the load view: the kinds of forces shown. Remembered on this device. */
  shows: readonly ForceKind[]
  panel: Panel
  grid: boolean
  view: { x: number; y: number; z: number }
  saving: 'saved' | 'saving' | 'failed'
  message: string | null
  /** The rope section the pointer or focus is on in the properties panel, highlighted on the canvas. */
  section: { rope: string; index: number } | null
  /** Shown in another language than the design's own: its words are translated in the translation panel. */
  lang: Lang | null
  /** The id of the example that is only looked at: nothing changes it and it is not stored, until the user makes it their own (`keepCopy`). */
  viewing: string | null
  /** The chapter the open manual was last led to (empty for its start), or null while it is closed. */
  manual: string | null
}

const SHOWS = 'rope-canvas-forces'
function shownBefore(): readonly ForceKind[] {
  try { return forceKinds(JSON.parse(localStorage.getItem(SHOWS) ?? 'null')) ?? USUAL_FORCES } catch { return USUAL_FORCES }
}
export function showForces(shows: ForceKind[]): void {
  set({ shows })
  try { localStorage.setItem(SHOWS, JSON.stringify(shows)) } catch { /* it holds until the app closes */ }
}

const NONE: ReadonlySet<string> = new Set()
const first = newDesign()
let state: State = {
  history: startHistory(first), draft: null, stepId: first.steps[0].id, selected: NONE, tool: 'select', placing: null,
  mode: 'draw', settled: true, shows: shownBefore(), panel: null, grid: true, view: { x: 0, y: 0, z: 1 }, saving: 'saved', message: null, section: null, lang: null, viewing: null, manual: null,
}
const listeners = new Set<() => void>()

export const getState = () => state
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export function set(patch: Partial<State>): void {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
export const useStore = (): State => useSyncExternalStore(subscribe, getState)

export const designOf = (s: State): Design => s.draft ?? s.history.now
export const stepOf = (s: State): Step => { const d = designOf(s); return d.steps.find((x) => x.id === s.stepId) ?? d.steps[0] }

/** Keeps step and selection valid after the design changed underneath them. */
function settle(history: History<Design>): Partial<State> {
  const step = history.now.steps.find((x) => x.id === state.stepId) ?? history.now.steps[0]
  const ids = new Set(step.items.map((i) => i.id))
  return { history, draft: null, stepId: step.id, selected: new Set([...state.selected].filter((id) => ids.has(id))) }
}

export const openDesign = (d: Design, viewing: string | null = null) => set({ viewing, history: startHistory(d), draft: null, stepId: d.steps[0].id, selected: NONE, tool: 'select', placing: null, panel: null, lang: null })
/** The language a design is shown in: the one chosen, or its own. */
export const langOf = (s: State): Lang => s.lang ?? designOf(s).language ?? 'en'
/** Translating: shown in a language other than its own. */
export const translating = (s: State): boolean => langOf(s) !== (designOf(s).language ?? 'en')

/** Every change of the design goes through here. */
export function edit(fn: (d: Design) => Design, key: string | null = null): void {
  if (state.viewing) return
  const now = fn(state.history.now)
  if (now === state.history.now) return
  set(settle(commit(state.history, { ...now, updated: Date.now() }, key)))
}
export const editItems = (fn: (items: Item[]) => Item[], key: string | null = null) =>
  edit((d) => updateStep(d, state.stepId, (s) => ({ ...s, items: fn(s.items) })), key)
export const editItem = <T extends Item>(id: string, patch: Partial<T>, key: string | null = null) =>
  editItems((items) => items.map((i) => (i.id === id ? ({ ...i, ...patch } as Item) : i)), key)

/** Makes the example that is looked at the user's own: from here on it can be changed, and is stored (see `App`). */
export function keepCopy(): void {
  set({ viewing: null, selected: NONE, panel: null, history: startHistory({ ...state.history.now, updated: Date.now() }) })
  say('This copy is yours to change. It is in My designs.')
}

// Drags: every move recomputes from the committed design, the release commits once.
export const previewItems = (fn: (items: Item[]) => Item[]) =>
  set({ draft: updateStep(state.history.now, state.stepId, (s) => ({ ...s, items: fn(s.items) })) })
export const commitDraft = () => { const d = state.draft; if (d) edit(() => d) }
export const dropDraft = () => set({ draft: null })

export const undoEdit = () => set(settle(undo(state.history)))
export const redoEdit = () => set(settle(redo(state.history)))

export const select = (ids: Iterable<string>) => set({ selected: withGroups(stepOf(state).items, ids) })
export const setTool = (tool: Tool, placing: string | null = null) => set({ tool, placing, ...(tool === 'select' ? {} : { selected: NONE }) })
export const setMode = (mode: State['mode']) => set({ mode, tool: 'select', placing: null, draft: null, ...(state.panel === 'library' ? { panel: null } : {}) })
export const goToStep = (stepId: string) => set({ stepId, selected: NONE })

export function addItem(item: Item): void {
  editItems((items) => [...items, item])
  set({ selected: new Set([item.id]) })
}

/** Items that can be clicked: their layer is visible and unlocked. */
export const editable = (s: State): Item[] => {
  const { layers } = designOf(s)
  return stepOf(s).items.filter((i) => { const l = layers[layerOf(i)]; return l.visible && !l.locked })
}

export const deleteSelected = () => editItems((items) => (state.selected.size ? removeItems(items, state.selected) : items))

let clipboard: { items: Item[]; pastes: number; stepId: string } | null = null
const pick = () => stepOf(state).items.filter((i) => state.selected.has(i.id))
export function copySelected(): void {
  if (!state.selected.size) return
  const { items } = stepOf(state)
  const gear = new Set(pick().map((i) => i.id))
  // Cut attachments to gear that is not copied, so the rope keeps its drawn position.
  const outside = new Set(items.filter((i) => !gear.has(i.id)).map((i) => i.id))
  clipboard = { items: removeItems(items, outside), pastes: 0, stepId: state.stepId }
}
export function paste(): void {
  if (!clipboard) return
  // In another step the copy lands in the same place; in the same step it is offset.
  if (clipboard.stepId === state.stepId) clipboard.pastes++
  const copies = cloneItems(clipboard.items, clipboard.items, { x: 24 * clipboard.pastes, y: 24 * clipboard.pastes })
  editItems((items) => [...items, ...copies])
  set({ selected: new Set(copies.map((c) => c.id)), tool: 'select', placing: null })
}
export function duplicateSelected(): void {
  const { items } = stepOf(state)
  if (!state.selected.size) return
  const copies = cloneItems(pick(), items, { x: 24, y: 24 })
  editItems((all) => [...all, ...copies])
  set({ selected: new Set(copies.map((c) => c.id)) })
}

let timer: ReturnType<typeof setTimeout> | undefined
export function say(message: string): void {
  clearTimeout(timer)
  set({ message })
  timer = setTimeout(() => set({ message: null }), 5000)
}
