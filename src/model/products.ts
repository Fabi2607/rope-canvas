import { FRAMES, carabiner, type Carabiner, type CarabinerKind } from './carabiners'
import { gearType, searchCatalog, type Discipline, type GearType, type Port } from './catalog'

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

/** Petzl carabiners, all at the same scale. Two versions of one model differ only in how they lock. */
const petzl = (id: string, kind: CarabinerKind, name: string, shape: Carabiner, spec: string): Product & { shape: Carabiner } => ({ id: `petzl-${id}`, kind, brand: 'Petzl', name, box: shape.box, ports: shape.ports, spec, shape })
const { oval, d, wideD, pear, smallPear, smallD, light, bent, braking } = FRAMES
export const PETZL_CARABINERS = [
  petzl('ok-screw', 'carabiner-lock', 'OK SCREW-LOCK', carabiner(oval), '25 kN, gate opening 22 mm'),
  petzl('ok-triact', 'carabiner-lock', 'OK TRIACT-LOCK', carabiner(oval), '25 kN, gate opening 22 mm'),
  petzl('oxan-screw', 'carabiner-lock', 'OXAN SCREW-LOCK', carabiner(oval), 'steel, 38 kN, gate opening 22 mm'),
  petzl('oxan-triact', 'carabiner-lock', 'OXAN TRIACT-LOCK', carabiner(oval), 'steel, 38 kN'),
  petzl('amd-screw', 'carabiner-d', "Am'D SCREW-LOCK", carabiner(d), '27 kN, gate opening 25 mm'),
  petzl('amd-triact', 'carabiner-d', "Am'D TRIACT-LOCK", carabiner(d), '27 kN, gate opening 24 mm'),
  petzl('smd-screw', 'carabiner-d', "Sm'D SCREW-LOCK", carabiner(smallD), '23 kN, gate opening 20 mm'),
  petzl('smd-triact', 'carabiner-d', "Sm'D TRIACT-LOCK", carabiner(smallD), '23 kN, gate opening 19 mm'),
  petzl('vulcan-screw', 'carabiner-d', 'VULCAN SCREW-LOCK', carabiner(wideD), 'steel, 45 kN, gate opening 29 mm'),
  petzl('vulcan-triact', 'carabiner-d', 'VULCAN TRIACT-LOCK', carabiner(wideD), 'steel, 45 kN'),
  petzl('william-screw', 'carabiner-pear', 'WILLIAM SCREW-LOCK', carabiner(pear), '27 kN, gate opening 28 mm'),
  petzl('william-triact', 'carabiner-pear', 'WILLIAM TRIACT-LOCK', carabiner(pear), '27 kN, gate opening 27 mm'),
  petzl('attache', 'carabiner-pear', 'ATTACHE', carabiner(smallPear), '21 kN, gate opening 23 mm'),
  petzl('spirit', 'carabiner', 'SPIRIT', carabiner(light, { noseUp: true }), '23 kN, gate opening 21 mm'),
  petzl('djinn', 'carabiner', 'DJINN', carabiner(bent, { noseUp: true }), '23 kN, gate opening 24 mm'),
  petzl('freino-z', 'carabiner-braking', 'FREINO Z', carabiner(braking), '23 kN, gate opening 18 mm'),
]

export const PRODUCTS: Product[] = [
  ...PETZL_CARABINERS,
  { id: 'petzl-stop', kind: 'bobbin', brand: 'Petzl', name: 'STOP', box: [-26, -44, 12, 43], ports: [{ id: 'upper', x: 1, y: -21, r: 8 }, { id: 'lower', x: 1, y: -2, r: 8 }, { id: 'eye', x: 0, y: 34 }], spec: 'rope 8.5–11 mm' },
  { id: 'petzl-simple', kind: 'bobbin', brand: 'Petzl', name: 'SIMPLE', box: [-11, -43, 13, 43], ports: [{ id: 'upper', x: 2, y: -23, r: 9 }, { id: 'lower', x: 2, y: 0, r: 9 }, { id: 'eye', x: 1, y: 34 }], spec: 'rope 8.5–11 mm' },
  { id: 'petzl-id-s', kind: 'descender', brand: 'Petzl', name: "I'D S", box: [-25, -39, 15, 57], ports: [{ id: 'eye', x: 0, y: -31 }, { id: 'cam', x: 0, y: 3, r: 10 }], spec: 'rope 10–11.5 mm' },
  { id: 'petzl-maestro-s', kind: 'descender', brand: 'Petzl', name: 'MAESTRO S', box: [-31, -46, 27, 37], ports: [{ id: 'eye', x: 0, y: -27 }, { id: 'cam', x: -3, y: 2, r: 13 }], spec: 'rope 10.5–11.5 mm' },
  { id: 'petzl-croll-s', kind: 'chest-ascender', brand: 'Petzl', name: 'CROLL S', box: [-17, -25, 14, 26], ports: [{ id: 'rope', x: -7, y: -3 }, { id: 'eye', x: 6, y: 16 }], spec: 'rope 8–11 mm' },
  { id: 'petzl-micro-traxion', kind: 'pulley-capture', brand: 'Petzl', name: 'MICRO TRAXION', box: [-21, -37, 19, 17], ports: [{ id: 'eye', x: 0, y: -23 }, { id: 'wheel', x: 0, y: 0, r: 13 }], spec: '' },
  { id: 'petzl-tandem', kind: 'trolley', brand: 'Petzl', name: 'TANDEM', box: [-36, -17, 36, 36], ports: [{ id: 'left', x: -20.5, y: 0, r: 10 }, { id: 'right', x: 20.5, y: 0, r: 10 }, { id: 'eye', x: 0, y: 25 }], spec: '' },
  { id: 'petzl-nest', kind: 'stretcher-plain', brand: 'Petzl', name: 'NEST', box: [-98, -24, 88, 24], ports: [{ id: 'head', x: -90, y: 0 }, { id: 'foot', x: 78, y: 0 }], spec: 'load up to 150 kg' },
  { id: 'petzl-nest-bridle', kind: 'stretcher', brand: 'Petzl', name: 'NEST with bridle', box: [-98, -88, 88, 24], ports: [{ id: 'master', x: 0, y: -82 }, { id: 'head', x: -90, y: 0 }, { id: 'foot', x: 78, y: 0 }], spec: 'load up to 150 kg' },
]

export const BRANDS = [...new Set(PRODUCTS.map((p) => p.brand))]
const byId = new Map(PRODUCTS.map((p) => [p.id, p]))

interface Versioned { kind: string; model?: string }
/** The product of an item, or undefined for generic and unknown ones. */
export const productOf = (g: Versioned): Product | undefined => {
  const p = g.model ? byId.get(g.model) : undefined
  return p?.kind === g.kind ? p : undefined
}
export const productsFor = (kind: string): Product[] => PRODUCTS.filter((p) => p.kind === kind)
/** Size and ports of an item in its chosen version. */
export const shapeOf = (g: Versioned): Pick<GearType, 'box' | 'ports'> | undefined => productOf(g) ?? gearType(g.kind)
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
