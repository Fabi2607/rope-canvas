import { describe, expect, it } from 'vitest'
import { exampleNumbers, namesPart, numberOf, patternProblem } from './numbering'

describe('number patterns', () => {
  const n = (pattern: string, last: number, own?: string) => numberOf({ module: pattern }, 'module', last, own).number
  it('writes the count as digits, with zeros in front, in Roman numerals or letters', () => {
    expect(['{n}', '{n:00}', '{n:000}', '{n:I}', '{n:i}', '{n:A}', '{n:a}'].map((p) => n(p, 3))).toEqual(['4', '04', '004', 'IV', 'iv', 'D', 'd'])
    expect(n('{n:00}', 122)).toBe('123')
    expect([n('{n:A}', 25), n('{n:A}', 26), n('{n:I}', 0, '0')]).toEqual(['Z', 'AA', '0'])
  })
  it('names what a number is in, as that is written', () => {
    expect(exampleNumbers(undefined)).toEqual({ part: 'I', module: '1', chapter: '1.1', figure: '1.1.1' })
    expect(exampleNumbers({ module: 'H{n:00}', chapter: '{module}-{n}' })).toEqual({ part: 'I', module: 'H01', chapter: 'H01-1', figure: 'H01-1.1' })
    expect(exampleNumbers({ module: '{part}/{n}', figure: '{chapter}-{n:a}' })).toMatchObject({ module: 'I/1', figure: 'I/1.1-a' })
  })
  it('drops what a number is not in, with the text up to the next placeholder', () => {
    expect(numberOf({ chapter: '{module}-{n}' }, 'chapter', 1, undefined, { module: '' }).number).toBe('2')
    expect(numberOf({ chapter: 'K {part}/{module}-{n}' }, 'chapter', 1, undefined, { part: 'II' }).number).toBe('K II/2')
  })
  it('puts an author’s own number in the pattern where it counts, and leaves any other as written', () => {
    const own = (o: string) => numberOf({ chapter: '{module}-{n}' }, 'chapter', 5, o, { module: 'H02' })
    expect(own('0')).toEqual({ number: 'H02-0', count: 0 })
    expect(own('3b')).toEqual({ number: 'H02-3b', count: 3 })
    expect(own('H07-1')).toEqual({ number: 'H07-1', count: 5 })
    expect(numberOf({ part: 'Teil {n:I}' }, 'part', 0, 'III')).toEqual({ number: 'Teil III', count: 3 })
    expect(numberOf(undefined, 'part', 0, '3')).toEqual({ number: 'III', count: 3 })
    // A letter that is also a Roman numeral does not count where the pattern writes digits.
    expect(numberOf(undefined, 'module', 1, 'C')).toEqual({ number: 'C', count: 1 })
  })
  it('tells whether a number says which part it is in', () => {
    expect(namesPart(undefined, 'chapter', true)).toBe(false)
    expect(namesPart({ module: '{part}.{n}' }, 'chapter', true)).toBe(true)
    expect(namesPart({ module: '{part}.{n}' }, 'chapter', false)).toBe(false)
  })
  it('finds what is wrong with a pattern', () => {
    expect(['', 'H{n:00}', '{part}.{n}'].map((p) => patternProblem('module', p))).toEqual([null, null, null])
    expect(['{x}{n}', '{chapter}-{n}', 'H{n', '{n:0I}'].map((p) => patternProblem('module', p))).toEqual(Array(4).fill('placeholder'))
    expect(patternProblem('module', 'H')).toBe('count')
  })
})
