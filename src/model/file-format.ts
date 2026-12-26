import { forceKinds, isUsual, type ForceKind } from './forces'
import { pictureId, trimShots, type Block, type Doc, type Library, type LoadsShown, type Picture, type Release, type Shown } from './documents'
import type { Numbering } from './numbering'
import { newDesign, newId } from './ops'
import { LANGS, type Design, type Item, type Lang, type LayerId, type RopeEnd, type RopeNode, type Step, type Vec, type Words } from './types'

/**
 * Raise when the file shape changes, and convert older versions in `parseFile`.
 * 3: designs may carry a language and translations; files may hold documents (a bundle).
 * 4: documents may hold a revisions block.
 * 5: documents may hold a glossary, and text may hold cross-references.
 * 6: documents may name the style they are laid out in.
 * 7: documents may hold pictures, lists and facts; a bundle holds the pictures they show.
 * 8: documents may name their organisation, and a handbook may have a cover picture.
 * 9: files may say which states of their designs and documents have been exchanged before (`known`, see exchange.ts).
 * 10: handbooks may be divided into parts and modules.
 * 11: handbooks may say how their numbers are written, and chapters may have a number of their own.
 * 12: a contents block may say how deep it goes.
 * 13: designs and documents may have a topic.
 * 14: the loops of knots may be moved and made longer.
 * 15: gear and ropes may say what the load view reckons with.
 * 17: ropes may name a product and say that they are dynamic.
 * 18: a progress capture may say which way it lets the rope run.
 * 19: ropes may be webbing, and their ends may be sewn.
 * 20: figures, gear and ropes may say which forces are shown.
 * 21: documents may hold TODO blocks.
 * 22: the cells of a table may hold pictures.
 */
export const FILE_VERSION = 22

/**
 * Of each design and document, by `design:<id>` or `doc:<id>`: the fingerprints of the states it has been exchanged in,
 * oldest first. An import compares them to tell which side changed (see exchange.ts).
 */
export type Known = Record<string, string[]>

const withKnown = (known?: Known) => (known && Object.keys(known).length ? { known } : {})

export const toFile = (design: Design, known?: Known): string =>
  JSON.stringify({ format: 'ropecanvas', version: FILE_VERSION, design, ...withKnown(known) }, null, 1)

/** A document with everything it uses: see `bundleOf`. */
export const toBundle = (lib: Library, known?: Known): string =>
  JSON.stringify({ format: 'ropecanvas', version: FILE_VERSION, documents: lib.docs, designs: lib.designs, releases: lib.releases, pictures: lib.pictures, ...withKnown(known) }, null, 1)

/** The most fingerprints kept of one design or document. */
export const KNOWN_KEEP = 50
const FINGERPRINT = /^[0-9a-f]{16}$/

/** The `known` of a project file: only well-formed entries, at most `KNOWN_KEEP` of each. */
export function knownIn(text: string): Known {
  const raw = readRaw(text)
  const out: Known = {}
  if (!isObj(raw.known)) return out
  for (const [key, list] of Object.entries(raw.known)) {
    if (!/^(design|doc):./.test(key) || !Array.isArray(list)) continue
    const prints = [...new Set(list.filter((x): x is string => typeof x === 'string' && FINGERPRINT.test(x)))].slice(-KNOWN_KEEP)
    if (prints.length) out[key] = prints
  }
  return out
}

/** JSON with the keys of every object in order, so that equal content gives equal text. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (isObj(v)) return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
  return JSON.stringify(v) ?? 'null'
}

/** A 64-bit hash of text, as 16 hexadecimal digits (two 32-bit FNV-1a variants). */
function hash64(text: string): string {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15)
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

/**
 * What a design or document holds, as a fingerprint: equal for equal content, whatever its save time. It is taken of
 * the form a file is read back in, so a stored copy and the same copy read from a file always agree.
 */
export function fingerprint(x: { of: 'design'; item: Design } | { of: 'doc'; item: Doc }): string {
  const plain = JSON.parse(JSON.stringify(x.item)) as Obj
  const content = (x.of === 'design' ? parseDesign(plain) : parseDoc(plain)) as unknown as Obj
  return hash64(stable({ ...content, updated: undefined }))
}

/** Version 1 had two generic end marks; they become the matching figure-eight knots. */
const currentEnd = (end: unknown): unknown => (end === 'loop' ? 'eight-loop' : end === 'stopper' ? 'eight-stopper' : end)

