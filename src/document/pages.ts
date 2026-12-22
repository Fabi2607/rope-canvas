/*
 * Splitting a document into A4 pages. Blocks do not break inside: one that does not fit starts the next page.
 * All sizes are in millimetres.
 */

export const PAGE = { width: 210, height: 297, margin: 14 }
/** Room for blocks on a page. */
export const BODY = PAGE.height - 2 * PAGE.margin
/** Space between blocks. */
export const GAP = 5

export interface Piece {
  key: string
  /** Extra space above, when it follows another piece on the same page. */
  before?: number
  /** A heading: it moves to the next page rather than end one. */
  keep?: boolean
  /** A page break: the next piece starts a new page. */
  breakAfter?: boolean
  /** Starts a new page itself, such as a chapter of a handbook. */
  breakBefore?: boolean
}

/**
 * The pieces that start a page, after the first. `heights` holds measured pieces; ones not measured yet count as
 * empty. `head` is the room the title takes on the first page.
 */
export function paginate(pieces: Piece[], heights: Record<string, number>, head: number, body = BODY): string[] {
  const starts: string[] = []
  const h = (i: number) => heights[pieces[i].key] ?? 0
  const step = (i: number, used: number) => (used > 0 ? GAP + (pieces[i].before ?? 0) : 0) + h(i)
  let cap = body - head, used = 0, forced = false
  const turn = (i: number) => { starts.push(pieces[i].key); cap = body; used = 0; forced = false }
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i]
    if (forced || (used > 0 && (p.breakBefore || used + step(i, used) > cap))) turn(i)
    // A heading with no room for what follows it moves on, unless the two would not fit on a page together either.
    else if (p.keep && used > 0 && i + 1 < pieces.length) {
      // The next piece's space before it counts as pagination counts it, such as list points or contents entries
      // that close the gap between them.
      const after = GAP + (pieces[i + 1].before ?? 0) + h(i + 1)
      if (used + step(i, used) + after > cap && h(i) + after <= body) turn(i)
    }
    used += step(i, used)
    if (p.breakAfter) forced = true
  }
  return starts
}

/** Pieces grouped into pages. */
export function pagesOf<T extends { key: string }>(pieces: T[], starts: string[]): T[][] {
  const at = new Set(starts)
  const pages: T[][] = [[]]
  for (const p of pieces) {
    if (at.has(p.key) && pages[pages.length - 1].length) pages.push([])
    pages[pages.length - 1].push(p)
  }
  return pages
}
