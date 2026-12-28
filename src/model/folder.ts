import { bundleOf, designRefs, docRefs, pictureId, picturesOf, type Doc, type Library, type Picture, type Release } from './documents'
import { exported, knownKey } from './exchange'
import { FileError, fingerprint, knownIn, parseLibrary, toBundle, toFile, type Known } from './file-format'

/**
 * A document as a folder of files (docs/folder-format.md): itself at the top, and beside it its chapters, drawings,
 * releases and pictures, each in a file of its own. So a save writes only what changed, and two people who work on
 * different chapters do not touch the same file. A file is known by what it holds, not by its name: it keeps its name
 * when a title changes, and a second file for the same chapter, as sync clients leave behind when two people saved it,
 * is another version of it.
 */

export interface FolderFile { path: string; size: number }
/** One file to write. `print` is the fingerprint of the design or document in it. */
export interface Part { key: string; path: string; print?: string; /** Of a picture, in bytes. */ size?: number; content: () => Uint8Array }
export interface FolderPicture { path: string; size: number; width: number; height: number; type: string }

/** What a folder holds. Its pictures are only listed: the caller loads those it lacks (`wanted`) with `pictureFrom`. */
export interface FolderRead {
  /** The documents at the top, by id. */
  roots: string[]
  /** What to import, one after the other: the documents at the top with all they use, then further versions of parts of it. */
  versions: { lib: Library; known: Known }[]
  /** Where each part is, and the fingerprint of what is there. */
  paths: Map<string, string>
  prints: Map<string, string>
  /** What the documents at the top use of what is there, and what the further versions use. */
  used: Set<string>
  /** The files of the further versions. */
  copies: string[]
  pictures: Map<string, FolderPicture>
  wanted: string[]
  /** How many chapters, drawings, releases and pictures are used but not there: the folder may not have arrived in full. */
  missing: number
  /** Files that could not be read, each with the reason. */
  unreadable: { path: string; reason: string }[]
}

/** A title as a file name: small letters, digits and dashes. */
export const slug = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ropecanvas'

const ENDING = '.ropecanvas.json'
/** Sync clients put their mark before the last ending: `handbook.ropecanvas (conflicted copy 2026-01-31).json`. */
const PROJECT = /\.ropecanvas(?!-pack)[^/]*\.json$/i
const PICTURE = /^pictures\/(p[0-9a-f]{32})-(\d{1,6})x(\d{1,6})\.(png|jpg|webp)$/
export const DIRS = ['chapters', 'drawings', 'releases', 'pictures'] as const
const dirOf = (path: string) => path.slice(0, Math.max(0, path.indexOf('/')))
export const isProjectFile = (path: string): boolean => PROJECT.test(path) && path.split('/').length <= 2 && ['', 'chapters', 'drawings', 'releases'].includes(dirOf(path))

const releaseKey = (r: Pick<Release, 'of' | 'id' | 'number'>) => `release:${r.of}:${r.id}:${r.number}`
const pictureKey = (id: string) => `picture:${id}`
const titleOf = (d: Doc) => Object.values(d.title).find(Boolean) ?? ''
const utf8 = (s: string) => new TextEncoder().encode(s)
const nothing: Library = { designs: [], docs: [], releases: [], pictures: [] }

function bytesOf(src: string): Uint8Array {
  const raw = atob(src.slice(src.indexOf(',') + 1)), out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}
/** How many bytes a data URL holds, without unpacking it. */
const sizeOf = (src: string): number => Math.floor(((src.length - src.indexOf(',') - 1 - (src.endsWith('==') ? 2 : src.endsWith('=') ? 1 : 0)) * 3) / 4)
function base64(data: Uint8Array): string {
  let raw = ''
  // In pieces: a call takes only so many arguments.
  for (let i = 0; i < data.length; i += 0x8000) raw += String.fromCharCode(...data.subarray(i, i + 0x8000))
  return btoa(raw)
}

/**
 * The files of a document, in the order to write them: what others refer to comes first and the document itself last,
 * so a folder that was not written to the end refers to nothing that is missing. Parts that are in the folder already
 * keep their path (`there`).
 */
