import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { Forces } from '../draw/Forces'
import { Scene } from '../draw/Scene'
import { viewBox } from '../export/render'
import { parseInline, plainText, type Inline } from '../model/markup'
import type { ForceKind } from '../model/forces'
import { designFor, designRefs, designText, itemKey, itemsIn, readingOrder, releasesOf, targetsOf, type Target, textIn, type Block, type DivisionType, type Doc, type FigureRef, type Library, type ListItem, type Forced, type Picture, type Placed, type ShotSize, type Shown } from '../model/documents'
import type { Box } from '../model/geometry'
import { equipment, type PartRow } from '../model/ops'
import type { Design, Lang, Step, Words } from '../model/types'
import type { ChapterPage } from '../model/packs'
import { loadsIn } from '../simulation/loads'
import { gearIn } from './gear-words'
import { frameOf, itemsOf, loadsNote, type Shot } from './loads'
import { GAP, PAGE, pagesOf, paginate, type Piece } from './pages'
import { columnWidths } from './columns'
import { styleOf, type PageKind } from './styles'
import { dateIn, wordsIn, type Word } from './words'

/*
 * The one renderer of documents: on screen, in print, and for the sheet, which is a document with one method in it.
 * It lays the document out on A4 pages, on screen as in print: blocks do not break across pages, a method runs over
 * pages row by row, headings stay with what follows, and a page break block starts a new page. A handbook opens with
 * a front cover, and each of its parts, modules and chapters starts a page with its number and title.
 */

export interface ViewOptions {
  /** Figures per row in a method. Defaults to the design's own sheet setting. */
  columns?: 1 | 2
  /** The "Drawn with RopeCanvas" line at the foot. */
  branding?: boolean
  /** Show the date the content was last changed in the header, as the sheet does. */
  date?: number
  /** Marks for the author that do not print: figures changed since release, page breaks. */
  screen?: boolean
  /** Title and page number at the top of every page. */
  runningHeader?: boolean
  /** Translating: words that still show the original are marked. */
  markUntranslated?: boolean
  /**
   * Editing: blocks can be picked, by `data-block`. Blocks of an included document pick the include. Which one is
   * picked is not told here: the editor outlines it, so that picking does not draw a long document anew.
   */
  pick?: { onPick: (block: string) => void }
}

interface Ctx {
  lib: Library; lang: Lang; words: Record<Word, string>; options: ViewOptions
  /** The page each placed block starts on, once the pages are laid out. */
  pageOf?: Map<string, number>
  /** What cross-references point to, by block id. */
  targets: Map<string, Target>
}

/** Words in the reading language, else in the language they were written in. */
const say = (c: Ctx, w: Words, doc: Doc) => textIn(w, c.lang, doc.languages[0])
/** Text of a block; while editing, an empty one shows what it is for, so it can be found and picked. */
const shown = (c: Ctx, w: Words, doc: Doc, empty: string): ReactNode => marked(c, w, doc) || (c.options.pick ? <span className="placeholder">{empty}</span> : '')
/** A word of a design: its translation when there is one. */
const designWord = (c: Ctx, d: Design, key: string, original: string) => designText(d, c.lang, key, original)
/** While translating, words still in the original stand out. */
const fallback = (c: Ctx, translated: boolean, text: string): ReactNode =>
  c.options.markUntranslated && !translated && text ? <span className="untranslated" title="Not translated yet">{inline(c, text)}</span> : inline(c, text)

/** What a cross-reference reads: "Fig. 3.2", "Chapter 3", or a heading's title and page. */
function refLabel(c: Ctx, id: string): string | null {
  const t = c.targets.get(id)
  if (!t) return null
  const w = c.words
  switch (t.kind) {
    case 'figure': return `${w.figure} ${t.numbers.length > 1 ? `${t.numbers[0]}–${t.numbers[t.numbers.length - 1]}` : t.numbers[0]}`
    case 'chapter': case 'part': case 'module': return `${w[t.kind]} ${t.number}`
    case 'heading': {
      const page = c.pageOf?.get(t.key)
      return `${w.quoteOpen}${plainText(say(c, t.text, t.doc))}${w.quoteClose}${page ? ` (${w.page} ${page})` : ''}`
    }
  }
}
/** The id a placed block has on the page, for the contents and cross-references to lead to. */
/** The id of a block's first piece on the page. */
export const anchor = (key: string) => `at-${key.replace(/[^\w-]/g, '.')}`
/** While editing, a click picks the block a link is in; with Ctrl or Cmd it opens the link all the same. */
const unlessPicking = (c: Ctx) => (c.options.pick
  ? { tabIndex: -1, onClick: (e: MouseEvent) => { if (!e.ctrlKey && !e.metaKey) e.preventDefault() } }
  : {})
/** Text with its emphasis and links, and its cross-references shown as what they point to. */
function inline(c: Ctx, text: string): ReactNode {
  const show = (xs: Inline[]): ReactNode => xs.map((x, i) => {
    if (x.kind === 'text') return x.text
    if (x.kind === 'link') {
      // A long address breaks after its strokes.
      const of = x.bare && x.of[0].kind === 'text' ? x.of[0].text.split(/(?<=[/_?=&-])(?=[^/])/).flatMap((t, k) => (k ? [<wbr key={k} />, t] : [t])) : show(x.of)
      return <a key={i} className="link" href={x.href} target="_blank" rel="noopener noreferrer" {...unlessPicking(c)}>{of}</a>
    }
    if (x.kind !== 'ref') { const As = x.kind; return <As key={i}>{show(x.of)}</As> }
    const label = refLabel(c, x.id)
    return label ? <a key={i} className="xref" href={`#${anchor(c.targets.get(x.id)!.key)}`} {...unlessPicking(c)}>{label}</a> : <span key={i} className="xref broken">[{c.words.brokenRef}]</span>
  })
  const parts = parseInline(text)
  return parts.length === 1 && parts[0].kind === 'text' ? parts[0].text : parts.length ? show(parts) : ''
}
/** Text with cross-references, as plain words. */
const plain = (c: Ctx, text: string) => plainText(text, (id) => refLabel(c, id) ?? `[${c.words.brokenRef}]`)
const marked = (c: Ctx, w: Words, doc: Doc) => fallback(c, c.lang === doc.languages[0] || !!w[c.lang], say(c, w, doc))
const designMarked = (c: Ctx, d: Design, key: string, original: string) =>
  fallback(c, c.lang === (d.language ?? 'en') || !!d.translations?.[c.lang]?.[key], designWord(c, d, key, original))

