import { expect, it } from 'vitest'
import { columnWidths } from './columns'

const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0)

it('shares the width of a table by what is in its columns', () => {
  const short = columnWidths([['No', 'Name'], ['1', 'Carabiner'], ['2', 'Pulley']])
  expect(sum(short)).toBeCloseTo(100, 0)
  expect(short[1]).toBeGreaterThan(short[0])
  // A long text takes what the others leave, and they keep room for their longest word.
  const long = columnWidths([['Module', 'Contents'], ['Rückhaltesysteme', 'word '.repeat(80)]])
  expect(long[0]).toBeGreaterThan(15)
  expect(long[0]).toBeLessThan(22)
  // A short entry of two words stays on one line: 7 characters and the space between columns.
  expect(columnWidths([['No', 'What'], ['120 min', 'word '.repeat(80)]])[0]).toBeGreaterThan(8)
  // Rows may be shorter than others, or empty.
  expect(columnWidths([['a'], ['b', 'c', 'd'], []])).toHaveLength(3)
  expect(columnWidths([])).toEqual([100])
  // A column of symbols has room for them.
  expect(columnWidths([['Symbol', 'Meaning'], ['', 'word '.repeat(80)]], [0.25])[0]).toBeGreaterThan(24)
})
