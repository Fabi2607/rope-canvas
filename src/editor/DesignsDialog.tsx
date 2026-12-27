import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { newDoc, type Doc } from '../model/documents'
import { importReport, planImport, type Choice, type ImportPlan } from '../model/exchange'
import { FileError, knownIn, parseLibrary } from '../model/file-format'
import { newDesign } from '../model/ops'
import { PackError, isPackFile } from '../model/packs'
import { importPack, usePacks } from '../packs/content'
import { find, wordsOf } from '../model/search'
import { ContentList } from './ContentList'
import { Conflicts, storePlan } from './importing'
import { MyDesigns, findableDesign } from './MyDesigns'
import { MyDocuments, findableDoc } from './MyDocuments'
import { byHandbook, byName, topicsOf } from './shelves'
import type { Design } from '../model/types'
import { listDesigns, listDocs, listVersions, loadDesign, loadKnown, loadLibrary, type Version } from '../storage/db'
import { getState, say } from './store'

const ExamplesList = lazy(() => import('./ExamplesList'))

export interface DesignsProps {
  onClose: () => void
  onOpen: (d: Design) => Promise<void>
  onOpenDoc: (d: Doc) => Promise<void>
  /** Shows an example, by its id, without storing it or letting it be changed. */
  onView: (id: string) => Promise<void>
  /** The open document, if any: it cannot be deleted. */
  currentDoc?: string
  tab?: Tab
}
type Tab = 'mine' | 'docs' | 'examples' | 'content'
const TABS: Record<Tab, string> = { mine: 'My designs', docs: 'Documents', examples: 'Examples', content: 'Content' }

