import { useEffect, useId, useReducer, useRef, useState, type ReactNode } from 'react'
import { Scene } from '../draw/Scene'
import { stepBox, viewBox } from '../export/render'
import { highlight } from '../model/search'
import type { Design, Step } from '../model/types'

/** The parts the lists of designs, documents and examples share: a search field, groups that fold, and pictures. */

/** A design's step as a small picture. It is drawn when it comes near the view: a library may hold hundreds. */
export function Thumb({ design, step }: { design: Design; step: Step }) {
  const ref = useRef<SVGSVGElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near) return
    const seen = new IntersectionObserver((all) => { if (all.some((x) => x.isIntersecting)) setNear(true) }, { rootMargin: '400px' })
    seen.observe(ref.current!)
    return () => seen.disconnect()
  }, [near])
  return <svg ref={ref} className="thumb" viewBox={near ? viewBox(stepBox(design, step)) : '0 0 1 1'} aria-hidden="true">{near && <Scene items={step.items} layers={design.layers} />}</svg>
}

/** A text with the words searched for marked. */
export const Found = ({ text, words }: { text: string; words: string[] }): ReactNode =>
  highlight(text, words).map(([t, hit], i) => (hit ? <mark key={i}>{t}</mark> : t))

// Which groups are folded, for as long as the app is open.
const folded = new Map<string, boolean>()
export interface Folds { isOpen: (key: string, usual?: boolean) => boolean; set: (keys: string[], open: boolean) => void }
/** Folded groups of one list. A search opens all: what it found must show. */
export function useFolds(list: string, searching: boolean): Folds {
  const [, again] = useReducer((n: number) => n + 1, 0)
  return {
    isOpen: (key, usual = true) => searching || !(folded.get(`${list} ${key}`) ?? !usual),
    set: (keys, open) => { for (const k of keys) folded.set(`${list} ${k}`, !open); again() },
  }
}

/** A group under a heading that folds it. */
export function Group({ title, count, fold, searching, children }: { title: string; count: number; fold: { key: string; folds: Folds }; searching: boolean; children: ReactNode }) {
  const open = fold.folds.isOpen(fold.key)
  return (
    <section aria-label={title} className="group">
      <h2><button aria-expanded={open} disabled={searching} onClick={() => fold.folds.set([fold.key], !open)}><Chevron />{title}<span className="count">{count}</span></button></h2>
      {open && children}
    </section>
  )
}
export const Chevron = () => <svg className="chevron" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.5 7 5 3 8.5" /></svg>

/**
 * The search field over a list, with what stands beside it. Enter opens the first thing found, Escape empties the field
 * before it closes the dialog.
 */
export function SearchBar({ label, query, onQuery, children, focus }: { label: string; query: string; onQuery: (q: string) => void; children?: ReactNode; focus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  // On a touch screen the keyboard would cover half the list.
  useEffect(() => { if (focus && !matchMedia('(pointer: coarse)').matches) ref.current!.focus() }, [focus])
  return (
    <div className="search-bar" role="search">
      <input
        ref={ref} type="search" placeholder={label} aria-label={label} value={query} onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && query) { e.preventDefault(); onQuery('') }
          if (e.key === 'Enter' && query.trim()) e.currentTarget.closest('dialog')?.querySelector<HTMLElement>('.dialog-body .design')?.click()
        }}
      />
      {children}
    </div>
  )
}

export function Arrange<T extends string>({ value, options, onChange }: { value: T; options: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <label className="arrange"><span>Group by</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>{(Object.keys(options) as T[]).map((k) => <option key={k} value={k}>{options[k]}</option>)}</select>
    </label>
  )
}

/** Folds or opens all groups of a list; only where there are several. */
export function FoldAll({ keys, folds }: { keys: string[]; folds: Folds }) {
  if (keys.length < 2) return null
  const open = keys.some((k) => folds.isOpen(k))
  return <button className="quiet" onClick={() => folds.set(keys, !open)}>{open ? 'Fold all' : 'Open all'}</button>
}

const KEPT = 'rope-canvas-lists'
const kept = (): Record<string, unknown> => { try { const v: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '{}'); return typeof v === 'object' && v ? { ...v } : {} } catch { return {} } }
/** A choice about a list that is remembered on this device. */
export function useKept<T extends string>(key: string, options: Record<T, string>, usual: NoInfer<T>): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => { const v = kept()[key]; return typeof v === 'string' && Object.hasOwn(options, v) ? (v as T) : usual })
  return [value, (v) => {
    setValue(v)
    try { localStorage.setItem(KEPT, JSON.stringify({ ...kept(), [key]: v })) } catch { /* it holds until the app closes */ }
  }]
}

/** Files a design or document under a topic, in the list itself. `usual` is the one that follows from where it is used. */
export function TopicButton({ name, own = '', usual, known, onSet }: { name: string; own?: string; usual?: string; known: string[]; onSet: (topic: string) => Promise<void> }) {
  const [value, setValue] = useState<string | null>(null)
  const id = useId()
  if (value === null) return <button className="quiet" onClick={() => setValue(own)} title={own || usual ? `Topic: ${own || usual}` : 'File it under a topic'}>Topic…</button>
  return (
    <form className="topic-form" onSubmit={(e) => { e.preventDefault(); void onSet(value).then(() => setValue(null)) }}>
      <input
        autoFocus aria-label={`Topic of ${name}`} list={id} maxLength={60} value={value} placeholder={usual || 'Topic'} onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setValue(null) } }}
      />
      <datalist id={id}>{known.map((t) => <option key={t} value={t} />)}</datalist>
      <button className="primary">Set</button>
    </form>
  )
}
