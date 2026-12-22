import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parsePack } from '../model/packs'
import { installPacks } from '../packs/install'
import { copyOfExample, docExamples, examples, findExamples, groups } from './examples'
import { OWN } from '../examples/own'
import { CASES } from './index'
import { GROUPS } from './kit'

const EXAMPLES = examples()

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
  expect(findExamples('figure 157').map((e) => e.id)).toEqual(['glue-in-notch'])
  expect(findExamples('xyz')).toEqual([])
})

describe('document examples', async () => {
  const { findDocExamples } = await import('./examples')
  const DOC_EXAMPLES = docExamples()
  const { brokenRefs, copyOfBundle, missingRefs, missingWords, readingOrder, untranslated } = await import('../model/documents')
  it('holds everything each document uses, with every cross-reference pointing somewhere', () => {
    for (const x of DOC_EXAMPLES) {
      const root = x.lib.docs.find((d) => d.id === x.root)!
      expect(root, x.id).toBeDefined()
      for (const d of x.lib.docs) {
        expect(missingRefs(x.lib, d), `${x.id}: ${d.id}`).toEqual([])
        expect(brokenRefs(x.lib, d), `${x.id}: ${d.id}`).toEqual([])
      }
      expect(readingOrder(x.lib, root).some((p) => p.kind === 'chapter' && !p.doc), x.id).toBe(false)
      expect(JSON.stringify(root.blocks), x.id).toContain('Not operational guidance.')
    }
  })
  it('has our own notice and handbook, fully in German too', () => {
    const own = DOC_EXAMPLES.filter((x) => x.source === 'RopeCanvas')
    expect(own.map((x) => x.kind).sort()).toEqual(['handbook', 'notice'])
    for (const x of own) {
      for (const d of x.lib.docs) expect(untranslated(d, 'de').map((b) => b.id), `${x.id}: ${d.id}`).toEqual([])
      for (const d of x.lib.designs) expect(missingWords(d, 'de').map((w) => w.key), `${x.id}: ${d.title}`).toEqual([])
    }
  })
  it('makes a notice of each group of reference cases', () => {
    for (const c of CASES) expect(DOC_EXAMPLES.some((x) => x.lib.designs.some((d) => d.id === c.design.id)), c.id).toBe(true)
  })
  it('opens as an independent copy and is searchable', () => {
    const x = DOC_EXAMPLES.find((e) => e.kind === 'handbook')!
    const a = copyOfBundle(x.lib, x.root), b = copyOfBundle(x.lib, x.root)
    expect(a.root).not.toBe(b.root)
    expect(missingRefs(a.lib, a.lib.docs.find((d) => d.id === a.root)!)).toEqual([])
    expect(findDocExamples('tripod').map((e) => e.id)).toEqual(['example-tripod-notice', 'example-handbook'])
  })
})

it('adds the examples of an installed pack, under its groups and as a notice of each group', () => {
  installPacks([parsePack(readFileSync('e2e/fixtures/test-content.ropecanvas-pack.json', 'utf8'))])
  try {
    const e = examples().find((x) => x.id === 'team-test.t1-lower')!
    expect(e).toMatchObject({ group: 'Test: lowering', source: 'Test content, figure 1' })
    expect(e.design.notes).toContain('Not operational guidance.')
    expect(groups().slice(0, GROUPS.length)).toEqual([...GROUPS])
    expect(groups()).toContain('Test: lowering')
    const notice = docExamples().find((x) => x.title === 'Test: lowering')!
    expect(notice.lib.designs.map((d) => d.title)).toEqual(['Lowering on the T1'])
    expect(JSON.stringify(notice.lib.docs[0].blocks)).toContain('Redrawn after: Test content, figure 1.')
    expect(findExamples('T1').map((x) => x.id)).toEqual(['team-test.t1-lower'])
  } finally { installPacks([]) }
  expect(examples().some((x) => x.id === 'team-test.t1-lower')).toBe(false)
})
