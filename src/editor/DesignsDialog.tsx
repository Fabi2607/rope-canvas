import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Scene } from '../draw/Scene'
import { stepBox, viewBox } from '../export/render'
import type { DocExample } from '../cases/examples'
import { copyOfBundle, newDoc, textIn, type Doc } from '../model/documents'
import { importReport, planImport, resolveImport, type Choice, type ImportPlan } from '../model/exchange'
import { FileError, knownIn, parseLibrary } from '../model/file-format'
import { newDesign, newId } from '../model/ops'
import { closeDoc, getDocState } from '../document/store'
import { PackError, isPackFile } from '../model/packs'
import { importPack } from '../packs/content'
import { ContentList } from './ContentList'
import type { Design } from '../model/types'
import { deleteDesign, deleteDoc, importLibrary, listDesigns, listDocs, listVersions, loadDesign, loadKnown, loadLibrary, saveDesign, storeImport, type Version } from '../storage/db'
import { getState, openDesign, say } from './store'

const ExamplesList = lazy(() => import('./ExamplesList'))

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export interface DesignsProps {
  onClose: () => void
  onOpen: (d: Design) => Promise<void>
  onOpenDoc: (d: Doc) => Promise<void>
  /** The open document, if any: it cannot be deleted. */
  currentDoc?: string
  tab?: Tab
}
type Tab = 'mine' | 'docs' | 'examples' | 'content'

const docTitle = (d: Doc) => textIn(d.title, d.languages[0], d.languages[0]) || (d.kind === 'handbook' ? 'Untitled handbook' : 'Untitled notice')

export function DesignsDialog({ onClose, onOpen, onOpenDoc, currentDoc, tab: first = 'mine' }: DesignsProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [designs, setDesigns] = useState<Design[] | null>(null)
  const [versions, setVersions] = useState<Version[]>([])
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [tab, setTab] = useState<Tab>(first)
  const [confirming, setConfirming] = useState<string | null>(null)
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
      // Where the import replaced the open drawing or document, the editors must not save the old one over it.
      const drawing = r.designs.find((x) => x.id === getState().history.now.id)
      if (drawing) openDesign(drawing)
      const shown = getDocState()?.history.now.id
      if (shown && r.docs.some((x) => x.id === shown)) closeDoc()
      say(importReport(r))
      const first = plan.file.docs[0] ?? plan.file.designs[0]
      const id = r.idOf.get(first.id) ?? first.id
      if (plan.file.docs.length) { const d = (await listDocs()).find((x) => x.id === id); if (d) await openDoc(d) }
      else { const d = await loadDesign(id); if (d) await open(d) }
    } catch { say('The file could not be imported.') }
  }
  const remove = async (d: Design) => { await deleteDesign(d.id); setConfirming(null); await refresh() }
  const removeDoc = async (d: Doc) => { await deleteDoc(d.id); setConfirming(null); await refresh() }
  // A design some document shows is kept from deletion by a warning.
  const usedBy = (id: string) => (docs ?? []).filter((x) => JSON.stringify(x.blocks).includes(`"${id}"`))

  return (
    <dialog ref={ref} className="designs" aria-label="Designs" onClose={onClose}>
      <div className="dialog-top">
        <h1>Designs</h1>
        <div className="segments" role="group" aria-label="Show">
          <button aria-pressed={tab === 'mine'} onClick={() => setTab('mine')}>My designs</button>
          <button aria-pressed={tab === 'docs'} onClick={() => setTab('docs')}>Documents</button>
          <button aria-pressed={tab === 'examples'} onClick={() => setTab('examples')}>Examples</button>
          <button aria-pressed={tab === 'content'} onClick={() => setTab('content')}>Content</button>
        </div>
        {tab === 'docs'
          ? <><button className="primary" onClick={() => openDoc(newDoc())}>New notice</button><button onClick={() => openDoc(newDoc('handbook'))}>New handbook</button></>
          : <button className="primary" onClick={() => open(newDesign())}>New design</button>}
        <button onClick={() => file.current!.click()}>Import project file</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Project file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
        <button onClick={() => ref.current!.close()}>Close</button>
      </div>
      {pending && <Conflicts plan={pending} choices={choices} onChoose={(key, c) => setChoices((x) => ({ ...x, [key]: c }))} onImport={() => void finish(pending, choices)} onCancel={() => setPending(null)} />}
      {!pending && tab === 'content' && <ContentList />}
      {!pending && tab === 'examples' && <Suspense fallback={<p className="hint">Loading examples…</p>}><ExamplesList onOpen={open} onOpenDoc={openExample} /></Suspense>}
      {!pending && tab === 'mine' && <ul className="design-list">
        {designs?.map((d) => (
          <li key={d.id}>
            <button className="design" onClick={() => open(d)} aria-current={d.id === current || undefined}>
              <svg viewBox={viewBox(stepBox(d, d.steps[0]))} aria-hidden="true"><Scene items={d.steps[0].items} layers={d.layers} /></svg>
              <b>{d.title || 'Untitled method'}</b>
              <span>{d.steps.length} {d.steps.length === 1 ? 'step' : 'steps'}, {when(d.updated)}</span>
            </button>
            <div className="buttons">
              <button onClick={async () => { await saveDesign({ ...d, id: newId(), title: `${d.title} (copy)`, updated: Date.now() }); await refresh() }}>Duplicate</button>
              {d.id !== current && (confirming === d.id
                ? <button className="danger" onClick={() => remove(d)} title={usedBy(d.id).length ? `Used in ${usedBy(d.id).map(docTitle).join(', ')}` : undefined}>{usedBy(d.id).length ? 'Delete, though a document uses it' : 'Delete for good'}</button>
                : <button onClick={() => setConfirming(d.id)}>Delete</button>)}
            </div>
          </li>
        ))}
      </ul>}
      {!pending && tab === 'docs' && <ul className="design-list doc-list">
        {docs?.length === 0 && <li className="hint">No documents yet. A notice puts figures from your designs together with text, warnings and an equipment list.</li>}
        {docs?.map((d) => (
          <li key={d.id}>
            <button className="design" onClick={() => openDoc(d)} aria-current={d.id === currentDoc || undefined}>
              <b>{docTitle(d)}</b>
              <span>{d.kind === 'handbook' ? `Handbook, ${d.blocks.filter((b) => b.type === 'include').length} chapters` : `${d.blocks.length} ${d.blocks.length === 1 ? 'block' : 'blocks'}`}, {d.meta.status === 'approved' ? 'approved' : 'draft'}, {when(d.updated)}</span>
            </button>
            <div className="buttons">
              {d.id !== currentDoc && (confirming === d.id
                ? <button className="danger" onClick={() => removeDoc(d)}>Delete for good</button>
                : <button onClick={() => setConfirming(d.id)}>Delete</button>)}
            </div>
          </li>
        ))}
      </ul>}
      {!pending && tab === 'mine' && versions.length > 0 && (
        <details className="versions">
          <summary>Earlier versions of the open design ({versions.length})</summary>
          <ul>{versions.map((v) => <li key={v.key}><span>{when(v.saved)}, {v.design.steps.length} {v.design.steps.length === 1 ? 'step' : 'steps'}</span><button onClick={() => open({ ...v.design, updated: Date.now() })}>Restore</button></li>)}</ul>
        </details>
      )}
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