/** Memoized: the editor keeps its props the same objects while nothing in them changes. */
export const DocumentView = memo(function DocumentView({ doc, lib, lang, options = {}, style }: { doc: Doc; lib: Library; lang: Lang; options?: ViewOptions; style?: CSSProperties }) {
  const ref = useRef<HTMLElement>(null)
  // Pieces that start a page, from the last measurement. Until the page is laid out, everything is on one page.
  const [starts, setStarts] = useState<string[] | null>(null)
  const [fonts, setFonts] = useState(0)
  useEffect(() => { void document.fonts?.ready.then(() => setFonts((n) => n + 1)) }, [])

  const order = readingOrder(lib, doc)
  const look = styleOf(doc.style)
  const base: Ctx = { lib, lang, words: wordsIn(lang), options, targets: targetsOf(order) }
  const pieces = piecesOf(order, base, look.chapterPage)
  const pages = pagesOf(pieces, starts ?? [])
  // A handbook's front cover is its first page; the title is on it, not on the page after.
  const cover = doc.kind === 'handbook'
  const first = cover ? 2 : 1, total = pages.length + first - 1
  const pageOf = new Map<string, number>()
  if (starts) pages.forEach((ps, i) => ps.forEach((p) => pageOf.set(p.key.split('#')[0], i + first)))
  const kindOf = (ps: DocPiece[], i: number): PageKind =>
    ps[0] && (opens(ps[0].placed) || divides(ps[0].placed)) ? 'chapter' : i === 0 && !cover ? 'first' : 'later'
  const c: Ctx = { ...base, pageOf: starts ? pageOf : undefined }
  // What every cross-reference reads now: a piece that shows the same as before is not drawn again (`Piece`).
  const refs = [...c.targets.keys()].map((id) => refLabel(c, id)).join('\n')
  const title = say(c, doc.title, doc) || c.words.untitled
  const m = doc.meta
  const about = options.date !== undefined
    ? [m.author, dateIn(lang, options.date)]
    : [m.author, m.revision && `${c.words.revision} ${m.revision}`, m.validFrom && `${c.words.validFrom} ${m.validFrom}`, m.status === 'approved' ? m.approvedBy && `${c.words.approvedBy} ${m.approvedBy}` : m.revision && c.words.draft]

  // Measures every piece where it is shown, then lays the pages out again. Sizes do not depend on the page a piece
  // is on, so the second pass finds the same pages and stops.
  // After every render on purpose: any change can move a page break.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const root = ref.current
    const page = root?.querySelector('.page')
    if (!root || !page) return
    const mm = page.getBoundingClientRect().width / PAGE.width
    if (!mm) return
    const heights: Record<string, number> = {}
    for (const el of root.querySelectorAll<HTMLElement>('[data-piece]')) heights[el.dataset.piece!] = el.getBoundingClientRect().height / mm
    const wrap = root.querySelector('.head-wrap')
    const head = wrap ? wrap.getBoundingClientRect().height / mm + GAP : 0
    const margins = look.page ?? { top: PAGE.margin, bottom: PAGE.margin }
    const next = paginate(pieces, heights, head, PAGE.height - margins.top - margins.bottom)
    if (!starts || next.join('\n') !== starts.join('\n')) setStarts(next)
  })
  void fonts

  // The clear zone below the logo keeps the title off it; above and to the side are the page margins.
  const clear = (height: number) => `${Math.max(5, (look.logo?.clear ?? 0) * height)}mm`
  const logo = look.logo && (
    <div className={`doc-logo-row ${look.logo.place}`} style={{ marginBottom: clear(look.logo.height) }}>
      <img className="doc-logo" src={look.logo.src} alt="" style={{ height: `${look.logo.height}mm` }} />
    </div>
  )
  const line = about.filter(Boolean).join(', ')
  // The cover: the organisation and the logo across the top, the picture, then the title.
  const coverLogo = look.coverLogo ?? (look.logo ? look.logo.height * 1.6 : 0)
  const coverPicture = cover && doc.cover?.picture ? lib.pictures.find((x) => x.id === doc.cover!.picture) : undefined

  return (
    <article className={`document style-${look.className}`} lang={lang} style={style} ref={ref}>
      {cover && (
        <div className={`page paper page-cover${coverPicture ? ' with-picture' : ''}`} data-page={1}>
          {look.backdrop && <div className="backdrop" aria-hidden>{look.backdrop('cover')}</div>}
          {(look.logo || m.organisation) && (
            <div className={`cover-top ${look.logo?.place ?? 'right'}`} style={{ marginBottom: clear(coverLogo) }}>
              <span className="organisation">{m.organisation}</span>
              {look.logo && <img className="doc-logo" src={look.logo.src} alt="" style={{ height: `${coverLogo}mm` }} />}
            </div>
          )}
          {coverPicture && (
            <figure className="cover-picture">
              <img src={coverPicture.src} alt="" width={coverPicture.width} height={coverPicture.height} />
              {doc.cover!.credit && <figcaption className="credit">{c.words.credit}: {doc.cover!.credit}</figcaption>}
            </figure>
          )}
          <header className="cover-head"><h1>{title}</h1>{line && <p>{line}</p>}</header>
        </div>
      )}
      {pages.map((ps, i) => (
        <div className={`page paper page-${kindOf(ps, i)}`} key={i} data-page={i + first}>
          {look.backdrop && <div className="backdrop" aria-hidden>{look.backdrop(kindOf(ps, i))}</div>}
          {options.runningHeader && <div className="running" aria-hidden><span>{title}</span><span>{i + first} / {total}</span></div>}
          {i === 0 && !cover && (
            <div className="head-wrap">
              {logo}
              <header className="doc-head"><h1>{title}</h1><p>{line}</p></header>
            </div>
          )}
          {ps[0]?.repeat !== undefined && <RepeatedHead p={ps[0]} c={c} />}
          {ps.map((p) => <Piece key={p.key} p={p} c={c} order={order} refs={refs} />)}
          {i === 0 && options.pick && order.length === 0 && <p className="empty-doc">Add a block from the outline to start.</p>}
          {options.branding && i === pages.length - 1 && <footer>{c.words.drawnWith}</footer>}
        </div>
      ))}
    </article>
  )
})

