import type { Doc, Library, Picture, Release } from '../model/documents'
import type { Pack } from '../model/packs'
import { upgrade, type Known } from '../model/file-format'
import { exported, type ImportResult } from '../model/exchange'
import type { Design } from '../model/types'

/** Local storage for designs and their earlier versions, documents, releases of both, and pictures. Nothing leaves the device. */

export interface Version { key: number; designId: string; saved: number; design: Design }
const KEEP_VERSIONS = 20

let opening: Promise<IDBDatabase> | null = null
const USUAL = 'rope-canvas-studio'
let name = USUAL

/** Another database, chosen before anything is read: where one address serves several people, each has their own. */
export const nameDatabase = (n: string): void => { name = n; opening = null }
/** The key for something small in the browser's other storage, which that person has to themselves as well. */
export const ownKey = (key: string): string => (name === USUAL ? key : `${name}-${key}`)

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 6)
    req.onupgradeneeded = (e) => {
      const db = req.result
      if (e.oldVersion < 1) {
        db.createObjectStore('designs', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'key', autoIncrement: true }).createIndex('designId', 'designId')
      }
      if (e.oldVersion < 2) {
        db.createObjectStore('documents', { keyPath: 'id' })
        db.createObjectStore('releases', { keyPath: ['of', 'id', 'number'] }).createIndex('item', ['of', 'id'])
      }
      if (e.oldVersion < 3) db.createObjectStore('packs', { keyPath: 'id' })
      if (e.oldVersion < 4) db.createObjectStore('pictures', { keyPath: 'id' })
      // The states each design and document was exchanged in, apart from them: the editors save those as they are.
      if (e.oldVersion < 5) db.createObjectStore('exchange', { keyPath: 'key' })
      // The folders on this computer that documents are saved in.
      if (e.oldVersion < 6) db.createObjectStore('folders', { keyPath: 'id' })
    }
    req.onsuccess = () => {
      // A newer version of the app in another tab needs to upgrade: step aside, and open again when next needed.
      req.result.onversionchange = () => { req.result.close(); opening = null }
      resolve(req.result)
    }
    req.onerror = () => reject(req.error)
  }).catch((e) => { opening = null; throw e })
  return opening
}

const result = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})
const finished = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => {
  tx.oncomplete = () => resolve()
  tx.onerror = tx.onabort = () => reject(tx.error)
})

export async function saveDesign(design: Design): Promise<void> {
  const tx = (await open()).transaction('designs', 'readwrite')
  tx.objectStore('designs').put(design)
  await finished(tx)
}

export async function loadDesign(id: string): Promise<Design | undefined> {
  const d: Design | undefined = await result((await open()).transaction('designs').objectStore('designs').get(id))
  return d && upgrade(d)
}

/** Most recently changed first. */
export async function listDesigns(): Promise<Design[]> {
  const all: Design[] = await result((await open()).transaction('designs').objectStore('designs').getAll())
  return all.map(upgrade).sort((a, b) => b.updated - a.updated)
}

export async function deleteDesign(id: string): Promise<void> {
  const tx = (await open()).transaction(['designs', 'versions'], 'readwrite')
  tx.objectStore('designs').delete(id)
  const versions = tx.objectStore('versions')
  for (const key of await result(versions.index('designId').getAllKeys(id))) versions.delete(key)
  await finished(tx)
}

/** Stores a restorable version, skipping it when nothing changed since the last one. */
export async function saveVersion(design: Design): Promise<void> {
  const tx = (await open()).transaction('versions', 'readwrite')
  const store = tx.objectStore('versions')
  const all: Version[] = await result(store.index('designId').getAll(design.id))
  if (all[all.length - 1]?.design.updated !== design.updated) {
    store.add({ designId: design.id, saved: Date.now(), design })
    for (const old of all.slice(0, Math.max(0, all.length + 1 - KEEP_VERSIONS))) store.delete(old.key)
  }
  await finished(tx)
}

export async function listVersions(designId: string): Promise<Version[]> {
  const all: Version[] = await result((await open()).transaction('versions').objectStore('versions').index('designId').getAll(designId))
  return all.reverse().map((v) => ({ ...v, design: upgrade(v.design) }))
}

export async function saveDoc(doc: Doc): Promise<void> {
  const tx = (await open()).transaction('documents', 'readwrite')
  tx.objectStore('documents').put(doc)
  await finished(tx)
}
export async function loadDoc(id: string): Promise<Doc | undefined> {
  return result((await open()).transaction('documents').objectStore('documents').get(id))
}
/** Most recently changed first. */
export async function listDocs(): Promise<Doc[]> {
  const all: Doc[] = await result((await open()).transaction('documents').objectStore('documents').getAll())
  return all.sort((a, b) => b.updated - a.updated)
}
/** Deletes a document. Its releases stay: handbooks may be pinned to them. */
export async function deleteDoc(id: string): Promise<void> {
  const tx = (await open()).transaction(['documents', 'folders'], 'readwrite')
  tx.objectStore('documents').delete(id)
  tx.objectStore('folders').delete(id)
  await finished(tx)
}

