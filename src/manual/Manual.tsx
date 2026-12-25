import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { copyAddress } from '../editor/links'
import { getState, set, useStore } from '../editor/store'
import { CHAPTERS, chapterOf, type ChapterId } from './chapters'
import { TEXT } from './text'

/** The manual: all chapters below each other, so the browser's search finds everything, and a list of them. Loaded on demand. */
export default function Manual() {
  const { manual } = useStore(), at = chapterOf(manual)
  // Said on the button: the app's messages lie behind the dialog.
  const [copied, setCopied] = useState('')
  const copy = () => copyAddress().then(() => setCopied('Link copied'), () => setCopied('Not copied'))
  const ref = useRef<HTMLDialogElement>(null), body = useRef<HTMLDivElement>(null), list = useRef<HTMLElement>(null)
  // Where the text was last led to, and the chapter that scrolling reached: neither may lead it anywhere again.
  const led = useRef<number | null>(null), reached = useRef<string | null>(null)
  useEffect(() => { if (!ref.current!.open) { ref.current!.showModal(); body.current!.focus() } }, [])
  // A chapter that is picked, or that a link leads to.
  const show = (id: ChapterId) => {
    const el = document.getElementById(`manual-${id}`)
    if (id === CHAPTERS[0][0]) body.current!.scrollTop = 0
    else el?.scrollIntoView({ block: 'start' })
    led.current = body.current!.scrollTop
  }
  useEffect(() => {
    // Fast scrolling may have reached a further chapter by now: the store has the latest.
    const { manual: latest } = getState()
    if (latest !== null && latest !== reached.current) show(chapterOf(latest))
    list.current!.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [manual])
  const go = (id: ChapterId) => { setCopied(''); reached.current = null; set({ manual: id }); show(id) }
  // While reading on, the list follows: the chapter is the last one that began in the upper part of the view.
  const onScroll = () => {
    const el = body.current!
    if (led.current !== null && Math.abs(el.scrollTop - led.current) < 2) return
    led.current = null
    const line = el.getBoundingClientRect().top + el.clientHeight / 4, end = el.scrollTop + el.clientHeight >= el.scrollHeight - 2
    const here = [...CHAPTERS].reverse().find(([id]) => end || document.getElementById(`manual-${id}`)!.getBoundingClientRect().top <= line)?.[0] ?? CHAPTERS[0][0]
    if (here === at) return
    reached.current = here
    setCopied('')
    set({ manual: here })
  }
  // Links between chapters stay in the manual and leave no trail behind.
  const onClick = (e: MouseEvent) => {
    const href = (e.target as Element).closest('a')?.getAttribute('href')
    if (!href?.startsWith('#manual=') || e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    go(chapterOf(href.slice('#manual='.length)))
  }
  return (
    <dialog ref={ref} className="designs manual" aria-label="User manual" onClose={() => set({ manual: null })} onClick={onClick}>
      <div className="dialog-top">
        <h1>User manual</h1>
        <select className="manual-pick" aria-label="Chapter" value={at} onChange={(e) => go(chapterOf(e.target.value))}>
          {CHAPTERS.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
        <button className="copy-link" onClick={() => void copy()} title="Copies a link to this chapter" aria-live="polite">{copied || 'Copy link'}</button>
        <button className="close" onClick={() => ref.current!.close()}>Close</button>
      </div>
      <div className="manual-main">
        <nav aria-label="Chapters" ref={list}>
          <ol>{CHAPTERS.map(([id, title]) => <li key={id}><a href={`#manual=${id}`} aria-current={at === id ? 'true' : undefined}>{title}</a></li>)}</ol>
        </nav>
        <div className="dialog-body" ref={body} onScroll={onScroll} tabIndex={0} role="region" aria-label="Manual text">
          {CHAPTERS.map(([id, title]) => <section key={id} id={`manual-${id}`} aria-label={title}><h2>{title}</h2>{TEXT[id]}</section>)}
        </div>
      </div>
    </dialog>
  )
}
