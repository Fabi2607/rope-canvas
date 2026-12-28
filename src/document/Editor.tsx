import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent as KeyEvent, type ReactNode } from 'react'
import { Found, Group, SearchBar, Thumb, useFolds } from '../editor/Browse'
import { useCompact, useRoomy } from '../editor/device'
import { findableDesign } from '../editor/MyDesigns'
import { findableDoc } from '../editor/MyDocuments'
import { byName, designTitle, docTitle, type Shelf } from '../editor/shelves'
import { find, wordsOf } from '../model/search'
import { copyLink } from '../editor/links'
import { Label, ManualButton, Menu, ViewedTitle, openManual } from '../editor/TopBar'
import { download } from '../export/files'
import { documentHtml } from '../export/html'
import { plainText, toggleEmphasis, type Emphasis } from '../model/markup'
import { isUsual, USUAL_FORCES } from '../model/forces'
import { ForceKinds } from '../editor/ForceKinds'
import { bundleOf, designRefs, docRefs, brokenRefs, changedRefs, designFor, designText, docFor, readingOrder, refToken, targetsOf, latestRelease, missingRefs, missingWords, releasesOf, textIn, todosOf, untranslated, trimShots, withShots, withText, type Block, type BlockType, type CalloutTone, type Forced, type Library, type Picture, type ShotSize, type LoadsShown, type Doc, type FigureRef, type ListItem, type PictureWidth } from '../model/documents'
import { DEFAULT_NUMBERING, NAMES_IN, exampleNumbers, patternProblem, type Numbered } from '../model/numbering'
import { toBundle } from '../model/file-format'
import { listFolderLinks, markExported, saveDoc, saveFolderLink, type FolderLink } from '../storage/db'
import { FolderError, canUseFolders, chooseFolder, folderAt, mayWrite } from '../storage/folders'
import { ZipError } from '../storage/zip'
import { askInDialog } from '../editor/importing'
import { say } from '../editor/store'
import { folderOwner, placeIn, progressText, saveInFolder, savedReport, showAgain, zipOf } from './folders'
import { usePacks } from '../packs/content'
import { knownLoads } from '../simulation/loads'
import { reckon } from '../simulation/reckon'
import { forcedIn } from './loads'
import { LANGS, type Design, type Lang, type Words } from '../model/types'
import { LANG_NAMES } from '../editor/Translate'
import { useFit } from '../sheet/Sheet'
import { DocumentView, anchor } from './DocumentView'
import { styleOf, styles } from './styles'
import { readPicture } from './pictures'
import { wordsIn } from './words'
import {
  approveDoc, deleteBlock, showLanguage, editBlock, editDoc, insertBlock, libraryNow, placeCover, placePicture, redoDoc, selectBlock, setDocState, getDocState, shiftBlock, showCurrentDrawings, undoDoc, useDocStore,
  type DocState,
} from './store'

/*
 * The document editor: an outline of blocks, the page as it prints, and a panel for the picked block.
 * Phones get the page alone, with the outline and the block panel opening over it one at a time.
 * Text is edited in the language chosen in the top bar: the original, or a translation with the original beside it.
 */

const NAMES: Record<BlockType, string> = {
  heading: 'Heading', paragraph: 'Paragraph', figure: 'Figure', compare: 'Comparison', method: 'Method', callout: 'Callout', todo: 'TODO',
  table: 'Table', include: 'Chapter', part: 'Part', module: 'Module', equipment: 'Equipment list', contents: 'Contents', pageBreak: 'Page break',
  revisions: 'Revisions', glossary: 'Glossary', picture: 'Picture', list: 'List', facts: 'Facts',
}
/** What the add menu offers. A handbook is made of chapters: notices it includes, in parts or modules if it has them. */
const ADDABLE: Record<Doc['kind'], BlockType[]> = {
  notice: ['heading', 'paragraph', 'list', 'figure', 'picture', 'compare', 'method', 'callout', 'todo', 'table', 'facts', 'equipment', 'contents', 'glossary', 'revisions', 'pageBreak'],
  handbook: ['include', 'part', 'module', 'heading', 'paragraph', 'list', 'callout', 'todo', 'figure', 'picture', 'table', 'facts', 'contents', 'equipment', 'glossary', 'revisions', 'pageBreak'],
}

export interface EditorProps {
  /** Opens the drawing editor on a design, at a step, shown in a language. */
  onEditDrawing: (design: string, step?: string, lang?: Lang) => void
  /** Opens the list of designs and documents. */
  onDesigns: () => void
  /** Makes the example that is looked at the user's own. */
  onKeep: () => Promise<void>
  /** Opens another document, such as a chapter's notice. */
  onOpenDoc: (id: string) => void
}

export function DocumentEditor(props: EditorProps) {
  const s = useDocStore()
  const compact = useCompact()
  const [desk, fit] = useFit()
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
  return (
    <>
      <DocBar s={s} onDesigns={props.onDesigns} onKeep={props.onKeep} />
      <main className={`doc-studio${compact ? ' compact' : ''}${s.viewing ? ' viewing' : ''}`}>
        {!compact && <Outline s={s} />}
        {/* The pages stay when the layout changes: a long handbook takes a while to lay out, and keeps its place. */}
        <div key="stage" className="doc-stage">
          <div className="desk doc-desk" ref={desk} onClick={(e) => { if (e.target === e.currentTarget) selectBlock(null) }}>
            <Pages s={s} fit={fit} compact={compact} />
          </div>
          {compact && s.panel && (
            <section className="drawer" aria-label={s.panel === 'outline' ? 'Outline' : 'Block'}>
              <header><h2>{s.panel === 'outline' ? 'Outline' : 'Block'}</h2><button onClick={() => setDocState({ panel: null })}>Close</button></header>
              {s.panel === 'outline' ? <Outline s={s} /> : <div className="doc-panel"><Panel s={s} {...props} /></div>}
            </section>
          )}
        </div>
        {compact ? (
          <nav className="dock" aria-label="Panels">
            <button aria-pressed={s.panel === 'outline'} onClick={() => setDocState({ panel: s.panel === 'outline' ? null : 'outline' })}>Outline</button>
            <span className="dock-fill" />
            {!s.viewing && <button aria-pressed={s.panel === 'block'} onClick={() => setDocState({ panel: s.panel === 'block' ? null : 'block' })}>{s.selected ? 'Edit block' : 'Document'}</button>}
          </nav>
        ) : !s.viewing && <aside className="doc-panel" aria-label="Properties"><Panel s={s} {...props} /></aside>}
      </main>
      {s.picking && <FigurePicker s={s} />}
    </>
  )
}

