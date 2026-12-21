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
const lib: Library = { designs: [de], docs: [notice], releases: [] }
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
    const later: Library = { designs: [{ ...de, updated: de.updated + 1 }], docs: [doc], releases }
    expect(html(doc, later, 'en', true)).toContain('Changed since release')
    expect(html(doc, later, 'en')).not.toContain('Changed since release')
    expect(html(doc, later, 'en')).toContain('Approved by Chief')
  })
  it('puts the title in a running header, safely quoted', () => {
    const t: Doc = { ...notice, title: { en: 'A "quoted" \\ title' } }
    expect(html(t, lib, 'en', false, true)).toContain('content: "A \\"quoted\\" \\\\ title"')
  })
  it('makes the sheet a document with the design as its one method', () => {
    const sheet = sheetOf(d)
    expect(sheet.blocks.map((b) => b.type)).toEqual(['method', 'equipment'])
    expect(sheetOf({ ...d, sheet: { ...d.sheet, equipment: false } }).blocks.map((b) => b.type)).toEqual(['method'])
    const out = html(sheet, { designs: [d], docs: [], releases: [] }, 'en')
    expect(out).toContain('3:1 haul over an edge')
    expect(out).not.toContain('Fig.')
  })
})
