import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { bundleOf, missingRefs, newDoc, pictureId, readingOrder, untranslated, type Doc, type Library, type Picture } from '../model/documents'
import { FILE_VERSION, FileError, parseLibrary, toBundle } from '../model/file-format'
import { DocumentView } from './DocumentView'

// A 1 × 1 PNG.
const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const pic: Picture = { id: pictureId(src), src, width: 1, height: 1 }
// As the library would hold a photo: what matters here is its size in pixels.
const photo: Picture = { id: 'p-photo', src, width: 3000, height: 2000 }

const chapter: Doc = {
  ...newDoc('notice', 'de'), id: 'ch', title: { de: 'Fixpunkte in Höhlen' },
  blocks: [
    { type: 'facts', id: 'facts', rows: [{ label: { de: 'Ausbildungsmodul' }, value: { de: 'H03-1' } }, { label: { de: 'Stand' }, value: { de: '3.11.2024' } }] },
    { type: 'list', id: 'need', ordered: false, items: [
      { text: { de: 'mindestens 4 Bergretter:' }, level: 0 },
      { text: { de: 'In der Spalte: 1 Person' }, level: 1 },
      { text: { de: 'Auf der Zielseite: 2–3 Personen' }, level: 1 },
      { text: { de: 'ausreichend Material' }, level: 0 },
    ] },
    { type: 'picture', id: 'tree', pictures: [{ picture: pic.id }], caption: { de: 'Dicke Bäume als Fixpunkte' }, credit: 'Erika Mustermann', width: 'half' },
    { type: 'picture', id: 'lost', pictures: [{ picture: 'p-nowhere' }], caption: {}, credit: '', width: 'full' },
    { type: 'picture', id: 'pair', pictures: [{ picture: photo.id, crop: { left: 0.5, top: 0, right: 0, bottom: 0.5 } }, { picture: pic.id }], caption: { de: 'Zwei' }, credit: '', width: 'full' },
    { type: 'list', id: 'steps', ordered: true, items: [{ text: { de: 'Erkunden' }, level: 0 }, { text: { de: 'Einbauen' }, level: 0 }] },
  ],
}
const lib: Library = { designs: [], docs: [chapter], releases: [], pictures: [pic, photo] }
const html = (doc: Doc, l: Library) => renderToStaticMarkup(<DocumentView doc={doc} lib={l} lang="de" />)

describe('pictures, lists and facts', () => {
  it('names a picture by its content', () => {
    expect(pictureId(src)).toBe(pic.id)
    expect(pictureId(`${src}A`)).not.toBe(pic.id)
    // Stored documents and files name pictures by these ids, so the hash may get faster but never another.
    const slow = (s: string, seed: bigint) => [...s].reduce((h, c) => ((h ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n) & 0xffffffffffffffffn, seed).toString(16).padStart(16, '0')
    for (const s of ['', 'a', src, `${src}/+=`.repeat(40), 'ÿ￿'.repeat(9)]) expect(pictureId(s)).toBe(`p${slow(s, 0xcbf29ce484222325n)}${slow(s, 0x84222325cbf29ce4n)}`)
    expect(pic.id).toMatch(/^p[0-9a-f]{32}$/)
  })
  it('numbers pictures with the figures, and finds one that is missing', () => {
    expect(readingOrder(lib, chapter).flatMap((p) => (p.kind === 'block' ? p.figures : []))).toEqual(['1', '2', '3'])
    expect(missingRefs(lib, chapter)).toEqual(['lost'])
  })
  it('shows the picture with its number, caption and credit, and nested points under theirs', () => {
    const out = html(chapter, lib)
    expect(out).toContain(`<img src="${src}" alt="Dicke Bäume als Fixpunkte" width="1" height="1" style="width:100%;left:0%;top:0%"/>`)
    // A crop: the frame has the proportions of what is left, the picture is moved and scaled inside it.
    // Half of 3000 × 2000 across, half down: 1500 × 1000 pixels, at most 150 mm high.
    expect(out).toContain('<span class="shot" style="aspect-ratio:1.5;flex-grow:1.5;max-width:225.00mm"><img src="')
    expect(out).toContain('alt="Zwei (1)" width="3000" height="2000" style="width:200%;left:-100%;top:0%"/>')
    // A picture of a few pixels is not blown up past 100 pixels to the inch: this one is a quarter millimetre.
    expect(out).toContain('<span class="shot" style="aspect-ratio:1;flex-grow:1;max-width:0.25mm"><img src="${src}" alt="Zwei (2)"'.replace('${src}', src))
    expect(out).toContain('alt="Zwei (2)"')
    expect(out).toMatch(/<b>Abb\. 1<\/b> Dicke Bäume als Fixpunkte <span class="credit">\(Bild: Erika Mustermann\)<\/span>/)
    expect(out).toContain('Bild fehlt')
    expect(out).toContain('<ul class="doc-list"><li>mindestens 4 Bergretter:<ul><li>In der Spalte: 1 Person</li><li>Auf der Zielseite: 2–3 Personen</li></ul></li></ul>')
    // A list runs over pages one top-level point at a time; numbering goes on where it left off.
    expect(out).toContain('<ol class="doc-list" start="2"><li>Einbauen</li></ol>')
    expect(out).toContain('<dl class="facts"><div><dt>Ausbildungsmodul</dt><dd>H03-1</dd></div>')
  })
  it('asks for the words of lists and facts in a translation', () => {
    const both: Doc = { ...chapter, languages: ['de', 'en'] }
    expect(untranslated(both, 'en').map((b) => b.id)).toEqual(['facts', 'need', 'tree', 'pair', 'steps'])
  })
  it('carries the pictures a document shows in its bundle, and reads them back', () => {
    const other: Picture = { ...pic, src: `${src.slice(0, -2)}A=`, id: pictureId(`${src.slice(0, -2)}A=`) }
    const bundle = bundleOf({ ...lib, pictures: [pic, other] }, chapter)
    expect(bundle.pictures).toEqual([pic])
    expect(FILE_VERSION).toBe(21)
    expect(parseLibrary(toBundle(bundle))).toEqual(JSON.parse(JSON.stringify(bundle)))
  })
  it('refuses a picture that is not held in the file', () => {
    const bad = (s: string) => parseLibrary(JSON.stringify({ format: 'ropecanvas', version: 7, documents: [], pictures: [{ src: s, width: 1, height: 1 }] }))
    expect(() => bad('https://example.com/a.png')).toThrow(FileError)
    expect(() => bad('data:image/svg+xml;base64,PHN2Zz4=')).toThrow(FileError)
    expect(() => bad(`${src}"onload=`)).toThrow(FileError)
    // The id always comes from the content, whatever the file says.
    const read = parseLibrary(JSON.stringify({ format: 'ropecanvas', version: 7, documents: [], pictures: [{ id: 'mine', src, width: 1, height: 1 }] }))
    expect(read.pictures[0].id).toBe(pic.id)
  })
})
