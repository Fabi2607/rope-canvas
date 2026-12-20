import { expect, it } from 'vitest'
import { gearPorts, resolveNodes } from './geometry'
import { KNOTS } from './knots'
import { newGear, newRope } from './ops'
import { passesOf } from './through'
import type { Item, Rope, RopeNode } from './types'

const clip = newGear('carabiner-lock', { x: 0, y: 0 }, { id: 'clip' })
const top: RopeNode = { x: 0, y: -23.5, attach: { gear: 'clip', port: 'top' } }
const up = (x: number, over: Partial<RopeNode> = {}): RopeNode => ({ x, y: -150, ...over })
const passes = (r: Rope, items: Item[] = []) => passesOf(r, [clip, ...items, r], () => 20)
const far = (p: { x: number; y: number }[]) => p.reduce((a, b) => (a.y < b.y ? a : b))

it('changes from the front to the back inside the opening', () => {
  const [p] = passes(newRope([up(-30), top, up(30)]))
  const turn = p.hidden[0]
  expect(p.front!.points.some((q) => Math.hypot(q.x - turn.x, q.y - turn.y) < 0.01)).toBe(true)
  expect(turn.y).toBeGreaterThan(-23.5 + 4)
  // The legs leave to different sides of the bar.
  expect(far(p.hidden).x * far(p.front!.points).x).toBeLessThan(0)
})
it('changes there as well when both legs pull to one side', () => {
  const [p] = passes(newRope([up(60), top, up(140)]))
  expect(Math.abs(p.hidden[0].x)).toBeLessThan(2)
  expect(p.hidden[0].y).toBeGreaterThan(-23.5 + 4)
})
it('lets a section choose its side', () => {
  const x = (a: RopeNode, b: RopeNode) => Math.sign(far(passes(newRope([a, b, up(30)]))[0].hidden).x)
  expect(x(up(-30, { under: true }), top)).toBe(-1)
  expect(x(up(-30), { ...top, under: true })).toBe(1)
  expect(x(up(-30, { over: true }), top)).toBe(1)
})
it('puts the eye of a knot round the bar, whatever its size', () => {
  for (const scale of [0.8, 1, 2]) {
    const g = newGear('carabiner-lock', { x: 0, y: 0 }, { id: 'clip', scale })
    const r = newRope([top, { x: 0, y: -400 }], { start: 'eight-loop' })
    const bar = gearPorts(g).find((p) => p.id === 'top')!
    const [p] = passesOf(r, [g, r], () => KNOTS['eight-loop']!.length)
    expect(p.hidden[0].y - bar.y).toBeCloseTo(bar.r! - 2.5 * scale + 3, 0)
  }
})
it('lays ropes that share a bar side by side', () => {
  const a = newRope([up(-30), top, up(30)], { id: 'a' }), b = newRope([up(-30), top, up(30)], { id: 'b' })
  const r = (x: Rope) => resolveNodes(x, [clip, a, b])[1].r
  expect(r(b) - r(a)).toBe(6)
})
it('hides a section marked as behind where it crosses gear', () => {
  const across = (under: boolean) => passes(newRope([{ x: -60, y: 0, ...(under && { under }) }, { x: 0, y: 0 }, { x: 60, y: 0 }]))
  expect(across(false)).toEqual([])
  const [p, ...more] = across(true)
  expect(more).toEqual([])
  expect(p.front).toBeUndefined()
  expect(Math.max(...p.hidden.map((q) => q.x))).toBeLessThan(5)
})
it('has nothing to do for a plain end or a rope straight past the bar', () => {
  expect(passes(newRope([top, up(0)]))).toEqual([])
  expect(passes(newRope([{ x: -90, y: -23.5 }, top, { x: 90, y: -23.5 }]))).toEqual([])
})
