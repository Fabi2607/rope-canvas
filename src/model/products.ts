import { gearType, loopedShape, searchCatalog, type Discipline, type GearType, type Port } from './catalog'
import type { Vec } from './types'

/**
 * Real products as versions of a generic symbol. A product has the same port ids as its
 * generic symbol, so switching between them keeps every rope attached.
 * `spec` holds published figures and is the default text in the equipment list.
 */
export interface Product {
  id: string
  kind: string
  brand: string
  name: string
  box: [number, number, number, number]
  ports: Port[]
  spec: string
}

/**
 * The products this app knows: those of the installed content packs (see `packs.ts`), none by default. Installing
 * replaces the list; an item whose product is not installed shows as its generic symbol, so nothing is lost.
 */
let PRODUCTS: Product[] = []
let byId = new Map<string, Product>()
export function installProducts(list: Product[]): void {
  PRODUCTS = list
  byId = new Map(list.map((p) => [p.id, p]))
}
export const products = (): readonly Product[] => PRODUCTS
export const brands = (): string[] => [...new Set(PRODUCTS.map((p) => p.brand))]

interface Versioned { kind: string; model?: string; loops?: Record<string, Vec> }
/** The product of an item, or undefined for generic and unknown ones. */
export const productOf = (g: Versioned): Product | undefined => {
  const p = g.model ? byId.get(g.model) : undefined
  return p?.kind === g.kind ? p : undefined
}
export const productsFor = (kind: string): Product[] => PRODUCTS.filter((p) => p.kind === kind)
/** Size and ports of an item in its chosen version. */
export const shapeOf = (g: Versioned): Pick<GearType, 'box' | 'ports'> | undefined => productOf(g) ?? (g.loops ? loopedShape(g.kind, g.loops) : gearType(g.kind))
export const gearName = (g: Versioned): string => {
  const p = productOf(g)
  return p ? `${p.brand} ${p.name}` : (gearType(g.kind)?.name ?? g.kind)
}

/** What the library offers: a generic symbol or one product. */
export interface Choice { key: string; type: GearType; product?: Product }
export const choiceOf = (key: string): Versioned => {
  const p = byId.get(key)
  return p ? { kind: p.kind, model: p.id } : { kind: key }
}

/**
 * With a brand chosen, its products replace the generic symbols they are versions of.
 * A search by name finds products whatever is chosen.
 */
export function library(query: string, discipline: Discipline | 'all', brand: string): Choice[] {
  const generic = searchCatalog(query, discipline)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const named = (p: Product) => words.length > 0 && words.every((w) => `${p.brand} ${p.name}`.toLowerCase().includes(w))
  return searchCatalog('', discipline).flatMap((type) => {
    const found = generic.includes(type)
    const products = productsFor(type.kind).filter((p) => named(p) || (found && p.brand === brand))
    const replaced = products.some((p) => p.brand === brand)
    return [...(found && !replaced ? [{ key: type.kind, type }] : []), ...products.map((product) => ({ key: product.id, type, product }))]
  })
}
