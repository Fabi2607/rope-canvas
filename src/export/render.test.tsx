import { expect, it } from 'vitest'
import { ART } from '../draw/symbols'
import { zRigExample } from '../examples/z-rig'
import { CATALOG, searchCatalog } from '../model/catalog'
import { equipment, newDesign, newGear, newRope } from '../model/ops'
import { stepSvg } from './render'

it('has artwork, a unique name and ports within reach for every symbol', () => {
  expect(new Set(CATALOG.map((t) => t.kind)).size).toBe(CATALOG.length)
  expect(Object.keys(ART).sort()).toEqual(CATALOG.map((t) => t.kind).sort())
  for (const t of CATALOG) for (const p of t.ports) {
    expect(p.x >= t.box[0] && p.x <= t.box[2] && p.y >= t.box[1] && p.y <= t.box[3], `${t.kind}.${p.id}`).toBe(true)
  }
})
it('filters by discipline and finds alternative names', () => {
  expect(searchCatalog('', 'mountain').some((t) => t.only === 'cave')).toBe(false)
  expect(searchCatalog('croll', 'all').map((t) => t.kind)).toEqual(['chest-ascender'])
})
it('exports self-contained SVG without invalid numbers', () => {
  const d = zRigExample()
  for (const s of d.steps) {
    const svg = stepSvg(d, s)
    expect(svg).not.toMatch(/NaN|undefined|Infinity/)
    expect(svg).not.toMatch(/(href|src)=/)
    for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(svg).toContain(`id="${id}"`)
  }
})
it('escapes text and leaves hidden layers out', () => {
  const d = newDesign('A <b> & c')
  d.steps[0].items = [newGear('load', { x: 0, y: 0 }, { label: '<script>' })]
  expect(stepSvg(d, d.steps[0])).toContain('&lt;script&gt;')
  const hidden = { ...d, layers: { ...d.layers, gear: { visible: false, locked: false } } }
  expect(stepSvg(hidden, d.steps[0])).not.toContain('script')
})
it('draws a rope section in front of gear only when asked to', () => {
  expect(ART.pulley.front).toBeTruthy()
  const svg = (over: boolean) => {
    const d = newDesign('Over')
    d.steps[0].items = [newGear('pulley', { x: 0, y: 0 }), newRope([{ x: -90, y: 0, ...(over && { over }) }, { x: 90, y: 0 }], { color: '#123456' })]
    return stepSvg(d, d.steps[0])
  }
  // What is drawn after the last piece of rope lies on top of it.
  const after = (s: string) => { expect(s).toContain('#123456'); return s.length - s.lastIndexOf('#123456') }
  expect(after(svg(true))).toBeLessThan(after(svg(false)))
})
it('leaves knots out of the equipment list', () => {
  const d = newDesign('Knots')
  d.steps[0].items = [newGear('butterfly', { x: 0, y: 0 }), newGear('load', { x: 0, y: 0 })]
  const { gear, people } = equipment(d)
  expect([...gear, ...people].map((r) => r.name)).toEqual(['Load'])
})
