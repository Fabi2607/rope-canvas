import { describe, expect, it } from 'vitest'
import { dist, gearPorts, itemBox, resolveNodes, ropeShape, type PathNode } from './geometry'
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
    expect(end.x).toBeCloseTo(60)
    expect(end.y).toBeCloseTo(100)
  })
  it('falls back to its own position when the gear is missing', () => {
    const rope = newRope([{ x: 1, y: 2, attach: { gear: 'gone', port: 'eye' } }, { x: 9, y: 9 }])
    expect(resolveNodes(rope, [rope])[0]).toMatchObject({ x: 1, y: 2 })
  })
})

it('scales sheaves with the gear and includes labels in bounds', () => {
  const g = newGear('pulley', { x: 0, y: 0 }, { scale: 2 })
  expect(gearPorts(g).find((p) => p.id === 'wheel')?.r).toBe(28)
  expect(itemBox({ ...g, label: 'A long label' }, [])!.w).toBeGreaterThan(itemBox(g, [])!.w)
})