/**
 * A part of the document that does not break across pages: a block, a chapter title, one row of a method or a table, or one
 * point of a list with the points under it (`points`: where they start and end in the list).
 */
interface DocPiece extends Piece {
  placed: Placed; part?: { row: Step[]; first: number } | 'notes'; points?: [number, number]
  /** Of a contents block that runs over pages, the entries this part shows, and whether it is the first part. */
  contents?: { entries: Entry[]; first: boolean }
  /** The header of a table that runs over pages (`from` 0), or one of its rows, with the share of the width each column takes. */
  row?: { from: number; widths: number[] }
  /** A chapter's first paragraph: its lead, which a style may set apart. */
  lead?: boolean
}

/** A chapter of the handbook itself, not one inside a chapter: it starts a page, with its title as an opener. */
const opens = (p: Placed) => p.kind === 'chapter' && !p.key.includes('/')

/** A part or module of the handbook itself: it starts a page, with what introduces it. */
const divides = (p: Placed) => p.kind === 'block' && p.number !== undefined

/** The pieces a document is laid out in, in its style: what pagination gets. */
export function piecesFor(doc: Doc, lib: Library, lang: Lang, options: ViewOptions = {}): DocPiece[] {
  const order = readingOrder(lib, doc)
  return piecesOf(order, { lib, lang, words: wordsIn(lang), options, targets: targetsOf(order) }, styleOf(doc.style).chapterPage)
}

/**
 * Where a chapter's first page ends, by the index in `order` of the piece it ends with: its title, then those of its
 * first blocks, in a row, that the style lets stand with it. Only where something stands with the title.
 */
function chapterPages(order: Placed[], page: ChapterPage): Set<number> {
  const ends = new Set<number>()
  order.forEach((p, i) => {
    if (!opens(p) || p.kind !== 'chapter' || !p.doc) return
    let n = 0
    for (const b of p.doc.blocks.slice(0, page.count)) {
      const at = order[i + 1 + n]
      if (!(page.blocks as readonly string[]).includes(b.type) || at?.kind !== 'block' || at.block.id !== b.id) break
      n++
    }
    if (n) ends.add(i + n)
  })
  return ends
}

/**
 * The document as pieces. A method becomes its rows of steps and its notes, a list its points and a table its rows, so
 * that they can run over pages.
 */
function piecesOf(order: Placed[], c: Ctx, chapterPage?: ChapterPage): DocPiece[] {
  const ends = chapterPage ? chapterPages(order, chapterPage) : new Set<number>()
  // A chapter's first page holds the pieces from its title to the end: they stay together.
  const held = new Set<number>()
  for (const end of ends) for (let k = end - 1; k >= 0 && !opens(order[k]); k--) held.add(k)
  return order.flatMap((p, i): DocPiece[] => {
    if (ends.has(i)) return [{ key: p.key, placed: p, breakAfter: true }]
    if (held.has(i)) return [{ key: p.key, placed: p, keep: true }]
    // In a handbook each chapter starts a new page.
    if (p.kind === 'chapter') return [{ key: p.key, placed: p, keep: true, breakBefore: opens(p) }]
    if (divides(p)) return [{ key: p.key, placed: p, keep: true, breakBefore: true }]
    const b = p.block
    if (b.type === 'method') {
      const d = designFor(c.lib, b.design, b.pin).design
      if (!d) return [{ key: p.key, placed: p }]
      const columns = d.steps.length === 1 ? 1 : (c.options.columns ?? d.sheet.columns)
      const rows: DocPiece[] = []
      for (let i = 0; i < d.steps.length; i += columns)
        rows.push({ key: `${p.key}#${i}`, placed: p, part: { row: d.steps.slice(i, i + columns), first: i }, before: i ? 2 : 0 })
      if (!rows.length) rows.push({ key: p.key, placed: p, part: { row: [], first: 0 } })
      return designWord(c, d, 'notes', d.notes) ? [...rows, { key: `${p.key}#notes`, placed: p, part: 'notes', before: 2 }] : rows
    }
    // The contents run over pages entry by entry; one with entries under it stays with the first of them.
    if (b.type === 'contents') {
      const entries = contentsOf(scoped(order, p), c, b.depth)
      if (entries.length < 2) return [{ key: p.key, placed: p }]
      return entries.map((e, k): DocPiece => ({ key: `${p.key}#${k}`, placed: p, contents: { entries: [e], first: k === 0 }, before: k ? -GAP : 0, keep: k + 1 < entries.length && rank(entries[k + 1]) > rank(e) }))
    }
    if (b.type === 'list' && b.items.length > 1) {
      const starts = b.items.flatMap((it, i) => (i === 0 || it.level === 0 ? [i] : []))
      return starts.map((start, k): DocPiece => ({ key: `${p.key}#${start}`, placed: p, points: [start, starts[k + 1] ?? b.items.length], before: k ? -GAP + 0.6 : 0 }))
    }
    // A table runs over pages row by row, under its header again on each. Two rows stay with the header and two together
    // at the end, so one that short does not break.
    if (b.type === 'table' && b.rows.length > 5) {
      const widths = columnWidths(b.rows.map((r) => r.map((t) => plain(c, say(c, t, p.doc)))), shotRoom(b, c))
      const head = `${p.key}#0`
      return b.rows.map((_, k): DocPiece => ({ key: `${p.key}#${k}`, placed: p, row: { from: k, widths }, before: k ? -GAP : 0, keep: k < 2 || k === b.rows.length - 2, ...(k ? { repeat: head } : {}) }))
    }
    // The first paragraph after a chapter's title, or after what stands with it on the chapter's first page.
    const lead = b.type === 'paragraph' && i > 0 && (opens(order[i - 1]) || ends.has(i - 1))
    return [{ key: p.key, placed: p, keep: b.type === 'heading', breakAfter: b.type === 'pageBreak', ...(lead ? { lead } : {}) }]
  })
}