function DocBar({ s, onDesigns, onKeep }: { s: DocState } & Pick<EditorProps, 'onDesigns' | 'onKeep'>) {
  const doc = s.history.now, lang = s.lang, original = doc.languages[0]
  const title = doc.title[lang] ?? '', roomy = useRoomy()
  const shown = textIn(doc.title, lang, original)
  const name = (shown || 'document').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'document'
  // The file says which states of its designs and documents have been exchanged, so they can come back as updates.
  const exportBundle = async () => {
    const lib = bundleOf(libraryNow(s), doc)
    const known = await markExported([...lib.designs.map((item) => ({ of: 'design' as const, item })), ...lib.docs.map((item) => ({ of: 'doc' as const, item }))])
    download(`${name}.ropecanvas.json`, new Blob([toBundle(lib, known)], { type: 'application/json' }))
  }
  const exportZip = async () => {
    try { download(`${name}.zip`, await zipOf(libraryNow(s), doc, shown || 'document')) } catch (e) { say(e instanceof ZipError ? e.message : 'The zip file could not be created.') }
  }
  // The folders on this computer that documents are saved in. A chapter is saved with its handbook.
  const [links, setLinks] = useState<FolderLink[]>([])
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState('')
  useEffect(() => { if (canUseFolders()) void listFolderLinks().then(setLinks, () => undefined) }, [doc.id])
  const owner = folderOwner(libraryNow(s), doc.id, new Set(links.map((l) => l.id))), link = links.find((l) => l.id === owner)
  const saveFolder = async (to?: FolderLink) => {
    setBusy(true)
    try {
      // The browser lets the page ask only right after the click.
      if (to && !(await mayWrite(to.handle))) { say('The browser may not write to this folder. Choose “Save in another folder…” to pick it again.'); return }
      const chosen = to?.handle ?? await chooseFolder('readwrite')
      if (!chosen) return
      await saveDoc(getDocState()?.history.now ?? doc)
      const id = to?.id ?? doc.id, handle = to?.handle ?? await placeIn(chosen, id, shown || doc.kind)
      try {
        const done = await saveInFolder(folderAt(handle), id, askInDialog, (...p) => setProgress(progressText(...p)))
        if (done) { await saveFolderLink({ id, handle }); setLinks(await listFolderLinks()) }
        say(done ? savedReport(handle.name, done) : 'Not saved in the folder.')
      } finally { await showAgain(doc.id, lang) }
    } catch (e) {
      if (!(e instanceof FolderError)) console.error(e)
      say(e instanceof FolderError ? e.message : 'The folder could not be saved. Your work is still on this device.')
    } finally { setBusy(false); setProgress('') }
  }
  const exportHtml = async () => {
    const html = await documentHtml(doc, libraryNow(s), lang, shown || 'Document')
    download(`${name}${lang === original ? '' : `-${lang}`}.html`, new Blob([html], { type: 'text/html' }))
  }
  return (
    <header className="topbar">
      <svg className="logo" viewBox="0 0 64 64" aria-hidden="true"><path d="M19 58V28a13 13 0 0 1 26 0v30" fill="none" stroke="#fff" strokeWidth="6" /><circle cx="32" cy="28" r="8" fill="#e5383d" /></svg>
      <button onClick={onDesigns} aria-label="Designs"><Label icon="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" text="Designs" /></button>
      {s.viewing ? <ViewedTitle title={shown} onKeep={() => void onKeep()} /> : <>
      <input className="title" aria-label="Document title" placeholder={lang === original ? 'Untitled notice' : textIn(doc.title, original, original) || 'Untitled notice'} value={title} onChange={(e) => editDoc((d) => ({ ...d, title: withText(d.title, lang, e.target.value) }), 'doc title')} />
      <span className={`saved ${s.saving}`} role="status">{s.saving === 'failed' ? 'Not saved. Export the document file to keep your work.' : progress || (s.saving === 'saving' ? 'Saving…' : 'Saved on this device')}</span>
      </>}
      <div className="segments dark lang" role="group" aria-label="Language">
        {LANGS.filter((l) => !s.viewing || doc.languages.includes(l)).map((l) => (
          <button
            key={l} aria-pressed={lang === l} onClick={() => showLanguage(l)} aria-label={LANG_NAMES[l]}
            title={l === original ? `${LANG_NAMES[l]}, the original` : doc.languages.includes(l) ? `The ${LANG_NAMES[l]} translation` : `Add a ${LANG_NAMES[l]} translation`}
          >{l.toUpperCase()}</button>
        ))}
      </div>
      {!s.viewing && <>
      <button onClick={undoDoc} disabled={!s.history.past.length} title="Undo (Ctrl+Z)" aria-label="Undo"><Label icon="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" text="Undo" /></button>
      <button onClick={redoDoc} disabled={!s.history.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Label icon="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" text="Redo" /></button>
      </>}
      <Menu label={<Label icon="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7" text="Export" />}>
        {s.viewing && <button onClick={() => void copyLink()}>Copy a link to this example</button>}
        <button onClick={() => window.print()}>Print or save as PDF</button>
        <button onClick={() => void exportHtml()}>Web page (HTML), to read anywhere</button>
        <button onClick={() => void exportBundle()}>Document file, with its drawings</button>
        <button onClick={() => void exportZip()}>Folder as a zip file</button>
        {canUseFolders() && !s.viewing && <>
          {link && <button disabled={busy} onClick={() => void saveFolder(link)}>Save in the folder “{link.handle.name}”</button>}
          <button disabled={busy} onClick={() => void saveFolder()}>{link ? 'Save in another folder…' : 'Save in a folder…'}</button>
        </>}
        {!roomy && <button onClick={openManual}>User manual</button>}
      </Menu>
      <ManualButton />
    </header>
  )
}

/** A short line naming a block, for the outline. */
function summary(b: Block, doc: Doc, s: DocState): string {
  const t = (w: Words) => plainText(textIn(w, s.lang, doc.languages[0]), () => '↗')
  const design = (id: string, pin?: number) => { const d = designFor(s.lib, id, pin).design; return d && { ...d, title: designText(d, s.lang, 'title', d.title) } }
  switch (b.type) {
    case 'heading': case 'paragraph': case 'callout': case 'todo': return t(b.text)
    case 'part': case 'module': return [b.number, t(b.text)].filter(Boolean).join(' ')
    case 'include': { const d = docFor(s.lib, b.doc, b.pin).doc; return d ? textIn(d.title, s.lang, d.languages[0]) : 'No notice yet' }
    case 'glossary': return b.entries.map((e) => t(e.term)).filter(Boolean).join(', ')
    case 'figure': { const d = design(b.ref.design, b.ref.pin); return t(b.caption) || (d ? `${d.title}${stepTitle(d, b.ref)}` : 'No drawing yet') }
    case 'compare': return b.figures.map((f) => t(f.caption) || design(f.ref.design, f.ref.pin)?.title || '…').join(' | ')
    case 'method': return design(b.design, b.pin)?.title ?? 'No drawing yet'
    case 'table': return b.rows.map((r) => r.map(t).join(', ')).join('; ')
    case 'picture': return t(b.caption) || (b.pictures.length ? `${b.pictures.length} ${b.pictures.length === 1 ? 'picture' : 'pictures'}` : 'No picture yet')
    case 'list': return b.items.map((i) => t(i.text)).filter(Boolean).join(' · ')
    case 'facts': return b.rows.map((r) => t(r.label)).filter(Boolean).join(', ')
    default: return ''
  }
}
const stepTitle = (d: Design, ref: FigureRef) => {
  const i = d.steps.findIndex((x) => x.id === ref.step)
  return i < 0 ? '' : `, step ${i + 1}`
}

/** Shows a block's place on the pages. */
const leadTo = (id: string, viewing: boolean) => {
  const place = viewing ? document.getElementById(anchor(id)) : document.querySelector(`[data-block="${id}"]`)
  place?.scrollIntoView({ block: viewing ? 'start' : 'nearest', behavior: 'smooth' })
}

function Outline({ s }: { s: DocState }) {
  const doc = s.history.now
  const [adding, setAdding] = useState(false)
  const i = doc.blocks.findIndex((b) => b.id === s.selected)
  const changed = new Set(changedRefs(libraryNow(s), doc).map((r) => r.block))
  const missing = new Set(missingRefs(libraryNow(s), doc))
  const todos = todosOf(libraryNow(s), doc)
  const toTranslate = new Set(s.lang === doc.languages[0] ? [] : untranslated(doc, s.lang).map((b) => b.id))
  return (
    <nav className="doc-outline" aria-label="Outline">
      <ol>
        {doc.blocks.map((b) => (
          <li key={b.id}>
            <button className="outline-item" aria-current={b.id === s.selected || undefined} onClick={() => { selectBlock(b.id); leadTo(b.id, !!s.viewing); if (s.viewing) setDocState({ panel: null }) }}>
              <b>{NAMES[b.type]}{changed.has(b.id) && <em className="flag changed-flag">Changed</em>}{missing.has(b.id) && <em className="flag missing-flag">No drawing</em>}{b.type === 'include' && todos.has(b.id) && <em className="flag todo-flag">{todos.get(b.id)} TODO</em>}{toTranslate.has(b.id) && <em className="flag translate-flag">To translate</em>}</b><span>{summary(b, doc, s)}</span>
            </button>
          </li>
        ))}
      </ol>
      {i >= 0 && !s.viewing && (
        <div className="buttons outline-tools">
          <button onClick={() => shiftBlock(doc.blocks[i].id, -1)} disabled={i === 0} aria-label="Move block up">↑ Up</button>
          <button onClick={() => shiftBlock(doc.blocks[i].id, 1)} disabled={i === doc.blocks.length - 1} aria-label="Move block down">↓ Down</button>
          <button className="danger" onClick={() => deleteBlock(doc.blocks[i].id)}>Delete</button>
        </div>
      )}
      {!s.viewing && <div className="add-block">
        <button className="primary wide" aria-expanded={adding} onClick={() => setAdding(!adding)}>{i >= 0 ? 'Add block after this' : 'Add block'}</button>
        {adding && (
          <div className="add-list" role="group" aria-label="Block types">
            {ADDABLE[doc.kind].map((t) => <button key={t} onClick={() => { insertBlock(t); setAdding(false) }}>{NAMES[t]}</button>)}
          </div>
        )}
      </div>}
    </nav>
  )
}

/**
 * The document on the desk. It follows the editor's state when there is time: a long handbook takes a while to lay out,
 * and the field being typed in must not wait for it. Its props stay the same objects until that state or the installed
 * packs change, so other renders of the editor skip it. Styles and drawings come from the packs, not from the props.
 */
function Pages({ s: now, fit, compact }: { s: DocState; fit: number; compact: boolean }) {
  const s = useDeferredValue(now)
  const doc = s.history.now
  const lib = useMemo(() => libraryNow(s), [s.lib, s.history.now]) // eslint-disable-line react-hooks/exhaustive-deps
  const onPick = useCallback((id: string) => { selectBlock(id); if (compact) setDocState({ panel: 'block' }) }, [compact])
  const untranslated = !s.viewing && s.lang !== doc.languages[0], { viewing } = s
  const packs = usePacks()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const options = useMemo(() => ({ screen: true, runningHeader: true, markUntranslated: untranslated, ...(!viewing && { pick: { onPick } }) }), [untranslated, viewing, onPick, packs])
  const ready = useReckoned(doc, lib, packs)
  // Picked in the outline before there were pages: they open there.
  const there = !!ready, picked = useRef(now.selected)
  useEffect(() => { picked.current = now.selected })
  useEffect(() => {
    if (!there || !picked.current) return
    // The breaks between pages are found in several passes, and move everything below them: wait for the last.
    let frame = 0, height = -1, same = 0
    const look = () => {
      const now = document.querySelector('.doc-desk')?.scrollHeight ?? 0
      same = now === height ? same + 1 : 0
      height = now
      if (same < 3) frame = requestAnimationFrame(look)
      else if (picked.current) leadTo(picked.current, !!viewing)
    }
    look()
    return () => cancelAnimationFrame(frame)
  }, [there, viewing])
  const style = useMemo(() => (fit < 1 ? { zoom: fit } : undefined), [fit])
  return (
    <>
      {/* One rule outlines every piece of the picked block, on however many pages. */}
      {now.selected && <style>{`.pickable[data-block="${CSS.escape(now.selected)}"] { outline-color: var(--select); }`}</style>}
      {ready ? <DocumentView doc={ready.doc} lib={ready.lib} lang={s.lang} style={style} options={options} /> : <p className="working" role="status">Working out the forces…</p>}
    </>
  )
}

/**
 * The document once the forces in its figures are known, and until then as it was before: pages are laid out around
 * the forces, and none is shown or printed without them.
 */
function useReckoned(doc: Doc, lib: Library, packs: unknown): { doc: Doc; lib: Library } | null {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- other packs, other forces
  const now = useMemo(() => ({ doc, lib, drawings: forcedIn(lib, doc) }), [doc, lib, packs])
  const known = now.drawings.every((d) => knownLoads(d)), last = useRef<typeof now | null>(null)
  const [, again] = useState(0)
  useEffect(() => {
    if (known) { last.current = now; return }
    let live = true
    // One that fails is tried again as the page is drawn, and shows its error there.
    void Promise.allSettled(now.drawings.map((d) => reckon(d))).then(() => { if (live) { last.current = now; again((n) => n + 1) } })
    return () => { live = false }
  }, [now, known])
  return known ? now : last.current?.doc.id === doc.id ? last.current : null
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>

function Panel({ s, onEditDrawing, onOpenDoc }: { s: DocState } & EditorProps) {
  const doc = s.history.now
  const b = doc.blocks.find((x) => x.id === s.selected)
  return b ? <BlockPanel key={b.id} b={b} s={s} onEditDrawing={onEditDrawing} onOpenDoc={onOpenDoc} /> : <DocPanel doc={doc} s={s} />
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
      <Field label="Style">
        <select value={styleOf(doc.style).id} onChange={(e) => editDoc((d) => ({ ...d, style: e.target.value }))}>
          {styles().map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </Field>
      <p className="hint">{styleOf(doc.style).about}{doc.kind === 'handbook' ? ' Its chapters take the handbook’s style.' : ''}</p>
      {doc.kind === 'handbook' && <CoverFields doc={doc} s={s} />}
      {doc.kind === 'handbook' && <NumberingFields doc={doc} s={s} />}
      <p className="hint">Pick a block on the page or in the outline to change it.</p>
      <Approval doc={doc} s={s} />
    </>
  )
}

const NUMBERED: [Numbered, string][] = [['part', 'Part numbers'], ['module', 'Module numbers'], ['chapter', 'Chapter numbers'], ['figure', 'Figure numbers']]
/** How a handbook writes the numbers of its parts, modules, chapters and figures. */
function NumberingFields({ doc, s }: { doc: Doc; s: DocState }) {
  const w = wordsIn(s.lang), like = exampleNumbers(doc.numbering)
  const set = (of: Numbered, value: string) => editDoc((d) => {
    const next = { ...d.numbering, [of]: value }, out = { ...d }
    if (!value) delete next[of]
    if (Object.keys(next).length) out.numbering = next
    else delete out.numbering
    return out
  }, `numbering ${of}`)
  return (
    <fieldset className="slot">
      <legend>Numbering</legend>
      {NUMBERED.map(([of, label]) => {
        const problem = patternProblem(of, doc.numbering?.[of] ?? '')
        return (
          <div key={of}>
            <Field label={label}><input value={doc.numbering?.[of] ?? ''} maxLength={40} placeholder={DEFAULT_NUMBERING[of]} onChange={(e) => set(of, e.target.value)} /></Field>
            {problem && <p className="error" role="alert">{problem === 'count' ? 'Without {n}, all of them read the same.' : `This can hold ${['{n}', ...NAMES_IN[of].map((x) => `{${x}}`)].join(', ')}.`}</p>}
          </div>
        )
      })}
      <p className="hint">The first ones read: {w.part} {like.part}, {w.module} {like.module}, {w.chapter} {like.chapter}, {w.figure} {like.figure}</p>
      <p className="hint">{'{n}'} counts: {'{n:00}'} writes 01, {'{n:I}'} I, {'{n:A}'} A. {'{part}'}, {'{module}'} and {'{chapter}'} are the number of the one it is in. For H01-1, write modules as H{'{n:00}'} and chapters as {'{module}-{n}'}.</p>
    </fieldset>
  )
}

/** An author's own number of a part, module or chapter; the next one counts on from it. */
function OwnNumber({ b, put }: { b: Extract<Block, { type: 'part' | 'module' | 'include' }>; put: Put }) {
  return (
    <Field label="Number">
      <input value={b.number ?? ''} maxLength={12} placeholder="Automatic" onChange={(e) => put((x) => {
        const out = { ...x } as typeof b
        if (e.target.value) out.number = e.target.value
        else delete out.number
        return out
      }, `${b.id} number`)} />
    </Field>
  )
}

/** A handbook's front cover: who issues it, and a picture with its credit. */
function CoverFields({ doc, s }: { doc: Doc; s: DocState }) {
  const file = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const shown = doc.cover?.picture ? s.lib.pictures.find((p) => p.id === doc.cover!.picture) : undefined
  const choose = async (f?: File) => {
    if (!f) return
    setError('')
    try { if (!(await placeCover(await readPicture(f)))) setError('The picture could not be stored on this device.') }
    catch (e) { setError(e instanceof Error ? e.message : 'That file is not a picture.') }
  }
  return (
    <>
      <h3>Cover</h3>
      <Field label="Organisation">
        <input value={doc.meta.organisation} placeholder="e.g. Mountain rescue, cave section" onChange={(e) => editDoc((d) => ({ ...d, meta: { ...d.meta, organisation: e.target.value } }), 'meta organisation')} />
      </Field>
      {doc.cover?.picture && (shown ? <img className="picture-preview" src={shown.src} alt="" /> : <p className="hint">The cover picture is not stored on this device.</p>)}
      <div className="buttons">
        <button onClick={() => file.current?.click()}>{doc.cover?.picture ? 'Change the cover picture…' : 'Choose a cover picture…'}</button>
        {doc.cover?.picture && <button onClick={() => editDoc((d) => ({ ...d, cover: { credit: d.cover?.credit ?? '' } }))}>Remove cover picture</button>}
      </div>
      <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" aria-label="Cover picture file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void choose(f) }} />
      {error && <p className="error" role="alert">{error}</p>}
      {doc.cover?.picture && (
        <Field label="Cover picture by">
          <input value={doc.cover.credit} placeholder="Who took or made it" onChange={(e) => editDoc((d) => ({ ...d, cover: { ...d.cover, credit: e.target.value } }), 'cover credit')} />
        </Field>
      )}
      <p className="hint">The cover shows the organisation, the style’s logo, the picture and the title. Use only pictures you may publish.</p>
    </>
  )
}

