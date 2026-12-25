import { useMemo } from 'react'
import { gearType } from '../model/catalog'
import { USUAL_FORCES, type ForceKind } from '../model/forces'
import { gearBox, textWidth, unit, type Box } from '../model/geometry'
import type { Gear, Lang, Vec } from '../model/types'
import { LEAST, type Loads } from '../simulation/loads'
import { H, placer, type Line, type Spot } from './labels'

export const kN = (f: number, lang: Lang = 'en') => {
  const n = f < 0.995 ? f.toFixed(2) : f < 9.95 ? f.toFixed(1) : String(Math.round(f))
  return `${lang === 'de' ? n.replace('.', ',') : n} kN`
}
/** An acceleration, in m/s². */
export const speedUp = (a: number, lang: Lang = 'en') => `${lang === 'de' ? a.toFixed(1).replace('.', ',') : a.toFixed(1)} m/s²`
/** An end of a rope that is held by hand. */
const END: Record<Lang, string> = { en: 'End', de: 'Ende' }

interface Tag { key: string; at: Vec; w: number; text: string; line: boolean; /** On gear: the force that goes through it. */ gear?: boolean; to?: Vec }
const wide = (text: string) => textWidth(text, 12) + 14
/** How far the middle of a label lies from a line in direction `d` that it stands beside or behind. */
const reach = (w: number, d: Vec) => Math.min(w / 2 / Math.max(Math.abs(d.x), 1e-6), H / 2 / Math.max(Math.abs(d.y), 1e-6))

/** How far it has to stand to the side of a line that goes on, so that no corner touches it. */
const clear = (w: number, side: Vec) => (Math.abs(side.x) * w + Math.abs(side.y) * H) / 2

/** Where an arrow of length `l` that pulls at a point may stand: to either side of it, with its label behind it, beside it or before it. */
function besides(at: Vec, d: Vec, l: number, w: number, near: number): (Spot & { from: Vec; tip: Vec })[] {
  return [1, -1].flatMap((s) => [near, near + 22, near + 50].flatMap((far, k) => {
    const side = { x: -d.y * s, y: d.x * s }, from = { x: at.x + side.x * far, y: at.y + side.y * far }, on = (t: number, out = 0) => ({ x: from.x + d.x * t + side.x * out, y: from.y + d.y * t + side.y * out }), out = 14 + clear(w, side)
    const labels = [on(-reach(w, d) - 5), on(l / 2, out), on(0, out), on(l, out), on(l + reach(w, d) + 7)]
    return labels.map((p, n) => ({ from, tip: on(l), arrow: [from, on(l)] as [Vec, Vec], label: { at: p, w }, cost: (s < 0 ? 0.2 : 0) + k * 0.7 + [0, 0.1, 0.3, 0.3, 0.8][n] }))
  }))
}
/** Where the label of a stretch of rope may stand: along it, and beside it. */
function onRope(a: Vec, b: Vec, w: number): Spot[] {
  const l = Math.hypot(b.x - a.x, b.y - a.y), d = l > 1e-6 ? { x: (b.x - a.x) / l, y: (b.y - a.y) / l } : { x: 0, y: 1 }, n = { x: -d.y, y: d.x }, beside = reach(w, n) + 6
  return [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9].flatMap((t) => [0, beside, -beside, beside + 24, -beside - 24, beside + 60, -beside - 60].map((out) => ({
    ...(out && { to: { x: a.x + d.x * l * t, y: a.y + d.y * l * t } }),
    label: { at: { x: a.x + d.x * l * t + n.x * out, y: a.y + d.y * l * t + n.y * out }, w }, cost: Math.abs(t - 0.5) * 1.5 + (out ? 0.8 + (Math.abs(out) - beside) / 20 : 0),
  })))
}

/** Where the label of a piece of gear may stand: round it, and further off, where a line leads to it. */
function byGear(box: Box, w: number): Spot[] {
  const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
  return [7, 26, 50, 84].flatMap((far, k) => [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]].map(([x, y], n) => ({
    to: c, label: { at: { x: c.x + x * (box.w / 2 + w / 2 + far), y: c.y + y * (box.h / 2 + H / 2 + far) }, w }, cost: k * 0.9 + n * 0.1,
  })))
}

/** The gear whose force is written on it: what goes through it. On what stands firm, arrows show the pull. */
export function throughOf(loads: Loads, shows: readonly ForceKind[] = USUAL_FORCES): { gear: Gear; force: number }[] {
  if (!loads.settled) return []
  const firm = new Set(loads.reactions.map((r) => r.id))
  return loads.items.flatMap((i) => {
    if (i.type !== 'gear' || i.ghost || firm.has(i.id)) return []
    const force = loads.through.get(i.id) ?? 0, category = gearType(i.kind)?.category
    return force > LEAST && (i.load?.label ?? (category !== 'People & loads' && shows.includes(category === 'Connectors' ? 'connectors' : 'devices'))) ? [{ gear: i, force }] : []
  })
}

type Marks = ReturnType<typeof marksOf>
/**
 * Arrows for the pull on everything firm, wide ones for what would set a load moving, and the tension of each stretch of rope
 * and the force through gear, as far as `shows` and the items themselves ask for them, in screen pixels of the size `px`.
 * They lie where the system hangs under load, or with `drawn` where it is drawn.
 */
