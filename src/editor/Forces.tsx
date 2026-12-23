import { textWidth, unit } from '../model/geometry'
import type { Vec } from '../model/types'
import { LEAST, type Loads } from '../simulation/loads'

export const kN = (f: number) => `${f < 0.995 ? f.toFixed(2) : f < 9.95 ? f.toFixed(1) : Math.round(f)} kN`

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

/** Arrows for the pull on everything firm, and the tension of each stretch of rope. `px` is a screen pixel. */
export function Forces({ loads, px }: { loads: Loads; px: number }) {
  if (!loads.settled) return null
  const arrows = loads.reactions.map((r) => {
    const f = Math.hypot(r.force.x, r.force.y), d = unit(r.force), l = 34 + 30 * Math.min(1, f / 6), side = { x: -d.y, y: d.x }
    // Beside the point, so that the arrow does not cover what hangs there.
    const from = { x: r.at.x / px + side.x * 26, y: r.at.y / px + side.y * 26 }, tip = { x: from.x + d.x * l, y: from.y + d.y * l }
    return { r, f, d, side, from, tip }
  })
  const tags = spread([
    ...arrows.map(({ r, f, from, d }, i): Tag => { const text = `${r.kind === 'end' ? 'End ' : ''}${kN(f)}`, back = Math.min((textWidth(text, 12) / 2 + 7) / Math.max(Math.abs(d.x), 1e-6), H / 2 / Math.max(Math.abs(d.y), 1e-6)) + 5; return { key: `r${i}`, at: { x: from.x - d.x * back, y: from.y - d.y * back }, text, line: false } }),
    ...loads.runs.filter((r) => r.tension > LEAST).map((r, i): Tag => {
      // On a short stretch the label goes beside it, so that it does not cover what is tied there.
      const text = kN(r.tension), short = r.line.slice(1).every((b, k) => Math.hypot(b.x - r.line[k].x, b.y - r.line[k].y) < 70 * px)
      return { key: `t${i}`, at: { x: r.at.x / px + (short ? textWidth(text, 12) / 2 + 32 : 0), y: r.at.y / px }, text, line: true }
    }),
  ].map((t) => ({ ...t, w: textWidth(t.text, 12) + 14 })))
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
