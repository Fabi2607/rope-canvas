import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { zRigExample } from '../examples/z-rig'
import { approve, newDoc, sheetOf, type Block, type Doc, type Library } from '../model/documents'
import { DocumentView, piecesFor } from './DocumentView'
import { paginate } from './pages'
import { installStyles } from './styles'
import type { PackStyle } from '../model/packs'

const d = zRigExample()
const [s1, s2, s3] = d.steps
const de = { ...d, translations: { de: { [`${s1.id}.title`]: 'System aufbauen' } } }
const notice: Doc = {
  ...newDoc(), languages: ['en', 'de'], title: { en: 'Hauling over an edge', de: 'Aufziehen über eine Kante' },
  meta: { author: 'Team "North"', revision: '2', status: 'draft', approvedBy: '', validFrom: '', organisation: '' },
  blocks: [
    { type: 'contents', id: 'toc' },
    { type: 'heading', id: 'h1', level: 1, text: { en: 'Setting up', de: 'Aufbau' } },
    { type: 'paragraph', id: 'p1', text: { en: 'Build the anchor first.' } },
    { type: 'figure', id: 'f1', ref: { design: d.id, step: s1.id }, caption: {} },
    { type: 'callout', id: 'w', tone: 'warning', text: { en: 'Protect the rope at the edge.', de: 'Seil an der Kante schützen.' } },
    { type: 'compare', id: 'c', figures: [{ ref: { design: d.id, step: s2.id }, caption: { en: 'Haul' } }, { ref: { design: d.id, step: s3.id }, caption: { en: 'Reset' } }] },
    { type: 'table', id: 'tb', rows: [[{ en: 'Part' }, { en: 'Note' }], [{ en: 'Pulley' }, { en: 'Large sheave' }]] },
    { type: 'pageBreak', id: 'pb' },
    { type: 'method', id: 'm', design: d.id },
    { type: 'figure', id: 'gone', ref: { design: 'nope', step: 'x' }, caption: { en: 'Deleted' } },
    { type: 'equipment', id: 'eq' },
  ],
}
const lib: Library = { designs: [de], docs: [notice], releases: [], pictures: [] }
const html = (doc: Doc, l: Library, lang: 'en' | 'de', screen = false, runningHeader = false) =>
  renderToStaticMarkup(<DocumentView doc={doc} lib={l} lang={lang} options={{ screen, runningHeader }} />)

