import { describe, expect, it } from 'vitest'
import { BODY, GAP, pagesOf, paginate, type Piece } from './pages'

const keys = (n: number): Piece[] => Array.from({ length: n }, (_, i) => ({ key: `b${i}` }))
const tall = (pieces: Piece[], h: number) => Object.fromEntries(pieces.map((p) => [p.key, h]))

describe('pages', () => {
  it('keeps everything on one page while it fits', () => {
    const p = keys(3)
    expect(paginate(p, tall(p, 50), 30)).toEqual([])
  })
  it('starts a new page with the block that does not fit', () => {
    const p = keys(5)
    // 100 + 5 + 100 = 205 fits under 269 - 30; a third does not.
    expect(paginate(p, tall(p, 100), 30)).toEqual(['b2', 'b4'])
    expect(pagesOf(p, ['b2', 'b4']).map((x) => x.length)).toEqual([2, 2, 1])
  })
  it('leaves the rest of a page empty after a page break', () => {
    const p: Piece[] = [{ key: 'a' }, { key: 'br', breakAfter: true }, { key: 'b' }]
    expect(paginate(p, { a: 20, br: 0, b: 20 }, 0)).toEqual(['b'])
  })
  it('starts a chapter on a new page, unless the page is still empty', () => {
    const p: Piece[] = [{ key: 'a' }, { key: 'ch', breakBefore: true }, { key: 'b' }, { key: 'ch2', breakBefore: true }]
    expect(paginate(p, { a: 20, ch: 10, b: 20, ch2: 10 }, 0)).toEqual(['ch', 'ch2'])
    expect(paginate([{ key: 'ch', breakBefore: true }], { ch: 10 }, 0)).toEqual([])
  })
  it('moves a heading on with what follows it', () => {
    const p: Piece[] = [{ key: 'a' }, { key: 'h', keep: true }, { key: 'fig' }]
    expect(paginate(p, { a: BODY - 40, h: 10, fig: 60 }, 0)).toEqual(['h'])
    // With room for both, the heading stays.
    expect(paginate(p, { a: 100, h: 10, fig: 60 }, 0)).toEqual([])
  })
  it('counts the space before what follows a heading as it lays it out', () => {
    // Entries that close the gap between them: the chapter and its first section fit exactly.
    const p: Piece[] = [{ key: 'a' }, { key: 'ch', keep: true, before: -GAP }, { key: 's', before: -GAP }]
    expect(paginate(p, { a: BODY - 12, ch: 6, s: 6 }, 0)).toEqual([])
    expect(paginate(p, { a: BODY - 11, ch: 6, s: 6 }, 0)).toEqual(['ch'])
  })
  it('gives a block taller than a page a page of its own', () => {
    const p = keys(3)
    expect(paginate(p, { b0: 20, b1: BODY + 50, b2: 20 }, 0)).toEqual(['b1', 'b2'])
  })
  it('counts the extra space above a piece', () => {
    const p: Piece[] = [{ key: 'a' }, { key: 'b', before: 10 }]
    expect(paginate(p, { a: 100, b: BODY - 100 - GAP - 10 }, 0)).toEqual([])
    expect(paginate(p, { a: 100, b: BODY - 100 - GAP - 9 }, 0)).toEqual(['b'])
  })
})
