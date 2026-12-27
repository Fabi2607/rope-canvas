import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { newDoc, pictureId, type Doc, type Library, type Picture } from '../../src/model/documents'
import { planImport } from '../../src/model/exchange'
import { knownIn, parseLibrary, toBundle } from '../../src/model/file-format'
import { unzip } from '../../src/storage/zip'
import { writeFolder, writeZip } from './write'

let at: string, dir: string
beforeEach(() => { at = mkdtempSync(join(tmpdir(), 'rope-folder-')); dir = join(at, 'book') })
afterEach(() => rmSync(at, { recursive: true }))

const pic = (s: string): Picture => { const src = `data:image/png;base64,${btoa(s)}`; return { id: pictureId(src), src, width: 1, height: 1 } }
const p = pic('one')
const chapter = (id: string, title: string): Doc => ({ ...newDoc(), id, title: { en: title } })
const one: Doc = { ...chapter('c1', 'One'), blocks: [{ type: 'picture', id: 'p', pictures: [{ picture: p.id }], caption: {}, credit: '', width: 'full' }] }
const two = chapter('c2', 'Two')
const book = (...docs: Doc[]): [Library, Doc] => {
  const root: Doc = { ...newDoc('handbook'), id: 'b', title: { en: 'Book' }, blocks: docs.map((d) => ({ type: 'include', id: `i-${d.id}`, doc: d.id })) }
  return [{ designs: [], docs: [root, ...docs], releases: [], pictures: [p] }, root]
}
const chapters = () => readdirSync(join(dir, 'chapters')).sort()
const read = (path: string) => readFileSync(join(dir, path), 'utf8')

it('writes a folder, then only what changed, and removes what is gone', () => {
  expect(writeFolder(dir, ...book(one, two)).written).toHaveLength(4)
  expect(writeFolder(dir, ...book(one, two))).toEqual({ written: [], removed: [] })
  const path = `chapters/${chapters()[1]}`, before = read(path)
  expect(writeFolder(dir, ...book(one, { ...two, title: { en: 'Second' } }))).toEqual({ written: [path], removed: [] })
  // Who has the chapter from the first build gets the new one as an update.
  const plan = planImport(parseLibrary(before), knownIn(before), parseLibrary(read(path)), knownIn(read(path)))
  expect(plan.items.map((x) => x.action)).toEqual(['update'])
  const last = writeFolder(dir, ...book(two))
  expect(last.removed).toHaveLength(2)
  expect(last.written.sort()).toEqual([path, 'handbook.ropecanvas.json'])
  expect(readdirSync(join(dir, 'pictures'))).toEqual([])
})

it('writes nothing over what was changed in the folder', () => {
  writeFolder(dir, ...book(one, two))
  const path = `chapters/${chapters()[1]}`, mine = toBundle({ designs: [], docs: [{ ...two, title: { en: 'Mine' } }], releases: [], pictures: [] })
  writeFileSync(join(dir, path), mine)
  expect(() => writeFolder(dir, ...book({ ...one, title: { en: 'New' } }, two))).toThrow(path)
  expect(read(path)).toBe(mine)
  expect(read(`chapters/${chapters()[0]}`)).not.toContain('New')
  // Once the sources say the same, there is nothing to lose.
  expect(writeFolder(dir, ...book(one, { ...two, title: { en: 'Mine' } })).written).toEqual([])
})

it('packs the folder as it is now in a zip file beside it', async () => {
  writeFolder(dir, ...book(one, two))
  await writeZip(dir)
  writeFolder(dir, ...book(two))
  const files = unzip(new Uint8Array(readFileSync(await writeZip(dir))))
  expect(files.map((f) => f.path)).toEqual([`book/chapters/${chapters()[0]}`, 'book/handbook.ropecanvas.json'])
  expect(new TextDecoder().decode(await files[1].read())).toBe(read('handbook.ropecanvas.json'))
})
