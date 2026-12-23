import { expect, it } from 'vitest'
import { find, highlight, wordsOf } from './search'

it('finds words in any order, whatever their case and accents', () => {
  const x = { title: 'Radeberger Haken', more: ['Aufbau', 'Prüfung nach Größe'] }
  const by = (q: string) => find(wordsOf(q), x)
  expect(by('')).toEqual({})
  expect(by('haken RADE')).toEqual({})
  expect(by('haken prufung')).toEqual({ at: 'Prüfung nach Größe' })
  expect(by('groesse')).toBeNull()
  expect(by('grosse')).toEqual({ at: 'Prüfung nach Größe' })
  expect(by('haken seil')).toBeNull()
  // Words spread over several texts are found, and the first tells why.
  expect(by('aufbau prüfung')).toEqual({ at: 'Aufbau' })
})
it('marks what was found, letter by letter of the original', () => {
  expect(highlight('Große Flüge', wordsOf('gross flug'))).toEqual([['Groß', true], ['e ', false], ['Flüg', true], ['e', false]])
  expect(highlight('Seil', [])).toEqual([['Seil', false]])
})
