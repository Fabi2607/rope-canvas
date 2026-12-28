import type { Block, Doc, Library, Release } from './documents'
import { KNOWN_KEEP, fingerprint, type Known } from './file-format'
import { newId } from './ops'
import type { Design } from './types'

/**
 * Exchanging designs and documents through files. Every design and document keeps the fingerprints of the states it
 * has been exchanged in (`Known`): exporting adds the state it is sent in, importing keeps both sides'. An import then
 * tells for each one that is here already which side changed since: when the state here is one the file knows, only
 * the file changed; when the file's state is one known here, only this side did; otherwise both did, and the person
 * importing chooses. Someone may also have gone back to an earlier state, which both sides know: the last state exchanged
 * here then tells whether this side changed since.
 */

export type Kind = 'design' | 'doc'
type Item = { of: 'design'; item: Design } | { of: 'doc'; item: Doc }

export const knownKey = (of: Kind, id: string) => `${of}:${id}`

/** What an import does with one design or document of the file. */
export type Action =
  /** Not here yet: it is added. */
  | 'add'
  /** Here with the same content. */
  | 'same'
  /** Only the file's changed since the state here: it replaces it. */
  | 'update'
  /** Only the one here changed since the file's state: it stays. */
  | 'keep'
  /** Both changed, or nothing tells which: the person importing chooses. */
  | 'conflict'

export interface Incoming { key: string; of: Kind; id: string; title: string; action: Action; theirs: Design | Doc; mine?: Design | Doc }

export interface ImportPlan {
  items: Incoming[]
  /** Releases of the file not here yet, and those with a number that is here with other content: those are not imported. */
  releases: { add: Release[]; differ: Release[] }
  file: Library
  fileKnown: Known
  hereKnown: Known
}

/** The latest state comes last, also when it is one from before. */
const merge = (...lists: (string[] | undefined)[]) => [...new Set(lists.flatMap((l) => l ?? []).reverse())].reverse().slice(-KNOWN_KEEP)
const itemOf = (of: Kind, x: Design | Doc): Item => (of === 'design' ? { of, item: x as Design } : { of, item: x as Doc })
const titleOf = (of: Kind, x: Design | Doc) => (of === 'design' ? (x as Design).title : Object.values((x as Doc).title).find(Boolean) ?? '')
const releaseKey = (r: Release) => `${r.of} ${r.id} ${r.number}`
const releasePrint = (r: Release) => (r.of === 'design' ? fingerprint({ of: 'design', item: r.design }) : fingerprint({ of: 'doc', item: r.doc }))

/** The known states of the given designs and documents once they have been exported as they are now. */
export function exported(known: Known, items: Item[]): Known {
  const out: Known = {}
  for (const x of items) {
    const key = knownKey(x.of, x.item.id)
    out[key] = merge(known[key], [fingerprint(x)])
  }
  return out
}

/** What importing `file` would do, against what is stored here. */
export function planImport(here: Library, hereKnown: Known, file: Library, fileKnown: Known): ImportPlan {
  const items: Incoming[] = []
  const look = (of: Kind, theirs: Design | Doc) => {
    const mine = (of === 'design' ? here.designs : here.docs).find((x) => x.id === theirs.id)
    const key = knownKey(of, theirs.id)
    const base = { key, of, id: theirs.id, title: titleOf(of, theirs), theirs }
    if (!mine) return items.push({ ...base, action: 'add' })
    const m = fingerprint(itemOf(of, mine)), t = fingerprint(itemOf(of, theirs))
    const last = hereKnown[key]?.at(-1), old = { mine: !!fileKnown[key]?.includes(m), theirs: !!hereKnown[key]?.includes(t) }
    const action: Action = m === t ? 'same' : old.mine && (last === undefined || last === m) ? 'update' : old.theirs && (t === last || !old.mine) ? 'keep' : 'conflict'
    items.push({ ...base, action, mine })
  }
  for (const d of file.designs) look('design', d)
  for (const d of file.docs) look('doc', d)
  const stored = new Map(here.releases.map((r) => [releaseKey(r), r]))
  const add: Release[] = [], differ: Release[] = []
  for (const r of file.releases) {
    const old = stored.get(releaseKey(r))
    if (!old) add.push(r)
    else if (releasePrint(old) !== releasePrint(r)) differ.push(r)
  }
  return { items, releases: { add, differ }, file, fileKnown, hereKnown }
}

/** For a design or document changed on both sides: the file's, the one here, or both (the file's as a copy). */
export type Choice = 'theirs' | 'mine' | 'both'

