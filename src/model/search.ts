/*
 * Finding things by words, for every list in the app: case, accents and the order of the words do not matter
 * ("Fluge" finds "Flüge", and "ss" an "ß").
 */

/** A letter as searches compare it. */
const foldLetter = (c: string) => (c === 'ß' ? 'ss' : c.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase())
export const fold = (text: string) => foldLetter(text.replace(/ß/g, 'ss'))

export const wordsOf = (query: string): string[] => fold(query).split(/\s+/).filter(Boolean)

/** What a thing is found by: its title, and other texts, such as the titles of its steps. */
export interface Findable { title: string; more?: string[] }

/**
 * Whether every word of the query is in the title or the other texts. `at` is the text that holds what the title does
 * not, to show why the thing was found.
 */
export function find(words: string[], { title, more = [] }: Findable): { at?: string } | null {
  const inTitle = fold(title)
  const rest = words.filter((w) => !inTitle.includes(w))
  if (!rest.length) return {}
  const texts = more.map(fold)
  if (!rest.every((w) => texts.some((t) => t.includes(w)))) return null
  const all = texts.findIndex((t) => rest.every((w) => t.includes(w)))
  return { at: more[all >= 0 ? all : texts.findIndex((t) => t.includes(rest[0]))] }
}

/** A text cut where the words of a query are in it: [part, whether it is one of them]. */
export function highlight(text: string, words: string[]): [string, boolean][] {
  if (!words.length) return [[text, false]]
  // Folding may change a letter's length, so each folded character knows the letter it came from.
  const letters = [...text], from: number[] = []
  let folded = ''
  letters.forEach((c, i) => { const f = foldLetter(c); folded += f; for (let k = 0; k < f.length; k++) from.push(i) })
  const hit = letters.map(() => false)
  for (const w of words) for (let at = folded.indexOf(w); at >= 0; at = folded.indexOf(w, at + 1)) for (let k = at; k < at + w.length; k++) hit[from[k]] = true
  const out: [string, boolean][] = []
  letters.forEach((c, i) => { const last = out[out.length - 1]; if (last && last[1] === hit[i]) last[0] += c; else out.push([c, hit[i]]) })
  return out
}