/** One text of a block, in the document's original language. */
function WordsField({ label, value, doc, onChange, area, keyName, refs }: { label: string; value: Words; doc: Doc; onChange: (w: Words) => void; area?: boolean; keyName: string; refs?: boolean }) {
  const s = useDocStore()
  const lang = s?.lang ?? doc.languages[0]
  const original = doc.languages[0]
  const box = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const v = value[lang] ?? ''
  const change = (text: string) => onChange(withText(value, lang, text))
  // A cross-reference goes where the cursor is.
  const insert = (token: string) => {
    const at = box.current?.selectionStart ?? v.length
    change(`${v.slice(0, at)}${token}${v.slice(at)}`)
    requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(at + token.length, at + token.length) })
  }
  const emphasize = (as: Emphasis) => {
    const el = box.current
    const next = toggleEmphasis(v, el?.selectionStart ?? v.length, el?.selectionEnd ?? v.length, as)
    change(next.text)
    requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(next.start, next.end) })
  }
  const keys = (e: KeyEvent) => {
    const as = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && ({ b: 'strong', i: 'em' } as const)[e.key.toLowerCase()]
    if (!as) return
    e.preventDefault()
    emphasize(as)
  }
  const field = area
    ? <textarea ref={box} rows={5} lang={lang} value={v} onChange={(e) => change(e.target.value)} data-key={keyName} onKeyDown={keys} />
    : <input ref={box} lang={lang} value={v} onChange={(e) => change(e.target.value)} data-key={keyName} onKeyDown={keys} />
  const more = refs && s && (
    <>
      <div className="buttons emphasis">
        <button aria-label="Bold" title="Bold (Ctrl+B): **text**" onClick={() => emphasize('strong')}><strong>B</strong></button>
        <button aria-label="Italic" title="Italic (Ctrl+I): *text*" onClick={() => emphasize('em')}><em>I</em></button>
        <span className="hint">**bold**, *italic*</span>
      </div>
      <p className="hint">Web addresses become links; [text](https://…) makes the text one.</p>
      <RefPicker s={s} onInsert={insert} />
    </>
  )
  if (lang === original) return <><Field label={label}>{field}</Field>{more}</>
  return (
    <>
      <Field label={`${label}, ${LANG_NAMES[lang]}`}>
        <span className={`original${value[original] ? '' : ' empty'}`} lang={original}>{value[original] || `Empty in ${LANG_NAMES[original]}`}</span>
        {field}
      </Field>
      {more}
    </>
  )
}

