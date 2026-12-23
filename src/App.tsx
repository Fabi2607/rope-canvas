import { useCallback, useEffect, useState } from 'react'
import { DocumentEditor } from './document/Editor'
import { closeDoc, getDocState, openDoc, refreshLibrary, setDocState, useDocStore } from './document/store'
import { Canvas } from './editor/Canvas'
import { DesignsDialog } from './editor/DesignsDialog'
import { Dock, Drawer } from './editor/Dock'
import { useCompact } from './editor/device'
import { Inspector } from './editor/Inspector'
import { TranslatePanel } from './editor/Translate'
import { Library } from './editor/Library'
import { LoadPanel } from './editor/LoadPanel'
import { Steps } from './editor/Steps'
import { Toolbar } from './editor/Toolbar'
import { TopBar } from './editor/TopBar'
import { getState, goToStep, openDesign, set, translating, useStore } from './editor/store'
import { fitView } from './editor/view'
import { zRigExample } from './examples/z-rig'
import type { Doc } from './model/documents'
import type { Design, Lang } from './model/types'
import { Sheet } from './sheet/Sheet'
import { listDesigns, loadDesign, loadDoc, loadLibrary, saveDesign, saveDoc, saveVersion } from './storage/db'
import { usePacks } from './packs/content'

const LAST = 'rope-canvas-last-design'
/** Set while a document is open, so the app opens it again. */
const LAST_DOC = 'rope-canvas-last-document'
const VERSION_EVERY = 3 * 60_000

async function saveNow(): Promise<void> {
  const d = getState().history.now
  try {
    await saveDesign(d)
    localStorage.setItem(LAST, d.id)
    if (getState().history.now === d) set({ saving: 'saved' })
  } catch { set({ saving: 'failed' }) }
}

async function saveDocNow(): Promise<void> {
  const s = getDocState()
  if (!s) return
  const d = s.history.now
  try {
    await saveDoc(d)
    localStorage.setItem(LAST_DOC, d.id)
    if (getDocState()?.history.now === d) setDocState({ saving: 'saved' })
  } catch { setDocState({ saving: 'failed' }) }
}

/** Opens a document with everything it can refer to, as stored now. */
async function showDoc(d: Doc): Promise<void> {
  const lib = await loadLibrary()
  openDoc(d, { ...lib, docs: lib.docs.filter((x) => x.id !== d.id) })
  localStorage.setItem(LAST_DOC, d.id)
}

async function startDoc(): Promise<void> {
  const id = localStorage.getItem(LAST_DOC)
  if (!id) return
  try { const d = await loadDoc(id); if (d) await showDoc(d) } catch { /* the drawing editor opens instead */ }
}

async function start(): Promise<Design> {
  try {
    const last = localStorage.getItem(LAST)
    const d = (last && (await loadDesign(last))) || (await listDesigns())[0]
    if (d) { await saveVersion(d); return d }
  } catch { set({ saving: 'failed' }) }
  return zRigExample()
}

