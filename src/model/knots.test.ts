import { describe, expect, it } from 'vitest'
import { KNOT_PATHS } from './knot-paths'
import { ropePorts } from './geometry'
import type { Item } from './types'
import { KNOTS, TIED, crossings, crossingsOf, defaultEnd, loopAt, loopsOf, loopLength, loopOfLength, withLoops, withReach } from './knots'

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
  it('double munter: a munter whose brake strand goes behind the load and round the bar once more', () => {
    const [path] = TIED['double-munter'].strands
    expect(passes(path)).toEqual(['front', 'behind', 'behind', 'front', 'front', 'behind'])
    // First the crosspiece over the loaded strand, then the brake strand under it.
    expect(crossings(path).sort((a, b) => a.j - b.j).map((c) => c.iOver)).toEqual([false, true])
  })
  it('girth hitch: the crosspiece holds both strands', () => {
    const [path] = TIED['girth-hitch'].strands
    expect(passes(path)).toEqual(['front', 'behind', 'behind', 'front'])
    const c = crossings(path), middle = path.length / 2
    expect(c).toHaveLength(2)
    for (const x of c) expect(Math.abs((x.iOver ? x.i : x.j) - middle)).toBeLessThan(Math.abs((x.iOver ? x.j : x.i) - middle))
  })
  it('tied-off munter: a munter with a slip knot round the loaded strand, which comes undone by its tail', () => {
    const [path] = TIED['munter-tied-off'].strands
    expect(passes(path)).toEqual(['front', 'behind', 'behind', 'front'])
    expect(determinant(path)).toBe(1)
    const turned = path.length - [...path].reverse().findIndex((q) => q[1] < 0), brake = path.slice(turned)
    const load = path.slice(0, path.findIndex((q) => q[1] < 0)), slip = halves(brake, 1, 1)[0]
    // Up to the tip of the bight it is an overhand, and the loaded strand runs through it.
    expect(determinant(slip)).toBe(3)
    expect(crossingsOf(load, brake).sort((a, b) => a.j - b.j).map((c) => c.iOver)).toEqual([false, false, true, true])
  })
  it('munter mule overhand: the slip loop of a tied-off munter makes an overhand round the loaded strand', () => {
    const [path] = TIED['munter-mule-overhand'].strands
    expect(passes(path)).toEqual(['front', 'behind', 'behind', 'front'])
    // The loop can be pulled back out, and then the tail undoes the rest.
    expect(determinant(path)).toBe(1)
    const turned = path.length - [...path].reverse().findIndex((q) => q[1] < 0), brake = path.slice(turned)
    const load = path.slice(0, path.findIndex((q) => q[1] < 0)), slip = halves(brake, 1, 1)[0]
    // Up to the tip of the loop there are two overhands: the mule and the backup.
    expect(determinant(slip)).toBe(9)
    // The loaded strand runs through both: under and over the mule, and the same for both strands of the overhand.
    const over = (part: Path) => crossingsOf(load, part).sort((a, b) => a.j - b.j).map((c) => c.iOver)
    expect(over(slip)).toEqual([false, false, true, false, true])
    expect(over(halves(brake, 1, 1)[1])).toEqual([true, false, true])
  })
  it('Halterbund: a munter in doubled cord, whose ends go round the loaded strands and leave between them', () => {
    const { strands } = TIED.halterbund
    for (const s of strands) {
      expect(passes(s)).toEqual(['front', 'behind', 'behind', 'front'])
      const bar = s.findIndex((q, i) => i > 0 && s[i - 1][1] >= 0 && q[1] < 0)
      // The crosspiece and the wrap over both loaded strands, then behind both, and last behind one and over the other.
      const held = strands.map((l) => crossingsOf(l.slice(0, l.findIndex((q) => q[1] < 0)), s).filter((c) => c.j > bar).sort((a, b) => a.j - b.j).map((c) => c.iOver))
      expect(held).toEqual([[false, false, true, false], [false, false, true, true]])
    }
  })
  it('figure-eight with three loops: the bight follows the eight all the way back, and its end is free', () => {
    const t = TIED['eight-three-loops'], [path] = t.strands, eyes = t.loops.map((l) => l.turns[0].tip), [a, b] = [eyes[0], eyes[1]].sort((x, y) => x - y), c = eyes[2]
    expect(determinant(path)).toBe(1)
    // Each rope to its loop, and each way back, is an eight.
    const parts = [path.slice(0, a + 1), path.slice(a, c + 1), path.slice(c, b + 1), path.slice(b)]
    for (const q of parts) expect(determinant(q)).toBe(5)
    // The third loop is not round anything: past the knot it only lies over a rope.
    const edge = Math.max(...crossingsOf(parts[0], parts[0]).map((x) => path[Math.floor(x.i)][1])) + 12
    const loop = path.slice(a, b + 1), from = loop.findIndex((q) => q[1] > edge), to = loop.length - [...loop].reverse().findIndex((q) => q[1] > edge)
    for (const line of [parts[0], parts[3]]) for (const x of crossingsOf(line, loop.slice(from, to))) expect(x.iOver).toBe(false)
    expect(t.behind).toHaveLength(3)
  })
  it('double figure-eight: two loops tied on a bight, and what is left of it lies round both ropes', () => {
    const t = TIED['double-eight-loops'], [path] = t.strands, [a, b] = t.loops.map((l) => l.turns[0].tip).sort((x, y) => x - y)
    expect(determinant(path)).toBe(1)
    for (const l of [path.slice(0, a + 1), path.slice(b).reverse()]) {
      expect(determinant(l)).toBe(5)
      // Where the rope leaves the knot, the bight crosses over it and under it.
      const [first, second] = crossingsOf(l, path.slice(a, b + 1)).sort((x, y) => x.i - y.i)
      expect(first.iOver).not.toBe(second.iOver)
    }
    // It lies beside the lobe there: in front it crosses the two ropes and nothing else, and it closes behind the knot.
    const met = crossings(path).flatMap((c) => [{ at: c.i, with: c.j, over: c.iOver }, { at: c.j, with: c.i, over: !c.iOver }]).sort((x, y) => x.at - y.at)
    const onRope = (c: { with: number }) => c.with < 20 || c.with > path.length - 20
    const first = met.findIndex((c) => c.at > a && c.at < b && c.over && onRope(c))
    expect(met.slice(first - 1, first + 3).map((c) => [c.over, onRope(c)])).toEqual([[false, false], [true, true], [true, true], [false, false]])
    expect(t.behind).toHaveLength(2)
  })
  it('figure-eight bend with a loop: an eight on a bight, and the other rope follows it', () => {
    const [a, b] = TIED['eight-bend-loop'].strands
    expect(determinant(a)).toBe(1)
    for (const h of halves(a, 1)) expect(determinant(h)).toBe(5)
    expect(determinant(b)).toBe(5)
  })
  it('hitches: only the turns behind the bar are drawn behind it', () => {
    for (const k of ['clove-hitch', 'munter-hitch', 'girth-hitch'] as const) expect(TIED[k].behind, k).toHaveLength(2)
    // And one side of the slip loop, behind what is clipped into it.
    for (const k of ['munter-tied-off', 'munter-mule-overhand'] as const) expect(TIED[k].behind, k).toHaveLength(3)
    expect(TIED.halterbund.behind).toHaveLength(4)
    expect(TIED['double-munter'].behind).toHaveLength(3)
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

it('sews an eye that goes round a bar, gets longer and has no tail to tie on to', () => {
  const eye = KNOTS['sewn-loop']!, long = withReach('sewn-loop', null, 40)!
  expect(crossings(eye.path)).toHaveLength(0)
  expect(eye.path.some((p) => p[0] < -5)).toBe(true)
  expect(long.length).toBeCloseTo(eye.length + 40)
  expect(long.stitches).toEqual(eye.stitches!.map((x) => x + 40))
  expect(Math.min(...withReach('sewn-loop', 8)!.path.map((p) => p[0]))).toBeCloseTo(-8, 1)
  const sling: Item = { id: 'a', type: 'rope', nodes: [{ x: 0, y: 0 }, { x: 200, y: 0 }], color: '#f0932b', weight: 'tape', start: 'sewn-loop', end: 'bowline', label: '' }
  expect(ropePorts(sling, [sling]).map((p) => p.id)).toEqual(['end-tail'])
})

it('ties a figure-eight by default, but not in a hand, a clamp or around a sheave', () => {
  expect(defaultEnd({ id: 'eye', r: 0 })).toBe('eight-loop')
  for (const p of [undefined, { id: 'hand', r: 0 }, { id: 'rope', r: 0 }, { id: 'wheel', r: 14 }]) expect(defaultEnd(p)).toBe('none')
})

describe('loops of knots', () => {
  const kinds = ['eight-loop', 'eight-loop-marked', 'bowline', 'overhand-loop', 'slip-loop', 'butterfly', 'bowline-bight', 'eight-bend-loop', 'double-eight-loops', 'eight-three-loops', 'load-sharing-knot', 'munter-tied-off', 'munter-mule-overhand']
  const reachOf = (path: Path, at: { x: number; y: number }) => Math.min(...path.map((q) => Math.hypot(q[0] - at.x, q[1] - at.y)))
  it.each(kinds)('%s: each loop gets longer and turns, and the knot stays the same knot', (kind) => {
    const base = withLoops(kind, undefined)!
    expect(base.loops.length).toBeGreaterThan(0)
    for (const loop of base.loops) {
      const long = loopOfLength(kind, loop.id, undefined, 3)
      expect(loopLength(kind, loop.id, long)).toBeCloseTo(3)
      const t = withLoops(kind, { [loop.id]: long })!
      // The strand still lies round the bar as it did.
      loop.turns.forEach((q, n) => expect(reachOf(t.strands[q.strand], long)).toBeCloseTo(reachOf(base.strands[q.strand], loop.at), n ? -1 : 0))
      t.strands.forEach((s, n) => {
        expect([s[0], s.at(-1)]).toEqual([base.strands[n][0], base.strands[n].at(-1)])
        expect(determinant(s)).toBe(determinant(base.strands[n]))
      })
      expect(t.behind).toHaveLength(base.behind.length)
      // Turned to one side it lies over whatever it crosses, so the knot is still the same.
      const side = withLoops(kind, { [loop.id]: { x: long.x + 60, y: long.y } })!
      side.strands.forEach((s, n) => expect(determinant(s)).toBe(determinant(base.strands[n])))
    }
  })
  it('keeps a loop from closing or becoming endless', () => {
    const [loop] = loopsOf('butterfly')
    expect(loopLength('butterfly', 'eye', loopAt('butterfly', 'eye', { x: 0, y: -6 }))).toBeGreaterThanOrEqual(0.59)
    expect(loopLength('butterfly', 'eye', loopAt('butterfly', 'eye', { x: 0, y: -9000 }))).toBeCloseTo(12)
    expect(loopAt('butterfly', 'eye', loop.at)).toEqual(loop.at)
    expect(loopsOf('clove-hitch')).toEqual([])
  })
  it('a longer loop at a rope end moves the knot down the rope', () => {
    const long = withReach('eight-loop', null, 40)!, usual = KNOTS['eight-loop']!
    expect(long.length).toBeCloseTo(usual.length + 40)
    expect(determinant(halves(long.path)[0])).toBe(5)
    expect(Math.min(...long.path.map((q) => q[0]))).toBeCloseTo(Math.min(...usual.path.map((q) => q[0])))
    expect(withReach('eight-stopper', null, 40)).toBe(KNOTS['eight-stopper'])
  })
})
