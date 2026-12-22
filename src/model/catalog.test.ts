import { expect, it } from 'vitest'
import { gearType, plateHoles } from './catalog'

it('gives larger rigging plates the holes of smaller ones, so a plate can be swapped for a larger one', () => {
  const ids = (kind: string) => gearType(kind)!.ports.map((p) => p.id)
  expect(ids('rigging-plate')).toEqual(['top', 'left', 'mid', 'right'])
  expect(ids('rigging-plate-8')).toEqual(expect.arrayContaining(ids('rigging-plate')))
  expect(ids('rigging-plate-12')).toEqual(expect.arrayContaining(ids('rigging-plate-8')))
  expect(ids('rigging-plate-12')).toEqual(['top-left-2', 'top-left', 'top', 'top-right', 'top-right-2', 'left-3', 'left-2', 'left', 'mid', 'right', 'right-2', 'right-3'])
  // The 4-hole plate keeps the holes it always had, so saved designs stay attached.
  expect(plateHoles(1, 3).map((p) => [p.x, p.y])).toEqual([[0, -12], [-21, 11], [0, 11], [21, 11]])
})
