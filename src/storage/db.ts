import { upgrade } from '../model/file-format'
import type { Design } from '../model/types'

/** Local storage for designs and their earlier versions. Nothing leaves the device. */

export interface Version { key: number; designId: string; saved: number; design: Design }
const KEEP_VERSIONS = 20

let opening: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('rope-canvas-studio', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('designs', { keyPath: 'id' })
      req.result.createObjectStore('versions', { keyPath: 'key', autoIncrement: true }).createIndex('designId', 'designId')
    }
    req.onsuccess = () => resolve(req.result)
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
