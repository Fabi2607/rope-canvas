import type { ForceKind } from './forces'
import { namesPart, numberOf, type Numbering } from './numbering'
import type { Box } from './geometry'
import { newId } from './ops'
import { LANGS, type Design, type Item, type Lang, type Words } from './types'

/*
 * Documents assemble designs: technical notices, and handbooks made of notices.
 * They refer to designs instead of copying them. A reference follows the latest drawing unless it is pinned to a
 * release: a numbered snapshot made on purpose. Approving a document releases what it uses and pins it.
 * See docs/documents-plan.md.
 */

/** One step of a design. `pin` is a release number; without it the figure follows the latest drawing. */
export interface FigureRef { design: string; step: string; pin?: number }

/** A figure shows the forces in its drawing: over the drawing as drawn, or over the system as it hangs under load. */
export type LoadsShown = 'drawn' | 'rest'
/** What a figure shows of the forces. Without `shows`, the usual kinds. */
export interface Forced { loads?: LoadsShown; shows?: ForceKind[] }

export type CalloutTone = 'warning' | 'note' | 'tip'

/**
 * A photo or other picture. It is stored once, in the library: its id is made from its content (`pictureId`), so
 * documents only refer to it, copies share it, and the same picture imported twice is one picture.
 */
export interface Picture { id: string; src: string; width: number; height: number }

/** How wide a picture is shown: across the column, two thirds of it, or half. */
export type PictureWidth = 'full' | 'wide' | 'half'

/** How large the pictures in a table's cells are, at most. */
export type ShotSize = 'small' | 'medium' | 'large'

/** What is cut off a picture where it is shown, as shares of its width and height (0.1 is a tenth). */
export interface Crop { left: number; top: number; right: number; bottom: number }

/** A picture as a figure shows it: which one, and how it is cropped. */
export interface Shown { picture: string; crop?: Crop }

/** One point of a list; `level` 0 is the top, 1 and 2 are points under the one above. */
export interface ListItem { text: Words; level: number }

export type Block =
  | { type: 'heading'; id: string; level: 1 | 2 | 3; text: Words }
  | { type: 'paragraph'; id: string; text: Words }
  | { type: 'figure'; id: string; ref: FigureRef; caption: Words; crop?: Box } & Forced
  | { type: 'compare'; id: string; figures: ({ ref: FigureRef; caption: Words } & Forced)[] }
  /**
   * Photos as one figure, side by side, numbered with the figures. `credit` names who took or made them, as written,
   * in no particular language.
   */
  | { type: 'picture'; id: string; pictures: Shown[]; caption: Words; credit: string; width: PictureWidth }
  | { type: 'list'; id: string; ordered: boolean; items: ListItem[] }
  /** Labelled facts, such as the head of a chapter: what it applies to, the training module, its authors, its date. */
  | { type: 'facts'; id: string; rows: { label: Words; value: Words }[] }
  /** A whole design, laid out as the sheet lays it out. */
  | { type: 'method'; id: string; design: string; pin?: number } & Forced
  | { type: 'callout'; id: string; tone: CalloutTone; text: Words }
  /** What is still to be written or settled, for the authors: a missing text or picture, an open question. */
  | { type: 'todo'; id: string; text: Words }
  | { type: 'table'; id: string; rows: Words[][]; shots?: Shown[][][]; shotSize?: ShotSize }
  /** A notice as a chapter of a handbook. With `endsModule` it stands after the module before it, not in it.
   * `number` is the author's own, as for parts and modules. */
  | { type: 'include'; id: string; doc: string; pin?: number; endsModule?: true; number?: string }
  /**
   * Divisions of a handbook, over its chapters: a part ("Part III"), and a module, whose chapters are numbered within
   * it (2.1, 2.2). Both are optional, and either stands without the other. `number` is the author's own number, such
   * as "III" or "0"; without one it counts on from the one before.
   */
  | { type: DivisionType; id: string; text: Words; number?: string }
  /** Terms and what they mean, listed alphabetically in the reading language. */
  | { type: 'glossary'; id: string; entries: { term: Words; text: Words }[] }
  /** Generated: the contents, with headings of two levels, a handbook's chapters counting as the first; or of one or three. */
  | { type: 'contents'; id: string; depth?: 1 | 3 }
  /** Generated: the equipment list, a page break, the list of the document's releases. */
  | { type: 'equipment' | 'pageBreak' | 'revisions'; id: string }

