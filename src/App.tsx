import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { DocumentEditor } from './document/Editor'
import { closeDoc, getDocState, libraryNow, openDoc, refreshLibrary, setDocState, showLanguage, useDocStore } from './document/store'
import { Canvas } from './editor/Canvas'
import { DesignsDialog } from './editor/DesignsDialog'
import { ConflictDialog } from './editor/importing'
import { Dock, Drawer } from './editor/Dock'
import { useCompact } from './editor/device'
import { Inspector } from './editor/Inspector'
import { TranslatePanel } from './editor/Translate'
import { Library } from './editor/Library'
import { LoadPanel } from './editor/LoadPanel'
import { Steps } from './editor/Steps'
import { Toolbar } from './editor/Toolbar'
import { TopBar } from './editor/TopBar'
import { ViewPanel } from './editor/ViewPanel'
import { getState, goToStep, openDesign, say, set, setMode, translating, useStore } from './editor/store'
import { currentHash, parseHash, parseManual, syncAddress, type ExampleLink } from './editor/links'
import { fitView } from './editor/view'
import { zRigExample } from './examples/z-rig'
import { copyOfBundle, type Doc } from './model/documents'
import type { Design, Lang } from './model/types'
import { Sheet } from './sheet/Sheet'
import { importLibrary, listDesigns, loadDesign, loadDoc, loadLibrary, saveDesign, saveDoc, saveVersion } from './storage/db'
import { packsLoaded, usePacks } from './packs/content'

// Loaded on demand, so it does not slow down starting the app.
const Manual = lazy(() => import('./manual/Manual'))

const LAST = 'rope-canvas-last-design'
/** Set while a document is open, so the app opens it again. */
const LAST_DOC = 'rope-canvas-last-document'
const VERSION_EVERY = 3 * 60_000

/** Stores the open drawing. An example that is only looked at is not the user's, and is not stored. */
async function saveNow(): Promise<void> {
  if (getState().viewing) return
  const d = getState().history.now
  try {
    await saveDesign(d)
    localStorage.setItem(LAST, d.id)
    if (!getDocState()) localStorage.removeItem(LAST_DOC)
    if (getState().history.now === d) set({ saving: 'saved' })
  } catch { set({ saving: 'failed' }) }
}

/** Leaves the open drawing, stored with a version to go back to. */
async function leaveDrawing(): Promise<boolean> {
  const { history: { now: before }, viewing: only } = getState()
  if (only) return true
  try { await saveDesign(before); await saveVersion(before); return true } catch { set({ saving: 'failed' }); return false }
}

async function saveDocNow(): Promise<void> {
  const s = getDocState()
  if (!s || s.viewing) return
  const d = s.history.now
  try {
    await saveDoc(d)
    localStorage.setItem(LAST_DOC, d.id)
    if (getDocState()?.history.now === d) setDocState({ saving: 'saved' })
  } catch { setDocState({ saving: 'failed' }) }
}

