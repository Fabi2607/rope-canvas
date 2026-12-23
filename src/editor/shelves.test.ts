import { expect, it } from 'vitest'
import { newDoc, type Doc } from '../model/documents'
import { newDesign } from '../model/ops'
import type { Design } from '../model/types'
import { byDate, byDocument, byHandbook, byName, byTopic, topicsOf } from './shelves'

const design = (id: string, updated = 0): Design => ({ ...newDesign(id), id, updated })
const notice = (id: string, ...designs: string[]): Doc => ({ ...newDoc(), id, title: { en: id }, blocks: designs.map((d, i) => ({ type: 'method', id: `${id}${i}`, design: d })) })

it('groups by date, newest first', () => {
  const now = new Date(2026, 11, 23, 12).getTime(), day = 86_400_000
  const shelves = byDate([design('old', now - 90 * day), design('week', now - 3 * day), design('now', now - 60_000), design('yesterday', now - day)], now)
  expect(shelves.map((s) => [s.title, s.items.map((d) => d.id)])).toEqual([['Today', ['now']], ['Last 7 days', ['yesterday', 'week']], ['Earlier', ['old']]])
})
it('puts designs under every document that shows them', () => {
  const shelves = byDocument([design('a'), design('b'), design('c')], [notice('Two', 'a', 'b', 'a'), notice('One', 'a'), notice('None')])
  expect(shelves.map((s) => [s.title, s.items.map((d) => d.id)])).toEqual([['One', ['a']], ['Two', ['a', 'b']], ['In no document', ['c']]])
})
it('puts notices under the handbooks they are chapters of, numbered', () => {
  const book: Doc = { ...newDoc('handbook'), id: 'book', numbering: { module: 'H{n:00}', chapter: '{module}-{n}' }, blocks: [
    { type: 'module', id: 'm', text: { en: 'Module' } }, { type: 'include', id: 'i1', doc: 'y' }, { type: 'include', id: 'i2', doc: 'gone' }, { type: 'include', id: 'i3', doc: 'x' },
  ] }
  const { handbooks, loose } = byHandbook([notice('x'), notice('z'), book, notice('y')])
  expect(handbooks.map((h) => h.chapters.map((c) => [c.number, c.doc.id]))).toEqual([[['H01-1', 'y'], ['H01-3', 'x']]])
  expect(loose.map((d) => d.id)).toEqual(['z'])
})
it('files by topic: its own, or that of where it is used', () => {
  const book: Doc = { ...newDoc('handbook'), id: 'book', topic: 'Rescue', blocks: [
    { type: 'include', id: 'i0', doc: 'first' }, { type: 'part', id: 'p', text: { en: 'Basics' } }, { type: 'include', id: 'i1', doc: 'one' },
    { type: 'module', id: 'm', text: { en: 'Knots' } }, { type: 'include', id: 'i2', doc: 'two' }, { type: 'include', id: 'i3', doc: 'own' }, { type: 'include', id: 'i4', doc: 'after', endsModule: true },
  ] }
  const docs = [book, notice('first'), notice('one'), notice('two', 'a', 'b'), { ...notice('own'), topic: 'knots' }, notice('after'), notice('loose')]
  const designs = [design('a'), { ...design('b'), topic: 'Anchors' }, design('c')]
  const topics = topicsOf(designs, docs)
  expect(byTopic(docs, topics).map((s) => [s.title, s.items.map((d) => d.id)])).toEqual([['Basics', ['one', 'after']], ['Knots', ['two', 'own']], ['Rescue', ['book', 'first']], ['No topic', ['loose']]])
  expect(byTopic(designs, topics).map((s) => [s.title, s.items.map((d) => d.id)])).toEqual([['Anchors', ['b']], ['Knots', ['a']], ['No topic', ['c']]])
})
it('sorts names as people do', () => {
  expect(byName(['Übung', 'Knot 10', 'knot 2', 'Zug'], (x) => x)).toEqual(['knot 2', 'Knot 10', 'Übung', 'Zug'])
})