export type BlockType = Block['type']
export type DivisionType = 'part' | 'module'

export interface DocMeta {
  author: string
  /** The author's own revision mark, e.g. "3" or "2025-1". */
  revision: string
  status: 'draft' | 'approved'
  approvedBy: string
  /** A date as the author writes it. */
  validFrom: string
  /** Who issues it, such as a team or section: a handbook's front cover shows it. */
  organisation: string
}

/** A handbook's front cover: a picture from the library, and who took or made it. */
export interface Cover { picture?: string; credit: string }

export interface Doc {
  id: string
  kind: 'notice' | 'handbook'
  title: Words
  /** Never empty. The first is the original; the others are translations. */
  languages: Lang[]
  blocks: Block[]
  meta: DocMeta
  /** What it is filed under in the lists. It is not printed. */
  topic?: string
  updated: number
  /**
   * The look it is laid out in: a style id. A style a build does not have falls back to the default, so the document
   * still opens; the words and figures do not depend on it.
   */
  style?: string
  /** A handbook's front cover. */
  cover?: Cover
  /** How a handbook writes its numbers, where not as usual. */
  numbering?: Numbering
}

/** A numbered snapshot of a design or a document, made on purpose. Numbers count up from 1 for each design or document. */
export type Release =
  | { of: 'design'; id: string; number: number; saved: number; note: string; design: Design }
  | { of: 'doc'; id: string; number: number; saved: number; note: string; doc: Doc }

// ---------------------------------------------------------------- making and changing

export function newDoc(kind: Doc['kind'] = 'notice', language: Lang = 'en'): Doc {
  return {
    id: newId(), kind, title: { [language]: kind === 'notice' ? 'Untitled notice' : 'Untitled handbook' }, languages: [language], blocks: [],
    meta: { author: '', revision: '', status: 'draft', approvedBy: '', validFrom: '', organisation: '' }, updated: Date.now(),
  }
}

export function newBlock(type: BlockType, at: { design?: string; step?: string; doc?: string } = {}): Block {
  const id = newId()
  const ref = (): FigureRef => ({ design: at.design ?? '', step: at.step ?? '' })
  switch (type) {
    case 'heading': return { type, id, level: 2, text: {} }
    case 'paragraph': return { type, id, text: {} }
    case 'figure': return { type, id, ref: ref(), caption: {} }
    case 'compare': return { type, id, figures: [{ ref: ref(), caption: {} }, { ref: ref(), caption: {} }] }
    case 'method': return { type, id, design: at.design ?? '' }
    case 'callout': return { type, id, tone: 'warning', text: {} }
    case 'table': return { type, id, rows: [[{}, {}], [{}, {}]] }
    case 'picture': return { type, id, pictures: [], caption: {}, credit: '', width: 'full' }
    case 'list': return { type, id, ordered: false, items: [{ text: {}, level: 0 }] }
    case 'facts': return { type, id, rows: [{ label: {}, value: {} }] }
    case 'include': return { type, id, doc: at.doc ?? '' }
    case 'part': case 'module': case 'todo': return { type, id, text: {} }
    case 'glossary': return { type, id, entries: [{ term: {}, text: {} }] }
    default: return { type, id }
  }
}

/** Puts a block after the one with id `after`, or at the end. */
export function addBlock(d: Doc, block: Block, after?: string): Doc {
  const at = after ? d.blocks.findIndex((b) => b.id === after) : -1
  const blocks = at < 0 ? [...d.blocks, block] : [...d.blocks.slice(0, at + 1), block, ...d.blocks.slice(at + 1)]
  return { ...d, blocks }
}
export const updateBlock = (d: Doc, id: string, fn: (b: Block) => Block): Doc => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? fn(b) : b)) })
export const removeBlock = (d: Doc, id: string): Doc => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) })
export function moveBlock(d: Doc, id: string, by: -1 | 1): Doc {
  const i = d.blocks.findIndex((b) => b.id === id), j = i + by
  if (i < 0 || j < 0 || j >= d.blocks.length) return d
  const blocks = [...d.blocks]
  ;[blocks[i], blocks[j]] = [blocks[j], blocks[i]]
  return { ...d, blocks }
}

// ---------------------------------------------------------------- languages