/** Inserts a cross-reference to a figure, chapter or heading. It shows the number, which follows when things move. */
function RefPicker({ s, onInsert }: { s: DocState; onInsert: (token: string) => void }) {
  const doc = s.history.now
  const w = wordsIn(s.lang)
  const lib = libraryNow(s)
  const order = readingOrder(lib, doc)
  const options = [...targetsOf(order)].map(([id, t]) => {
    const text = (x: Words, d: Doc) => plainText(textIn(x, s.lang, d.languages[0]), () => '…')
    if (t.kind === 'chapter') return { id, label: `${w.chapter} ${t.number}${t.doc ? `: ${text(t.doc.title, t.doc)}` : ''}` }
    if (t.kind === 'heading') return { id, label: `${w.quoteOpen}${text(t.text, t.doc)}${w.quoteClose}` }
    if (t.kind !== 'figure') return { id, label: `${w[t.kind]} ${t.number}: ${text(t.text, t.doc)}` }
    const b = t.block
    const caption = b.type === 'figure' ? text(b.caption, t.doc) || stepName(lib, b.ref, s.lang) : b.type === 'compare' ? b.figures.map((f) => text(f.caption, t.doc)).filter(Boolean).join(' | ') : ''
    return { id, label: `${w.figure} ${t.numbers.join(', ')}${caption ? `: ${caption}` : ''}` }
  })
  if (!options.length) return null
  return (
    <label className="field ref-picker">
      <span>Cross-reference</span>
      <select value="" onChange={(e) => { if (e.target.value) onInsert(refToken(e.target.value)) }}>
        <option value="">Insert a reference to…</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  )
}
const stepName = (lib: ReturnType<typeof libraryNow>, ref: FigureRef, lang: Lang) => {
  const d = designFor(lib, ref.design, ref.pin).design
  const st = d?.steps.find((x) => x.id === ref.step)
  return d && st ? designText(d, lang, `${st.id}.title`, st.title) : ''
}

