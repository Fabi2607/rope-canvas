import { useRef, useState, type ReactNode } from 'react'
import { exportJson, exportPng, exportSvg } from '../export/files'
import { ReleaseDialog } from './ReleaseDialog'
import { LANG_NAMES } from './Translate'
import { designText } from '../model/documents'
import { LANGS } from '../model/types'
import { useCompact, useRoomy } from './device'
import { copyLink } from './links'
import { edit, keepCopy, langOf, redoEdit, say, set, setMode, stepOf, undoEdit, useStore } from './store'

export function Menu({ label, children }: { label: ReactNode; children: ReactNode }) {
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

// Shown instead of the words on a small screen.
export const Icon = ({ d }: { d: string }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
export const Label = ({ icon, text }: { icon: string; text: string }) => <><Icon d={icon} /><span className="label">{text}</span></>

export const openManual = () => set({ manual: '' })
/** On a phone the manual is in the menu, as the bar has no room for it. */
export const ManualButton = () => useRoomy() && (
  <button onClick={openManual} title="User manual (?)" aria-label="User manual"><Label icon="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.1M12 3a9 9 0 1 0 .1 0Z" text="Help" /></button>
)

/** In place of the title field and the state of saving, for an example that is only looked at. */
export function ViewedTitle({ title, onKeep }: { title: string; onKeep: () => void }) {
  return (
    <>
      <h1 className="title viewed">{title}</h1>
      <span className="saved">Example, view only</span>
      <button className="keep" onClick={onKeep} title="Makes this example your own, to change and keep" aria-label="Edit a copy">{useCompact() ? 'Edit' : 'Edit a copy'}</button>
    </>
  )
}

export function TopBar({ onDesigns, onBack }: { onDesigns: () => void; onBack?: () => void }) {
  const roomy = useRoomy()
  const s = useStore()
  const d = s.history.now
  // An example is shown in the languages it has.
  const langs = s.viewing ? LANGS.filter((l) => l === (d.language ?? 'en') || d.translations?.[l]) : LANGS
  const [releasing, setReleasing] = useState(false)
  const print = () => { set({ mode: 'sheet' }); requestAnimationFrame(() => requestAnimationFrame(() => window.print())) }
  return (
    <>
    <header className="topbar">
      <svg className="logo" viewBox="0 0 64 64" aria-hidden="true"><path d="M19 58V28a13 13 0 0 1 26 0v30" fill="none" stroke="#fff" strokeWidth="6" /><circle cx="32" cy="28" r="8" fill="#e5383d" /></svg>
      {onBack && <button className="back" onClick={onBack} aria-label="Back to document"><Label icon="M15 5l-7 7 7 7" text="Back to document" /></button>}
      <button onClick={onDesigns} aria-label="Designs"><Label icon="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" text="Designs" /></button>
      {s.viewing ? <ViewedTitle title={designText(d, langOf(s), 'title', d.title)} onKeep={keepCopy} /> : <>
      <input className="title" aria-label="Design title" value={d.title} onChange={(e) => edit((x) => ({ ...x, title: e.target.value }), 'design title')} />
      <span className={`saved ${s.saving}`} role="status">{s.saving === 'failed' ? 'Not saved. Export the project file to keep your work.' : s.saving === 'saving' ? 'Saving…' : 'Saved on this device'}</span>
      </>}
      <div className="segments dark" role="group" aria-label="Mode">
        <button aria-pressed={s.mode === 'draw'} onClick={() => setMode('draw')}>{s.viewing ? 'View' : 'Draw'}</button>
        <button aria-pressed={s.mode === 'loads'} aria-label="Simulation" onClick={() => setMode('loads')}>{roomy ? 'Simulation' : 'Sim.'}</button>
        <button aria-pressed={s.mode === 'sheet'} onClick={() => setMode('sheet')}>Sheet</button>
      </div>
      {langs.length > 1 && <div className="segments dark lang" role="group" aria-label="Language">
        {langs.map((l) => (
          <button
            key={l} aria-pressed={langOf(s) === l} onClick={() => set({ lang: l === (d.language ?? 'en') ? null : l })}
            title={l === (d.language ?? 'en') ? `${LANG_NAMES[l]}, the design's own language` : s.viewing ? `Show in ${LANG_NAMES[l]}` : `Show and translate into ${LANG_NAMES[l]}`}
            aria-label={LANG_NAMES[l]}
          >{l.toUpperCase()}</button>
        ))}
      </div>}
      {!s.viewing && <>
      <button onClick={undoEdit} disabled={!s.history.past.length} title="Undo (Ctrl+Z)" aria-label="Undo"><Label icon="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" text="Undo" /></button>
      <button onClick={redoEdit} disabled={!s.history.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Label icon="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" text="Redo" /></button>
      </>}
      <Menu label={<Label icon="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7" text="Export" />}>
        {s.viewing && <button onClick={() => void copyLink()}>Copy a link to this example</button>}
        <button onClick={print}>Print or save sheet as PDF</button>
        <button onClick={() => exportSvg(d, stepOf(s))}>This figure as SVG</button>
        <button onClick={() => exportPng(d, stepOf(s)).catch(() => say('The PNG could not be created. Try the SVG export.'))}>This figure as PNG</button>
        <button onClick={() => void exportJson(d)}>Project file</button>
        {!s.viewing && <button onClick={() => setReleasing(true)}>Release this drawing…</button>}
        {!roomy && <button onClick={openManual}>User manual</button>}
      </Menu>
      <ManualButton />
    </header>
    {releasing && <ReleaseDialog onClose={() => setReleasing(false)} />}
    </>
  )
}
