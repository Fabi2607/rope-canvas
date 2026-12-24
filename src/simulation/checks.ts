// Test helpers: only tests import this.
import { describe, expect, it } from 'vitest'
import type { Design, Gear, Item, Rope } from '../model/types'
import { loadsOf } from './loads'
import { momentOf, type Moment } from './moment'
import { GRAVITY, type Hand } from './network'
import { placeAt } from './solve'

/** How far the load furthest from its place has gone. */
export const drift = (was: Item[], now: Item[], ids?: string[]) => Math.max(0, ...now.map((i) => { const o = was.find((x) => x.id === i.id); return i.type === 'gear' && o?.type === 'gear' && (!ids || ids.includes(i.id)) ? Math.hypot(i.x - o.x, i.y - o.y) : 0 }))

/** Where rope passes something, its tensions differ by more than friction takes there. */
function impossible({ net, rest: { tension, moves } }: Moment): string[] {
  return net.runs.flatMap((r, i) => r.passes.flatMap((p, k) => {
    const [a, b, c] = r.places.slice(k, k + 3).map((q) => placeAt(net, { moves }, q)), u = [b.x - a.x, b.y - a.y], w = [c.x - b.x, c.y - b.y], l = Math.hypot(...u) * Math.hypot(...w) || 1
    const keeps = Math.pow(p.keeps, Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / l))) / Math.PI), [t, next] = [tension[i][k], tension[i][k + 1]], more = (x: number, y: number) => x * keeps > y * 1.02 + 0.015
    return ((!p.stops || p.lets === 1) && more(next, t)) || ((!p.stops || p.lets === -1) && more(t, next)) ? [`${p.id}: ${t} and ${next}`] : []
  }))
}
/**
 * Tries pulls on every hand in every drawing, and checks what must hold in any system: nothing goes missing from the
 * balance, no load drifts far off, and no pass takes more than its friction allows. Content packs run it on theirs too.
 */
export const checkPulls = (cases: { id: string; design: Design }[]): void => void describe('any pull, in every drawing', () => {
  const told = (items: Item[], h: Hand, pull: number) => items.map((i): Item => (i.id === h.gear ? ({ ...i, load: { ...(i as Gear).load, pull } } as Gear) : !h.gear && i.id === h.rope ? ({ ...i, load: { ...(i as Rope).load, [h.id.endsWith('start') ? 'start' : 'end']: pull } } as Rope) : i))
  it.each(cases.map((c) => [c.id, c] as const))('%s', (_, c) => {
    for (const s of c.design.steps) {
      const was = loadsOf(s.items), loads = s.items.flatMap((i) => (i.type === 'gear' && was.through.get(i.id) && /load|stretcher|rescuer/.test(i.kind) ? [i.id] : [])), { net } = momentOf(s.items)
      const hands = [...new Map(net.hands.map((h) => [h.id, h])).values()].filter((h) => was.runs[h.run].tension > 0.01)
      for (const [hand, pull] of [[null, 0], ...hands.flatMap((h) => [0, 0.5, 0.95, 1.5].map((k) => [h, k * was.runs[h.run].tension] as const))] as const) {
        const items = hand ? told(s.items, hand, pull) : s.items, l = loadsOf(items), say = hand ? `${s.title}: ${hand.id} pulls ${pull}` : s.title
        expect(l.settled, say).toBe(true)
        expect(l.falling, say).toEqual(was.falling)
        expect(drift(was.items, l.items, loads), say).toBeLessThan(90)
        expect(impossible(momentOf(items)), say).toEqual([])
        // What does not set a load moving arrives at the firm points.
        const held = l.reactions.reduce((f, r) => f + r.force.y, 0) + l.moving.filter((m) => !l.falling.includes(m.id)).reduce((f, m) => f + m.force.y, 0)
        expect(Math.abs(held - (l.mass * GRAVITY) / 1000), say).toBeLessThan(0.03)
      }
    }
  }, 60000)
})