/** Blocks that sum up the whole document: drawn again whenever it is. */
const SUMMARIES: Block['type'][] = ['contents', 'equipment', 'revisions']

/** Whether two placings of a piece show the same, so that it need not be drawn again. */
function samePiece(a: DocPiece, b: DocPiece): boolean {
  const x = a.placed, y = b.placed
  if (x.block !== y.block || x.doc !== y.doc || x.key !== y.key || a.lead !== b.lead || a.before !== b.before) return false
  if (x.kind === 'chapter' || y.kind === 'chapter') return x.kind === 'chapter' && y.kind === 'chapter' && x.number === y.number && x.changed === y.changed
  if (SUMMARIES.includes(x.block.type) || x.figures.join() !== y.figures.join() || x.chapter !== y.chapter || x.number !== y.number) return false
  if (a.points?.join() !== b.points?.join() || a.row?.from !== b.row?.from || a.row?.widths.join() !== b.row?.widths.join()) return false
  const row = (p: DocPiece) => (p.part === undefined ? '' : p.part === 'notes' ? 'notes' : `${p.part.first}:${p.part.row.map((s) => s.id).join()}`)
  return row(a) === row(b)
}

type PieceProps = { p: DocPiece; c: Ctx; order: Placed[]; refs: string }
/**
 * A piece, drawn again only when what it shows may have changed: its own block and numbers, the language, the view
 * options, the drawings and pictures it may show, or what cross-references read. Typing in a long handbook's title
 * otherwise drew every page anew on every key.
 */
const Piece = memo(PieceView, (a: PieceProps, b: PieceProps) =>
  a.refs === b.refs && a.c.lang === b.c.lang && a.c.options === b.c.options && a.c.lib.designs === b.c.lib.designs &&
  a.c.lib.releases === b.c.lib.releases && a.c.lib.pictures === b.c.lib.pictures && samePiece(a.p, b.p))

function PieceView({ p, c, order }: PieceProps) {
  const { placed } = p
  const b = placed.kind === 'block' ? placed.block : null
  const view = b?.type === 'method' && p.part
    ? <MethodPart design={b.design} pin={b.pin} loads={b.loads} shows={b.shows} part={p.part} c={c} />
    : b?.type === 'list' && p.points && placed.kind === 'block'
      ? <ListView items={b.items.slice(...p.points)} ordered={b.ordered} start={b.items.slice(0, p.points[0]).filter((it) => it.level === 0).length + 1} doc={placed.doc} c={c} />
      : b?.type === 'table' && p.row && placed.kind === 'block'
        ? <TableRow b={b} doc={placed.doc} row={p.row} c={c} />
      : p.contents
        ? <ContentsView entries={p.contents.entries} first={p.contents.first} c={c} />
        : <PlacedView p={placed} order={order} c={c} lead={p.lead} />
  const pick = c.options.pick
  const style = p.before ? { marginTop: `${p.before}mm` } : undefined
  // What leads to a block leads to its first piece.
  const id = /#[^0]|#0./.test(p.key) ? undefined : anchor(placed.key)
  if (!pick) return <div id={id} className="piece" data-piece={p.key} style={style}>{view}</div>
  const block = placed.key.split('/')[0]
  return (
    <div
      id={id} className={`piece pickable${placed.key.includes('/') ? ' inside' : ''}`}
      data-piece={p.key} data-block={block} style={style} onClick={() => pick.onPick(block)}
    >{view}</div>
  )
}

/** The header of a table above the row its next page starts with. It is not measured: the first one is. */
function RepeatedHead({ p, c }: { p: DocPiece; c: Ctx }) {
  const at = p.placed
  if (at.kind !== 'block' || at.block.type !== 'table' || !p.row) return null
  return <div className="piece repeated"><TableRow b={at.block} doc={at.doc} row={{ ...p.row, from: 0 }} c={c} /></div>
}

