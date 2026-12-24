import { expect, it } from 'vitest'
import { PARTS, chosenParts, content } from './content'

const all = Object.keys(PARTS)

it('includes everything unless told otherwise', () => {
  expect(chosenParts(undefined)).toEqual(all)
  expect(chosenParts('all')).toEqual(all)
  expect(chosenParts('none')).toEqual([])
  expect(chosenParts(' local-packs, ')).toEqual(['local-packs'])
})
it('refuses names it does not know', () => {
  for (const value of ['', 'handbook', 'none,local-packs', 'local-pack']) expect(() => chosenParts(value), value).toThrow('CONTENT')
})
it('empties exactly the files of the parts left out', () => {
  const load = content('none').load as (id: string) => string | undefined, full = content('all').load as typeof load
  const local = `${import.meta.dirname}/src/packs/local.ts`
  expect(load(local)).toBe('export const LOCAL_PACKS = []')
  expect(full(local)).toBeUndefined()
  expect(load(`${import.meta.dirname}/src/packs/content.ts`)).toBeUndefined()
})