export interface ImportResult {
  /** What to store: designs and documents (new or replacing), releases, pictures, and the known states of each. */
  designs: Design[]; docs: Doc[]; releases: Release[]; pictures: Library['pictures']; known: Known
  /** The id each design or document of the file has here: its own, or its copy's. */
  idOf: Map<string, string>
  counts: { added: number; updated: number; kept: number; same: number; copied: number; releases: number; releasesDiffer: number }
}

/**
 * The import, with a choice for each conflict (`both` where none is given, so nothing is lost). A copy gets a new id
 * and "(imported)" after its title; the file's documents that are stored refer to the copies of what they use.
 */
export function resolveImport(plan: ImportPlan, choices: Record<string, Choice> = {}): ImportResult {
  const { fileKnown, hereKnown } = plan
  const renamed = new Map<string, string>()
  const counts = { added: 0, updated: 0, kept: 0, same: 0, copied: 0, releases: plan.releases.add.length, releasesDiffer: plan.releases.differ.length }
  const known: Known = {}
  const take: Incoming[] = [], copies: Incoming[] = []
  for (const x of plan.items) {
    const choice = x.action === 'conflict' ? (choices[x.key] ?? 'both') : null
    if (x.action === 'add' || x.action === 'update' || choice === 'theirs') {
      take.push(x)
      counts[x.action === 'add' ? 'added' : 'updated']++
      known[x.key] = merge(hereKnown[x.key], fileKnown[x.key], [fingerprint(itemOf(x.of, x.theirs))])
    } else if (choice === 'both') {
      copies.push(x)
      renamed.set(x.id, newId())
      counts.copied++
      // The copy is the file's state under a new id: it is known as that.
      known[knownKey(x.of, renamed.get(x.id)!)] = merge(fileKnown[x.key], [fingerprint(itemOf(x.of, x.theirs))])
    } else {
      counts[x.action === 'same' ? 'same' : 'kept']++
      // Both sides' states are known here now: the next file from the other side that builds on them updates.
      known[x.key] = merge(hereKnown[x.key], fileKnown[x.key], [fingerprint(itemOf(x.of, x.theirs))])
    }
  }
  // References follow the copies. A copy has no releases, so a reference pinned to one shows its latest drawing.
  const to = (id: string) => renamed.get(id)
  const refs = (d: Doc): Doc => ({
    ...d,
    blocks: d.blocks.map((b): Block => {
      switch (b.type) {
        case 'figure': return to(b.ref.design) ? { ...b, ref: { design: to(b.ref.design)!, step: b.ref.step } } : b
        case 'compare': return { ...b, figures: b.figures.map((f) => (to(f.ref.design) ? { ...f, ref: { design: to(f.ref.design)!, step: f.ref.step } } : f)) }
        case 'method': { if (!to(b.design)) return b; const out = { ...b, design: to(b.design)! }; delete out.pin; return out }
        case 'include': { if (!to(b.doc)) return b; const out = { ...b, doc: to(b.doc)! }; delete out.pin; return out }
        default: return b
      }
    }),
  })
  const designs: Design[] = [], docs: Doc[] = []
  for (const x of take) if (x.of === 'design') designs.push(x.theirs as Design); else docs.push(refs(x.theirs as Doc))
  for (const x of copies) {
    const id = renamed.get(x.id)!
    if (x.of === 'design') { const d = x.theirs as Design; designs.push({ ...d, id, title: `${d.title} (imported)` }) }
    else { const d = refs(x.theirs as Doc); docs.push({ ...d, id, title: Object.fromEntries(Object.entries(d.title).map(([l, t]) => [l, `${t} (imported)`])) }) }
  }
  const idOf = new Map(plan.items.map((x) => [x.id, renamed.get(x.id) ?? x.id]))
  return { designs, docs, releases: plan.releases.add, pictures: plan.file.pictures, known, idOf, counts }
}

/** What an import did, in a sentence for the person importing. */
export function importReport({ counts: c }: ImportResult): string {
  const parts = [
    c.added && `${c.added} added`, c.updated && `${c.updated} updated`, c.kept && `${c.kept} kept as changed here`,
    c.copied && `${c.copied} imported as ${c.copied === 1 ? 'a copy' : 'copies'}`, c.same && `${c.same} unchanged`,
    c.releases && `${c.releases} ${c.releases === 1 ? 'release' : 'releases'} added`,
  ].filter(Boolean)
  const differ = c.releasesDiffer ? ` ${c.releasesDiffer} ${c.releasesDiffer === 1 ? 'release has' : 'releases have'} the number of one here with other content and ${c.releasesDiffer === 1 ? 'was' : 'were'} not imported.` : ''
  return `Imported: ${parts.join(', ') || 'nothing new'}.${differ}`
}
