/** The four calls the app makes to the Nextcloud it runs in: read, write, create a folder, and the token that writing needs. */

export interface Place { user: string; dav: string; token: string; files: string }

/** What the page (app/templates/main.php) says about where it runs. */
export function placeOf(root: HTMLElement): Place {
  const { user = '', dav = '', token = '', files = '' } = root.dataset
  return { user, dav, token, files }
}

/** With a message meant for the user. */
export class DavError extends Error {}

const REASONS: Record<number, string> = {
  401: 'Nextcloud no longer knows you. Sign in again in another tab, then try again.',
  403: 'You may not write there. The file may be shared with you to read only.',
  404: 'That folder is not in Nextcloud.',
  409: 'That folder is not in Nextcloud.',
  423: 'Somebody has locked this file in Nextcloud.',
  507: 'There is no space left in Nextcloud.',
}
const refused = (status: number) => new DavError(REASONS[status] ?? `Nextcloud answered with error ${status}.`)

/** Apache marks what it sent compressed in the ETag; the file has it without the mark. */
const etagOf = (r: Response): string | null => (r.headers.get('oc-etag') ?? r.headers.get('etag'))?.replace(/^W\//, '').replace(/-gzip"$/, '"') ?? null

export function client(place: Place) {
  const url = (path: string) => place.dav + path.split('/').map(encodeURIComponent).join('/')
  const ask = async (to: string, init: RequestInit = {}): Promise<Response> => {
    // The header keeps the browser from asking for a password itself when the session has ended.
    try { return await fetch(to, { ...init, cache: 'no-store', headers: { 'X-Requested-With': 'XMLHttpRequest', ...init.headers } }) } catch { throw new DavError('Nextcloud cannot be reached. Your work is saved on this device.') }
  }
  const token = async (): Promise<string> => {
    const r = await ask(place.token)
    if (!r.ok) throw refused(r.status)
    return ((await r.json()) as { token: string }).token
  }
  return {
    /** The file and the state it is in, or null if there is none. */
    async read(path: string): Promise<{ text: string; etag: string } | null> {
      const r = await ask(url(path))
      if (r.status === 404) return null
      if (!r.ok) throw refused(r.status)
      return { text: await r.text(), etag: etagOf(r) ?? '' }
    },
    /** Writes the file if it is still in the state `etag`, or if there is none yet (null). Returns its new state, or null if that was not so. */
    async write(path: string, text: string, etag: string | null): Promise<string | null> {
      const r = await ask(url(path), {
        method: 'PUT', body: text,
        headers: { 'Content-Type': 'application/json', requesttoken: await token(), ...(etag === null ? { 'If-None-Match': '*' } : { 'If-Match': etag }) },
      })
      if (r.status === 412) return null
      if (!r.ok) throw refused(r.status)
      const now = etagOf(r)
      if (!now) throw new DavError('Nextcloud did not say which state the file is in now.')
      return now
    },
    /** Creates a folder and those it lies in, where they are missing. */
    async folder(path: string): Promise<void> {
      const parts = path.split('/').filter(Boolean)
      for (let i = 1; i <= parts.length; i++) {
        const r = await ask(url(`/${parts.slice(0, i).join('/')}`), { method: 'MKCOL', headers: { requesttoken: await token() } })
        // 405: it is there already.
        if (!r.ok && r.status !== 405) throw refused(r.status)
      }
    },
  }
}
export type Client = ReturnType<typeof client>
