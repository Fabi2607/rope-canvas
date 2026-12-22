import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { parsePack, toPackFile, type Pack } from '../src/model/packs'
import { petzlPack } from './petzl/pack'

/**
 * Builds the content packs from their sources into packs/out. `npm run packs` writes them; otherwise this checks that
 * the files there are what the sources make, so a pack is never out of step with its sources.
 */
const VERSION = '2026-12'
const PACKS: Pack[] = [petzlPack(VERSION)]

it.each(PACKS.map((p) => [p.id, p] as const))('%s pack', (id, pack) => {
  const file = resolve(import.meta.dirname, 'out', `${id}.ropecanvas-pack.json`)
  const text = toPackFile(pack)
  // Whatever the app reads passes its own checks.
  expect(parsePack(text)).toEqual(pack)
  if (process.env.PACKS_OUT) writeFileSync(file, text)
  else expect(readFileSync(file, 'utf8'), `${file} is out of date: npm run packs`).toBe(text)
})
