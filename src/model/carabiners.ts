import type { Port } from './catalog'

/*
 * Carabiners in their real proportions. Generic symbols and products are made from the same frames,
 * so the drawing, the box and the ports always agree.
 *
 * Frames are measured from product photos, in percent of the outer length: x from the outer edge of
 * the spine towards the gate, y down from the top. Drawing units are the same for all of them:
 * an oval of 113 mm is 54 units long.
 */
export type Point = [x: number, y: number]

export interface Frame {
  /** Outer length in mm. */
  length: number
  /** Thickness of the bar in percent. */
  bar: number
  /** Centre line of the body from the nose, round the top, down the spine and round the bottom to the hinge. */
  body: Point[]
  /** Centre line of the gate, from the nose to the hinge pin. */
  gate: [nose: Point, hinge: Point]
  /** The line the load pulls along: both ends are widest open here. */
  axis: number
  /** An extra opening on the spine for the braking strand. */
  spur?: { arm: Point[]; hook: Point[]; wire: [Point, Point]; port: Point }
}

const oval: Point[] = [[49.5, 27.5], [47.2, 20], [41.8, 12.8], [34.7, 7.9], [24.3, 5.6], [15, 7.8], [8, 14.5], [5.6, 25], [5.6, 75], [8, 85.5], [15, 92.2], [24.3, 94.4], [34.7, 92], [41.8, 86.6], [46.4, 79]]

