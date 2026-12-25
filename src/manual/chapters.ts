/**
 * The chapters of the manual, apart from their text, which is loaded on demand. The ids are part of links to the
 * manual (`#manual=ropes`), so an id must never change.
 */
export const CHAPTERS = [
  ['start', 'First steps'],
  ['steps', 'Steps of a method'],
  ['symbols', 'Symbols'],
  ['ropes', 'Ropes'],
  ['knots', 'Knots'],
  ['notes', 'Terrain, arrows and text'],
  ['arrange', 'Select and arrange'],
  ['simulation', 'Simulation'],
  ['sheet', 'Sheet, print and export'],
  ['designs', 'Designs and examples'],
  ['notices', 'Notices'],
  ['handbooks', 'Handbooks'],
  ['approval', 'Releases and approval'],
  ['languages', 'Languages'],
  ['exchange', 'Exchange and backup'],
  ['packs', 'Content packs'],
  ['phone', 'On a phone or tablet'],
  ['keys', 'Keys'],
] as const
export type ChapterId = (typeof CHAPTERS)[number][0]

export const chapterOf = (id: string | null): ChapterId => CHAPTERS.find(([c]) => c === id)?.[0] ?? CHAPTERS[0][0]
