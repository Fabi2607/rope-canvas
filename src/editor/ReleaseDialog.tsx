import { useEffect, useRef, useState } from 'react'
import { releaseDesign, type Release } from '../model/documents'
import { listReleases, saveDesign, saveReleases } from '../storage/db'
import { getState, say } from './store'

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/**
 * Releases the open drawing: a numbered copy that documents can show while the drawing changes. Approving a document
 * releases its drawings by itself; this is for releasing one on its own, with a note.
 */
export function ReleaseDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const d = getState().history.now
  const [releases, setReleases] = useState<Release[] | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal()
    listReleases('design', d.id).then((r) => setReleases(r.sort((a, b) => b.number - a.number)), () => setReleases([]))
  }, [d.id])
  const lib = { designs: [d], docs: [], releases: releases ?? [], pictures: [] }
  const next = releases && releaseDesign(lib, d, note.trim())
  const release = async () => {
    if (!next) return
    try {
      await saveDesign(d)
      await saveReleases([next])
      say(`Released as release ${next.number}.`)
      ref.current!.close()
    } catch { say('The release could not be stored.') }
  }
  return (
    <dialog ref={ref} className="designs release" aria-label="Release this drawing" onClose={onClose}>
      <div className="dialog-top">
        <h1>Release “{d.title || 'Untitled method'}”</h1>
        <button onClick={() => ref.current!.close()}>Close</button>
      </div>
      <p className="hint">A release is a numbered copy of the drawing as it is now. Documents that show it keep showing the release until you update them, so later changes do not slip into an approved document.</p>
      {releases && (next ? (
        <div className="release-form">
          <label className="field"><span>What changed</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={releases.length ? 'e.g. Moved the anchor' : 'e.g. First issue'} /></label>
          <button className="primary" onClick={release}>Release as release {next.number}</button>
        </div>
      ) : <p>This drawing is unchanged since release {releases[0]?.number}.</p>)}
      {releases && releases.length > 0 && (
        <>
          <h2>Releases</h2>
          <ol className="release-list">{releases.map((r) => <li key={r.number}><b>{r.number}</b><span>{when(r.saved)}{r.note ? `: ${r.note}` : ''}</span></li>)}</ol>
        </>
      )}
    </dialog>
  )
}