export function marksOf(loads: Loads, px: number, drawn = false, lang: Lang = 'en', shows: readonly ForceKind[] = USUAL_FORCES) {
  if (!loads.settled) return { arrows: [], tags: [], moves: [] }
  const toPx = (p: Vec) => ({ x: p.x / px, y: p.y / px }), tags: Tag[] = []
  const lines = loads.runs.map((r): Line => ({ rope: r.rope, points: (drawn ? r.drawn : r.line).map(toPx) }))
  const place = placer((drawn ? loads.drawn : loads.items).filter((i) => !i.ghost), lines, px)
  const arrow = (key: string, at: Vec, force: Vec, l: number, text: string, near: number) => {
    const d = unit(force), w = wide(text), spots = besides(toPx(at), d, l, w, near), { from, tip, label } = place(spots) as (typeof spots)[number]
    tags.push({ key, at: label.at, w, text, line: false })
    return { from, tip, d, side: { x: -d.y, y: d.x }, l }
  }
  const size = (v: Vec) => Math.hypot(v.x, v.y)
  const own = new Map((drawn ? loads.drawn : loads.items).map((i) => [i.id, i]))
  /** Whether an item is written on, or else its kind. */
  const asked = (id: string, kind: ForceKind) => { const i = own.get(id); return (i && 'load' in i ? i.load?.label : undefined) ?? shows.includes(kind) }
  const arrows = loads.reactions.filter((r) => (r.kind === 'gear' ? asked(r.id, 'anchors') : shows.includes('anchors'))).map((r, i) => arrow(`r${i}`, drawn ? r.drawn : r.at, r.force, 34 + 30 * Math.min(1, size(r.force) / 6), `${r.kind === 'end' ? `${END[lang]} ` : ''}${kN(size(r.force), lang)}`, 26))
  const moves = loads.moving.map((m, i) => arrow(`m${i}`, drawn ? m.drawn : m.at, m.force, 38 + 30 * Math.min(1, m.acceleration / 9.81), `${kN(size(m.force), lang)}, ${speedUp(m.acceleration, lang)}`, 46))
  // Short stretches first: they have the least choice.
  loads.runs.flatMap((r, i) => (asked(r.rope, 'ropes') ? r.parts : []).filter((p) => p.tension > LEAST).map((p) => ({ rope: r.rope, p, a: lines[i].points[p.from], b: lines[i].points[p.from + 1], key: `t${i}-${p.from}` })))
    .sort((x, y) => x.p.length - y.p.length)
    .forEach(({ rope, p, a, b, key }) => { const text = kN(p.tension, lang), w = wide(text); const { label, to } = place(onRope(a, b, w), rope); tags.push({ key, at: label.at, w, text, line: true, to }) })
  // Gear last: its labels may stand anywhere round it.
  for (const { gear, force } of throughOf(loads, shows)) {
    const b = gearBox((own.get(gear.id) as Gear | undefined) ?? gear), text = kN(force, lang), w = wide(text)
    const { label, to } = place(byGear({ x: b.x / px, y: b.y / px, w: b.w / px, h: b.h / px }, w))
    tags.push({ key: `g${gear.id}`, at: label.at, w, text, line: false, gear: true, to })
  }
  return { arrows, tags, moves }
}

/** The room that forces take in the drawing. */
export function forcesBox({ arrows, tags, moves }: Marks, px: number): Box | null {
  const x = [...[...arrows, ...moves].flatMap((a) => [a.from.x, a.tip.x]), ...tags.flatMap((t) => [t.at.x - t.w / 2, t.at.x + t.w / 2])], y = [...[...arrows, ...moves].flatMap((a) => [a.from.y, a.tip.y]), ...tags.flatMap((t) => [t.at.y - H / 2, t.at.y + H / 2])]
  if (!x.length) return null
  const PAD = 10, [x0, y0] = [Math.min(...x) - PAD, Math.min(...y) - PAD]
  return { x: x0 * px, y: y0 * px, w: (Math.max(...x) + PAD - x0) * px, h: (Math.max(...y) + PAD - y0) * px }
}

/** The forces, drawn over a figure or the canvas. */
export function Forces({ loads, px, drawn, lang, shows }: { loads: Loads; px: number; drawn?: boolean; lang?: Lang; shows?: readonly ForceKind[] }) {
  const { arrows, tags, moves } = useMemo(() => marksOf(loads, px, drawn, lang, shows), [loads, px, drawn, lang, shows])
  return (
    <g className="forces" pointerEvents="none" transform={`scale(${px})`}>
      {arrows.map(({ from, tip, d, side }, i) => (
        <g key={i} className="pull"><path strokeWidth={3.5} d={`M${from.x} ${from.y}L${tip.x} ${tip.y}M${tip.x - d.x * 9 + side.x * 7} ${tip.y - d.y * 9 + side.y * 7}L${tip.x} ${tip.y}L${tip.x - d.x * 9 - side.x * 7} ${tip.y - d.y * 9 - side.y * 7}`} /></g>
      ))}
      {moves.map(({ from, d, side, l }, i) => {
        const p = (along: number, across: number) => `${from.x + d.x * along + side.x * across} ${from.y + d.y * along + side.y * across}`
        return <path key={i} className="moves" strokeWidth={2} d={`M${p(0, -5)}L${p(l - 16, -5)}L${p(l - 16, -12)}L${p(l, 0)}L${p(l - 16, 12)}L${p(l - 16, 5)}L${p(0, 5)}Z`} />
      })}
      {tags.map((t) => t.to && <path key={`${t.key} to`} className="lead" strokeWidth={1.2} d={`M${t.at.x} ${t.at.y}L${t.to.x} ${t.to.y}m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0`} />)}
      {tags.map((t) => (
        <g key={t.key} className={`tag ${t.line ? 'line' : t.gear ? 'through' : ''}`} transform={`translate(${t.at.x} ${t.at.y})`}>
          <rect x={-t.w / 2} y={-H / 2} width={t.w} height={H} rx={4} strokeWidth={1.2} /><text fontSize={12} dy={4.2} textAnchor="middle">{t.text}</text>
        </g>
      ))}
    </g>
  )
}