export function partsOf(lib: Library, root: Doc, known: Known, there: ReadonlyMap<string, string> = new Map()): Part[] {
  const all = bundleOf(lib, root)
  const taken = new Set([...there.values()].map((p) => p.toLowerCase()))
  const place = (key: string, dir: string, title: string): string => {
    const old = there.get(key)
    if (old) return old
    // The end comes from the id: two people who add chapters of the same title do not write the same file.
    const name = `${dir}${slug(title).slice(0, 60).replace(/-$/, '')}-${pictureId(key).slice(1, 7)}`
    let path = `${name}${ENDING}`
    for (let n = 2; taken.has(path); n++) path = `${name}-${n}${ENDING}`
    taken.add(path)
    return path
  }
  const only = (key: string): Known => (known[key] ? { [key]: known[key] } : {})
  const ofDoc = (d: Doc, path: string): Part => { const key = knownKey('doc', d.id); return { key, path, print: fingerprint({ of: 'doc', item: d }), content: () => utf8(toBundle({ ...nothing, docs: [d] }, only(key))) } }
  return [
    ...all.pictures.map((p): Part => {
      const type = p.src.slice(11, p.src.indexOf(';'))
      return { key: pictureKey(p.id), path: there.get(pictureKey(p.id)) ?? `pictures/${p.id}-${p.width}x${p.height}.${type === 'jpeg' ? 'jpg' : type}`, size: sizeOf(p.src), content: () => bytesOf(p.src) }
    }),
    ...all.releases.map((r): Part => {
      const key = releaseKey(r)
      return { key, path: place(key, 'releases/', `${r.of === 'design' ? r.design.title : titleOf(r.doc)} ${r.number}`), content: () => utf8(toBundle({ ...nothing, releases: [r] })) }
    }),
    ...all.designs.map((d): Part => {
      const key = knownKey('design', d.id)
      return { key, path: place(key, 'drawings/', d.title), print: fingerprint({ of: 'design', item: d }), content: () => utf8(toFile(d, only(key))) }
    }),
    ...all.docs.filter((d) => d.id !== root.id).map((d) => ofDoc(d, place(knownKey('doc', d.id), 'chapters/', titleOf(d)))),
    ofDoc(root, there.get(knownKey('doc', root.id)) ?? `${root.kind}${ENDING}`),
  ]
}

/** The files of a new folder, all of them, with what has been exchanged once it is passed on. */
export function newFolder(lib: Library, root: Doc, known: Known): Part[] {
  const all = bundleOf(lib, root)
  return partsOf(lib, root, exported(known, itemsOf(all)))
}
export const itemsOf = (lib: Library) => [...lib.designs.map((item) => ({ of: 'design' as const, item })), ...lib.docs.map((item) => ({ of: 'doc' as const, item }))]

interface Version { key: string; path: string; lib: Library; known: Known; print?: string }

