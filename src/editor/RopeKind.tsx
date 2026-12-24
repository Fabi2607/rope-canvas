import { asRope, ropeProductOf, ropeProducts } from '../model/products'
import type { Rope } from '../model/types'
import { STRETCH, usualStretch } from '../simulation/network'
import { editItem } from './store'

const KINDS: { name: string; stretch: number; dynamic?: true }[] = [
  { name: 'Semi-static, nylon', stretch: STRETCH.rope }, { name: 'Low stretch, polyester sheath', stretch: STRETCH.low }, { name: 'Dynamic', stretch: STRETCH.dynamic, dynamic: true },
  { name: 'Accessory cord', stretch: STRETCH.cord }, { name: 'Webbing, nylon', stretch: STRETCH.tape }, { name: 'Very low stretch (Dyneema)', stretch: 0.3 },
]

/** What a rope is: a usual kind, or a real rope from a content pack. The same choice while drawing and in the simulation. */
export function RopeKind({ r }: { r: Rope }) {
  const product = ropeProductOf(r), stretch = r.load?.stretch ?? usualStretch(r), kind = KINDS.find((k) => k.stretch === stretch && !k.dynamic === !r.load?.dynamic)
  const choose = (v: string) => {
    const k = KINDS.find((x) => x.name === v), plain = asRope(r)
    if (k) editItem<Rope>(r.id, { ...plain, load: { ...plain.load, stretch: k.stretch, ...(k.dynamic && { dynamic: true }) } }, `load stretch ${r.id}`)
    else if (v) editItem<Rope>(r.id, asRope(r, v), `load stretch ${r.id}`)
  }
  return (
    <label className="field"><span>Kind of rope</span>
      <select value={product?.id ?? kind?.name ?? ''} onChange={(e) => choose(e.target.value)}>
        {!product && !kind && <option value="">Own value</option>}
        {KINDS.map((k) => <option key={k.name} value={k.name}>{k.name}</option>)}
        {[...new Set(ropeProducts().map((p) => p.brand))].map((b) => <optgroup key={b} label={b}>{ropeProducts().filter((p) => p.brand === b).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}
      </select>
    </label>
  )
}
