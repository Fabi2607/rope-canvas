import { describe, expect, it } from 'vitest'
import { CENTRES, KNOTS, crossings, defaultEnd } from './knots'

type Path = Parameters<typeof crossings>[0]

/**
 * Knot determinant, after joining the two ends behind everything else.
 * It tells knots apart: 1 for no knot, 3 overhand, 5 figure of eight and double overhand.
 */
function determinant(open: Path): number {
  const a = open[0], b = open[open.length - 1]
  const path: Path = [...open, [b[0] + 300, b[1] + 1, -9], [b[0] + 301, 400, -9], [a[0] - 0.37, 401, -9], [a[0], a[1], -9]]
  const found = crossings(path)
  const unders = found.map((c) => (c.iOver ? c.j : c.i)).sort((x, y) => x - y)
  const n = unders.length
  if (n < 2) return 1
  const arc = (at: number) => unders.filter((u) => u < at).length % n
  const m = found.map((c) => {
    const row: number[] = Array(n).fill(0)
    const [over, under] = c.iOver ? [c.i, c.j] : [c.j, c.i]
    const into = arc(under)
    row[arc(over)] += 2; row[into] -= 1; row[(into + 1) % n] -= 1
    return row
  }).slice(1).map((r) => r.slice(1))
  let det = 1
  for (let c = 0; c < m.length; c++) {
    const p = m.reduce((best, r, i) => (i >= c && Math.abs(r[c]) > Math.abs(m[best][c]) ? i : best), c)
    if (Math.abs(m[p][c]) < 1e-9) return 0
    ;[m[c], m[p]] = [m[p], m[c]]
    det *= m[c][c]
    for (let i = c + 1; i < m.length; i++) { const k = m[i][c] / m[c][c]; m[i] = m[i].map((v, j) => v - k * m[c][j]) }
  }
  return Math.round(Math.abs(det))
}

describe('knots are tied correctly', () => {
  it('figure of eight: four alternating crossings', () => {
    const c = crossings(CENTRES.eight)
    expect(c).toHaveLength(4)
    const order = c.flatMap((x) => [[x.i, x.iOver], [x.j, !x.iOver]] as [number, boolean][]).sort((a, b) => a[0] - b[0]).map((x) => x[1])
    order.forEach((over, i) => i && expect(over).toBe(!order[i - 1]))
    expect(determinant(CENTRES.eight)).toBe(5)
    expect(determinant(KNOTS['eight-stopper']!.path)).toBe(5)
  })
  it('overhand', () => {
    expect(crossings(CENTRES.overhand)).toHaveLength(3)
    expect(determinant(CENTRES.overhand)).toBe(3)
  })
  it('on a bight, both strands cross at every crossing of the single knot', () => {
    expect(crossings(KNOTS['eight-loop']!.path)).toHaveLength(16)
    expect(crossings(KNOTS['overhand-loop']!.path)).toHaveLength(12)
  })
  it('bowline: up through the small loop, behind the standing part, back down', () => {
    const c = crossings(KNOTS.bowline!.path)
    const visits = c.flatMap((x) => [[x.i, x.iOver], [x.j, !x.iOver]] as [number, boolean][]).sort((a, b) => a[0] - b[0]).map((v) => (v[1] ? 'O' : 'U')).join('')
    // Tail: under the far rim, over the near one, behind the standing part, and back the same way.
    // Then the small loop closes on top of the standing part.
    expect(visits).toBe('UOOUOU' + 'UOUOOUUO')
    expect(determinant(KNOTS.bowline!.path)).toBeGreaterThan(1)
  })
  it('double overhand', () => expect(determinant(KNOTS['barrel-stopper']!.path)).toBe(5))
  it('leaves every knot on the axis, where the rope continues', () => {
    for (const k of Object.values(KNOTS)) expect(k.path.at(-1)![1]).toBeCloseTo(0)
  })
})

it('ties a figure-eight by default, but not in a hand, a clamp or around a sheave', () => {
  expect(defaultEnd({ id: 'eye', r: 0 })).toBe('eight-loop')
  for (const p of [undefined, { id: 'hand', r: 0 }, { id: 'rope', r: 0 }, { id: 'wheel', r: 14 }]) expect(defaultEnd(p)).toBe('none')
})
