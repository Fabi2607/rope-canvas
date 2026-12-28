import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { parsePack } from '../model/packs'
import { nameDatabase } from '../storage/db'
import { allPacks, importPack, installBuiltIn, isOn, isStored, isSupplied, loadPacks, setLogo, setPackSource, supplyPacks, turnPack } from './content'
import { installedPacks } from './install'

const text = readFileSync('e2e/fixtures/test-content.ropecanvas-pack.json', 'utf8'), pack = parsePack(text)
const named = (name: string) => ({ ...pack, name })
const found = () => allPacks().find((p) => p.id === pack.id)
let n = 0

beforeEach(async () => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } })
  nameDatabase(`packs-${n++}`)
  installBuiltIn()
  setPackSource({ name: 'the team', Panel: () => null })
  supplyPacks([])
  await loadPacks()
})
afterEach(() => vi.unstubAllGlobals())

it('installs supplied packs over imported ones, which are back once they are gone', async () => {
  await importPack(text)
  supplyPacks([named('Theirs')])
  expect(found()?.name).toBe('Theirs')
  expect(isSupplied(pack.id) && isStored(pack.id)).toBe(true)
  // Reading the stored packs again leaves them.
  await loadPacks()
  expect(installedPacks().find((p) => p.id === pack.id)?.name).toBe('Theirs')
  supplyPacks([])
  expect(found()?.name).toBe(pack.name)
})

it('changes a supplied pack only where it comes from, and can turn it off', async () => {
  supplyPacks([pack])
  await expect(importPack(text)).rejects.toThrow('comes from the team')
  await expect(setLogo(pack.id, pack.styles[0].id, null)).rejects.toThrow('comes from the team')
  turnPack(pack.id, false)
  supplyPacks([named('Newer')])
  expect(isOn(pack.id)).toBe(false)
  expect(installedPacks().some((p) => p.id === pack.id)).toBe(false)
})

it('keeps what is turned off for each person', () => {
  turnPack(pack.id, false)
  nameDatabase('somebody-else')
  installBuiltIn()
  expect(isOn(pack.id)).toBe(true)
  nameDatabase(`packs-${n - 1}`)
  installBuiltIn()
  expect(isOn(pack.id)).toBe(false)
})
