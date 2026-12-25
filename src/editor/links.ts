import { getDocState } from '../document/store'
import { LANGS, type Lang } from '../model/types'
import { designOf, getState, say, type State } from './store'

/**
 * Links to examples, such as `#example=z-rig&step=2&view=simulation`. They stand behind the `#`, so opening one asks no
 * server for anything and works offline. While an example is looked at, the address is its link.
 */
export interface ExampleLink { id: string; /** Counted from 1. */ step?: number; mode?: State['mode']; lang?: Lang }

const VIEWS: Partial<Record<State['mode'], string>> = { loads: 'simulation', sheet: 'sheet' }

export function toHash({ id, step = 1, mode = 'draw', lang }: ExampleLink): string {
  const q = new URLSearchParams({ example: id })
  if (step > 1) q.set('step', String(step))
  if (VIEWS[mode]) q.set('view', VIEWS[mode])
  if (lang) q.set('lang', lang)
  return `#${q}`
}

/** What a link shows, or null if it is none. Parts that make no sense are left out. */
export function parseHash(hash: string): ExampleLink | null {
  const q = new URLSearchParams(hash.replace(/^#/, '')), id = q.get('example')
  if (!id) return null
  const step = Number(q.get('step')), lang = LANGS.find((l) => l === q.get('lang'))
  const mode = (Object.keys(VIEWS) as State['mode'][]).find((m) => VIEWS[m] === q.get('view'))
  return { id, ...(Number.isInteger(step) && step > 1 && { step }), ...(mode && { mode }), ...(lang && { lang }) }
}

/** The chapter a link to the manual leads to (`#manual=ropes`), empty for its start (`#manual`), or null if it is no such link. */
export const parseManual = (hash: string): string | null => new URLSearchParams(hash.replace(/^#/, '')).get('manual')
const manualHash = (chapter: string) => `#manual${chapter && `=${chapter}`}`

/** The link to the example on screen as it is shown, or null while the user's own work is open. */
export function currentHash(): string | null {
  const doc = getDocState(), s = getState()
  // The manual lies over everything else. Closed, the address is again that of what is below it.
  if (s.manual !== null) return manualHash(s.manual)
  if (doc) return doc.viewing ? toHash({ id: doc.viewing, lang: doc.lang === doc.history.now.languages[0] ? undefined : doc.lang }) : null
  if (!s.viewing) return null
  return toHash({ id: s.viewing, step: designOf(s).steps.findIndex((x) => x.id === s.stepId) + 1, mode: s.mode, lang: s.lang ?? undefined })
}

/** Keeps the address in step with what is shown. It replaces the address, so stepping through leaves no trail behind. */
export function syncAddress(): void {
  const hash = currentHash()
  if (hash ? hash !== location.hash : parseHash(location.hash) || parseManual(location.hash) !== null) history.replaceState(null, '', hash ?? location.pathname + location.search)
}

/** Copies the link to what is shown: an example, or the manual at its chapter. */
export const copyAddress = () => navigator.clipboard.writeText(new URL(currentHash()!, location.href).href)

/** Copies the link to the example on screen. */
export async function copyLink(): Promise<void> {
  try {
    await copyAddress()
    say('Link copied. It opens this example as it is shown now.')
  } catch { say('The link could not be copied. It is in the address bar of the browser.') }
}
