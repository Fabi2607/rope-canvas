import { bundleOf, docRefs, type Doc, type Library } from '../model/documents'
import type { Lang } from '../model/types'
import { exported } from '../model/exchange'
import { itemsOf, newFolder, partsOf, slug, type Part } from '../model/folder'
import { importVersions, readAll, type Ask } from '../editor/importing'
import { loadKnown, loadLibrary, saveKnown } from '../storage/db'
import { FolderChanged, FolderError, each, folderAt, isEmpty, type Handle, type OpenFolder, type Progress } from '../storage/folders'
import { zip } from '../storage/zip'
import { getDocState, openDoc, refreshLibrary, showLanguage } from './store'

/** A document as a zip file with its folder in it. */
export async function zipOf(lib: Library, root: Doc, title: string): Promise<Blob> {
  const parts = newFolder(lib, root, await loadKnown().catch(() => ({})))
  const file = zip(parts.map((p) => ({ path: `${slug(title)}/${p.path}`, data: p.content() })))
  // Where storage fails, the file says all the same which states were exchanged.
  try { await saveKnown(exported(await loadKnown(), itemsOf(bundleOf(lib, root)))) } catch { /* as with a project file */ }
  return file
}

export interface FolderSaved { written: number; brought: number; copies: number; /** Files of parts that the document no longer uses. */ removed: number }

/**
 * Saves a document in a folder, as it is stored on this device. What others changed there is brought in first, and
 * then only what differs is written. Files of what the document no longer uses are removed. Null if the user cancels.
 */
export async function saveInFolder(folder: OpenFolder, id: string, ask: Ask, progress?: Progress): Promise<FolderSaved | null> {
  const done: FolderSaved = { written: 0, brought: 0, copies: 0, removed: 0 }
  // Again only if a file changes between reading and writing, as when a sync client is at work.
  for (let turn = 0; turn < 4; turn++) {
    const read = await readAll(folder, progress)
    // A part that cannot be read may be one that somebody else changed: writing over it would lose that.
    if (read.unreadable.length) throw new FolderError(`“${read.unreadable[0].path}” in the folder cannot be read. ${read.unreadable[0].reason} If the folder is still syncing, try again when it is done.`)
    if (read.roots.length && !read.roots.includes(id)) throw new FolderError('This folder holds another document. Choose another folder.')
    if (read.versions.length) {
      const results = await importVersions(read.versions, ask)
      if (!results) return null
      done.brought += results.reduce((n, r) => n + r.counts.added + r.counts.updated + r.counts.copied, 0)
    }
    const lib = await loadLibrary(), root = lib.docs.find((d) => d.id === id)
    if (!root) throw new FolderError('This document is no longer stored on this device.')
    const known = exported(await loadKnown(), itemsOf(bundleOf(lib, root)))
    const sizes = new Map(read.files.map((f) => [f.path, f.size]))
    const all = partsOf(lib, root, known, read.paths), parts = all.filter((p) => {
      if (p.print) return read.prints.get(p.key) !== p.print
      // Releases and pictures never change; a picture of another size has arrived only in part.
      return !read.paths.has(p.key) || (p.size !== undefined && sizes.get(p.path) !== p.size)
    })
    const mark = (files: typeof read.files) => files.map((f) => `${f.path} ${f.size} ${f.modified}`).sort().join('\n')
    if (mark(await folder.list()) !== mark(read.files)) continue
    try {
      // Nothing refers to a picture before the documents are written, so those may go in any order.
      let written = 0
      const write = async (p: Part) => { await folder.write(p.path, p.content()); done.written++; progress?.('write', ++written, parts.length) }
      await each(parts.filter((p) => p.size !== undefined), write, 4)
      for (const p of parts) if (p.size === undefined) await write(p)
      // Their content is here now, and in the folder where it was kept.
      for (const path of read.copies) { await folder.remove(path); done.copies++ }
      // What the document in the folder used until now, and no longer does. All of it was brought in above, so it is
      // still here. What it never used stays: somebody may be about to save a chapter that they have just added.
      const keep = new Set(all.map((p) => p.key))
      for (const key of read.used) {
        const path = read.paths.get(key)
        if (path && !keep.has(key)) { await folder.remove(path); done.removed++ }
      }
    } catch (e) { if (e instanceof FolderChanged) continue; throw e }
    await saveKnown(known)
    return done
  }
  throw new FolderError('The folder keeps changing. Wait until it has been synced, then try again.')
}

/** The folder to save in after the user chose one: that one if it is empty or holds the document already, or else a new one in it. */
export async function placeIn(chosen: Handle, id: string, title: string): Promise<Handle> {
  if (await isEmpty(chosen)) return chosen
  if ((await readAll(folderAt(chosen))).roots.includes(id)) return chosen
  try { return await chosen.getDirectoryHandle(slug(title), { create: true }) } catch { throw new FolderError('No folder could be created there. Choose another one.') }
}

/** The document whose folder this one is saved in: itself, or a handbook that it is a chapter of. */
export function folderOwner(lib: Library, id: string, linked: ReadonlySet<string>): string | null {
  if (linked.has(id)) return id
  const over = new Set<string>()
  const up = (x: string): string | null => {
    for (const d of lib.docs) if (!over.has(d.id) && docRefs(d).some((r) => r.doc === x)) {
      over.add(d.id)
      const found = linked.has(d.id) ? d.id : up(d.id)
      if (found) return found
    }
    return null
  }
  return up(id)
}

/** Shows the document again with what was brought in. An import closes a document that it replaces. */
export async function showAgain(id: string, lang: Lang): Promise<void> {
  const lib = await loadLibrary(), open = getDocState(), rest = { ...lib, docs: lib.docs.filter((d) => d.id !== id) }
  if (open) { if (open.history.now.id === id) refreshLibrary(rest); return }
  const d = lib.docs.find((x) => x.id === id)
  if (!d) return
  openDoc(d, rest)
  if (d.languages.includes(lang)) showLanguage(lang)
}

/** What to show while a folder is read and written. */
export const progressText = (...[what, done, of]: Parameters<Progress>): string => `${what === 'read' ? 'Reading' : 'Writing'} ${done} of ${of} files…`

export function savedReport(name: string, { written, brought, copies, removed }: FolderSaved): string {
  const did = [
    written && `${written} ${written === 1 ? 'file' : 'files'} written`, brought && `${brought} ${brought === 1 ? 'change' : 'changes'} of others brought in`,
    copies && `${copies} ${copies === 1 ? 'second version' : 'second versions'} cleared up`,
    removed && `${removed} unused ${removed === 1 ? 'file' : 'files'} removed`,
  ].filter(Boolean)
  return did.length ? `Saved in the folder “${name}”: ${did.join(', ')}.` : `The folder “${name}” is up to date.`
}
