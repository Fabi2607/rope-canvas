import { useEffect, useRef, useState, type RefObject } from 'react'
import { DocumentView } from '../document/DocumentView'
import { edit, useStore } from '../editor/store'
import { sheetOf } from '../model/documents'
import type { SheetOptions } from '../model/types'

/** The printable instruction sheet: the design as a document with one method in it. Printing shows only the paper. */
export function Sheet() {
  const d = useStore().history.now
  const desk = useRef<HTMLDivElement>(null)
  const fit = useFit(desk)
  const put = (patch: Partial<SheetOptions>) => edit((x) => ({ ...x, sheet: { ...x.sheet, ...patch } }))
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
        <DocumentView doc={sheetOf(d)} lib={{ designs: [d], docs: [], releases: [] }} lang={d.language ?? 'en'} options={{ branding: d.sheet.branding, date: d.updated }} style={fit < 1 ? { zoom: fit } : undefined} />
      </div>
    </main>
  )
}

const A4 = (210 / 25.4) * 96

/** Shrinks the page to a narrow screen. Printing ignores it (see styles.css). */
export function useFit(desk: RefObject<HTMLDivElement | null>): number {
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
