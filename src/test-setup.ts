import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parsePack } from './model/packs'
import { installPacks } from './packs/install'

// Tests run with the packs this repository builds, read from packs/out (written by `npm run packs`); never with local ones.
const out = resolve(import.meta.dirname, '../packs/out')
installPacks(['petzl'].flatMap((id) => {
  const file = resolve(out, `${id}.ropecanvas-pack.json`)
  return existsSync(file) ? [parsePack(readFileSync(file, 'utf8'))] : []
}))
