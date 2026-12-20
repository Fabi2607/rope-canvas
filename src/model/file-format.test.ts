import { expect, it } from 'vitest'
import { zRigExample } from '../examples/z-rig'
import { parseFile, toFile } from './file-format'
import { newGear, newRope } from './ops'

it('reads back exactly what it wrote', () => {
  const d = zRigExample()
  expect(parseFile(toFile(d))).toEqual(JSON.parse(JSON.stringify(d)))
})
it('explains files it cannot open', () => {
  expect(() => parseFile('nope')).toThrow('not a RopeCanvas project')
  expect(() => parseFile('{"format":"other"}')).toThrow('not a RopeCanvas project')
  expect(() => parseFile(toFile(zRigExample()).replace('"version": 2', '"version": 99'))).toThrow('newer version')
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