export function DesignsDialog({ onClose, onOpen, onOpenDoc, onView, currentDoc, tab: first = 'mine' }: DesignsProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [designs, setDesigns] = useState<Design[] | null>(null)
  const [versions, setVersions] = useState<Version[]>([])
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [tab, setTab] = useState<Tab>(first)
  // One search for all lists: what is not in one may be in another.
  const [query, setQuery] = useState('')
  const words = useMemo(() => wordsOf(query), [query])
  const packs = usePacks()
  const [examples, setExamples] = useState<typeof import('../cases/examples') | null>(null)
  // An import with designs or documents changed both here and in the file: what to do with each.
  const [pending, setPending] = useState<ImportPlan | null>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const current = currentDoc ? null : getState().history.now.id

  const refresh = useCallback(async () => {
    try {
      setDesigns(await listDesigns())
      setDocs(await listDocs())
      setVersions(current ? await listVersions(current) : [])
    } catch { setDesigns([]); setDocs([]); say('Stored designs could not be read.') }
  }, [current])
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); void refresh() }, [refresh])

  const open = async (d: Design) => { await onOpen(d); onClose() }
  const openDoc = async (d: Doc) => { await onOpenDoc(d); onClose() }
  const view = async (id: string) => { await onView(id); onClose() }
  const importFile = async (f: File) => {
    try {
      const text = await f.text()
      // A content pack opened as a project file is installed.
      if (isPackFile(text)) {
        const p = await importPack(text)
        say(`Installed the content pack “${p.name}”.`)
        setTab('content')
        return
      }
      // A design, or a document with its drawings. What is here already is updated only where the file builds on it;
      // where both changed, the person importing chooses (see model/exchange.ts).
      const plan = planImport(await loadLibrary(), await loadKnown(), parseLibrary(text), knownIn(text))
      if (plan.items.some((x) => x.action === 'conflict')) { setChoices({}); setPending(plan); return }
      await finish(plan, {})
    } catch (e) { say(e instanceof FileError || e instanceof PackError ? e.message : 'The file could not be opened.') }
  }
  const finish = async (plan: ImportPlan, chosen: Record<string, Choice>) => {
    try {
      const r = await storePlan(plan, chosen)
      setPending(null)
      say(importReport(r))
      const first = plan.file.docs[0] ?? plan.file.designs[0]
      const id = r.idOf.get(first.id) ?? first.id
      if (plan.file.docs.length) { const d = (await listDocs()).find((x) => x.id === id); if (d) await openDoc(d) }
      else { const d = await loadDesign(id); if (d) await open(d) }
    } catch { say('The file could not be imported.') }
  }
  const searching = words.length > 0
  useEffect(() => { void import('../cases/examples').then(setExamples) }, [])
  // How many there are, or how many the search finds, in each list.
  const numbers = useMemo(() => new Map((docs ? byHandbook(docs).handbooks : []).flatMap((h) => h.chapters.map((c) => [c.doc.id, c.number] as const))), [docs])
  const topics = useMemo(() => topicsOf(designs ?? [], docs ?? []), [designs, docs])
  const known = useMemo(() => byName([...new Set([...topics.values(), ...(examples?.groups() ?? [])])], (t) => t), [topics, examples])
  const counts: Record<Tab, number | undefined> = {
    mine: useMemo(() => designs?.filter((d) => find(words, findableDesign(d, topics.get(d.id)))).length, [designs, topics, words]),
    docs: useMemo(() => docs?.filter((d) => find(words, findableDoc(d, numbers.get(d.id), topics.get(d.id)))).length, [docs, numbers, topics, words]),
    examples: useMemo(() => examples ? examples.findExamples(query).length + examples.findDocExamples(query).length : undefined, [examples, query, packs]), // eslint-disable-line react-hooks/exhaustive-deps
    content: undefined,
  }
  const elsewhere = (['mine', 'docs', 'examples'] as const).filter((t) => t !== tab && counts[t])

  return (
    <dialog ref={ref} className="designs" aria-label="Designs" onClose={onClose}>
      <div className="dialog-top">
        <h1>Designs</h1>
        <div className="segments tabs" role="group" aria-label="Show">
          {(Object.keys(TABS) as Tab[]).map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{TABS[t]}{counts[t] !== undefined && <span className="count" aria-hidden="true">{counts[t]}</span>}</button>
          ))}
        </div>
        <button className="close" onClick={() => ref.current!.close()}>Close</button>
        <div className="buttons">
          {tab === 'docs'
            ? <><button className="primary" onClick={() => openDoc(newDoc())}>New notice</button><button onClick={() => openDoc(newDoc('handbook'))}>New handbook</button></>
            : <button className="primary" onClick={() => open(newDesign())}>New design</button>}
          <button onClick={() => file.current!.click()}>Import project file</button>
        </div>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Project file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
      </div>
      {pending
        ? <div className="dialog-body"><Conflicts plan={pending} choices={choices} onChoose={(key, c) => setChoices((x) => ({ ...x, [key]: c }))} onImport={() => void finish(pending, choices)} onCancel={() => setPending(null)} /></div>
        : <>
            {tab === 'content' && <div className="dialog-body"><ContentList /></div>}
            {tab === 'examples' && <Suspense fallback={<p className="hint">Loading examples…</p>}><ExamplesList query={query} onQuery={setQuery} onOpen={view} /></Suspense>}
            {tab === 'mine' && designs && <MyDesigns designs={designs} docs={docs ?? []} topics={topics} known={known} versions={versions} query={query} words={words} onQuery={setQuery} current={current} onOpen={open} onChanged={refresh} />}
            {tab === 'docs' && docs && <MyDocuments docs={docs} topics={topics} known={known} query={query} words={words} onQuery={setQuery} current={currentDoc} onOpen={openDoc} onChanged={refresh} />}
            {searching && tab !== 'content' && counts[tab] === 0 && (
              <div className="nothing" role="status">
                <p>Nothing here matches “{query.trim()}”.</p>
                {elsewhere.length > 0 && <div className="buttons">{elsewhere.map((t) => <button key={t} onClick={() => setTab(t)}>{counts[t]} in {TABS[t]}</button>)}</div>}
              </div>
            )}
          </>}
    </dialog>
  )
}
