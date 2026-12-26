import { installProducts, type Product } from '../model/products'
import type { Item } from '../model/types'
import { loadsOf, type Loads } from './loads'

/** Reckons forces beside the page, which stays usable meanwhile. `reckon.ts` sends the drawings, one at a time. */
export interface Task { items: Item[]; /** The installed products, where they changed since the last task: their ports count. */ products?: Product[] }
export type Answer = { loads: Loads } | { error: string }

self.onmessage = ({ data }: MessageEvent<Task>) => {
  if (data.products) installProducts(data.products)
  let answer: Answer
  try { answer = { loads: loadsOf(data.items) } } catch (e) { answer = { error: String(e) } }
  self.postMessage(answer)
}
