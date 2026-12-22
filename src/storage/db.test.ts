import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { newDesign } from '../model/ops'
import { deleteDesign, listDesigns, listVersions, loadDesign, saveDesign, saveVersion } from './db'

it('saves, lists newest first, loads and deletes designs', async () => {
  const a = { ...newDesign('A'), updated: 1 }
  const b = { ...newDesign('B'), updated: 2 }
  await saveDesign(a); await saveDesign(b)
  expect((await listDesigns()).map((d) => d.title)).toEqual(['B', 'A'])
  expect(await loadDesign(a.id)).toEqual(a)
  await saveVersion(a); await deleteDesign(a.id)
  expect(await loadDesign(a.id)).toBeUndefined()
  expect(await listVersions(a.id)).toEqual([])
})
it('keeps the 20 newest versions and skips unchanged ones', async () => {
  const d = newDesign()
  for (let i = 1; i <= 25; i++) await saveVersion({ ...d, updated: i })
  await saveVersion({ ...d, updated: 25 })
  const all = await listVersions(d.id)
  expect(all).toHaveLength(20)
  expect(all[0].design.updated).toBe(25)
})
it('stores documents and releases, and keeps newer edits when a file is opened', async () => {
  const { approve, newBlock, newDoc } = await import('../model/documents')
  const { deleteDoc, importLibrary, listDocs, listReleases, loadDoc, loadLibrary, saveDoc, saveReleases } = await import('./db')
  const d = { ...newDesign('Haul'), updated: 10 }
  await saveDesign(d)
  const notice = { ...newDoc(), blocks: [newBlock('figure', { design: d.id, step: d.steps[0].id })] }
  await saveDoc(notice)
  expect(await loadDoc(notice.id)).toEqual(notice)
  const { doc, releases } = approve(await loadLibrary(), notice, 'Lead')
  await saveDoc(doc); await saveReleases(releases)
  // Saving the same release twice keeps the first.
  await saveReleases([{ ...releases[0], note: 'changed' }])
  expect((await listReleases('design', d.id)).map((r) => [r.number, r.note])).toEqual([[1, '']])

  // A file with an older copy of the design changes nothing; a newer copy replaces it.
  await importLibrary({ designs: [{ ...d, title: 'Old', updated: 5 }], docs: [], releases: [], pictures: [] })
  expect((await loadDesign(d.id))?.title).toBe('Haul')
  await importLibrary({ designs: [{ ...d, title: 'New', updated: 20 }], docs: [{ ...doc, updated: doc.updated + 1, meta: { ...doc.meta, author: 'Kim' } }], releases: [], pictures: [] })
  expect((await loadDesign(d.id))?.title).toBe('New')
  expect((await loadDoc(doc.id))?.meta.author).toBe('Kim')

  await deleteDoc(doc.id)
  expect((await listDocs()).find((x) => x.id === doc.id)).toBeUndefined()
  expect(await listReleases('doc', doc.id)).toHaveLength(1)
})
