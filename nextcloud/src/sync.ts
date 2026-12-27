import { folderOwner, saveInFolder, savedReport, showAgain } from '../../src/document/folders'
import { getDocState, libraryNow } from '../../src/document/store'
import { askInDialog, importVersions, readAll, reportOf } from '../../src/editor/importing'
import { getState } from '../../src/editor/store'
import { bundleOf, type Doc, type Library } from '../../src/model/documents'
import { exported, knownKey, type ImportResult, type Kind } from '../../src/model/exchange'
import { fingerprint, knownIn, parseLibrary, toFile } from '../../src/model/file-format'
import { DIRS, itemsOf } from '../../src/model/folder'
import type { Design } from '../../src/model/types'
import { loadDesign, loadKnown, loadLibrary, saveDesign, saveDoc, saveKnown } from '../../src/storage/db'
import { FolderError } from '../../src/storage/folders'
import type { Client } from './dav'

/**
 * Opens drawings and documents from Nextcloud and saves them there. The copy on this device stays the one that is
 * worked on. A drawing is a file of its own. A document is a folder (docs/folder-format.md), which `saveInFolder` keeps
 * as it does one on the computer; its chapters and drawings are saved in it. What somebody else changed meanwhile is
 * brought together with ours as in any import (src/model/exchange.ts) before anything is written.
 */

/** Where a drawing or document is in Nextcloud, the state (ETag) a drawing's file was last in, and what was there. */
export interface Link { path: string; etag?: string; held: string }
/** What a save writes: the drawing on screen, or the document on screen or the one it is a chapter of. */
export interface Root { of: Kind; id: string; title: string; lib: Library }
/** What to show after opening: a drawing or document, and a drawing in it. */
export interface Shown { of: Kind; id: string; drawing?: string; report?: string }

export const ENDING = '.ropecanvas.json'
export const keyOf = (r: Pick<Root, 'of' | 'id'>) => knownKey(r.of, r.id)
const titleOf = (d: Doc) => Object.values(d.title).find(Boolean) ?? ''
const parent = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/'
const base = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** The links of one person, kept in this browser. */
export function linksOf(user: string) {
  const key = `rope-canvas-nextcloud-${user}`
  const all = (): Record<string, Link> => { try { return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, Link> } catch { return {} } }
  return {
    get: (id: string): Link | undefined => all()[id],
    set: (id: string, link: Link) => localStorage.setItem(key, JSON.stringify({ ...all(), [id]: link })),
    docs: () => new Set(Object.keys(all()).filter((k) => k.startsWith('doc:')).map((k) => k.slice(4))),
  }
}
export type Links = ReturnType<typeof linksOf>

/** What a save would write now, or null for an example that is only looked at. */
export function rootNow(links: Links): Root | null {
  const s = getState(), now = s.history.now, state = getDocState()
  if (!state) return s.viewing ? null : { of: 'design', id: now.id, title: now.title, lib: { designs: [now], docs: [], releases: [], pictures: [] } }
  if (state.viewing) return null
  const stored = libraryNow(state), lib = { ...stored, designs: stored.designs.map((d) => (d.id === now.id && !s.viewing ? now : d)) }
  const id = folderOwner(lib, state.history.now.id, links.docs()) ?? state.history.now.id
  const doc = lib.docs.find((d) => d.id === id)!
  return { of: 'doc', id, title: titleOf(doc), lib: bundleOf(lib, doc) }
}

// Designs and documents are never changed in place, so each needs its fingerprint once.
const prints = new WeakMap<Design | Doc, string>()
const printOf = (x: ReturnType<typeof itemsOf>[number]): string => { const old = prints.get(x.item); if (old) return old; const p = fingerprint(x); prints.set(x.item, p); return p }
/** What is in a file or folder, as text that is equal for equal content. */
export const contentOf = (lib: Library): string => [...itemsOf(lib).map(printOf), ...lib.releases.map((r) => `${r.of} ${r.id} ${r.number}`)].sort().join(',')