export const FRAMES = {
  /** OK and OXAN: 88 mm inside, and 40 mm wide. */
  oval: { length: 113, bar: 11, body: oval, gate: [[49.7, 29], [47, 74.5]], axis: 24.3 },
  /** Am'D. Petzl gives no length: this follows from the TRIACT-LOCK sleeve, the same part as on the OK. */
  d: { length: 111, bar: 10.7, body: [[53.6, 30], [50.1, 21.3], [44.7, 14.3], [37.4, 9.2], [28.5, 6.2], [20.5, 5.5], [12.1, 8.1], [7.4, 14], [5.7, 23.5], [5.5, 75], [6.9, 85], [11.2, 91.2], [20, 94.5], [28.5, 93.8], [35.3, 91], [41.8, 85.3], [46, 78]], gate: [[53.3, 31.5], [46.7, 74.8]], axis: 21.5 },
  /** VULCAN: 100 mm inside, and 49 mm wide. */
  wideD: { length: 126, bar: 10.6, body: [[53.6, 34], [51.6, 24.5], [47.2, 16.4], [41, 10.6], [32.5, 7.1], [22.5, 5.3], [14, 7], [8, 12.2], [5.3, 20.5], [5.3, 75], [6.3, 84], [10, 90.8], [18.5, 94.5], [26, 93.8], [34, 90.7], [41, 85.2], [45.2, 78]], gate: [[53.7, 36], [45.6, 74]], axis: 20.8 },
  /** WILLIAM. The length follows from the sleeve, as for the Am'D. */
  pear: { length: 112, bar: 11.2, body: [[63.5, 34], [62, 24], [57.3, 17], [49.6, 11.4], [40, 7.6], [28.5, 5.6], [20.3, 6], [12.5, 9.5], [7.7, 15.6], [6, 24.5], [12.5, 77], [15.6, 87.3], [21.7, 92.8], [29.3, 94.3], [39.3, 91.8], [47, 87], [52.8, 80]], gate: [[62.8, 35.5], [54, 77]], axis: 28.2 },
  /** ATTACHE. Petzl gives no length: this one is an estimate. */
  smallPear: { length: 104, bar: 11.7, body: [[62.5, 34], [61, 24.3], [56.8, 17], [50.1, 11.5], [41.3, 8], [28.5, 5.8], [20.5, 6], [13.2, 8.7], [8.4, 14], [6.2, 22.5], [12.7, 75], [14.4, 83.5], [18.6, 90], [26, 93.8], [33, 93.8], [40.7, 90.6], [46.5, 84.5]], gate: [[62, 35.3], [48, 82]], axis: 28.2 },
  /** Sm'D: 70 mm inside. */
  smallD: { length: 91, bar: 11.8, body: [[55.6, 31.5], [52.5, 22.7], [47.1, 15.6], [39.9, 10.4], [30.9, 7.1], [20.5, 5.9], [13.3, 7.3], [8.3, 12.1], [6.2, 21], [6.1, 73], [7.2, 84.5], [10.6, 90.6], [18.5, 94.1], [26, 93.8], [32.7, 91.3], [39.2, 85.7], [43.6, 79]], gate: [[55.3, 33], [44.3, 77]], axis: 20.4 },
  /** SPIRIT: 57 × 94 mm. */
  light: { length: 94, bar: 12.2, body: [[53.6, 34.8], [50.2, 26], [45.1, 18.7], [38.4, 12.6], [30.5, 8.4], [20, 6.1], [13.8, 7], [8.9, 11], [6.3, 19], [6.1, 78], [7.8, 87.6], [12.3, 92.3], [18.5, 93.9], [27.6, 92.3], [35.5, 88.3], [41.3, 82.4]], gate: [[52.4, 34.5], [42.6, 81.6]], axis: 18.8 },
  /** DJINN: 62 × 100 mm. The spine is bent. */
  bent: { length: 100, bar: 11.7, body: [[55.8, 35.1], [53, 26.9], [48.2, 19.7], [41.2, 13.3], [33.3, 8.9], [23, 5.9], [16.5, 7], [11.7, 11.8], [9, 20.5], [6, 44.5], [10.2, 79], [12.4, 88], [17.4, 92.9], [23.3, 94.1], [31.9, 91.7], [38.8, 87.2], [44, 81.5]], gate: [[53.6, 35.8], [46, 80]], axis: 22.3 },
  /** FREINO Z: 77 mm inside, and 37 mm wide. The wire closes the opening for the braking strand. */
  braking: {
    length: 100, bar: 10.8, body: [[71.5, 28], [68.6, 20], [62.5, 13], [54, 8.2], [42.5, 5.6], [34.5, 7.4], [29.3, 12.5], [27.2, 21], [27.3, 50], [29, 73], [31.2, 84], [36, 91], [43, 94.2], [52, 92.5], [60, 86.5], [65.5, 78]], gate: [[71.9, 28.7], [66.5, 73.5]], axis: 42,
    spur: { arm: [[40, 5.8], [24, 7.5], [8, 14]], hook: [[3.2, 51], [4, 62], [7, 72.5], [12, 79.5], [19, 82.5], [30, 82]], wire: [[7, 15.5], [3.8, 53]], port: [9, 77] },
  },
} satisfies Record<string, Frame>

const PER_MM = 54 / 113
/** Our outline makes the bar a little thicker than it is. */
const OUTLINE = 1

export interface Carabiner {
  /** Body, as a path and as points on it. */
  body: string
  nose: Point
  hinge: Point
  /** Full thickness of the bar. */
  thick: number
  spur?: { arm: string; hook: string; wire: [Point, Point] }
  box: [number, number, number, number]
  ports: Port[]
}

const round = (n: number) => Math.round(n * 100) / 100

/**
 * A smooth curve through points. At each one it has the direction of the circle through it and its neighbours.
 * Beside a much longer piece, such as the spine, it has the direction of that piece, so the spine is straight.
 */
