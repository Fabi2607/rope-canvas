import { memo, useMemo, useState } from 'react'
import { ART } from '../draw/symbols'
import { productArt } from '../draw/products'
import { CATEGORIES, type Discipline } from '../model/catalog'
import { ROPE_COLORS, newGear } from '../model/ops'
import { brands, choiceOf, library, type Choice } from '../model/products'
import { usePacks } from '../packs/content'
import { DRAG_TYPE } from './Canvas'
import { addItem, set, setTool, useStore } from './store'
import { viewCenter } from './view'

const Picture = memo(function Picture({ c }: { c: Choice }) {
  const [l, top, r, b] = (c.product ?? c.type).box
  const art = c.product ? productArt(c.product.id) : ART[c.type.kind]
  // Small hardware keeps a common scale; only large symbols are shrunk to fit.
  const size = Math.max(62, r - l, b - top) + 4
  return (
    <svg color={ROPE_COLORS[0].value} viewBox={`${(l + r - size) / 2} ${(top + b - size) / 2} ${size} ${size}`} aria-hidden="true">
      {art?.back}{art?.front}
      {c.key === 'number' && <text y={5.5} fontSize={15} fontWeight={700} textAnchor="middle" fill="#fff">1</text>}
    </svg>
  )
})

export function Library() {
  const { tool, placing } = useStore()
  const [query, setQuery] = useState('')
  const [discipline, setDiscipline] = useState<Discipline | 'all'>('all')
  const [chosen, setBrand] = useState('')
  // The pack with these products may have been removed or turned off since.
  const brand = brands().includes(chosen) ? chosen : ''
  const packs = usePacks()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the products come from the packs
  const found = useMemo(() => library(query, discipline, brand), [query, discipline, brand, packs])
  return (
    <aside className="library" aria-label="Symbol library">
      <div className="library-top">
        <input type="search" placeholder="Find a symbol" aria-label="Find a symbol" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="segments" role="group" aria-label="Symbol set">
          {(['all', 'mountain', 'cave'] as const).map((d) => <button key={d} aria-pressed={discipline === d} onClick={() => setDiscipline(d)}>{d === 'all' ? 'All' : d === 'cave' ? 'Cave' : 'Mountain'}</button>)}
        </div>
        {/* A build may come without products. */}
        {brands().length > 0 && <select aria-label="Version" value={brand} onChange={(e) => setBrand(e.target.value)}>
          <option value="">Generic symbols</option>
          {brands().map((b) => <option key={b} value={b}>{b} products</option>)}
        </select>}
      </div>
      <div className="library-list">
        {CATEGORIES.map((c) => {
          const here = found.filter((t) => t.type.category === c)
          return here.length > 0 && (
            <section key={c}>
              <h2>{c}</h2>
              <div className="symbols">
                {here.map((t) => {
                  const name = t.product ? `${t.product.brand} ${t.product.name}` : t.type.name
                  const armed = tool === 'place' && placing === t.key
                  return (
                  <button
                    key={t.key} className="symbol" title={name} draggable aria-pressed={armed}
                    onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, t.key); e.dataTransfer.effectAllowed = 'copy' }}
                    // Keyboard users get the symbol in the middle of the view; with a mouse or finger you then pick where it goes,
                    // so a panel over the canvas closes.
                    onClick={(e) => (e.detail === 0 ? addItem(newGear(t.type.kind, viewCenter(), { ...choiceOf(t.key), ...(t.key === 'number' ? { label: '1' } : {}) })) : (setTool(armed ? 'select' : 'place', armed ? null : t.key), set({ panel: null })))}
                  >
                    <Picture c={t} /><span>{name}</span>
                  </button>
                  )
                })}
              </div>
            </section>
          )
        })}
        {!found.length && <p className="hint">No symbol matches “{query}”.</p>}
      </div>
    </aside>
  )
}
