import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Scene } from '../draw/Scene'
import { stepBox, viewBox } from '../export/render'
import type { DocExample } from '../cases/examples'
import { copyOfBundle, newDoc, textIn, type Doc } from '../model/documents'
import { FileError, parseFile, parseLibrary } from '../model/file-format'
import { newDesign, newId } from '../model/ops'
import { PackError, isPackFile } from '../model/packs'
import { importPack } from '../packs/content'
import { ContentList } from './ContentList'
import type { Design } from '../model/types'
import { deleteDesign, deleteDoc, importLibrary, listDesigns, listDocs, listVersions, saveDesign, type Version } from '../storage/db'
import { getState, say } from './store'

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
      const lib = parseLibrary(text)
      if (lib.docs.length) {
        // A document with its drawings. Copies already here are kept unless the file's are newer.
        await importLibrary(lib)
        await openDoc((await listDocs()).find((d) => d.id === lib.docs[0].id) ?? lib.docs[0])
        return
      }
      const d = parseFile(text)
      // Never overwrite a stored design: an import with a known id becomes a copy.
      const taken = (await listDesigns()).some((x) => x.id === d.id)
      await open(taken ? { ...d, id: newId(), title: `${d.title} (imported)`, updated: Date.now() } : d)
    } catch (e) { say(e instanceof FileError || e instanceof PackError ? e.message : 'The file could not be opened.') }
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
      {tab === 'content' && <ContentList />}
      {tab === 'examples' && <Suspense fallback={<p className="hint">Loading examples…</p>}><ExamplesList onOpen={open} onOpenDoc={openExample} /></Suspense>}
      {tab === 'mine' && <ul className="design-list">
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
      {tab === 'docs' && <ul className="design-list doc-list">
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
      {tab === 'mine' && versions.length > 0 && (
        <details className="versions">
          <summary>Earlier versions of the open design ({versions.length})</summary>
          <ul>{versions.map((v) => <li key={v.key}><span>{when(v.saved)}, {v.design.steps.length} {v.design.steps.length === 1 ? 'step' : 'steps'}</span><button onClick={() => open({ ...v.design, updated: Date.now() })}>Restore</button></li>)}</ul>
        </details>
      )}
    </dialog>
  )
}
