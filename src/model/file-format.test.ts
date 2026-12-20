import { expect, it } from 'vitest'
import { zRigExample } from '../examples/z-rig'
import { parseFile, toFile } from './file-format'

it('reads back exactly what it wrote', () => {
  const d = zRigExample()
  expect(parseFile(toFile(d))).toEqual(JSON.parse(JSON.stringify(d)))
})
it('explains files it cannot open', () => {
  expect(() => parseFile('nope')).toThrow('not a RopeCanvas project')
  expect(() => parseFile('{"format":"other"}')).toThrow('not a RopeCanvas project')
  expect(() => parseFile(toFile(zRigExample()).replace('"version": 1', '"version": 99'))).toThrow('newer version')
  expect(() => parseFile(JSON.stringify({ format: 'ropecanvas', version: 1, design: { steps: [{ items: [{ type: 'gear', kind: 'pulley' }] }] } }))).toThrow('valid position')
})
it('repairs missing or unsafe optional values', () => {
  const d = parseFile(JSON.stringify({ format: 'ropecanvas', version: 1, design: { steps: [{ items: [{ type: 'rope', color: 'url(http://x)', nodes: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }] }] } }))
  expect(d.steps[0].items[0]).toMatchObject({ color: '#a9afb5', weight: 'rope', end: 'none' })
  expect(d.layers.gear).toEqual({ visible: true, locked: false })
})