type Put = (fn: (x: Block) => Block, key?: string | null) => void

/** Asks for a picture file and hands over what it holds, scaled down. */
function ChoosePicture({ label, place }: { label: string; place: (p: Picture) => Promise<boolean> }) {
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const choose = async (f: File | undefined) => {
    if (!f) return
    setError('')
    try { if (!(await place(await readPicture(f)))) setError('The picture could not be stored on this device.') }
    catch (e) { setError(e instanceof Error ? e.message : 'That file is not a picture.') }
  }
  return (
    <>
      <button className="wide" onClick={() => file.current?.click()}>{label}</button>
      <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" aria-label="Picture file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void choose(f) }} />
      {error && <p className="error" role="alert">{error}</p>}
    </>
  )
}

/** The pictures in one cell of a table. */
function CellPictures({ b, at, s, put }: { b: Extract<Block, { type: 'table' }>; at: { row: number; col: number }; s: DocState; put: Put }) {
  const shots = b.shots?.[at.row]?.[at.col] ?? []
  return (
    <fieldset className="slot">
      <legend>Row {at.row + 1}, column {at.col + 1}</legend>
      {shots.map((x, i) => {
        const pic = s.lib.pictures.find((p) => p.id === x.picture)
        return (
          <div key={i} className="picture-slot">
            {pic ? <img className="picture-preview" src={pic.src} alt="" /> : <p className="hint">This picture is not stored on this device.</p>}
            <button onClick={() => put((y) => (y.type === 'table' ? withShots(y, at.row, at.col, (now) => now.filter((_, k) => k !== i)) : y))}>Remove picture {shots.length > 1 ? i + 1 : ''}</button>
          </div>
        )
      })}
      <ChoosePicture label={shots.length ? 'Add another picture to this cell…' : 'Put a picture in this cell…'} place={(p) => placePicture(b.id, p, at)} />
    </fieldset>
  )
}

function PictureEditor({ b, s, put }: { b: Extract<Block, { type: 'picture' }>; s: DocState; put: Put }) {
  const doc = s.history.now
  const shown = b.pictures.map((x) => s.lib.pictures.find((p) => p.id === x.picture))
  return (
    <>
      {b.pictures.map((x, i) => (
        <div key={i} className="picture-slot">
          {shown[i] ? <img className="picture-preview" src={shown[i]!.src} alt="" /> : <p className="hint">This picture is not stored on this device.</p>}
          {shown[i] && <span className="hint">{shown[i]!.width} × {shown[i]!.height} pixels{x.crop ? ', cropped' : ''}</span>}
          <div className="buttons">
            {i > 0 && <button aria-label={`Move picture ${i + 1} left`} onClick={() => put((y) => (y.type === 'picture' ? { ...y, pictures: y.pictures.map((p, k, all) => (k === i - 1 ? all[i] : k === i ? all[i - 1] : p)) } : y))}>←</button>}
            <button onClick={() => put((y) => (y.type === 'picture' ? { ...y, pictures: y.pictures.filter((_, k) => k !== i) } : y))}>Remove picture {b.pictures.length > 1 ? i + 1 : ''}</button>
          </div>
        </div>
      ))}
      <ChoosePicture label={b.pictures.length ? 'Add a picture beside it…' : 'Choose a picture…'} place={(p) => placePicture(b.id, p)} />
      <p className="hint">Pictures are scaled down to 2000 pixels and stored without their camera data. Several pictures stand side by side as one figure.</p>
      <WordsField label="Caption" area refs value={b.caption} doc={doc} keyName="caption" onChange={(caption) => put((x) => ({ ...x, caption }) as Block, `${b.id} caption`)} />
      <Field label="Picture by"><input value={b.credit} placeholder="Who took or made it" onChange={(e) => put((x) => ({ ...x, credit: e.target.value }) as Block, `${b.id} credit`)} /></Field>
      <Field label="Width">
        <select value={b.width} onChange={(e) => put((x) => ({ ...x, width: e.target.value as PictureWidth }) as Block)}>
          <option value="full">Across the column</option><option value="wide">Two thirds</option><option value="half">Half</option>
        </select>
      </Field>
      <p className="hint">Use only pictures you may publish: your own, or with the permission of whoever made them.</p>
    </>
  )
}

