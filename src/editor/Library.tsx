import { memo, useState } from 'react'
import { ART } from '../draw/symbols'
import { CATEGORIES, searchCatalog, type Discipline, type GearType } from '../model/catalog'
import { newGear } from '../model/ops'
import { DRAG_TYPE } from './Canvas'
import { addItem, setTool, useStore } from './store'
import { viewCenter } from './view'

const Picture = memo(function Picture({ t }: { t: GearType }) {
  const [l, top, r, b] = t.box
  // Small hardware keeps a common scale; only large symbols are shrunk to fit.
  const size = Math.max(62, r - l, b - top) + 4
  return (
    <svg viewBox={`${(l + r - size) / 2} ${(top + b - size) / 2} ${size} ${size}`} aria-hidden="true">
      {ART[t.kind]?.back}{ART[t.kind]?.front}
      {t.kind === 'number' && <text y={5.5} fontSize={15} fontWeight={700} textAnchor="middle" fill="#fff">1</text>}
    </svg>
  )
})

export function Library() {
  const { tool, placing } = useStore()
  const [query, setQuery] = useState('')
  const [discipline, setDiscipline] = useState<Discipline | 'all'>('all')
  const found = searchCatalog(query, discipline)
  return (
    <aside className="library" aria-label="Symbol library">
      <div className="library-top">
        <input type="search" placeholder="Find a symbol" aria-label="Find a symbol" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="segments" role="group" aria-label="Symbol set">
          {(['all', 'mountain', 'cave'] as const).map((d) => <button key={d} aria-pressed={discipline === d} onClick={() => setDiscipline(d)}>{d === 'all' ? 'All' : d === 'cave' ? 'Cave' : 'Mountain'}</button>)}
        </div>
      </div>
      <div className="library-list">
        {CATEGORIES.map((c) => {
          const here = found.filter((t) => t.category === c)
          return here.length > 0 && (
            <section key={c}>
              <h2>{c}</h2>
              <div className="symbols">
                {here.map((t) => (
                  <button
                    key={t.kind} className="symbol" title={t.name} draggable aria-pressed={tool === 'place' && placing === t.kind}
                    onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, t.kind); e.dataTransfer.effectAllowed = 'copy' }}
                    // Keyboard users get the symbol in the middle of the view; with a mouse you click where it goes.
                    onClick={(e) => (e.detail === 0 ? addItem(newGear(t.kind, viewCenter(), t.kind === 'number' ? { label: '1' } : {})) : setTool(placing === t.kind ? 'select' : 'place', placing === t.kind ? null : t.kind))}
                  >
                    <Picture t={t} /><span>{t.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )
        })}
        {!found.length && <p className="hint">No symbol matches “{query}”.</p>}
      </div>
    </aside>
  )
}