/** Words in a language, else in the original, else in any language it has. */
export function textIn(t: Words, lang: Lang, original: Lang): string {
  return t[lang] || t[original] || Object.values(t).find(Boolean) || ''
}
/** Sets one language of a text. An empty string removes it, so that the text falls back again. */
export function withText(t: Words, lang: Lang, value: string): Words {
  const next = { ...t }
  if (value) next[lang] = value
  else delete next[lang]
  return next
}

/** Every text a block holds. */
export function textsOf(b: Block): Words[] {
  switch (b.type) {
    case 'heading': case 'paragraph': case 'callout': case 'todo': case 'part': case 'module': return [b.text]
    case 'figure': case 'picture': return [b.caption]
    case 'compare': return b.figures.map((f) => f.caption)
    case 'table': return b.rows.flat()
    case 'list': return b.items.map((i) => i.text)
    case 'facts': return b.rows.flatMap((r) => [r.label, r.value])
    case 'glossary': return b.entries.flatMap((e) => [e.term, e.text])
    default: return []
  }
}

/** Blocks with text written in the original but not yet in `lang`. A TODO goes before a document is done: it needs no translation. */
export const untranslated = (d: Doc, lang: Lang): Block[] =>
  d.blocks.filter((b) => b.type !== 'todo' && textsOf(b).some((t) => t[d.languages[0]] && !t[lang]))

/** A word of a design in a language: its translation, else the original. Keys are described on `Design.translations`. */
export function designText(d: Design, lang: Lang, key: string, original: string): string {
  return (lang !== (d.language ?? 'en') && d.translations?.[lang]?.[key]) || original
}
export function withDesignText(d: Design, lang: Lang, key: string, value: string): Design {
  const words = { ...d.translations?.[lang] }
  if (value) words[key] = value
  else delete words[key]
  return { ...d, translations: { ...d.translations, [lang]: words } }
}

/**
 * Words in a design's items (labels and text) are translated by their original wording, `text:<original>`, so that
 * each wording is translated once however many steps show it, and an edited original asks for a new translation.
 */
export const itemKey = (original: string) => `text:${original}`

/** A word of a design to translate: where it is, and what it says in the original. */
export interface DesignWord { key: string; original: string; step?: string; long?: boolean }

/** Every word of a design worth translating, in reading order. Item words without a letter (numbers) are left out. */
export function wordsOfDesign(d: Design): DesignWord[] {
  const out: DesignWord[] = []
  const seen = new Set<string>()
  const add = (w: DesignWord) => { if (w.original.trim() && !seen.has(w.key)) { seen.add(w.key); out.push(w) } }
  add({ key: 'title', original: d.title })
  for (const s of d.steps) {
    add({ key: `${s.id}.title`, original: s.title, step: s.id })
    add({ key: `${s.id}.text`, original: s.text, step: s.id, long: true })
  }
  for (const s of d.steps) for (const t of itemWords(s.items)) if (/\p{L}/u.test(t)) add({ key: itemKey(t), original: t, step: s.id, long: t.includes('\n') })
  add({ key: 'notes', original: d.notes, long: true })
  return out
}
const itemWords = (items: Item[]): string[] => items.flatMap((i) => (i.type === 'text' ? [i.text] : i.type === 'gear' || i.type === 'rope' || i.type === 'arrow' ? [i.label] : []))

/** Words of a design not yet translated into `lang`. Nothing is missing in its own language. */
export const missingWords = (d: Design, lang: Lang): DesignWord[] =>
  lang === (d.language ?? 'en') ? [] : wordsOfDesign(d).filter((w) => !d.translations?.[lang]?.[w.key])

/** A step's items with their words in `lang`, where translated. */
export function itemsIn(d: Design, lang: Lang, items: Item[]): Item[] {
  const words = d.translations?.[lang]
  if (!words || lang === (d.language ?? 'en')) return items
  const say = (t: string) => (t && words[itemKey(t)]) || t
  return items.map((i) => {
    if (i.type === 'text') { const text = say(i.text); return text === i.text ? i : { ...i, text } }
    if (i.type === 'gear' || i.type === 'rope' || i.type === 'arrow') { const label = say(i.label); return label === i.label ? i : { ...i, label } }
    return i
  })
}

// ---------------------------------------------------------------- references and releases