function ListEditor({ b, doc, put }: { b: Extract<Block, { type: 'list' }>; doc: Doc; put: Put }) {
  const items = (fn: (all: ListItem[]) => ListItem[], key: string | null = null) => put((x) => (x.type === 'list' ? { ...x, items: fn(x.items) } : x), key)
  const level = (i: number, by: number) => items((all) => all.map((x, k) => (k === i ? { ...x, level: Math.max(0, Math.min(2, k === 0 ? 0 : all[k - 1].level + 1, x.level + by)) } : x)))
  return (
    <>
      <label className="check"><input type="checkbox" checked={b.ordered} onChange={(e) => put((x) => ({ ...x, ordered: e.target.checked }) as Block)} /> Numbered</label>
      {b.items.map((it, i) => (
        <div key={i} className={`list-point level-${it.level}`}>
          <WordsField label={`Point ${i + 1}`} value={it.text} doc={doc} keyName={`point ${i}`} onChange={(text) => items((all) => all.map((x, k) => (k === i ? { ...x, text } : x)), `${b.id} point ${i}`)} />
          <div className="buttons">
            <button aria-label={`Move point ${i + 1} out`} disabled={it.level === 0} onClick={() => level(i, -1)}>←</button>
            <button aria-label={`Move point ${i + 1} in`} disabled={i === 0 || it.level >= Math.min(2, b.items[i - 1].level + 1)} onClick={() => level(i, 1)}>→</button>
            {b.items.length > 1 && <button onClick={() => items((all) => all.filter((_, k) => k !== i))}>Remove</button>}
          </div>
        </div>
      ))}
      <button className="wide" onClick={() => items((all) => [...all, { text: {}, level: all[all.length - 1]?.level ?? 0 }])}>Add a point</button>
      <p className="hint">Move a point in to put it under the one above it.</p>
    </>
  )
}

function FactsEditor({ b, doc, put }: { b: Extract<Block, { type: 'facts' }>; doc: Doc; put: Put }) {
  type Row = Extract<Block, { type: 'facts' }>['rows'][number]
  const rows = (fn: (all: Row[]) => Row[], key: string | null = null) => put((x) => (x.type === 'facts' ? { ...x, rows: fn(x.rows) } : x), key)
  return (
    <>
      {b.rows.map((r, i) => (
        <fieldset key={i} className="slot">
          <legend>Fact {i + 1}</legend>
          <WordsField label="Label" value={r.label} doc={doc} keyName={`label ${i}`} onChange={(label) => rows((all) => all.map((x, k) => (k === i ? { ...x, label } : x)), `${b.id} label ${i}`)} />
          <WordsField label="Value" area value={r.value} doc={doc} keyName={`value ${i}`} onChange={(value) => rows((all) => all.map((x, k) => (k === i ? { ...x, value } : x)), `${b.id} value ${i}`)} />
          {b.rows.length > 1 && <button onClick={() => rows((all) => all.filter((_, k) => k !== i))}>Remove this fact</button>}
        </fieldset>
      ))}
      <button className="wide" onClick={() => rows((all) => [...all, { label: {}, value: {} }])}>Add a fact</button>
      <p className="hint">For the head of a chapter: what it applies to, the training module, its authors and reviewers, its date and sources.</p>
    </>
  )
}

function GlossaryEditor({ b, doc, put }: { b: Extract<Block, { type: 'glossary' }>; doc: Doc; put: (fn: (x: Block) => Block, key?: string | null) => void }) {
  const entries = (fn: (e: Extract<Block, { type: 'glossary' }>['entries']) => Extract<Block, { type: 'glossary' }>['entries'], key: string | null = null) =>
    put((x) => (x.type === 'glossary' ? { ...x, entries: fn(x.entries) } : x), key)
  return (
    <>
      {b.entries.map((e, i) => (
        <fieldset key={i} className="slot">
          <legend>Term {i + 1}</legend>
          <WordsField label="Term" value={e.term} doc={doc} keyName={`term ${i}`} onChange={(term) => entries((all) => all.map((x, k) => (k === i ? { ...x, term } : x)), `${b.id} term ${i}`)} />
          <WordsField label="Meaning" area value={e.text} doc={doc} keyName={`meaning ${i}`} onChange={(text) => entries((all) => all.map((x, k) => (k === i ? { ...x, text } : x)), `${b.id} text ${i}`)} />
          {b.entries.length > 1 && <button onClick={() => entries((all) => all.filter((_, k) => k !== i))}>Remove this term</button>}
        </fieldset>
      ))}
      <button className="wide" onClick={() => entries((all) => [...all, { term: {}, text: {} }])}>Add a term</button>
      <p className="hint">Terms are listed alphabetically in the language the document is read in.</p>
    </>
  )
}

