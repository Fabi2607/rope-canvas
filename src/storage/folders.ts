import { DIRS, isProjectFile, type FolderFile } from '../model/folder'

/** Folders that documents are saved in: one on the computer, or the files of one that was chosen or unpacked. */

export interface Folder {
  name: string
  /** The files at the top and in the folders of the format. `modified` changes when a file is written. */
  list(): Promise<(FolderFile & { modified: number | string })[]>
  read(path: string): Promise<Uint8Array>
}
export interface OpenFolder extends Folder {
  /** Throws `FolderChanged` where the place can tell that somebody else wrote the file since it was listed. */
  write(path: string, data: Uint8Array): Promise<void>
  remove(path: string): Promise<void>
}
/** With a message meant for the user. */
export class FolderError extends Error {}
export class FolderChanged extends Error {}

/** How far reading or writing a folder is, in files. */
export type Progress = (what: 'read' | 'write', done: number, of: number) => void

/** Does something with each, a few at a time: a folder on a server answers slowly, but several at once. */
export async function each<T>(all: readonly T[], job: (x: T) => Promise<void>, atOnce = 6): Promise<void> {
  const rest = all.values()
  await Promise.all(Array.from({ length: Math.min(atOnce, all.length) }, async () => { for (const x of rest) await job(x) }))
}

// What Chrome and Edge have, and TypeScript does not know yet.
type Access = { mode: 'read' | 'readwrite' }
type Handle = FileSystemDirectoryHandle & { requestPermission?: (a: Access) => Promise<PermissionState> }
const picker = () => (window as unknown as { showDirectoryPicker?: (o: Access & { id: string }) => Promise<Handle> }).showDirectoryPicker
export const canUseFolders = (): boolean => !!picker()

/** Lets the user choose a folder, or returns null if they do not. */
export async function chooseFolder(mode: Access['mode']): Promise<Handle | null> {
  try { return await picker()!.call(window, { mode, id: 'ropecanvas' }) } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null
    throw new FolderError('The browser does not allow the use of this folder. Choose another one.')
  }
}
/** Asks for the right to write, where the browser wants to be asked again. To be called at once after a click. */
export async function mayWrite(handle: Handle): Promise<boolean> {
  try { return !handle.requestPermission || (await handle.requestPermission({ mode: 'readwrite' })) === 'granted' } catch { return false }
}
export const isEmpty = async (handle: Handle): Promise<boolean> => { for await (const name of handle.keys()) if (!name.startsWith('.')) return false; return true }

const failed = (e: unknown): never => {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'NoModificationAllowedError') throw new FolderError('The browser may not write to this folder.')
  if (name === 'NotFoundError') throw new FolderError('The folder or a file in it is no longer there. It may have been moved or renamed.')
  if (name === 'QuotaExceededError') throw new FolderError('There is no space left for the folder.')
  throw e
}

export function folderAt(handle: Handle): OpenFolder {
  const at = async (path: string, create = false) => {
    const parts = path.split('/'), name = parts.pop()!
    let dir: FileSystemDirectoryHandle = handle
    for (const p of parts) dir = await dir.getDirectoryHandle(p, { create })
    return { dir, name }
  }
  return {
    name: handle.name,
    async list() {
      const out: (FolderFile & { modified: number })[] = []
      const walk = async (dir: FileSystemDirectoryHandle, before: string) => {
        for await (const [name, h] of dir.entries()) {
          if (h.kind === 'file') { const f = await (h as FileSystemFileHandle).getFile(); out.push({ path: before + name, size: f.size, modified: f.lastModified }) }
          else if (!before && (DIRS as readonly string[]).includes(name)) await walk(h as FileSystemDirectoryHandle, `${name}/`)
        }
      }
      try { await walk(handle, '') } catch (e) { failed(e) }
      return out
    },
    async read(path) {
      try { const { dir, name } = await at(path); return new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer()) } catch (e) { return failed(e) }
    },
    async write(path, data) {
      try {
        const { dir, name } = await at(path, true)
        // The browser writes beside the file and puts it in its place once it is complete.
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable()
        try { await w.write(data as Uint8Array<ArrayBuffer>) } catch (e) { await w.abort().catch(() => undefined); throw e }
        await w.close()
      } catch (e) { failed(e) }
    },
    async remove(path) {
      try { const { dir, name } = await at(path); await dir.removeEntry(name) } catch (e) { failed(e) }
    },
  }
}

/** Files with their paths, to read only. The folder of the document may lie within another, as in most zip files. */
export function folderOf(name: string, files: { path: string; size: number; read: () => Promise<Uint8Array> }[]): Folder {
  const plain = files.filter((f) => !/(^|\/)(\.|__MACOSX\/)/.test(f.path))
  const tops = plain.map((f) => f.path).filter((p) => { const parts = p.split('/'); return isProjectFile(parts.at(-1)!) && !(DIRS as readonly string[]).includes(parts.at(-2) ?? '') })
  const top = tops.sort((a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : 1))[0] ?? ''
  const before = top.slice(0, top.lastIndexOf('/') + 1)
  const inside = new Map(plain.filter((f) => f.path.startsWith(before)).map((f) => [f.path.slice(before.length), f]))
  return {
    name: before.split('/').at(-2) ?? name,
    list: async () => [...inside].map(([path, f]) => ({ path, size: f.size, modified: 0 })),
    read: (path) => inside.get(path)!.read(),
  }
}
export const folderOfFiles = (files: File[]): Folder =>
  folderOf('', files.map((f) => ({ path: f.webkitRelativePath || f.name, size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()) })))
export type { Handle }
