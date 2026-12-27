import { closeDoc, getDocState } from '../document/store'
import type { Doc } from '../model/documents'
import { resolveImport, type Choice, type ImportPlan, type ImportResult } from '../model/exchange'
import type { Design } from '../model/types'
import { saveDesign, saveDoc, storeImport } from '../storage/db'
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
