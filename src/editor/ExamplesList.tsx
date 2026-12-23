import { copyOfExample, findDocExamples, findExamples, groups, type DocExample, type Example } from '../cases/examples'
import { wordsOf } from '../model/search'
import type { Design } from '../model/types'
import { usePacks } from '../packs/content'
import { Arrange, FoldAll, Found, Group, SearchBar, Thumb, useFolds, useKept } from './Browse'

function Card({ e, words, onOpen }: { e: Example; words: string[]; onOpen: (d: Design) => void }) {
  const count = e.design.steps.length
  return (
    <button className="design" onClick={() => onOpen(copyOfExample(e))}>
      {/* The last step usually shows the complete system. */}
      <Thumb design={e.design} step={e.design.steps[count - 1]} />
      <b title={e.design.title}><Found text={e.design.title} words={words} /></b>
      <span title={e.source}>{count} {count === 1 ? 'step' : 'steps'}, {e.source}</span>
    </button>
  )
}

function DocCard({ x, words, onOpen }: { x: DocExample; words: string[]; onOpen: (x: DocExample) => void }) {
  const d = x.lib.designs[0]
  const chapters = x.lib.docs.find((doc) => doc.id === x.root)!.blocks.filter((b) => b.type === 'include').length
  const what = x.kind === 'handbook' ? `Handbook, ${chapters} chapters` : `Notice, ${x.lib.designs.length} ${x.lib.designs.length === 1 ? 'drawing' : 'drawings'}`
  return (
    <button className="design" onClick={() => onOpen(x)}>
      {d && <Thumb design={d} step={d.steps[d.steps.length - 1]} />}
      <b title={x.title}><Found text={x.title} words={words} /></b>
      <span title={x.source}>{what}, {x.source}</span>
    </button>
  )
}

const ARRANGE = { topic: 'Topic', source: 'Source' }
const SHOW = { all: 'All', drawings: 'Drawings', documents: 'Documents' }
const DOCS = 'Notices and handbooks'

/** Loaded on demand, so the examples do not slow down starting the app. */
export default function ExamplesList({ query, onQuery, onOpen, onOpenDoc }: { query: string; onQuery: (q: string) => void; onOpen: (d: Design) => void; onOpenDoc: (x: DocExample) => void }) {
  const [arrange, setArrange] = useKept('examples', ARRANGE, 'topic')
  const [show, setShow] = useKept('examples show', SHOW, 'all')
  // Packs bring examples of their own: show them as soon as one is imported.
  usePacks()
  const words = wordsOf(query), searching = words.length > 0
  const folds = useFolds(`examples ${arrange}`, searching)
  const found = show === 'documents' ? [] : findExamples(query), docs = show === 'drawings' ? [] : findDocExamples(query)
  const of = (e: Example) => (arrange === 'topic' ? e.group : e.source)
  const titles = (arrange === 'topic' ? groups() : [...new Set(found.map((e) => e.source))]).filter((g) => found.some((e) => of(e) === g))
  return (
    <>
      <SearchBar label="Find an example" query={query} onQuery={onQuery} focus>
        <div className="segments" role="group" aria-label="Kind of example">
          {(Object.keys(SHOW) as (keyof typeof SHOW)[]).map((k) => <button key={k} aria-pressed={show === k} aria-label={`Show ${SHOW[k].toLowerCase()}`} onClick={() => setShow(k)}>{SHOW[k]}</button>)}
        </div>
        <Arrange value={arrange} options={ARRANGE} onChange={setArrange} />
        {!searching && <FoldAll keys={[...(docs.length ? [DOCS] : []), ...titles]} folds={folds} />}
      </SearchBar>
      <div className="dialog-body examples">
        {!searching && <p className="hint">Opening an example makes your own copy to change; a document’s copy brings its drawings with it. Examples show how to draw a system. They are not operational guidance.</p>}
        {show !== 'all' && !found.length && !docs.length && <p className="hint">No {SHOW[show].toLowerCase()} {searching ? `match “${query.trim()}”` : 'here'}. <button onClick={() => setShow('all')}>Show all kinds</button></p>}
        {docs.length > 0 && <Group title={DOCS} count={docs.length} fold={{ key: DOCS, folds }} searching={searching}><ul className="design-list">{docs.map((x) => <li key={x.id}><DocCard x={x} words={words} onOpen={onOpenDoc} /></li>)}</ul></Group>}
        {titles.map((g) => {
          const here = found.filter((e) => of(e) === g)
          return <Group key={g} title={g} count={here.length} fold={{ key: g, folds }} searching={searching}><ul className="design-list">{here.map((e) => <li key={e.id}><Card e={e} words={words} onOpen={onOpen} /></li>)}</ul></Group>
        })}
      </div>
    </>
  )
}
