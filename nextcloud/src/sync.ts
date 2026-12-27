import { getDocState, libraryNow } from '../../src/document/store'
import { getState } from '../../src/editor/store'
import { storePlan } from '../../src/editor/importing'
import { bundleOf, type Doc, type Library } from '../../src/model/documents'
import { exported, knownKey, planImport, type Choice, type ImportPlan, type Kind } from '../../src/model/exchange'
import { fingerprint, knownIn, parseLibrary, toBundle, toFile } from '../../src/model/file-format'
import type { Design } from '../../src/model/types'
import { loadKnown, loadLibrary, saveDesign, saveDoc, saveKnown } from '../../src/storage/db'
import { DavError, type Client } from './dav'

/**
 * Opens project files from Nextcloud and saves them there. The copy on this device stays the one that is worked on. A
 * file is written only while it is in the state it was last read or written in (its ETag). If somebody else saved
 * meanwhile, theirs is brought together with ours as in any import (src/model/exchange.ts) before it is written.
 */

/** Which file a design or document is, the state (ETag) the file was in when last read or written, and what it held. */
export interface Link { path: string; etag: string; held: string }
/** The design or document on screen, with everything its file holds. */
export interface Root { of: Kind; id: string; title: string; lib: Library }
/** Asks what to do with what was changed on both sides; null if the user cancels. */
export type Ask = (plan: ImportPlan) => Promise<Record<string, Choice> | null>

export const ENDING = '.ropecanvas.json'
export const keyOf = (r: Pick<Root, 'of' | 'id'>) => knownKey(r.of, r.id)

const designOnly = (d: Design): Library => ({ designs: [d], docs: [], releases: [], pictures: [] })
const docRoot = (lib: Library, doc: Doc): Root => ({ of: 'doc', id: doc.id, title: Object.values(doc.title).find(Boolean) ?? '', lib: bundleOf(lib, doc) })

/** What is on screen, or null for an example that is only looked at. While drawing for a document, that is the document. */
export function rootNow(): Root | null {
  const s = getState(), now = s.history.now, doc = getDocState()
  if (doc) {
    if (doc.viewing) return null
    const lib = libraryNow(doc)
    return docRoot({ ...lib, designs: lib.designs.map((d) => (d.id === now.id && !s.viewing ? now : d)) }, doc.history.now)
  }
  return s.viewing ? null : { of: 'design', id: now.id, title: now.title, lib: designOnly(now) }
}

const itemsOf = (lib: Library) => [...lib.designs.map((item) => ({ of: 'design' as const, item })), ...lib.docs.map((item) => ({ of: 'doc' as const, item }))]
/** What a file with this holds, as text that is equal for equal content. */
export const contentOf = (lib: Library): string => [...itemsOf(lib).map(fingerprint), ...lib.releases.map((r) => `${r.of} ${r.id} ${r.number}`)].sort().join(',')

/** The links of one person's files, kept in this browser. */
export function linksOf(user: string) {
  const key = `rope-canvas-nextcloud-${user}`
  const all = (): Record<string, Link> => { try { return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, Link> } catch { return {} } }
  return {
    get: (id: string): Link | undefined => all()[id],
    set: (id: string, link: Link) => localStorage.setItem(key, JSON.stringify({ ...all(), [id]: link })),
  }
}
export type Links = ReturnType<typeof linksOf>

/** Stores what the editors hold, so that a comparison sees the last changes too. */
async function flush(): Promise<void> {
  const s = getState(), doc = getDocState()
  if (!s.viewing) await saveDesign(s.history.now)
  if (doc && !doc.viewing) await saveDoc(doc.history.now)
}

async function write(dav: Client, links: Links, root: Root, path: string, etag: string | null): Promise<boolean> {
  const known = exported(await loadKnown(), itemsOf(root.lib))
  const now = await dav.write(path, root.of === 'design' ? toFile(root.lib.designs[0], known) : toBundle(root.lib, known), etag)
  if (now === null) return false
  // Only now have these states been exchanged.
  await saveKnown(known)
  links.set(keyOf(root), { path, etag: now, held: contentOf(root.lib) })
  return true
}

/** Writes a new file, with a number after its name where that is taken. */
async function writeBeside(dav: Client, links: Links, root: Root, path: string): Promise<void> {
  const stem = path.slice(0, -ENDING.length)
  for (let n = 1; n < 100; n++) if (await write(dav, links, root, `${stem} (${n === 1 ? 'other version' : `other version ${n}`})${ENDING}`, null)) return
  throw new DavError('The other version could not be saved: there are too many already.')
}

