import { expect, it } from 'vitest'
import { docExamples, examples } from '../cases/examples'
import { parseHash, toHash, type ExampleLink } from './links'

it('reads back every link it writes', () => {
  const links: ExampleLink[] = [{ id: 'z-rig' }, { id: 'z-rig', step: 3, mode: 'loads', lang: 'de' }, { id: 'my-pack.a b&c=d', mode: 'sheet' }]
  for (const l of links) expect(parseHash(toHash(l))).toEqual(l)
  expect(toHash({ id: 'z-rig', step: 1, mode: 'draw' })).toBe('#example=z-rig')
})
it('ignores what is no link, and parts that make no sense', () => {
  for (const h of ['', '#', '#at-h1', '#step=2', '#example=']) expect(parseHash(h)).toBeNull()
  expect(parseHash('#example=z-rig&step=-2&view=edit&lang=xx')).toEqual({ id: 'z-rig' })
})
it('names each example, drawing or document, only once', () => {
  const ids = [...examples(), ...docExamples()].map((e) => e.id)
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
})
