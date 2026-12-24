import { useEffect, useRef } from 'react'
import { Scene } from '../draw/Scene'
import { stepBox, viewBox } from '../export/render'
import { addStepAfter, moveStep, removeStep } from '../model/ops'
import { designOf, edit, goToStep, useStore } from './store'

export function Steps() {
  const s = useStore()
  const d = designOf(s)
  const strip = useRef<HTMLDivElement>(null)
  const at = d.steps.findIndex((x) => x.id === s.stepId)
  useEffect(() => { strip.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [s.stepId, d.steps.length])
  const addStep = () => {
    let id = ''
    edit((x) => { const r = addStepAfter(x, s.stepId); id = r.stepId; return r.design })
    goToStep(id)
  }
  return (
    <nav className="steps" aria-label="Method steps" ref={strip}>
      {d.steps.map((step, i) => (
        <button key={step.id} className="step" aria-current={step.id === s.stepId ? 'step' : undefined} onClick={() => goToStep(step.id)}>
          <svg viewBox={viewBox(stepBox(d, step))} aria-hidden="true"><Scene items={step.items} layers={d.layers} /></svg>
          <span><b>{i + 1}</b>{step.title || 'Untitled step'}</span>
        </button>
      ))}
      {!s.viewing && <div className="step-tools">
        <button className="primary" onClick={addStep} title="The new step starts as a copy of this one">Add step</button>
        <div>
          <button onClick={() => edit((x) => moveStep(x, s.stepId, -1))} disabled={at <= 0} aria-label="Move step earlier" title="Move step earlier">←</button>
          <button onClick={() => edit((x) => moveStep(x, s.stepId, 1))} disabled={at === d.steps.length - 1} aria-label="Move step later" title="Move step later">→</button>
          <button onClick={() => edit((x) => removeStep(x, s.stepId))} disabled={d.steps.length < 2}>Delete</button>
        </div>
      </div>}
    </nav>
  )
}
