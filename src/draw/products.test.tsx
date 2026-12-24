import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { productArt } from './products'
import { CATALOG, gearType } from '../model/catalog'
import { parseFile, toFile } from '../model/file-format'
import { dist, gearPorts, resolveNodes } from '../model/geometry'
import { changeVersion, equipment, newDesign, newGear, newRope } from '../model/ops'
import { parsePack } from '../model/packs'
import { choiceOf, installProducts, library, products, shapeOf, versionsOf, type Product } from '../model/products'
import type { Gear, Item } from '../model/types'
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

it('changes between the forms of a symbol and the products of each, with every rope attached', () => {
  const forms = CATALOG.filter((t) => t.formOf)
  expect(forms.map((t) => t.kind)).toContain('bobbin-braking')
  for (const t of forms) {
    expect(gearType(t.formOf!)?.formOf, 'a form of a form').toBeUndefined()
    expect(t.ports, t.kind).toEqual(gearType(t.formOf!)!.ports)
  }
  for (const kind of ['bobbin', 'bobbin-braking']) expect(versionsOf({ kind }).map((v) => v.key).slice(0, 2)).toEqual(['bobbin', 'bobbin-braking'])
  expect(versionsOf({ kind: 'bobbin-braking' }).map((v) => v.key)).toContain('acme-t1')
  expect(versionsOf({ kind: 'pulley' })[0]).toEqual({ key: 'pulley', name: 'Generic pulley' })
})

describe('changing the version of gear that is clipped in', () => {
  const port = (items: Item[], id: string, p: string) => gearPorts(items.find((i): i is Gear => i.id === id && i.type === 'gear')!).find((q) => q.id === p)!
  const put = (kind: string, id: string, p: string, to: { x: number; y: number }, over: Partial<Gear> = {}) => { const g = newGear(kind, { x: 0, y: 0 }, { id, ...over }), q = gearPorts(g).find((o) => o.id === p)!; return { ...g, x: to.x - q.x, y: to.y - q.y } }
  it('keeps the eye on its carabiner, turned, mirrored and at any size, and comes back to where it was', () => {
    const clip = newGear('carabiner', { x: 40, y: 10 }, { id: 'c' })
    for (const over of [{}, { rot: 180 }, { rot: 35, scale: 0.6 }, { flip: true, scale: 2 }]) {
      const before: Item[] = [clip, put('bobbin', 'g', 'eye', port([clip], 'c', 'top'), over)], after = changeVersion(before, 'g', choiceOf('acme-t1'))
      expect(after[1]).toMatchObject({ kind: 'bobbin', model: 'acme-t1' })
      expect(dist(port(after, 'g', 'eye'), port(after, 'c', 'top'))).toBeLessThan(0.001)
      expect(after[0]).toEqual(before[0])
      const back = changeVersion(after, 'g', { kind: 'bobbin' })[1] as Gear
      expect(dist(back, before[1] as Gear)).toBeLessThan(0.001)
      expect(back.model).toBeUndefined()
    }
  })
  it('stays on its anchor, and takes along what hangs from it', () => {
    const LONG: Product = { ...products().find((p) => p.id === 'acme-t1')!, id: 'long', kind: 'carabiner', ports: gearType('carabiner')!.ports.map((p) => ({ ...p, y: p.y * 1.5 })) }
    const all = [...products()]
    installProducts([...all, LONG])
    const bolt = newGear('hanger', { x: 0, y: 0 }, { id: 'bolt' }), clip = put('carabiner', 'c', 'top', port([bolt], 'bolt', 'eye')), load = put('load', 'load', 'eye', port([clip], 'c', 'bottom')), other = newGear('load', { x: 300, y: 0 }, { id: 'other' })
    const now = changeVersion([load, clip, bolt, other], 'c', choiceOf('long'))
    installProducts(all)
    const moved = now.find((i) => i.id === 'load') as Gear
    expect(now.find((i) => i.id === 'bolt')).toEqual(bolt)
    expect(now.find((i) => i.id === 'other')).toEqual(other)
    expect(moved.y - load.y).toBeCloseTo(23.5, 3)
  })
  it('leaves the eye of gear on its own where it is', () => {
    const g = newGear('bobbin', { x: 5, y: 5 }, { id: 'g' })
    expect(dist(port(changeVersion([g], 'g', choiceOf('acme-t1')), 'g', 'eye'), port([g], 'g', 'eye'))).toBeLessThan(0.001)
  })
})