/** Stores what the editors hold, so that a comparison sees the last changes too. */
async function flush(): Promise<void> {
  const s = getState(), doc = getDocState()
  if (!s.viewing) await saveDesign(s.history.now)
  if (doc && !doc.viewing) await saveDoc(doc.history.now)
}

// ---------------------------------------------------------------- drawings

async function writeDrawing(dav: Client, links: Links, d: Design, path: string, etag: string | null): Promise<boolean> {
  const known = exported(await loadKnown(), [{ of: 'design', item: d }])
  const now = await dav.write(path, toFile(d, known), etag)
  if (now === null) return false
  // Only now has this state been exchanged.
  await saveKnown(known)
  links.set(knownKey('design', d.id), { path, etag: now, held: contentOf({ designs: [d], docs: [], releases: [], pictures: [] }) })
  return true
}

/**
 * Brings a drawing's file into the library. Where the user keeps both versions, the file's becomes a copy with a file
 * of its own beside it, as ours will take the place of the file. False if the user cancels.
 */
async function takeDrawing(dav: Client, links: Links, path: string, text: string, lib: Library, etag: string): Promise<boolean> {
  await flush()
  const results = await importVersions([{ lib, known: knownIn(text) }], askInDialog)
  if (!results) return false
  const id = lib.designs[0].id, copy = results[0].idOf.get(id)
  if (copy && copy !== id) {
    const d = (await loadDesign(copy))!, stem = path.slice(0, -ENDING.length)
    let n = 1
    while (!(await writeDrawing(dav, links, d, `${stem} (other version${n > 1 ? ` ${n}` : ''})${ENDING}`, null))) if (++n > 50) throw new FolderError('The other version could not be saved: there are too many already.')
  }
  links.set(knownKey('design', id), { path, etag, held: contentOf(lib) })
  return true
}

async function saveDrawing(dav: Client, links: Links, id: string, show: (s: Shown) => Promise<void>): Promise<string | null> {
  let merged = false
  // Again only if somebody saves in the moment between reading and writing.
  for (let turn = 0; turn < 5; turn++) {
    await flush()
    const d = (await loadDesign(id))!, link = links.get(knownKey('design', id))!
    if (await writeDrawing(dav, links, d, link.path, link.etag ?? null)) return merged ? 'Saved in Nextcloud, with what others changed.' : 'Saved in Nextcloud.'
    const file = await dav.read(link.path)
    if (!file) throw new FolderError('The file is no longer where it was in Nextcloud. Open it from where it is now.')
    const text = new TextDecoder().decode(file.data), lib = parseLibrary(text)
    if (lib.designs[0]?.id !== id) throw new FolderError('The file now holds something else.')
    if (!(await takeDrawing(dav, links, link.path, text, lib, file.etag))) return null
    await show({ of: 'design', id })
    merged = true
    // Nothing of ours to add: the file is right as it is.
    if (contentOf({ ...lib, designs: [(await loadDesign(id))!] }) === contentOf(lib)) return 'Somebody else had changed this. It is up to date now.'
  }
  throw new FolderError('Others keep saving this file. Try again in a moment.')
}

// ---------------------------------------------------------------- opening and saving

async function openFolder(dav: Client, links: Links, path: string, inside?: { of: Kind; id: string }): Promise<Shown | null> {
  await flush()
  const { versions, roots, missing, unreadable } = await readAll(dav.folder(path))
  const id = inside?.of === 'doc' && roots.includes(inside.id) ? inside.id : roots[0]
  if (!versions.length) throw new FolderError('There is no RopeCanvas document in this folder.')
  const results = await importVersions(versions, askInDialog)
  if (!results) return null
  links.set(knownKey('doc', id), { path, held: contentOf(versions[0].lib) })
  const gone = missing + unreadable.length
  const report = gone ? `${gone} ${gone === 1 ? 'part of this document is' : 'parts of this document are'} missing or cannot be read.` : news(results)
  return { of: 'doc', id: inside?.of === 'doc' ? inside.id : id, ...(inside?.of === 'design' ? { drawing: inside.id } : {}), report }
}
/** Opening a document for the first time adds all of it, which needs no words. */
const news = (results: ImportResult[]): string | undefined => (results.some((r) => r.counts.updated || r.counts.copied || r.counts.kept) ? reportOf(results) : undefined)

