import { ARROW_LABEL_SIZE, arrowLabelAt, captionBox, gearBox, itemBox, textWidth, type Box } from '../model/geometry'
import type { Item, Vec } from '../model/types'

/**
 * Finds places for the marks of forces, in screen pixels. Every mark has a few places it may go, the best first, and takes
 * the one that hides least: other marks hardly ever, then words, then other ropes and gear.
 */

export const H = 18
export interface Label { at: Vec; w: number }
/** A place for a mark: its label, and the line of its arrow. `cost` is what it takes to leave the best place. */
export interface Spot { label: Label; arrow?: [Vec, Vec]; /** What a label that stands off belongs to: a thin line leads there. */ to?: Vec; cost: number }
/** A rope that a label may lie on, or should not. */
export interface Line { rope: string; points: Vec[] }

const boxOf = ({ at, w }: Label): Box => ({ x: at.x - w / 2, y: at.y - H / 2, w, h: H })
/** How much of `a` lies in `b`, from 0 to 1. */
const share = (a: Box, b: Box): number => (Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))) / (a.w * a.h)
/** How much of a line lies in a box, from 0 to 1. */
function inside([a, b]: readonly [Vec, Vec], box: Box, pad = 0): number {
  let from = 0, to = 1
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, box.x - pad, box.x + box.w + pad], [a.y, b.y - a.y, box.y - pad, box.y + box.h + pad]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return 0; continue }
    const [s, e] = [(lo - p) / d, (hi - p) / d].sort((x, y) => x - y)
    from = Math.max(from, s); to = Math.min(to, e)
  }
  return Math.max(0, to - from)
}
const grown = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by })

export function placer(items: Item[], ropes: Line[], px: number) {
  const scaled = (b: Box): Box => ({ x: b.x / px, y: b.y / px, w: b.w / px, h: b.h / px })
  const gear: Box[] = [], words: Box[] = [], signs: [Vec, Vec][] = []
  for (const i of items) {
    if (i.type === 'gear') {
      gear.push(scaled(gearBox(i)))
      const caption = captionBox(i)
      if (caption) words.push(scaled(caption))
    } else if (i.type === 'text') words.push(scaled(itemBox(i, items)!))
    else if (i.type === 'arrow') {
      signs.push([{ x: i.a.x / px, y: i.a.y / px }, { x: i.b.x / px, y: i.b.y / px }])
      if (i.label) { const at = arrowLabelAt(i), w = textWidth(i.label, ARROW_LABEL_SIZE); words.push(scaled({ x: at.x - w / 2, y: at.y - ARROW_LABEL_SIZE / 2, w, h: ARROW_LABEL_SIZE })) }
    }
  }
  const labels: Box[] = [], arrows: [Vec, Vec][] = []
  const hides = ({ label, arrow, cost }: Spot, rope?: string): number => {
    const box = boxOf(label), room = grown(box, 3)
    let c = cost
    for (const l of labels) { if (share(room, l) > 0) c += 30 + 30 * share(box, l); if (arrow && inside(arrow, l, 4)) c += 15 + 15 * inside(arrow, l, 4) }
    for (const a of arrows) {
      if (inside(a, box, 5)) c += 15 + 15 * inside(a, box, 5)
      // Arrows side by side, or across each other, are hard to tell apart.
      if (arrow) for (const t of [0, 0.5, 1]) { const p = { x: arrow[0].x + t * (arrow[1].x - arrow[0].x), y: arrow[0].y + t * (arrow[1].y - arrow[0].y) }; if (inside([p, p], { x: Math.min(a[0].x, a[1].x), y: Math.min(a[0].y, a[1].y), w: Math.abs(a[0].x - a[1].x), h: Math.abs(a[0].y - a[1].y) }, 12)) c += 5 }
    }
    for (const w of words) { if (share(room, w) > 0) c += 5 + 5 * share(box, w); if (arrow) c += 5 * inside(arrow, w) }
    for (const s of signs) if (inside(s, room)) c += 4 + 4 * inside(s, room)
    for (const g of gear) { c += 3 * share(box, g); if (arrow) c += 2 * inside(arrow, g) }
    for (const r of ropes) if (r.rope !== rope) for (let k = 1; k < r.points.length; k++) if (inside([r.points[k - 1], r.points[k]], box, 1)) { c += 2; break }
    return c
  }
  /** Takes the best of these places. `rope` is the one that the mark belongs to, and may lie on. */
  return (spots: Spot[], rope?: string): Spot => {
    let best = spots[0], least = Infinity
    for (const s of spots) {
      if (s.cost >= least) continue
      const c = hides(s, rope)
      if (c < least) { least = c; best = s }
    }
    labels.push(boxOf(best.label))
    if (best.arrow) arrows.push(best.arrow)
    return best
  }
}
