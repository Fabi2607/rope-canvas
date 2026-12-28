import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { closeDoc, getDocState } from '../document/store'
import type { Doc, Library } from '../model/documents'
import { importReport, planImport, resolveImport, type Choice, type ImportPlan, type ImportResult } from '../model/exchange'
import type { Known } from '../model/file-format'
import { pictureFrom, readFolder, isProjectFile, type FolderRead } from '../model/folder'
import type { Design } from '../model/types'
import { loadKnown, loadLibrary, saveDesign, saveDoc, storeImport } from '../storage/db'
import { each, type Folder, type Progress } from '../storage/folders'
import { when } from './MyDesigns'
import { docTitle } from './shelves'
import { getState, openDesign } from './store'

/** Carries out an import, and keeps the editors from saving what they had open over it. An open document it replaces is closed. */
export async function storePlan(plan: ImportPlan, chosen: Record<string, Choice>): Promise<ImportResult> {
  const r = resolveImport(plan, chosen)
  await storeImport(r)
  // Where the import replaced the open drawing or document, the editors must not save the old one over it. They may
  // have done so while the import was stored: once they are off the old one, what the import brought is saved again.
  const drawing = r.designs.find((x) => x.id === getState().history.now.id)
  if (drawing) { openDesign(drawing); await saveDesign(drawing) }
  const shown = getDocState()?.history.now.id, replaced = r.docs.find((x) => x.id === shown)
  if (replaced) { closeDoc(); await saveDoc(replaced) }
  return r
}

/** Asks what to keep of what changed on both sides; null if the user cancels. */
export type Ask = (plan: ImportPlan) => Promise<Record<string, Choice> | null>

/** Imports what a folder holds: its documents with all they use, then further versions of parts of them. Null if the user cancels. */
export async function importVersions(versions: { lib: Library; known: Known }[], ask: Ask): Promise<ImportResult[] | null> {
  const out: ImportResult[] = []
  for (const { lib, known } of versions) {
    const plan = planImport(await loadLibrary(), await loadKnown(), lib, known)
    const choices = plan.items.some((x) => x.action === 'conflict') ? await ask(plan) : {}
    if (!choices) return null
    out.push(await storePlan(plan, choices))
  }
  return out
}
/** One report for imports that belong together. */
export function reportOf(results: ImportResult[]): string {
  const counts = { ...results[0].counts }
  for (const r of results.slice(1)) for (const k of Object.keys(counts) as (keyof typeof counts)[]) counts[k] += r.counts[k]
  return importReport({ ...results[0], counts })
}

/** Reads a folder, with the pictures that are not here yet. */
export async function readAll(folder: Folder, progress?: Progress): Promise<FolderRead & { files: Awaited<ReturnType<Folder['list']>> }> {
  const files = await folder.list(), texts = new Map<string, string>()
  const projects = files.filter((f) => isProjectFile(f.path))
  let done = 0, all = projects.length
  const one = () => progress?.('read', ++done, all)
  await each(projects, async ({ path }) => { texts.set(path, new TextDecoder().decode(await folder.read(path))); one() })
  const here = new Set((await loadLibrary()).pictures.map((p) => p.id))
  const read = readFolder(files, texts, (id) => here.has(id))
  all += read.wanted.length
  await each(read.wanted, async (id) => {
    const at = read.pictures.get(id)!, p = pictureFrom(id, at, await folder.read(at.path))
    if (p) read.versions[0].lib.pictures.push(p)
    else read.unreadable.push({ path: at.path, reason: 'This picture was changed, or has not arrived in full.' })
    one()
  })
  return { ...read, files }
}

let asking: { plan: ImportPlan; answer: (c: Record<string, Choice> | null) => void } | null = null
const listeners = new Set<() => void>()
const setAsking = (a: typeof asking) => { asking = a; listeners.forEach((l) => l()) }
/** Asks in a dialog of its own, over whatever is open. */
export const askInDialog: Ask = (plan) => new Promise((yes) => setAsking({ plan, answer: (c) => { setAsking(null); yes(c) } }))

export function ConflictDialog() {
  const now = useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => asking)
  return now && <Question {...now} />
}
function Question({ plan, answer }: NonNullable<typeof asking>) {
  const ref = useRef<HTMLDialogElement>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="release conflicts" aria-label="Changed on both sides" onCancel={(e) => { e.preventDefault(); answer(null) }}>
      <Conflicts plan={plan} choices={choices} onChoose={(key, c) => setChoices((x) => ({ ...x, [key]: c }))} onImport={() => answer(choices)} onCancel={() => answer(null)} />
    </dialog>
  )
}

const titleOf = (x: Design | Doc) => ('steps' in x ? x.title : docTitle(x))

/** The designs and documents changed both here and in the file being imported, each with what to keep. */
export function Conflicts({ plan, choices, onChoose, onImport, onCancel }: {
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