function BlockPanel({ b, s, onEditDrawing, onOpenDoc }: { b: Block; s: DocState; onEditDrawing: EditorProps['onEditDrawing']; onOpenDoc: EditorProps['onOpenDoc'] }) {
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
      case 'paragraph': return <WordsField label="Text" area refs value={b.text} doc={doc} keyName="text" onChange={(text) => put((x) => ({ ...x, text }) as Block, typed('text'))} />
      case 'callout': return (
        <>
          <Field label="Kind">
            <select value={b.tone} onChange={(e) => put((x) => ({ ...x, tone: e.target.value as CalloutTone }) as Block)}>
              <option value="warning">Warning</option><option value="note">Note</option><option value="tip">Tip</option>
            </select>
          </Field>
          <WordsField label="Text" area refs value={b.text} doc={doc} keyName="text" onChange={(text) => put((x) => ({ ...x, text }) as Block, typed('text'))} />
          <p className="hint">The words are yours: RopeCanvas does not rate methods.</p>
        </>
      )
      case 'todo': return (
        <>
          <WordsField label="To write or settle" area refs value={b.text} doc={doc} keyName="text" onChange={(text) => put((x) => ({ ...x, text }) as Block, typed('text'))} />
          <p className="hint">A TODO prints with the document. Delete it when it is done.</p>
        </>
      )
      case 'figure': return (
        <>
          <FigureSlot block={b.id} at={b.ref} s={s} onPick={() => setDocState({ picking: { block: b.id, slot: 0 } })} onEditDrawing={onEditDrawing} />
          <WordsField label="Caption" value={b.caption} doc={doc} keyName="caption" onChange={(caption) => put((x) => ({ ...x, caption }) as Block, typed('caption'))} />
          <ForcesField value={b} onChange={(v) => put((x) => ({ ...x, ...v }) as Block)} />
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
              <ForcesField value={f} onChange={(v) => put((x) => (x.type === 'compare' ? { ...x, figures: x.figures.map((g, k) => (k === i ? { ...g, ...v } : g)) } : x))} />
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
            {d && <ForcesField value={b} onChange={(v) => put((x) => ({ ...x, ...v }) as Block)} />}
            <p className="hint">Shows every step of the design, as its sheet does.</p>
          </>
        )
      }
      case 'table': return <TableEditor b={b} s={s} put={put} />
      case 'equipment': return <p className="hint">Lists the equipment of every drawing in the document.</p>
      case 'contents': {
        const levels = doc.kind === 'handbook' ? ['Chapters', 'Chapters and sections', 'Chapters, sections and subsections'] : ['Sections', 'Sections and subsections', 'Headings of all levels']
        return (
          <>
            <Field label="Lists">
              <select value={b.depth ?? 2} onChange={(e) => {
                const depth = Number(e.target.value)
                put(() => ({ type: 'contents', id: b.id, ...(depth === 1 || depth === 3 ? { depth } : {}) }))
              }}>
                {levels.map((l, i) => <option key={l} value={i + 1}>{l}</option>)}
              </select>
            </Field>
            <p className="hint">{doc.kind === 'handbook' ? 'Parts and modules are always listed. ' : ''}In the PDF and the web page, each entry leads to its place.</p>
          </>
        )
      }
      case 'revisions': return <p className="hint">Lists the document's releases: number, date, who approved it and what changed. Approve the document to add one.</p>
      case 'pageBreak': return <p className="hint">The next block starts on a new page when printed.</p>
      case 'include': {
        const { doc: d, changed } = docFor(s.lib, b.doc, b.pin)
        return (
          <>
            <p>{d ? <b>{textIn(d.title, s.lang, d.languages[0]) || 'Untitled notice'}</b> : b.doc ? 'This notice is no longer stored.' : 'No notice yet.'}</p>
            <Pinned block={b.id} pin={b.pin} changed={changed} what="notice" />
            <div className="buttons">
              <button onClick={() => setDocState({ picking: { block: b.id, slot: 0 } })}>{d ? 'Choose another notice' : 'Choose a notice'}</button>
              {d && <button onClick={() => onOpenDoc(d.id)}>Open the notice</button>}
            </div>
            {doc.blocks.some((x) => x.type === 'module') && (
              <label className="check"><input type="checkbox" checked={!!b.endsModule} onChange={(e) => put((x) => {
                const out = { ...x } as Extract<Block, { type: 'include' }>
                if (e.target.checked) out.endsModule = true
                else delete out.endsModule
                return out
              })} /> Stands after the module, not in it</label>
            )}
            {doc.kind === 'handbook' && <OwnNumber b={b} put={put} />}
            <p className="hint">The notice is the chapter: its figures are numbered by chapter, and changes to it show here. Approve a notice before the handbook, so the handbook holds its approved release.</p>
          </>
        )
      }
      case 'part': case 'module': return (
        <>
          <WordsField label="Title" value={b.text} doc={doc} keyName="text" onChange={(text) => put((x) => ({ ...x, text }) as Block, typed('text'))} />
          <OwnNumber b={b} put={put} />
          <p className="hint">{b.type === 'part'
            ? 'Holds the modules and chapters up to the next part, which are numbered anew in it. Parts and modules are optional: a handbook can have either without the other.'
            : 'Holds the chapters up to the next module or part, and numbers them within it: 2.1, 2.2. Modules and parts are optional: a handbook can have either without the other.'}</p>
          <p className="hint">Leave the number empty to count on from the one before, or give your own, such as {b.type === 'part' ? 'III' : '0'}: the next one counts on from it.</p>
        </>
      )
      case 'glossary': return <GlossaryEditor b={b} doc={doc} put={put} />
      case 'picture': return <PictureEditor b={b} s={s} put={put} />
      case 'list': return <ListEditor b={b} doc={doc} put={put} />
      case 'facts': return <FactsEditor b={b} doc={doc} put={put} />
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

/** Whether a figure shows forces. What they come from is set in the drawing. */
function ForcesField({ value: { loads, shows }, onChange }: { value: Forced; onChange: (v: Forced) => void }) {
  return (
    <>
      <Field label="Forces">
        <select value={loads ?? ''} onChange={(e) => onChange({ loads: (e.target.value || undefined) as LoadsShown | undefined })}>
          <option value="">Not shown</option><option value="drawn">On the drawing as drawn</option><option value="rest">On the system under load</option>
        </select>
      </Field>
      {loads && <>
        <ForceKinds value={shows ?? USUAL_FORCES} onChange={(v) => onChange({ shows: isUsual(v) ? undefined : v })} />
        <p className="hint">An estimate, which the document says too. Weights, pulls and rope stretch are set in the drawing, under Simulation. There, single items can also always or never show their force.</p>
      </>}
    </>
  )
}

