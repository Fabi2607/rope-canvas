import { describe, expect, it } from 'vitest'
import { arrowLabelAt, dist, gearPorts, itemBox, resolveNodes, ropeShape, type PathNode } from './geometry'
import { newGear, newRope } from './ops'

const n = (x: number, y: number, r = 0, over: Partial<PathNode> = {}): PathNode => ({ x, y, r, ...over })

describe('rope around a sheave', () => {
  const wheel = { x: 0, y: 0 }
  it('touches the wheel but never cuts through it', () => {
    const s = ropeShape([n(40, 100), n(0, 0, 14), n(-60, 90)])
    const d = s.samples.map((p) => dist(p, wheel))
    expect(Math.min(...d)).toBeCloseTo(14, 5)
  })
  it('runs over the top when both strands hang down', () => {
    const s = ropeShape([n(40, 100), n(0, 0, 14), n(-40, 100)])
    expect(Math.min(...s.samples.map((p) => p.y))).toBeCloseTo(-14, 1)
  })
  it('runs under the wheel when both strands go up', () => {
    const s = ropeShape([n(-40, -100), n(0, 0, 14), n(40, -100)])
    expect(Math.max(...s.samples.map((p) => p.y))).toBeCloseTo(14, 1)
  })
  it('gives the same curve drawn from either end', () => {
    const a = ropeShape([n(40, 100), n(0, 0, 14), n(-60, 90)]).samples
    const b = ropeShape([n(-60, 90), n(0, 0, 14), n(40, 100)]).samples.reverse()
    a.forEach((p, i) => expect(dist(p, b[i])).toBeLessThan(0.001))
  })
  it('can be put on the other side', () => {
    const s = ropeShape([n(-100, 0), n(0, 0, 14), n(100, 10)])
    const f = ropeShape([n(-100, 0), n(0, 0, 14, { flip: true }), n(100, 10)])
    const atWheel = (shape: typeof s) => shape.mids[0].y
    expect(Math.sign(atWheel(s))).toBe(-Math.sign(atWheel(f)))
  })
  it('stays finite when wheels overlap or nodes coincide', () => {
    for (const nodes of [[n(0, 0), n(0, 0, 10), n(0, 0)], [n(0, 50), n(0, 0, 17), n(2, 0, 10), n(0, 90)]]) {
      const s = ropeShape(nodes)
      expect(s.d).not.toContain('NaN')
    }
  })
})

describe('rope shape', () => {
  it('passes through the bend handle', () => {
    const s = ropeShape([n(0, 0, 0, { bend: { x: 5, y: 30 } }), n(100, 0)])
    expect(s.mids[0]).toEqual({ x: 55, y: 30 })
  })
  it('follows gear through rotation, mirroring and scale', () => {
    const g = newGear('carabiner', { x: 100, y: 100 }, { id: 'g', rot: 90, scale: 2 })
    const rope = newRope([{ x: 0, y: 0 }, { x: 0, y: 0, attach: { gear: 'g', port: 'bottom' } }])
    const end = resolveNodes(rope, [g, rope])[1]
    expect(end.x).toBeCloseTo(53)
    expect(end.y).toBeCloseTo(100)
  })
  it('falls back to its own position when the gear is missing', () => {
    const rope = newRope([{ x: 1, y: 2, attach: { gear: 'gone', port: 'eye' } }, { x: 9, y: 9 }])
    expect(resolveNodes(rope, [rope])[0]).toMatchObject({ x: 1, y: 2 })
  })
})

describe('slings and corners', () => {
  const clip = (id: string, y: number) => newGear('carabiner', { x: 0, y }, { id })
  const on = (gear: string, port: string, bend?: { x: number; y: number }) => ({ x: 0, y: 0, attach: { gear, port }, bend })
  it('closes a rope that returns to its first port, around both bars', () => {
    const items = [clip('a', 0), clip('b', 200)]
    const sling = newRope([on('b', 'top', { x: -8, y: 0 }), on('a', 'bottom', { x: 8, y: 0 }), on('b', 'top')])
    const s = ropeShape(resolveNodes(sling, items))
    expect(Math.min(...s.samples.map((p) => p.y))).toBeCloseTo(23.5 - 6.5, 0)
    expect(Math.max(...s.samples.map((p) => p.y))).toBeCloseTo(176.5 + 6.5, 0)
    const [x, y] = s.d.slice(1).split(/[A-Z]/)[0].split(' ').map(Number)
    expect(dist({ x, y }, { x: Number(s.d.split(' ').at(-2)), y: Number(s.d.split(' ').at(-1)) })).toBeLessThan(0.02)
  })
  it('rounds a waypoint and stays near it', () => {
    const s = ropeShape([n(0, 0), n(100, 0), n(100, 100)])
    expect(s.d).toContain('Q100 0')
    expect(Math.min(...s.samples.map((p) => dist(p, { x: 100, y: 0 })))).toBeLessThan(4)
  })
  it('leaves a knot the way its strand points', () => {
    const s = ropeShape([n(0, 0, 0, { lead: { x: 0, y: 1 } }), n(100, 0)])
    const [a, b] = s.samples
    expect(b.y - a.y).toBeGreaterThan(Math.abs(b.x - a.x))
    expect(s.samples.at(-1)).toMatchObject({ x: 100, y: 0 })
  })
  it('does not flatten a waypoint where the rope is smooth already', () => {
    // Two halves of one arch, meeting level at the top.
    const s = ropeShape([n(0, 0, 0, { bend: { x: -12.5, y: -12.5 } }), n(50, -50, 0, { bend: { x: 12.5, y: -12.5 } }), n(100, 0)])
    expect(Math.min(...s.samples.map((p) => dist(p, { x: 50, y: -50 })))).toBeLessThan(0.01)
  })
  it('puts a label beside an arrow that is too short for it', () => {
    const arrow = (y: number) => ({ id: 'a', type: 'arrow' as const, style: 'dimension' as const, a: { x: 0, y: 0 }, b: { x: 0, y }, bend: { x: 0, y: 0 }, label: '1.4 m' })
    expect(arrowLabelAt(arrow(200))).toMatchObject({ x: 0, y: 100, beside: false })
    expect(arrowLabelAt(arrow(36))).toMatchObject({ y: 18, beside: true })
    expect(arrowLabelAt(arrow(36)).x).toBeGreaterThan(25)
  })
})

