import { useEffect, useRef, useState } from 'react'
import type { HostProps } from '../../src/App'
import { useDocStore } from '../../src/document/store'
import { say, useStore } from '../../src/editor/store'
import { FileError } from '../../src/model/file-format'
import { newDesign } from '../../src/model/ops'
import { loadDesign, loadDoc } from '../../src/storage/db'
import { FolderError } from '../../src/storage/folders'
import { client, type Place } from './dav'
import { ENDING, contentOf, fileName, keyOf, linksOf, openFile, rootNow, save, saveAs, type Root, type Shown } from './sync'

/** The strip above the app: the way back to Files, what is open there, and saving to it. */
export function nextcloudBar(place: Place) {
  const dav = client(place), links = linksOf(place.user)
  // What Files asks for, once: afterwards a reload opens what was open last, as everywhere.
  const asked = new URLSearchParams(location.search)
  let begun = false

  return function Bar({ onOpen, onOpenDoc, onEditDrawing }: HostProps) {
    const { history: { now }, viewing } = useStore(), doc = useDocStore()
    const [busy, setBusy] = useState('')
    const [, again] = useState(0)
    const [changed, setChanged] = useState(false)
    const [folder, setFolder] = useState(asked.get('folder') ?? '/')
    const [naming, setNaming] = useState(false)

    const root = rootNow(links), link = root ? links.get(keyOf(root)) : undefined
    const show = async ({ of, id, drawing }: Shown) => {
      if (of === 'design') { const d = await loadDesign(id); if (d) await onOpen(d) }
      else { const d = await loadDoc(id); if (d) await onOpenDoc(d) }
      if (drawing) await onEditDrawing(drawing)
    }
    const run = async (what: string, job: () => Promise<void>) => {
      setBusy(what)
      try { await job() } catch (e) {
        const known = e instanceof FolderError || e instanceof FileError
        if (!known) console.error(e)
        say(known ? e.message : 'That did not work. Your work is saved on this device.')
      } finally { setBusy(''); again((n) => n + 1) }
    }
    const onSave = () => {
      if (link) void run('Saving…', async () => say(await save(dav, links, show) ?? 'Not saved in Nextcloud.'))
      else setNaming(true)
    }

    useEffect(() => {
      if (begun) return
      begun = true
      const path = asked.get('file')
      if (location.search) history.replaceState(null, '', location.pathname + location.hash)
      if (path) void run('Opening…', async () => { const r = await openFile(dav, links, path); if (r) { await show(r); if (r.report) say(r.report) } })
      else if (asked.has('folder')) void run('', () => onOpen(newDesign()))
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    // Comparing takes a moment in a long document, so it waits until the hand rests.
    const held = link?.held
    useEffect(() => {
      const t = setTimeout(() => { const r = rootNow(links); setChanged(!!r && held !== undefined && contentOf(r.lib) !== held) }, 400)
      return () => clearTimeout(t)
    }, [now, doc, held])

    const at = link?.path.lastIndexOf('/') ?? 0, isDoc = root?.of === 'doc'
    // A document's own folder, or the one that a drawing lies in.
    const dir = (link ? (isDoc ? link.path : link.path.slice(0, at)) : folder) || '/'
    return (
      <div className="nc-bar" role="region" aria-label="Nextcloud">
        <a href={`${place.files}?dir=${encodeURIComponent(dir)}`}>← Files</a>
        <span className="nc-file" title={link?.path}>{link ? (isDoc ? link.path.slice(at + 1) : link.path.slice(at + 1, -ENDING.length)) : viewing || doc?.viewing ? 'Example' : 'Not in Nextcloud yet'}</span>
        <span className="nc-state" role="status">{busy || (link ? (changed ? 'Changed since saved in Nextcloud' : 'Saved in Nextcloud') : '')}</span>
        <button onClick={onSave} disabled={!!busy || !root}>{link ? 'Save to Nextcloud' : 'Save to Nextcloud…'}</button>
        {naming && root && <SaveAs root={root} folder={folder} onClose={() => setNaming(false)} onSave={async (f, name) => {
          const done = await saveAs(dav, links, f, name)
          if (done) { setFolder(f); setNaming(false); again((n) => n + 1); say(done) }
          return !!done
        }} />}
      </div>
    )
  }
}

function SaveAs({ root, folder, onClose, onSave }: { root: Root; folder: string; onClose: () => void; onSave: (folder: string, name: string) => Promise<boolean> }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [dir, setDir] = useState(folder), [name, setName] = useState(fileName(root.title)), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  const submit = async () => {
    setBusy(true)
    try { setError((await onSave(dir, fileName(name))) ? '' : `There is a ${root.of === 'doc' ? 'folder' : 'file'} of this name already. Choose another name.`) } catch (e) { setError(e instanceof FolderError ? e.message : 'The file could not be saved.') }
    setBusy(false)
  }
  return (
    <dialog ref={ref} className="nc-dialog" aria-label="Save to Nextcloud" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <h2>Save to Nextcloud</h2>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></label>
        <label>Folder<input value={dir} onChange={(e) => setDir(e.target.value)} /></label>
        <p className="hint">{root.of === 'doc' ? 'The document gets a folder of this name there, with a file for each chapter, drawing and picture.' : 'A folder that is not there yet is created.'}</p>
        {error && <p className="nc-error" role="alert">{error}</p>}
        <div className="nc-buttons"><button className="primary" disabled={busy}>Save</button><button type="button" onClick={() => ref.current!.close()}>Cancel</button></div>
      </form>
    </dialog>
  )
}