/** The designs a document uses directly, each with the release it is pinned to (undefined: the latest). */
export function designRefs(d: Doc): { design: string; pin?: number }[] {
  return d.blocks.flatMap((b) => {
    switch (b.type) {
      case 'figure': return [{ design: b.ref.design, pin: b.ref.pin }]
      case 'compare': return b.figures.map((f) => ({ design: f.ref.design, pin: f.ref.pin }))
      case 'method': return [{ design: b.design, pin: b.pin }]
      default: return []
    }
  }).filter((r) => r.design)
}
export const docRefs = (d: Doc): { doc: string; pin?: number }[] =>
  d.blocks.flatMap((b) => (b.type === 'include' && b.doc ? [{ doc: b.doc, pin: b.pin }] : []))

/** What a document can look up: designs and documents as they are now, and their releases. */
export interface Library { designs: Design[]; docs: Doc[]; releases: Release[]; pictures: Picture[] }

/**
 * The id of a picture: a hash of its data URL (64-bit FNV-1a, twice over, with different seeds). It names a picture;
 * it is no protection against someone making a picture with the same id on purpose.
 */
export function pictureId(src: string): string {
  // In two halves of 32 bits: BigInt takes ten times as long, a second for the pictures of a large handbook. The prime
  // is 2^40 + 0x1b3, so what the low half adds to the high one is the carry, and itself moved up by 8 bits.
  const hash = (high: number, low: number) => {
    for (let i = 0; i < src.length; i++) {
      low = (low ^ src.charCodeAt(i)) >>> 0
      const product = low * 0x1b3
      high = (Math.imul(high, 0x1b3) + Math.floor(product / 0x100000000) + (low << 8)) >>> 0
      low = product >>> 0
    }
    return [high, low].map((n) => n.toString(16).padStart(8, '0')).join('')
  }
  return `p${hash(0xcbf29ce4, 0x84222325)}${hash(0x84222325, 0xcbf29ce4)}`
}

/** The pictures a document shows itself, by id: its blocks', and its cover's. */
export const picturesOf = (d: Doc): string[] => [
  ...(d.cover?.picture ? [d.cover.picture] : []),
  ...d.blocks.flatMap((b) => shownIn(b).map((p) => p.picture)),
]
/** The pictures a block shows: a figure's, or those in the cells of a table. */
const shownIn = (b: Block): Shown[] => (b.type === 'picture' ? b.pictures : b.type === 'table' ? (b.shots ?? []).flat(2) : [])

type Table = Extract<Block, { type: 'table' }>
/** The table with other pictures in one cell. `shots` has a place for each row and column up to the last picture, and is left out without any. */
export function withShots(b: Table, row: number, col: number, fn: (now: Shown[]) => Shown[]): Table {
  const at = b.shots ?? []
  return trimShots({ ...b, shots: Array.from({ length: Math.max(at.length, row + 1) }, (_, i) =>
    Array.from({ length: Math.max(at[i]?.length ?? 0, i === row ? col + 1 : 0) }, (_, j) => (i === row && j === col ? fn(at[i]?.[j] ?? []) : at[i]?.[j] ?? []))) })
}
/** Leaves out pictures of cells the table does not have, and empty places at the end. */
export function trimShots({ shots = [], ...b }: Table): Table {
  const cut = <T,>(all: T[], empty: (x: T) => boolean) => { let n = all.length; while (n && empty(all[n - 1])) n--; return all.slice(0, n) }
  const cols = Math.max(0, ...b.rows.map((r) => r.length))
  const kept = cut(shots.slice(0, b.rows.length).map((r) => cut(r.slice(0, cols), (c) => !c.length)), (r) => !r.length)
  return kept.length ? { ...b, shots: kept } : b
}


const releaseOf = (lib: Library, of: Release['of'], id: string, n: number) => lib.releases.find((r) => r.of === of && r.id === id && r.number === n)
export const latestRelease = (lib: Library, of: Release['of'], id: string): number =>
  Math.max(0, ...lib.releases.filter((r) => r.of === of && r.id === id).map((r) => r.number))

/**
 * The design a reference shows. `changed` is set when it is pinned and the design was edited after that release,
 * so the author can bring it up to date.
 */
