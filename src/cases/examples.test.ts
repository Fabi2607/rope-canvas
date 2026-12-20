import { expect, it } from 'vitest'
import { EXAMPLES, copyOfExample, findExamples } from './examples'
import { OWN } from '../examples/own'
import { CASES } from './index'
import { GROUPS } from './kit'

it('offers every case, each with a group and its source', () => {
  expect(EXAMPLES).toHaveLength(CASES.length + OWN.length + 1)
  for (const c of CASES) expect(EXAMPLES.some((e) => e.id === c.id), c.id).toBe(true)
  for (const g of GROUPS) expect(EXAMPLES.some((e) => e.group === g), g).toBe(true)
  for (const e of EXAMPLES) expect(e.design.notes).toContain('Not operational guidance.')
})
it('opens as an independent copy', () => {
  const [a, b] = [copyOfExample(EXAMPLES[1]), copyOfExample(EXAMPLES[1])]
  expect(a.id).not.toBe(b.id)
  expect(a.steps[0].id).not.toBe(b.steps[0].id)
  expect(a.steps[0].items).toEqual(EXAMPLES[1].design.steps[0].items)
})
it('is searchable by title, step and source', () => {
  expect(findExamples('counterweight').map((e) => e.id)).toEqual(['counterweight-haul'])
  expect(findExamples('maestro fall').length).toBeGreaterThan(3)
  expect(findExamples('figure 157').map((e) => e.id)).toEqual(['glue-in-notch'])
  expect(findExamples('xyz')).toEqual([])
})