type Table = Extract<Block, { type: 'table' }>
/** How high and wide pictures in cells are at most, in mm. */
const SHOT_SIZE: Record<ShotSize, [height: number, width: number]> = { small: [8, 14], medium: [15, 26], large: [32, 50] }
/** The size of a picture in a cell, in mm: as large as fits, but no blurred enlargement. */
function shotSize(b: Table, s: Shown, c: Ctx): { width: number; aspect: number } {
  const [high, wide] = SHOT_SIZE[b.shotSize ?? 'medium'], pic = c.lib.pictures.find((p) => p.id === s.picture)
  if (!pic) return { width: wide, aspect: wide / high }
  const { w, aspect } = cropped(pic, s)
  return { width: Math.min(high * aspect, wide, pic.width * w * MM_PER_PIXEL), aspect }
}
/** How much of the page the pictures in each column take: up to two side by side, others go below. */
const shotRoom = (b: Table, c: Ctx): number[] => {
  const cols = Math.max(0, ...(b.shots ?? []).map((r) => r.length))
  return Array.from({ length: cols }, (_, j) => Math.max(0, ...b.shots!.map((r) => (r[j] ?? []).slice(0, 2).reduce((sum, s) => sum + shotSize(b, s, c).width + 2, 0))) / WIDE)
}

/** What a cell holds: its pictures, and its words under them. */
function Cell({ b, row, col, doc, c }: { b: Table; row: number; col: number; doc: Doc; c: Ctx }) {
  const words = marked(c, b.rows[row]?.[col] ?? {}, doc), shots = b.shots?.[row]?.[col] ?? []
  if (!shots.length) return words
  // For those who cannot see it, a picture is named by the words in its row.
  const alt = b.rows[row].map((t) => plain(c, say(c, t, doc))).filter(Boolean).join(', ')
  return <><span className="cell-shots">{shots.map((s, i) => <ShotView key={i} shown={s} c={c} alt={alt} width={shotSize(b, s, c).width} />)}</span>{words}</>
}

/** One row of a table that runs over pages: a table of its own, whose columns line up with those of the others. */
function TableRow({ b, doc, row: { from, widths }, c }: { b: Extract<Block, { type: 'table' }>; doc: Doc; row: NonNullable<DocPiece['row']>; c: Ctx }) {
  const cells = widths.map((_, j) => <Cell key={j} b={b} row={from} col={j} doc={doc} c={c} />)
  return (
    <table className="doc-table split">
      <colgroup>{widths.map((w, j) => <col key={j} style={{ width: `${w}%` }} />)}</colgroup>
      {from ? <tbody><tr>{cells.map((t, j) => <td key={j}>{t}</td>)}</tr></tbody> : <thead><tr>{cells.map((t, j) => <th key={j} scope="col">{t}</th>)}</tr></thead>}
    </table>
  )
}

/** The part of the order a block in a chapter sums up: its chapter's. */
function scoped(order: Placed[], p: Placed): Placed[] {
  const at = p.key.slice(0, p.key.lastIndexOf('/') + 1)
  return at ? order.filter((x) => x.key.startsWith(at)) : order
}

function PlacedView({ p, order, c, lead }: { p: Placed; order: Placed[]; c: Ctx; lead?: boolean }) {
  if (p.kind === 'chapter') {
    if (!p.doc) return <Missing c={c} what={p.block.doc ? 'missingDoc' : 'unchosenDoc'} />
    // An opener is drawn the same wherever it lands, so that measuring it once is enough.
    return <h2 className={`chapter${opens(p) ? ' opener' : ''}`}><span className="chapter-no">{p.number}</span>{say(c, p.doc.title, p.doc) || c.words.untitled}{p.changed && <Changed c={c} />}</h2>
  }
  // Generated blocks cover the document they are in: in a chapter, that chapter.
  // Only contents and equipment read the order, those in a chapter its part of it: filtering it for every block made
  // laying out a long handbook quadratic.
  const own = p.block.type === 'contents' || p.block.type === 'equipment' ? scoped(order, p) : order
  if (p.block.type === 'part' || p.block.type === 'module') return (
    <h2 className={`division ${p.block.type}`}>{p.number && <span className="division-no">{c.words[p.block.type]} {p.number}</span>}{shown(c, p.block.text, p.doc, `Untitled ${p.block.type}`)}</h2>
  )
  return <BlockView b={p.block} doc={p.doc} figures={p.figures} order={own} c={c} lead={lead} />
}

