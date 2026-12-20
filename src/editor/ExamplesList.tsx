import { useState } from 'react'
import { copyOfExample, findExamples, type Example } from '../cases/examples'
import { GROUPS } from '../cases/kit'
import { Scene } from '../draw/Scene'
import { stepBox, viewBox } from '../export/render'
import type { Design } from '../model/types'

function Card({ e, onOpen }: { e: Example; onOpen: (d: Design) => void }) {
  // The last step usually shows the complete system.
  const step = e.design.steps[e.design.steps.length - 1]
  const count = e.design.steps.length
  return (
    <button className="design" onClick={() => onOpen(copyOfExample(e))}>
      <svg viewBox={viewBox(stepBox(e.design, step))} aria-hidden="true"><Scene items={step.items} layers={e.design.layers} /></svg>
      <b title={e.design.title}>{e.design.title}</b>
      <span title={e.source}>{count} {count === 1 ? 'step' : 'steps'}, {e.source}</span>
    </button>
  )
}

/** Loaded on demand, so the examples do not slow down starting the app. */
export default function ExamplesList({ onOpen }: { onOpen: (d: Design) => void }) {
  const [query, setQuery] = useState('')
  const found = findExamples(query)
  return (
    <div className="examples">
      <p className="hint">Opening an example makes your own copy to change. Examples show how to draw a system. They are not operational guidance.</p>
      <input type="search" placeholder="Find an example" aria-label="Find an example" value={query} onChange={(e) => setQuery(e.target.value)} />
      {GROUPS.map((g) => {
        const here = found.filter((e) => e.group === g)
        return here.length > 0 && <section key={g} aria-label={g}><h2>{g}</h2><ul className="design-list">{here.map((e) => <li key={e.id}><Card e={e} onOpen={onOpen} /></li>)}</ul></section>
      })}
      {!found.length && <p className="hint">No example matches “{query}”.</p>}
    </div>
  )
}