/** Updates a design stored by an earlier version of the app. */
export const upgrade = (d: Design): Design => ({
  ...d,
  steps: d.steps.map((s) => ({ ...s, items: s.items.map((i) => (i.type === 'rope' ? { ...i, start: currentEnd(i.start) as RopeEnd, end: currentEnd(i.end) as RopeEnd } : i)) })),
})

export class FileError extends Error {}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, or = ''): string => (typeof v === 'string' ? v : or)
const num = (v: unknown, or: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : or)
const oneOf = <T extends string | number>(v: unknown, all: readonly T[], or: T): T => (all.includes(v as T) ? (v as T) : or)
const isVec = (v: unknown): v is Vec => isObj(v) && Number.isFinite(v.x) && Number.isFinite(v.y)
const vec = (v: unknown): Vec => {
  if (!isVec(v)) throw new FileError('The file contains an item without a valid position.')
  return { x: v.x, y: v.y }
}
const vecs = (v: unknown, min: number): Vec[] => {
  if (!Array.isArray(v) || v.length < min) throw new FileError('The file contains an outline with too few points.')
  return v.map(vec)
}

/** Where the loops of a knot are. A name or place that makes no sense is left out. */
function loops(v: unknown): { loops?: Record<string, Vec> } {
  if (!isObj(v)) return {}
  const found = Object.entries(v).filter((e): e is [string, Vec] => /^[a-z]+\d?$/.test(e[0]) && isVec(e[1])).slice(0, 12)
  return found.length ? { loops: Object.fromEntries(found.map(([id, at]) => [id, vec(at)])) } : {}
}
const longer = (key: 'startLoop' | 'endLoop', v: unknown) => { const n = Math.min(400, Math.max(-60, num(v, 0))); return n ? { [key]: n } : {} }

/** The most that can be entered for the load view, and what is read from a file. */
export const LOAD_LIMITS = { mass: [0, 5000], stretch: [0.01, 50], tension: [0, 50], length: [0.1, 1000], start: [0, 50], end: [0, 50], pull: [0, 50], efficiency: [5, 100] } as const
function loadOf(v: unknown, numbers: readonly (keyof typeof LOAD_LIMITS)[], flags: readonly ('fixed' | 'grip' | 'jammed' | 'dynamic' | 'label')[] = []) {
  if (!isObj(v)) return {}
  const load = Object.fromEntries([
    ...numbers.flatMap((k) => { const n = v[k], [least, most] = LOAD_LIMITS[k]; return typeof n === 'number' && Number.isFinite(n) ? [[k, Math.min(most, Math.max(least, n))]] : [] }),
    ...flags.flatMap((k) => (typeof v[k] === 'boolean' ? [[k, v[k]]] : [])),
    ...(v.lets === 'start' || v.lets === 'end' ? [['lets', v.lets]] : []),
  ])
  return Object.keys(load).length ? { load } : {}
}

function parseItem(v: unknown): Item {
  if (!isObj(v)) throw new FileError('The file contains an item that cannot be read.')
  const base = {
    id: str(v.id) || newId(),
    ...(typeof v.group === 'string' ? { group: v.group } : {}),
    ...(v.ghost === true ? { ghost: true } : {}),
    ...(v.highlight === true ? { highlight: true } : {}),
  }
  switch (v.type) {
    case 'gear': return {
      ...base, type: 'gear', kind: str(v.kind), ...(typeof v.model === 'string' ? { model: v.model } : {}), ...(typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color) ? { color: v.color } : {}), ...loops(v.loops), ...vec(v), rot: num(v.rot, 0), scale: Math.min(10, Math.max(0.1, num(v.scale, 1))), flip: v.flip === true,
      label: str(v.label), labelSide: oneOf(v.labelSide, ['right', 'left', 'above', 'below'] as const, 'right'), spec: str(v.spec), ...loadOf(v.load, ['mass', 'pull', 'efficiency'], ['fixed', 'grip', 'jammed', 'label']),
    }
    case 'rope': {
      const raw = Array.isArray(v.nodes) ? v.nodes : []
      const pts = vecs(raw, 2)
      const nodes = raw.map((n: Obj, i): RopeNode => ({
        ...pts[i],
        ...(isObj(n.attach) && typeof n.attach.gear === 'string' && typeof n.attach.port === 'string' ? { attach: { gear: n.attach.gear, port: n.attach.port } } : {}),
        ...(isVec(n.bend) ? { bend: vec(n.bend) } : {}),
        ...(n.flip === true ? { flip: true } : {}),
        ...(n.over === true ? { over: true } : n.under === true ? { under: true } : {}),
      }))
      const ends = ['none', 'eight-loop', 'eight-loop-marked', 'eight-loop-marked-twice', 'bowline', 'overhand-loop', 'slip-loop', 'sewn-loop', 'eight-stopper', 'barrel-stopper', 'arrow'] as const
      return {
        ...base, type: 'rope', nodes, color: /^#[0-9a-f]{6}$/i.test(str(v.color)) ? str(v.color) : '#a9afb5',
        weight: oneOf(v.weight, ['rope', 'cord', 'tape'] as const, 'rope'), start: oneOf(currentEnd(v.start), ends, 'none'), end: oneOf(currentEnd(v.end), ends, 'none'), ...longer('startLoop', v.startLoop), ...longer('endLoop', v.endLoop), label: str(v.label), ...(typeof v.model === 'string' && v.model ? { model: v.model } : {}), ...loadOf(v.load, ['stretch', 'tension', 'length', 'start', 'end'], ['dynamic', 'label']),
      }
    }
    case 'terrain': return { ...base, type: 'terrain', points: vecs(v.points, 3), fill: oneOf(v.fill, ['rock', 'cave', 'water', 'open'] as const, 'rock') }
    case 'text': return { ...base, type: 'text', ...vec(v), text: str(v.text), size: Math.min(200, Math.max(4, num(v.size, 16))), bold: v.bold === true }
    case 'arrow': return { ...base, type: 'arrow', a: vec(v.a), b: vec(v.b), bend: isVec(v.bend) ? vec(v.bend) : { x: 0, y: 0 }, style: oneOf(v.style, ['arrow', 'dimension', 'line'] as const, 'arrow'), label: str(v.label) }
    case 'inset': return { ...base, type: 'inset', ...vec(v), r: Math.max(10, num(v.r, 60)), target: vec(v.target), zoom: Math.min(10, Math.max(1, num(v.zoom, 2))) }
    default: throw new FileError(`The file contains an unknown item type (${String(v.type)}).`)
  }
}

