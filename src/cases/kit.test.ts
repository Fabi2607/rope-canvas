import { expect, it } from 'vitest'
import { add, dist, mid, mul, sub, unit } from '../model/geometry'
import { at, gear, leave, over, portOf, smooth } from './kit'

it('runs a rope through all points without a corner', () => {
  const points = [at(0, 0), over(at(40, 10)), at(50, 60), at(0, 80)]
  const rope = smooth(points)
  for (const p of points) expect(rope.some((q) => dist(p, q) < 1e-9)).toBe(true)
  const ctrl = (i: number) => add(mid(rope[i], rope[i + 1]), mul(rope[i].bend!, 2))
  for (let i = 1; i < rope.length - 1; i++) {
    const [a, b] = [unit(sub(rope[i], ctrl(i - 1))), unit(sub(ctrl(i), rope[i]))]
    expect(a.x * b.x + a.y * b.y).toBeCloseTo(1, 5)
  }
  expect(rope.filter((q) => q.over)).toHaveLength(2)
})

it('leaves a knot at the port and ends where asked', () => {
  const g = gear('g', 'butterfly', 10, 20)
  const [a, b] = leave(g, 'line1', { x: -200, y: 0 })
  expect(a).toMatchObject({ ...portOf(g, 'line1'), attach: { gear: 'g', port: 'line1' } })
  expect(b).toMatchObject({ x: -200, y: 0 })
})
