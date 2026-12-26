/** Characters across a page in a table’s type, and room beside the text: the space between columns, and wide letters. */
const ACROSS = 105, GAP = 2.5
/** An entry this short is better not broken. */
const SHORT = 14

/**
 * The share of the width each column of a table takes, in percent, from its words: as a browser lays out a table, where
 * a column has room for its longest word and the rest goes by how much is in it. A table that runs over pages is drawn
 * row by row, and only widths known beforehand let its rows line up. `pictures` says how wide those in each column are,
 * as shares of the page.
 */
export function columnWidths(rows: string[][], pictures: number[] = []): number[] {
  const n = Math.max(1, ...rows.map((r) => r.length))
  const longest = (of: (t: string) => string[]) => Array.from({ length: n }, (_, j) => GAP + Math.max(2, (pictures[j] ?? 0) * ACROSS, ...rows.flatMap((r, i) =>
    // The header is bold, a little wider.
    of(r[j] ?? '').map((x) => x.length * (i ? 1 : 1.1)))))
  const most = longest((t) => t.split('\n'))
  // Where a browser may break a line: at spaces, after hyphens, at zero-width spaces.
  // A web address breaks anywhere.
  const words = (t: string) => t.split(/[\s\u200b]+|(?<=-)/).map((w) => w.slice(0, 30))
  const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0)
  // Short entries, such as "120 min", stay on one line where there is room.
  const whole = longest((t) => t.split('\n').flatMap((l) => (l.length <= SHORT ? [l] : words(l))))
  const least = sum(whole) <= ACROSS * 0.7 ? whole : longest(words)
  const spare = ACROSS - sum(least), wish = sum(most) - sum(least)
  const widths = sum(most) <= ACROSS ? most : spare <= 0 ? least : least.map((x, j) => x + ((most[j] - x) * spare) / wish)
  const all = sum(widths)
  return widths.map((x) => Math.round((10000 * x) / all) / 100)
}