function parseStep(v: unknown): Step {
  if (!isObj(v) || !Array.isArray(v.items)) throw new FileError('The file contains a step that cannot be read.')
  return { id: str(v.id) || newId(), title: str(v.title), text: str(v.text), items: v.items.map(parseItem) }
}

function readRaw(text: string): Obj {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new FileError('This is not a RopeCanvas project file.') }
  if (!isObj(raw) || raw.format !== 'ropecanvas') throw new FileError('This is not a RopeCanvas project file.')
  if (num(raw.version, 0) > FILE_VERSION) throw new FileError('This file was made with a newer version of RopeCanvas. Update the app to open it.')
  return raw
}

/** Reads a project file holding one design. Throws FileError with a message meant for the user. */
export function parseFile(text: string): Design {
  const raw = readRaw(text)
  if (Array.isArray(raw.documents)) throw new FileError('This file holds documents. Open it from the documents list.')
  if (!isObj(raw.design)) throw new FileError('This is not a RopeCanvas project file.')
  return parseDesign(raw.design)
}

/** Reads any project file: a bundle with documents, or a single design. */
export function parseLibrary(text: string): Library {
  const raw = readRaw(text)
  if (isObj(raw.design)) return { designs: [parseDesign(raw.design)], docs: [], releases: [], pictures: [] }
  if (!Array.isArray(raw.documents)) throw new FileError('This is not a RopeCanvas project file.')
  return {
    docs: raw.documents.map(parseDoc),
    designs: Array.isArray(raw.designs) ? raw.designs.map(parseDesign) : [],
    releases: Array.isArray(raw.releases) ? raw.releases.map(parseRelease) : [],
    pictures: Array.isArray(raw.pictures) ? raw.pictures.map(parsePicture) : [],
  }
}

const lang = (v: unknown, or: Lang): Lang => oneOf(v, LANGS, or)
function words(v: unknown): Words {
  const w: Words = {}
  if (isObj(v)) for (const l of LANGS) if (typeof v[l] === 'string' && v[l]) w[l] = v[l]
  return w
}
function translations(v: unknown): Design['translations'] {
  if (!isObj(v)) return undefined
  const out: NonNullable<Design['translations']> = {}
  for (const l of LANGS) {
    const t = v[l]
    if (!isObj(t)) continue
    out[l] = Object.fromEntries(Object.entries(t).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== ''))
  }
  return out
}

/** A topic as it is stored: one line, not too long; none when empty. */
export const topicFrom = (v: unknown): { topic?: string } => { const t = str(v).replace(/\s+/g, ' ').trim().slice(0, 60); return t ? { topic: t } : {} }

