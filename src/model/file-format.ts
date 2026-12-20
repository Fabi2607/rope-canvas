import { newDesign, newId } from './ops'
import type { Design, Item, LayerId, RopeEnd, RopeNode, Step, Vec } from './types'

/** Raise when the file shape changes, and convert older versions in `parseFile`. */
export const FILE_VERSION = 2

export const toFile = (design: Design): string =>
  JSON.stringify({ format: 'ropecanvas', version: FILE_VERSION, design }, null, 1)

/** Version 1 had two generic end marks; they become the matching figure-eight knots. */
const currentEnd = (end: unknown): unknown => (end === 'loop' ? 'eight-loop' : end === 'stopper' ? 'eight-stopper' : end)

/** Updates a design stored by an earlier version of the app. */
export const upgrade = (d: Design): Design => ({
  ...d,
  steps: d.steps.map((s) => ({ ...s, items: s.items.map((i) => (i.type === 'rope' ? { ...i, start: currentEnd(i.start) as RopeEnd, end: currentEnd(i.end) as RopeEnd } : i)) })),
})

export class FileError extends Error {}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, or = ''): string => (typeof v === 'string' ? v : or)
const num = (v: unknown, or: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : or)
const oneOf = <T extends string | number>(v: unknown, all: readonly T[], or: T): T => (all.includes(v as T) ? (v as T) : or)
const isVec = (v: unknown): v is Vec => isObj(v) && Number.isFinite(v.x) && Number.isFinite(v.y)
const vec = (v: unknown): Vec => {
  if (!isVec(v)) throw new FileError('The file contains an item without a valid position.')
  return { x: v.x, y: v.y }
}
const vecs = (v: unknown, min: number): Vec[] => {
  if (!Array.isArray(v) || v.length < min) throw new FileError('The file contains an outline with too few points.')
  return v.map(vec)
}

function parseItem(v: unknown): Item {
  if (!isObj(v)) throw new FileError('The file contains an item that cannot be read.')
  const base = {
    id: str(v.id) || newId(),
    ...(typeof v.group === 'string' ? { group: v.group } : {}),
    ...(v.ghost === true ? { ghost: true } : {}),
    ...(v.highlight === true ? { highlight: true } : {}),
  }
  switch (v.type) {
    case 'gear': return {
      ...base, type: 'gear', kind: str(v.kind), ...(typeof v.model === 'string' ? { model: v.model } : {}), ...(typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color) ? { color: v.color } : {}), ...vec(v), rot: num(v.rot, 0), scale: Math.min(10, Math.max(0.1, num(v.scale, 1))), flip: v.flip === true,
      label: str(v.label), labelSide: oneOf(v.labelSide, ['right', 'left', 'above', 'below'] as const, 'right'), spec: str(v.spec),
    }
    case 'rope': {
      const raw = Array.isArray(v.nodes) ? v.nodes : []
      const pts = vecs(raw, 2)
      const nodes = raw.map((n: Obj, i): RopeNode => ({
        ...pts[i],
        ...(isObj(n.attach) && typeof n.attach.gear === 'string' && typeof n.attach.port === 'string' ? { attach: { gear: n.attach.gear, port: n.attach.port } } : {}),
        ...(isVec(n.bend) ? { bend: vec(n.bend) } : {}),
        ...(n.flip === true ? { flip: true } : {}),
        ...(n.over === true ? { over: true } : n.under === true ? { under: true } : {}),
      }))
      const ends = ['none', 'eight-loop', 'bowline', 'overhand-loop', 'slip-loop', 'eight-stopper', 'barrel-stopper', 'arrow'] as const
      return {
        ...base, type: 'rope', nodes, color: /^#[0-9a-f]{6}$/i.test(str(v.color)) ? str(v.color) : '#a9afb5',
        weight: oneOf(v.weight, ['rope', 'cord'] as const, 'rope'), start: oneOf(currentEnd(v.start), ends, 'none'), end: oneOf(currentEnd(v.end), ends, 'none'), label: str(v.label),
      }
    }
    case 'terrain': return { ...base, type: 'terrain', points: vecs(v.points, 3), fill: oneOf(v.fill, ['rock', 'cave', 'water', 'open'] as const, 'rock') }
    case 'text': return { ...base, type: 'text', ...vec(v), text: str(v.text), size: Math.min(200, Math.max(4, num(v.size, 16))), bold: v.bold === true }
    case 'arrow': return { ...base, type: 'arrow', a: vec(v.a), b: vec(v.b), bend: isVec(v.bend) ? vec(v.bend) : { x: 0, y: 0 }, style: oneOf(v.style, ['arrow', 'dimension', 'line'] as const, 'arrow'), label: str(v.label) }
    case 'inset': return { ...base, type: 'inset', ...vec(v), r: Math.max(10, num(v.r, 60)), target: vec(v.target), zoom: Math.min(10, Math.max(1, num(v.zoom, 2))) }
    default: throw new FileError(`The file contains an unknown item type (${String(v.type)}).`)
  }
}

function parseStep(v: unknown): Step {
  if (!isObj(v) || !Array.isArray(v.items)) throw new FileError('The file contains a step that cannot be read.')
  return { id: str(v.id) || newId(), title: str(v.title), text: str(v.text), items: v.items.map(parseItem) }
}

/** Reads a project file. Throws FileError with a message meant for the user. */
export function parseFile(text: string): Design {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new FileError('This is not a RopeCanvas project file.') }
  if (!isObj(raw) || raw.format !== 'ropecanvas' || !isObj(raw.design)) throw new FileError('This is not a RopeCanvas project file.')
  if (num(raw.version, 0) > FILE_VERSION) throw new FileError('This file was made with a newer version of RopeCanvas. Update the app to open it.')
  const d = raw.design
  if (!Array.isArray(d.steps) || !d.steps.length) throw new FileError('This project file contains no steps.')
  const blank = newDesign()
  const layer = (id: LayerId) => {
    const l = isObj(d.layers) && isObj(d.layers[id]) ? d.layers[id] : {}
    return { visible: l.visible !== false, locked: l.locked === true }
  }
  const sheet = isObj(d.sheet) ? d.sheet : {}
  return {
    id: str(d.id) || blank.id, title: str(d.title, blank.title), author: str(d.author), notes: str(d.notes), updated: num(d.updated, blank.updated),
    layers: { terrain: layer('terrain'), rope: layer('rope'), gear: layer('gear'), notes: layer('notes') },
    sheet: { columns: oneOf(sheet.columns, [1, 2] as const, 2), equipment: sheet.equipment !== false, branding: sheet.branding !== false },
    steps: d.steps.map(parseStep),
  }
}
