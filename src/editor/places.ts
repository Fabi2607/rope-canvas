/**
 * Where a program that contains the app keeps designs and documents: a few words under each in the lists of the
 * Designs dialog, by `design:<id>` and `doc:<id>` (`knownKey`).
 */
export type Places = ReadonlyMap<string, string>
let source: (() => Promise<Places>) | null = null
/** To be set before the app starts. It is asked whenever the lists are read. */
export const setPlaces = (s: () => Promise<Places>): void => { source = s }
/** Not being able to tell must not keep anybody from their designs. */
export const placesNow = async (): Promise<Places> => { try { return (await source?.()) ?? new Map() } catch (e) { console.error(e); return new Map() } }
