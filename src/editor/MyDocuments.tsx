import { useMemo, useState } from 'react'
import { textIn, type Doc } from '../model/documents'
import { knownKey } from '../model/exchange'
import { find, type Findable } from '../model/search'
import { deleteDoc } from '../storage/db'
import { Arrange, Chevron, FoldAll, Found, Group, SearchBar, TopicButton, useFolds, useKept } from './Browse'
import { when } from './MyDesigns'
import type { Places } from './places'
import { byDate, byHandbook, byName, byTopic, docTitle, type Chapter } from './shelves'
import { fileDoc } from './topics'

const headings = (d: Doc) => d.blocks.flatMap((b) => (b.type === 'heading' || b.type === 'part' || b.type === 'module' ? [textIn(b.text, d.languages[0], d.languages[0])] : []))
/** A document is found by its title in every language, its topic, its number in a handbook, who wrote it, and its headings. */
export const findableDoc = (d: Doc, number = '', topic = d.topic): Findable => ({
  title: `${number} ${docTitle(d)}`.trim(), more: [...Object.values(d.title), topic, d.meta.author, d.meta.organisation, ...headings(d)].filter((t): t is string => !!t),
})

const ARRANGE = { handbook: 'Handbook', topic: 'Topic', changed: 'Last changed', name: 'Name only' }
/** A handbook with more chapters than this starts folded. */
const FEW = 8

export function MyDocuments({ places, docs, topics, known, query, words, onQuery, current, onOpen, onChanged }: {
  places: Places; docs: Doc[]; topics: Map<string, string>; known: string[]; query: string; words: string[]; onQuery: (q: string) => void; current?: string
  onOpen: (d: Doc) => void; onChanged: () => Promise<void>
}) {
  const [arrange, setArrange] = useKept('documents', ARRANGE, 'handbook')
  const [confirming, setConfirming] = useState<string | null>(null)
  const searching = words.length > 0
  const folds = useFolds(`documents ${arrange}`, searching)
  const { handbooks, loose } = useMemo(() => byHandbook(docs), [docs])
  const inBooks = useMemo(() => new Map(handbooks.flatMap((h) => h.chapters.map((c) => [c.doc.id, h.doc] as const))), [handbooks])
  const hit = (d: Doc, number?: string) => find(words, findableDoc(d, number, topics.get(d.id)))

  const row = (d: Doc, number?: string) => {
    const at = searching ? hit(d, number)?.at : undefined, book = inBooks.get(d.id), place = places.get(knownKey('doc', d.id))
    const chapters = d.blocks.filter((b) => b.type === 'include').length
    const about = [
      d.id === current && 'Open now',
      d.kind === 'handbook' ? `Handbook, ${chapters} ${chapters === 1 ? 'chapter' : 'chapters'}` : `${d.blocks.length} ${d.blocks.length === 1 ? 'block' : 'blocks'}`,
      arrange !== 'handbook' && book && `in ${docTitle(book)}`,
      d.meta.status === 'approved' ? 'approved' : 'draft', when(d.updated),
    ].filter(Boolean).join(', ')
    return (
      <div className="doc-row">
        <button className="design" onClick={() => onOpen(d)} aria-current={d.id === current || undefined} title={docTitle(d)}>
          <b>{number && <span className="number"><Found text={number} words={words} /></span>}<Found text={docTitle(d)} words={words} /></b>
          {at && <span><Found text={at} words={words} /></span>}
          <span>{about}</span>
          {place && <span title={place}>{place}</span>}
        </button>
        <TopicButton name={docTitle(d)} own={d.topic} usual={topics.get(d.id)} known={known} onSet={async (t) => { await fileDoc(d, t); await onChanged() }} />
        {d.id !== current && (confirming === d.id
          ? <button className="danger" onClick={async () => { await deleteDoc(d.id); setConfirming(null); await onChanged() }}>{d.kind === 'handbook' && chapters ? 'Delete it, keep its chapters' : book ? 'Delete, though a handbook uses it' : 'Delete for good'}</button>
          : <button className="quiet" onClick={() => setConfirming(d.id)}>Delete</button>)}
      </div>
    )
  }
  const list = (items: Doc[]) => <ul className="doc-list">{items.map((d) => <li key={d.id}>{row(d)}</li>)}</ul>

  const books = handbooks.map((h) => ({ ...h, found: hit(h.doc), chapters: h.chapters.filter((c) => hit(c.doc, c.number)) })).filter((h) => h.found || h.chapters.length)
  const found = docs.filter((d) => hit(d)), alone = loose.filter((d) => hit(d))
  const few = (chapters: Chapter[]) => chapters.length <= FEW
  const shelves = arrange === 'changed' ? byDate(found) : arrange === 'topic' ? byTopic(found, topics) : []
  return (
    <>
      <SearchBar label="Find a document" query={query} onQuery={onQuery} focus>
        <Arrange value={arrange} options={ARRANGE} onChange={setArrange} />
        {!searching && <FoldAll keys={shelves.map((s) => s.key)} folds={folds} />}
      </SearchBar>
      <div className="dialog-body">
        {docs.length === 0 && <p className="hint">No documents yet. A notice puts figures from your designs together with text, warnings and an equipment list.</p>}
        {arrange === 'name' && list(byName(found, docTitle))}
        {arrange === 'changed' && shelves.length === 1 ? list(shelves[0].items) : shelves.map((s) => (
          <Group key={s.key} title={s.title} count={s.items.length} fold={{ key: s.key, folds }} searching={searching}>{list(s.items)}</Group>
        ))}
        {arrange === 'handbook' && <>
          {books.length > 0 && <ul className="doc-list books" aria-label="Handbooks">{books.map(({ doc, chapters }) => {
            const open = folds.isOpen(doc.id, few(chapters))
            return (
              <li key={doc.id}>
                {row(doc)}
                {chapters.length > 0 && <>
                  {!searching && <button className="quiet chapters" aria-expanded={open} onClick={() => folds.set([doc.id], !open)}><Chevron />{open ? 'Chapters' : `Show its ${chapters.length} chapters`}</button>}
                  {open && <ol>{chapters.map((c, i) => <li key={`${c.doc.id} ${i}`}>{row(c.doc, c.number)}</li>)}</ol>}
                </>}
              </li>
            )
          })}</ul>}
          {alone.length > 0 && (books.length ? <Group title="Notices in no handbook" count={alone.length} fold={{ key: 'alone', folds }} searching={searching}>{list(alone)}</Group> : list(alone))}
        </>}
      </div>
    </>
  )
}
