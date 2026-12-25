import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { parseManual } from '../editor/links'
import { CHAPTERS, chapterOf } from './chapters'
import { TEXT } from './text'

const html = Object.values(TEXT).map((t) => renderToStaticMarkup(<>{t}</>)).join('')

it('leads only to chapters it has', () => {
  const ids: string[] = CHAPTERS.map(([id]) => id)
  const links = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1])
  expect(links.length).toBeGreaterThan(3)
  for (const l of links) expect(ids).toContain(parseManual(l))
})
it('reads links to the manual', () => {
  expect([parseManual('#manual=ropes'), parseManual('#manual'), parseManual('#example=z-rig'), parseManual('')]).toEqual(['ropes', '', null, null])
  expect([chapterOf('ropes'), chapterOf(''), chapterOf('gone')]).toEqual(['ropes', 'start', 'start'])
})
it('says what each tool is for', () => expect(html).not.toContain('<td></td>'))
