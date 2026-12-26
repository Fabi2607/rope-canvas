import { renderToStaticMarkup } from 'react-dom/server'
import { Scene } from '../draw/Scene'
import { itemsBox, type Box } from '../model/geometry'
import { layerOf } from '../model/ops'
import type { Design, Step } from '../model/types'

const PAD = 16
const EMPTY: Box = { x: 0, y: 0, w: 400, h: 300 }

const visible = (d: Pick<Design, 'layers'>, s: Step) => s.items.filter((i) => d.layers[layerOf(i)].visible)
const padded = (b: Box | null): Box => (b ? { x: b.x - PAD, y: b.y - PAD, w: b.w + 2 * PAD, h: b.h + 2 * PAD } : EMPTY)

export const stepBox = (d: Pick<Design, 'layers'>, s: Step): Box => padded(itemsBox(visible(d, s), s.items))

export const viewBox = (b: Box) => [b.x, b.y, b.w, b.h].map((n) => Math.round(n * 10) / 10).join(' ')

/** A self-contained SVG file of one step. */
export function stepSvg(d: Pick<Design, 'title' | 'layers'>, s: Step): string {
  const b = stepBox(d, s)
  const name = [d.title, s.title].filter(Boolean).join(' – ')
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + renderToStaticMarkup(
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox(b)} width={Math.round(b.w)} height={Math.round(b.h)}>
      <title>{name}</title>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#fff" />
      <Scene items={s.items} layers={d.layers} />
    </svg>,
  )
}
