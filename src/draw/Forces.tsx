import { textWidth, unit, type Box } from '../model/geometry'
import type { Lang, Vec } from '../model/types'
import { LEAST, type Loads } from '../simulation/loads'

export const kN = (f: number, lang: Lang = 'en') => {
  const n = f < 0.995 ? f.toFixed(2) : f < 9.95 ? f.toFixed(1) : String(Math.round(f))
  return `${lang === 'de' ? n.replace('.', ',') : n} kN`
}
/** An end of a rope that is held by hand. */
const END: Record<Lang, string> = { en: 'End', de: 'Ende' }

interface Tag { key: string; at: Vec; text: string; line: boolean }
const H = 18
/** Moves labels off each other, in screen pixels: each goes to the nearest free place. */
function spread(tags: (Tag & { w: number })[]): (Tag & { w: number })[] {
  const out: (Tag & { w: number })[] = []
  for (const t of tags) {
    const free = (p: Vec) => out.every((o) => Math.abs(o.at.x - p.x) >= (o.w + t.w) / 2 + 3 || Math.abs(o.at.y - p.y) >= H + 3)
    const places = Array.from({ length: 13 }, (_, r) => (r ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: t.at.x + Math.cos((k * Math.PI) / 4) * r * 12, y: t.at.y + Math.sin((k * Math.PI) / 4) * r * 12 })) : [t.at])).flat()
    out.push({ ...t, at: places.find(free) ?? t.at })
  }
  return out
}

type Marks = ReturnType<typeof marksOf>
/**
 * Arrows for the pull on everything firm, and the tension of each stretch of rope, in screen pixels of the size `px`.
 * They lie where the system hangs under load, or with `drawn` where it is drawn.
 */
export function marksOf(loads: Loads, px: number, drawn = false, lang: Lang = 'en') {
  if (!loads.settled) return { arrows: [], tags: [] }
  const arrows = loads.reactions.map((r) => {
    const at = drawn ? r.drawn : r.at
    const f = Math.hypot(r.force.x, r.force.y), d = unit(r.force), l = 34 + 30 * Math.min(1, f / 6), side = { x: -d.y, y: d.x }
    // Beside the point, so that the arrow does not cover what hangs there.
    const from = { x: at.x / px + side.x * 26, y: at.y / px + side.y * 26 }, tip = { x: from.x + d.x * l, y: from.y + d.y * l }
    return { r, f, d, side, from, tip }
  })
  const tags = spread([
    ...arrows.map(({ r, f, from, d }, i): Tag => { const text = `${r.kind === 'end' ? `${END[lang]} ` : ''}${kN(f, lang)}`, back = Math.min((textWidth(text, 12) / 2 + 7) / Math.max(Math.abs(d.x), 1e-6), H / 2 / Math.max(Math.abs(d.y), 1e-6)) + 5; return { key: `r${i}`, at: { x: from.x - d.x * back, y: from.y - d.y * back }, text, line: false } }),
    ...loads.runs.flatMap((r) => r.parts).filter((p) => p.tension > LEAST).map((p, i): Tag => {
      // On a short stretch the label goes beside it, so that it does not cover what is tied there.
      const at = drawn ? p.drawn : p.at, text = kN(p.tension, lang), short = p.length < 70 * px
      return { key: `t${i}`, at: { x: at.x / px + (short ? textWidth(text, 12) / 2 + 32 : 0), y: at.y / px }, text, line: true }
    }),
  ].map((t) => ({ ...t, w: textWidth(t.text, 12) + 14 })))
  return { arrows, tags }
}

/** The room that forces take in the drawing. */
export function forcesBox({ arrows, tags }: Marks, px: number): Box | null {
  const x = [...arrows.flatMap((a) => [a.from.x, a.tip.x]), ...tags.flatMap((t) => [t.at.x - t.w / 2, t.at.x + t.w / 2])], y = [...arrows.flatMap((a) => [a.from.y, a.tip.y]), ...tags.flatMap((t) => [t.at.y - H / 2, t.at.y + H / 2])]
  if (!x.length) return null
  const PAD = 10, [x0, y0] = [Math.min(...x) - PAD, Math.min(...y) - PAD]
  return { x: x0 * px, y: y0 * px, w: (Math.max(...x) + PAD - x0) * px, h: (Math.max(...y) + PAD - y0) * px }
}

/** The forces, drawn over a figure or the canvas. */
export function Forces({ loads, px, drawn, lang }: { loads: Loads; px: number; drawn?: boolean; lang?: Lang }) {
  const { arrows, tags } = marksOf(loads, px, drawn, lang)
  return (
    <g className="forces" pointerEvents="none" transform={`scale(${px})`}>
      {arrows.map(({ from, tip, d, side }, i) => (
        <g key={i} className="pull"><path strokeWidth={3.5} d={`M${from.x} ${from.y}L${tip.x} ${tip.y}M${tip.x - d.x * 9 + side.x * 7} ${tip.y - d.y * 9 + side.y * 7}L${tip.x} ${tip.y}L${tip.x - d.x * 9 - side.x * 7} ${tip.y - d.y * 9 - side.y * 7}`} /></g>
      ))}
      {tags.map((t) => (
        <g key={t.key} className={`tag ${t.line ? 'line' : ''}`} transform={`translate(${t.at.x} ${t.at.y})`}>
          <rect x={-t.w / 2} y={-H / 2} width={t.w} height={H} rx={4} strokeWidth={1.2} /><text fontSize={12} dy={4.2} textAnchor="middle">{t.text}</text>
        </g>
      ))}
    </g>
  )
}