/** Opens a file: a drawing, or a document's folder by one of the files in it. Null if the user cancels. */
export async function openFile(dav: Client, links: Links, path: string): Promise<Shown | null> {
  const file = await dav.read(path)
  if (!file) throw new FolderError('This file is no longer in Nextcloud. It may have been moved or deleted.')
  const text = new TextDecoder().decode(file.data), lib = parseLibrary(text)
  const items = itemsOf(lib), dir = parent(path), only = items.length === 1 ? { of: items[0].of, id: items[0].item.id } : undefined
  if (only?.of === 'doc' && /^(handbook|notice)\.ropecanvas/.test(base(path))) return openFolder(dav, links, dir, only)
  if (only && (DIRS as readonly string[]).includes(base(dir)) && (await dav.folder(parent(dir)).list()).some((f) => /^(handbook|notice)\.ropecanvas/.test(f.path))) return openFolder(dav, links, parent(dir), only)
  if (only?.of === 'design') return (await takeDrawing(dav, links, path, text, lib, file.etag)) ? only : null
  if (!lib.docs.length) throw new FolderError('This file holds no drawing or document.')
  // A whole document in one file, as the app exports it.
  await flush()
  const results = await importVersions([{ lib, known: knownIn(text) }], askInDialog)
  return results && { of: 'doc', id: results[0].idOf.get(lib.docs[0].id) ?? lib.docs[0].id, report: 'This file holds a whole document. When you save it, it gets a folder of its own.' }
}

/** Saves what is on screen where it belongs. Returns what to tell the user, or null if they cancel. */
export async function save(dav: Client, links: Links, show: (s: Shown) => Promise<void>): Promise<string | null> {
  const root = rootNow(links), link = root && links.get(keyOf(root))
  if (!root || !link) throw new FolderError('This is not in Nextcloud yet.')
  return root.of === 'design' ? saveDrawing(dav, links, root.id, show) : saveDocument(dav, links, root.id, link.path)
}

async function saveDocument(dav: Client, links: Links, id: string, path: string): Promise<string | null> {
  const open = getDocState()!, folder = dav.folder(path)
  await flush()
  try {
    const done = await saveInFolder(folder, id, askInDialog)
    if (!done) return null
    const lib = await loadLibrary(), doc = lib.docs.find((d) => d.id === id)!
    links.set(knownKey('doc', id), { path, held: contentOf(bundleOf(lib, doc)) })
    return savedReport(folder.name, done)
  } finally { await showAgain(open.history.now.id, open.lang) }
}

/** Saves what is on screen in a new place: a file for a drawing, a folder for a document. Null if there is one of that name. */
export async function saveAs(dav: Client, links: Links, folder: string, name: string): Promise<string | null> {
  const root = rootNow(links)
  if (!root) throw new FolderError('An example cannot be saved. Edit a copy first.')
  await flush()
  const dir = folder.split('/').map((x) => x.trim()).filter(Boolean).map((x) => `/${x}`).join('')
  if (root.of === 'design') {
    if (dir) await dav.makeFolder(dir)
    return (await writeDrawing(dav, links, root.lib.designs[0], `${dir}/${name}${ENDING}`, null)) ? 'Saved in Nextcloud.' : null
  }
  // One may be left from a save of this document that did not get through.
  if (links.get(knownKey('doc', root.id))?.path !== `${dir}/${name}` && !(await dav.makeFolder(`${dir}/${name}`)) && (await dav.folder(`${dir}/${name}`).list()).length) return null
  // Known before it is saved: a long save that is interrupted goes on there the next time.
  links.set(knownKey('doc', root.id), { path: `${dir}/${name}`, held: '' })
  return saveDocument(dav, links, root.id, `${dir}/${name}`)
}

/** A title as a file name: without the characters that some computers do not allow. */
export const fileName = (title: string): string => title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120) || 'Untitled'