/** Reads one design as a project file holds it; content packs hold their examples the same way. */
export function parseDesign(d: Obj): Design {
  if (!Array.isArray(d.steps) || !d.steps.length) throw new FileError('This project file contains no steps.')
  const blank = newDesign()
  const layer = (id: LayerId) => {
    const l = isObj(d.layers) && isObj(d.layers[id]) ? d.layers[id] : {}
    return { visible: l.visible !== false, locked: l.locked === true }
  }
  const sheet = isObj(d.sheet) ? d.sheet : {}
  return {
    id: str(d.id) || blank.id, title: str(d.title, blank.title), author: str(d.author), notes: str(d.notes), ...topicFrom(d.topic), updated: num(d.updated, blank.updated),
    layers: { terrain: layer('terrain'), rope: layer('rope'), gear: layer('gear'), notes: layer('notes') },
    sheet: { columns: oneOf(sheet.columns, [1, 2] as const, 2), equipment: sheet.equipment !== false, branding: sheet.branding !== false },
    steps: d.steps.map(parseStep),
    ...(LANGS.includes(d.language as Lang) ? { language: d.language as Lang } : {}),
    ...(isObj(d.translations) ? { translations: translations(d.translations) } : {}),
  }
}

const figureRef = (v: unknown) => {
  const r = isObj(v) ? v : {}
  return { design: str(r.design), step: str(r.step), ...(typeof r.pin === 'number' && r.pin > 0 ? { pin: Math.floor(r.pin) } : {}) }
}
/** Whether a figure shows forces, and which. */
const loadsShown = (v: unknown): { loads?: LoadsShown; shows?: ForceKind[] } => {
  if (!isObj(v) || (v.loads !== 'drawn' && v.loads !== 'rest')) return {}
  const shows = forceKinds(v.shows)
  return { loads: v.loads, ...(shows && !isUsual(shows) && { shows }) }
}
const pin = (v: Obj) => (typeof v.pin === 'number' && v.pin > 0 ? { pin: Math.floor(v.pin) } : {})

/** A crop leaves at least a tenth of the picture in each direction. */
function crop(v: unknown): { crop?: { left: number; top: number; right: number; bottom: number } } {
  if (!isObj(v)) return {}
  // At least a hundredth stays: a symbol may be cut out of a large map.
  const share = (n: unknown) => Math.min(0.99, Math.max(0, num(n, 0)))
  const c = { left: share(v.left), top: share(v.top), right: share(v.right), bottom: share(v.bottom) }
  if (c.left + c.right > 0.99 || c.top + c.bottom > 0.99 || !(c.left || c.top || c.right || c.bottom)) return {}
  return { crop: c }
}

/** An author's own number of a part, module or chapter. */
const ownNumber = (v: Obj): { number?: string } => { const n = str(v.number).trim().slice(0, 12); return n ? { number: n } : {} }

