import { designText } from '../model/documents'
import { designOf, langOf, stepOf, useStore } from './store'

/** What an example says about the step shown. It stands where the properties are while a design is edited. */
export function ViewPanel() {
  const s = useStore(), d = designOf(s), step = stepOf(s), lang = langOf(s)
  const title = designText(d, lang, `${step.id}.title`, step.title), text = designText(d, lang, `${step.id}.text`, step.text), notes = designText(d, lang, 'notes', d.notes)
  return (
    <aside className="inspector view-panel" aria-label="About this step">
      <h2>Step {d.steps.indexOf(step) + 1} of {d.steps.length}</h2>
      <div lang={lang}>
        {title && <h3>{title}</h3>}
        {text && <p>{text}</p>}
      </div>
      <h2>About this example</h2>
      <p lang={lang}>{[d.author, notes].filter(Boolean).join('\n')}</p>
      <p className="hint">You are looking at an example. It is not stored with your designs. “Edit a copy” makes it your own, to change and keep.</p>
    </aside>
  )
}