export function designFor(lib: Library, id: string, pin?: number): { design?: Design; changed: boolean } {
  const now = lib.designs.find((d) => d.id === id)
  if (pin === undefined) return { design: now, changed: false }
  const r = releaseOf(lib, 'design', id, pin)
  const pinned = r?.of === 'design' ? r.design : undefined
  return { design: pinned ?? now, changed: !!pinned && !!now && now.updated !== pinned.updated }
}
export function docFor(lib: Library, id: string, pin?: number): { doc?: Doc; changed: boolean } {
  const now = lib.docs.find((d) => d.id === id)
  if (pin === undefined) return { doc: now, changed: false }
  const r = releaseOf(lib, 'doc', id, pin)
  const pinned = r?.of === 'doc' ? r.doc : undefined
  return { doc: pinned ?? now, changed: !!pinned && !!now && now.updated !== pinned.updated }
}

/** A new release of a design, unless its latest release already holds this very drawing. */
export function releaseDesign(lib: Library, design: Design, note = '', saved = Date.now()): Release | null {
  const last = releaseOf(lib, 'design', design.id, latestRelease(lib, 'design', design.id))
  if (last?.of === 'design' && last.design.updated === design.updated) return null
  return { of: 'design', id: design.id, number: latestRelease(lib, 'design', design.id) + 1, saved, note, design }
}

/** Points every reference of a document at a release; `pinOf` says which, by design or document id. */
export function pinAll(d: Doc, pinOf: (of: Release['of'], id: string) => number | undefined): Doc {
  const ref = (r: FigureRef): FigureRef => ({ ...r, pin: pinOf('design', r.design) })
  return {
    ...d,
    blocks: d.blocks.map((b): Block => {
      switch (b.type) {
        case 'figure': return { ...b, ref: ref(b.ref) }
        case 'compare': return { ...b, figures: b.figures.map((f) => ({ ...f, ref: ref(f.ref) })) }
        case 'method': return { ...b, pin: pinOf('design', b.design) }
        case 'include': return { ...b, pin: pinOf('doc', b.doc) }
        default: return b
      }
    }),
  }
}

/**
 * Approves a document: releases every design it uses that changed since its last release, pins all references,
 * and releases the approved document itself. Included documents are pinned to their latest release, so approve
 * notices before the handbook that holds them. Returns the approved document and the new releases to store.
 */
export function approve(lib: Library, d: Doc, approvedBy: string, note = '', saved = Date.now()): { doc: Doc; releases: Release[] } {
  const made: Release[] = []
  const seen = new Set<string>()
  for (const { design: id } of designRefs(d)) {
    const design = lib.designs.find((x) => x.id === id)
    if (!design || seen.has(id)) continue
    seen.add(id)
    const r = releaseDesign(lib, design, note, saved)
    if (r) made.push(r)
  }
  const all: Library = { ...lib, releases: [...lib.releases, ...made] }
  const pinned = pinAll(d, (of, id) => latestRelease(all, of, id) || undefined)
  const doc: Doc = { ...pinned, meta: { ...pinned.meta, status: 'approved', approvedBy }, updated: saved }
  made.push({ of: 'doc', id: doc.id, number: latestRelease(lib, 'doc', doc.id) + 1, saved, note, doc })
  return { doc, releases: made }
}

/** A reference of a document, with the block it is in. */
export interface RefAt { block: string; of: Release['of']; id: string; pin?: number }
export function refsOf(d: Doc): RefAt[] {
  return d.blocks.flatMap((b): RefAt[] => {
    const at = (of: Release['of'], id: string, pin?: number): RefAt[] => (id ? [{ block: b.id, of, id, pin }] : [])
    switch (b.type) {
      case 'figure': return at('design', b.ref.design, b.ref.pin)
      case 'compare': return b.figures.flatMap((f) => at('design', f.ref.design, f.ref.pin))
      case 'method': return at('design', b.design, b.pin)
      case 'include': return at('doc', b.doc, b.pin)
      default: return []
    }
  })
}

/** Pinned references whose design or document was edited since that release. */
export const changedRefs = (lib: Library, d: Doc): RefAt[] =>
  refsOf(d).filter((r) => r.pin !== undefined && (r.of === 'design' ? designFor(lib, r.id, r.pin) : docFor(lib, r.id, r.pin)).changed)

