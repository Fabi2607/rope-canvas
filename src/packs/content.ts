import type { ComponentType } from 'react'
import { PackError, parsePack, toPackFile, withLogo, type Pack, type PackStyle } from '../model/packs'
import { deletePack, listPacks, ownKey, savePack } from '../storage/db'
import { installPacks, useInstalledPacks } from './install'
import { LOCAL_PACKS } from './local'

/**
 * Content packs on this device: those built into this build (none in the public one), then those imported, which are
 * stored and replace a built-in pack with the same id, then those that a program containing the app supplies. Every stored pack is checked again whenever it is read.
 * A pack may be turned off: it stays on this device, but nothing of it is installed.
 */
const BUILT_IN: Pack[] = LOCAL_PACKS.flatMap((text) => {
  // A local pack that fails the checks is left out rather than stopping the app.
  try { return [parsePack(text)] } catch (e) { console.error(e); return [] }
})
let stored: Pack[] = []

/** Where a program that contains the app takes packs from: its name, and what the Content tab shows to choose them. */
export interface PackSource { name: string; Panel: ComponentType }
let source: PackSource | null = null, supplied: Pack[] = []
export const packSource = () => source
/** To be set before the app starts. */
export const setPackSource = (s: PackSource): void => { source = s }
export const isSupplied = (id: string) => supplied.some((p) => p.id === id)
/** The packs from there, in place of those supplied before. They are not stored here, and can be changed only there. */
export function supplyPacks(packs: Pack[]): void {
  supplied = packs
  install()
}
const fromThere = (p: Pack) => new PackError(`“${p.name}” comes from ${source?.name ?? 'elsewhere'} and can only be changed there.`)

/** The ids of the packs turned off. Kept apart from the packs, where it can be read before the first drawing. */
const OFF = 'rope-canvas-packs-off'
function readOff(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(ownKey(OFF)) ?? '[]')
    return new Set(Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [])
  } catch { return new Set() }
}
let off = new Set<string>()
export const isOn = (id: string) => !off.has(id)

/** Every pack on this device, turned off or not. */
export const allPacks = (): Pack[] => [...new Map([...BUILT_IN, ...stored, ...supplied].map((p) => [p.id, p])).values()]
const install = () => installPacks(allPacks().filter((p) => isOn(p.id)))

function note(id: string, on: boolean): void {
  off = new Set(off)
  if (on) off.delete(id)
  else off.add(id)
  // Without storage it holds until the app is closed.
  try { localStorage.setItem(ownKey(OFF), JSON.stringify([...off])) } catch { /* nothing to do */ }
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
/** Settles once the packs stored on this device are installed, and those supplied at the start. */
export const packsLoaded = () => loading
export const loadPacks = (supply?: Promise<void>) => (loading = Promise.all([readPacks(), supply]).then(() => undefined))

/** Adds the stored packs. One that no longer passes the checks is left out, not lost: it stays stored. */
async function readPacks(): Promise<void> {
  const all = await listPacks()
  stored = all.flatMap((p) => { try { return [parsePack(toPackFile(p))] } catch { return [] } })
  install()
}

export async function importPack(text: string): Promise<Pack> {
  const pack = parsePack(text)
  if (isSupplied(pack.id)) throw fromThere(pack)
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
  if (isSupplied(packId)) throw fromThere(pack)
  const styles = pack.styles.map((s): PackStyle => (s.id === styleId ? withLogo(s, logo) : s))
  await savePack({ ...pack, styles })
  await loadPacks()
}

export const packFile = (p: Pack) => new Blob([toPackFile(p)], { type: 'application/json' })

/** The installed packs, for views that show them or what they hold: they render again when packs change. */
export const usePacks = useInstalledPacks