it('scales sheaves with the gear and includes labels in bounds', () => {
  const g = newGear('pulley', { x: 0, y: 0 }, { scale: 2 })
  expect(gearPorts(g).find((p) => p.id === 'wheel')?.r).toBe(28)
  expect(itemBox({ ...g, label: 'A long label' }, [])!.w).toBeGreaterThan(itemBox(g, [])!.w)
})

describe('knot tails', async () => {
  const { knotTail, findPort: find, resolveNodes: resolve } = await import('./geometry')
  const { nearestPort } = await import('./ops')
  const { KNOTS, defaultEnd } = await import('./knots')
  const { newRope } = await import('./ops')
  const knotted = newRope([{ x: 0, y: 0 }, { x: 300, y: 0 }], { id: 'a', start: 'eight-stopper', end: 'none' })

  it('puts a port at the end of the tail, pointing away from the knot', () => {
    const t = knotTail(knotted, [knotted], 'start')!
    const k = KNOTS['eight-stopper']!, [x, y] = k.path[0]
    // The rope runs along +x from its start, so the knot is drawn as stored, at the rope's scale.
    expect(t.x).toBeCloseTo(x, 0)
    expect(t.y).toBeCloseTo(y, 0)
    expect(t.id).toBe('start-tail')
    expect(knotTail(knotted, [knotted], 'end')).toBeUndefined()
    const [px, py] = k.path[3]
    expect(t.lead!.x * (x - px) + t.lead!.y * (y - py)).toBeGreaterThan(0)
  })

  it('lets another rope snap to it and follow it, untied', () => {
    const t = knotTail(knotted, [knotted], 'start')!
    const snap = nearestPort([knotted], { x: t.x + 3, y: t.y }, 8)!
    expect(snap.attach).toEqual({ gear: 'a', port: 'start-tail' })
    expect(defaultEnd(find([knotted], snap.attach!))).toBe('none')
    const tied = newRope([{ x: 0, y: 0, attach: snap.attach }, { x: -100, y: 50 }], { id: 'b' })
    const moved = { ...knotted, nodes: [{ x: 40, y: 20 }, { x: 340, y: 20 }] }
    const [n] = resolve(tied, [moved, tied])
    expect(n.x).toBeCloseTo(t.x + 40, 5)
    expect(n.y).toBeCloseTo(t.y + 20, 5)
  })

  it('has no port when two ropes hang off each other', () => {
    const a = newRope([{ x: 0, y: 0, attach: { gear: 'b', port: 'start-tail' } }, { x: 100, y: 0 }], { id: 'a', start: 'eight-stopper' })
    const b = newRope([{ x: 0, y: 50, attach: { gear: 'a', port: 'start-tail' } }, { x: 100, y: 50 }], { id: 'b', start: 'eight-stopper' })
    expect(() => resolve(a, [a, b])).not.toThrow()
  })
})

describe('a rope that ends in a bag', () => {
  const bag = newGear('bag', { x: 0, y: 0 }, { id: 'bag' })
  const inside = (p: { x: number; y: number }) => Math.abs(p.x) < 13 && p.y > -14
  it.each([[0, -90], [80, -60], [80, -30], [90, -14], [60, 80], [-90, -14], [-60, 80]])('goes in over the rim, from %i, %i', (x, y) => {
    for (const nodes of [[{ x, y }, { x: 0, y: 0, attach: { gear: 'bag', port: 'mouth' } }], [{ x: 0, y: 0, attach: { gear: 'bag', port: 'mouth' } }, { x, y }]]) {
      const s = ropeShape(resolveNodes(newRope(nodes, { start: 'none', end: 'none' }), [bag]))
      const way = nodes[0].attach ? s.samples : [...s.samples].reverse()
      expect(s.d).toMatch(/^M/)
      expect(inside(way[0])).toBe(true)
      // Once it is out, it never touches the bag again.
      const out = way.findIndex((p) => !inside(p))
      expect(way.slice(0, out).every((p) => Math.abs(p.x) < 9)).toBe(true)
      expect(way.slice(out).some(inside)).toBe(false)
    }
  })
})
