import { describe, expect, it } from 'vitest'
import { KNOT_PATHS } from './knot-paths'
import { KNOTS, TIED, crossings, crossingsOf, defaultEnd } from './knots'

type Path = Parameters<typeof crossings>[0]

/**
 * Knot determinant, after joining the two ends behind everything else.
 * It tells knots apart: 1 for no knot, 3 overhand, 5 figure of eight and double overhand.
 */
function determinant(open: Path): number {
  const a = open[0], b = open[open.length - 1]
  const path: Path = [...open, [b[0], b[1] + 0.01, -99], [b[0] + 300, b[1] + 1, -99], [b[0] + 301, 400, -99], [a[0] - 0.37, 401, -99], [a[0], a[1] + 0.01, -99]]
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

/** The two halves of a knot with a loop, parted at the tip of the loop. */
function halves(path: Path, axis: 0 | 1 = 0, side = -1): [Path, Path] {
  const tip = path.reduce((best, p, i) => (side * p[axis] > side * path[best][axis] ? i : best), 0)
  return [path.slice(0, tip + 1), path.slice(tip)]
}
/** On which side of its bar a hitch passes, from the loaded strand on. */
const passes = (path: Path) => path.slice(1).flatMap((p, i) => (p[1] * path[i][1] < 0 ? [p[2] > 0 ? 'front' : 'behind'] : []))

describe('tightened knots are still the knots they claim to be', () => {
  it('figure of eight, single and in both strands of a bight', () => {
    expect(crossings(KNOTS['eight-stopper']!.path)).toHaveLength(4)
    expect(determinant(KNOTS['eight-stopper']!.path)).toBe(5)
    for (const h of halves(KNOTS['eight-loop']!.path)) expect(determinant(h)).toBe(5)
  })
  it('figure of eight on a bight with one or two overhands in the tail', () => {
    // The tail comes first: the eight and its overhands; then the standing part, the eight alone.
    const [tail, standing] = halves(KNOTS['eight-loop-marked']!.path)
    expect([determinant(tail), determinant(standing)]).toEqual([15, 5])
    const [tail2, standing2] = halves(KNOTS['eight-loop-marked-twice']!.path)
    expect([determinant(tail2), determinant(standing2)]).toEqual([45, 5])
    expect(crossings(KNOTS['eight-loop-marked-twice']!.path)).toHaveLength(22)
  })
  it('overhand in both strands of a bight', () => {
    for (const h of halves(KNOTS['overhand-loop']!.path)) expect(determinant(h)).toBe(3)
  })
  it('a loop tied on a bight comes undone without its ends', () => {
    expect(determinant(KNOTS['eight-loop']!.path)).toBe(1)
    expect(determinant(KNOTS['overhand-loop']!.path)).toBe(1)
  })
  it('bowline: knotted, but neither half of it is', () => {
    const { path } = KNOTS.bowline!
    expect(determinant(path)).toBeGreaterThan(1)
    for (const h of halves(path)) expect(determinant(h)).toBe(1)
  })
  it('double overhand', () => expect(determinant(KNOTS['barrel-stopper']!.path)).toBe(5))
  it('slip knot: an overhand that comes undone by pulling the tail', () => {
    const { path } = KNOTS['slip-loop']!
    expect(determinant(path)).toBe(1)
    expect(determinant(halves(path)[1])).toBe(3)
  })
  it('load-sharing knot: a figure of eight in six strands', () => {
    const { strands } = TIED['load-sharing-knot']
    expect(strands).toHaveLength(3)
    for (const s of strands) for (const h of halves(s, 1, 1)) expect(determinant(h)).toBe(5)
  })
  it('double figure-eight and flat overhand: every rope makes the same knot', () => {
    for (const s of TIED['double-eight'].strands) expect(determinant(s)).toBe(5)
    const [a, b] = TIED['flat-overhand'].strands
    for (const s of [a, b]) expect(determinant(s)).toBe(3)
    expect(crossingsOf(a, b)).toHaveLength(6)
  })
  it('butterfly: tied without an end, from two interlocked overhands', () => {
    const [path] = TIED.butterfly.strands
    expect(determinant(path)).toBe(1)
    for (const h of halves(path, 1)) expect(determinant(h)).toBe(3)
  })
  it('bowline on a bight: tied without an end', () => {
    expect(determinant(TIED['bowline-bight'].strands[0])).toBe(1)
  })
  it('munter hitch: the crosspiece holds the loaded strand and both its ends go up behind the bar', () => {
    const [path] = TIED['munter-hitch'].strands
    expect(passes(path)).toEqual(['front', 'behind', 'behind', 'front'])
    const c = crossings(path)
    expect(c).toHaveLength(1)
    expect(c[0].iOver).toBe(false)
  })
  it('clove hitch: two turns the same way, with the loaded strand and the tail held by the crosspiece', () => {
    const [path] = TIED['clove-hitch'].strands
    expect(passes(path)).toEqual(['front', 'behind', 'front', 'behind'])
    // Crosspiece over load, tail over crosspiece, tail over load: what comes later lies on top.
    const c = crossings(path)
    expect(c).toHaveLength(3)
    for (const x of c) expect(x.iOver).toBe(false)
  })
  it('hitches: only the turns behind the bar are drawn behind it', () => {
    for (const k of ['clove-hitch', 'munter-hitch'] as const) expect(TIED[k].behind).toHaveLength(2)
  })
  it('friction hitches: a prusik is a loop passed through itself, an autoblock is only wound on', () => {
    const turns = (path: Path) => path.slice(1).reduce((t, [, y, z], i) => {
      const [, y0, z0] = path[i]
      return t + Math.atan2(y0 * z - z0 * y, y0 * y + z0 * z) / (2 * Math.PI)
    }, 0)
    const [prusik] = KNOT_PATHS['friction-hitch'], [autoblock] = KNOT_PATHS.autoblock
    expect(Math.abs(turns(prusik))).toBeLessThan(0.1)
    const middle = prusik.length / 2
    const [one, two] = [turns(prusik.slice(0, middle)), turns(prusik.slice(middle))]
    expect(Math.abs(one)).toBeGreaterThan(2.5)
    expect(one * two).toBeLessThan(0)
    expect(Math.abs(turns(autoblock))).toBeGreaterThan(4)
    // What winds behind the rope, and the leg behind the connector.
    for (const k of ['friction-hitch', 'autoblock'] as const) expect(TIED[k].behind.length).toBeGreaterThan(4)
  })
  it('draws every run after what it passes over', () => {
    for (const k of Object.values(KNOTS)) {
      const at = k.runs.map((r) => r.from)
      const lengthTo = k.path.reduce<number[]>((l, p, i) => [...l, i ? l[i - 1] + Math.hypot(p[0] - k.path[i - 1][0], p[1] - k.path[i - 1][1]) : 0], [])
      const order = (i: number) => { const from = [...at].sort((a, b) => a - b).filter((f) => f <= lengthTo[Math.floor(i)] + 1e-6).pop()!; return at.indexOf(from) }
      for (const c of crossings(k.path)) expect(order(c.iOver ? c.i : c.j), k.name).toBeGreaterThan(order(c.iOver ? c.j : c.i))
    }
  })
  it('leaves every knot on the axis, where the rope continues', () => {
    for (const k of Object.values(KNOTS)) expect(k.path.at(-1)![1]).toBeCloseTo(0)
  })
})

it('ties a figure-eight by default, but not in a hand, a clamp or around a sheave', () => {
  expect(defaultEnd({ id: 'eye', r: 0 })).toBe('eight-loop')
  for (const p of [undefined, { id: 'hand', r: 0 }, { id: 'rope', r: 0 }, { id: 'wheel', r: 14 }]) expect(defaultEnd(p)).toBe('none')
})
