import { DIRS, type FolderFile } from '../../src/model/folder'
import { FolderChanged, FolderError, type OpenFolder } from '../../src/storage/folders'

/** The calls the app makes to the Nextcloud it runs in, and a folder there as the app knows folders. */

export interface Place { user: string; dav: string; token: string; files: string }

/** What the page (app/templates/main.php) says about where it runs. */
export function placeOf(root: HTMLElement): Place {
  const { user = '', dav = '', token = '', files = '' } = root.dataset
  return { user, dav, token, files }
}

const REASONS: Record<number, string> = {
  401: 'Nextcloud no longer knows you. Sign in again in another tab, then try again.',
  403: 'You may not write there. It may be shared with you to read only.',
  404: 'That is no longer in Nextcloud. It may have been moved or deleted.',
  409: 'That folder is not in Nextcloud.',
  423: 'Somebody has locked this file in Nextcloud.',
  507: 'There is no space left in Nextcloud.',
}
const refused = (status: number) => new FolderError(REASONS[status] ?? `Nextcloud answered with error ${status}.`)

/** Apache marks what it sent compressed in the ETag; the file has it without the mark. */
const plain = (etag: string | null): string => etag?.replace(/^W\//, '').replace(/-gzip"$/, '"') ?? ''
const etagOf = (r: Response): string => plain(r.headers.get('oc-etag') ?? r.headers.get('etag'))
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
const PROPS = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/><d:getcontentlength/><d:resourcetype/></d:prop></d:propfind>'

export function client(place: Place) {
  const url = (path: string) => place.dav + path.split('/').map(encodeURIComponent).join('/')
  const ask = async (to: string, init: RequestInit = {}): Promise<Response> => {
    // The header keeps the browser from asking for a password itself when the session has ended.
    try { return await fetch(to, { ...init, cache: 'no-store', headers: { 'X-Requested-With': 'XMLHttpRequest', ...init.headers } }) } catch { throw new FolderError('Nextcloud cannot be reached. Your work is saved on this device.') }
  }
  let token: Promise<string> | null = null
  const newToken = async (): Promise<string> => {
    const r = await ask(place.token)
    if (!r.ok) throw refused(r.status)
    return ((await r.json()) as { token: string }).token
  }
  /** A request that changes or lists something: with the token Nextcloud wants for these, and again where the server was only busy. */
  const send = async (path: string, init: RequestInit): Promise<Response> => {
    for (let turn = 0; ; turn++) {
      const mine = token ??= newToken()
      let requesttoken: string
      try { requesttoken = await mine } catch (e) { token = null; throw e }
      const r = await ask(url(path), { ...init, headers: { ...init.headers, requesttoken } })
      // The token may have run out; a new one tells whether the session has, too.
      if (r.status === 401 && turn === 0) { if (token === mine) token = null; continue }
      if ([423, 502, 503].includes(r.status) && turn < 4) { await pause(300 * 2 ** turn); continue }
      return r
    }
  }

  const read = async (path: string): Promise<{ data: Uint8Array; etag: string } | null> => {
    const r = await ask(url(path))
    if (r.status === 404) return null
    if (!r.ok) throw refused(r.status)
    return { data: new Uint8Array(await r.arrayBuffer()), etag: etagOf(r) }
  }
  /** Writes the file if it is still in the state `etag`, or if there is none yet (null). Returns its new state, or null if that was not so. */
  const write = async (path: string, data: Uint8Array | string, etag: string | null): Promise<string | null> => {
    const r = await send(path, { method: 'PUT', body: data as BodyInit, headers: etag === null ? { 'If-None-Match': '*' } : { 'If-Match': etag } })
    if (r.status === 412) return null
    if (!r.ok) throw refused(r.status)
    const now = etagOf(r)
    if (!now) throw new FolderError('Nextcloud did not say which state the file is in now.')
    return now
  }
  /** Creates a folder and those it lies in, where they are missing. False if it was there already. */
  const makeFolder = async (path: string): Promise<boolean> => {
    const parts = path.split('/').filter(Boolean)
    let made = false
    for (let i = 1; i <= parts.length; i++) {
      const r = await send(`/${parts.slice(0, i).join('/')}`, { method: 'MKCOL' })
      // 405: it is there already.
      if (!r.ok && r.status !== 405) throw refused(r.status)
      made = r.ok
    }
    return made
  }
  /** The files in a folder with their states, and the names of the folders in it. */
  const list = async (path: string): Promise<{ files: { name: string; size: number; etag: string }[]; folders: string[] }> => {
    const r = await send(path, { method: 'PROPFIND', body: PROPS, headers: { Depth: '1', 'Content-Type': 'application/xml' } })
    if (!r.ok) throw refused(r.status)
    const files: { name: string; size: number; etag: string }[] = [], folders: string[] = []
    // The first answer is the folder itself.
    for (const x of [...new DOMParser().parseFromString(await r.text(), 'application/xml').getElementsByTagNameNS('DAV:', 'response')].slice(1)) {
      const of = (tag: string) => x.getElementsByTagNameNS('DAV:', tag)[0]
      const name = decodeURIComponent((of('href')?.textContent ?? '').replace(/\/$/, '').split('/').pop()!)
      if (of('collection')) folders.push(name)
      else files.push({ name, size: Number(of('getcontentlength')?.textContent ?? 0), etag: plain(of('getetag')?.textContent ?? null) })
    }
    return { files, folders }
  }

  // Project files that were read or written, by their state: saving a handbook looks at every chapter, and only a few change.
  const seen = new Map<string, { etag: string; data: Uint8Array }>()
  /** A folder in Nextcloud. It writes a file only in the state it was last listed in. */
  const folder = (path: string): OpenFolder => {
    const states = new Map<string, string>(), there = new Set<string>()
    const full = (p: string) => `${path === '/' ? '' : path}/${p}`
    return {
      name: path.split('/').pop()!,
      async list() {
        states.clear(); there.clear()
        const out: (FolderFile & { modified: string })[] = []
        const take = (before: string, files: { name: string; size: number; etag: string }[]) => {
          for (const f of files) { states.set(before + f.name, f.etag); out.push({ path: before + f.name, size: f.size, modified: f.etag }) }
        }
        const top = await list(path)
        take('', top.files)
        await Promise.all(DIRS.filter((d) => top.folders.includes(d)).map(async (d) => { there.add(d); take(`${d}/`, (await list(full(d))).files) }))
        return out
      },
      async read(p) {
        const old = seen.get(full(p))
        if (old && old.etag === states.get(p)) return old.data
        const f = await read(full(p))
        if (!f) throw refused(404)
        if (p.endsWith('.json')) seen.set(full(p), f)
        return f.data
      },
      async write(p, data) {
        const dir = p.slice(0, Math.max(0, p.lastIndexOf('/')))
        if (dir && !there.has(dir)) { await makeFolder(full(dir)); there.add(dir) }
        const etag = await write(full(p), data, states.get(p) ?? null)
        if (etag === null) throw new FolderChanged()
        states.set(p, etag)
        if (p.endsWith('.json')) seen.set(full(p), { etag, data })
      },
      async remove(p) {
        const r = await send(full(p), { method: 'DELETE', headers: { 'If-Match': states.get(p) ?? '*' } })
        if (r.status === 412) throw new FolderChanged()
        if (!r.ok && r.status !== 404) throw refused(r.status)
        states.delete(p)
      },
    }
  }
  return { read, write, makeFolder, folder }
}
export type Client = ReturnType<typeof client>
