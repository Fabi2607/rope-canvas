import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCompact } from '../editor/device'
import { DocumentView } from '../document/DocumentView'
import { download, slug } from '../export/files'
import { documentHtml } from '../export/html'
import { LANG_NAMES } from '../editor/Translate'
import { edit, langOf, translating, useStore } from '../editor/store'
import { sheetOf } from '../model/documents'
import { LANGS, type Lang, type SheetOptions } from '../model/types'

/** The printable instruction sheet: the design as a document with one method in it. Printing shows only the paper. */
export function Sheet() {
  const s = useStore()
  const d = s.history.now
  const [desk, fit] = useFit(), compact = useCompact()
  const [open, setOpen] = useState(false)
  const put = (patch: Partial<SheetOptions>) => edit((x) => ({ ...x, sheet: { ...x.sheet, ...patch } }))
  const lang = langOf(s)
  const saveHtml = async () => {
    const doc = sheetOf(d)
    const title = doc.title[lang] || d.title || 'Sheet'
    const html = await documentHtml(doc, { designs: [d], docs: [], releases: [], pictures: [] }, lang, title, { branding: d.sheet.branding, date: d.updated })
    download(`${slug(title)}${lang === (d.language ?? 'en') ? '' : `-${lang}`}.html`, new Blob([html], { type: 'text/html' }))
  }
  return (
    <main className="sheet-view">
      <aside className="sheet-options" aria-label="Sheet options">
        <h2>Sheet</h2>
        {/* On a small screen the sheet itself comes first. */}
        <details open={!compact || open} onToggle={(e) => { if (compact) setOpen(e.currentTarget.open) }}>
        <summary>Author, notes and layout</summary>
        <fieldset className="plain" disabled={!!s.viewing}>
        <label className="field"><span>Author or team</span><input value={d.author} onChange={(e) => edit((x) => ({ ...x, author: e.target.value }), 'author')} /></label>
        <label className="field"><span>Notes</span><textarea rows={6} value={d.notes} onChange={(e) => edit((x) => ({ ...x, notes: e.target.value }), 'notes')} /></label>
        <label className="field"><span>Figures per row</span>
          <select value={d.sheet.columns} onChange={(e) => put({ columns: e.target.value === '1' ? 1 : 2 })}><option value="1">One</option><option value="2">Two</option></select>
        </label>
        <label className="field"><span>Written in</span>
          <select value={d.language ?? 'en'} onChange={(e) => edit((x) => ({ ...x, language: e.target.value as Lang }))}>{LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}</select>
        </label>
        <label className="check"><input type="checkbox" checked={d.sheet.equipment} onChange={(e) => put({ equipment: e.target.checked })} />Equipment list</label>
        <label className="check"><input type="checkbox" checked={d.sheet.branding} onChange={(e) => put({ branding: e.target.checked })} />RopeCanvas mark</label>
        </fieldset>
        </details>
        <button className="primary wide" onClick={() => window.print()}>Print or save as PDF</button>
        <button className="wide" onClick={() => void saveHtml()}>Save as a web page</button>
      </aside>
      <div className="desk" ref={desk}>
        <DocumentView doc={sheetOf(d)} lib={{ designs: [d], docs: [], releases: [], pictures: [] }} lang={lang} options={{ branding: d.sheet.branding, date: d.updated, markUntranslated: !s.viewing && translating(s) }} style={fit < 1 ? { zoom: fit } : undefined} />
      </div>
    </main>
  )
}

const A4 = (210 / 25.4) * 96

/** Shrinks the page to a narrow screen, keeping the place in it. Printing ignores it (see styles.css). Give its first part to the desk as `ref`. */
export function useFit(): [desk: (el: HTMLDivElement | null) => void, fit: number] {
  const [desk, setDesk] = useState<HTMLDivElement | null>(null)
  const [fit, setFit] = useState(1)
  const was = useRef({ fit: 1, top: 0 })
  useEffect(() => {
    if (!desk) return
    const pad = () => parseFloat(getComputedStyle(desk).paddingLeft) * 2
    const measure = () => { was.current.top = desk.scrollTop; setFit(Math.min(1, (desk.clientWidth - pad()) / A4)) }
    const watch = new ResizeObserver(measure)
    watch.observe(desk)
    return () => watch.disconnect()
  }, [desk])
  useLayoutEffect(() => {
    if (desk && was.current.top) desk.scrollTop = was.current.top * (fit / was.current.fit)
    was.current.fit = fit
  }, [desk, fit])
  return [setDesk, fit]
}
