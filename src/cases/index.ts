import { CAVE } from './cave'
import { TYROLEAN } from './tyrolean'

export const CASES = [...CAVE, ...TYROLEAN]

/** Figures without a case, and why. */
export const LEFT_OUT: [figure: string, reason: string][] = [
  ['Handbook 1, 3, 4, 158, 159, 172, 218, 236, 240 and chapter openers', 'photos and a logo'],
  ['Handbook 222, 239', 'text graphics (rescue grades, patient assessment), no rigging'],
  ['Tech tip product pictures', 'photos'],
]
