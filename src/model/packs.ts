import { gearType, type Port } from './catalog'
import { FileError, parseDesign } from './file-format'
import type { Product, RopeProduct } from './products'
import { LAYERS, type Layer, type Way } from './reeve'
import type { BlockType } from './documents'
import type { Design } from './types'

/**
 * Content packs: devices and document styles that are not part of the app, imported from a file and kept on the device.
 * A pack is data only. Everything in it is checked here before it is used: drawings may hold plain SVG shapes and
 * nothing else, colours and fonts are checked one by one, and fonts and logos are files inside the pack. So a pack can
 * neither run code nor make the app reach the network.
 */

export const PACK_FORMAT = 'ropecanvas-pack'
export const PACK_VERSION = 1

/** A real product as a version of a generic symbol, with our drawing of it. */
export interface PackDevice extends Product {
  /** SVG markup in the symbol's coordinates: `back` is drawn under ropes, `front` over them. */
  art: { back?: string; front?: string }
}

/** A font file for a style, as a data URL. */
export interface PackFont { family: string; weight: number; style: 'normal' | 'italic'; src: string }

/** A look for documents, as values. The app turns it into CSS scoped to the style. */
export interface PackStyle {
  id: string
  name: string
  about: string
  colors: {
    /** Title rule, chapter numbers, step numbers. */
    accent: string
    /** Warnings. */
    warn: string
    headings: string
    text: string
    /** Running header, meta line, notes. */
    soft: string
    /** Table rules and figure frames. */
    line: string
  }
  /** Font stacks, such as `Georgia, serif`, and sizes in points. */
  fonts: {
    headings: string; body: string; headingWeight: number; bodySize: number
    /** Line height as a multiple of the size, such as 1.4 for 10/14 pt. */
    lineHeight: number
    titleSize: number
    captionSize: number
    /** Third-level headings and below in the body font, bold, as many guides set subheadings. */
    subheadingsInBody: boolean
  }
  /** Page margins in millimetres. */
  page: { top: number; right: number; bottom: number; left: number }
  /** Figure captions in the accent colour or the text colour. */
  captions: 'accent' | 'text'
  faces: PackFont[]
  /** A rule under the title. */
  titleRule: boolean
  /** Warnings and notes as tinted boxes or as outlines on white. */
  callouts: 'tinted' | 'outline'
  /**
   * SVG markup drawn behind every page (viewBox 0 0 210 297): the first page, the others, a handbook's front cover and
   * the page each of its chapters starts on. The cover falls back to the first page's art, a chapter's to the others'.
   */
  backdrop?: { first?: string; later?: string; cover?: string; chapter?: string }
  /**
   * A logo on its own row above the title, at the left or right, as a data URL of a picture. `clear` is the space it
   * keeps free around it, as a share of its height, for logos whose guide asks for a clear zone.
   */
  logo?: { src: string; height: number; place: 'left' | 'right'; clear: number }
  /**
   * A handbook's front cover: the title's size in points and line height, the logo's height and the cover picture's
   * height in millimetres. Without it, the title is 1.7 times the title size and the logo 1.6 times its height.
   */
  cover?: { titleSize: number; lineHeight: number; logoHeight: number; pictureHeight: number }
  /**
   * How a handbook's chapter starts: a large number over the title (`number`), or the title as a headline with its
   * number in front (`plain`), in points. With `page`, the chapter's first page holds its title and as many of its
   * first `count` blocks as are of the `blocks` types, in a row; its text starts on the next page.
   */
  chapters?: { look: 'number' | 'plain'; size: number; lineHeight: number; page?: ChapterPage }
  /** A chapter's first paragraph set as its lead, in the heading font: size in points, line height and weight. */
  lead?: { size: number; lineHeight: number; weight: number }
}

export interface Pack {
  id: string
  name: string
  /** Who made it and from what: shown with the pack. */
  about: string
  /** Free text, such as a date: shown so that two copies of a pack can be told apart. */
  version: string
  devices: PackDevice[]
  /** Ropes by name, with the stretch their labels give. */
  ropes?: RopeProduct[]
  styles: PackStyle[]
  /** Drawings for the examples library, in groups; each group also becomes an example notice. */
  examples: PackExample[]
}

export interface PackExample {
  id: string
  /** The heading it stands under in the examples library. */
  group: string
  /** Where it comes from, shown on its card and in the notice made of its group. */
  source: string
  design: Design
}

