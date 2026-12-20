import { zRigExample } from '../examples/z-rig'
import { newId } from '../model/ops'
import type { Design } from '../model/types'
import { CASES } from './index'
import type { Case } from './kit'

/** The examples shown in the app: the starter drawing and every reference case. */
export interface Example { id: string; group: Group; source: string; design: Design }

export const GROUPS = ['Hauling and lowering', 'Anchors and connectors', 'Caving: moving on rope', 'Caving: rigging and knots', 'Caving: choosing carabiners', 'Symbols and communication', 'Tensioning a tyrolean', 'Tyrolean: sag under load', 'Tyrolean: fall tests'] as const
export type Group = (typeof GROUPS)[number]

const CAVE_GROUPS: Record<string, Group> = {
  'counterweight-haul': 'Hauling and lowering', 'shaft-exit': 'Hauling and lowering', 'shaft-teams': 'Hauling and lowering',
  'carabiner-strength': 'Anchors and connectors', 'loading-directions': 'Anchors and connectors', 'load-sharing-anchor': 'Anchors and connectors',
  'badly-equalised-anchor': 'Anchors and connectors', 'glue-in-notch': 'Anchors and connectors',
  'rebelay-descent': 'Caving: moving on rope', 'rebelay-ascent': 'Caving: moving on rope', 'short-down-climb': 'Caving: moving on rope', 'single-ascender': 'Caving: moving on rope', 'tying-off-the-stop': 'Caving: moving on rope',
  knots: 'Caving: rigging and knots', 'friction-hitches': 'Caving: rigging and knots', 'equipping-a-pitch': 'Caving: rigging and knots', 'emergency-load': 'Hauling and lowering',
  'carabiner-basics': 'Caving: choosing carabiners', 'carabiners-for-anchors': 'Caving: choosing carabiners', 'carabiners-for-hauling': 'Caving: choosing carabiners', 'carabiners-for-lanyards': 'Caving: choosing carabiners', 'dangerous-loading': 'Caving: choosing carabiners',
  legend: 'Symbols and communication', 'mesh-network': 'Symbols and communication',
}
function groupOf(c: Case): Group {
  if (c.source !== 'Tyrolean tech tip') {
    const group = CAVE_GROUPS[c.id]
    if (!group) throw new Error(`Example ${c.id} has no group`)
    return group
  }
  return c.id.startsWith('sag-') ? 'Tyrolean: sag under load' : c.id.startsWith('fall') ? 'Tyrolean: fall tests' : 'Tensioning a tyrolean'
}
const sourceOf = (c: Case) => (c.source === 'Caving tech tip' ? `Petzl caving tech tip “${c.figure}”` : c.source === 'Cave rescue handbook' ? `Cave Rescue handbook, figure ${c.figure}` : `Petzl tyrolean tech tip, ${c.figure.toLowerCase()}`)

const starter = zRigExample()
export const EXAMPLES: Example[] = [
  { id: 'z-rig', group: 'Hauling and lowering', source: 'RopeCanvas', design: starter },
  ...CASES.map((c): Example => {
    const source = sourceOf(c)
    const notes = [`Redrawn after: ${source}.`, c.simplified ? `Simplified: ${c.simplified}` : '', 'Example drawing. Not operational guidance.'].filter(Boolean).join('\n')
    return { id: c.id, group: groupOf(c), source, design: { ...c.design, notes } }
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
