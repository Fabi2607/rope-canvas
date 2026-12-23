import type { Vec } from '../model/types'
import { dist } from '../model/geometry'
import type { Network, Run } from './network'
import { placeAt, settle, type Rest } from './solve'

/**
 * Loads that hang on both sides of a pulley, with nobody on the rope: a counterweight. Nothing brings such a system to
 * rest where it is drawn, as the heavier side goes on to the end. So the rope is locked at the pulley first. If a little
 * rope let through there makes no difference to what pulls on both sides, the loads run freely along that path.
 */

/** So much rope is let through, in the lengths of the drawing. */
const BIT = 1
/** What comes to rest by itself within this way is left to do so, such as a sling that finds its middle. */
export const NEAR = 60

export interface Lock { run: number; pass: number }
/** A way for loads to run, with the states a little rope to either side of the one drawn. */
export interface Swing { lock: Lock; at: Rest; more: Rest; less: Rest }

/** The same system, with ropes held where they pass something. Bodies and joints keep their numbers. */
function locked(net: Network, locks: Lock[]) {
  const runs: Run[] = [], first = new Map<number, number>()
  net.runs.forEach((r, i) => {
    const l = locks.find((x) => x.run === i)
    if (!l) { runs.push(r); return }
    first.set(i, runs.length)
    const k = l.pass + 1, sum = (p: number[]) => p.reduce((a, b) => a + b, 0)
    const [a, b] = [r.parts.slice(0, k), r.parts.slice(k)]
    runs.push({ ...r, places: r.places.slice(0, k + 1), parts: a, length: sum(a), passes: r.passes.slice(0, l.pass) }, { ...r, places: r.places.slice(k), parts: b, length: sum(b), passes: r.passes.slice(k) })
  })
  return { net: { ...net, runs }, first }
}

export function swingsOf(net: Network, limit: number): Swing[] {
  const free = (i: number, last: boolean) => { const b = net.runs[i].places.at(last ? -1 : 0)!.body; return b !== undefined && !net.bodies[b].fixed }
  const open = net.runs.flatMap((r, i) => (r.passes.length && (free(i, false) || free(i, true)) && !net.hands.some((h) => h.run === i) ? [i] : []))
  if (!open.length) return []
  const all = open.map((run): Lock => ({ run, pass: 0 }))
  return open.flatMap((run) => {
    for (let pass = 0; pass < net.runs[run].passes.length; pass++) {
      const { net: held, first } = locked(net, all.map((l) => (l.run === run ? { run, pass } : l))), k = first.get(run)!
      if (held.runs[k].length < 5 || held.runs[k + 1].length < 5) continue
      const at = settle(held, limit)
      if (!at.settled) continue
      const [a, b] = [held.runs[k].length, held.runs[k + 1].length], shift = (d: number) => settle(held, limit, { lengths: new Map([[k, a - d], [k + 1, b + d]]) }, at)
      const over = (r: Rest) => r.tension[k].at(-1)! - r.tension[k + 1][0], most = Math.max(at.tension[k].at(-1)!, at.tension[k + 1][0])
      // A side that carries nothing is slack, and no load on the other could run against it.
      if (Math.min(at.tension[k].at(-1)!, at.tension[k + 1][0]) < 0.005) continue
      const more = shift(BIT), less = shift(-BIT)
      if (!more.settled || !less.settled) continue
      const firm = (over(more) - over(less)) / (2 * BIT)
      if (firm * NEAR <= Math.abs(over(at)) + 0.02 * most) return [{ lock: { run, pass }, at, more, less }]
    }
    return []
  })
}

/** Where all places of all ropes are. */
export const linesAt = (net: Network, rest: Pick<Rest, 'moves'>): Vec[][] => net.runs.map((r) => r.places.map((p) => placeAt(net, rest, p)))
export const longOf = (line: Vec[]): number => line.slice(1).reduce((l, b, k) => l + dist(line[k], b), 0)
