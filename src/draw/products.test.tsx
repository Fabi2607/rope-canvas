import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { productArt } from './products'
import { gearType } from '../model/catalog'
import { parseFile, toFile } from '../model/file-format'
import { resolveNodes } from '../model/geometry'
import { equipment, newDesign, newGear, newRope } from '../model/ops'
import { parsePack } from '../model/packs'
import { choiceOf, library, products, shapeOf } from '../model/products'
import { installPacks } from '../packs/install'

// A made-up pack: tests never depend on a vendor's.
const pack = parsePack(readFileSync('e2e/fixtures/test-content.ropecanvas-pack.json', 'utf8'))
beforeAll(() => installPacks([pack]))

it('installs the devices of a pack', () => {
  expect(products().map((p) => p.id)).toEqual(['acme-t1'])
})
it('has a drawing for each device, which can replace its generic symbol without losing a rope', () => {
  for (const p of products()) {
    expect(productArt(p.id)?.back ?? productArt(p.id)?.front).toBeDefined()
    const generic = gearType(p.kind)!
    expect(p.ports.map((q) => [q.id, !!q.r]).sort()).toEqual(generic.ports.map((q) => [q.id, !!q.r]).sort())
  }
})
it('moves an attached rope to the port of the new version', () => {
  const g = newGear('bobbin', { x: 0, y: 0 }, { id: 'g' })
  const rope = newRope([{ x: 0, y: -90 }, { x: 0, y: 0, attach: { gear: 'g', port: 'eye' } }])
  const eye = (model?: string) => { const now = { ...g, model }; return resolveNodes(rope, [now, rope])[1].y }
  expect(eye()).toBe(26)
  expect(eye('acme-t1')).toBe(32)
})
it('falls back to the generic symbol for unknown or mismatched products', () => {
  expect(shapeOf({ kind: 'bobbin', model: 'other-brand-x' })).toBe(gearType('bobbin'))
  expect(shapeOf({ kind: 'pulley', model: 'acme-t1' })).toBe(gearType('pulley'))
})
it('offers products by brand and by name', () => {
  const keys = (q: string, brand = '') => library(q, 'all', brand).map((c) => c.key)
  expect(keys('')).toContain('bobbin')
  expect(keys('')).not.toContain('acme-t1')
  expect(keys('', 'Acme')).toEqual(expect.arrayContaining(['acme-t1', 'hanger']))
  expect(keys('', 'Acme')).not.toContain('bobbin')
  expect(keys('t1')).toEqual(['acme-t1'])
  expect(choiceOf('acme-t1')).toEqual({ kind: 'bobbin', model: 'acme-t1' })
})
it('names products in the equipment list and keeps them in project files', () => {
  const d = newDesign()
  d.steps[0].items = [newGear('bobbin', { x: 0, y: 0 }, { model: 'acme-t1' }), newGear('bobbin', { x: 9, y: 0 })]
  expect(equipment(parseFile(toFile(d))).gear).toEqual([{ name: 'Acme T1', detail: 'rope 9–11 mm', count: 1 }, { name: 'Bobbin descender', detail: '', count: 1 }])
})
