import { designRefs, docRefs, readingOrder, textIn, type Doc } from '../model/documents'
import { fold } from '../model/search'
import type { Design } from '../model/types'

/*
 * How the lists of designs and documents are grouped: by when something changed, by the handbook a notice is a chapter
 * of, by the document a drawing is used in, by topic.
 */
export interface Shelf<T> { key: string; title: string; items: T[] }

export const docTitle = (d: Doc) => textIn(d.title, d.languages[0], d.languages[0]) || (d.kind === 'handbook' ? 'Untitled handbook' : 'Untitled notice')
export const designTitle = (d: Design) => d.title || 'Untitled method'
export const byName = <T,>(items: T[], name: (x: T) => string): T[] => [...items].sort((a, b) => name(a).localeCompare(name(b), undefined, { numeric: true, sensitivity: 'base' }))

const DAY = 86_400_000
/** Newest first, in stretches of time that get longer. Empty ones are left out. */
export function byDate<T extends { updated: number }>(items: T[], now = Date.now()): Shelf<T>[] {
  const today = new Date(now).setHours(0, 0, 0, 0)
  const since: [string, number][] = [['Today', today], ['Last 7 days', today - 6 * DAY], ['Last 30 days', today - 29 * DAY], ['Earlier', -Infinity]]
  const shelves = since.map(([title]): Shelf<T> => ({ key: title, title, items: [] }))
  for (const x of [...items].sort((a, b) => b.updated - a.updated)) shelves[since.findIndex(([, from]) => x.updated >= from)].items.push(x)
  return shelves.filter((s) => s.items.length)
}

/** The documents that show each design, by the design's id. */
export function usersOf(docs: Doc[]): Map<string, Doc[]> {
  const out = new Map<string, Doc[]>()
  for (const d of docs) for (const id of new Set(designRefs(d).map((r) => r.design))) out.set(id, [...(out.get(id) ?? []), d])
  return out
}

/** Designs under each document that shows them, and those no document shows last. One in several is under each. */
export function byDocument(designs: Design[], docs: Doc[], users = usersOf(docs)): Shelf<Design>[] {
  const shelves = byName(docs, docTitle).map((d): Shelf<Design> => ({ key: d.id, title: docTitle(d), items: designs.filter((x) => users.get(x.id)?.includes(d)) }))
  return [...shelves, { key: '', title: 'In no document', items: designs.filter((x) => !users.has(x.id)) }].filter((s) => s.items.length)
}

/**
 * The topic of every design and document that has one, by id: its own, or one that follows from where it is used. A
 * chapter takes the title of its module or part, or its handbook's topic; a drawing takes that of a document showing it.
 */
export function topicsOf(designs: Design[], docs: Doc[], users = usersOf(docs)): Map<string, string> {
  const out = new Map<string, string>()
  const put = (id: string, topic?: string) => { if (topic && !out.has(id)) out.set(id, topic) }
  for (const d of [...docs, ...designs]) put(d.id, d.topic)
  for (const book of docs.filter((d) => d.kind === 'handbook')) {
    let part = '', module = ''
    for (const b of book.blocks) {
      if (b.type === 'part') { part = textIn(b.text, book.languages[0], book.languages[0]); module = '' }
      if (b.type === 'module') module = textIn(b.text, book.languages[0], book.languages[0])
      if (b.type !== 'include') continue
      if (b.endsModule) module = ''
      put(b.doc, module || part || book.topic)
    }
  }
  for (const d of designs) for (const u of users.get(d.id) ?? []) put(d.id, out.get(u.id))
  return out
}

/** Things under their topics by name, those without one last. */
export function byTopic<T extends { id: string }>(items: T[], topics: Map<string, string>): Shelf<T>[] {
  const shelves = new Map<string, Shelf<T>>()
  for (const x of items) {
    const title = topics.get(x.id) ?? '', key = fold(title)
    if (!shelves.has(key)) shelves.set(key, { key, title: title || 'No topic', items: [] })
    shelves.get(key)!.items.push(x)
  }
  const none = shelves.get('')
  shelves.delete('')
  return [...byName([...shelves.values()], (s) => s.title), ...(none ? [none] : [])]
}

export interface Chapter { doc: Doc; number: string }
/** Handbooks with the notices that are their chapters, in order and with their numbers, and the notices in none. */
export function byHandbook(docs: Doc[]): { handbooks: { doc: Doc; chapters: Chapter[] }[]; loose: Doc[] } {
  const by = new Map(docs.map((d) => [d.id, d])), taken = new Set<string>()
  const handbooks = docs.filter((d) => d.kind === 'handbook').map((doc) => {
    const chapters = readingOrder({ designs: [], docs, releases: [], pictures: [] }, doc).flatMap((p): Chapter[] => {
      const chapter = p.kind === 'chapter' && !p.key.includes('/') && by.get(p.block.doc)
      return chapter ? [{ doc: chapter, number: p.part ? `${p.part} ${p.number}` : p.number }] : []
    })
    for (const r of docRefs(doc)) taken.add(r.doc)
    return { doc, chapters }
  })
  return { handbooks, loose: docs.filter((d) => d.kind !== 'handbook' && !taken.has(d.id)) }
}
