import { Inspector } from './Inspector'
import { TranslatePanel } from './Translate'
import { Library } from './Library'
import { LoadPanel } from './LoadPanel'
import { ViewPanel } from './ViewPanel'
import { Steps } from './Steps'
import { designOf, getState, goToStep, set, translating, useStore, type Panel } from './store'

const NAMES: Record<Exclude<Panel, null>, string> = { library: 'Symbols', steps: 'Steps', inspector: 'Details' }
const nameOf = (p: Exclude<Panel, null>) => (p === 'inspector' && getState().mode === 'loads' ? 'Simulation' : p === 'inspector' && !getState().viewing && translating(getState()) ? 'Translation' : NAMES[p])

/** On a small screen: the one open panel, over the canvas. */
export function Drawer() {
  const { panel } = useStore()
  if (!panel) return null
  return (
    <section className={`drawer ${panel}`} aria-label={nameOf(panel)}>
      <header><h2>{nameOf(panel)}</h2><button onClick={() => set({ panel: null })}>Close</button></header>
      {panel === 'library' ? <Library /> : panel === 'steps' ? <Steps /> : getState().mode === 'loads' ? <LoadPanel /> : getState().viewing ? <ViewPanel /> : translating(getState()) ? <TranslatePanel /> : <Inspector />}
    </section>
  )
}

/** On a small screen: opens the panels and moves between steps. */
export function Dock() {
  const s = useStore()
  const d = designOf(s)
  const at = d.steps.findIndex((x) => x.id === s.stepId)
  const step = d.steps[at]
  const toggle = (p: Panel) => set({ panel: s.panel === p ? null : p })
  const go = (i: number) => goToStep(d.steps[i].id)
  return (
    <nav className="dock" aria-label="Panels">
      {!s.viewing && <button aria-pressed={s.panel === 'library'} disabled={s.mode === 'loads'} onClick={() => toggle('library')}>Symbols</button>}
      <button onClick={() => go(at - 1)} disabled={at <= 0} aria-label="Previous step">‹</button>
      <button className="dock-step" aria-pressed={s.panel === 'steps'} onClick={() => toggle('steps')} aria-label={`Steps, ${at + 1} of ${d.steps.length}`}>
        <b>{at + 1}</b><span>{step?.title || 'Untitled step'}</span>
      </button>
      <button onClick={() => go(at + 1)} disabled={at >= d.steps.length - 1} aria-label="Next step">›</button>
      <button aria-pressed={s.panel === 'inspector'} onClick={() => toggle('inspector')}>{s.mode === 'loads' ? 'Simulation' : s.viewing ? 'Details' : translating(s) ? 'Translate' : s.selected.size ? `Edit${s.selected.size > 1 ? ` ${s.selected.size}` : ''}` : 'Details'}</button>
    </nav>
  )
}
