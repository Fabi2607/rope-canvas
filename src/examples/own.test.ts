import { describe, expect, it } from 'vitest'
import { stepSvg } from '../export/render'
import { CATALOG, gearType } from '../model/catalog'
import { clipsOf } from '../model/bars'
import { findPort, gearPorts, resolveNodes, ropeShape } from '../model/geometry'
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
it('hangs pear carabiners by their narrow end, with the brake strand of a munter hitch beside the spine', () => {
  let seen = 0
  for (const { design } of OWN) for (const s of design.steps) {
    const gear = s.items.filter((i): i is Gear => i.type === 'gear'), pear = gear.find((g) => g.kind === 'carabiner-pear')
    if (pear) expect([pear.rot, pear.flip]).toEqual([0, false])
    for (const h of gear) {
      const [load, brake] = { 'munter-hitch': ['line1', 'line2'], 'double-munter': ['line1', 'line2'], 'munter-tied-off': ['line', 'tail'], 'munter-mule-overhand': ['line', 'tail'] }[h.kind] ?? []
      if (!load) continue
      const x = (id: string) => gearPorts(h).find((p) => p.id === id)!.x
      // The spine of a carabiner is on the left.
      expect(x(brake), s.title).toBeLessThan(x(load))
      seen++
    }
  }
  expect(seen).toBe(6)
})
it('shows every knot in at least one example', () => {
  const items = OWN.flatMap((e) => e.design.steps.flatMap((s) => s.items))
  const shown = new Set(items.flatMap((i): string[] => (i.type === 'gear' ? [i.kind] : i.type === 'rope' ? [i.start, i.end] : [])))
  // Friction hitches are filed with the rope grabs.
  const knots = CATALOG.filter((c) => !c.old && (c.category === 'Knots' || (c.category === 'Rope grabs' && c.rope))).map((c) => c.kind)
  expect(knots.length).toBeGreaterThan(20)
  expect(knots.filter((k) => !shown.has(k))).toEqual([])
})
it('shows every connector, and a connector in every kind of gear with an eye', () => {
  const steps = OWN.flatMap((e) => e.design.steps.map((s) => s.items.filter((i): i is Gear => i.type === 'gear')))
  const clips = steps.flatMap(clipsOf)
  const connectors = CATALOG.filter((c) => c.category === 'Connectors').map((c) => c.kind), eyes = CATALOG.filter((c) => c.ports.some((p) => p.hole)).map((c) => c.kind)
  expect(connectors.filter((k) => !clips.some((c) => c.connector.kind === k || c.gear.kind === k))).toEqual([])
  expect(eyes.filter((k) => !clips.some((c) => c.gear.kind === k))).toEqual([])
})
it('draws the connector across a plate once more on top where it lies in front, and not where it lies behind', () => {
  const { design } = OWN.find((e) => e.id === 'plates')!, count = (n: number) => stepSvg(design, design.steps[n]).match(/<mask [^>]*across/g)?.length ?? 0
  expect([count(0), count(1), count(2)]).toEqual([0, 2, 1])
})
it('keeps the rim of a bolt over the carabiner when a plate hangs from the other end', () => {
  const { design } = OWN.find((e) => e.id === 'plates')!
  for (const step of design.steps.slice(0, 2)) {
    // What the clip at the plate draws again of the carabiner, over everything: the bolt's eye is at y = 0.
    const again = [...stepSvg(design, step).matchAll(/<mask id="[^"]*high\d+a"[^>]* y="([-\d.]+)"[^>]*height="([-\d.]+)"[^>]*><path d="([^"]+)"/g)]
      .filter(([, y, h]) => Number(y) + Number(h) / 2 > 30)
    expect(again.length).toBeGreaterThanOrEqual(2)
    for (const [, , , d] of again) expect(Math.min(...[...d.matchAll(/[ML]\S+ ([-\d.]+)/g)].map((m) => Number(m[1])))).toBeGreaterThan(10)
  }
})
