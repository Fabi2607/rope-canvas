import { expect, it } from 'vitest'
import { styleOf, styles } from './styles'

it('has distinct styles and falls back to the first for one that is not installed', () => {
  expect(new Set(styles().map((s) => s.id)).size).toBe(styles().length)
  expect(styleOf(undefined).id).toBe('ropecanvas')
  expect(styleOf('no-such-pack.style').id).toBe('ropecanvas')
  for (const s of styles()) expect(s.about, s.id).toMatch(/\.$/)
})
