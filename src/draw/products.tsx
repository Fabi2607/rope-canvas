import { useSyncExternalStore } from 'react'
import type { Art } from './symbols'

/**
 * Drawings of the installed products, by id: markup from a content pack, checked by `cleanArt` when the pack was read.
 * Kept apart from the model, which knows only their sizes and ports.
 */
let ART: Record<string, Art> = {}
const listeners = new Set<() => void>()
export const productArt = (id: string): Art | undefined => ART[id]

const markup = (html?: string) => (html ? <g dangerouslySetInnerHTML={{ __html: html }} /> : undefined)
export function installArt(devices: { id: string; art: { back?: string; front?: string } }[]): void {
  ART = Object.fromEntries(devices.map((d) => [d.id, { back: markup(d.art.back), front: markup(d.art.front) }]))
  for (const l of listeners) l()
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const current = () => ART
/** For drawings that are memoised: they render again when the installed products change. */
export const useProductArt = () => useSyncExternalStore(subscribe, current, current)
