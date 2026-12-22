import { missingWords, withDesignText, wordsOfDesign, type DesignWord } from '../model/documents'
import type { Lang } from '../model/types'
import { designOf, edit, goToStep, langOf, useStore } from './store'

export const LANG_NAMES: Record<Lang, string> = { en: 'English', de: 'German' }

/**
 * Translates a design: every word of it with the original beside it, grouped by step. Words in drawings are
 * translated once for each wording, wherever it appears. Empty ones fall back to the original and are marked.
 */
export function TranslatePanel() {
  const s = useStore()
  const d = designOf(s)
  const lang = langOf(s)
  const words = wordsOfDesign(d)
  const missing = new Set(missingWords(d, lang).map((w) => w.key))
  const put = (w: DesignWord, value: string) => edit((x) => withDesignText(x, lang, w.key, value), `translate ${lang} ${w.key}`)
  const groups: { title: string; step?: string; words: DesignWord[] }[] = [
    { title: 'Design', words: words.filter((w) => !w.step && w.key !== 'notes') },
    ...d.steps.map((st, i) => ({ title: `Step ${i + 1}`, step: st.id, words: words.filter((w) => w.step === st.id) })),
    { title: 'Notes', words: words.filter((w) => w.key === 'notes') },
  ].filter((g) => g.words.length)
  return (
    <aside className="inspector translate" aria-label="Translation">
      <h2>{LANG_NAMES[lang]} translation</h2>
      <p className="hint">
        From {LANG_NAMES[d.language ?? 'en']}. {missing.size ? `${missing.size} of ${words.length} still to translate; until then they show the original.` : 'Everything is translated.'}
      </p>
      {groups.map((g) => (
        <section key={g.title} className="translate-group">
          <h3>{g.step ? <button className="link" onClick={() => goToStep(g.step!)} aria-current={s.stepId === g.step || undefined}>{g.title}</button> : g.title}</h3>
          {g.words.map((w) => {
            const value = d.translations?.[lang]?.[w.key] ?? ''
            const name = w.key.startsWith('text:') ? 'Words in the drawing' : w.key.endsWith('.title') || w.key === 'title' ? 'Title' : w.key === 'notes' ? 'Notes' : 'Instructions'
            return (
              <label key={w.key} className={`translate-row${missing.has(w.key) ? ' to-translate' : ''}`}>
                <span className="original" lang={d.language ?? 'en'}>{w.original}</span>
                {w.long
                  ? <textarea rows={3} lang={lang} value={value} aria-label={`${name}: ${w.original}`} onChange={(e) => put(w, e.target.value)} />
                  : <input lang={lang} value={value} aria-label={`${name}: ${w.original}`} onChange={(e) => put(w, e.target.value)} />}
              </label>
            )
          })}
        </section>
      ))}
    </aside>
  )
}
