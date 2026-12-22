import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { parsePack, toPackFile, type Pack } from '../src/model/packs'

/**
 * Builds a content pack kept in its own repository: `PACK=../that-repository npm run pack`. Its `pack.ts` exports
 * `build({ file })`, where `file(path, type)` gives one of its files as a data URL. The pack is checked as the app checks
 * it, written to its out/ folder, and copied into packs/local here, so the full build installs it in advance.
 */
const dir = process.env.PACK
const LOCAL = resolve(import.meta.dirname, 'local')

it.skipIf(!dir)('builds the pack in PACK', async () => {
  const src = resolve(dir!)
  const { build } = (await import(/* @vite-ignore */ resolve(src, 'pack.ts'))) as { build: (files: { file: (path: string, type: string) => string }) => Pack }
  const file = (path: string, type: string) => `data:${type};base64,${readFileSync(resolve(src, path)).toString('base64')}`
  const pack = build({ file })
  const text = toPackFile(pack)
  expect(parsePack(text)).toEqual(pack)
  mkdirSync(resolve(src, 'out'), { recursive: true })
  writeFileSync(resolve(src, 'out', `${pack.id}.ropecanvas-pack.json`), text)
  mkdirSync(LOCAL, { recursive: true })
  writeFileSync(resolve(LOCAL, `${pack.id}.ropecanvas-pack.json`), text)
  console.log(`Built ${pack.name}: ${Math.round(text.length / 1024)} KB, in ${resolve(src, 'out')} and packs/local.`)
})
