import { describe, expect, it } from 'vitest'
import { CATALOG } from '../model/catalog'
import { equipment, newDesign, newGear } from '../model/ops'
import { gearIn, gearWordsKnown } from './gear-words'

describe('equipment names in German', () => {
  it('has a name for everything the equipment list can show', () => {
    const d = newDesign('All')
    d.steps[0].items = CATALOG.map((t) => newGear(t.kind, { x: 0, y: 0 }))
    const { gear, people } = equipment(d)
    const names = [...gear, ...people].map((r) => r.name)
    expect(names.length).toBeGreaterThan(20)
    for (const n of [...names, 'Rope', 'Cord or sling', 'Natural anchor (tree)', 'Natural anchor (rock spike)', 'Natural anchor (rock thread)', 'Natural anchor (stalagmite)']) expect(gearWordsKnown('de'), n).toContain(n)
  })
  it('keeps names it does not know', () => {
    expect(gearIn('de', 'Pulley')).toBe('Seilrolle')
    expect(gearIn('de', 'Some product')).toBe('Some product')
    expect(gearIn('en', 'Pulley')).toBe('Pulley')
  })
})
