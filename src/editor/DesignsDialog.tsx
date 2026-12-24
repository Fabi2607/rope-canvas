import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DocExample } from '../cases/examples'
import { copyOfBundle, newDoc, type Doc } from '../model/documents'
import { importReport, planImport, resolveImport, type Choice, type ImportPlan } from '../model/exchange'
import { FileError, knownIn, parseLibrary } from '../model/file-format'
import { newDesign } from '../model/ops'
import { closeDoc, getDocState } from '../document/store'
import { PackError, isPackFile } from '../model/packs'
import { importPack } from '../packs/content'
import { find, wordsOf } from '../model/search'
import { ContentList } from './ContentList'
import { MyDesigns, findableDesign, when } from './MyDesigns'
import { MyDocuments, findableDoc } from './MyDocuments'
import { byHandbook, byName, docTitle, topicsOf } from './shelves'
import type { Design } from '../model/types'
import { importLibrary, listDesigns, listDocs, listVersions, loadDesign, loadKnown, loadLibrary, saveDesign, saveDoc, storeImport, type Version } from '../storage/db'
import { getState, openDesign, say } from './store'

const ExamplesList = lazy(() => import('./ExamplesList'))

export interface DesignsProps {
  onClose: () => void
  onOpen: (d: Design) => Promise<void>
  onOpenDoc: (d: Doc) => Promise<void>
  /** The open document, if any: it cannot be deleted. */
  currentDoc?: string
  tab?: Tab
}
type Tab = 'mine' | 'docs' | 'examples' | 'content'
const TABS: Record<Tab, string> = { mine: 'My designs', docs: 'Documents', examples: 'Examples', content: 'Content' }

export function DesignsDialog({ onClose, onOpen, onOpenDoc, currentDoc, tab: first = 'mine' }: DesignsProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [designs, setDesigns] = useState<Design[] | null>(null)
  const [versions, setVersions] = useState<Version[]>([])
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [tab, setTab] = useState<Tab>(first)
  // One search for all lists: what is not in one may be in another.
  const [query, setQuery] = useState('')
  const words = useMemo(() => wordsOf(query), [query])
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
  // A document example becomes the user's own: the document, its chapters and its drawings, with new ids.
  const openExample = async (x: DocExample) => {
    const { lib, root } = copyOfBundle(x.lib, x.root)
    await importLibrary(lib)
    await openDoc(lib.docs.find((d) => d.id === root)!)
  }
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
      const r = resolveImport(plan, chosen)
      await storeImport(r)
      setPending(null)
      // Where the import replaced the open drawing or document, the editors must not save the old one over it. They may
      // have done so while the import was stored: once they are off the old one, what the import brought is saved again.
      const drawing = r.designs.find((x) => x.id === getState().history.now.id)
      if (drawing) { openDesign(drawing); await saveDesign(drawing) }
      const shown = getDocState()?.history.now.id, replaced = r.docs.find((x) => x.id === shown)
      if (replaced) { closeDoc(); await saveDoc(replaced) }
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
    examples: useMemo(() => examples ? examples.findExamples(query).length + examples.findDocExamples(query).length : undefined, [examples, query]),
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
            {tab === 'examples' && <Suspense fallback={<p className="hint">Loading examples…</p>}><ExamplesList query={query} onQuery={setQuery} onOpen={open} onOpenDoc={openExample} /></Suspense>}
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

const titleOf = (x: Design | Doc) => ('steps' in x ? x.title : docTitle(x))

/** The designs and documents changed both here and in the file being imported, each with what to keep. */
function Conflicts({ plan, choices, onChoose, onImport, onCancel }: {
  plan: ImportPlan; choices: Record<string, Choice>; onChoose: (key: string, c: Choice) => void; onImport: () => void; onCancel: () => void
}) {
  const both = plan.items.filter((x) => x.action === 'conflict')
  const others = plan.items.length - both.length
  return (
    <section className="import-conflicts" aria-label="Changed on both sides">
      <h2>Changed here and in the file</h2>
      <p className="hint">
        {both.length === 1 ? 'This was' : 'These were'} changed on this device and in the file since {both.length === 1 ? 'it was' : 'they were'} last
        exchanged, or the file does not say what it builds on. Choose what to keep.{others ? ` The file’s ${others} other ${others === 1 ? 'part is' : 'parts are'} imported as usual.` : ''}
      </p>
      <ul>
        {both.map((x) => (
          <li key={x.key}>
            <span>
              <b>{x.title || (x.of === 'design' ? 'Untitled method' : 'Untitled document')}</b> {x.of === 'design' ? 'Drawing' : 'Document'}
              {titleOf(x.mine!) !== titleOf(x.theirs) && <>, here “{titleOf(x.mine!)}”</>}; saved here {when(x.mine!.updated)}, in the file {when(x.theirs.updated)}
            </span>
            <select aria-label={`What to keep of “${x.title}”`} value={choices[x.key] ?? 'both'} onChange={(e) => onChoose(x.key, e.target.value as Choice)}>
              <option value="both">Keep both: the file’s as a copy</option>
              <option value="theirs">Use the file’s</option>
              <option value="mine">Keep this device’s</option>
            </select>
          </li>
        ))}
      </ul>
      <div className="buttons"><button className="primary" onClick={onImport}>Import</button><button onClick={onCancel}>Cancel</button></div>
    </section>
  )
}
