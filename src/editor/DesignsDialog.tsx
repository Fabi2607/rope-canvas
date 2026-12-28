import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { newDoc, type Doc, type Library } from '../model/documents'
import type { Choice, ImportPlan } from '../model/exchange'
import { FileError, knownIn, parseLibrary, type Known } from '../model/file-format'
import { newDesign } from '../model/ops'
import { PackError, isPackFile } from '../model/packs'
import { importPack, usePacks } from '../packs/content'
import { find, wordsOf } from '../model/search'
import { ContentList } from './ContentList'
import { Conflicts, importVersions, readAll, reportOf, type Ask } from './importing'
import { MyDesigns, findableDesign } from './MyDesigns'
import { MyDocuments, findableDoc } from './MyDocuments'
import { placesNow, type Places } from './places'
import { byHandbook, byName, topicsOf } from './shelves'
import type { Design } from '../model/types'
import { listDesigns, listDocs, listVersions, loadDesign, saveFolderLink, type Version } from '../storage/db'
import { FolderError, canUseFolders, chooseFolder, folderAt, folderOf, folderOfFiles, type Folder } from '../storage/folders'
import { ZipError, isZip, unzip } from '../storage/zip'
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
// Phones and tablets choose files, not folders: there a folder comes as a zip file.
const FOLDERS = canUseFolders() || ('webkitdirectory' in HTMLInputElement.prototype && !matchMedia('(pointer: coarse)').matches)
type Tab = 'mine' | 'docs' | 'examples' | 'content'
const TABS: Record<Tab, string> = { mine: 'My designs', docs: 'Documents', examples: 'Examples', content: 'Content' }

export function DesignsDialog({ onClose, onOpen, onOpenDoc, onView, currentDoc, tab: first = 'mine' }: DesignsProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null), files = useRef<HTMLInputElement>(null)
  const [designs, setDesigns] = useState<Design[] | null>(null)
  const [versions, setVersions] = useState<Version[]>([])
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [places, setPlaces] = useState<Places>(new Map())
  const [tab, setTab] = useState<Tab>(first)
  // One search for all lists: what is not in one may be in another.
  const [query, setQuery] = useState('')
  const words = useMemo(() => wordsOf(query), [query])
  const packs = usePacks()
  const [examples, setExamples] = useState<typeof import('../cases/examples') | null>(null)
  // An import with designs or documents changed both here and in the file: what to do with each.
  const [pending, setPending] = useState<{ plan: ImportPlan; answer: (c: Record<string, Choice> | null) => void } | null>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const current = currentDoc ? null : getState().history.now.id

  const refresh = useCallback(async () => {
    try {
      setDesigns(await listDesigns())
      setDocs(await listDocs())
      setVersions(current ? await listVersions(current) : [])
    } catch { setDesigns([]); setDocs([]); say('Stored designs could not be read.') }
    // The lists do not wait for it.
    setPlaces(await placesNow())
  }, [current])
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); void refresh() }, [refresh])

  const open = async (d: Design) => { await onOpen(d); onClose() }
  const openDoc = async (d: Doc) => { await onOpenDoc(d); onClose() }
  const view = async (id: string) => { await onView(id); onClose() }
  // Where both sides changed, the person importing chooses, here in the dialog.
  const ask: Ask = (plan) => new Promise((answer) => { setChoices({}); setPending({ plan, answer: (c) => { setPending(null); answer(c) } }) })
  const importVersionsOf = async (versions: { lib: Library; known: Known }[], note = '') => {
    try {
      const results = await importVersions(versions, ask)
      if (!results) return false
      say(reportOf(results) + note)
      const { lib } = versions[0], first = lib.docs[0] ?? lib.designs[0]
      const id = results[0].idOf.get(first.id) ?? first.id
      if (lib.docs.length) { const d = (await listDocs()).find((x) => x.id === id); if (d) await openDoc(d) }
      else { const d = await loadDesign(id); if (d) await open(d) }
      return true
    } catch { say('The file could not be imported.'); return false }
  }
  const importFolder = async (folder: Folder, handle?: FileSystemDirectoryHandle) => {
    const { versions, roots, missing, unreadable } = await readAll(folder)
    if (!versions.length) { say(unreadable[0] ? `“${unreadable[0].path}” cannot be read. ${unreadable[0].reason}` : 'There is no RopeCanvas document in this folder.'); return }
    const gone = missing + unreadable.length
    const done = await importVersionsOf(versions, gone ? ` ${gone} ${gone === 1 ? 'part is' : 'parts are'} missing or cannot be read. If the folder is still syncing, import it again later.` : '')
    if (done && handle) await saveFolderLink({ id: roots[0], handle })
  }
  const orSay = async (job: () => Promise<void>) => {
    try { await job() } catch (e) { say(e instanceof FileError || e instanceof PackError || e instanceof ZipError || e instanceof FolderError ? e.message : 'The file could not be opened.') }
  }
  const importFile = (f: File) => orSay(async () => {
    if (isZip(new Uint8Array(await f.slice(0, 4).arrayBuffer()))) { await importFolder(folderOf(f.name, unzip(new Uint8Array(await f.arrayBuffer())))); return }
    const text = await f.text()
    // A content pack opened as a project file is installed.
    if (isPackFile(text)) {
      const p = await importPack(text)
      say(`Installed the content pack “${p.name}”.`)
      setTab('content')
      return
    }
    // A design, or a document with its drawings. What is here already is updated only where the file builds on it
    // (see model/exchange.ts).
    await importVersionsOf([{ lib: parseLibrary(text), known: knownIn(text) }])
  })
  const pickFolder = () => orSay(async () => {
    if (!canUseFolders()) { files.current!.click(); return }
    const handle = await chooseFolder('read')
    if (handle) await importFolder(folderAt(handle), handle)
  })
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
          {tab === 'docs' && FOLDERS && <button onClick={() => void pickFolder()}>Import folder</button>}
        </div>
        <input ref={file} type="file" accept=".json,.zip,application/json,application/zip" hidden aria-label="Project file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
        <input ref={(el) => { files.current = el; if (el) el.webkitdirectory = true }} type="file" hidden aria-label="Document folder" onChange={(e) => { const all = [...e.target.files ?? []]; e.target.value = ''; if (all.length) void orSay(() => importFolder(folderOfFiles(all))) }} />
      </div>
      {pending
        ? <div className="dialog-body"><Conflicts plan={pending.plan} choices={choices} onChoose={(key, c) => setChoices((x) => ({ ...x, [key]: c }))} onImport={() => pending.answer(choices)} onCancel={() => pending.answer(null)} /></div>
        : <>
            {tab === 'content' && <div className="dialog-body"><ContentList /></div>}
            {tab === 'examples' && <Suspense fallback={<p className="hint">Loading examples…</p>}><ExamplesList query={query} onQuery={setQuery} onOpen={view} /></Suspense>}
            {tab === 'mine' && designs && <MyDesigns places={places} designs={designs} docs={docs ?? []} topics={topics} known={known} versions={versions} query={query} words={words} onQuery={setQuery} current={current} onOpen={open} onChanged={refresh} />}
            {tab === 'docs' && docs && <MyDocuments places={places} docs={docs} topics={topics} known={known} query={query} words={words} onQuery={setQuery} current={currentDoc} onOpen={openDoc} onChanged={refresh} />}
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
