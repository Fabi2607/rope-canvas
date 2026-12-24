import { asRope, ropeProductOf, ropeProducts } from '../model/products'
import type { Rope } from '../model/types'
import { ROPE_KINDS, usualStretch } from '../simulation/network'
import { editItem } from './store'

/** What a rope is: a usual kind, or a real rope from a content pack. The same choice while drawing and in the simulation. */
export function RopeKind({ r }: { r: Rope }) {
  const product = ropeProductOf(r), stretch = r.load?.stretch ?? usualStretch(r), kind = ROPE_KINDS.find((k) => k.stretch === stretch && !k.dynamic === !r.load?.dynamic)
  const choose = (v: string) => {
    const k = ROPE_KINDS.find((x) => x.name === v), plain = asRope(r)
    if (k) editItem<Rope>(r.id, { ...plain, ...(k.weight && { weight: k.weight }), load: { ...plain.load, stretch: k.stretch, ...(k.dynamic && { dynamic: true }) } }, `load stretch ${r.id}`)
    else if (v) editItem<Rope>(r.id, asRope(r, v), `load stretch ${r.id}`)
  }
  return (
    <label className="field"><span>Kind of rope</span>
      <select value={product?.id ?? kind?.name ?? ''} onChange={(e) => choose(e.target.value)}>
        {!product && !kind && <option value="">Own value</option>}
        {ROPE_KINDS.filter((k) => !k.old || k === kind).map((k) => <option key={k.name} value={k.name}>{k.name}</option>)}
        {[...new Set(ropeProducts().map((p) => p.brand))].map((b) => <optgroup key={b} label={b}>{ropeProducts().filter((p) => p.brand === b).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}
      </select>
    </label>
  )
}
