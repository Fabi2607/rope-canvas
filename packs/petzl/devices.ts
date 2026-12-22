import { FRAMES, carabiner, type Carabiner, type CarabinerKind, type Frame } from '../../src/model/carabiners'
import { PETZL_PULLEYS } from './pulleys'
import { PETZL_ROPE_GRABS } from './rope-grabs'
import type { Product } from '../../src/model/products'

/** Shapes that no generic symbol uses, measured like those in carabiners.ts. */
export const PETZL_FRAMES = {
  /** VULCAN: 100 mm inside, and 49 mm wide. */
  wideD: { length: 126, bar: 10.6, body: [[53.6, 34], [51.6, 24.5], [47.2, 16.4], [41, 10.6], [32.5, 7.1], [22.5, 5.3], [14, 7], [8, 12.2], [5.3, 20.5], [5.3, 75], [6.3, 84], [10, 90.8], [18.5, 94.5], [26, 93.8], [34, 90.7], [41, 85.2], [45.2, 78]], gate: [[53.7, 36], [45.6, 74]], axis: 20.8 },
  /** ATTACHE. Petzl gives no length: this one is an estimate. */
  smallPear: { length: 104, bar: 11.7, body: [[62.5, 34], [61, 24.3], [56.8, 17], [50.1, 11.5], [41.3, 8], [28.5, 5.8], [20.5, 6], [13.2, 8.7], [8.4, 14], [6.2, 22.5], [12.7, 75], [14.4, 83.5], [18.6, 90], [26, 93.8], [33, 93.8], [40.7, 90.6], [46.5, 84.5]], gate: [[62, 35.3], [48, 82]], axis: 28.2 },
  /** Sm'D: 70 mm inside. */
  smallD: { length: 91, bar: 11.8, body: [[55.6, 31.5], [52.5, 22.7], [47.1, 15.6], [39.9, 10.4], [30.9, 7.1], [20.5, 5.9], [13.3, 7.3], [8.3, 12.1], [6.2, 21], [6.1, 73], [7.2, 84.5], [10.6, 90.6], [18.5, 94.1], [26, 93.8], [32.7, 91.3], [39.2, 85.7], [43.6, 79]], gate: [[55.3, 33], [44.3, 77]], axis: 20.4 },
  /** SPIRIT: 57 × 94 mm. */
  light: { length: 94, bar: 12.2, body: [[53.6, 34.8], [50.2, 26], [45.1, 18.7], [38.4, 12.6], [30.5, 8.4], [20, 6.1], [13.8, 7], [8.9, 11], [6.3, 19], [6.1, 78], [7.8, 87.6], [12.3, 92.3], [18.5, 93.9], [27.6, 92.3], [35.5, 88.3], [41.3, 82.4]], gate: [[52.4, 34.5], [42.6, 81.6]], axis: 18.8 },
} satisfies Record<string, Frame>

/** Petzl carabiners, all at the same scale. Two versions of one model differ only in how they lock. */
const petzl = (id: string, kind: CarabinerKind, name: string, shape: Carabiner, spec: string): Product & { shape: Carabiner } => ({ id: `petzl-${id}`, kind, brand: 'Petzl', name, box: shape.box, ports: shape.ports, spec, shape })
const { oval, d, pear, bent, braking } = FRAMES
const { wideD, smallPear, smallD, light } = PETZL_FRAMES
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

export const PETZL: Product[] = [
  ...PETZL_CARABINERS,
  ...PETZL_PULLEYS,
  ...PETZL_ROPE_GRABS,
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