/** References to a design or document that is not stored, or blocks still waiting for one. */
export function missingRefs(lib: Library, d: Doc): string[] {
  const empty = d.blocks.filter((b) => (b.type === 'figure' && !b.ref.design) || (b.type === 'compare' && b.figures.some((f) => !f.ref.design)) || (b.type === 'method' && !b.design) || (b.type === 'include' && !b.doc))
  const gone = refsOf(d).filter((r) => !(r.of === 'design' ? designFor(lib, r.id, r.pin).design : docFor(lib, r.id, r.pin).doc))
  // A picture block without pictures, or a picture that is not in the library.
  const lost = d.blocks.filter((b) => (b.type === 'picture' && !b.pictures.length) || shownIn(b).some((s) => !lib.pictures.some((p) => p.id === s.picture)))
  return [...new Set([...empty.map((b) => b.id), ...gone.map((r) => r.block), ...lost.map((b) => b.id)])]
}

/** Lets references follow the current drawings again: in one block, or in all of them. Approving pins them anew. */
export function followCurrent(d: Doc, block?: string): Doc {
  const ref = (r: FigureRef): FigureRef => { const out = { ...r }; delete out.pin; return out }
  return {
    ...d,
    blocks: d.blocks.map((b): Block => {
      if (block && b.id !== block) return b
      switch (b.type) {
        case 'figure': return { ...b, ref: ref(b.ref) }
        case 'compare': return { ...b, figures: b.figures.map((f) => ({ ...f, ref: ref(f.ref) })) }
        case 'method': case 'include': { const out = { ...b }; delete out.pin; return out }
        default: return b
      }
    }),
  }
}

/** The releases of a document or design, newest first. */
export const releasesOf = (lib: Library, of: Release['of'], id: string): Release[] =>
  lib.releases.filter((r) => r.of === of && r.id === id).sort((a, b) => b.number - a.number)

/** Editing an approved document makes it a draft again; its references stay pinned until the author updates them. */
export const reopen = (d: Doc): Doc => (d.meta.status === 'approved' ? { ...d, meta: { ...d.meta, status: 'draft' } } : d)

/**
 * A copy of a bundle that is the user's own, such as an example: every design and document gets a new id, and the
 * references follow. Releases stay behind, so the copy is a draft that shows the latest drawings.
 */
export function copyOfBundle(lib: Library, root: string): { lib: Library; root: string } {
  const ids = new Map<string, string>()
  const id = (old: string) => {
    if (!old) return old
    if (!ids.has(old)) ids.set(old, newId())
    return ids.get(old)!
  }
  const known = new Set([...lib.designs, ...lib.docs].map((x) => x.id))
  const to = (old: string) => (known.has(old) ? id(old) : old)
  const now = Date.now()
  const blocks = (d: Doc): Block[] => d.blocks.map((b) => {
    switch (b.type) {
      case 'figure': { const ref = { ...b.ref, design: to(b.ref.design) }; delete ref.pin; return { ...b, ref } }
      case 'compare': return { ...b, figures: b.figures.map((f) => { const ref = { ...f.ref, design: to(f.ref.design) }; delete ref.pin; return { ...f, ref } }) }
      case 'method': { const out = { ...b, design: to(b.design) }; delete out.pin; return out }
      case 'include': { const out = { ...b, doc: to(b.doc) }; delete out.pin; return out }
      default: return b
    }
  })
  return {
    root: to(root),
    lib: {
      designs: lib.designs.map((d) => ({ ...d, id: id(d.id), updated: now })),
      docs: lib.docs.map((d) => ({ ...d, id: id(d.id), blocks: blocks(d), meta: { ...d.meta, status: 'draft', approvedBy: '' }, updated: now })),
      releases: [],
      // Named by their content, pictures are the same in the copy.
      pictures: lib.pictures,
    },
  }
}

/**
 * Everything a document needs, to put in one file: itself, the documents it includes, the designs they use as they are
 * now, and the releases they are pinned to.
 */
