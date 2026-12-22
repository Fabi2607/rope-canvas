import { useSyncExternalStore } from 'react'
import { addBlock, moveBlock, newBlock, removeBlock, reopen, updateBlock, type Block, type BlockType, type Doc, type Library } from '../model/documents'
import { commit, redo, startHistory, undo, type History } from '../model/history'

/** The document being edited, with its own undo history, and what it can refer to. */
export interface DocState {
  history: History<Doc>
  /** Designs, documents and releases, as stored when the document was opened. */
  lib: Library
  /** The selected block, if any. */
  selected: string | null
  /** On a small screen, the one panel open over the page. */
  panel: 'outline' | 'block' | null
  /** A figure slot waiting for a drawing to be picked: the block and, in a comparison, which figure. */
  picking: { block: string; slot: number } | null
  saving: 'saved' | 'saving' | 'failed'
}

let state: DocState | null = null
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const set = (patch: Partial<DocState>) => { if (state) { state = { ...state, ...patch }; listeners.forEach((l) => l()) } }

export const getDocState = () => state
export const useDocStore = (): DocState | null => useSyncExternalStore(subscribe, () => state)
export const setDocState = set

export function openDoc(doc: Doc, lib: Library): void {
  state = { history: startHistory(doc), lib, selected: null, panel: null, picking: null, saving: 'saved' }
  listeners.forEach((l) => l())
}
export const closeDoc = () => { state = null; listeners.forEach((l) => l()) }
/** After drawings were edited: show them as they are now. */
export const refreshLibrary = (lib: Library) => set({ lib })

/** Changes the document. Typing in one field with the same `key` is one undo step. An approved document becomes a draft. */
export function editDoc(fn: (d: Doc) => Doc, key: string | null = null): void {
  if (!state) return
  const before = state.history.now
  const after = fn(before)
  if (after === before) return
  set({ history: commit(state.history, { ...reopen(after), updated: Date.now() }, key) })
}
const settle = (history: History<Doc>): Partial<DocState> => ({
  history, selected: state?.selected && history.now.blocks.some((b) => b.id === state!.selected) ? state.selected : null,
})
export const undoDoc = () => { if (state) set(settle(undo(state.history))) }
export const redoDoc = () => { if (state) set(settle(redo(state.history))) }

export const selectBlock = (id: string | null) => set({ selected: id })
export const editBlock = (id: string, fn: (b: Block) => Block, key: string | null = null) => editDoc((d) => updateBlock(d, id, fn), key)

/** Adds a block after the selected one, or at the end, and selects it. A figure or method asks for its drawing. */
export function insertBlock(type: BlockType): void {
  if (!state) return
  const b = newBlock(type)
  editDoc((d) => addBlock(d, b, state!.selected ?? undefined))
  set({ selected: b.id, panel: null, picking: type === 'figure' || type === 'compare' || type === 'method' ? { block: b.id, slot: 0 } : null })
}
export const deleteBlock = (id: string) => { editDoc((d) => removeBlock(d, id)); set({ selected: null }) }
export const shiftBlock = (id: string, by: -1 | 1) => editDoc((d) => moveBlock(d, id, by))
