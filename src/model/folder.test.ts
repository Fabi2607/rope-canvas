import { describe, expect, it } from 'vitest'
import { newDoc, pictureId, type Doc, type Library, type Picture, type Release } from './documents'
import { newFolder, partsOf, pictureFrom, readFolder, type Part } from './folder'
import { newDesign } from './ops'
import type { Design } from './types'

const src = `data:image/png;base64,${btoa('not really a picture, but bytes')}`
const pic: Picture = { id: pictureId(src), src, width: 40, height: 30 }
const haul: Design = { ...newDesign('Haul, 3:1'), id: 'd1' }
const chapter: Doc = { ...newDoc(), id: 'c1', title: { en: 'Höhle & Seil' }, blocks: [{ type: 'method', id: 'm', design: 'd1', pin: 2 }, { type: 'picture', id: 'p', pictures: [{ picture: pic.id }], caption: {}, credit: '', width: 'full' }] }
const other: Doc = { ...newDoc(), id: 'c2', title: { en: 'Knots' } }
const book: Doc = { ...newDoc('handbook'), id: 'b', title: { en: 'Book' }, blocks: [{ type: 'include', id: '1', doc: 'c1' }, { type: 'include', id: '2', doc: 'c2' }] }
const release: Release = { of: 'design', id: 'd1', number: 2, saved: 1, note: '', design: { ...haul, title: 'Then' } }
const lib: Library = { designs: [haul], docs: [book, chapter, other], releases: [release], pictures: [pic] }

type Files = Map<string, Uint8Array>
const put = (parts: Part[], into: Files = new Map()) => { for (const p of parts) into.set(p.path, p.content()); return into }
const read = (files: Files, have?: (id: string) => boolean) => readFolder(
  [...files].map(([path, d]) => ({ path, size: d.length })),
  new Map([...files].filter(([p]) => p.endsWith('.json')).map(([p, d]) => [p, new TextDecoder().decode(d)])), have,
)
const at = (files: Files, start: string) => [...files.keys()].find((p) => p.startsWith(start))!

describe('folder format', () => {
  it('gives each part a file of its own, the document last, and reads the same back', () => {
    const parts = newFolder(lib, book, {}), files = put(parts)
    expect(parts.map((p) => p.path.replace(/-[0-9a-f]{6}\.ropecanvas/, '-#.ropecanvas'))).toEqual([
      `pictures/${pic.id}-40x30.png`, 'releases/then-2-#.ropecanvas.json', 'drawings/haul-3-1-#.ropecanvas.json',
      'chapters/hohle-seil-#.ropecanvas.json', 'chapters/knots-#.ropecanvas.json', 'handbook.ropecanvas.json',
    ])
    const r = read(files)
    expect(r).toMatchObject({ roots: ['b'], missing: 0, unreadable: [], copies: [], wanted: [pic.id] })
    expect(r.versions).toHaveLength(1)
    // The document at the top opens, so it comes first.
    expect(r.versions[0].lib.docs[0].id).toBe('b')
    expect(r.versions[0].lib.docs.map((d) => d.id).sort()).toEqual(['b', 'c1', 'c2'])
    expect(r.versions[0].lib).toMatchObject({ designs: [{ id: 'd1' }], releases: [{ number: 2 }] })
    expect(Object.keys(r.versions[0].known).sort()).toEqual(['design:d1', 'doc:b', 'doc:c1', 'doc:c2'])
    expect(pictureFrom(pic.id, r.pictures.get(pic.id)!, files.get(at(files, 'pictures/'))!)).toEqual(pic)
    expect(read(files, () => true).wanted).toEqual([])
  })

  it('keeps the name of a file when its title changes, and tells which parts differ', () => {
    const r = read(put(newFolder(lib, book, {})))
    const renamed = { ...other, title: { en: 'Bends' } }
    const parts = partsOf({ ...lib, docs: [book, chapter, renamed] }, book, {}, r.paths)
    const differ = parts.filter((p) => p.print && r.prints.get(p.key) !== p.print)
    expect(differ.map((p) => p.path)).toEqual([r.paths.get('doc:c2')])
    expect(differ[0].path).toContain('chapters/knots')
  })

  it('does not give two chapters of the same title the same file', () => {
    const paths = partsOf({ ...lib, docs: [book, { ...chapter, title: { en: 'Same' } }, { ...other, title: { en: 'Same' } }] }, book, {}).map((p) => p.path)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it.each([
    (p: string) => p.replace('.json', ' (conflicted copy 2026-12-27 120000).json'),
    (p: string) => p.replace('.json', '.sync-conflict-20261227-120000-ABCDEFG.json'),
  ])('takes what a sync client left beside a chapter as another version of it', (mark) => {
    const files = put(newFolder(lib, book, {})), path = at(files, 'chapters/knots')
    files.set(mark(path), partsOf({ ...lib, docs: [book, chapter, { ...other, title: { en: 'Theirs' } }] }, book, {}).find((p) => p.key === 'doc:c2')!.content())
    const r = read(files)
    expect(r.paths.get('doc:c2')).toBe(path)
    expect(r.copies).toEqual([mark(path)])
    expect(r.versions.map((v) => v.lib.docs.map((d) => d.title.en).sort())).toEqual([['Book', 'Höhle & Seil', 'Knots'], ['Theirs']])
    // With the same content it brings nothing, and is only in the way.
    files.set(mark(path), files.get(path)!)
    expect(read(files)).toMatchObject({ copies: [mark(path)], versions: [{}] })
  })

  it('counts what has not arrived yet, and does not take it for deleted', () => {
    const files = put(newFolder(lib, book, {}))
    files.delete(at(files, 'chapters/knots')); files.delete(at(files, 'pictures/')); files.delete(at(files, 'releases/'))
    const r = read(files)
    expect(r.missing).toBe(3)
    expect(r.versions[0].lib.docs.find((d) => d.id === 'b')!.blocks).toHaveLength(2)
    // Cut off in the middle.
    const path = at(files, 'chapters/')
    files.set(path, files.get(path)!.slice(0, 50))
    expect(read(files).unreadable.map((u) => u.path)).toEqual([path])
  })

  it('leaves out what the document no longer uses, and what is not of this format', () => {
    const files = put(newFolder(lib, book, {}))
    files.set('handbook.ropecanvas.json', partsOf({ ...lib, docs: [{ ...book, blocks: [book.blocks[0]] }, chapter, other] }, { ...book, blocks: [book.blocks[0]] }, {}).at(-1)!.content())
    files.set('notes.json', new TextEncoder().encode('{}')); files.set('some.ropecanvas-pack.json', new TextEncoder().encode('{}')); files.set('chapters/deeper/x.ropecanvas.json', new Uint8Array(3))
    const r = read(files)
    expect(r.versions[0].lib.docs.map((d) => d.id)).toEqual(['b', 'c1'])
    expect(r.unreadable).toEqual([])
    expect(read(new Map())).toMatchObject({ roots: [], versions: [] })
  })

  it.each(['a', 'ab', 'abc', 'abcd'])('knows the size of a picture without unpacking it (%s)', (raw) => {
    const s = `data:image/png;base64,${btoa(raw)}`
    const [p] = partsOf({ ...lib, pictures: [{ ...pic, src: s }] }, book, {})
    expect(p.size).toBe(p.content().length)
  })

  it('refuses a picture whose file is not what its name says', () => {
    const files = put(newFolder(lib, book, {})), r = read(files), data = files.get(at(files, 'pictures/'))!
    expect(pictureFrom(pic.id, r.pictures.get(pic.id)!, data.slice(0, 9))).toBeNull()
  })
})