/** Releases are never changed once made; one with the same number is kept as it is. */
export async function saveReleases(releases: Release[]): Promise<void> {
  const tx = (await open()).transaction('releases', 'readwrite')
  const store = tx.objectStore('releases')
  for (const r of releases) store.add(r).onerror = (e) => { e.preventDefault(); e.stopPropagation() }
  await finished(tx)
}
export async function listReleases(of?: Release['of'], id?: string): Promise<Release[]> {
  const store = (await open()).transaction('releases').objectStore('releases')
  const all: Release[] = await result(of && id ? store.index('item').getAll([of, id]) : store.getAll())
  return all.map((r) => (r.of === 'design' ? { ...r, design: upgrade(r.design) } : r)).sort((a, b) => a.number - b.number)
}

/** Everything stored, for documents to look up what they use. */
export async function loadLibrary(): Promise<Library> {
  const [designs, docs, releases, pictures] = await Promise.all([listDesigns(), listDocs(), listReleases(), listPictures()])
  return { designs, docs, releases, pictures }
}

/**
 * Stores a bundle read from a file. A design or document already here is replaced only by a newer copy, so opening an
 * old file never loses edits. Releases are added; ones already here stay as they are.
 */
export async function importLibrary(lib: Library): Promise<void> {
  const [designs, docs] = await Promise.all([listDesigns(), listDocs()])
  const newer = <T extends { id: string; updated: number }>(here: T[], item: T) => {
    const old = here.find((h) => h.id === item.id)
    return !old || old.updated < item.updated
  }
  const tx = (await open()).transaction(['designs', 'documents', 'pictures'], 'readwrite')
  for (const d of lib.designs) if (newer(designs, d)) tx.objectStore('designs').put(d)
  for (const d of lib.docs) if (newer(docs, d)) tx.objectStore('documents').put(d)
  // Named by their content, pictures never change: one already here is the same picture.
  for (const p of lib.pictures) tx.objectStore('pictures').put(p)
  await finished(tx)
  await saveReleases(lib.releases)
}

/** The states designs and documents were exchanged in (see model/exchange.ts), by `design:<id>` or `doc:<id>`. */
export async function loadKnown(): Promise<Known> {
  const all: { key: string; known: string[] }[] = await result((await open()).transaction('exchange').objectStore('exchange').getAll())
  return Object.fromEntries(all.map((x) => [x.key, x.known]))
}
export async function saveKnown(known: Known): Promise<void> {
  const tx = (await open()).transaction('exchange', 'readwrite')
  for (const [key, list] of Object.entries(known)) tx.objectStore('exchange').put({ key, known: list })
  await finished(tx)
}

/**
 * Marks designs and documents as exported in their state now, and returns what the file should say about them. When
 * storage fails, the file still says it; this side then asks, not updates, when the file comes back.
 */
export async function markExported(items: Parameters<typeof exported>[1]): Promise<Known> {
  let known: Known
  try { known = exported(await loadKnown(), items) } catch { known = exported({}, items) }
  try { await saveKnown(known) } catch { /* the file carries it all the same */ }
  return known
}

/** Stores an import as `resolveImport` made it, in one go: designs, documents, pictures and their known states. */
export async function storeImport(r: ImportResult): Promise<void> {
  const tx = (await open()).transaction(['designs', 'documents', 'pictures', 'exchange'], 'readwrite')
  for (const d of r.designs) tx.objectStore('designs').put(d)
  for (const d of r.docs) tx.objectStore('documents').put(d)
  for (const p of r.pictures) tx.objectStore('pictures').put(p)
  for (const [key, list] of Object.entries(r.known)) tx.objectStore('exchange').put({ key, known: list })
  await finished(tx)
  await saveReleases(r.releases)
}

/** The folder a document was last saved in or opened from, by the document's id. The browser may ask before it is used again. */
export interface FolderLink { id: string; handle: FileSystemDirectoryHandle }
export const listFolderLinks = async (): Promise<FolderLink[]> => result((await open()).transaction('folders').objectStore('folders').getAll())
export async function saveFolderLink(link: FolderLink): Promise<void> {
  const tx = (await open()).transaction('folders', 'readwrite')
  tx.objectStore('folders').put(link)
  await finished(tx)
}

/** Pictures that documents show. They are kept when a document is deleted: another document or a release may show them. */
export async function listPictures(): Promise<Picture[]> {
  return result((await open()).transaction('pictures').objectStore('pictures').getAll())
}
export async function savePicture(p: Picture): Promise<void> {
  const tx = (await open()).transaction('pictures', 'readwrite')
  tx.objectStore('pictures').put(p)
  await finished(tx)
}

/** Content packs imported on this device, checked again when read (see `parsePack`). */
export async function listPacks(): Promise<Pack[]> {
  return result((await open()).transaction('packs').objectStore('packs').getAll())
}
export async function savePack(p: Pack): Promise<void> {
  const tx = (await open()).transaction('packs', 'readwrite')
  tx.objectStore('packs').put(p)
  await finished(tx)
}
export async function deletePack(id: string): Promise<void> {
  const tx = (await open()).transaction('packs', 'readwrite')
  tx.objectStore('packs').delete(id)
  await finished(tx)
}
