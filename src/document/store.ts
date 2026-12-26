import { useSyncExternalStore } from 'react'
import { addBlock, approve, followCurrent, moveBlock, newBlock, removeBlock, reopen, updateBlock, withShots, type Block, type BlockType, type Doc, type Library, type Picture } from '../model/documents'
import { commit, redo, startHistory, undo, type History } from '../model/history'
import type { Lang } from '../model/types'
import { savePicture, saveReleases } from '../storage/db'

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
  /** The language shown and edited: the original, or one of the translations. */
  lang: Lang
  /** The id of the example that is only looked at: nothing changes it, and neither it nor its drawings are stored. */
  viewing: string | null
}

let state: DocState | null = null
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const set = (patch: Partial<DocState>) => { if (state) { state = { ...state, ...patch }; listeners.forEach((l) => l()) } }

export const getDocState = () => state
export const useDocStore = (): DocState | null => useSyncExternalStore(subscribe, () => state)
export const setDocState = set

export function openDoc(doc: Doc, lib: Library, viewing: string | null = null): void {
  state = { history: startHistory(doc), lib, selected: null, panel: null, picking: null, saving: 'saved', lang: doc.languages[0], viewing }
  listeners.forEach((l) => l())
}
export const closeDoc = () => { state = null; listeners.forEach((l) => l()) }
/** After drawings were edited: show them as they are now. */
export const refreshLibrary = (lib: Library) => set({ lib })

/** Changes the document. Typing in one field with the same `key` is one undo step. An approved document becomes a draft. */
export function editDoc(fn: (d: Doc) => Doc, key: string | null = null): void {
  if (!state || state.viewing) return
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
  set({ selected: b.id, panel: null, picking: type === 'figure' || type === 'compare' || type === 'method' || type === 'include' ? { block: b.id, slot: 0 } : null })
}
/** Stores a picture and adds it to a picture block, or to a cell of a table. It is stored first, so a document never shows one that is not kept. */
export async function placePicture(block: string, p: Picture, cell?: { row: number; col: number }): Promise<boolean> {
  try { await savePicture(p) } catch { set({ saving: 'failed' }); return false }
  if (!state) return false
  if (!state.lib.pictures.some((x) => x.id === p.id)) set({ lib: { ...state.lib, pictures: [...state.lib.pictures, p] } })
  editBlock(block, (b) => (b.type === 'picture' ? { ...b, pictures: [...b.pictures, { picture: p.id }] }
    : b.type === 'table' && cell ? withShots(b, cell.row, cell.col, (now) => [...now, { picture: p.id }]) : b))
  return true
}
/** Stores a picture and makes it the cover of the open handbook. */
export async function placeCover(p: Picture): Promise<boolean> {
  try { await savePicture(p) } catch { set({ saving: 'failed' }); return false }
  if (!state) return false
  if (!state.lib.pictures.some((x) => x.id === p.id)) set({ lib: { ...state.lib, pictures: [...state.lib.pictures, p] } })
  editDoc((d) => ({ ...d, cover: { credit: d.cover?.credit ?? '', picture: p.id } }))
  return true
}
export const deleteBlock = (id: string) => { editDoc((d) => removeBlock(d, id)); set({ selected: null }) }
export const shiftBlock = (id: string, by: -1 | 1) => editDoc((d) => moveBlock(d, id, by))

/** The library with the open document in it, as it is now. */
export const libraryNow = (s: DocState): Library => ({ ...s.lib, docs: [s.history.now, ...s.lib.docs.filter((d) => d.id !== s.history.now.id)] })

/**
 * Approves the open document: releases the drawings that changed, pins every figure and releases the document.
 * The releases are stored first; they are kept even when the approval is undone.
 */
export async function approveDoc(approvedBy: string, note: string): Promise<boolean> {
  if (!state) return false
  const { doc, releases } = approve(libraryNow(state), state.history.now, approvedBy.trim(), note.trim())
  try { await saveReleases(releases) } catch { set({ saving: 'failed' }); return false }
  if (!state) return false
  set({ history: commit(state.history, doc), lib: { ...state.lib, releases: [...state.lib.releases, ...releases] }, selected: null })
  return true
}

/** Lets a block, or every block, show the current drawings instead of the released ones. */
export const showCurrentDrawings = (block?: string) => editDoc((d) => followCurrent(d, block))

/** Shows and edits the document in a language, adding it as a translation when it is new. */
export function showLanguage(lang: Lang): void {
  if (!state) return
  if (!state.history.now.languages.includes(lang)) editDoc((d) => ({ ...d, languages: [...d.languages, lang] }))
  set({ lang })
}
