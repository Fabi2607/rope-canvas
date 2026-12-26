import { expect, it } from 'vitest'
import { zRigExample } from '../examples/z-rig'
import { parseFile, toFile } from './file-format'
import { newDesign, newGear, newRope } from './ops'

it('reads back exactly what it wrote', () => {
  const d = zRigExample()
  expect(parseFile(toFile(d))).toEqual(JSON.parse(JSON.stringify(d)))
})
it('explains files it cannot open', () => {
  expect(() => parseFile('nope')).toThrow('not a RopeCanvas project')
  expect(() => parseFile('{"format":"other"}')).toThrow('not a RopeCanvas project')
  expect(() => parseFile(toFile(zRigExample()).replace(/"version": \d+/, '"version": 99'))).toThrow('newer version')
  expect(() => parseFile(JSON.stringify({ format: 'ropecanvas', version: 1, design: { steps: [{ items: [{ type: 'gear', kind: 'pulley' }] }] } }))).toThrow('valid position')
})
it('repairs missing or unsafe optional values', () => {
  const d = parseFile(JSON.stringify({ format: 'ropecanvas', version: 1, design: { steps: [{ items: [{ type: 'rope', color: 'url(http://x)', nodes: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }] }] } }))
  expect(d.steps[0].items[0]).toMatchObject({ color: '#a9afb5', weight: 'rope', end: 'none' })
  expect(d.layers.gear).toEqual({ visible: true, locked: false })
})
it('turns the generic ends of version 1 files into figure-eight knots', () => {
  const rope = { type: 'rope', start: 'loop', end: 'stopper', nodes: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }
  const d = parseFile(JSON.stringify({ format: 'ropecanvas', version: 1, design: { steps: [{ items: [rope] }] } }))
  expect(d.steps[0].items[0]).toMatchObject({ start: 'eight-loop', end: 'eight-stopper' })
})
it('keeps knot colours, slip knots and rope sections in front of gear', () => {
  const d = zRigExample()
  d.steps[0].items = [newGear('butterfly', { x: 0, y: 0 }, { color: '#2196d3' }), newRope([{ x: 0, y: 0, over: true }, { x: 20, y: 0, under: true }, { x: 50, y: 0 }], { end: 'slip-loop' })]
  expect(parseFile(toFile(d)).steps[0].items).toEqual(d.steps[0].items)
})
it('ignores an unsafe knot colour', () => {
  const g = { type: 'gear', kind: 'butterfly', x: 0, y: 0, color: 'url(http://x)' }
  const d = parseFile(JSON.stringify({ format: 'ropecanvas', version: 2, design: { steps: [{ items: [g] }] } }))
  expect(d.steps[0].items[0]).not.toHaveProperty('color')
})
it('reads back a bundle of documents, designs and releases', async () => {
  const { approve, newBlock, newDoc } = await import('./documents')
  const { parseLibrary, toBundle } = await import('./file-format')
  const d = { ...zRigExample(), language: 'en' as const, translations: { de: { title: 'Flaschenzug' } } }
  const notice = { ...newDoc('notice'), style: 'classic', languages: ['en' as const, 'de' as const], title: { en: 'Hauling', de: 'Aufziehen' },
    blocks: [newBlock('heading'), { ...newBlock('figure', { design: d.id, step: d.steps[0].id }) }, { type: 'callout' as const, id: 'w', tone: 'warning' as const, text: { en: 'Check', de: 'Prüfen' } }, newBlock('table'), newBlock('pageBreak')] }
  const { doc, releases } = approve({ designs: [d], docs: [notice], releases: [], pictures: [] }, notice, 'Lead')
  const lib = { designs: [d], docs: [doc], releases, pictures: [] }
  expect(parseLibrary(toBundle(lib))).toEqual(JSON.parse(JSON.stringify(lib)))
  // A single design opens as a library of one, and a bundle is not taken for a design.
  expect(parseLibrary(toFile(d)).designs).toHaveLength(1)
  expect(() => parseFile(toBundle(lib))).toThrow('holds documents')
})
it('drops unknown languages and unsafe document values', async () => {
  const { parseLibrary } = await import('./file-format')
  const lib = parseLibrary(JSON.stringify({ format: 'ropecanvas', version: 3, documents: [{ languages: ['xx', 'de', 'de'], title: { en: 'A', fr: 'B', de: 5 }, blocks: [{ type: 'figure', ref: { design: 'x', step: 'y', pin: -2 }, crop: { x: 0, y: 0, w: -1, h: 3 } }, { type: 'callout', tone: 'shout' }] }] }))
  const [doc] = lib.docs
  expect(doc.languages).toEqual(['de'])
  expect(doc.title).toEqual({ en: 'A' })
  expect(doc.blocks[0]).toEqual({ type: 'figure', id: expect.any(String), ref: { design: 'x', step: 'y' }, caption: {} })
  expect(doc.blocks[1]).toMatchObject({ tone: 'note' })
  // A crop may cut a symbol out of a map, but must leave something.
  const cropped = (left: number) => parseLibrary(JSON.stringify({ format: 'ropecanvas', version: 22, documents: [{ blocks: [{ type: 'picture', id: 'p', pictures: [{ picture: 'p1', crop: { left, right: 0.2 } }] }] }] })).docs[0].blocks[0]
  expect(cropped(0.75)).toMatchObject({ pictures: [{ crop: { left: 0.75, right: 0.2 } }] })
  expect(cropped(0.8)).toMatchObject({ pictures: [{ picture: 'p1' }] })
  expect(JSON.stringify(cropped(0.8))).not.toContain('crop')
  // Pictures in cells: those that can be read, in cells the table has.
  const cells = parseLibrary(JSON.stringify({ format: 'ropecanvas', version: 22, documents: [{ blocks: [
    { type: 'table', id: 't', rows: [[{ en: 'A' }], [{ en: 'B' }]], shotSize: 'small', shots: [null, [[{ picture: 'p1' }, { crop: {} }], [{ picture: 'p2' }]], [[{ picture: 'p3' }]]] },
    { type: 'table', id: 'u', rows: [[{ en: 'A' }]], shotSize: 'huge', shots: 'x' }] }] })).docs[0].blocks
  expect(cells).toEqual([{ type: 'table', id: 't', rows: [[{ en: 'A' }], [{ en: 'B' }]], shotSize: 'small', shots: [[], [[{ picture: 'p1' }]]] }, { type: 'table', id: 'u', rows: [[{ en: 'A' }]] }])
  expect(() => parseLibrary(JSON.stringify({ format: 'ropecanvas', version: 3, documents: [{ blocks: [{ type: 'video' }] }] }))).toThrow('unknown document part')
})

it('keeps the loops of knots where the author put them, and drops places that make no sense', () => {
  const d = newDesign()
  const file = JSON.stringify({ format: 'ropecanvas', version: 14, design: { ...d, steps: [{ ...d.steps[0], items: [
    { ...newGear('double-eight-loops', { x: 0, y: 0 }), loops: { eye1: { x: -40, y: -90 }, eye2: { x: 'far', y: 0 }, __proto__x: { x: 1, y: 1 } } },
    { ...newRope([{ x: 0, y: 0 }, { x: 0, y: 90 }], { start: 'eight-loop' }), startLoop: 25, endLoop: 'long' },
  ] }] } })
  const [knot, rope] = parseFile(file).steps[0].items
  expect(knot).toMatchObject({ loops: { eye1: { x: -40, y: -90 } } })
  expect(Object.keys((knot as { loops: object }).loops)).toEqual(['eye1'])
  expect(rope).toMatchObject({ startLoop: 25 })
  expect(rope).not.toHaveProperty('endLoop')
})
