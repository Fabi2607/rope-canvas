import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { zRigExample } from '../examples/z-rig'
import { approve, newDoc, sheetOf, type Doc, type Library } from '../model/documents'
import { DocumentView } from './DocumentView'

const d = zRigExample()
const [s1, s2, s3] = d.steps
const de = { ...d, translations: { de: { [`${s1.id}.title`]: 'System aufbauen' } } }
const notice: Doc = {
  ...newDoc(), languages: ['en', 'de'], title: { en: 'Hauling over an edge', de: 'Aufziehen über eine Kante' },
  meta: { author: 'Team "North"', revision: '2', status: 'draft', approvedBy: '', validFrom: '' },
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
  it('marks figures changed since release on screen only', () => {
    const { doc, releases } = approve(lib, notice, 'Chief')
    const later: Library = { designs: [{ ...de, updated: de.updated + 1 }], docs: [doc], releases, pictures: [] }
    expect(html(doc, later, 'en', true)).toContain('Changed since release')
    expect(html(doc, later, 'en')).not.toContain('Changed since release')
    expect(html(doc, later, 'en')).toContain('Approved by Chief')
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
  it('makes the sheet a document with the design as its one method', () => {
    const sheet = sheetOf(d)
    expect(sheet.blocks.map((b) => b.type)).toEqual(['method', 'equipment'])
    expect(sheetOf({ ...d, sheet: { ...d.sheet, equipment: false } }).blocks.map((b) => b.type)).toEqual(['method'])
    const out = html(sheet, { designs: [d], docs: [], releases: [], pictures: [] }, 'en')
    expect(out).toContain('3:1 haul over an edge')
    expect(out).not.toContain('Fig.')
  })
})
