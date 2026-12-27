import { useEffect, useRef, useState } from 'react'
import type { HostProps } from '../../src/App'
import { useDocStore } from '../../src/document/store'
import { Conflicts } from '../../src/editor/importing'
import { say, useStore } from '../../src/editor/store'
import type { Choice, ImportPlan, Kind } from '../../src/model/exchange'
import { FileError } from '../../src/model/file-format'
import { newDesign } from '../../src/model/ops'
import { loadDesign, loadDoc } from '../../src/storage/db'
import { DavError, client, type Place } from './dav'
import { ENDING, contentOf, fileName, keyOf, linksOf, openFile, rootNow, saveAs, saveFile, type Ask } from './sync'

/** The strip above the app: the way back to Files, which file is open, and saving to it. */
export function nextcloudBar(place: Place) {
  const dav = client(place), links = linksOf(place.user)
  // What Files asks for, once: afterwards a reload opens what was open last, as everywhere.
  const asked = new URLSearchParams(location.search)
  let begun = false

  return function Bar({ onOpen, onOpenDoc }: HostProps) {
    const now = useStore().history.now, viewing = useStore().viewing, doc = useDocStore()
    const [busy, setBusy] = useState('')
    const [, again] = useState(0)
    const [changed, setChanged] = useState(false)
    const [folder, setFolder] = useState(asked.get('folder') ?? '/')
    const [naming, setNaming] = useState(false)
    const [question, setQuestion] = useState<{ plan: ImportPlan; answer: (c: Record<string, Choice> | null) => void } | null>(null)

    const root = rootNow()
    const link = root ? links.get(keyOf(root)) : undefined
    const ask: Ask = (plan) => new Promise((answer) => setQuestion({ plan, answer: (c) => { setQuestion(null); answer(c) } }))
    const show = async ({ of, id }: { of: Kind; id: string }) => {
      if (of === 'design') { const d = await loadDesign(id); if (d) await onOpen(d) }
      else { const d = await loadDoc(id); if (d) await onOpenDoc(d) }
    }
    const run = async (what: string, job: () => Promise<void>) => {
      setBusy(what)
      try { await job() } catch (e) {
        if (!(e instanceof DavError || e instanceof FileError)) console.error(e)
        say(e instanceof DavError || e instanceof FileError ? e.message : 'That did not work. Your work is saved on this device.')
      } finally { setBusy(''); again((n) => n + 1) }
    }
    const save = () => {
      if (!link) { setNaming(true); return }
      void run('Saving…', async () => {
        const r = await saveFile(dav, links, ask, show)
        say(r === 'saved' ? 'Saved in Nextcloud.' : r === 'merged' ? 'Somebody else had saved this file, too. It is up to date now.' : 'Not saved in Nextcloud.')
      })
    }

    useEffect(() => {
      if (begun) return
      begun = true
      const path = asked.get('file')
      if (location.search) history.replaceState(null, '', location.pathname + location.hash)
      if (path) void run('Opening…', async () => { const r = await openFile(dav, links, path, ask); if (r) await show(r) })
      else if (asked.has('folder')) void run('', () => onOpen(newDesign()))
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    // Comparing takes a moment in a long document, so it waits until the hand rests.
    const held = link?.held
    useEffect(() => {
      const t = setTimeout(() => { const r = rootNow(); setChanged(!!r && held !== undefined && contentOf(r.lib) !== held) }, 400)
      return () => clearTimeout(t)
    }, [now, doc, held])

    const at = link?.path.lastIndexOf('/') ?? 0
    const dir = (link ? link.path.slice(0, at) : folder) || '/'
    return (
      <div className="nc-bar" role="region" aria-label="Nextcloud">
        <a href={`${place.files}?dir=${encodeURIComponent(dir)}`}>← Files</a>
        <span className="nc-file" title={link?.path}>{link ? link.path.slice(at + 1, -ENDING.length) : viewing || doc?.viewing ? 'Example' : 'Not in Nextcloud yet'}</span>
        <span className="nc-state" role="status">{busy || (link ? (changed ? 'Changed since saved in Nextcloud' : 'Saved in Nextcloud') : '')}</span>
        <button onClick={save} disabled={!!busy || !root}>{link ? 'Save to Nextcloud' : 'Save to Nextcloud…'}</button>
        {naming && root && <SaveAs title={root.title} folder={folder} onClose={() => setNaming(false)} onSave={async (f, name) => {
          const done = await saveAs(dav, links, f, name)
          if (done) { setFolder(f); setNaming(false); again((n) => n + 1); say('Saved in Nextcloud.') }
          return done
        }} />}
        {question && <Question {...question} />}
      </div>
    )
  }
}

function SaveAs({ title, folder, onClose, onSave }: { title: string; folder: string; onClose: () => void; onSave: (folder: string, name: string) => Promise<boolean> }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [dir, setDir] = useState(folder), [name, setName] = useState(fileName(title)), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  const submit = async () => {
    setBusy(true)
    try { setError((await onSave(dir, fileName(name))) ? '' : 'There is a file of this name already. Choose another name.') } catch (e) { setError(e instanceof DavError ? e.message : 'The file could not be saved.') }
    setBusy(false)
  }
  return (
    <dialog ref={ref} className="nc-dialog" aria-label="Save to Nextcloud" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <h2>Save to Nextcloud</h2>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></label>
        <label>Folder<input value={dir} onChange={(e) => setDir(e.target.value)} /></label>
        <p className="hint">A folder that is not there yet is created.</p>
        {error && <p className="nc-error" role="alert">{error}</p>}
        <div className="nc-buttons"><button className="primary" disabled={busy}>Save</button><button type="button" onClick={() => ref.current!.close()}>Cancel</button></div>
      </form>
    </dialog>
  )
}

function Question({ plan, answer }: { plan: ImportPlan; answer: (c: Record<string, Choice> | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="nc-dialog wide" aria-label="Changed by somebody else" onCancel={(e) => { e.preventDefault(); answer(null) }}>
      <p>Somebody else changed this file in Nextcloud. If you keep both, theirs gets a file of its own beside it.</p>
      <Conflicts plan={plan} choices={choices} onChoose={(key, c) => setChoices((x) => ({ ...x, [key]: c }))} onImport={() => answer(choices)} onCancel={() => answer(null)} />
    </dialog>
  )
}
