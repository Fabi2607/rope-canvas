import { describe, expect, it } from 'vitest'
import { stepSvg } from '../export/render'
import { gearType } from '../model/catalog'
import { findPort, resolveNodes, ropeShape } from '../model/geometry'
import type { Gear, Rope } from '../model/types'
import { OWN } from './own'

describe.each(OWN)('$id', (e) => {
  it.each(e.design.steps)('$title: draws with known symbols, valid attachments and an explanation', (s) => {
    expect(s.text).not.toBe('')
    expect(new Set(s.items.map((i) => i.id)).size).toBe(s.items.length)
    for (const g of s.items.filter((i): i is Gear => i.type === 'gear')) {
      expect(gearType(g.kind), g.kind).toBeDefined()
      // Third-party products belong to a part that a build can leave out.
      expect(g.model).toBeUndefined()
    }
    for (const r of s.items.filter((i): i is Rope => i.type === 'rope')) {
      for (const n of r.nodes) if (n.attach) expect(findPort(s.items, n.attach), r.id).toBeDefined()
      const nodes = resolveNodes(r, s.items), shape = ropeShape(nodes)
      nodes.forEach((n, i) => {
        if (!n.r || i === 0 || i === nodes.length - 1) return
        const near = shape.samples.filter((_, k) => shape.segmentOf[k] === i || shape.segmentOf[k] === i - 1).map((p) => Math.hypot(p.x - n.x, p.y - n.y))
        expect(Math.min(...near), `${r.id} node ${i}`).toBeGreaterThan(n.r - 0.5)
      })
    }
    expect(stepSvg(e.design, s)).not.toMatch(/NaN|undefined|Infinity/)
  })
})
it('carries the 2:1 load on two strands of one rope', () => {
  const s = OWN.find((e) => e.id === 'drop-loop')!.design.steps[2]
  const main = s.items.find((i): i is Rope => i.id === 'main')!
  expect(main.nodes.filter((n) => n.attach?.gear === 'travel')).toHaveLength(1)
  expect(main.nodes[0].attach?.gear).toBe('fixed-clip')
  expect(main.nodes[2].attach?.gear).toBe('capture')
})
