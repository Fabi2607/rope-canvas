import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { zRigExample } from '../examples/z-rig'
import { installProducts, type Product } from '../model/products'
import type { Item } from '../model/types'
import { loadsIn, loadsOf } from './loads'
import type { Answer, Task } from './worker'

const drawing = (): Item[] => structuredClone(zRigExample().steps[1].items)

/** Answers when told to, with what a real one would send: copies. */
class Fake {
  static all: Fake[] = []
  static broken = false
  tasks: Task[] = []
  onmessage: ((e: { data: Answer }) => void) | null = null
  onerror: (() => void) | null = null
  constructor() { Fake.all.push(this) }
  postMessage(t: Task) { this.tasks.push(structuredClone(t)); if (Fake.broken) setTimeout(() => this.onerror?.()) }
  terminate() {}
  answer(a: Answer = { loads: loadsOf(this.tasks.at(-1)!.items) }) { this.onmessage?.({ data: structuredClone(a) }) }
}

describe('reckoning in the background', () => {
  let reckon: typeof import('./reckon').reckon
  beforeEach(async () => { Fake.all = []; Fake.broken = false; vi.resetModules(); vi.stubGlobal('Worker', Fake) })
  afterEach(() => { vi.unstubAllGlobals(); installProducts([]) })
  // Fresh for each test, with the modules it shares its results through.
  const load = async () => { ({ reckon } = await import('./reckon')); return { ...(await import('./loads')), ...(await import('../model/products')) } }

  it('gives the same forces as the page, once for each drawing', async () => {
    const { loadsIn: inPage, knownLoads } = await load(), items = drawing()
    const both = [reckon(items), reckon(items)], [w] = Fake.all
    expect(knownLoads(items)).toBeNull()
    w.answer()
    const [a, b] = await Promise.all(both)
    expect(a).toBe(b)
    expect(a).toEqual(loadsIn(items))
    expect(a.drawn).toBe(items)
    expect(inPage(items)).toBe(a)
    expect(w.tasks).toHaveLength(1)
  })

  it('skips drawings that were changed again before their turn', async () => {
    await load()
    const [a, b, c, page] = [drawing(), drawing(), drawing(), drawing()]
    b[0].id = 'second'; c[0].id = 'third'; page[0].id = 'page'
    void reckon(a, true); void reckon(page); void reckon(b, true)
    const last = reckon(c, true), [w] = Fake.all
    w.answer(); w.answer()
    expect((await last).drawn).toBe(c)
    w.answer()
    expect(w.tasks.map((t) => t.items[0].id)).toEqual([a[0].id, 'third', 'page'])
  })

  it('reckons anew when packs change meanwhile', async () => {
    const { installProducts: install, knownLoads } = await load(), items = drawing(), done = reckon(items), [w] = Fake.all
    install([{ id: 'x' } as Product])
    w.answer()
    expect(knownLoads(items)).toBeNull()
    expect(w.tasks[1].products).toEqual([{ id: 'x' }])
    w.answer()
    const l = await done
    expect(knownLoads(items)).toBe(l)
    install([])
    expect(knownLoads(items)).toBeNull()
  })

  it('does it on the page when the worker fails', async () => {
    await load()
    const items = drawing(), other = drawing()
    Fake.broken = true
    expect((await reckon(items)).reactions).toEqual(loadsIn(items).reactions)
    expect((await reckon(other)).settled).toBe(true)
    expect(Fake.all).toHaveLength(1)
    const third = drawing()
    vi.resetModules(); Fake.broken = false
    await load()
    const done = reckon(third)
    Fake.all[1].answer({ error: 'no' })
    expect((await done).settled).toBe(true)
  })
})
