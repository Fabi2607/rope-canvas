import { useEffect, useRef, useState, type RefObject } from 'react'
import { Scene } from '../draw/Scene'
import { edit, useStore } from '../editor/store'
import { stepBox, viewBox } from '../export/render'
import { union } from '../model/geometry'
import { equipment, type PartRow } from '../model/ops'
import type { SheetOptions } from '../model/types'

const Parts = ({ title, rows }: { title: string; rows: PartRow[] }) => rows.length > 0 && (
  <table><caption>{title}</caption><tbody>{rows.map((r) => <tr key={r.name + r.detail}><td>{r.count}</td><th scope="row">{r.name}</th><td>{r.detail}</td></tr>)}</tbody></table>
)

/** The printable instruction sheet. Printing shows only the paper. */
export function Sheet() {
  const d = useStore().history.now
  const desk = useRef<HTMLDivElement>(null)
  const fit = useFit(desk)
  const put = (patch: Partial<SheetOptions>) => edit((x) => ({ ...x, sheet: { ...x.sheet, ...patch } }))
  // One frame for all figures keeps the scene in place from step to step.
  const frame = union(d.steps.filter((s) => s.items.length).map((s) => stepBox(d, s)))
  const list = equipment(d)
  const columns = d.steps.length === 1 ? 1 : d.sheet.columns
  return (
    <main className="sheet-view">
      <aside className="sheet-options" aria-label="Sheet options">
        <h2>Sheet</h2>
        <label className="field"><span>Author or team</span><input value={d.author} onChange={(e) => edit((x) => ({ ...x, author: e.target.value }), 'author')} /></label>
        <label className="field"><span>Notes</span><textarea rows={6} value={d.notes} onChange={(e) => edit((x) => ({ ...x, notes: e.target.value }), 'notes')} /></label>
        <label className="field"><span>Figures per row</span>
          <select value={d.sheet.columns} onChange={(e) => put({ columns: e.target.value === '1' ? 1 : 2 })}><option value="1">One</option><option value="2">Two</option></select>
        </label>
        <label className="check"><input type="checkbox" checked={d.sheet.equipment} onChange={(e) => put({ equipment: e.target.checked })} />Equipment list</label>
        <label className="check"><input type="checkbox" checked={d.sheet.branding} onChange={(e) => put({ branding: e.target.checked })} />RopeCanvas mark</label>
        <button className="primary wide" onClick={() => window.print()}>Print or save as PDF</button>
      </aside>
      <div className="desk" ref={desk}>
        <article className="paper" style={fit < 1 ? { zoom: fit } : undefined}>
          <header>
            <h1>{d.title || 'Untitled method'}</h1>
            <p>{[d.author, new Date(d.updated).toLocaleDateString(undefined, { dateStyle: 'long' })].filter(Boolean).join(', ')}</p>
          </header>
          <div className={`figures columns-${columns}`}>
            {d.steps.map((s, i) => (
              <figure key={s.id}>
                {frame && <svg viewBox={viewBox(frame)} role="img" aria-label={`Figure ${i + 1}`}><Scene items={s.items} layers={d.layers} /></svg>}
                <figcaption><b>{i + 1}</b><div><h2>{s.title || `Step ${i + 1}`}</h2>{s.text && <p>{s.text}</p>}</div></figcaption>
              </figure>
            ))}
          </div>
          {d.notes && <section className="notes"><h2>Notes</h2><p>{d.notes}</p></section>}
          {d.sheet.equipment && <section className="parts"><Parts title="Equipment" rows={list.gear} /><Parts title="People and loads" rows={list.people} /></section>}
          {d.sheet.branding && <footer>Drawn with RopeCanvas</footer>}
        </article>
      </div>
    </main>
  )
}

const A4 = (210 / 25.4) * 96

/** Shrinks the page to a narrow screen. Printing ignores it (see styles.css). */
function useFit(desk: RefObject<HTMLDivElement | null>): number {
  const [fit, setFit] = useState(1)
  useEffect(() => {
    const el = desk.current!
    const pad = () => parseFloat(getComputedStyle(el).paddingLeft) * 2
    const measure = () => setFit(Math.min(1, (el.clientWidth - pad()) / A4))
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [desk])
  return fit
}
