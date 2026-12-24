import { CATALOG, gearType, loopedShape, searchCatalog, type Discipline, type GearType, type Port } from './catalog'
import type { DeviceWay } from './reeve'
import { fromLabel } from './stretch'
import type { Rope, Vec } from './types'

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
  /** Its name in the equipment list, where this is the same thing in another state, such as a descender tied off. */
  listed?: string
  box: [number, number, number, number]
  ports: Port[]
  spec: string
  /** The one way of a rope through it, if it has one. */
  way?: DeviceWay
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

/** A real rope: what its maker's label says about it. */
export interface RopeProduct {
  id: string
  brand: string
  name: string
  /** Static elongation in per cent, as on the label. */
  elongation: number
  /** Whether that was measured as for dynamic rope (EN 892) and not as for semi-static rope (EN 1891). */
  dynamic?: boolean
  spec: string
}
let ROPES: RopeProduct[] = []
export function installRopes(list: RopeProduct[]): void { ROPES = list }
export const ropeProducts = (): readonly RopeProduct[] => ROPES
export const ropeProductOf = (r: Pick<Rope, 'model'>): RopeProduct | undefined => (r.model ? ROPES.find((p) => p.id === r.model) : undefined)
/** What makes a rope this product, or no product: its stretch goes with it, so that forces stay the same without the pack. */
export function asRope(r: Rope, id?: string): Pick<Rope, 'model' | 'load'> {
  const p = id ? ROPES.find((x) => x.id === id) : undefined, load = { ...r.load }
  delete load.stretch
  delete load.dynamic
  if (p) { load.stretch = fromLabel(p.elongation, p.dynamic); if (p.dynamic) load.dynamic = true }
  return { model: p?.id, load: Object.keys(load).length ? load : undefined }
}

interface Versioned { kind: string; model?: string; loops?: Record<string, Vec> }
/** The symbol that this one is a form of, or itself. */
const formRoot = (kind: string) => gearType(kind)?.formOf ?? kind
/** The product of an item, or undefined for generic and unknown ones. */
export const productOf = (g: Versioned): Product | undefined => {
  const p = g.model ? byId.get(g.model) : undefined
  return p && formRoot(p.kind) === formRoot(g.kind) ? p : undefined
}
/** The way of a rope through an item that has one for all its ports. */
export const wayOf = (g: Versioned): DeviceWay | undefined => { const p = productOf(g); return p ? p.way : gearType(g.kind)?.way }
export const productsFor = (kind: string): Product[] => PRODUCTS.filter((p) => p.kind === kind)
/** All that a placed item can change into without losing a rope: each form of its symbol, and then the products of all of them. */
export const versionsOf = (g: Versioned): { key: string; name: string }[] => {
  const root = formRoot(g.kind), forms = CATALOG.filter((t) => t.kind === root || t.formOf === root)
  return [...forms.map((t) => ({ key: t.kind, name: `Generic ${t.name.toLowerCase()}` })), ...forms.flatMap((t) => productsFor(t.kind)).map((p) => ({ key: p.id, name: `${p.brand} ${p.name}` }))]
}
/** Size and ports of an item in its chosen version. */
export const shapeOf = (g: Versioned): Pick<GearType, 'box' | 'ports'> | undefined => productOf(g) ?? (g.loops ? loopedShape(g.kind, g.loops) : gearType(g.kind))
export const gearName = (g: Versioned): string => {
  const p = productOf(g)
  return p ? `${p.brand} ${p.name}` : (gearType(g.kind)?.name ?? g.kind)
}

/** What to bring: a product that is tied off is the same one. */
export const listedName = (g: Versioned): string => {
  const p = productOf(g)
  return p?.listed ? `${p.brand} ${p.listed}` : (!p && gearType(g.kind)?.listed) || gearName(g)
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