function curve(p: Point[]): string {
  const ways = p.map((b, i): Point => {
    const a = p[i - 1] ?? b, c = p[i + 1] ?? b
    const [ab, bc] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])]
    if (Math.max(ab, bc) > 2.5 * Math.min(ab, bc) && ab && bc) return ab > bc ? [(b[0] - a[0]) / ab, (b[1] - a[1]) / ab] : [(c[0] - b[0]) / bc, (c[1] - b[1]) / bc]
    const way = [0, 1].map((k) => (ab ? ((b[k] - a[k]) / ab) * (bc || 1) : 0) + (bc ? ((c[k] - b[k]) / bc) * (ab || 1) : 0))
    const l = Math.hypot(way[0], way[1])
    return [way[0] / l, way[1] / l]
  })
  return p.map((b, i) => {
    if (!i) return `M${round(b[0])} ${round(b[1])}`
    const a = p[i - 1], h = Math.hypot(b[0] - a[0], b[1] - a[1]) / 3
    return `C${[a[0] + ways[i - 1][0] * h, a[1] + ways[i - 1][1] * h, b[0] - ways[i][0] * h, b[1] - ways[i][1] * h, b[0], b[1]].map(round).join(' ')}`
  }).join('')
}

/**
 * A frame in symbol coordinates: the load pulls along x = 0, with the gate on the right.
 * Carabiners hang with the nose down unless `noseUp` is set. Then gravity closes a screw sleeve,
 * and the wide end holds the rope. With `reach`, the ports lie that far from the middle, whatever the real length.
 */
export function carabiner(frame: Frame, { noseUp = false, reach }: { noseUp?: boolean; reach?: number } = {}): Carabiner {
  const ends = frame.body.map((p) => p[1]), high = Math.min(...ends), low = Math.max(...ends)
  const unit = reach ? (2 * reach) / (low - high) : (frame.length * PER_MM) / 100, flip = noseUp ? 1 : -1
  const at = ([x, y]: Point): Point => [(x - frame.axis) * unit, (y - (low + high) / 2) * unit * flip]
  const body = frame.body.map(at), [nose, hinge] = frame.gate.map(at), thick = frame.bar * unit + OUTLINE
  const ys = body.map((p) => p[1]), [top, bottom] = [round(Math.min(...ys)), round(Math.max(...ys))]
  const spur = frame.spur && { arm: frame.spur.arm.map(at), hook: frame.spur.hook.map(at), wire: frame.spur.wire.map(at) as [Point, Point], port: at(frame.spur.port) }
  const all = [...body, ...(spur ? [...spur.arm, ...spur.hook] : [])], half = thick / 2
  // The sleeve is wider than the bar.
  const right = Math.max(...body.map((p) => p[0]), nose[0] + 1.5)
  // A rope in the eye lies 2.5 beyond the edge of the bar, see `onBar`.
  const r = round(half + 2.5)
  return {
    body: curve(body), nose, hinge, thick,
    ...(spur && { spur: { arm: curve(spur.arm), hook: curve(spur.hook), wire: spur.wire } }),
    box: [Math.floor(Math.min(...all.map((p) => p[0])) - half), Math.floor(top - half), Math.ceil(right + half), Math.ceil(bottom + half)],
    ports: [{ id: 'top', x: 0, y: top, r, bar: true }, { id: 'bottom', x: 0, y: bottom, r, bar: true }, ...(spur ? [{ id: 'spur', x: round(spur.port[0]), y: round(spur.port[1]), r: 5 }] : [])],
  }
}

export type CarabinerKind = 'carabiner' | 'carabiner-open' | 'carabiner-lock' | 'carabiner-pear' | 'carabiner-d' | 'carabiner-braking'
/** All generic carabiners have their ports at the same place, so one can replace another. */
const REACH = 23.5
export const CARABINERS: Record<CarabinerKind, Carabiner> = {
  carabiner: carabiner(FRAMES.bent, { noseUp: true, reach: REACH }),
  'carabiner-open': carabiner(FRAMES.bent, { noseUp: true, reach: REACH }),
  'carabiner-lock': carabiner(FRAMES.oval, { reach: REACH }),
  'carabiner-pear': carabiner(FRAMES.pear, { reach: REACH }),
  'carabiner-d': carabiner(FRAMES.d, { reach: REACH }),
  'carabiner-braking': carabiner(FRAMES.braking, { reach: REACH }),
}
