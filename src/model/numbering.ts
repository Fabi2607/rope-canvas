/*
 * How a handbook writes the numbers of its parts, modules, chapters and figures: patterns with placeholders, such as
 * "H{n:00}" for modules and "{module}-{n}" for chapters, which read H01 and H01-2.
 *
 * `{n}` is the count: `{n}` 1, `{n:00}` 01 (as many digits as zeros), `{n:I}` I, `{n:i}` i, `{n:A}` A, `{n:a}` a.
 * `{part}`, `{module}` and `{chapter}` are the number of the one it is in, as that is written. Where there is none, such
 * as a chapter outside modules, the placeholder goes, with the text between it and the next.
 */
export type Numbered = 'part' | 'module' | 'chapter' | 'figure'
export type Numbering = Partial<Record<Numbered, string>>

export const DEFAULT_NUMBERING: Record<Numbered, string> = { part: '{n:I}', module: '{n}', chapter: '{module}.{n}', figure: '{chapter}.{n}' }
/** What each pattern can name besides its own count. */
export const NAMES_IN = { part: [], module: ['part'], chapter: ['part', 'module'], figure: ['chapter'] } as const satisfies Record<Numbered, readonly Numbered[]>

const PLACEHOLDER = /\{(?:n(?::(0+|[IiAa]))?|(part|module|chapter))\}/g
const ROMAN: [number, string][] = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]

function roman(n: number): string {
  let out = ''
  for (const [v, s] of ROMAN) for (; n >= v; n -= v) out += s
  return out
}
/** 1 is A, 26 is Z, 27 is AA. */
function letters(n: number): string {
  let out = ''
  for (; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out
  return out
}
function count(n: number, as = ''): string {
  // Neither Roman numerals nor letters have a zero.
  if (n === 0 && /[ia]/i.test(as)) return '0'
  switch (as) {
    case 'I': return roman(n)
    case 'i': return roman(n).toLowerCase()
    case 'A': return letters(n)
    case 'a': return letters(n).toLowerCase()
    default: return String(n).padStart(as.length, '0')
  }
}

export const patternOf = (numbering: Numbering | undefined, of: Numbered): string => numbering?.[of]?.trim() || DEFAULT_NUMBERING[of]

type Above = Partial<Record<Numbered, string>>
/** A pattern filled in. `above` holds the numbers it is in, empty for one it is not in. */
function fill(pattern: string, of: Numbered, n: string | ((as?: string) => string), above: Above): string {
  const names: readonly string[] = NAMES_IN[of]
  let out = '', at = 0, drop = false
  for (const m of pattern.matchAll(PLACEHOLDER)) {
    const name = m[2] as Numbered | undefined
    // One this pattern cannot name stays as written, for the author to see.
    if (name && !names.includes(name)) continue
    if (!drop) out += pattern.slice(at, m.index)
    at = m.index + m[0].length
    const value = name ? above[name] ?? '' : typeof n === 'string' ? n : n(m[1])
    drop = !!name && !value
    out += value
  }
  return out + (drop ? '' : pattern.slice(at))
}

/**
 * The next number after `last`, written in its pattern, and what the one after it counts on from. An author's own number
 * that starts with a digit takes the place of the count ("3b" reads H02-3b, and 4 follows), as does a Roman numeral
 * where the pattern writes them. Any other, such as "HT02", stands as written, and the count goes on without it.
 */
export function numberOf(numbering: Numbering | undefined, of: Numbered, last: number, own: string | undefined, above: Above = {}): { number: string; count: number } {
  const pattern = patternOf(numbering, of), given = own?.trim()
  if (!given) return { number: fill(pattern, of, (as) => count(last + 1, as), above), count: last + 1 }
  const digits = /^(\d{1,4})(?!\d)(.*)$/.exec(given)
  if (digits) return { number: fill(pattern, of, (as) => count(Number(digits[1]), as) + digits[2], above), count: Number(digits[1]) }
  let value: number | null = null
  for (let n = 1; n < 400 && value === null; n++) if (roman(n) === given.toUpperCase()) value = n
  if (value !== null && /\{n:I\}/i.test(pattern)) return { number: fill(pattern, of, given, above), count: value }
  return { number: given, count: last }
}

/** Whether a number written so says which part it is in, itself or through the number of its module. */
export function namesPart(numbering: Numbering | undefined, of: 'module' | 'chapter', inModule: boolean): boolean {
  const p = patternOf(numbering, of)
  return p.includes('{part}') || (of === 'chapter' && inModule && p.includes('{module}') && patternOf(numbering, 'module').includes('{part}'))
}

/** What is wrong with a pattern: a placeholder it does not know, or no count, so that all would read the same. */
export function patternProblem(of: Numbered, pattern: string): 'placeholder' | 'count' | null {
  if (!pattern.trim()) return null
  const names: readonly string[] = NAMES_IN[of]
  let counts = false
  const rest = pattern.replace(PLACEHOLDER, (all, _as, name?: string) => { counts ||= !name; return name && !names.includes(name) ? all : '' })
  return /[{}]/.test(rest) ? 'placeholder' : counts ? null : 'count'
}

/** The first number of each kind, to show what the patterns give. */
export function exampleNumbers(numbering: Numbering | undefined): Record<Numbered, string> {
  const of = (kind: Numbered, above: Above) => numberOf(numbering, kind, 0, undefined, above).number
  const part = of('part', {}), module = of('module', { part }), chapter = of('chapter', { part, module })
  return { part, module, chapter, figure: of('figure', { chapter }) }
}
