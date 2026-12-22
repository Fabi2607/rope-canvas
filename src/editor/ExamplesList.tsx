import { useState } from 'react'
import { copyOfExample, findDocExamples, findExamples, groups, type DocExample, type Example } from '../cases/examples'
import { Scene } from '../draw/Scene'
import { stepBox, viewBox } from '../export/render'
import type { Design } from '../model/types'
import { usePacks } from '../packs/content'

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

function DocCard({ x, onOpen }: { x: DocExample; onOpen: (x: DocExample) => void }) {
  const d = x.lib.designs[0]
  const step = d?.steps[d.steps.length - 1]
  const chapters = x.lib.docs.find((doc) => doc.id === x.root)!.blocks.filter((b) => b.type === 'include').length
  const what = x.kind === 'handbook' ? `Handbook, ${chapters} chapters` : `Notice, ${x.lib.designs.length} ${x.lib.designs.length === 1 ? 'drawing' : 'drawings'}`
  return (
    <button className="design" onClick={() => onOpen(x)}>
      {d && step && <svg viewBox={viewBox(stepBox(d, step))} aria-hidden="true"><Scene items={step.items} layers={d.layers} /></svg>}
      <b title={x.title}>{x.title}</b>
      <span title={x.source}>{what}, {x.source}</span>
    </button>
  )
}

/** Loaded on demand, so the examples do not slow down starting the app. */
export default function ExamplesList({ onOpen, onOpenDoc }: { onOpen: (d: Design) => void; onOpenDoc: (x: DocExample) => void }) {
  const [query, setQuery] = useState('')
  // Packs bring examples of their own: show them as soon as one is imported.
  usePacks()
  const found = findExamples(query)
  const docs = findDocExamples(query)
  return (
    <div className="examples">
      <p className="hint">Opening an example makes your own copy to change; a document's copy brings its drawings with it. Examples show how to draw a system. They are not operational guidance.</p>
      <input type="search" placeholder="Find an example" aria-label="Find an example" value={query} onChange={(e) => setQuery(e.target.value)} />
      {docs.length > 0 && <section aria-label="Notices and handbooks"><h2>Notices and handbooks</h2><ul className="design-list">{docs.map((x) => <li key={x.id}><DocCard x={x} onOpen={onOpenDoc} /></li>)}</ul></section>}
      {groups().map((g) => {
        const here = found.filter((e) => e.group === g)
        return here.length > 0 && <section key={g} aria-label={g}><h2>{g}</h2><ul className="design-list">{here.map((e) => <li key={e.id}><Card e={e} onOpen={onOpen} /></li>)}</ul></section>
      })}
      {!found.length && !docs.length && <p className="hint">No example matches “{query}”.</p>}
    </div>
  )
}
