import { memo, useEffect, useRef, useState } from 'react'
import { stepSvg } from '../export/render'
import { addStepAfter, moveStep, removeStep } from '../model/ops'
import type { Design, Step } from '../model/types'
import { usePacks } from '../packs/content'
import { designOf, edit, goToStep, useStore } from './store'

/** Steps are drawn in small once they have been left alone for this long, in ms: not with every move of a drag. */
const REST = 150

/**
 * A step in small, as one picture. As drawing in the page, the browser went through every line of every step again
 * each time the view moved, which took most of the time in a large design. `packs`: products may look and measure
 * otherwise.
 */
const StepPicture = memo(function StepPicture({ step, layers, packs }: { step: Step; layers: Design['layers']; packs: unknown }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSrc(`data:image/svg+xml,${encodeURIComponent(stepSvg({ title: '', layers }, step))}`), REST)
    return () => clearTimeout(t)
  }, [step, layers, packs])
  return <span className="step-picture">{src && <img src={src} alt="" draggable={false} />}</span>
})

export function Steps() {
  const s = useStore()
  const packs = usePacks()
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
          <StepPicture step={step} layers={d.layers} packs={packs} />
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
