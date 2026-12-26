import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { DocumentView, type ViewOptions } from '../document/DocumentView'
import { forcedIn } from '../document/loads'
import { reckon } from '../simulation/reckon'
import type { Doc, Library } from '../model/documents'
import type { Lang } from '../model/types'

/** Waits for the next frame, so layout effects and the page breaks they find have settled. */
const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()))

const URL_IN_CSS = /url\(\s*["']?([^"')]+)["']?\s*\)/g

/** The app's styles as text, with every font and picture they load put inline, so the page needs nothing else. */
async function inlineStyles(): Promise<string> {
  const inline = new Map<string, Promise<string | null>>()
  const dataUrl = (href: string) => {
    if (!inline.has(href)) inline.set(href, (async () => {
      try {
        const res = await fetch(href)
        const blob = await res.blob()
        // A missing file can come back as the app's own page.
        if (!res.ok || blob.type.startsWith('text/html')) return null
        return await new Promise<string>((done, fail) => {
          const r = new FileReader()
          r.onload = () => done(r.result as string)
          r.onerror = () => fail(r.error)
          r.readAsDataURL(blob)
        })
      } catch { return null }
    })())
    return inline.get(href)!
  }
  const sheets = await Promise.all([...document.styleSheets].map(async (sheet) => {
    let css: string
    try { css = [...sheet.cssRules].map((r) => r.cssText).join('\n') } catch { return '' }
    // Addresses in a stylesheet are relative to it.
    const base = sheet.href ?? document.baseURI
    const found = new Map<string, string | null>()
    await Promise.all([...css.matchAll(URL_IN_CSS)].map(async ([, u]) => {
      if (!u.startsWith('data:') && !found.has(u)) found.set(u, await dataUrl(new URL(u, base).href))
    }))
    // A font that cannot be read falls back to the next one in the list.
    return css.replace(URL_IN_CSS, (all, u: string) => { const d = found.get(u); return d ? `url("${d}")` : all })
  }))
  return sheets.join('\n')
}

/** The document laid out on its pages, as the app shows it for print: no marks for the author. */
async function pagesHtml(doc: Doc, lib: Library, lang: Lang, options: ViewOptions): Promise<string> {
  await Promise.allSettled(forcedIn(lib, doc).map((d) => reckon(d)))
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  box.style.cssText = 'position: fixed; left: -10000px; top: 0; width: 230mm; visibility: hidden; pointer-events: none'
  document.body.append(box)
  const root = createRoot(box)
  try {
    flushSync(() => root.render(<DocumentView doc={doc} lib={lib} lang={lang} options={options} />))
    await document.fonts?.ready
    // Measuring can move a page break, which is measured again: a few frames settle it.
    let last = ''
    for (let i = 0; i < 6; i++) {
      await frame()
      const now = box.innerHTML
      if (now === last) break
      last = now
    }
    return box.querySelector('article.document')!.outerHTML
  } finally {
    root.unmount()
    box.remove()
  }
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Shown around the pages on screen; print gives one page per sheet, as from the app. */
const PAGE_CSS = `
html, body { height: auto; overflow: auto; }
body { background: var(--ground); padding: 28px 0; }
@media print { body { padding: 0; background: #fff; } }
`

/**
 * A document as one web page that stands alone: its pages, drawings, styles and fonts in one file, with no script.
 * It opens offline in any browser and prints like the app does.
 */
export async function documentHtml(doc: Doc, lib: Library, lang: Lang, title: string, options: ViewOptions = {}): Promise<string> {
  const [pages, css] = await Promise.all([pagesHtml(doc, lib, lang, { runningHeader: true, ...options }), inlineStyles()])
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=860">
<meta name="generator" content="RopeCanvas">
<title>${escape(title)}</title>
<style>
${css}
${PAGE_CSS}
</style>
</head>
<body>
${pages}
</body>
</html>
`
}
