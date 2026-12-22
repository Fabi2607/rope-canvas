import { ownDocExamples } from '../examples/documents'
import { OWN } from '../examples/own'
import type { Block, Doc, Library } from '../model/documents'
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

const design = (id: string) => EXAMPLES.find((e) => e.id === id)!.design

/** A document in the examples: our own, or one per group of reference cases from one source. */
export interface DocExample { id: string; title: string; kind: Doc['kind']; source: string; root: string; lib: Library }

/** The reference cases of one source and group as a notice: a heading and the method for each, and where they come from. */
function noticeOf(group: string, cases: typeof CASES): DocExample {
  const id = `notice-${cases[0].source}-${group}`.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const designs = cases.map((c) => design(c.id))
  const blocks: Block[] = [
    { type: 'paragraph', id: 'source', text: { en: `Redrawn after: ${[...new Set(cases.map((c) => c.credit))].join('; ')}.` } },
    { type: 'callout', id: 'example', tone: 'note', text: { en: 'Example document. Not operational guidance.' } },
    ...cases.flatMap((_, i): Block[] => [
      { type: 'heading', id: `h${i}`, level: 2, text: { en: designs[i].title } },
      { type: 'method', id: `m${i}`, design: designs[i].id },
    ]),
  ]
  const doc: Doc = { id, kind: 'notice', title: { en: group }, languages: ['en'], blocks, updated: 0, meta: { author: 'RopeCanvas example', revision: '', status: 'draft', approvedBy: '', validFrom: '' } }
  return { id, title: group, kind: 'notice', source: cases[0].source, root: id, lib: { designs, docs: [doc], releases: [] } }
}

const own = ownDocExamples({ zRig: starter, tripod: design('tripod-lower'), dropLoop: design('drop-loop') })
const groups = [...new Map(CASES.map((c) => [`${c.source}\n${c.group}`, c])).values()]
export const DOC_EXAMPLES: DocExample[] = [
  ...own.map((x): DocExample => {
    const root = x.lib.docs.find((d) => d.id === x.root)!
    return { ...x, title: root.title.en ?? '', kind: root.kind, source: 'RopeCanvas' }
  }),
  ...groups.map((first) => noticeOf(first.group, CASES.filter((c) => c.source === first.source && c.group === first.group))),
]

export function findDocExamples(query: string): DocExample[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return DOC_EXAMPLES.filter((x) => {
    const hay = `${x.title} ${x.source} ${x.lib.designs.map((d) => d.title).join(' ')}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** A new design of the user's own; the example stays as it is. */
export const copyOfExample = (e: Example): Design => ({ ...e.design, id: newId(), updated: Date.now(), steps: e.design.steps.map((s) => ({ ...s, id: newId() })) })

export function findExamples(query: string): Example[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return EXAMPLES.filter((e) => {
    const hay = `${e.design.title} ${e.group} ${e.source} ${e.design.steps.map((s) => s.title).join(' ')}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
