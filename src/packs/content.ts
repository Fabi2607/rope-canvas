import { PackError, parsePack, toPackFile, withLogo, type Pack, type PackStyle } from '../model/packs'
import { deletePack, listPacks, savePack } from '../storage/db'
import { installPacks, installedPacks, useInstalledPacks } from './install'
import { LOCAL_PACKS } from './local'

/**
 * Content packs on this device: those built into this build (none in the public one), then those imported, which are
 * stored and replace a built-in pack with the same id. Every stored pack is checked again whenever it is read.
 */
const BUILT_IN: Pack[] = LOCAL_PACKS.flatMap((text) => {
  // A local pack that fails the checks is left out rather than stopping the app.
  try { return [parsePack(text)] } catch (e) { console.error(e); return [] }
})
let stored: Pack[] = []

export const isBuiltIn = (id: string) => BUILT_IN.some((p) => p.id === id)
export const isStored = (id: string) => stored.some((p) => p.id === id)

/** Installs the built-in packs at once, so the first drawing already has its devices. */
export const installBuiltIn = () => installPacks(BUILT_IN)

let loading: Promise<void> = Promise.resolve()
/** Settles once the packs stored on this device are installed. */
export const packsLoaded = () => loading
export const loadPacks = () => (loading = readPacks())

/** Adds the stored packs. One that no longer passes the checks is left out, not lost: it stays stored. */
async function readPacks(): Promise<void> {
  const all = await listPacks()
  stored = all.flatMap((p) => { try { return [parsePack(toPackFile(p))] } catch { return [] } })
  installPacks([...BUILT_IN, ...stored])
}

export async function importPack(text: string): Promise<Pack> {
  const pack = parsePack(text)
  await savePack(pack)
  await loadPacks()
  return pack
}

export async function removePack(id: string): Promise<void> {
  await deletePack(id)
  await loadPacks()
}

/** Gives a style a logo, or takes it away. A built-in pack becomes a stored copy, which can be exported with the logo. */
export async function setLogo(packId: string, styleId: string, logo: { src: string; height?: number; place?: string; clear?: number } | null): Promise<void> {
  const pack = installedPacks().find((p) => p.id === packId)
  if (!pack) throw new PackError('That pack is not installed.')
  const styles = pack.styles.map((s): PackStyle => (s.id === styleId ? withLogo(s, logo) : s))
  await savePack({ ...pack, styles })
  await loadPacks()
}

export const packFile = (p: Pack) => new Blob([toPackFile(p)], { type: 'application/json' })

/** The installed packs, for views that show them or what they hold: they render again when packs change. */
export const usePacks = useInstalledPacks
