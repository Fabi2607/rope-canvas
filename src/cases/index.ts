import { CAVE } from './cave'
import { CAVING } from './caving'
import { TYROLEAN } from './tyrolean'

export const CASES = [...CAVE, ...TYROLEAN, ...CAVING]

/** Figures without a case, and why. */
export const LEFT_OUT: [figure: string, reason: string][] = [
  ['Handbook 1, 3, 4, 158, 159, 172, 218, 236, 240 and chapter openers', 'photos and a logo'],
  ['Handbook 222, 239', 'text graphics (rescue grades, patient assessment), no rigging'],
  ['Tech tip product pictures', 'photos'],
  ['Caving tech tips: hand positions, photos of pages and phone layouts of the same figure', 'no rigging, or repeated'],
]
