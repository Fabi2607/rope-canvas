import { expect, it, vi } from 'vitest'
import { placesNow, setPlaces } from './places'

it('says nothing where no program contains the app, or where it cannot tell', async () => {
  expect((await placesNow()).size).toBe(0)
  setPlaces(async () => new Map([['design:a', 'On the server']]))
  expect((await placesNow()).get('design:a')).toBe('On the server')
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  setPlaces(async () => { throw new Error('no storage') })
  expect((await placesNow()).size).toBe(0)
  expect(error).toHaveBeenCalledOnce()
})
