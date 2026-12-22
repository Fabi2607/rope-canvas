import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Scene } from '../draw/Scene'
import { useCompact } from '../editor/device'
import { Label, Menu } from '../editor/TopBar'
import { download } from '../export/files'
import { stepBox, viewBox } from '../export/render'
import { bundleOf, changedRefs, designFor, designText, latestRelease, missingRefs, missingWords, releasesOf, textIn, untranslated, withText, type Block, type BlockType, type CalloutTone, type Doc, type FigureRef } from '../model/documents'
import { toBundle } from '../model/file-format'
import { LANGS, type Design, type Lang, type Words } from '../model/types'
import { LANG_NAMES } from '../editor/Translate'
import { useFit } from '../sheet/Sheet'
import { DocumentView } from './DocumentView'
import {
  approveDoc, deleteBlock, showLanguage, editBlock, editDoc, insertBlock, libraryNow, redoDoc, selectBlock, setDocState, shiftBlock, showCurrentDrawings, undoDoc, useDocStore,
  type DocState,
} from './store'

/*
 * The document editor: an outline of blocks, the page as it prints, and a panel for the picked block.
 * Phones get the page alone, with the outline and the block panel opening over it one at a time.
 * Text is edited in the language chosen in the top bar: the original, or a translation with the original beside it.
 */

const NAMES: Record<BlockType, string> = {
  heading: 'Heading', paragraph: 'Paragraph', figure: 'Figure', compare: 'Comparison', method: 'Method', callout: 'Callout',
  table: 'Table', include: 'Included document', equipment: 'Equipment list', contents: 'Contents', pageBreak: 'Page break',
  revisions: 'Revisions',
}
/** What the add menu offers. Including documents belongs to handbooks, which come later. */
const ADDABLE: BlockType[] = ['heading', 'paragraph', 'figure', 'compare', 'method', 'callout', 'table', 'equipment', 'contents', 'revisions', 'pageBreak']

export interface EditorProps {
  /** Opens the drawing editor on a design, at a step, shown in a language. */
  onEditDrawing: (design: string, step?: string, lang?: Lang) => void
  /** Opens the list of designs and documents. */
  onDesigns: () => void
}

export function DocumentEditor(props: EditorProps) {
  const s = useDocStore()
  const compact = useCompact()
  const desk = useRef<HTMLDivElement>(null)
  const fit = useFit(desk)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select')
      const k = e.key.toLowerCase()
      if (!(e.ctrlKey || e.metaKey) || typing) {
        if (e.key === 'Escape' && !typing) selectBlock(null)
        return
      }
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) redoDoc(); else undoDoc() }
      if (k === 'y') { e.preventDefault(); redoDoc() }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
  if (!s) return null
  const doc = s.history.now
  const page = (
    <div className="desk doc-desk" ref={desk} onClick={(e) => { if (e.target === e.currentTarget) selectBlock(null) }}>
      <DocumentView
        doc={doc} lib={libraryNow(s)} lang={s.lang}
        style={fit < 1 ? { zoom: fit } : undefined}
        options={{ screen: true, runningHeader: true, markUntranslated: s.lang !== doc.languages[0], pick: { selected: s.selected, onPick: (id) => { selectBlock(id); if (compact) setDocState({ panel: 'block' }) } } }}
      />
    </div>
  )
  return (
    <>
      <DocBar s={s} onDesigns={props.onDesigns} />
      {compact ? (
        <main className="doc-studio compact">
          <div className="doc-stage">
            {page}
            {s.panel && (
              <section className="drawer" aria-label={s.panel === 'outline' ? 'Outline' : 'Block'}>
                <header><h2>{s.panel === 'outline' ? 'Outline' : 'Block'}</h2><button onClick={() => setDocState({ panel: null })}>Close</button></header>
                {s.panel === 'outline' ? <Outline s={s} /> : <Panel s={s} {...props} />}
              </section>
            )}
          </div>
          <nav className="dock" aria-label="Panels">
            <button aria-pressed={s.panel === 'outline'} onClick={() => setDocState({ panel: s.panel === 'outline' ? null : 'outline' })}>Outline</button>
            <span className="dock-fill" />
            <button aria-pressed={s.panel === 'block'} onClick={() => setDocState({ panel: s.panel === 'block' ? null : 'block' })}>{s.selected ? 'Edit block' : 'Document'}</button>
          </nav>
        </main>
      ) : (
        <main className="doc-studio">
          <Outline s={s} />
          {page}
          <aside className="doc-panel" aria-label="Properties"><Panel s={s} {...props} /></aside>
        </main>
      )}
      {s.picking && <FigurePicker s={s} />}
    </>
  )
}