/**
 * Brings a file into the library on this device. Where the user keeps both versions, the file's becomes a copy with a
 * file of its own beside it, as ours will take the place of the file. Null if the user cancels.
 */
async function merge(dav: Client, links: Links, path: string, text: string, ask: Ask): Promise<{ of: Kind; id: string; held: string } | null> {
  const file = parseLibrary(text)
  const first = file.docs[0] ?? file.designs[0]
  if (!first) throw new DavError('This file holds no drawing or document.')
  await flush()
  const plan = planImport(await loadLibrary(), await loadKnown(), file, knownIn(text))
  const choices = plan.items.some((x) => x.action === 'conflict') ? await ask(plan) : {}
  if (!choices) return null
  const r = await storePlan(plan, choices)
  const copied = new Set([...r.idOf].filter(([was, is]) => was !== is).map(([, is]) => is))
  if (copied.size) {
    const lib = await loadLibrary()
    const docs = lib.docs.filter((d) => copied.has(d.id)).map((d) => docRoot(lib, d))
    // A copied drawing that a copied document shows is in the file of that one.
    const within = new Set(docs.flatMap((d) => [...d.lib.designs, ...d.lib.docs.filter((x) => x.id !== d.id)].map((x) => x.id)))
    const designs = lib.designs.filter((d) => copied.has(d.id) && !within.has(d.id)).map((d): Root => ({ of: 'design', id: d.id, title: d.title, lib: designOnly(d) }))
    for (const c of [...docs.filter((d) => !within.has(d.id)), ...designs]) await writeBeside(dav, links, c, path)
  }
  return { of: file.docs.length ? 'doc' : 'design', id: first.id, held: contentOf(file) }
}

/** Opens a file. Returns which design or document it is, or null if the user cancels. */
export async function openFile(dav: Client, links: Links, path: string, ask: Ask): Promise<{ of: Kind; id: string } | null> {
  const file = await dav.read(path)
  if (!file) throw new DavError('This file is no longer in Nextcloud. It may have been moved or deleted.')
  const got = await merge(dav, links, path, file.text, ask)
  if (got) links.set(keyOf(got), { path, etag: file.etag, held: got.held })
  return got
}

export type Saved = 'saved' | 'merged' | 'cancelled'

/** Saves what is on screen in its file. `reopen` shows it anew after changes of others were brought in. */
export async function saveFile(dav: Client, links: Links, ask: Ask, reopen: (r: { of: Kind; id: string }) => Promise<void>): Promise<Saved> {
  let merged = false
  // Again only if somebody saves in the moment between reading and writing.
  for (let i = 0; i < 5; i++) {
    const root = rootNow()
    const link = root && links.get(keyOf(root))
    if (!root || !link) throw new DavError('This has no file in Nextcloud yet.')
    if (await write(dav, links, root, link.path, link.etag)) return merged ? 'merged' : 'saved'
    const file = await dav.read(link.path)
    if (!file) throw new DavError('The file is no longer where it was in Nextcloud. Save it as a new one, or open it from where it is now.')
    const got = await merge(dav, links, link.path, file.text, ask)
    if (!got) return 'cancelled'
    if (keyOf(got) !== keyOf(root)) throw new DavError('The file now holds something else. Save yours as a new one.')
    links.set(keyOf(root), { path: link.path, etag: file.etag, held: got.held })
    await reopen(root)
    merged = true
    const now = rootNow()
    // Nothing of ours to add: the file is right as it is.
    if (now && contentOf(now.lib) === got.held) return 'merged'
  }
  throw new DavError('Others keep saving this file. Try again in a moment.')
}

/** Saves what is on screen as a new file. False if there is one of that name. */
export async function saveAs(dav: Client, links: Links, folder: string, name: string): Promise<boolean> {
  const root = rootNow()
  if (!root) throw new DavError('An example cannot be saved. Edit a copy first.')
  await flush()
  const dir = `/${folder.split('/').map((x) => x.trim()).filter(Boolean).join('/')}`
  if (dir !== '/') await dav.folder(dir)
  return write(dav, links, root, `${dir === '/' ? '' : dir}/${name}${ENDING}`, null)
}

/** A title as a file name: without the characters that some computers do not allow. */
export const fileName = (title: string): string => title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120) || 'Untitled'