function BlockView({ b, doc, figures, order, c, lead }: { b: Block; doc: Doc; figures: string[]; order: Placed[]; c: Ctx; lead?: boolean }) {
  switch (b.type) {
    case 'heading': {
      const H = b.level === 1 ? 'h2' : b.level === 2 ? 'h3' : 'h4'
      return <H className="heading">{shown(c, b.text, doc, 'Empty heading')}</H>
    }
    case 'paragraph': return <p className={`paragraph${lead ? ' lead' : ''}`}>{shown(c, b.text, doc, 'Empty paragraph')}</p>
    case 'figure': return <div className="block-figure"><FigureView at={b.ref} loads={b.loads} shows={b.shows} size={[WIDE, 120]} crop={b.crop} caption={marked(c, b.caption, doc)} number={figures[0]} c={c} /></div>
    case 'compare': {
      // Figures of one design share a frame, so that they line up and show the scene at one scale.
      const shots = b.figures.flatMap((f): Shot[] => { const { design, step } = shotAt(c, f.ref); return design && step ? [{ design, step, loads: f.loads, shows: f.shows }] : [] })
      const same = shots.length === b.figures.length && shots.every((s) => s.design.id === shots[0].design.id)
      const n = Math.min(3, b.figures.length), size = [(WIDE - 6 * (n - 1)) / n, 120] as const, frame = same ? frameOf(shots, size, c.lang) ?? undefined : undefined
      return (
        <div className={`compare count-${Math.min(3, b.figures.length)}`}>
          {b.figures.map((f, i) => <FigureView key={i} at={f.ref} loads={f.loads} shows={f.shows} size={size} frame={frame} caption={marked(c, f.caption, doc)} number={figures[i]} c={c} />)}
        </div>
      )
    }
    case 'method': return <Missing c={c} what={b.design ? 'missing' : 'unchosen'} />
    case 'callout': return (
      <aside className={`callout ${b.tone}`}><b>{c.words[b.tone]}</b><p>{shown(c, b.text, doc, 'Empty callout')}</p></aside>
    )
    case 'todo': return <aside className="callout todo"><b>{c.words.todo}</b><p>{shown(c, b.text, doc, 'Empty TODO')}</p></aside>
    case 'table': {
      const [head, ...rows] = b.rows
      return (
        <table className="doc-table">
          {head && <thead><tr>{head.map((_, i) => <th key={i} scope="col"><Cell b={b} row={0} col={i} doc={doc} c={c} /></th>)}</tr></thead>}
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((_, j) => <td key={j}><Cell b={b} row={i + 1} col={j} doc={doc} c={c} /></td>)}</tr>)}</tbody>
        </table>
      )
    }
    case 'picture': {
      const caption = marked(c, b.caption, doc)
      const credit = b.credit && <span className="credit">({c.words.credit}: {b.credit})</span>
      const alt = plain(c, say(c, b.caption, doc)) || `${c.words.figureLong} ${figures[0]}`
      return (
        <figure className={`block-picture ${b.width}`}>
          <div className="shots">
            {b.pictures.length ? b.pictures.map((s, i) => <ShotView key={i} shown={s} c={c} alt={b.pictures.length > 1 ? `${alt} (${i + 1})` : alt} />) : <Missing c={c} what="missingPicture" />}
          </div>
          <figcaption><b>{c.words.figure} {figures[0]}</b> {caption} {credit}</figcaption>
        </figure>
      )
    }
    case 'list': return <ListView items={b.items} ordered={b.ordered} doc={doc} c={c} />
    case 'facts': return (
      <dl className="facts">
        {b.rows.map((r, i) => <div key={i}><dt>{marked(c, r.label, doc)}</dt><dd>{marked(c, r.value, doc)}</dd></div>)}
      </dl>
    )
    case 'equipment': return <EquipmentView order={order} c={c} />
    case 'contents': return <ContentsView entries={contentsOf(order, c, b.depth)} first c={c} />
    case 'revisions': return <RevisionsView doc={doc} c={c} />
    case 'glossary': return <GlossaryView b={b} doc={doc} c={c} />
    // The page itself shows the break; while editing, a mark at the foot of the page can be picked.
    case 'pageBreak': return c.options.pick ? <div className="page-break" aria-hidden><span>{c.words.pageBreak}</span></div> : null
    // Drawn by `PlacedView`.
    case 'include': case 'part': case 'module': return null
  }
}

const Missing = ({ c, what = 'missing' }: { c: Ctx; what?: Word }) => <div className="missing">{c.words[what]}</div>
const Changed = ({ c }: { c: Ctx }) => (c.options.screen ? <span className="changed">{c.words.changed}</span> : null)

/** How wide a page's column is, in millimetres. */
const WIDE = PAGE.width - 2 * PAGE.margin
/** The step a figure shows. */
function shotAt(c: Ctx, at: FigureRef) {
  const { design, changed } = designFor(c.lib, at.design, at.pin)
  return { design, changed, step: design?.steps.find((s) => s.id === at.step) ?? design?.steps[0] }
}
const LoadsNote = ({ step, shows, c }: { step: Step; shows?: ForceKind[]; c: Ctx }) => { const note = loadsNote(step, c.lang, shows); return note && <small className="loads-note">{note}</small> }

function FigureView({ at, crop, frame, loads, shows, size, caption, number, c }: { at: FigureRef; crop?: Box; frame?: { box: Box; px: number }; size: readonly [number, number]; caption: ReactNode; number: string; c: Ctx } & Forced) {
  const { design, step, changed } = shotAt(c, at)
  if (!design || !step) return <figure><Missing c={c} what={at.design ? 'missing' : 'unchosen'} /><figcaption><b>{c.words.figure} {number}</b> {caption}</figcaption></figure>
  const text = caption || designMarked(c, design, `${step.id}.title`, step.title)
  return (
    <figure>
      <Drawing shot={{ design, step, loads, shows }} lang={c.lang} {...(frame ?? frameOf([{ design, step, loads, shows }], size, c.lang, crop)!)} label={`${c.words.figureLong} ${number}`} />
      <figcaption><b>{c.words.figure} {number}</b> {text}{changed && <Changed c={c} />}{loads && <LoadsNote step={step} shows={shows} c={c} />}</figcaption>
    </figure>
  )
}

const Drawing = ({ shot, lang, box, px, label }: { shot: Shot; lang: Lang; box: Box; px: number; label: string }) => (
  <svg viewBox={viewBox(box)} role="img" aria-label={label}>
    <Scene items={itemsIn(shot.design, lang, itemsOf(shot))} layers={shot.design.layers} />
    {shot.loads && <Forces loads={loadsIn(shot.step.items)} px={px} drawn={shot.loads === 'drawn'} lang={lang} shows={shot.shows} />}
  </svg>
)

