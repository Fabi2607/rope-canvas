import { OWN } from '../examples/own'
import { zRigExample } from '../examples/z-rig'
import { newId } from '../model/ops'
import type { Design } from '../model/types'
import { CASES } from './index'
import type { Group } from './kit'

/** The examples shown in the app: our own drawings and every reference case. */
export interface Example { id: string; group: Group; source: string; design: Design }

const starter = zRigExample()
export const EXAMPLES: Example[] = [
  { id: 'z-rig', group: 'Hauling and lowering', source: 'RopeCanvas', design: starter },
  ...OWN.map((e): Example => ({ ...e, source: 'RopeCanvas', design: { ...e.design, author: 'RopeCanvas example', notes: 'Example drawing. Not operational guidance.' } })),
  ...CASES.map((c): Example => {
    const source = c.credit
    const notes = [`Redrawn after: ${source}.`, c.simplified ? `Simplified: ${c.simplified}` : '', 'Example drawing. Not operational guidance.'].filter(Boolean).join('\n')
    return { id: c.id, group: c.group, source, design: { ...c.design, notes } }
  }),
]

/** A new design of the user's own; the example stays as it is. */
export const copyOfExample = (e: Example): Design => ({ ...e.design, id: newId(), updated: Date.now(), steps: e.design.steps.map((s) => ({ ...s, id: newId() })) })

export function findExamples(query: string): Example[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return EXAMPLES.filter((e) => {
    const hay = `${e.design.title} ${e.group} ${e.source} ${e.design.steps.map((s) => s.title).join(' ')}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
