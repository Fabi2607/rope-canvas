import { describe, expect, it } from 'vitest'
import { productArt } from './products'
import { gearType } from '../model/catalog'
import { parseFile, toFile } from '../model/file-format'
import { resolveNodes } from '../model/geometry'
import { equipment, newDesign, newGear, newRope } from '../model/ops'
import { choiceOf, library, products, shapeOf } from '../model/products'

describe.each([...products()])('$brand $name', (p) => {
  it('has a drawing and can replace its generic symbol without losing a rope', () => {
    expect(productArt(p.id)?.back ?? productArt(p.id)?.front).toBeDefined()
    const generic = gearType(p.kind)!
    expect(p.ports.map((q) => [q.id, !!q.r]).sort()).toEqual(generic.ports.map((q) => [q.id, !!q.r]).sort())
    for (const q of p.ports) expect(q.x >= p.box[0] && q.x <= p.box[2] && q.y >= p.box[1] && q.y <= p.box[3], q.id).toBe(true)
  })
})

it('moves an attached rope to the port of the new version', () => {
  const g = newGear('bobbin', { x: 0, y: 0 }, { id: 'g' })
  const rope = newRope([{ x: 0, y: -90 }, { x: 0, y: 0, attach: { gear: 'g', port: 'eye' } }])
  const eye = (model?: string) => { const now = { ...g, model }; return resolveNodes(rope, [now, rope])[1].y }
  expect(eye()).toBe(26)
  expect(eye('petzl-stop')).toBe(34)
})
it('falls back to the generic symbol for unknown or mismatched products', () => {
  expect(shapeOf({ kind: 'bobbin', model: 'other-brand-x' })).toBe(gearType('bobbin'))
  expect(shapeOf({ kind: 'pulley', model: 'petzl-stop' })).toBe(gearType('pulley'))
})
it('offers products by brand and by name', () => {
  const keys = (q: string, brand = '') => library(q, 'all', brand).map((c) => c.key)
  expect(keys('')).toContain('bobbin')
  expect(keys('')).not.toContain('petzl-stop')
  expect(keys('', 'Petzl')).toEqual(expect.arrayContaining(['petzl-stop', 'petzl-nest', 'hanger']))
  expect(keys('', 'Petzl')).not.toContain('bobbin')
  expect(keys('nest')).toEqual(['petzl-nest-bridle', 'petzl-nest'])
  expect(choiceOf('petzl-stop')).toEqual({ kind: 'bobbin', model: 'petzl-stop' })
})
it('names products in the equipment list and keeps them in project files', () => {
  const d = newDesign()
  d.steps[0].items = [newGear('bobbin', { x: 0, y: 0 }, { model: 'petzl-stop' }), newGear('bobbin', { x: 9, y: 0 })]
  expect(equipment(parseFile(toFile(d))).gear).toEqual([{ name: 'Bobbin descender', detail: '', count: 1 }, { name: 'Petzl STOP', detail: 'rope 8.5–11 mm', count: 1 }])
})
