import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { newDoc, pictureId, type Doc, type Library } from '../model/documents'
import { exported } from '../model/exchange'
import { fingerprint, parseLibrary, type Known } from '../model/file-format'
import { newFolder, partsOf } from '../model/folder'
import { importLibrary, loadDoc, loadKnown, loadLibrary, saveDoc } from '../storage/db'
import { FolderChanged, folderOf, type OpenFolder } from '../storage/folders'
import { unzip } from '../storage/zip'
import { folderOwner, progressText, saveInFolder, zipOf } from './folders'

/** A folder in memory that notes what is written to it. */
function memory() {
  const files = new Map<string, { data: Uint8Array; modified: number }>(), log: string[] = []
  let clock = 0
  const folder: OpenFolder = {
    name: 'Book',
    list: async () => [...files].map(([path, f]) => ({ path, size: f.data.length, modified: f.modified })),
    read: async (path) => files.get(path)!.data,
    write: async (path, data) => { log.push(path); files.set(path, { data, modified: ++clock }) },
    remove: async (path) => { log.push(`- ${path}`); files.delete(path) },
  }
  return { folder, files, log }
}
let n = 0
let book: Doc, one: Doc, two: Doc
const src = `data:image/png;base64,${btoa('bytes')}`
const never = async () => { throw new Error('nothing to ask') }
const titled = (d: Doc, en: string): Doc => ({ ...d, title: { en }, updated: d.updated + 1 })
beforeEach(async () => {
  const id = `${++n}`
  one = { ...newDoc(), id: `one${id}`, title: { en: 'One' }, blocks: [{ type: 'picture', id: 'p', pictures: [{ picture: pictureId(src) }], caption: {}, credit: '', width: 'full' }] }
  two = { ...newDoc(), id: `two${id}`, title: { en: 'Two' } }
  book = { ...newDoc('handbook'), id: `book${id}`, title: { en: 'Book' }, blocks: [{ type: 'include', id: '1', doc: one.id }, { type: 'include', id: '2', doc: two.id }] }
  await importLibrary({ designs: [], docs: [book, one, two], releases: [], pictures: [{ id: pictureId(src), src, width: 1, height: 1 }] })
})
/** Somebody else saves their state of a chapter, knowing what the folder held before. */
async function others(m: ReturnType<typeof memory>, was: Doc, now: Doc, path = [...m.files.keys()].find((p) => p.includes(was.title.en!.toLowerCase()))!) {
  const known: Known = exported({ [`doc:${was.id}`]: [fingerprint({ of: 'doc', item: was })] }, [{ of: 'doc', item: now }])
  const lib: Library = { ...(await loadLibrary()), docs: [book, one, two].map((d) => (d.id === now.id ? now : d)) }
  await m.folder.write(path, partsOf(lib, book, known).find((p) => p.key === `doc:${now.id}`)!.content())
  m.log.length = 0
}

it('writes everything once, then only what changed', async () => {
  const m = memory()
  expect(await saveInFolder(m.folder, book.id, never)).toEqual({ written: 4, brought: 0, copies: 0, removed: 0 })
  expect(m.log.at(-1)).toBe('handbook.ropecanvas.json')
  m.log.length = 0
  expect(await saveInFolder(m.folder, book.id, never)).toEqual({ written: 0, brought: 0, copies: 0, removed: 0 })
  await saveDoc(titled(two, 'Two, revised'))
  expect(await saveInFolder(m.folder, book.id, never)).toMatchObject({ written: 1 })
  expect(m.log).toEqual([expect.stringMatching(/^chapters\/two-/)])
})

it('brings in a chapter that somebody else changed, beside our own change to another', async () => {
  const m = memory()
  await saveInFolder(m.folder, book.id, never)
  await others(m, two, titled(two, 'Two by Ben'))
  await saveDoc(titled(one, 'One by Anna'))
  expect(await saveInFolder(m.folder, book.id, never)).toEqual({ written: 1, brought: 1, copies: 0, removed: 0 })
  expect((await loadDoc(two.id))?.title.en).toBe('Two by Ben')
  expect(m.log).toEqual([expect.stringMatching(/^chapters\/one-/)])
})

it('asks when both changed the same chapter, writes nothing if cancelled, and otherwise what was chosen', async () => {
  const m = memory()
  await saveInFolder(m.folder, book.id, never)
  await others(m, two, titled(two, 'Two by Ben'))
  await saveDoc(titled(two, 'Two by Anna'))
  expect(await saveInFolder(m.folder, book.id, async () => null)).toBeNull()
  expect(m.log).toEqual([])
  const ask = vi.fn(async () => ({ [`doc:${two.id}`]: 'mine' as const }))
  expect(await saveInFolder(m.folder, book.id, ask)).toMatchObject({ written: 1 })
  expect(ask).toHaveBeenCalledOnce()
  expect((await loadDoc(two.id))?.title.en).toBe('Two by Anna')
  await saveInFolder(m.folder, book.id, never)
})

it('takes in a conflicted copy, and clears it up once its content is safe', async () => {
  const m = memory()
  await saveInFolder(m.folder, book.id, never)
  const path = [...m.files.keys()].find((p) => p.includes('two'))!, copy = path.replace('.json', ' (conflicted copy 2026-12-27).json')
  await others(m, two, titled(two, 'Two by Ben'), copy)
  expect(await saveInFolder(m.folder, book.id, never)).toEqual({ written: 1, brought: 1, copies: 1, removed: 0 })
  expect(m.log).toEqual([path, `- ${copy}`])
  expect((await loadDoc(two.id))?.title.en).toBe('Two by Ben')
})