function FigureSlot({ block, at, s, onPick, onEditDrawing }: { block: string; at: FigureRef; s: DocState; onPick: () => void; onEditDrawing: EditorProps['onEditDrawing'] }) {
  const { design: d, changed } = designFor(s.lib, at.design, at.pin)
  const step = d?.steps.find((x) => x.id === at.step) ?? d?.steps[0]
  return (
    <div className="figure-slot">
      {d && step ? <Thumb design={d} step={step} /> : <p className="hint">No drawing yet.</p>}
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
function Pinned({ block, pin, changed, what = 'drawing' }: { block: string; pin?: number; changed: boolean; what?: 'drawing' | 'notice' }) {
  if (pin === undefined) return null
  return (
    <div className={`pinned${changed ? ' is-changed' : ''}`}>
      <p>Shows release {pin} of the {what}{changed ? ', which has changed since.' : '.'}</p>
      {changed && <button onClick={() => showCurrentDrawings(block)}>Use the current {what}</button>}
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
  const broken = brokenRefs(lib, doc)
  const todos = [...todosOf(lib, doc).values()].reduce((a, n) => a + n, 0)
  const unapproved = doc.blocks.flatMap((b) => {
    if (b.type !== 'include') return []
    const d = lib.docs.find((x) => x.id === b.doc)
    return d && d.meta.status !== 'approved' ? [`“${textIn(d.title, s.lang, d.languages[0]) || 'Untitled notice'}”`] : []
  })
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
          {unapproved.length > 0 && <p className="hint warn">Not approved yet: {unapproved.join(', ')}. Approve {unapproved.length === 1 ? 'it' : 'them'} first, or the handbook holds {unapproved.length === 1 ? 'its' : 'their'} draft.</p>}
          {todos > 0 && <p className="hint warn">{todos === 1 ? 'One TODO is' : `${todos} TODOs are`} still open.</p>}
          {broken.length > 0 && <p className="hint warn">{broken.length === 1 ? 'One cross-reference points' : `${broken.length} cross-references point`} to something no longer in the document.</p>}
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

function TableEditor({ b, s, put }: { b: Extract<Block, { type: 'table' }>; s: DocState; put: Put }) {
  const doc = s.history.now, lang = s.lang
  const [cell, setCell] = useState<{ row: number; col: number } | null>(null)
  const original = doc.languages[0]
  const cols = Math.max(1, ...b.rows.map((r) => r.length))
  const rows = (fn: (r: Words[][]) => Words[][]) => put((x) => (x.type === 'table' ? trimShots({ ...x, rows: fn(x.rows) }) : x))
  const at = cell && cell.row < b.rows.length && cell.col < cols ? cell : null
  return (
    <>
      <div className="table-edit" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {b.rows.map((r, i) => Array.from({ length: cols }, (_, j) => (
          <textarea
            key={`${i} ${j}`} aria-label={`Row ${i + 1}, column ${j + 1}`} rows={Math.max(1, (r[j]?.[lang] ?? '').split('\n').length)} onFocus={() => setCell({ row: i, col: j })}
            className={`${i === 0 ? 'head' : ''}${at?.row === i && at.col === j ? ' picked' : ''}${b.shots?.[i]?.[j]?.length ? ' shows' : ''}`} value={r[j]?.[lang] ?? ''} placeholder={lang === original ? '' : r[j]?.[original] ?? ''}
            onChange={(e) => put((x) => (x.type === 'table' ? { ...x, rows: x.rows.map((rr, k) => (k === i ? Array.from({ length: cols }, (_, c) => (c === j ? withText(rr[c] ?? {}, lang, e.target.value) : rr[c] ?? {})) : rr)) } : x), `${b.id} cell ${i} ${j}`)}
          />
        )))}
      </div>
      <p className="hint">The first row is the header. It shows again on each page the table runs over. Write **bold** and *italic*.</p>
      <div className="buttons">
        <button onClick={() => rows((r) => [...r, Array.from({ length: cols }, () => ({}))])}>Add row</button>
        <button onClick={() => rows((r) => r.map((row) => [...row, {}]))}>Add column</button>
        {b.rows.length > 1 && <button onClick={() => rows((r) => r.slice(0, -1))}>Remove last row</button>}
        {cols > 1 && <button onClick={() => rows((r) => r.map((row) => row.slice(0, cols - 1)))}>Remove last column</button>}
      </div>
      {at ? <CellPictures key={`${at.row} ${at.col}`} b={b} at={at} s={s} put={put} /> : <p className="hint">Pick a cell to put a picture in it.</p>}
      {b.shots && (
        <Field label="Size of the pictures">
          <select value={b.shotSize ?? 'medium'} onChange={(e) => put((x) => ({ ...x, shotSize: e.target.value as ShotSize }) as Block)}>
            <option value="small">Small, for symbols</option><option value="medium">Medium</option><option value="large">Large</option>
          </select>
        </Field>
      )}
    </>
  )
}

/** Picks a design, and for a figure one of its steps. */
function FigurePicker({ s }: { s: DocState }) {
  const ref = useRef<HTMLDialogElement>(null)
  const doc = s.history.now
  const b = doc.blocks.find((x) => x.id === s.picking!.block)
  const [design, setDesign] = useState<Design | null>(null)
  const [query, setQuery] = useState('')
  const words = useMemo(() => wordsOf(query), [query])
  const folds = useFolds('picker', !!words.length)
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
      if (x.type === 'method') return { type: 'method', id: x.id, design: d.id, ...(x.loads && { loads: x.loads }), ...(x.shows && { shows: x.shows }) }
      return x
    })
    ref.current?.close()
  }
  if (b.type === 'include') {
    const inBook = new Set(docRefs(doc).map((x) => x.doc))
    const notices = byName(s.lib.docs.filter((x) => x.kind === 'notice' && x.id !== doc.id && find(words, findableDoc(x))), docTitle)
    const shelves: Shelf<Doc>[] = [
      { key: 'new', title: 'Not in this handbook', items: notices.filter((x) => !inBook.has(x.id)) },
      { key: 'in', title: 'Chapters of this handbook', items: notices.filter((x) => inBook.has(x.id)) },
    ].filter((x) => x.items.length)
    const chosen = (id: string) => { editBlock(b.id, (x) => (x.type === 'include' ? { type: 'include', id: x.id, doc: id, ...(x.endsModule ? { endsModule: x.endsModule } : {}), ...(x.number ? { number: x.number } : {}) } : x)); ref.current?.close() }
    return (
      <dialog ref={ref} className="designs picker" aria-label="Choose a notice" onClose={() => setDocState({ picking: null })}>
        <div className="dialog-top"><h1>Choose a notice for the chapter</h1><button onClick={() => ref.current!.close()}>Cancel</button></div>
        <SearchBar label="Find a notice" query={query} onQuery={setQuery} focus />
        <div className="dialog-body">
          {notices.length === 0 && <p className="hint">{query ? `No notice matches “${query}”.` : 'There are no notices yet. Write one first, then add it here as a chapter.'}</p>}
          {shelves.map((shelf) => (
            <Group key={shelf.key} title={shelf.title} count={shelf.items.length} fold={{ key: shelf.key, folds }} searching={!!words.length}>
              <ul className="doc-list">{shelf.items.map((x) => (
                <li key={x.id}>
                  <button className="design" onClick={() => chosen(x.id)}>
                    <b><Found text={textIn(x.title, s.lang, x.languages[0]) || 'Untitled notice'} words={words} /></b>
                    <span>{x.blocks.length} {x.blocks.length === 1 ? 'block' : 'blocks'}, {x.meta.status === 'approved' ? 'approved' : 'draft'}</span>
                  </button>
                </li>
              ))}</ul>
            </Group>
          ))}
        </div>
      </dialog>
    )
  }
  const whole = b.type === 'method'
  const used = new Set(designRefs(doc).map((x) => x.design)), found = s.lib.designs.filter((d) => find(words, findableDesign(d)))
  const drawings: Shelf<Design>[] = [
    { key: 'used', title: 'In this document', items: found.filter((d) => used.has(d.id)) },
    { key: 'other', title: 'Other designs', items: found.filter((d) => !used.has(d.id)) },
  ].filter((x) => x.items.length)
  return (
    <dialog ref={ref} className="designs picker" aria-label="Choose a drawing" onClose={() => setDocState({ picking: null })}>
      <div className="dialog-top">
        <h1>{design && !whole ? `Choose a step of “${design.title || 'Untitled method'}”` : whole ? 'Choose a design' : 'Choose a drawing'}</h1>
        {design && <button onClick={() => setDesign(null)}>All designs</button>}
        <button onClick={() => ref.current!.close()}>Cancel</button>
      </div>
      {!(design && !whole) && <SearchBar label="Find a drawing" query={query} onQuery={setQuery} focus />}
      <div className="dialog-body">
        {design && !whole
          ? <ul className="design-list">{design.steps.map((st, i) => (
              <li key={st.id}><button className="design" onClick={() => choose(design, st.id)}><Thumb design={design} step={st} /><b>{i + 1}. {st.title || `Step ${i + 1}`}</b></button></li>
            ))}</ul>
          : <>
              {found.length === 0 && <p className="hint">{query ? `No drawing matches “${query}”.` : 'There are no designs yet. Draw one first, then add it here.'}</p>}
              {drawings.map((shelf) => (
                <Group key={shelf.key} title={shelf.title} count={shelf.items.length} fold={{ key: shelf.key, folds }} searching={!!words.length}>
                  <ul className="design-list">{shelf.items.map((d) => (
                    <li key={d.id}>
                      <button className="design" title={designTitle(d)} onClick={() => (whole || d.steps.length === 1 ? choose(d) : setDesign(d))}>
                        <Thumb design={d} step={d.steps[0]} /><b><Found text={designTitle(d)} words={words} /></b><span>{d.steps.length} {d.steps.length === 1 ? 'step' : 'steps'}</span>
                      </button>
                    </li>
                  ))}</ul>
                </Group>
              ))}
            </>}
      </div>
    </dialog>
  )
}