export function App() {
  // Installing or removing a content pack changes what devices and styles look like: everything renders again.
  usePacks()
  const store = useStore()
  const { history, mode, message, stepId } = store
  const compact = useCompact()
  const [ready, setReady] = useState(false)
  const [designs, setDesigns] = useState<false | 'mine' | 'docs'>(false)
  const doc = useDocStore()
  // Drawing for the open document: the drawing editor shows, with a way back.
  const [drawing, setDrawing] = useState(false)
  const now = history.now
  const docNow = doc?.history.now

  useEffect(() => {
    let live = true
    void start().then(async (d) => { if (!live) return; openDesign(d); await startDoc(); if (live) setReady(true) })
    return () => { live = false }
  }, [])

  // The canvas changes size when the layout does.
  const drawn = !doc || drawing
  useEffect(() => { if (ready && mode !== 'sheet' && drawn) fitView() }, [ready, mode, now.id, compact, drawn])
  // Picking a step in the steps panel shows it.
  useEffect(() => { if (getState().panel === 'steps') set({ panel: null }) }, [stepId])

  useEffect(() => {
    if (!ready) return
    set({ saving: 'saving' })
    const t = setTimeout(saveNow, 300)
    return () => clearTimeout(t)
  }, [now, ready])

  useEffect(() => {
    if (!ready || !docNow) return
    setDocState({ saving: 'saving' })
    const t = setTimeout(saveDocNow, 300)
    return () => clearTimeout(t)
  }, [docNow, ready])

  useEffect(() => {
    if (!ready) return
    const leave = () => { if (document.visibilityState === 'hidden') { void saveNow(); void saveDocNow() } }
    const hide = () => { void saveNow(); void saveDocNow() }
    const tick = setInterval(() => { saveVersion(getState().history.now).catch(() => undefined) }, VERSION_EVERY)
    document.addEventListener('visibilitychange', leave)
    window.addEventListener('pagehide', hide)
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', leave); window.removeEventListener('pagehide', hide) }
  }, [ready])

  const open = useCallback(async (d: Design) => {
    const before = getState().history.now
    try { await saveDesign(before); await saveVersion(before) } catch { set({ saving: 'failed' }); return }
    await saveDocNow()
    closeDoc()
    localStorage.removeItem(LAST_DOC)
    setDrawing(false)
    openDesign(d)
    requestAnimationFrame(fitView)
  }, [])
  const openDocument = useCallback(async (d: Doc) => {
    await saveDocNow()
    try { await saveDesign(getState().history.now) } catch { set({ saving: 'failed' }) }
    await showDoc(d)
    setDrawing(false)
  }, [])
  /** From a handbook to one of its chapters. */
  const openDocById = useCallback(async (id: string) => {
    const d = await loadDoc(id)
    if (d) await openDocument(d)
    else set({ message: 'That notice is no longer stored.' })
  }, [openDocument])
  /** From a document to one of its drawings, at a step. */
  const editDrawing = useCallback(async (id: string, step?: string, lang?: Lang) => {
    await saveDocNow()
    const d = id === getState().history.now.id ? getState().history.now : await loadDesign(id)
    if (!d) { set({ message: 'That drawing is no longer stored.' }); return }
    if (d !== getState().history.now) { await saveNow(); openDesign(d) }
    if (step && d.steps.some((x) => x.id === step)) goToStep(step)
    // Translating from a document opens the drawing in that language, so its words can be translated too.
    set({ mode: 'draw', lang: lang && lang !== (d.language ?? 'en') ? lang : null })
    setDrawing(true)
  }, [])
  /** Back to the document, showing the drawing as it is now. */
  const back = useCallback(async () => {
    await saveNow()
    const s = getDocState()
    if (s) { const lib = await loadLibrary(); refreshLibrary({ ...lib, docs: lib.docs.filter((x) => x.id !== s.history.now.id) }) }
    setDrawing(false)
  }, [])
  const close = useCallback(() => setDesigns(false), [])
  const showDesigns = async () => { await saveNow(); await saveDocNow(); setDesigns(doc && !drawing ? 'docs' : 'mine') }

  if (!ready) return <p className="loading">Opening your last design…</p>
  return (
    <div className="app">
      {doc && !drawing ? <DocumentEditor onDesigns={showDesigns} onEditDrawing={editDrawing} onOpenDoc={openDocById} /> : <>
      <TopBar onDesigns={showDesigns} onBack={doc ? back : undefined} />
      {mode === 'sheet' ? <Sheet /> : (
        compact ? (
          <main className="studio compact">
            <div className="stage"><Canvas /><Toolbar /><Drawer /></div>
            <Dock />
          </main>
        ) : (
          <main className={`studio ${mode}`}>
            {mode !== 'loads' && <Library />}
            <div className="stage"><Canvas /><Toolbar /></div>
            {mode === 'loads' ? <LoadPanel /> : translating(store) ? <TranslatePanel /> : <Inspector />}
            <Steps />
          </main>
        )
      )}
      </>}
      {designs && <DesignsDialog onClose={close} onOpen={open} onOpenDoc={openDocument} currentDoc={doc && !drawing ? doc.history.now.id : undefined} tab={designs} />}
      {message && <p className="toast" role="status">{message}</p>}
    </div>
  )
}