/** Stores the document that is looked at, with its chapters and drawings, and lets the user change it. */
async function keepDoc(): Promise<void> {
  const s = getDocState()
  if (!s?.viewing) return
  try {
    await importLibrary(libraryNow(s))
    const lib = await loadLibrary()
    setDocState({ viewing: null, lib: { ...lib, docs: lib.docs.filter((x) => x.id !== s.history.now.id) } })
    say('This copy is yours to change. It is in Documents, and its drawings in My designs.')
  } catch { say('The copy could not be stored on this device.') }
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

/** For a program that the app is built into: what it shows above the app gets these, to open what it brings. */
export interface HostProps {
  onOpen: (d: Design) => Promise<void>
  onOpenDoc: (d: Doc) => Promise<void>
  /** One of the drawings of the open document. */
  onEditDrawing: (id: string) => Promise<void>
}

export function App({ host: Host }: { host?: ComponentType<HostProps> }) {
  // Installing or removing a content pack changes what devices and styles look like: everything renders again.
  usePacks()
  const store = useStore()
  const { history, mode, message, stepId, viewing, manual } = store
  const compact = useCompact()
  const [ready, setReady] = useState(false)
  const [designs, setDesigns] = useState<false | 'mine' | 'docs' | 'examples'>(false)
  const doc = useDocStore()
  // Drawing for the open document: the drawing editor shows, with a way back.
  const [drawing, setDrawing] = useState(false)
  const now = history.now
  const docNow = doc?.history.now, viewingDoc = !!doc?.viewing

  const drawn = !doc || drawing
  useEffect(() => { if (ready && mode !== 'sheet' && drawn) fitView() }, [ready, mode, now.id, drawn])
  // Picking a step in the steps panel shows it.
  useEffect(() => { if (getState().panel === 'steps') set({ panel: null }) }, [stepId])

  useEffect(() => {
    if (!ready || viewing) return
    set({ saving: 'saving' })
    const t = setTimeout(saveNow, 300)
    return () => clearTimeout(t)
  }, [now, ready, viewing])

  useEffect(() => {
    if (!ready || !docNow || viewingDoc) return
    setDocState({ saving: 'saving' })
    const t = setTimeout(saveDocNow, 300)
    return () => clearTimeout(t)
  }, [docNow, ready, viewingDoc])

  useEffect(() => {
    if (!ready) return
    const leave = () => { if (document.visibilityState === 'hidden') { void saveNow(); void saveDocNow() } }
    const hide = () => { void saveNow(); void saveDocNow() }
    const tick = setInterval(() => { if (!getState().viewing) saveVersion(getState().history.now).catch(() => undefined) }, VERSION_EVERY)
    document.addEventListener('visibilitychange', leave)
    window.addEventListener('pagehide', hide)
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', leave); window.removeEventListener('pagehide', hide) }
  }, [ready])

  const open = useCallback(async (d: Design, view: string | null = null) => {
    if (!(await leaveDrawing())) return
    await saveDocNow()
    closeDoc()
    // After an example that was only looked at, the app opens again with what was open before it.
    if (!view) localStorage.removeItem(LAST_DOC)
    setDrawing(false)
    openDesign(d, view)
    requestAnimationFrame(fitView)
  }, [])
  const openDocument = useCallback(async (d: Doc) => {
    await saveDocNow()
    await saveNow()
    await showDoc(d)
    setDrawing(false)
  }, [])
  /**
   * Shows an example, a drawing or a document, without storing it. It has ids of its own already, so the user can make
   * what is shown their own as it is. The examples are loaded on demand, so they do not slow down starting the app.
   */
  const viewExample = useCallback(async (id: string): Promise<boolean> => {
    await packsLoaded().catch(() => undefined)
    const { copyOfExample, docExamples, examples } = await import('./cases/examples')
    const e = examples().find((x) => x.id === id), x = docExamples().find((y) => y.id === id)
    if (e) await open(copyOfExample(e), id)
    else if (x) {
      const { lib, root } = copyOfBundle(x.lib, x.root)
      await saveDocNow()
      await saveNow()
      openDoc(lib.docs.find((d) => d.id === root)!, { ...lib, docs: lib.docs.filter((d) => d.id !== root) }, id)
      setDrawing(false)
    } else say('This link leads to an example that is not here. It may belong to a content pack that is not installed or is turned off.')
    return !!(e || x)
  }, [open])
  /** Shows what a link leads to. An example that is open already stays open. */
  const follow = useCallback(async (link: ExampleLink) => {
    if ((getDocState() ?? getState()).viewing !== link.id && !(await viewExample(link.id))) return
    setDesigns(false)
    const doc = getDocState()
    if (doc) { const { languages } = doc.history.now; showLanguage(link.lang && languages.includes(link.lang) ? link.lang : languages[0]); return }
    const d = getState().history.now
    goToStep((d.steps[(link.step ?? 1) - 1] ?? d.steps[0]).id)
    setMode(link.mode ?? 'draw')
    set({ lang: link.lang && d.translations?.[link.lang] ? link.lang : null })
  }, [viewExample])

  // The user's last work opens first, and what a link leads to over it, so that closing the link leads back there.
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    const link = parseHash(location.hash), chapter = parseManual(location.hash)
    void start().then(async (d) => { openDesign(d); if (link) await follow(link); if (!link || !currentHash()) await startDoc(); set({ manual: chapter }); setReady(true) })
  }, [follow])
  useEffect(() => {
    if (!ready) return
    // A link entered while the app is open. Links within a document change the address too: the example's comes back.
    const onHash = () => {
      const chapter = parseManual(location.hash)
      if (chapter !== null) { set({ manual: chapter }); return }
      const link = parseHash(location.hash)
      // An example shows in place of the manual.
      if (link) set({ manual: null })
      if (link && location.hash !== currentHash()) void follow(link).finally(syncAddress)
      else syncAddress()
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [ready, follow])
  useEffect(() => { if (ready) syncAddress() })
  useEffect(() => {
    if (!ready) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || (e.target instanceof Element && e.target.closest('input, textarea, select, dialog'))) return
      e.preventDefault()
      set({ manual: '' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready])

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
  const showDesigns = async () => { await saveNow(); await saveDocNow(); setDesigns((doc && !drawing ? doc.viewing : viewing) ? 'examples' : doc && !drawing ? 'docs' : 'mine') }

  if (!ready) return <p className="loading">Opening your last design…</p>
  return (
    <div className="app">
      {Host && <Host onOpen={open} onOpenDoc={openDocument} onEditDrawing={editDrawing} />}
      {doc && !drawing ? <DocumentEditor onKeep={keepDoc} onDesigns={showDesigns} onEditDrawing={editDrawing} onOpenDoc={openDocById} /> : <>
      <TopBar onDesigns={showDesigns} onBack={doc ? back : undefined} />
      {mode === 'sheet' ? <Sheet /> : (
        compact ? (
          <main className="studio compact">
            {/* The key keeps the canvas, and a rope half drawn on it, when the layout changes. */}
            <div key="stage" className="stage"><Canvas /><Toolbar /><Drawer /></div>
            <Dock />
          </main>
        ) : (
          <main className={`studio ${mode}${viewing ? ' viewing' : ''}`}>
            {mode !== 'loads' && !viewing && <Library />}
            <div key="stage" className="stage"><Canvas /><Toolbar /></div>
            {mode === 'loads' ? <LoadPanel /> : viewing ? <ViewPanel /> : translating(store) ? <TranslatePanel /> : <Inspector />}
            <Steps />
          </main>
        )
      )}
      </>}
      {designs && <DesignsDialog onClose={close} onOpen={open} onOpenDoc={openDocument} onView={async (id) => { await viewExample(id) }} currentDoc={doc && !drawing ? doc.history.now.id : undefined} tab={designs} />}
      {manual !== null && <Suspense><Manual /></Suspense>}
      <ConflictDialog />
      {message && <p className="toast" role="status">{message}</p>}
    </div>
  )
}