describe('document view', () => {
  it('shows every kind of block, with figures numbered in order', () => {
    const out = html(notice, lib, 'en')
    for (const text of ['Hauling over an edge', 'Contents', 'Setting up', 'Build the anchor first.', 'Warning', 'Protect the rope at the edge.', '<th scope="col">Part</th>', 'Large sheave', 'Drawing not found', 'Equipment', 'Revision 2', 'Draft'])
      expect(out).toContain(text)
    expect([...out.matchAll(/Fig\. (\d)/g)].map((m) => m[1])).toEqual(['1', '2', '3', '4'])
    // A figure without a caption takes its step's title.
    expect(out).toMatch(/Fig\. 1<\/b> Rig the system/)
    // The method shows the design's steps as the sheet does.
    expect(out).toContain('<b>3</b><div><h2>Reset</h2>')
  })
  it('reads in German, with the original where nothing is translated', () => {
    const out = html(notice, lib, 'de')
    for (const text of ['Aufziehen über eine Kante', 'Inhalt', 'Aufbau', 'Warnung', 'Seil an der Kante schützen.', 'Abb. 1</b> System aufbauen', 'Build the anchor first.', 'Ausrüstung', 'Entwurf'])
      expect(out).toContain(text)
    expect(out).toContain('lang="de"')
  })
  it('shows a TODO in print as on screen, with its words', () => {
    const doc: Doc = { ...notice, blocks: [{ type: 'todo', id: 't', text: { en: 'Picture of the knot' } }] }
    expect(html(doc, lib, 'en')).toContain('<aside class="callout todo"><b>TODO</b><p>Picture of the knot</p></aside>')
  })
  it('marks figures changed since release on screen only', () => {
    const { doc, releases } = approve(lib, notice, 'Chief')
    const later: Library = { designs: [{ ...de, updated: de.updated + 1 }], docs: [doc], releases, pictures: [] }
    expect(html(doc, later, 'en', true)).toContain('Changed since release')
    expect(html(doc, later, 'en')).not.toContain('Changed since release')
    expect(html(doc, later, 'en')).toContain('Approved by Chief')
  })
  it('shows bold and italic text, and plain words in the contents', () => {
    const doc: Doc = { ...notice, blocks: [
      { type: 'contents', id: 'toc' },
      { type: 'heading', id: 'h', level: 1, text: { en: 'The *Munter* hitch' } },
      { type: 'paragraph', id: 'p', text: { en: 'Do **not** let go, see **[[ref:h]]**.' } },
    ] }
    const out = html(doc, lib, 'en')
    expect(out).toContain('The <em>Munter</em> hitch</h2>')
    expect(out).toContain('<span>The Munter hitch</span>')
    expect(out).toContain('Do <strong>not</strong> let go, see <strong><a class="xref" href="#at-h">“The Munter hitch”')
  })
  it('lists as many levels as its contents ask for, and leads to each', () => {
    const h = (level: 1 | 2 | 3, id: string): Block => ({ type: 'heading', id, level, text: { en: id } })
    const chapter: Doc = { ...newDoc('notice'), id: 'n', title: { en: 'Chapter' }, blocks: [h(1, 'one'), h(2, 'two'), h(3, 'three')] }
    const entries = (doc: Doc, depth?: 1 | 3) => {
      const d: Doc = { ...doc, blocks: [{ type: 'contents', id: 'toc', ...(depth ? { depth } : {}) }, ...doc.blocks] }
      const out = html(d, { ...lib, docs: [d, chapter] }, 'en')
      const found = [...out.matchAll(/<li class="level-\d"><a href="#([^"]+)"><span>(?:<b[^>]*>[^<]*<\/b>)?([^<]*)/g)]
      for (const m of found) expect(out.split(`id="${m[1]}"`)).toHaveLength(2)
      return found.map((m) => m[2])
    }
    const book: Doc = { ...newDoc('handbook'), id: 'b', blocks: [{ type: 'include', id: 'i', doc: 'n' }] }
    expect([entries(book, 1), entries(book), entries(book, 3)]).toEqual([['Chapter'], ['Chapter', 'one'], ['Chapter', 'one', 'two']])
    expect([entries(chapter, 1), entries(chapter), entries(chapter, 3)]).toEqual([['one'], ['one', 'two'], ['one', 'two', 'three']])
  })
  it('shows web addresses as links that may break after their strokes', () => {
    const doc: Doc = { ...notice, blocks: [{ type: 'paragraph', id: 'p', text: { en: 'See www.example.org/a/b.' } }] }
    expect(html(doc, lib, 'en')).toContain('See <a class="link" href="https://www.example.org/a/b" target="_blank" rel="noopener noreferrer">www.example.org/<wbr/>a/<wbr/>b</a>.')
  })
  it('lets a table of more than a few rows run over pages, under its header', () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => [{ en: i ? `Row ${i}` : 'Part' }, { en: 'Note' }])
    const doc = (n: number): Doc => ({ ...notice, blocks: [{ type: 'table', id: 't', rows: rows(n) }, { type: 'paragraph', id: 'p', text: { en: 'After' } }] })
    expect(piecesFor(doc(5), lib, 'en').map((p) => p.key)).toEqual(['t', 'p'])
    const pieces = piecesFor(doc(9), lib, 'en')
    expect(pieces.map((p) => [p.key, !!p.keep, p.repeat])).toEqual([
      ['t#0', true, undefined], ['t#1', true, 't#0'], ...[2, 3, 4, 5, 6].map((k) => [`t#${k}`, false, 't#0']), ['t#7', true, 't#0'], ['t#8', false, 't#0'], ['p', false, undefined],
    ])
    // Every row has the same columns.
    const out = html(doc(9), lib, 'en')
    expect(new Set([...out.matchAll(/<colgroup>.*?<\/colgroup>/g)].map((m) => m[0])).size).toBe(1)
    expect(out.match(/<th scope="col">Part<\/th>/g)).toHaveLength(1)
  })
  it('puts the title and the page number at the top of every page', () => {
    const out = html(notice, lib, 'en', false, true)
    expect(out).toContain('<div class="running" aria-hidden="true"><span>Hauling over an edge</span><span>1 / 1</span></div>')
    expect(html(notice, lib, 'en')).not.toContain('class="running"')
  })
  it('lays a method out row by row, so that it can run over pages', () => {
    const out = html(notice, lib, 'en')
    expect(out.match(/data-piece="m#\d+"/g)).toEqual(['data-piece="m#0"', 'data-piece="m#2"'])
    expect(out).toContain('data-piece="m#notes"')
  })
  it('lists the releases in a revisions block, in the reading language', () => {
    const withLog: Doc = { ...notice, blocks: [{ type: 'revisions', id: 'rv' }] }
    expect(html(withLog, lib, 'en')).toContain('Not released yet.')
    const { doc, releases } = approve(lib, withLog, 'Chief', 'First issue', Date.UTC(2027, 2, 1))
    const out = html(doc, { ...lib, releases }, 'de')
    for (const text of ['Änderungsverlauf', 'Freigabe', 'Chief', 'First issue', '1. März 2027']) expect(out).toContain(text)
  })
  it('opens a handbook with a front cover, and starts each chapter on a page of its own', () => {
    const book: Doc = { ...newDoc('handbook'), id: 'book', title: { en: 'Rescue handbook' }, meta: { ...notice.meta, revision: '4' }, blocks: [{ type: 'contents', id: 'toc' }, { type: 'include', id: 'ch', doc: notice.id }] }
    const out = renderToStaticMarkup(<DocumentView doc={book} lib={{ ...lib, docs: [notice, book] }} lang="en" options={{ runningHeader: true }} />)
    expect(out).toContain('<div class="page paper page-cover" data-page="1"><header class="cover-head"><h1>Rescue handbook</h1><p>Team &quot;North&quot;, Revision 4, Draft</p></header></div>')
    // The title is on the cover only, and the cover counts as a page.
    expect(out.match(/<h1>/g)).toHaveLength(1)
    expect(out).toContain('<span>Rescue handbook</span><span>2 / 2</span>')
    expect(out).toContain('<h2 class="chapter opener"><span class="chapter-no">1</span>Hauling over an edge</h2>')
    // A notice has no cover, and its title stays at the head of its first page.
    expect(html(notice, lib, 'en')).not.toContain('page-cover')
    expect(html(notice, lib, 'en')).toContain('class="page paper page-first"')
  })
  it('shows the organisation, the cover picture and its credit on the cover, and marks a chapter’s first paragraph as its lead', () => {
    const picture = { id: 'pic', src: 'data:image/png;base64,AAAA', width: 400, height: 300 }
    const intro: Doc = { ...newDoc(), id: 'intro', title: { en: 'Introduction' }, blocks: [{ type: 'paragraph', id: 'a', text: { en: 'First.' } }, { type: 'paragraph', id: 'b', text: { en: 'Second.' } }] }
    const book: Doc = {
      ...newDoc('handbook'), id: 'book', title: { en: 'Rescue handbook' }, meta: { ...notice.meta, organisation: 'Cave rescue, North' },
      cover: { picture: 'pic', credit: 'A. Member' }, blocks: [{ type: 'include', id: 'ch', doc: intro.id }],
    }
    const out = renderToStaticMarkup(<DocumentView doc={book} lib={{ ...lib, docs: [intro, book], pictures: [picture] }} lang="en" />)
    expect(out).toContain('class="page paper page-cover with-picture"')
    expect(out).toContain('<span class="organisation">Cave rescue, North</span>')
    expect(out).toContain('<figure class="cover-picture"><img src="data:image/png;base64,AAAA" alt="" width="400" height="300"/><figcaption class="credit">Picture: A. Member</figcaption></figure>')
    expect(out).toContain('<p class="paragraph lead">First.</p><')
    expect(out).toContain('<p class="paragraph">Second.</p>')
    // A picture that is not in the library leaves the cover without one.
    expect(renderToStaticMarkup(<DocumentView doc={book} lib={{ ...lib, docs: [intro, book] }} lang="en" />)).not.toContain('cover-picture')
  })
  it('gives a chapter a first page of its own with its facts and picture, in a style that asks for it', () => {
    const style: PackStyle = {
      id: 'team', name: 'Team', about: '', colors: { accent: '#00784b', warn: '#f59100', headings: '#00784b', text: '#000', soft: '#333', line: '#b2b2b2' },
      fonts: { headings: 'Georgia, serif', body: 'Arial, sans-serif', headingWeight: 700, bodySize: 10, lineHeight: 1.4, titleSize: 22, captionSize: 8, subheadingsInBody: true },
      page: { top: 20, right: 15, bottom: 20, left: 20 }, faces: [], titleRule: false, callouts: 'outline', captions: 'accent', chapters: { look: 'plain', size: 30, lineHeight: 1.2, page: { blocks: ['facts', 'picture'], count: 2 } },
    }
    installStyles([{ pack: 'test', style }])
    const chapter = (id: string, blocks: Block[]): Doc => ({ ...newDoc(), id, title: { en: id }, blocks })
    const opened = chapter('opened', [
      { type: 'facts', id: 'facts', rows: [] }, { type: 'picture', id: 'photo', pictures: [], caption: {}, credit: '', width: 'full' },
      { type: 'paragraph', id: 'intro', text: { en: 'Intro.' } }, { type: 'paragraph', id: 'more', text: { en: 'More.' } },
    ])
    const plain = chapter('plain', [{ type: 'paragraph', id: 'only', text: { en: 'Text.' } }, { type: 'paragraph', id: 'next', text: { en: 'More.' } }])
    const book = (style?: string): Doc => ({ ...newDoc('handbook'), id: 'book', title: { en: 'Book' }, ...(style ? { style } : {}), blocks: [{ type: 'include', id: 'a', doc: 'opened' }, { type: 'include', id: 'b', doc: 'plain' }] })
    const l: Library = { designs: [], docs: [opened, plain], releases: [], pictures: [] }
    const starts = (d: Doc) => { const ps = piecesFor(d, l, 'en'); return paginate(ps, Object.fromEntries(ps.map((p) => [p.key, 10])), 0).map((k) => ps.find((p) => p.key === k)!.placed) }
    const id = (p: ReturnType<typeof starts>[number]) => (p.kind === 'block' ? p.block.id : p.block.id)
    // The title, facts and picture stand together; the text starts the next page, its first paragraph as the lead.
    expect(starts(book('test.team')).map(id)).toEqual(['intro', 'b'])
    expect(piecesFor(book('test.team'), l, 'en').find((p) => p.placed.kind === 'block' && p.placed.block.id === 'intro')?.lead).toBe(true)
    // A chapter with nothing to stand with its title, and a style that does not ask for it, run on.
    expect(starts(book()).map(id)).toEqual(['b'])
    // The style says how many of the first blocks, and of which types: they stand there as far as they match in a row.
    installStyles([{ pack: 'test', style: { ...style, chapters: { ...style.chapters!, page: { blocks: ['facts', 'picture'], count: 1 } } } }])
    expect(starts(book('test.team')).map(id)).toEqual(['photo', 'b'])
    installStyles([{ pack: 'test', style: { ...style, chapters: { ...style.chapters!, page: { blocks: ['picture'], count: 2 } } } }])
    expect(starts(book('test.team')).map(id)).toEqual(['b'])
  })
  it('starts parts and modules on pages of their own, and lists them in the contents over their chapters', () => {
    const chapter: Doc = { ...newDoc(), id: 'c', title: { de: 'Trage' }, languages: ['de'], blocks: [{ type: 'heading', id: 'h', level: 1, text: { de: 'Aufbau' } }] }
    const book: Doc = {
      ...newDoc('handbook', 'de'), id: 'book', blocks: [
        { type: 'contents', id: 'toc' }, { type: 'part', id: 'p', number: 'III', text: { de: 'Fachausbildung' } }, { type: 'module', id: 'm', text: { de: 'Horizontal' } },
        { type: 'paragraph', id: 'about', text: { de: 'Siehe [[ref:p]], [[ref:m]] und [[ref:i]].' } }, { type: 'include', id: 'i', doc: 'c' },
      ],
    }
    const l: Library = { designs: [], docs: [chapter, book], releases: [], pictures: [] }
    const ps = piecesFor(book, l, 'de')
    // What introduces a module stands on its page; its first chapter starts the next.
    expect(paginate(ps, Object.fromEntries(ps.map((p) => [p.key, 10])), 0)).toEqual(['p', 'm', 'i'])
    const out = renderToStaticMarkup(<DocumentView doc={book} lib={l} lang="de" />)
    expect(out).toContain('<h2 class="division part"><span class="division-no">Teil III</span>Fachausbildung</h2>')
    expect(out).toContain('<h2 class="division module"><span class="division-no">Modul 1</span>Horizontal</h2>')
    expect(out).toContain('Kapitel 1.1</a>.')
    expect([...out.matchAll(/<li class="([^"]*)"/g)].map((x) => x[1])).toEqual(['part', 'module', 'level-1', 'level-2'])
  })
  it('runs a long contents over pages, entry by entry, with a chapter kept with the entry after it', () => {
    const chapters = Array.from({ length: 30 }, (_, i): Doc => ({
      ...newDoc(), id: `c${i}`, title: { en: `Chapter ${i}` },
      blocks: [1, 2, 3].map((k): Block => ({ type: 'heading', id: `c${i}h${k}`, level: 1, text: { en: `Section ${k}` } })),
    }))
    const book: Doc = { ...newDoc('handbook'), id: 'book', title: { en: 'Book' }, blocks: [{ type: 'contents', id: 'toc' }, ...chapters.map((d, i): Block => ({ type: 'include', id: `i${i}`, doc: d.id }))] }
    const ps = piecesFor(book, { designs: [], docs: chapters, releases: [], pictures: [] }, 'en')
    const toc = ps.filter((p) => p.contents)
    // Thirty chapters with three sections each: one piece for each entry, the title with the first.
    expect(toc).toHaveLength(120)
    expect(toc.map((p) => p.contents!.first)).toEqual(toc.map((_, i) => i === 0))
    expect(toc.filter((p) => p.keep)).toHaveLength(30)
    // Measured as 6 mm an entry, the contents fill more than a page and go on on the next.
    const starts = paginate(ps, Object.fromEntries(ps.map((p) => [p.key, p.contents ? 6 : 10])), 0)
    expect(toc.some((p) => starts.includes(p.key))).toBe(true)
    // A chapter's entry never ends a page.
    for (const k of starts) { const i = ps.findIndex((p) => p.key === k); expect(ps[i - 1].keep && ps[i - 1].contents).toBeFalsy() }
    // On one page, the contents read as before: a title and one list.
    const out = renderToStaticMarkup(<DocumentView doc={book} lib={{ designs: [], docs: [...chapters, book], releases: [], pictures: [] }} lang="en" />)
    expect(out.match(/<h2>Contents<\/h2>/g)).toHaveLength(1)
  })
  it('makes the sheet a document with the design as its one method', () => {
    const sheet = sheetOf(d)
    expect(sheet.blocks.map((b) => b.type)).toEqual(['method', 'equipment'])
    expect(sheetOf({ ...d, sheet: { ...d.sheet, equipment: false } }).blocks.map((b) => b.type)).toEqual(['method'])
    const out = html(sheet, { designs: [d], docs: [], releases: [], pictures: [] }, 'en')
    expect(out).toContain('3:1 haul over an edge')
    expect(out).not.toContain('Fig.')
  })
})
