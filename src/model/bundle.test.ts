import { expect, it } from 'vitest'
import { bundleOf, newDoc, type Doc, type Library, type Release } from './documents'

it('puts a chapter in as it is now, beside the release that a handbook is pinned to', () => {
  const note = (id: string): Doc => ({ ...newDoc(), id })
  const then: Doc = { ...newDoc(), id: 'c', title: { en: 'Then' }, blocks: [{ type: 'include', id: 'i', doc: 'old' }] }
  const now: Doc = { ...then, title: { en: 'Now' }, blocks: [{ type: 'include', id: 'i', doc: 'new' }] }
  const book: Doc = { ...newDoc('handbook'), id: 'b', blocks: [{ type: 'include', id: 'x', doc: 'c', pin: 1 }] }
  const release: Release = { of: 'doc', id: 'c', number: 1, saved: 1, note: '', doc: then }
  const lib: Library = { designs: [], docs: [book, now, note('old'), note('new')], releases: [release], pictures: [] }
  const out = bundleOf(lib, book)
  expect(out.docs.find((d) => d.id === 'c')?.title.en).toBe('Now')
  // What the release shows comes along, too.
  expect(out.docs.map((d) => d.id).sort()).toEqual(['b', 'c', 'new', 'old'])
  expect(out.releases).toEqual([release])
})
