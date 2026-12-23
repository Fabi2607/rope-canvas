import { ownDocExamples } from '../examples/documents'
import { OWN } from '../examples/own'
import type { Block, Doc, Library } from '../model/documents'
import { zRigExample } from '../examples/z-rig'
import { newId } from '../model/ops'
import { find, wordsOf } from '../model/search'
import type { Design } from '../model/types'
import { installedPacks } from '../packs/install'
import { CASES } from './index'
import { GROUPS } from './kit'

/** The examples shown in the app: our own drawings, every reference case, and those of the installed content packs. */
export interface Example { id: string; group: string; source: string; design: Design }

const NOT_GUIDANCE = 'Example drawing. Not operational guidance.'
const starter = zRigExample()
/** A copy of an example is filed under the example's topic. */
const filed = (e: Example): Example => ({ ...e, design: { ...e.design, topic: e.group } })
const BUILT_IN: Example[] = [
  { id: 'z-rig', group: 'Hauling and lowering', source: 'RopeCanvas', design: starter },
  ...OWN.map((e): Example => ({ ...e, source: 'RopeCanvas', design: { ...e.design, author: 'RopeCanvas example', notes: NOT_GUIDANCE } })),
  ...CASES.map((c): Example => {
    const source = c.credit
    const notes = [`Redrawn after: ${source}.`, c.simplified ? `Simplified: ${c.simplified}` : '', NOT_GUIDANCE].filter(Boolean).join('\n')
    return { id: c.id, group: c.group, source, design: { ...c.design, notes } }
  }),
].map(filed)

/** A pack's example says where it comes from and that it is no guidance, whatever its own notes say. */
const fromPacks = (): Example[] => installedPacks().flatMap((p) => p.examples.map((e): Example => {
  const notes = e.design.notes.includes('Not operational guidance.') ? e.design.notes : [e.design.notes, NOT_GUIDANCE].filter(Boolean).join('\n')
  return { id: `${p.id}.${e.id}`, group: e.group, source: e.source || p.name, design: { ...e.design, notes } }
})).map(filed)

/** Worked out again only when the installed packs change. */
function memo<T>(make: () => T): () => T {
  let seen: unknown = null, value: T
  return () => { const now = installedPacks(); if (now !== seen) { seen = now; value = make() } return value }
}

export const examples = memo((): Example[] => [...BUILT_IN, ...fromPacks()])

/** The headings of the examples library: ours in our order, then those of the packs. */
export const groups = memo((): string[] => [...new Set<string>([...GROUPS, ...examples().map((e) => e.group)])].filter((g) => examples().some((e) => e.group === g)))

/** A document in the examples: our own, or one per group of reference cases or of a pack's examples. */
export interface DocExample { id: string; title: string; kind: Doc['kind']; source: string; root: string; lib: Library }

/** The examples of one group as a notice: a heading and the method for each, and where they come from. */
function noticeOf(group: string, here: Example[]): DocExample {
  const id = `notice-${group}`.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const designs = here.map((e) => e.design)
  const sources = [...new Set(here.map((e) => e.source))]
  const blocks: Block[] = [
    ...(sources.some((s) => s !== 'RopeCanvas') ? [{ type: 'paragraph', id: 'source', text: { en: `Redrawn after: ${sources.join('; ')}.` } } as Block] : []),
    { type: 'callout', id: 'example', tone: 'note', text: { en: 'Example document. Not operational guidance.' } },
    ...here.flatMap((_, i): Block[] => [
      { type: 'heading', id: `h${i}`, level: 2, text: { en: designs[i].title } },
      { type: 'method', id: `m${i}`, design: designs[i].id },
    ]),
  ]
  const doc: Doc = { id, kind: 'notice', title: { en: group }, languages: ['en'], topic: group, blocks, updated: 0, meta: { author: 'RopeCanvas example', revision: '', status: 'draft', approvedBy: '', validFrom: '', organisation: '' } }
  return { id, title: group, kind: 'notice', source: sources.length === 1 ? sources[0] : here[0].source, root: id, lib: { designs, docs: [doc], releases: [], pictures: [] } }
}

const design = (id: string) => BUILT_IN.find((e) => e.id === id)!.design
const own = ownDocExamples({ zRig: design('z-rig'), tripod: design('tripod-lower'), dropLoop: design('drop-loop') })
const ours = new Set(['z-rig', ...OWN.map((e) => e.id)])

export const docExamples = memo((): DocExample[] => {
  // Reference cases and pack examples make a notice of each group; our own drawings are in our own documents already.
  const cited = examples().filter((e) => !ours.has(e.id))
  return [
    ...own.map((x): DocExample => {
      const root = x.lib.docs.find((d) => d.id === x.root)!
      return { ...x, title: root.title.en ?? '', kind: root.kind, source: 'RopeCanvas' }
    }),
    ...[...new Set(cited.map((e) => e.group))].map((g) => noticeOf(g, cited.filter((e) => e.group === g))),
  ]
})

export function findDocExamples(query: string): DocExample[] {
  const words = wordsOf(query)
  return docExamples().filter((x) => find(words, { title: x.title, more: [x.source, ...x.lib.designs.map((d) => d.title)] }))
}

/** A new design of the user's own; the example stays as it is. */
export const copyOfExample = (e: Example): Design => ({ ...e.design, id: newId(), updated: Date.now(), steps: e.design.steps.map((s) => ({ ...s, id: newId() })) })

export function findExamples(query: string): Example[] {
  const words = wordsOf(query)
  return examples().filter((e) => find(words, { title: e.design.title, more: [e.group, e.source, ...e.design.steps.map((s) => s.title)] }))
}
