import type { ReactNode } from 'react'
import { styleKey, type ChapterPage, type PackStyle } from '../model/packs'
import { styleCss } from './style-css'

/**
 * A look for documents: fonts, colours, a logo and what is drawn behind each page. Every style lays out the same blocks
 * on the same A4 pages, so a document changes style without changing its words or figures. Its CSS is scoped to
 * `.document.style-<class>`. Two are built in; content packs add more (`installStyles`).
 */
/** The kinds of page a document has: a handbook's front cover, the first page, the page a chapter starts on, any other. */
export type PageKind = 'cover' | 'first' | 'chapter' | 'later'

export interface DocStyle {
  id: string
  name: string
  /** One line for the style picker. */
  about: string
  /** The CSS class suffix. */
  className: string
  /** Drawn behind the page's content, in millimetres on the A4 page (viewBox 0 0 210 297). */
  backdrop?: (page: PageKind) => ReactNode
  logo?: PackStyle['logo']
  /** Page margins in millimetres; the built-in styles use the app's 14 mm all round. */
  page?: PackStyle['page']
  /** The logo's height on a handbook's front cover, in millimetres. */
  coverLogo?: number
  /** What a chapter's first page holds with its title; its text starts on the next page. */
  chapterPage?: ChapterPage
  /** The content pack it comes from. */
  pack?: string
}

const BUILT_IN: DocStyle[] = [
  { id: 'ropecanvas', className: 'ropecanvas', name: 'RopeCanvas', about: 'Barlow throughout, a red rule under the title and red step numbers.' },
  { id: 'classic', className: 'classic', name: 'Classic', about: 'Serif type in black and grey only, for any printer and a quiet page.' },
]
let STYLES: DocStyle[] = BUILT_IN

export const styles = (): readonly DocStyle[] => STYLES
/** The style a document is laid out in. One that is not installed falls back to the first. */
export const styleOf = (id?: string): DocStyle => STYLES.find((s) => s.id === id) ?? STYLES[0]

const markup = (html?: string) => html && <svg viewBox="0 0 210 297" preserveAspectRatio="none"><g dangerouslySetInnerHTML={{ __html: html }} /></svg>

/** Makes the styles of the installed packs available, with their CSS and fonts in one style element of the page. */
export function installStyles(list: { pack: string; style: PackStyle }[]): void {
  const from = list.map(({ pack, style: s }): DocStyle & { css: string } => {
    const id = styleKey(pack, s.id), className = id.replace('.', '--')
    return {
      id, className, name: s.name, about: s.about, pack, logo: s.logo, page: s.page, css: styleCss(className, s), coverLogo: s.cover?.logoHeight, chapterPage: s.chapters?.page,
      backdrop: s.backdrop && ((page) => {
        const { first, later, cover, chapter } = s.backdrop!
        const art = { first, later: later ?? first, cover: cover ?? first, chapter: chapter ?? later ?? first }
        return markup(art[page])
      }),
    }
  })
  STYLES = [...BUILT_IN, ...from]
  if (typeof document === 'undefined') return
  let el = document.getElementById('pack-styles')
  if (!el) {
    el = document.createElement('style')
    el.id = 'pack-styles'
    document.head.append(el)
  }
  el.textContent = from.map((s) => s.css).join('\n')
}
