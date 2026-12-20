import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Scene } from '../draw/Scene'
import { stepBox, viewBox } from '../export/render'
import { FileError, parseFile } from '../model/file-format'
import { newDesign, newId } from '../model/ops'
import type { Design } from '../model/types'
import { deleteDesign, listDesigns, listVersions, saveDesign, type Version } from '../storage/db'
import { getState, say } from './store'

const ExamplesList = lazy(() => import('./ExamplesList'))

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function DesignsDialog({ onClose, onOpen }: { onClose: () => void; onOpen: (d: Design) => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [designs, setDesigns] = useState<Design[] | null>(null)
  const [versions, setVersions] = useState<Version[]>([])
  const [tab, setTab] = useState<'mine' | 'examples'>('mine')
  const [confirming, setConfirming] = useState<string | null>(null)
  const current = getState().history.now.id

  const refresh = useCallback(async () => {
    try {
      setDesigns(await listDesigns())
      setVersions(await listVersions(current))
    } catch { setDesigns([]); say('Stored designs could not be read.') }
  }, [current])
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); void refresh() }, [refresh])

  const open = async (d: Design) => { await onOpen(d); onClose() }
  const importFile = async (f: File) => {
    try {
      const d = parseFile(await f.text())
      // Never overwrite a stored design: an import with a known id becomes a copy.
      const taken = (await listDesigns()).some((x) => x.id === d.id)
      await open(taken ? { ...d, id: newId(), title: `${d.title} (imported)`, updated: Date.now() } : d)
    } catch (e) { say(e instanceof FileError ? e.message : 'The file could not be opened.') }
  }
  const remove = async (d: Design) => { await deleteDesign(d.id); setConfirming(null); await refresh() }

  return (
    <dialog ref={ref} className="designs" aria-label="Designs" onClose={onClose}>
      <div className="dialog-top">
        <h1>Designs</h1>
        <div className="segments" role="group" aria-label="Show">
          <button aria-pressed={tab === 'mine'} onClick={() => setTab('mine')}>My designs</button>
          <button aria-pressed={tab === 'examples'} onClick={() => setTab('examples')}>Examples</button>
        </div>
        <button className="primary" onClick={() => open(newDesign())}>New design</button>
        <button onClick={() => file.current!.click()}>Import project file</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Project file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
        <button onClick={() => ref.current!.close()}>Close</button>
      </div>
      {tab === 'examples' && <Suspense fallback={<p className="hint">Loading examples…</p>}><ExamplesList onOpen={open} /></Suspense>}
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
                ? <button className="danger" onClick={() => remove(d)}>Delete for good</button>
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