export function bundleOf(lib: Library, root: Doc): Library {
  const docs = new Map<string, Doc>(), designs = new Map<string, Design>(), releases = new Map<string, Release>(), pictures = new Map<string, Picture>()
  const keep = (r: Release | undefined) => { if (r) releases.set(`${r.of} ${r.id} ${r.number}`, r) }
  const walk = (d: Doc) => {
    if (docs.has(d.id)) return
    docs.set(d.id, d)
    follow(d)
  }
  const follow = (d: Doc) => {
    for (const id of picturesOf(d)) { const p = lib.pictures.find((x) => x.id === id); if (p) pictures.set(id, p) }
    for (const { design, pin } of designRefs(d)) {
      const now = lib.designs.find((x) => x.id === design)
      if (now) designs.set(now.id, now)
      if (pin !== undefined) keep(releaseOf(lib, 'design', design, pin))
    }
    for (const { doc, pin } of docRefs(d)) {
      const now = lib.docs.find((x) => x.id === doc)
      if (now) walk(now)
      const r = pin === undefined ? undefined : releaseOf(lib, 'doc', doc, pin)
      if (r?.of !== 'doc' || releases.has(`doc ${doc} ${pin}`)) continue
      keep(r)
      // The document is in as it is now; what its release shows has to come along, too.
      if (now) follow(r.doc)
      else walk(r.doc)
    }
  }
  walk(root)
  return { docs: [...docs.values()], designs: [...designs.values()], releases: [...releases.values()], pictures: [...pictures.values()] }
}

// ---------------------------------------------------------------- reading order

/** A part of a document as it is read: a block of a document, or the start of an included one (a chapter). */
export type Placed =
  /**
   * `figures` holds the figure numbers of a figure (one) or a comparison (one per figure), such as "4", or "3.2" in
   * the third chapter. `chapter` is the number of the chapter it is in, with its part's where there are several.
   * `number` is that of a part or module. `part` is the number of the part it is in, where the document has several
   * and its number does not say so.
   */
  | { kind: 'block'; key: string; block: Block; doc: Doc; figures: string[]; chapter?: string; number?: string; part?: string }
  | { kind: 'chapter'; key: string; block: Extract<Block, { type: 'include' }>; doc?: Doc; changed: boolean; number: string; part?: string }

/**
 * A document in reading order, with included documents opened in place. The documents it includes are its chapters,
 * numbered 1, 2, 3; figures are numbered within their chapter (3.1, 3.2), and throughout where there are no chapters.
 * Documents included by a chapter belong to it. A document that includes itself, directly or through others, is shown once.
 *
 * Parts are numbered I, II, III. Modules, and chapters outside them, share one count that starts anew in each part: a
 * chapter 2 may stand before a module 3. In a module, chapters are numbered within it (3.1, and figures 3.1.1), until
 * the next module or part, or a chapter that ends it. Where there are several parts, `part` tells their chapters
 * apart. Only the document's own divisions count, not those of one it includes. `Doc.numbering` says how the numbers
 * are written.
 */
export function readingOrder(lib: Library, root: Doc): Placed[] {
  const out: Placed[] = []
  const style = root.numbering
  let count = 0, parts = 0, figure = 0, inChapter = 0
  const several = root.blocks.filter((b) => b.type === 'part').length > 1
  let part = ''
  let module: { number: string; chapters: number } | null = null
  // The part, where there are several and the number does not say it already.
  const told = (named: boolean) => (several && part && !named ? { part } : {})
  const divide = (b: Extract<Block, { type: DivisionType }>): { number: string; part?: string } => {
    if (b.type === 'part') {
      const next = numberOf(style, 'part', parts, b.number)
      parts = next.count
      part = next.number
      count = 0
      module = null
      return { number: part, ...told(false) }
    }
    const next = numberOf(style, 'module', count, b.number, { part })
    count = next.count
    module = { number: next.number, chapters: 0 }
    return { number: next.number, ...told(namesPart(style, 'module', true)) }
  }
  const chapterNumber = (own?: string): string => {
    const next = numberOf(style, 'chapter', module ? module.chapters : count, own, { part, module: module?.number })
    if (module) module.chapters = next.count
    else count = next.count
    return next.number
  }
  const walk = (d: Doc, path: string, open: string[], chapter?: string) => {
    for (const b of d.blocks) {
      const key = `${path}${b.id}`
      if (b.type === 'include') {
        const { doc, changed } = docFor(lib, b.doc, b.pin)
        if (!chapter && b.endsModule) module = null
        const number = chapter ?? chapterNumber(b.number)
        if (!chapter) inChapter = 0
        out.push({ kind: 'chapter', key, block: b, doc, changed, number, ...told(namesPart(style, 'chapter', !!module)) })
        if (doc && !open.includes(doc.id)) walk(doc, `${key}/`, [...open, doc.id], number)
        continue
      }
      const n = b.type === 'figure' || b.type === 'picture' ? 1 : b.type === 'compare' ? b.figures.length : 0
      const next = () => numberOf(style, 'figure', chapter ? inChapter++ : figure++, undefined, { chapter }).number
      const divided = d === root && !path && (b.type === 'part' || b.type === 'module') ? divide(b) : undefined
      const at = divided ?? (chapter ? told(namesPart(style, 'chapter', !!module)) : {})
      out.push({ kind: 'block', key, block: b, doc: d, figures: Array.from({ length: n }, next), ...(chapter ? { chapter: inPart(at.part, chapter) } : {}), ...at })
    }
  }
  walk(root, '', [root.id])
  return out
}

