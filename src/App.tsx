import { useCallback, useEffect, useState } from 'react'
import { Canvas } from './editor/Canvas'
import { DesignsDialog } from './editor/DesignsDialog'
import { Dock, Drawer } from './editor/Dock'
import { useCompact } from './editor/device'
import { Inspector } from './editor/Inspector'
import { Library } from './editor/Library'
import { Steps } from './editor/Steps'
import { Toolbar } from './editor/Toolbar'
import { TopBar } from './editor/TopBar'
import { getState, openDesign, set, useStore } from './editor/store'
import { fitView } from './editor/view'
import { zRigExample } from './examples/z-rig'
import type { Design } from './model/types'
import { Sheet } from './sheet/Sheet'
import { listDesigns, loadDesign, saveDesign, saveVersion } from './storage/db'

const LAST = 'rope-canvas-last-design'
const VERSION_EVERY = 3 * 60_000

async function saveNow(): Promise<void> {
  const d = getState().history.now
  try {
    await saveDesign(d)
    localStorage.setItem(LAST, d.id)
    if (getState().history.now === d) set({ saving: 'saved' })
  } catch { set({ saving: 'failed' }) }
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
  const { history, mode, message, stepId } = useStore()
  const compact = useCompact()
  const [ready, setReady] = useState(false)
  const [designs, setDesigns] = useState(false)
  const now = history.now

  useEffect(() => {
    let live = true
    void start().then((d) => { if (live) { openDesign(d); setReady(true) } })
    return () => { live = false }
  }, [])

  // The canvas changes size when the layout does.
  useEffect(() => { if (ready && mode === 'draw') fitView() }, [ready, mode, now.id, compact])
  // Picking a step in the steps panel shows it.
  useEffect(() => { if (getState().panel === 'steps') set({ panel: null }) }, [stepId])

  useEffect(() => {
    if (!ready) return
    set({ saving: 'saving' })
    const t = setTimeout(saveNow, 300)
    return () => clearTimeout(t)
  }, [now, ready])

  useEffect(() => {
    if (!ready) return
    const leave = () => { if (document.visibilityState === 'hidden') void saveNow() }
    const tick = setInterval(() => { saveVersion(getState().history.now).catch(() => undefined) }, VERSION_EVERY)
    document.addEventListener('visibilitychange', leave)
    window.addEventListener('pagehide', saveNow)
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', leave); window.removeEventListener('pagehide', saveNow) }
  }, [ready])

  const open = useCallback(async (d: Design) => {
    const before = getState().history.now
    try { await saveDesign(before); await saveVersion(before) } catch { set({ saving: 'failed' }); return }
    openDesign(d)
    requestAnimationFrame(fitView)
  }, [])
  const close = useCallback(() => setDesigns(false), [])

  if (!ready) return <p className="loading">Opening your last design…</p>
  return (
    <div className="app">
      <TopBar onDesigns={async () => { await saveNow(); setDesigns(true) }} />
      {mode === 'sheet' ? <Sheet /> : (
        compact ? (
          <main className="studio compact">
            <div className="stage"><Canvas /><Toolbar /><Drawer /></div>
            <Dock />
          </main>
        ) : (
          <main className="studio">
            <Library />
            <div className="stage"><Canvas /><Toolbar /></div>
            <Inspector />
            <Steps />
          </main>
        )
      )}
      {designs && <DesignsDialog onClose={close} onOpen={open} />}
      {message && <p className="toast" role="status">{message}</p>}
    </div>
  )
}
