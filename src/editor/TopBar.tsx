import { useRef, type ReactNode } from 'react'
import { exportJson, exportPng, exportSvg } from '../export/files'
import { edit, redoEdit, say, set, stepOf, undoEdit, useStore } from './store'

function Menu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  return (
    <details
      className="menu" ref={ref} onClick={(e) => { if ((e.target as Element).closest('.menu-list button')) ref.current!.open = false }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) ref.current!.open = false }}
      onKeyDown={(e) => { if (e.key === 'Escape') ref.current!.open = false }}
    >
      <summary>{label}</summary>
      <div className="menu-list">{children}</div>
    </details>
  )
}

export function TopBar({ onDesigns }: { onDesigns: () => void }) {
  const s = useStore()
  const d = s.history.now
  const print = () => { set({ mode: 'sheet' }); requestAnimationFrame(() => requestAnimationFrame(() => window.print())) }
  return (
    <header className="topbar">
      <svg className="logo" viewBox="0 0 64 64" aria-hidden="true"><path d="M19 58V28a13 13 0 0 1 26 0v30" fill="none" stroke="#fff" strokeWidth="6" /><circle cx="32" cy="28" r="8" fill="#e5383d" /></svg>
      <button onClick={onDesigns}>Designs</button>
      <input className="title" aria-label="Design title" value={d.title} onChange={(e) => edit((x) => ({ ...x, title: e.target.value }), 'design title')} />
      <span className={`saved ${s.saving}`} role="status">{s.saving === 'failed' ? 'Not saved. Export the project file to keep your work.' : s.saving === 'saving' ? 'Saving…' : 'Saved on this device'}</span>
      <div className="segments dark" role="group" aria-label="Mode">
        <button aria-pressed={s.mode === 'draw'} onClick={() => set({ mode: 'draw' })}>Draw</button>
        <button aria-pressed={s.mode === 'sheet'} onClick={() => set({ mode: 'sheet' })}>Sheet</button>
      </div>
      <button onClick={undoEdit} disabled={!s.history.past.length} title="Undo (Ctrl+Z)">Undo</button>
      <button onClick={redoEdit} disabled={!s.history.future.length} title="Redo (Ctrl+Shift+Z)">Redo</button>
      <Menu label="Export">
        <button onClick={print}>Print or save sheet as PDF</button>
        <button onClick={() => exportSvg(d, stepOf(s))}>This figure as SVG</button>
        <button onClick={() => exportPng(d, stepOf(s)).catch(() => say('The PNG could not be created. Try the SVG export.'))}>This figure as PNG</button>
        <button onClick={() => exportJson(d)}>Project file</button>
      </Menu>
    </header>
  )
}