/** A number with that of its part before it, where a document has several: "III 1.2". */
const inPart = (part: string | undefined, number: string) => (part ? `${part} ${number}` : number)

/** A cross-reference in text: `[[ref:<block id>]]`. It shows the number of what it points to, wherever that moves. */
export const REF = /\[\[ref:([A-Za-z0-9_-]+)\]\]/g
export const refToken = (block: string) => `[[ref:${block}]]`

/** What a cross-reference can point to: a figure or comparison, a chapter, a part or module, or a heading. */
export type Target =
  | { kind: 'figure'; key: string; numbers: string[]; block: Block; doc: Doc }
  | { kind: 'chapter'; key: string; number: string; doc?: Doc }
  | { kind: DivisionType; key: string; number: string; text: Words; doc: Doc }
  | { kind: 'heading'; key: string; text: Words; doc: Doc }

/**
 * The targets of a document in reading order, by block id, with their numbers as a reference reads them: with the
 * part's, where there are several. The first place a block is shown wins.
 */
export function targetsOf(order: Placed[]): Map<string, Target> {
  const out = new Map<string, Target>()
  for (const p of order) {
    const id = p.block.id
    if (out.has(id)) continue
    if (p.kind === 'chapter') out.set(id, { kind: 'chapter', key: p.key, number: inPart(p.part, p.number), doc: p.doc })
    else if (p.figures.length) out.set(id, { kind: 'figure', key: p.key, numbers: p.chapter ? p.figures.map((n) => inPart(p.part, n)) : p.figures, block: p.block, doc: p.doc })
    else if ((p.block.type === 'part' || p.block.type === 'module') && p.number) out.set(id, { kind: p.block.type, key: p.key, number: p.block.type === 'module' ? inPart(p.part, p.number) : p.number, text: p.block.text, doc: p.doc })
    else if (p.block.type === 'heading') out.set(id, { kind: 'heading', key: p.key, text: p.block.text, doc: p.doc })
  }
  return out
}

/** How many TODOs each block brings: one for a TODO, and for a chapter all of its notice's. Blocks without any are left out. */
export function todosOf(lib: Library, d: Doc): Map<string, number> {
  const out = new Map<string, number>()
  for (const b of d.blocks) {
    const n = b.type === 'todo' ? 1 : b.type === 'include' ? docFor(lib, b.doc, b.pin).doc?.blocks.filter((x) => x.type === 'todo').length : 0
    if (n) out.set(b.id, n)
  }
  return out
}

/** Cross-references in a document's own text that point nowhere in it. */
export function brokenRefs(lib: Library, d: Doc): string[] {
  const targets = targetsOf(readingOrder(lib, d))
  const ids = d.blocks.flatMap((b) => textsOf(b).flatMap((w) => Object.values(w).flatMap((t) => [...(t ?? '').matchAll(REF)].map((m) => m[1]))))
  return [...new Set(ids.filter((id) => !targets.has(id)))]
}

const titles = (d: Design): Words => Object.fromEntries(LANGS.flatMap((l) => (d.translations?.[l]?.title ? [[l, d.translations[l]!.title]] : [])))

/** The sheet of a design: a document with the design as its one method, and its equipment when the sheet lists it. */
export function sheetOf(d: Design): Doc {
  const lang = d.language ?? 'en'
  return {
    id: d.id, kind: 'notice', title: d.title ? { ...titles(d), [lang]: d.title } : {}, languages: [lang],
    blocks: [{ type: 'method', id: 'method', design: d.id }, ...(d.sheet.equipment ? [{ type: 'equipment' as const, id: 'equipment' }] : [])],
    meta: { author: d.author, revision: '', status: 'draft', approvedBy: '', validFrom: '', organisation: '' }, updated: d.updated,
  }
}