/** Part of a whole design as the sheet shows it: a row of numbered steps in one frame, or its notes. */
function MethodPart({ design: id, pin, loads, shows, part, c }: { design: string; pin?: number; part: NonNullable<DocPiece['part']>; c: Ctx } & Forced) {
  const { design: d, changed } = designFor(c.lib, id, pin)
  if (!d) return <Missing c={c} what={id ? 'missing' : 'unchosen'} />
  if (part === 'notes') return <section className="notes"><h2>{c.words.notes}</h2><p>{designMarked(c, d, 'notes', d.notes)}</p></section>
  // One frame for all figures keeps the scene in place from step to step.
  const columns = d.steps.length === 1 ? 1 : (c.options.columns ?? d.sheet.columns)
  const frame = frameOf(d.steps.filter((s) => s.items.length).map((step) => ({ design: d, step, loads, shows })), [columns === 1 ? WIDE : (WIDE - 8) / 2, 150], c.lang)
  return (
    <section className="method">
      {changed && part.first === 0 && <Changed c={c} />}
      <div className={`figures columns-${columns}`}>
        {part.row.map((s, k) => {
          const i = part.first + k
          const title = s.title ? designMarked(c, d, `${s.id}.title`, s.title) : `${c.words.step} ${i + 1}`
          const text = designMarked(c, d, `${s.id}.text`, s.text)
          return (
            <figure key={s.id}>
              {frame && <Drawing shot={{ design: d, step: s, loads, shows }} lang={c.lang} {...frame} label={`${c.words.figureLong} ${i + 1}`} />}
              <figcaption><b>{i + 1}</b><div><h2>{title}</h2>{text && <p>{text}</p>}{loads && <LoadsNote step={s} shows={shows} c={c} />}</div></figcaption>
            </figure>
          )
        })}
      </div>
    </section>
  )
}

/** The designs shown anywhere in the document, as shown (pinned or latest), with the chapters that show them. */
function designsIn(order: Placed[], c: Ctx): { design: Design; chapters: Set<string> }[] {
  const out = new Map<string, { design: Design; chapters: Set<string> }>()
  for (const p of order) {
    if (p.kind !== 'block') continue
    for (const r of designRefs({ ...p.doc, blocks: [p.block] })) {
      const { design } = designFor(c.lib, r.design, r.pin)
      if (!design) continue
      const at = out.get(design.id) ?? { design, chapters: new Set<string>() }
      if (p.chapter) at.chapters.add(p.chapter)
      out.set(design.id, at)
    }
  }
  return [...out.values()]
}

interface IndexRow extends PartRow { chapters: string[] }

/**
 * What all the document's designs use. A method needs its gear once, so the most any one design uses is listed.
 * In a handbook it is an index: each row says which chapters use it.
 */
function EquipmentView({ order, c }: { order: Placed[]; c: Ctx }) {
  const used = designsIn(order, c)
  const index = order.some((p) => p.kind === 'chapter')
  const most = (rows: { row: PartRow; chapters: Set<string> }[]): IndexRow[] => {
    const all = new Map<string, IndexRow>()
    for (const { row, chapters } of rows) {
      const key = `${row.name}\n${row.detail}`
      const had = all.get(key)
      const where = [...new Set([...(had?.chapters ?? []), ...chapters])].sort((a, b) => Number(a) - Number(b))
      all.set(key, { ...(had && had.count >= row.count ? had : row), chapters: where })
    }
    return [...all.values()].sort((a, b) => a.name.localeCompare(b.name, c.lang) || a.detail.localeCompare(b.detail, c.lang))
  }
  // Names in the reading language; a rope's label is a word of its design.
  const lists = used.map(({ design: d, chapters }) => {
    const { gear, people } = equipment(d)
    const say = (r: PartRow) => ({ row: { ...r, name: gearIn(c.lang, r.name), detail: r.detail && designWord(c, d, itemKey(r.detail), r.detail) }, chapters })
    return { gear: gear.map(say), people: people.map(say) }
  })
  return (
    <section className={`parts${index ? ' index' : ''}`}>
      <Parts title={c.words.equipment} rows={most(lists.flatMap((l) => l.gear))} where={index ? c.words.chapters : undefined} />
      <Parts title={c.words.people} rows={most(lists.flatMap((l) => l.people))} where={index ? c.words.chapters : undefined} />
    </section>
  )
}

export const Parts = ({ title, rows, where }: { title: string; rows: (PartRow & { chapters?: string[] })[]; where?: string }): ReactNode => rows.length > 0 && (
  <table>
    <caption>{title}</caption>
    {where && <thead><tr><td /><td /><td /><th scope="col" className="where">{where}</th></tr></thead>}
    <tbody>{rows.map((r) => (
      <tr key={r.name + r.detail}><td>{r.count}</td><th scope="row">{r.name}</th><td>{r.detail}</td>{where && <td className="where">{r.chapters?.join(', ')}</td>}</tr>
    ))}</tbody>
  </table>
)

/** No picture is shown taller than this, in millimetres. */
const PICTURE_HEIGHT = 150
/** Nor larger than its pixels allow, sharp enough to read: 100 pixels to the inch. */
const MM_PER_PIXEL = 25.4 / 100
/** What a crop leaves of a picture: shares of its width and height, and the proportions. */
function cropped(pic: Picture, { crop: k }: Shown) {
  const w = 1 - (k?.left ?? 0) - (k?.right ?? 0), h = 1 - (k?.top ?? 0) - (k?.bottom ?? 0)
  return { w, h, aspect: (pic.width * w) / (pic.height * h) }
}

/**
 * One picture of a figure, cropped: a frame in the proportions of the part shown, with the whole picture moved and
 * scaled inside it. In a row the frames grow with their proportions, so that pictures side by side are equally high.
 */
