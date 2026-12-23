import { useSyncExternalStore } from 'react'
import { installArt } from '../draw/products'
import { installStyles } from '../document/styles'
import type { Pack } from '../model/packs'
import { installProducts, installRopes } from '../model/products'

let installed: Pack[] = []
const listeners = new Set<() => void>()

/** The packs in use, in the order given: a later pack with the same id as an earlier one replaces it. */
export const installedPacks = (): readonly Pack[] => installed

/** Puts the devices, ropes and styles of these packs to use, in place of those installed before. */
export function installPacks(packs: Pack[]): void {
  const byId = new Map(packs.map((p) => [p.id, p]))
  installed = [...byId.values()]
  // A device id taken by two packs: the later pack wins.
  const devices = [...new Map(installed.flatMap((p) => p.devices).map((d) => [d.id, d])).values()]
  installProducts(devices)
  installArt(devices)
  installRopes([...new Map(installed.flatMap((p) => p.ropes ?? []).map((r) => [r.id, r])).values()])
  installStyles(installed.flatMap((p) => p.styles.map((style) => ({ pack: p.id, style }))))
  for (const l of listeners) l()
}

/** For views that show installed content: called after every change. */
export function onPacksChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}


const current = () => installed
/** The installed packs, for a view to render again when they change. */
export const useInstalledPacks = (): readonly Pack[] => useSyncExternalStore(onPacksChange, current, current)
