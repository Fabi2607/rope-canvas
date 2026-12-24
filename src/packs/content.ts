import { PackError, parsePack, toPackFile, withLogo, type Pack, type PackStyle } from '../model/packs'
import { deletePack, listPacks, savePack } from '../storage/db'
import { installPacks, useInstalledPacks } from './install'
import { LOCAL_PACKS } from './local'

/**
 * Content packs on this device: those built into this build (none in the public one), then those imported, which are
 * stored and replace a built-in pack with the same id. Every stored pack is checked again whenever it is read.
 * A pack may be turned off: it stays on this device, but nothing of it is installed.
 */
const BUILT_IN: Pack[] = LOCAL_PACKS.flatMap((text) => {
  // A local pack that fails the checks is left out rather than stopping the app.
  try { return [parsePack(text)] } catch (e) { console.error(e); return [] }
})
let stored: Pack[] = []

/** The ids of the packs turned off. Kept apart from the packs, where it can be read before the first drawing. */
const OFF = 'rope-canvas-packs-off'
function readOff(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(OFF) ?? '[]')
    return new Set(Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [])
  } catch { return new Set() }
}
let off = new Set<string>()
export const isOn = (id: string) => !off.has(id)

/** Every pack on this device, turned off or not. */
export const allPacks = (): Pack[] => [...new Map([...BUILT_IN, ...stored].map((p) => [p.id, p])).values()]
const install = () => installPacks(allPacks().filter((p) => isOn(p.id)))

function note(id: string, on: boolean): void {
  off = new Set(off)
  if (on) off.delete(id)
  else off.add(id)
  // Without storage it holds until the app is closed.
  try { localStorage.setItem(OFF, JSON.stringify([...off])) } catch { /* nothing to do */ }
}
/** Turns a pack on or off. */
export function turnPack(id: string, on: boolean): void {
  note(id, on)
  install()
}

export const isBuiltIn = (id: string) => BUILT_IN.some((p) => p.id === id)
export const isStored = (id: string) => stored.some((p) => p.id === id)

/** Installs the built-in packs at once, so the first drawing already has its devices. */
export function installBuiltIn(): void {
  off = readOff()
  install()
}

let loading: Promise<void> = Promise.resolve()
/** Settles once the packs stored on this device are installed. */
export const packsLoaded = () => loading
export const loadPacks = () => (loading = readPacks())

/** Adds the stored packs. One that no longer passes the checks is left out, not lost: it stays stored. */
async function readPacks(): Promise<void> {
  const all = await listPacks()
  stored = all.flatMap((p) => { try { return [parsePack(toPackFile(p))] } catch { return [] } })
  install()
}

export async function importPack(text: string): Promise<Pack> {
  const pack = parsePack(text)
  await savePack(pack)
  // Who imports a pack wants to use it.
  note(pack.id, true)
  await loadPacks()
  return pack
}

export async function removePack(id: string): Promise<void> {
  await deletePack(id)
  // What is left is the pack as built in, if there is one: it stays on or off as it was.
  if (!isBuiltIn(id)) note(id, true)
  await loadPacks()
}

/** Gives a style a logo, or takes it away. A built-in pack becomes a stored copy, which can be exported with the logo. */
export async function setLogo(packId: string, styleId: string, logo: { src: string; height?: number; place?: string; clear?: number } | null): Promise<void> {
  const pack = allPacks().find((p) => p.id === packId)
  if (!pack) throw new PackError('That pack is not installed.')
  const styles = pack.styles.map((s): PackStyle => (s.id === styleId ? withLogo(s, logo) : s))
  await savePack({ ...pack, styles })
  await loadPacks()
}

export const packFile = (p: Pack) => new Blob([toPackFile(p)], { type: 'application/json' })

/** The installed packs, for views that show them or what they hold: they render again when packs change. */
export const usePacks = useInstalledPacks