function ShotView({ shown, c, alt, width }: { shown: Shown; c: Ctx; alt: string; width?: number }) {
  const pic = c.lib.pictures.find((p) => p.id === shown.picture)
  if (!pic) return <Missing c={c} what="missingPicture" />
  const k = shown.crop ?? { left: 0, top: 0, right: 0, bottom: 0 }
  const { w, h, aspect } = cropped(pic, shown)
  const most = Math.min(PICTURE_HEIGHT * aspect, pic.width * w * MM_PER_PIXEL)
  const frame: CSSProperties = width !== undefined ? { aspectRatio: `${aspect}`, width: `${width.toFixed(2)}mm` } : { aspectRatio: `${aspect}`, flexGrow: aspect, maxWidth: `${most.toFixed(2)}mm` }
  const image: CSSProperties = { width: `${100 / w}%`, left: `${(-100 * k.left) / w}%`, top: `${(-100 * k.top) / h}%` }
  return <span className="shot" style={frame}><img src={pic.src} alt={alt} width={pic.width} height={pic.height} style={image} /></span>
}

/** Points of a list, with those of a deeper level nested under the point above them. */
function ListView({ items, ordered, start = 1, doc, c }: { items: ListItem[]; ordered: boolean; start?: number; doc: Doc; c: Ctx }) {
  type Node = { item: ListItem; under: Node[] }
  const top: Node[] = [], path: Node[] = []
  for (const item of items) {
    // A point can only be one level deeper than the one before it.
    const level = Math.min(item.level, path.length)
    const node: Node = { item, under: [] }
    path.length = level
    ;(level ? path[level - 1].under : top).push(node)
    path.push(node)
  }
  const List = ordered ? 'ol' : 'ul'
  const show = (nodes: Node[], depth: number): ReactNode => (
    <List className={depth ? undefined : 'doc-list'} start={ordered && !depth && start > 1 ? start : undefined}>
      {nodes.map((n, i) => <li key={i}>{shown(c, n.item.text, doc, 'Empty point')}{n.under.length > 0 && show(n.under, depth + 1)}</li>)}
    </List>
  )
  return show(top, 0)
}

/** Terms and what they mean, in the reading language's alphabetical order. */
function GlossaryView({ b, doc, c }: { b: Extract<Block, { type: 'glossary' }>; doc: Doc; c: Ctx }) {
  const entries = b.entries.filter((e) => say(c, e.term, doc)).sort((x, y) => plain(c, say(c, x.term, doc)).localeCompare(plain(c, say(c, y.term, doc)), c.lang))
  return (
    <section className="glossary">
      <h2>{c.words.glossary}</h2>
      {entries.length ? <dl>{entries.map((e, i) => <div key={i}><dt>{marked(c, e.term, doc)}</dt><dd>{marked(c, e.text, doc)}</dd></div>)}</dl> : c.options.pick && <p className="placeholder">Empty glossary</p>}
    </section>
  )
}

/** The document's releases, oldest first: number, date, who approved it and what changed. */
function RevisionsView({ doc, c }: { doc: Doc; c: Ctx }) {
  const rows = releasesOf(c.lib, 'doc', doc.id).reverse()
  return (
    <section className="revisions">
      <h2>{c.words.revisions}</h2>
      {rows.length ? (
        <table className="doc-table">
          <thead><tr><th scope="col">{c.words.release}</th><th scope="col">{c.words.date}</th><th scope="col">{c.words.approvedBy}</th><th scope="col">{c.words.change}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.number}><td>{r.number}</td><td>{dateIn(c.lang, r.saved)}</td><td>{r.of === 'doc' ? r.doc.meta.approvedBy : ''}</td><td>{r.note}</td></tr>
          ))}</tbody>
        </table>
      ) : <p>{c.words.notReleased}</p>}
    </section>
  )
}

/** Chapters and the top two heading levels, with the page they start on. */
/** An entry of a contents: a part or module (`level` 0), a chapter (1, with its number) or a section. */
interface Entry { key: string; level: number; no: string; text: string; division?: DivisionType }

/** How far down an entry stands: a part, a module, a chapter, a section. */
const rank = (e: Entry) => (e.division === 'module' ? 0.5 : e.level)

/**
 * The entries of a contents, down to `depth`: in a handbook its chapters (1), the sections in them (2) and theirs (3),
 * else headings of as many levels. Parts and modules are always listed.
 */
function contentsOf(order: Placed[], c: Ctx, depth: 1 | 2 | 3 = 2): Entry[] {
  const chaptered = order.some((x) => x.kind === 'chapter')
  return order.flatMap((p): Entry[] => {
    if (p.kind === 'chapter') return p.doc && !p.key.includes('/') ? [{ key: p.key, level: 1, no: p.number, text: say(c, p.doc.title, p.doc) }] : []
    const b = p.block
    if ((b.type === 'part' || b.type === 'module') && p.number) return [{ key: p.key, level: 0, no: `${c.words[b.type]} ${p.number}`, text: plain(c, say(c, b.text, p.doc)) || c.words.untitledPart, division: b.type }]
    const level = b.type === 'heading' ? b.level + (chaptered ? 1 : 0) : Infinity
    return b.type === 'heading' && level <= depth ? [{ key: p.key, level, no: '', text: plain(c, say(c, b.text, p.doc)) }] : []
  }).filter((e) => e.text)
}

/** The contents, or a part of it when it runs over pages: the first part has the title. */
function ContentsView({ entries, first, c }: { entries: Entry[]; first: boolean; c: Ctx }) {
  const list = <ol>{entries.map((e) => <li key={e.key} className={e.division ?? `level-${e.level}`}><a href={`#${anchor(e.key)}`} {...unlessPicking(c)}><span>{e.no && <b className="chapter-no">{e.no}</b>}{e.text}</span>{c.pageOf?.has(e.key) && <span className="page-no">{c.pageOf.get(e.key)}</span>}</a></li>)}</ol>
  if (!first) return <div className="contents">{list}</div>
  return <nav className="contents" aria-label={c.words.contents}><h2>{c.words.contents}</h2>{list}</nav>
}
