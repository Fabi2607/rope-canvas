import { useMemo, useState } from 'react'
import type { Doc } from '../model/documents'
import { knownKey } from '../model/exchange'
import { newId } from '../model/ops'
import { find, type Findable } from '../model/search'
import type { Design } from '../model/types'
import { deleteDesign, saveDesign, type Version } from '../storage/db'
import { Arrange, FoldAll, Found, Group, SearchBar, Thumb, TopicButton, useFolds, useKept } from './Browse'
import type { Places } from './places'
import { byDate, byDocument, byName, byTopic, designTitle, docTitle, usersOf } from './shelves'
import { fileDesign } from './topics'

export const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export const findableDesign = (d: Design, topic = d.topic): Findable => ({ title: designTitle(d), more: [topic ?? '', ...d.steps.map((s) => s.title), d.author, d.notes, ...d.steps.map((s) => s.text)].filter(Boolean) })

const ARRANGE = { changed: 'Last changed', topic: 'Topic', document: 'Document', name: 'Name only' }

export function MyDesigns({ places, designs, docs, topics, known, versions, query, words, onQuery, current, onOpen, onChanged }: {
  places: Places; designs: Design[]; docs: Doc[]; topics: Map<string, string>; known: string[]; versions: Version[]; query: string; words: string[]; onQuery: (q: string) => void; current: string | null
  onOpen: (d: Design) => void; onChanged: () => Promise<void>
}) {
  const [arrange, setArrange] = useKept('designs', ARRANGE, 'changed')
  const [confirming, setConfirming] = useState<string | null>(null)
  const searching = words.length > 0
  const folds = useFolds(`designs ${arrange}`, searching)
  const users = useMemo(() => usersOf(docs), [docs])
  const found = useMemo(() => new Map(designs.flatMap((d) => { const f = find(words, findableDesign(d, topics.get(d.id))); return f ? [[d, f] as const] : [] })), [designs, topics, words])
  const here = [...found.keys()]
  const shelves = arrange === 'changed' ? byDate(here) : arrange === 'topic' ? byTopic(here, topics) : arrange === 'document' ? byDocument(here, docs, users) : [{ key: 'all', title: 'All', items: byName(here, designTitle) }]

  const card = (d: Design) => {
    const used = users.get(d.id) ?? [], place = places.get(knownKey('design', d.id)), at = found.get(d)?.at
    return (
      <li key={d.id}>
        <button className="design" onClick={() => onOpen(d)} aria-current={d.id === current || undefined} title={designTitle(d)}>
          <Thumb design={d} step={d.steps[0]} />
          <b><Found text={designTitle(d)} words={words} /></b>
          {at && <span><Found text={at} words={words} /></span>}
          <span>{d.id === current && 'Open now, '}{d.steps.length} {d.steps.length === 1 ? 'step' : 'steps'}, {when(d.updated)}</span>
          {place && <span title={place}>{place}</span>}
        </button>
        <div className="buttons">
          <button className="quiet" onClick={async () => { await saveDesign({ ...d, id: newId(), title: `${d.title} (copy)`, updated: Date.now() }); await onChanged() }}>Duplicate</button>
          <TopicButton name={designTitle(d)} own={d.topic} usual={topics.get(d.id)} known={known} onSet={async (t) => { await fileDesign(d, t); await onChanged() }} />
          {d.id !== current && (confirming === d.id
            ? <button className="danger" onClick={async () => { await deleteDesign(d.id); setConfirming(null); await onChanged() }} title={used.length ? `Used in ${used.map(docTitle).join(', ')}` : undefined}>{used.length ? 'Delete, though a document uses it' : 'Delete for good'}</button>
            : <button className="quiet" onClick={() => setConfirming(d.id)}>Delete</button>)}
        </div>
      </li>
    )
  }
  const list = (items: Design[]) => <ul className="design-list">{items.map(card)}</ul>
  return (
    <>
      <SearchBar label="Find a design" query={query} onQuery={onQuery} focus>
        <Arrange value={arrange} options={ARRANGE} onChange={setArrange} />
        {!searching && <FoldAll keys={shelves.map((s) => s.key)} folds={folds} />}
      </SearchBar>
      <div className="dialog-body">
        {!searching && versions.length > 0 && (
          <details className="versions">
            <summary>Earlier versions of the open design ({versions.length})</summary>
            <ul>{versions.map((v) => <li key={v.key}><span>{when(v.saved)}, {v.design.steps.length} {v.design.steps.length === 1 ? 'step' : 'steps'}</span><button onClick={() => onOpen({ ...v.design, updated: Date.now() })}>Restore</button></li>)}</ul>
          </details>
        )}
        {shelves.length === 1 && arrange !== 'document' && arrange !== 'topic' ? list(shelves[0].items) : shelves.map((s) => (
          <Group key={s.key} title={s.title} count={s.items.length} fold={{ key: s.key, folds }} searching={searching}>{list(s.items)}</Group>
        ))}
      </div>
    </>
  )
}