/** How a handbook writes its numbers: the patterns that differ from the usual ones. */
function numbering(v: unknown): { numbering?: Numbering } {
  if (!isObj(v)) return {}
  const out: Numbering = {}
  for (const k of ['part', 'module', 'chapter', 'figure'] as const) { const p = str(v[k]).trim().slice(0, 40); if (p) out[k] = p }
  return Object.keys(out).length ? { numbering: out } : {}
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
/** Pictures as a block shows them. */
const shown = (v: unknown): Shown[] => list(v).flatMap((s) => (isObj(s) && str(s.picture) ? [{ picture: str(s.picture), ...crop(s.crop) }] : []))

function parseBlock(v: unknown): Block {
  if (!isObj(v)) throw new FileError('The file contains a document part that cannot be read.')
  const id = str(v.id) || newId()
  switch (v.type) {
    case 'heading': return { type: 'heading', id, level: oneOf(v.level, [1, 2, 3] as const, 2), text: words(v.text) }
    case 'paragraph': return { type: 'paragraph', id, text: words(v.text) }
    case 'figure': {
      const c = v.crop
      const crop = isObj(c) && [c.x, c.y, c.w, c.h].every((n) => typeof n === 'number' && Number.isFinite(n)) && (c.w as number) > 0 && (c.h as number) > 0
        ? { crop: { x: c.x as number, y: c.y as number, w: c.w as number, h: c.h as number } } : {}
      return { type: 'figure', id, ref: figureRef(v.ref), caption: words(v.caption), ...crop, ...loadsShown(v) }
    }
    case 'compare': return { type: 'compare', id, figures: (Array.isArray(v.figures) ? v.figures : []).map((f: unknown) => ({ ref: figureRef(isObj(f) ? f.ref : {}), caption: words(isObj(f) ? f.caption : {}), ...loadsShown(f) })) }
    case 'method': return { type: 'method', id, design: str(v.design), ...pin(v), ...loadsShown(v) }
    case 'callout': return { type: 'callout', id, tone: oneOf(v.tone, ['warning', 'note', 'tip'] as const, 'note'), text: words(v.text) }
    case 'todo': return { type: 'todo', id, text: words(v.text) }
    case 'table': return trimShots({
      type: 'table', id, rows: list(v.rows).map((r) => list(r).map(words)),
      shots: list(v.shots).map((r) => list(r).map(shown)), ...(v.shotSize === 'small' || v.shotSize === 'large' ? { shotSize: v.shotSize } : {}),
    })
    case 'include': return { type: 'include', id, doc: str(v.doc), ...pin(v), ...(v.endsModule === true ? { endsModule: true as const } : {}), ...ownNumber(v) }
    case 'part': case 'module': return { type: v.type, id, text: words(v.text), ...ownNumber(v) }
    case 'picture': return {
      type: 'picture', id, caption: words(v.caption), credit: str(v.credit), width: oneOf(v.width, ['full', 'wide', 'half'] as const, 'full'),
      pictures: shown(v.pictures),
    }
    case 'list': return {
      type: 'list', id, ordered: v.ordered === true,
      items: (Array.isArray(v.items) ? v.items : []).map((i: unknown) => ({ text: words(isObj(i) ? i.text : {}), level: oneOf(isObj(i) ? i.level : 0, [0, 1, 2] as const, 0) })),
    }
    case 'facts': return { type: 'facts', id, rows: (Array.isArray(v.rows) ? v.rows : []).map((r: unknown) => ({ label: words(isObj(r) ? r.label : {}), value: words(isObj(r) ? r.value : {}) })) }
    case 'glossary': return { type: 'glossary', id, entries: (Array.isArray(v.entries) ? v.entries : []).map((e: unknown) => ({ term: words(isObj(e) ? e.term : {}), text: words(isObj(e) ? e.text : {}) })) }
    case 'contents': return { type: 'contents', id, ...(v.depth === 1 || v.depth === 3 ? { depth: v.depth } : {}) }
    case 'equipment': case 'pageBreak': case 'revisions': return { type: v.type, id }
    default: throw new FileError(`The file contains an unknown document part (${String(v.type)}).`)
  }
}

function parseDoc(v: unknown): Doc {
  if (!isObj(v) || !Array.isArray(v.blocks)) throw new FileError('The file contains a document that cannot be read.')
  const languages = [...new Set((Array.isArray(v.languages) ? v.languages : []).filter((l): l is Lang => LANGS.includes(l as Lang)))]
  const m = isObj(v.meta) ? v.meta : {}
  return {
    id: str(v.id) || newId(), kind: oneOf(v.kind, ['notice', 'handbook'] as const, 'notice'), title: words(v.title),
    languages: languages.length ? languages : [lang(undefined, 'en')], blocks: v.blocks.map(parseBlock),
    meta: {
      author: str(m.author), revision: str(m.revision), status: oneOf(m.status, ['draft', 'approved'] as const, 'draft'), approvedBy: str(m.approvedBy), validFrom: str(m.validFrom),
      organisation: str(m.organisation),
    },
    ...topicFrom(v.topic),
    updated: num(v.updated, Date.now()),
    ...(typeof v.style === 'string' && v.style ? { style: v.style } : {}),
    ...(isObj(v.cover) ? { cover: { ...(str(v.cover.picture) ? { picture: str(v.cover.picture) } : {}), credit: str(v.cover.credit) } } : {}),
    ...numbering(v.numbering),
  }
}

/** Pictures are held in the file, never fetched: a data URL of a PNG, JPEG or WebP picture, named by its content. */
const PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/

function parsePicture(v: unknown): Picture {
  if (!isObj(v) || typeof v.src !== 'string' || !PICTURE.test(v.src)) throw new FileError('The file contains a picture that cannot be read.')
  return { id: pictureId(v.src), src: v.src, width: Math.max(1, Math.round(num(v.width, 1))), height: Math.max(1, Math.round(num(v.height, 1))) }
}

function parseRelease(v: unknown): Release {
  if (!isObj(v)) throw new FileError('The file contains a release that cannot be read.')
  const base = { id: str(v.id), number: Math.max(1, Math.floor(num(v.number, 1))), saved: num(v.saved, 0), note: str(v.note) }
  if (v.of === 'design' && isObj(v.design)) return { ...base, of: 'design', design: parseDesign(v.design) }
  if (v.of === 'doc') return { ...base, of: 'doc', doc: parseDoc(v.doc) }
  throw new FileError('The file contains a release that cannot be read.')
}