it('does not write over a file it cannot read, nor into the folder of another document', async () => {
  const m = memory()
  await saveInFolder(m.folder, book.id, never)
  await expect(saveInFolder(m.folder, two.id, never)).rejects.toThrow('holds another document')
  const path = [...m.files.keys()].find((p) => p.includes('two'))!
  await m.folder.write(path, m.files.get(path)!.data.slice(0, 40))
  m.log.length = 0
  await saveDoc(titled(two, 'Mine'))
  await expect(saveInFolder(m.folder, book.id, never)).rejects.toThrow('cannot be read')
  expect(m.log).toEqual([])
})

it('starts again when a file changes while it reads', async () => {
  const m = memory()
  await saveInFolder(m.folder, book.id, never)
  await saveDoc(titled(one, 'Mine'))
  let lists = 0
  const list = m.folder.list
  m.folder.list = async () => { if (++lists === 2) await others(m, two, titled(two, 'Just now')); return list() }
  expect(await saveInFolder(m.folder, book.id, never)).toMatchObject({ written: 1, brought: 1 })
  expect((await loadDoc(two.id))?.title.en).toBe('Just now')
})

it('packs the folder in a zip file that reads as a folder, however deep it lies', async () => {
  const lib = await loadLibrary(), file = await zipOf(lib, book, 'My Book')
  const files = unzip(new Uint8Array(await file.arrayBuffer()))
  expect(files.every((f) => f.path.startsWith('my-book/'))).toBe(true)
  const f = folderOf('x.zip', [...files.map((x) => ({ ...x, path: `outer/${x.path}` })), { path: '__MACOSX/my-book/._handbook.ropecanvas.json', size: 1, read: async () => new Uint8Array(1) }])
  expect(f.name).toBe('my-book')
  expect((await f.list()).map((x) => x.path).sort()).toEqual(newFolder(lib, book, {}).map((p) => p.path).sort())
  expect(parseLibrary(new TextDecoder().decode(await f.read('handbook.ropecanvas.json'))).docs[0].id).toBe(book.id)
  expect(Object.keys(await loadKnown())).toContain(`doc:${two.id}`)
})

it('saves a chapter with the handbook it belongs to', () => {
  const lib: Library = { designs: [], docs: [book, one, two], releases: [], pictures: [] }
  expect(folderOwner(lib, two.id, new Set([book.id]))).toBe(book.id)
  expect(folderOwner(lib, two.id, new Set([book.id, two.id]))).toBe(two.id)
  expect(folderOwner(lib, book.id, new Set([two.id]))).toBeNull()
})

it('reads again where the place says that a file changed just before it was written', async () => {
  const m = memory()
  await saveInFolder(m.folder, book.id, never)
  await saveDoc(titled(one, 'One by Anna'))
  let first = true
  const folder: OpenFolder = { ...m.folder, write: async (path, data) => {
    if (first) { first = false; await others(m, two, titled(two, 'Two by Ben')); throw new FolderChanged() }
    await m.folder.write(path, data)
  } }
  expect(await saveInFolder(folder, book.id, never)).toEqual({ written: 1, brought: 1, copies: 0, removed: 0 })
  expect((await loadDoc(two.id))?.title.en).toBe('Two by Ben')
  expect(m.log).toEqual([expect.stringMatching(/^chapters\/one-/)])
})

it('removes the files of what the document no longer uses, once it is written, and no others', async () => {
  const m = memory()
  await saveInFolder(m.folder, book.id, never)
  // Somebody is about to add a chapter: its file is there, the handbook does not name it yet.
  const three: Doc = { ...newDoc(), id: `three${n}`, title: { en: 'Three' } }, early = 'chapters/three-123456.ropecanvas.json'
  await m.folder.write(early, partsOf({ ...(await loadLibrary()), docs: [three] }, three, {})[0].content())
  m.log.length = 0
  await saveDoc({ ...book, blocks: book.blocks.slice(1), updated: book.updated + 1 })
  expect(await saveInFolder(m.folder, book.id, never)).toEqual({ written: 1, brought: 0, copies: 0, removed: 2 })
  expect(m.log[0]).toBe('handbook.ropecanvas.json')
  expect(m.log.slice(1).sort()).toEqual([expect.stringMatching(/^- chapters\/one-/), expect.stringMatching(/^- pictures\//)])
  expect(m.files.has(early)).toBe(true)
  // The chapter is still here, with its picture, and goes back into the folder with the handbook.
  expect((await loadDoc(one.id))?.title.en).toBe('One')
  await saveDoc({ ...book, updated: book.updated + 2 })
  expect(await saveInFolder(m.folder, book.id, never)).toMatchObject({ written: 3, removed: 0 })
})

it('keeps the file of a chapter that somebody changes while it is being removed', async () => {
  const m = memory()
  await saveInFolder(m.folder, book.id, never)
  await saveDoc({ ...book, blocks: book.blocks.slice(0, 1), updated: book.updated + 1 })
  const path = [...m.files.keys()].find((p) => p.includes('two'))!
  const folder: OpenFolder = { ...m.folder, remove: async () => { await others(m, two, titled(two, 'Two by Ben')); throw new FolderChanged() } }
  expect(await saveInFolder(folder, book.id, never)).toMatchObject({ written: 1, removed: 0 })
  expect(new TextDecoder().decode(m.files.get(path)!.data)).toContain('Two by Ben')
})

it('says how far it is', async () => {
  const m = memory(), said: string[] = []
  await saveInFolder(m.folder, book.id, never, (...p) => said.push(progressText(...p)))
  expect(said).toEqual([1, 2, 3, 4].map((i) => `Writing ${i} of 4 files…`))
  said.length = 0
  await saveInFolder(m.folder, book.id, never, (...p) => said.push(progressText(...p)))
  expect(said.at(-1)).toBe('Reading 3 of 3 files…')
})