function DocBar({ s, onDesigns }: { s: DocState; onDesigns: () => void }) {
  const doc = s.history.now, lang = s.lang, original = doc.languages[0]
  const title = doc.title[lang] ?? ''
  const exportBundle = () => {
    const lib = bundleOf(libraryNow(s), doc)
    const name = (textIn(doc.title, lang, lang) || 'document').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'document'
    download(`${name}.ropecanvas.json`, new Blob([toBundle(lib)], { type: 'application/json' }))
  }
  return (
    <header className="topbar">
      <svg className="logo" viewBox="0 0 64 64" aria-hidden="true"><path d="M19 58V28a13 13 0 0 1 26 0v30" fill="none" stroke="#fff" strokeWidth="6" /><circle cx="32" cy="28" r="8" fill="#e5383d" /></svg>
      <button onClick={onDesigns} aria-label="Designs"><Label icon="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" text="Designs" /></button>
      <input className="title" aria-label="Document title" placeholder={lang === original ? 'Untitled notice' : textIn(doc.title, original, original) || 'Untitled notice'} value={title} onChange={(e) => editDoc((d) => ({ ...d, title: withText(d.title, lang, e.target.value) }), 'doc title')} />
      <span className={`saved ${s.saving}`} role="status">{s.saving === 'failed' ? 'Not saved. Export the document file to keep your work.' : s.saving === 'saving' ? 'Saving…' : 'Saved on this device'}</span>
      <div className="segments dark lang" role="group" aria-label="Language">
        {LANGS.map((l) => (
          <button
            key={l} aria-pressed={lang === l} onClick={() => showLanguage(l)} aria-label={LANG_NAMES[l]}
            title={l === original ? `${LANG_NAMES[l]}, the original` : doc.languages.includes(l) ? `The ${LANG_NAMES[l]} translation` : `Add a ${LANG_NAMES[l]} translation`}
          >{l.toUpperCase()}</button>
        ))}
      </div>
      <button onClick={undoDoc} disabled={!s.history.past.length} title="Undo (Ctrl+Z)" aria-label="Undo"><Label icon="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" text="Undo" /></button>
      <button onClick={redoDoc} disabled={!s.history.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Label icon="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" text="Redo" /></button>
      <Menu label={<Label icon="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7" text="Export" />}>
        <button onClick={() => window.print()}>Print or save as PDF</button>
        <button onClick={exportBundle}>Document file, with its drawings</button>
      </Menu>
    </header>
  )
}

/** A short line naming a block, for the outline. */
function summary(b: Block, doc: Doc, s: DocState): string {
  const t = (w: Words) => textIn(w, s.lang, doc.languages[0])
  const design = (id: string, pin?: number) => { const d = designFor(s.lib, id, pin).design; return d && { ...d, title: designText(d, s.lang, 'title', d.title) } }
  switch (b.type) {
    case 'heading': case 'paragraph': case 'callout': return t(b.text)
    case 'figure': { const d = design(b.ref.design, b.ref.pin); return t(b.caption) || (d ? `${d.title}${stepTitle(d, b.ref)}` : 'No drawing yet') }
    case 'compare': return b.figures.map((f) => t(f.caption) || design(f.ref.design, f.ref.pin)?.title || '…').join(' | ')
    case 'method': return design(b.design, b.pin)?.title ?? 'No drawing yet'
    case 'table': return b.rows.map((r) => r.map(t).join(', ')).join('; ')
    default: return ''
  }
}
const stepTitle = (d: Design, ref: FigureRef) => {
  const i = d.steps.findIndex((x) => x.id === ref.step)
  return i < 0 ? '' : `, step ${i + 1}`
}

function Outline({ s }: { s: DocState }) {
  const doc = s.history.now
  const [adding, setAdding] = useState(false)
  const i = doc.blocks.findIndex((b) => b.id === s.selected)
  const changed = new Set(changedRefs(libraryNow(s), doc).map((r) => r.block))
  const missing = new Set(missingRefs(libraryNow(s), doc))
  const toTranslate = new Set(s.lang === doc.languages[0] ? [] : untranslated(doc, s.lang).map((b) => b.id))
  return (
    <nav className="doc-outline" aria-label="Outline">
      <ol>
        {doc.blocks.map((b) => (
          <li key={b.id}>
            <button className="outline-item" aria-current={b.id === s.selected || undefined} onClick={() => { selectBlock(b.id); document.querySelector(`[data-block="${b.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }}>
              <b>{NAMES[b.type]}{changed.has(b.id) && <em className="flag changed-flag">Changed</em>}{missing.has(b.id) && <em className="flag missing-flag">No drawing</em>}{toTranslate.has(b.id) && <em className="flag translate-flag">To translate</em>}</b><span>{summary(b, doc, s)}</span>
            </button>
          </li>
        ))}
      </ol>
      {i >= 0 && (
        <div className="buttons outline-tools">
          <button onClick={() => shiftBlock(doc.blocks[i].id, -1)} disabled={i === 0} aria-label="Move block up">↑ Up</button>
          <button onClick={() => shiftBlock(doc.blocks[i].id, 1)} disabled={i === doc.blocks.length - 1} aria-label="Move block down">↓ Down</button>
          <button className="danger" onClick={() => deleteBlock(doc.blocks[i].id)}>Delete</button>
        </div>
      )}
      <div className="add-block">
        <button className="primary wide" aria-expanded={adding} onClick={() => setAdding(!adding)}>{i >= 0 ? 'Add block after this' : 'Add block'}</button>
        {adding && (
          <div className="add-list" role="group" aria-label="Block types">
            {ADDABLE.map((t) => <button key={t} onClick={() => { insertBlock(t); setAdding(false) }}>{NAMES[t]}</button>)}
          </div>
        )}
      </div>
    </nav>
  )
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>

function Panel({ s, onEditDrawing }: { s: DocState } & EditorProps) {
  const doc = s.history.now
  const b = doc.blocks.find((x) => x.id === s.selected)
  return b ? <BlockPanel key={b.id} b={b} s={s} onEditDrawing={onEditDrawing} /> : <DocPanel doc={doc} s={s} />
}

function DocPanel({ doc, s }: { doc: Doc; s: DocState }) {
  const meta = (key: keyof Doc['meta'], label: string, placeholder = '') => (
    <Field label={label}><input value={doc.meta[key]} placeholder={placeholder} onChange={(e) => editDoc((d) => ({ ...d, meta: { ...d.meta, [key]: e.target.value } }), `meta ${key}`)} /></Field>
  )
  return (
    <>
      <h2>Document</h2>
      {meta('author', 'Author or team')}
      {meta('revision', 'Revision', 'e.g. 3')}
      {meta('validFrom', 'Valid from', 'e.g. 1 March 2027')}
      <p className="hint">Pick a block on the page or in the outline to change it.</p>
      <Approval doc={doc} s={s} />
    </>
  )
}

/** One text of a block, in the document's original language. */
function WordsField({ label, value, doc, onChange, area, keyName }: { label: string; value: Words; doc: Doc; onChange: (w: Words) => void; area?: boolean; keyName: string }) {
  const lang = useDocStore()?.lang ?? doc.languages[0]
  const original = doc.languages[0]
  const v = value[lang] ?? ''
  const change = (text: string) => onChange(withText(value, lang, text))
  const field = area
    ? <textarea rows={5} lang={lang} value={v} onChange={(e) => change(e.target.value)} data-key={keyName} />
    : <input lang={lang} value={v} onChange={(e) => change(e.target.value)} data-key={keyName} />
  if (lang === original) return <Field label={label}>{field}</Field>
  return (
    <Field label={`${label}, ${LANG_NAMES[lang]}`}>
      <span className={`original${value[original] ? '' : ' empty'}`} lang={original}>{value[original] || `Empty in ${LANG_NAMES[original]}`}</span>
      {field}
    </Field>
  )
}

function BlockPanel({ b, s, onEditDrawing }: { b: Block; s: DocState; onEditDrawing: EditorProps['onEditDrawing'] }) {
  const doc = s.history.now
  const put = (fn: (x: Block) => Block, key: string | null = null) => editBlock(b.id, fn, key)
  const typed = (field: string) => `${b.id} ${field}`
  const body = (() => {
    switch (b.type) {
      case 'heading': return (
        <>
          <WordsField label="Text" value={b.text} doc={doc} keyName="text" onChange={(text) => put((x) => ({ ...x, text }) as Block, typed('text'))} />
          <Field label="Level">
            <select value={b.level} onChange={(e) => put((x) => ({ ...x, level: Number(e.target.value) as 1 | 2 | 3 }) as Block)}>
              <option value={1}>Section</option><option value={2}>Subsection</option><option value={3}>Minor heading</option>
            </select>
          </Field>
        </>
      )
      case 'paragraph': return <WordsField label="Text" area value={b.text} doc={doc} keyName="text" onChange={(text) => put((x) => ({ ...x, text }) as Block, typed('text'))} />
      case 'callout': return (
        <>
          <Field label="Kind">
            <select value={b.tone} onChange={(e) => put((x) => ({ ...x, tone: e.target.value as CalloutTone }) as Block)}>
              <option value="warning">Warning</option><option value="note">Note</option><option value="tip">Tip</option>
            </select>
          </Field>
          <WordsField label="Text" area value={b.text} doc={doc} keyName="text" onChange={(text) => put((x) => ({ ...x, text }) as Block, typed('text'))} />
          <p className="hint">The words are yours: RopeCanvas does not rate methods.</p>
        </>
      )
      case 'figure': return (
        <>
          <FigureSlot block={b.id} at={b.ref} s={s} onPick={() => setDocState({ picking: { block: b.id, slot: 0 } })} onEditDrawing={onEditDrawing} />
          <WordsField label="Caption" value={b.caption} doc={doc} keyName="caption" onChange={(caption) => put((x) => ({ ...x, caption }) as Block, typed('caption'))} />
          <p className="hint">Without a caption, the figure shows its step's title.</p>
        </>
      )
      case 'compare': return (
        <>
          {b.figures.map((f, i) => (
            <fieldset key={i} className="slot">
              <legend>Figure {i + 1}</legend>
              <FigureSlot block={b.id} at={f.ref} s={s} onPick={() => setDocState({ picking: { block: b.id, slot: i } })} onEditDrawing={onEditDrawing} />
              <WordsField label="Caption" value={f.caption} doc={doc} keyName={`caption ${i}`} onChange={(caption) => put((x) => (x.type === 'compare' ? { ...x, figures: x.figures.map((g, k) => (k === i ? { ...g, caption } : g)) } : x), typed(`caption ${i}`))} />
              {b.figures.length > 2 && <button onClick={() => put((x) => (x.type === 'compare' ? { ...x, figures: x.figures.filter((_, k) => k !== i) } : x))}>Remove this figure</button>}
            </fieldset>
          ))}
          {b.figures.length < 3 && <button className="wide" onClick={() => put((x) => (x.type === 'compare' ? { ...x, figures: [...x.figures, { ref: { ...x.figures[x.figures.length - 1].ref }, caption: {} }] } : x))}>Add a third figure</button>}
          <p className="hint">Mark right and wrong with the correct, avoid and caution symbols in the drawings.</p>
        </>
      )
      case 'method': {
        const { design: d, changed } = designFor(s.lib, b.design, b.pin)
        return (
          <>
            <p>{d ? <b>{d.title || 'Untitled method'}</b> : 'No drawing yet.'}</p>
            <Pinned block={b.id} pin={b.pin} changed={changed} />
            <div className="buttons">
              <button onClick={() => setDocState({ picking: { block: b.id, slot: 0 } })}>{d ? 'Choose another design' : 'Choose a design'}</button>
              {d && <button onClick={() => onEditDrawing(d.id)}>Edit drawing</button>}
            </div>
            {d && <DrawingWords d={d} s={s} onEditDrawing={onEditDrawing} />}
            <p className="hint">Shows every step of the design, as its sheet does.</p>
          </>
        )
      }
      case 'table': return <TableEditor b={b} doc={doc} put={put} />
      case 'equipment': return <p className="hint">Lists the equipment of every drawing in the document.</p>
      case 'contents': return <p className="hint">Lists the sections and subsections, in order.</p>
      case 'revisions': return <p className="hint">Lists the document's releases: number, date, who approved it and what changed. Approve the document to add one.</p>
      case 'pageBreak': return <p className="hint">The next block starts on a new page when printed.</p>
      case 'include': return <p className="hint">Handbooks come later.</p>
    }
  })()
  return (
    <>
      <h2>{NAMES[b.type]}</h2>
      {body}
      <button className="wide" onClick={() => selectBlock(null)}>Done</button>
    </>
  )
}

function FigureSlot({ block, at, s, onPick, onEditDrawing }: { block: string; at: FigureRef; s: DocState; onPick: () => void; onEditDrawing: EditorProps['onEditDrawing'] }) {
  const { design: d, changed } = designFor(s.lib, at.design, at.pin)
  const step = d?.steps.find((x) => x.id === at.step) ?? d?.steps[0]
  return (
    <div className="figure-slot">
      {d && step ? <Thumb d={d} step={step.id} /> : <p className="hint">No drawing yet.</p>}
      <Pinned block={block} pin={at.pin} changed={changed} />
      <div className="buttons">
        <button onClick={onPick}>{d ? 'Choose another drawing' : 'Choose a drawing'}</button>
        {d && <button onClick={() => onEditDrawing(d.id, step?.id)}>Edit drawing</button>}
      </div>
      {d && <DrawingWords d={d} s={s} step={step?.id} onEditDrawing={onEditDrawing} />}
    </div>
  )
}

/** While translating: how much of a drawing's words are translated, and the way to translate them. */
function DrawingWords({ d, s, step, onEditDrawing }: { d: Design; s: DocState; step?: string; onEditDrawing: EditorProps['onEditDrawing'] }) {
  if (s.lang === (d.language ?? 'en')) return null
  const left = missingWords(d, s.lang).length
  return (
    <div className={`pinned${left ? ' is-changed' : ''}`}>
      <p>{left ? `${left} ${left === 1 ? 'word' : 'words'} of this drawing still in ${LANG_NAMES[d.language ?? 'en']}.` : `The drawing is translated into ${LANG_NAMES[s.lang]}.`}</p>
      <button onClick={() => onEditDrawing(d.id, step, s.lang)}>Translate the drawing</button>
    </div>
  )
}

/** A figure shown as released: which release, and a way to the current drawing when it changed since. */
function Pinned({ block, pin, changed }: { block: string; pin?: number; changed: boolean }) {
  if (pin === undefined) return null
  return (
    <div className={`pinned${changed ? ' is-changed' : ''}`}>
      <p>Shows release {pin} of the drawing{changed ? ', which has changed since.' : '.'}</p>
      {changed && <button onClick={() => showCurrentDrawings(block)}>Use the current drawing</button>}
    </div>
  )
}

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** Approving and the document's releases. */
function Approval({ doc, s }: { doc: Doc; s: DocState }) {
  const lib = libraryNow(s)
  const [by, setBy] = useState(doc.meta.approvedBy)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const releases = releasesOf(lib, 'doc', doc.id)
  const changed = changedRefs(lib, doc)
  const missing = missingRefs(lib, doc)
  const approved = doc.meta.status === 'approved'
  const go = async () => { setBusy(true); if (await approveDoc(by, note)) setNote(''); setBusy(false) }
  return (
    <section className="approval" aria-label="Approval">
      <h2>Approval</h2>
      {approved
        ? <p className="status approved">Approved by {doc.meta.approvedBy}, release {latestRelease(lib, 'doc', doc.id)}. Editing makes it a draft again; its figures stay as approved until you update them.</p>
        : <p className="status">Draft. Approving releases the drawings that changed, pins every figure to its release and releases the document.</p>}
      {changed.length > 0 && (
        <div className="pinned is-changed">
          <p>{changed.length === 1 ? 'One figure shows a drawing' : `${changed.length} figures show drawings`} changed since release.</p>
          <button onClick={() => showCurrentDrawings()}>Use the current drawings</button>
        </div>
      )}
      {!approved && (
        <>
          <Field label="Approved by"><input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Name or role" /></Field>
          <Field label="What changed"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={releases.length ? 'e.g. New anchor figure' : 'e.g. First issue'} /></Field>
          {missing.length > 0 && <p className="hint warn">{missing.length === 1 ? 'One block has' : `${missing.length} blocks have`} no drawing.</p>}
          {doc.languages.slice(1).map((l) => { const n = untranslated(doc, l).length; return n > 0 && <p key={l} className="hint warn">{n === 1 ? 'One block is' : `${n} blocks are`} not translated into {LANG_NAMES[l]}.</p> })}
          <button className="primary wide" disabled={!by.trim() || busy} onClick={go}>Approve and release</button>
        </>
      )}
      {releases.length > 0 && (
        <>
          <h3>Releases</h3>
          <ol className="release-list">
            {releases.map((r) => (
              <li key={r.number}><b>{r.number}</b><span>{when(r.saved)}{r.of === 'doc' && r.doc.meta.approvedBy ? `, ${r.doc.meta.approvedBy}` : ''}{r.note ? `: ${r.note}` : ''}</span></li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}

const Thumb = ({ d, step }: { d: Design; step: string }) => {
  const s = d.steps.find((x) => x.id === step) ?? d.steps[0]
  return <svg className="thumb" viewBox={viewBox(stepBox(d, s))} aria-hidden="true"><Scene items={s.items} layers={d.layers} /></svg>
}

function TableEditor({ b, doc, put }: { b: Extract<Block, { type: 'table' }>; doc: Doc; put: (fn: (x: Block) => Block, key?: string | null) => void }) {
  const lang = useDocStore()?.lang ?? doc.languages[0]
  const original = doc.languages[0]
  const cols = Math.max(1, ...b.rows.map((r) => r.length))
  const rows = (fn: (r: Words[][]) => Words[][]) => put((x) => (x.type === 'table' ? { ...x, rows: fn(x.rows) } : x))
  return (
    <>
      <div className="table-edit" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {b.rows.map((r, i) => Array.from({ length: cols }, (_, j) => (
          <input
            key={`${i} ${j}`} aria-label={`Row ${i + 1}, column ${j + 1}`} className={i === 0 ? 'head' : ''} value={r[j]?.[lang] ?? ''} placeholder={lang === original ? '' : r[j]?.[original] ?? ''}
            onChange={(e) => put((x) => (x.type === 'table' ? { ...x, rows: x.rows.map((rr, k) => (k === i ? Array.from({ length: cols }, (_, c) => (c === j ? withText(rr[c] ?? {}, lang, e.target.value) : rr[c] ?? {})) : rr)) } : x), `${b.id} cell ${i} ${j}`)}
          />
        )))}
      </div>
      <p className="hint">The first row is the header.</p>
      <div className="buttons">
        <button onClick={() => rows((r) => [...r, Array.from({ length: cols }, () => ({}))])}>Add row</button>
        <button onClick={() => rows((r) => r.map((row) => [...row, {}]))}>Add column</button>
        {b.rows.length > 1 && <button onClick={() => rows((r) => r.slice(0, -1))}>Remove last row</button>}
        {cols > 1 && <button onClick={() => rows((r) => r.map((row) => row.slice(0, cols - 1)))}>Remove last column</button>}
      </div>
    </>
  )
}

/** Picks a design, and for a figure one of its steps. */
function FigurePicker({ s }: { s: DocState }) {
  const ref = useRef<HTMLDialogElement>(null)
  const doc = s.history.now
  const b = doc.blocks.find((x) => x.id === s.picking!.block)
  const [design, setDesign] = useState<Design | null>(null)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  if (!b) return null
  const slot = s.picking!.slot
  const choose = (d: Design, step?: string) => {
    const r: FigureRef = { design: d.id, step: step ?? d.steps[0].id }
    editBlock(b.id, (x) => {
      if (x.type === 'figure') return { ...x, ref: r }
      if (x.type === 'compare') {
        // Figures not chosen yet follow with the next steps, which is what a comparison mostly shows.
        const at = d.steps.findIndex((st) => st.id === r.step)
        return {
          ...x, figures: x.figures.map((f, k) => {
            if (k === slot) return { ...f, ref: r }
            if (f.ref.design || k < slot) return f
            return { ...f, ref: { design: d.id, step: d.steps[Math.min(d.steps.length - 1, at + k - slot)].id } }
          }),
        }
      }
      if (x.type === 'method') return { type: 'method', id: x.id, design: d.id }
      return x
    })
    ref.current?.close()
  }
  const whole = b.type === 'method'
  return (
    <dialog ref={ref} className="designs picker" aria-label="Choose a drawing" onClose={() => setDocState({ picking: null })}>
      <div className="dialog-top">
        <h1>{design && !whole ? `Choose a step of “${design.title || 'Untitled method'}”` : whole ? 'Choose a design' : 'Choose a drawing'}</h1>
        {design && <button onClick={() => setDesign(null)}>All designs</button>}
        <button onClick={() => ref.current!.close()}>Cancel</button>
      </div>
      {s.lib.designs.length === 0 && <p className="hint">There are no designs yet. Draw one first, then add it here.</p>}
      <ul className="design-list">
        {design && !whole
          ? design.steps.map((st, i) => (
            <li key={st.id}><button className="design" onClick={() => choose(design, st.id)}><Thumb d={design} step={st.id} /><b>{i + 1}. {st.title || `Step ${i + 1}`}</b></button></li>
          ))
          : s.lib.designs.map((d) => (
            <li key={d.id}>
              <button className="design" onClick={() => (whole || d.steps.length === 1 ? choose(d) : setDesign(d))}>
                <Thumb d={d} step={d.steps[0].id} /><b>{d.title || 'Untitled method'}</b><span>{d.steps.length} {d.steps.length === 1 ? 'step' : 'steps'}</span>
              </button>
            </li>
          ))}
      </ul>
    </dialog>
  )
}