/** Reads a folder from its list of files and the text of its project files. `have` tells which pictures are here already. */
export function readFolder(files: readonly FolderFile[], texts: ReadonlyMap<string, string>, have: (picture: string) => boolean = () => false): FolderRead {
  const unreadable: FolderRead['unreadable'] = [], versions = new Map<string, Version[]>(), pictures = new Map<string, FolderPicture>()
  // Of several files with the same part, the one with the shortest name is the original: copies get something added.
  for (const { path, size } of [...files].sort((a, b) => a.path.length - b.path.length || (a.path < b.path ? -1 : 1))) {
    const pic = PICTURE.exec(path)
    if (pic) { if (!pictures.has(pic[1])) pictures.set(pic[1], { path, size, width: +pic[2], height: +pic[3], type: pic[4] === 'jpg' ? 'jpeg' : pic[4] }); continue }
    if (!isProjectFile(path)) continue
    const text = texts.get(path)
    if (text === undefined) continue
    let lib: Library
    try { lib = parseLibrary(text) } catch (e) {
      if (!(e instanceof FileError)) throw e
      unreadable.push({ path, reason: e.message })
      continue
    }
    const items = [...itemsOf(lib).map((x) => ({ dir: x.of === 'design' ? ['drawings'] : ['', 'chapters'], key: knownKey(x.of, x.item.id), print: fingerprint(x) })), ...lib.releases.map((r) => ({ dir: ['releases'], key: releaseKey(r), print: undefined }))]
    // Something else that somebody put here, such as a project file with a whole document.
    if (items.length !== 1 || !items[0].dir.includes(dirOf(path))) continue
    const { key, print } = items[0], list = versions.get(key) ?? []
    versions.set(key, [...list, { key, path, lib, known: knownIn(text), print }])
  }

  const join = (list: Version[]): Library => ({ designs: list.flatMap((v) => v.lib.designs), docs: list.flatMap((v) => v.lib.docs), releases: list.flatMap((v) => v.lib.releases), pictures: [] })
  const knownOf = (list: Version[]): Known => Object.assign({}, ...list.map((v) => v.known)) as Known
  const main = [...versions.values()].map((l) => l[0])
  // Only what the documents at the top use: a chapter that was taken out of a handbook may still lie in the folder.
  const stubs: Picture[] = [...pictures].map(([id, p]) => ({ id, src: '', width: p.width, height: p.height }))
  const all: Library = { ...join(main), pictures: stubs }
  const tops = main.filter((v) => dirOf(v.path) === '' && v.lib.docs.length).map((v) => v.lib.docs[0])
  const used = new Set<string>(), wanted = new Set<string>(), missing = new Set<string>()
  const include = (lib: Library, root: Doc) => {
    const b = bundleOf(lib, root)
    for (const x of itemsOf(b)) used.add(knownKey(x.of, x.item.id))
    for (const r of b.releases) used.add(releaseKey(r))
    for (const p of b.pictures) { used.add(pictureKey(p.id)); if (!have(p.id)) wanted.add(p.id) }
    for (const d of b.docs) {
      const refs = [...designRefs(d).map((r) => ({ of: 'design' as const, id: r.design, pin: r.pin })), ...docRefs(d).map((r) => ({ of: 'doc' as const, id: r.doc, pin: r.pin }))]
      for (const { of, id, pin } of refs) {
        if (!id) continue
        if (!versions.has(knownKey(of, id))) missing.add(knownKey(of, id))
        if (pin !== undefined && !versions.has(releaseKey({ of, id, number: pin }))) missing.add(releaseKey({ of, id, number: pin }))
      }
      for (const id of picturesOf(d)) if (!pictures.has(id) && !have(id)) missing.add(pictureKey(id))
    }
  }
  for (const d of tops) include(all, d)
  const further = [...versions].filter(([key]) => used.has(key)).flatMap(([, l]) => l.slice(1).map((v, i) => ({ v, at: i, same: v.print === l[0].print })))
  for (const { v } of further) for (const d of v.lib.docs) include({ ...all, docs: [d, ...all.docs.filter((x) => x.id !== d.id)] }, d)

  const layers: Version[][] = []
  // Releases never change, and a copy with the same content brings nothing.
  for (const { v, at, same } of further) if (!same) (layers[at] ??= []).push(v)
  const first = main.filter((v) => used.has(v.key))
  // The document at the top comes first: it is what opens.
  first.sort((a, b) => +(dirOf(b.path) === '' && !!b.lib.docs.length) - +(dirOf(a.path) === '' && !!a.lib.docs.length))
  return {
    roots: tops.map((d) => d.id), versions: first.length ? [first, ...layers.filter(Boolean)].map((l) => ({ lib: join(l), known: knownOf(l) })) : [],
    paths: new Map([...main.map((v) => [v.key, v.path] as const), ...[...pictures].map(([id, p]) => [pictureKey(id), p.path] as const)]),
    prints: new Map(main.flatMap((v) => (v.print ? [[v.key, v.print] as const] : []))),
    used, copies: further.map(({ v }) => v.path), pictures, wanted: [...wanted], missing: missing.size, unreadable,
  }
}

/** A picture from its file, or null if the file is not the picture it is named after: it was changed, or has arrived only in part. */
export function pictureFrom(id: string, { width, height, type }: FolderPicture, data: Uint8Array): Picture | null {
  const src = `data:image/${type};base64,${base64(data)}`
  return pictureId(src) === id ? { id, src, width: Math.max(1, width), height: Math.max(1, height) } : null
}
