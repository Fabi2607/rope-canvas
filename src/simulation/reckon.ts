import { products, type Product } from '../model/products'
import type { Item } from '../model/types'
import { keepLoads, knownLoads, loadsIn, type Loads } from './loads'
import type { Answer, Task } from './worker'

/**
 * The forces in a drawing, reckoned in a background worker: a large system takes a second or more on a slow computer.
 * One drawing is reckoned at a time. Without a worker (in tests, or where the browser refuses one) the page does it.
 */

interface Job { items: Item[]; done: Promise<Loads>; resolve: (l: Loads) => void; reject: (e: unknown) => void; /** Only the last drawing asked for matters. */ latest: boolean }

let worker: Worker | null | undefined
let sent: readonly Product[] | null = null
let running: { job: Job; with: readonly Product[] } | null = null
let queue: Job[] = []

/** `latest`: for the drawing being worked on. It takes the place of an earlier one that still waits, which then gets no answer. */
export function reckon(items: Item[], latest = false): Promise<Loads> {
  const l = knownLoads(items)
  if (l) return Promise.resolve(l)
  const same = [running?.job, ...queue].find((j) => j?.items === items)
  if (latest) queue = queue.filter((j) => !j.latest || j === same)
  if (same) { same.latest &&= latest; return same.done }
  let resolve!: Job['resolve'], reject!: Job['reject']
  const done = new Promise<Loads>((yes, no) => { resolve = yes; reject = no })
  const job = { items, done, resolve, reject, latest }
  if (latest) queue.unshift(job)
  else queue.push(job)
  next()
  return done
}

function start(): Worker | null {
  if (typeof Worker === 'undefined') return null
  try {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = ({ data }: MessageEvent<Answer>) => finish(data)
    // It could not be loaded, or its answer could not be read.
    w.onerror = w.onmessageerror = () => { w.terminate(); worker = null; finish(null) }
    return w
  } catch { return null }
}

function next(): void {
  if (running || !queue.length) return
  const job = queue.shift()!, now = products()
  running = { job, with: now }
  if (worker === undefined) worker = start()
  if (!worker) { setTimeout(() => finish(null)); return }
  const task: Task = { items: job.items, ...(sent !== now && { products: [...now] }) }
  sent = now
  try { worker.postMessage(task) } catch { setTimeout(() => finish(null)) }
}

/** Without an answer, or with an error, the page reckons itself: an error then shows as it would without a worker. */
function finish(answer: Answer | null): void {
  if (!running) return
  const { job, with: was } = running
  running = null
  // Packs were changed meanwhile, and the products' ports with them.
  if (was !== products()) queue.unshift(job)
  else {
    try {
      if (answer && 'loads' in answer) keepLoads(job.items, answer.loads)
      job.resolve(loadsIn(job.items))
    } catch (e) { job.reject(e) }
  }
  next()
}
