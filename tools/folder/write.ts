import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { bundleOf, type Doc, type Library } from '../../src/model/documents'
import { exported } from '../../src/model/exchange'
import type { Known } from '../../src/model/file-format'
import { zip } from '../../src/storage/zip'
import { DIRS, isProjectFile, itemsOf, partsOf, readFolder } from '../../src/model/folder'

/** What the last build wrote, beside the folder: the fingerprint of each part, and the files. */
interface Built { prints: Record<string, string>; files: string[] }

/**
 * Writes a document that a program builds into a folder (docs/folder-format.md), for the converters in the handbooks'
 * repositories. Only what changed since the last build is written, and what is no longer part of it is removed. Each file
 * goes on saying which states it had before, so an import into the app updates what came from an earlier build.
 * What somebody changed in the folder since then, with the app, is not written over: then it throws, before writing.
 */
export function writeFolder(dir: string, lib: Library, root: Doc): { written: string[]; removed: string[] } {
  const note = `${dir}.built.json`
  const built: Built = existsSync(note) ? JSON.parse(readFileSync(note, 'utf8')) as Built : { prints: {}, files: [] }
  const paths = ['', ...DIRS].flatMap((d) => (existsSync(join(dir, d)) ? readdirSync(join(dir, d), { withFileTypes: true }).filter((f) => f.isFile()).map((f) => (d ? `${d}/${f.name}` : f.name)) : []))
  const sizes = new Map(paths.map((path) => [path, statSync(join(dir, path)).size]))
  const there = readFolder([...sizes].map(([path, size]) => ({ path, size })), new Map(paths.filter(isProjectFile).map((p) => [p, readFileSync(join(dir, p), 'utf8')])), () => true)

  const known = Object.assign({}, ...there.versions.map((v) => v.known)) as Known
  const parts = partsOf(lib, root, exported(known, itemsOf(bundleOf(lib, root))), there.paths)
  const now = new Map(parts.map((p) => [p.key, p.print]))
  const changed = [
    ...[...there.prints].filter(([key, print]) => print !== built.prints[key] && print !== now.get(key)).map(([key]) => there.paths.get(key)!),
    ...there.copies, ...there.unreadable.map((u) => u.path),
  ]
  if (changed.length) throw new Error(`Nothing was written: ${dir} was changed since the last build.\n${changed.map((p) => `  ${p}`).join('\n')}\nTake these changes over into the sources, then delete the folder and build again.`)

  const written: string[] = []
  for (const p of parts) {
    if (p.print ? there.prints.get(p.key) === p.print : there.paths.has(p.key) && (p.size === undefined || sizes.get(p.path) === p.size)) continue
    mkdirSync(dirname(join(dir, p.path)), { recursive: true })
    writeFileSync(join(dir, p.path), p.content())
    written.push(p.path)
  }
  const files = parts.map((p) => p.path), keep = new Set(files)
  const removed = built.files.filter((f) => !keep.has(f) && sizes.has(f))
  for (const f of removed) rmSync(join(dir, f))
  writeFileSync(note, JSON.stringify({ prints: Object.fromEntries(parts.flatMap((p) => (p.print ? [[p.key, p.print]] : []))), files } satisfies Built, null, 1))
  return { written, removed }
}

/** Packs what `writeFolder` wrote into a zip file beside the folder, for browsers that cannot open folders. Returns its path. */
export async function writeZip(dir: string): Promise<string> {
  const { files } = JSON.parse(readFileSync(`${dir}.built.json`, 'utf8')) as Built, out = `${dir}.zip`
  const packed = zip(files.map((path) => ({ path: `${basename(dir)}/${path}`, data: new Uint8Array(readFileSync(join(dir, path))) })))
  writeFileSync(out, new Uint8Array(await packed.arrayBuffer()))
  return out
}
