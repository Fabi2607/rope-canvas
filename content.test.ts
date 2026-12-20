import { expect, it } from 'vitest'
import { PARTS, chosenParts, content } from './content'

const all = Object.keys(PARTS)

it('includes everything unless told otherwise', () => {
  expect(chosenParts(undefined)).toEqual(all)
  expect(chosenParts('all')).toEqual(all)
  expect(chosenParts('none')).toEqual([])
  expect(chosenParts('handbook, petzl-products')).toEqual(['petzl-products', 'handbook'])
})
it('refuses names it does not know', () => {
  for (const value of ['', 'petzl', 'none,handbook', 'handbok']) expect(() => chosenParts(value), value).toThrow('CONTENT')
})
it('empties exactly the files of the parts left out', () => {
  const load = content('petzl-products').load as (id: string) => string | undefined
  const at = (file: string) => load(`${import.meta.dirname}/${file}`)
  expect(at('src/model/petzl.ts')).toBeUndefined()
  expect(at('src/cases/cave.ts')).toBe('export const CAVE = []')
  expect(at('src/cases/caving.ts')).toBe('export const CAVING = []')
  expect(at('src/cases/index.ts')).toBeUndefined()
})