export class PackError extends Error {}

/** What a chapter's first page holds with its title: of its first `count` blocks, those in a row of these types. */
export interface ChapterPage { blocks: ChapterPageBlock[]; count: number }
/** Blocks that can stand with a chapter's title on its first page. */
export const CHAPTER_PAGE_BLOCKS = ['facts', 'picture', 'figure', 'compare', 'paragraph', 'list', 'callout', 'table', 'heading'] as const satisfies readonly BlockType[]
export type ChapterPageBlock = (typeof CHAPTER_PAGE_BLOCKS)[number]

// ---------------------------------------------------------------- drawings

const ELEMENTS = new Set(['g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon'])
const ATTRIBUTES = new Set([
  'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points', 'transform',
  'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'stroke-dasharray',
  'stroke-opacity', 'stroke-miterlimit', 'opacity',
])
/** Numbers, path commands, colour names and hex colours, transforms: nothing that can name a file or run code. */
const VALUE = /^[-+#.,\w\s%()]*$/
const FUNCTIONS = /([a-z-]+)\(/gi
const ALLOWED_FUNCTIONS = new Set(['matrix', 'translate', 'scale', 'rotate', 'skewx', 'skewy', 'rgb', 'rgba'])

/**
 * Plain SVG shapes from a pack, written out again from what was understood, or a PackError. Elements, attributes and
 * values outside a short list are refused, not dropped, so a drawing never shows differently from how it was made.
 */
export function cleanArt(markup: string, what: string): string {
  const out: string[] = []
  const open: string[] = []
  const token = /<\/?([a-zA-Z]+)((?:\s+[a-zA-Z:-]+="[^"<>]*")*)\s*(\/?)>|\s+/y
  let at = 0
  while (at < markup.length) {
    token.lastIndex = at
    const m = token.exec(markup)
    if (!m) throw new PackError(`${what}: the drawing holds something other than shapes.`)
    at = token.lastIndex
    if (!m[1]) continue
    const tag = m[1]
    if (!ELEMENTS.has(tag)) throw new PackError(`${what}: <${tag}> is not allowed in a drawing.`)
    if (m[0].startsWith('</')) {
      if (open.pop() !== tag) throw new PackError(`${what}: the drawing's elements do not nest.`)
      out.push(`</${tag}>`)
      continue
    }
    const attrs: string[] = []
    for (const a of m[2].matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) {
      const [, name, value] = a
      if (!ATTRIBUTES.has(name)) throw new PackError(`${what}: the attribute ${name} is not allowed in a drawing.`)
      if (!VALUE.test(value) || [...value.matchAll(FUNCTIONS)].some((f) => !ALLOWED_FUNCTIONS.has(f[1].toLowerCase())))
        throw new PackError(`${what}: the value of ${name} is not allowed in a drawing.`)
      attrs.push(` ${name}="${value}"`)
    }
    if (m[3]) out.push(`<${tag}${attrs.join('')}/>`)
    else { open.push(tag); out.push(`<${tag}${attrs.join('')}>`) }
  }
  if (open.length) throw new PackError(`${what}: the drawing's elements do not nest.`)
  return out.join('')
}

// ---------------------------------------------------------------- reading a pack

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const ID = /^[a-z0-9][a-z0-9-]{0,62}$/
const COLOR = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i
/** A font stack: names, quotes, commas, spaces. No semicolons or braces, so it cannot leave its CSS rule. */
const STACK = /^[\w '"-]+(,[\w '"-]+)*$/
const FONT = /^data:(font\/woff2|font\/woff|application\/font-woff2?);base64,[A-Za-z0-9+/]+=*$/
const PICTURE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]+=*$/

function text(v: unknown, what: string, max = 400): string {
  if (typeof v !== 'string' || v.length > max) throw new PackError(`${what} is missing or too long.`)
  return v
}
function id(v: unknown, what: string): string {
  if (typeof v !== 'string' || !ID.test(v)) throw new PackError(`${what} needs an id of small letters, digits and dashes.`)
  return v
}
function matching(v: unknown, re: RegExp, what: string): string {
  if (typeof v !== 'string' || !re.test(v)) throw new PackError(`${what} cannot be read.`)
  return v
}
function number(v: unknown, lo: number, hi: number, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new PackError(`${what} must be a number from ${lo} to ${hi}.`)
  return v
}
function chapterPage(v: unknown, name: string): ChapterPage {
  if (!isObj(v)) throw new PackError(`${name}'s chapter page cannot be read.`)
  const blocks = list(v.blocks, `${name}'s chapter page blocks`).map((b) => {
    if (!CHAPTER_PAGE_BLOCKS.includes(b as ChapterPageBlock)) throw new PackError(`${name}'s chapter page names a block that cannot stand there (${String(b)}).`)
    return b as ChapterPageBlock
  })
  if (!blocks.length) throw new PackError(`${name}'s chapter page names no blocks.`)
  return { blocks: [...new Set(blocks)], count: Math.round(number(v.count, 1, 5, `${name}'s chapter page count`)) }
}
const list = (v: unknown, what: string): unknown[] => {
  if (v === undefined) return []
  if (!Array.isArray(v)) throw new PackError(`${what} must be a list.`)
  return v
}

function device(v: unknown, i: number): PackDevice {
  if (!isObj(v)) throw new PackError(`Device ${i + 1} cannot be read.`)
  const name = text(v.name, `Device ${i + 1}'s name`, 80)
  const what = `${name}`
  const type = gearType(text(v.kind, `${what}'s symbol`, 60))
  if (!type) throw new PackError(`${what} is a version of a symbol this app does not have.`)
  const ports: Port[] = list(v.ports, `${what}'s ports`).map((p) => {
    if (!isObj(p)) throw new PackError(`${what} has a port that cannot be read.`)
    const n = (v: unknown) => number(v, -1000, 1000, `${what}'s port`)
    const lead = isObj(p.lead) ? { x: n(p.lead.x), y: n(p.lead.y) } : undefined
    return {
      id: text(p.id, `${what}'s port`, 40), x: n(p.x), y: n(p.y), ...(p.r !== undefined ? { r: number(p.r, 0, 500, `${what}'s port`) } : {}),
      ...(p.hole !== undefined ? { hole: number(p.hole, 0, 500, `${what}'s port`) } : {}), ...(p.bar === true ? { bar: true as const } : {}), ...(lead ? { lead } : {}),
    }
  })
  // Switching between a product and its symbol keeps the ropes on: it must have the symbol's ports. More of its own are eyes, so they say how wide they are.
  const ids = ports.map((p) => p.id), known = type.ports.map((p) => p.id)
  if (new Set(ids).size !== ids.length || known.some((p) => !ids.includes(p)) || ports.some((p) => !known.includes(p.id) && !p.hole)) throw new PackError(`${what} has other ports than the ${type.name.toLowerCase()} symbol (${known.sort().join()}).`)
  const box = list(v.box, `${what}'s box`)
  if (box.length !== 4) throw new PackError(`${what}'s box needs four numbers.`)
  const art = isObj(v.art) ? v.art : {}
  let way: PackDevice['way']
  if (v.way !== undefined) {
    if (!isObj(v.way)) throw new PackError(`${what}'s way for the rope cannot be read.`)
    const at = list(v.way.ports, `${what}'s way`).map((p) => text(p, `${what}'s way`, 40))
    const read = (from: unknown) => {
      const line = list(from, `${what}'s way`).map((p): Way[number] => {
        if (!Array.isArray(p) || (p[2] !== undefined && !LAYERS.includes(p[2] as Layer))) throw new PackError(`${what}'s way for the rope has a point that cannot be read.`)
        const [x, y] = [0, 1].map((k) => number(p[k], -1000, 1000, `${what}'s way`))
        return p[2] === undefined ? [x, y] : [x, y, p[2] as Layer]
      })
      if (line.length < 2 || line.length > 100) throw new PackError(`${what}'s way for the rope needs 2 to 100 points.`)
      return line
    }
    if (!at.length || at.some((p) => !ports.some((q) => q.id === p))) throw new PackError(`${what}'s way for the rope names a port that it does not have.`)
    way = { ports: at, line: read(v.way.line), ...(v.way.spur !== undefined ? { spur: read(v.way.spur) } : {}) }
  }
  return {
    id: id(v.id, what), kind: type.kind, brand: text(v.brand, `${what}'s brand`, 60), name, ...(v.listed !== undefined ? { listed: text(v.listed, `${what}'s name in lists`, 80) } : {}), spec: typeof v.spec === 'string' ? text(v.spec, `${what}'s figures`) : '',
    box: box.map((n) => number(n, -1000, 1000, `${what}'s box`)) as PackDevice['box'], ports, ...(way ? { way } : {}),
    art: {
      ...(art.back !== undefined ? { back: cleanArt(text(art.back, `${what}'s drawing`, 200_000), what) } : {}),
      ...(art.front !== undefined ? { front: cleanArt(text(art.front, `${what}'s drawing`, 200_000), what) } : {}),
    },
  }
}

function rope(v: unknown, i: number): RopeProduct {
  if (!isObj(v)) throw new PackError(`Rope ${i + 1} cannot be read.`)
  const name = text(v.name, `Rope ${i + 1}'s name`, 80)
  return {
    id: id(v.id, name), brand: text(v.brand, `${name}'s brand`, 60), name, elongation: number(v.elongation, 0.05, 30, `${name}'s static elongation`),
    ...(v.dynamic === true ? { dynamic: true } : {}), spec: text(v.spec ?? '', `${name}'s figures`),
  }
}

function style(v: unknown, i: number): PackStyle {
  if (!isObj(v)) throw new PackError(`Style ${i + 1} cannot be read.`)
  const name = text(v.name, `Style ${i + 1}'s name`, 60)
  const c = isObj(v.colors) ? v.colors : {}, f = isObj(v.fonts) ? v.fonts : {}
  const color = (key: string) => matching(c[key], COLOR, `${name}'s ${key} colour`)
  const backdrop = isObj(v.backdrop) ? v.backdrop : undefined
  const logo = isObj(v.logo) ? v.logo : undefined
  return {
    id: id(v.id, name), name, about: text(v.about ?? '', `${name}'s description`),
    colors: { accent: color('accent'), warn: color('warn'), headings: color('headings'), text: color('text'), soft: color('soft'), line: color('line') },
    fonts: {
      headings: matching(f.headings, STACK, `${name}'s heading font`), body: matching(f.body, STACK, `${name}'s body font`),
      headingWeight: number(f.headingWeight ?? 600, 100, 900, `${name}'s heading weight`), bodySize: number(f.bodySize ?? 10.5, 7, 14, `${name}'s text size`),
      lineHeight: number(f.lineHeight ?? 1.45, 1, 2, `${name}'s line height`), titleSize: number(f.titleSize ?? 21, 12, 40, `${name}'s title size`),
      captionSize: number(f.captionSize ?? 9.5, 6, 14, `${name}'s caption size`), subheadingsInBody: f.subheadingsInBody === true,
    },
    page: (() => {
      const p = isObj(v.page) ? v.page : {}
      const m = (key: string) => number(p[key] ?? 14, 8, 40, `${name}'s ${key} margin`)
      return { top: m('top'), right: m('right'), bottom: m('bottom'), left: m('left') }
    })(),
    captions: v.captions === 'accent' ? 'accent' : 'text',
    faces: list(v.faces, `${name}'s fonts`).map((x) => {
      if (!isObj(x)) throw new PackError(`${name} has a font that cannot be read.`)
      return {
        family: matching(x.family, /^[\w -]{1,60}$/, `${name}'s font name`), weight: number(x.weight, 100, 900, `${name}'s font weight`),
        style: x.style === 'italic' ? 'italic' : 'normal', src: matching(x.src, FONT, `${name}'s font file`),
      }
    }),
    titleRule: v.titleRule !== false,
    callouts: v.callouts === 'outline' ? 'outline' : 'tinted',
    ...(backdrop ? { backdrop: Object.fromEntries((['first', 'later', 'cover', 'chapter'] as const)
      .filter((k) => backdrop[k] !== undefined)
      .map((k) => [k, cleanArt(text(backdrop[k], `${name}'s page art`, 200_000), name)])) } : {}),
    ...(logo ? { logo: logoOf(logo, name) } : {}),
    ...(isObj(v.cover) ? { cover: {
      titleSize: number(v.cover.titleSize ?? 34, 12, 60, `${name}'s cover title size`), lineHeight: number(v.cover.lineHeight ?? 1.2, 1, 2, `${name}'s cover title line height`),
      logoHeight: number(v.cover.logoHeight ?? 20, 5, 60, `${name}'s cover logo height`), pictureHeight: number(v.cover.pictureHeight ?? 150, 40, 220, `${name}'s cover picture height`),
    } } : {}),
    ...(isObj(v.chapters) ? { chapters: {
      look: v.chapters.look === 'plain' ? 'plain' : 'number',
      size: number(v.chapters.size ?? 24, 12, 48, `${name}'s chapter title size`), lineHeight: number(v.chapters.lineHeight ?? 1.2, 1, 2, `${name}'s chapter title line height`),
      ...(v.chapters.page !== undefined ? { page: chapterPage(v.chapters.page, name) } : {}),
    } } : {}),
    ...(isObj(v.lead) ? { lead: {
      size: number(v.lead.size ?? 12, 8, 20, `${name}'s lead size`), lineHeight: number(v.lead.lineHeight ?? 1.45, 1, 2, `${name}'s lead line height`),
      weight: number(v.lead.weight ?? 300, 100, 900, `${name}'s lead weight`),
    } } : {}),
  }
}

const logoOf = (v: Record<string, unknown>, name: string): NonNullable<PackStyle['logo']> => ({
  src: matching(v.src, PICTURE, `${name}'s logo`), height: number(v.height ?? 14, 5, 40, `${name}'s logo height`), place: v.place === 'right' ? 'right' : 'left',
  clear: number(v.clear ?? 0, 0, 1, `${name}'s logo clear zone`),
})

/** A pack from a file, every part of it checked. */
/** An example is a design as a project file holds it, read by the same checks; its words are only ever shown as text. */
function example(v: unknown): PackExample {
  if (!isObj(v)) throw new PackError('An example is not readable.')
  const title = isObj(v.design) && typeof v.design.title === 'string' ? v.design.title : 'An example'
  if (!isObj(v.design)) throw new PackError(`${title} has no drawing.`)
  let design: Design
  try { design = parseDesign(v.design) } catch (e) { throw new PackError(`${title}: ${e instanceof FileError ? e.message : 'the drawing is not readable.'}`) }
  const group = text(v.group, `${title}'s group`, 80).trim()
  if (!group) throw new PackError(`${title} has no group to stand under in the examples.`)
  return { id: id(v.id, title), group, source: text(v.source ?? '', `${title}'s source`, 200), design }
}

export function parsePack(json: string): Pack {
  let raw: unknown
  try { raw = JSON.parse(json) } catch { throw new PackError('This is not a content pack.') }
  if (!isObj(raw) || raw.format !== PACK_FORMAT) throw new PackError('This is not a content pack.')
  if (typeof raw.packVersion === 'number' && raw.packVersion > PACK_VERSION) throw new PackError('This pack was made for a newer version of RopeCanvas. Update the app to use it.')
  const name = text(raw.name, 'The pack’s name', 80)
  const pack: Pack = {
    id: id(raw.id, name), name, about: text(raw.about ?? '', 'The pack’s description', 2000), version: text(raw.version ?? '', 'The pack’s version', 40),
    devices: list(raw.devices, 'Devices').map(device), ...(raw.ropes !== undefined ? { ropes: list(raw.ropes, 'Ropes').map(rope) } : {}), styles: list(raw.styles, 'Styles').map(style),
    examples: list(raw.examples ?? [], 'Examples').map(example),
  }
  const dup = (ids: string[]) => ids.find((x, i) => ids.indexOf(x) !== i)
  const d = dup(pack.devices.map((x) => x.id)) ?? dup((pack.ropes ?? []).map((x) => x.id)) ?? dup(pack.styles.map((x) => x.id)) ?? dup(pack.examples.map((x) => x.id))
  if (d) throw new PackError(`The pack has two parts with the id ${d}.`)
  if (!pack.devices.length && !pack.ropes?.length && !pack.styles.length && !pack.examples.length) throw new PackError('The pack holds no devices, ropes, styles or examples.')
  return pack
}

export const isPackFile = (json: string): boolean => /^\s*\{\s*"format"\s*:\s*"ropecanvas-pack"/.test(json)

export const toPackFile = (p: Pack): string => JSON.stringify({ format: PACK_FORMAT, packVersion: PACK_VERSION, ...p })

/** A style with a new logo, or without one; checked like one from a file. */
export const withLogo = (s: PackStyle, logo: { src: string; height?: number; place?: string; clear?: number } | null): PackStyle => {
  if (!logo) { const out = { ...s }; delete out.logo; return out }
  return { ...s, logo: logoOf(logo, s.name) }
}

/** The style id used in documents: the pack's id and the style's, so packs cannot take each other's names. */
export const styleKey = (pack: string, style: string) => `${pack}.${style}`
