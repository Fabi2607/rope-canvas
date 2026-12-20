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
