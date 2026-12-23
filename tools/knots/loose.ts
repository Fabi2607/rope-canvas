/*
 * Loosely tied knots: which way each rope goes, and what it passes over and under.
 * `tighten.ts` pulls them tight; the app only holds the result.
 * z is depth, higher is nearer to the viewer.
 */
export type P3 = [x: number, y: number, z: number]

const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Centripetal Catmull-Rom: smooth, passes through every point, no overshoot loops. */
function spline(points: P3[], steps = 14): P3[] {
  const ext = (a: P3, b: P3): P3 => [2 * a[0] - b[0], 2 * a[1] - b[1], a[2]]
  const n = points.length
  const all = [ext(points[0], points[1]), ...points, ext(points[n - 1], points[n - 2])]
  const out: P3[] = [points[0]]
  for (let i = 1; i < n; i++) {
    const [a, b, c, d] = [all[i - 1], all[i], all[i + 1], all[i + 2]]
    const t1 = Math.sqrt(dist(a, b)), t2 = t1 + Math.sqrt(dist(b, c)), t3 = t2 + Math.sqrt(dist(c, d))
    const mix = (p: P3, q: P3, s: number, e: number, t: number): P3 => {
      const k = (t - s) / (e - s)
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]
    }
    for (let s = 1; s <= steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps
      const ab = mix(a, b, 0, t1, t), bc = mix(b, c, t1, t2, t), cd = mix(c, d, t2, t3, t)
      const p = mix(mix(ab, bc, 0, t2, t), mix(bc, cd, t1, t3, t), t1, t2, t)
      const k = s / steps
      out.push([p[0], p[1], b[2] + (c[2] - b[2]) * k])
    }
  }
  return out
}

/** A strand beside another one, at a distance to its left (+) or right (-). */
const beside = (c: P3[], by: number): P3[] => c.map((p, i) => {
  const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)]
  const l = dist(a, b) || 1
  return [p[0] - ((b[1] - a[1]) / l) * by, p[1] + ((b[0] - a[0]) / l) * by, p[2]]
})

const last = (p: P3[]) => p[p.length - 1]
const shift = (p: P3[], dx: number): P3[] => p.map(([x, y, z]) => [x + dx, y, z])
const place = (p: P3[], fn: (x: number, y: number) => [number, number]): P3[] => p.map(([x, y, z]) => [...fn(x, y), z])

// Figure of eight: in through one lobe, around the other, back across, around, and out.
const EIGHT: P3[] = [
  [-21, 0, 0], [-13.5, 0.4, 1], [-5, 3, 0], [1, 6.6, -1], [8, 9, 0], [14.5, 1, 1], [9, -8.4, 0], [3.5, -4, -1],
  [0, 0, 0], [-3.5, 4, 1], [-9, 8.4, 0], [-14.5, -1, -1], [-8, -9, 0], [-1, -6.6, 1], [5, -3, 0], [13.5, -0.4, -1], [21, 0, 0],
]
const OVERHAND: P3[] = [
  [-18, 0, 0], [-11, 1, 1], [-4, -1, 0], [0, -4, -1], [6, -8, 0], [11.5, 0, 1], [6, 7.6, 0], [0, 9, 0], [-6, 7.6, 0],
  [-11.5, 0, -1], [-6, -8, 0], [0, -4, 1], [4, -1, 0], [11, 1, -1], [18, 0, 0],
]
const LOOP: P3[] = [[10, 7, 0], [1, 6.5, 0], [-4, 0, 0], [1, -6.5, 0], [10, -7, 0]]

// Bowline, from the tail: down through the small loop, around behind the standing part,
// back through, around the main loop, then the small loop itself and the standing part.
const BOWLINE: P3[] = [
  [13, -3.4, 0], [20, -3, -1], [25, -3, 0], [31, -5, 1], [38, -7, 1], [45, -7, 0], [49, 0, -1], [45, 6, 0], [38, 4.6, 1], [29, 2.6, 0], [20, 2.4, -1],
  [12, 5, 0], [-4, 7, 0], [-11, 0, 0], [-5, -8, 0], [6, -10.6, 0], [24, -12, 0], [34, -11, 0], [38.5, -5, 0], [38, 4, 0], [31, 10, 0], [23, 8.6, 0], [20, 0, 0.5],
  [23, -7, 0], [30, -7.4, 0], [36, -3, -1], [42, 0, 0], [49, 0, 0], [56, 0, 0],
]

// Double overhand: the strand wraps around itself and the tail passes through the wraps.
// Two wraps show on this side; the others run behind.
const BARREL: P3[] = [
  [-5, -3.4, 0], [4, -2.8, 0], [16, -2.4, 0], [23, -2.6, 0], [27.5, -5, -0.5], [26, -8, -1], [23.4, 0, -2], [21, 8.6, 0], [18.6, 0, 2], [16.4, -8.6, 0],
  [14.4, 0, -2], [12.8, 8.6, 0], [10.4, 0, 2], [8.2, -8.6, 0], [6.4, 0, -2], [4, 7.4, -1], [0, 6.6, 0], [0.6, 2.8, 0], [8, 2.2, 0], [16, 2.2, 0], [26, 1, 0], [35, 0, 0],
]

// Slip knot, from the tail: in under the crossing and over the rim of the overhand, around the
// loop, back the same way, and then the overhand itself. Pulling the tail takes the loop out.
const SLIP: P3[] = [
  [66, -29, 0], [58, -22, 0], [49, -14, 0], [42.5, -7.4, -1], [38, -4.4, 0], [31, -3, 1], [23, -5, 0], [12, -7, 0], [2, -6, 0], [-4, 0, 0], [2, 6, 0], [12, 7, 0], [23, 4.6, 0],
  [31, 3.4, 1], [39, 1.6, 0], [46, -2.6, -1], [52, -6.4, 0], [57, 0.6, 1], [51, 9, 0], [44, 10.6, 0], [36.5, 8.6, 0], [31, 0, -1], [36.5, -9.4, 0], [44, -4.6, 1], [49, -0.6, 0], [57, 1, -1], [64, 0, 0], [68, 0, 0],
]

/** A knot in a doubled rope. The loop lies round the origin and both ends leave along +x. */
function onABight(centre: P3[], loop: P3[], gap: number): P3[] {
  const c = spline(centre), standing = beside(c, -gap), back = beside(c, gap).reverse()
  return [...back, ...spline([last(back), ...loop, standing[0]]).slice(1, -1), ...standing]
}
/**
 * Bowline on a bight: a bowline followed by both strands. The collar behind the standing
 * part is one strand, and from it each side leads through the small loop and round its own main loop.
 */
const BOWLINE_BIGHT = (() => {
  const around: P3[] = [
    [13, 6, 0], [3, 8.5, 0], [-6, 0, 0], [2, -11, 0], [14, -14.5, 0], [27, -16, 0], [39, -13, 0], [44.5, -5, 0], [44, 5, 0], [36, 12.5, 0], [25, 10, 0], [20, 0, 0.5],
    [25, -8, 0], [34, -8, 0], [43, -3, -1], [51, 0, 0], [60, 0, 0], [66, 0, 0],
  ]
  const half = (by: number, leg: P3[]): P3[] => spline([...leg, ...beside(spline(around, 4), by).filter((_, i) => i % 4 === 0)], 8)
  const a = half(-2.8, [[59, 0, -1], [56, 10, 0], [46, 8.5, 1], [33, 4, 0.5], [22, 4, -1]])
  const b = half(2.8, [[59, 0, -1], [56, -10, 0], [46, -9.5, 1], [33, -2.5, 0.5], [22, -2, -1]])
  return place([...b].reverse().concat(a.slice(1)), (x, y) => [y, -x])
})()

/** Butterfly: two half twists, then the loop is laid over the standing strands and led up through the middle. */
const BUTTERFLY_HALF: P3[] = [
  [-42, 3, 0], [-21, 3, 0], [0, 8, 0.4], [11, 24, 0], [0, 40, -0.4], [-12, 47, 0], [-21, 37, 0], [-21.5, 14, 1], [-16, -4, 1],
  [-7, -8, 0], [-3.2, 1, -1], [-3.2, 15, -1], [-3.2, 34, 1], [-3.2, 50, 1], [-8, 64, 0], [0, 76, 0],
]
const BUTTERFLY = place(spline([...BUTTERFLY_HALF, ...BUTTERFLY_HALF.slice(0, -1).reverse().map(([x, y, z]): P3 => [-x, y, z === -0.4 || z === 0.4 ? 0 : z])], 8), (x, y) => [x * 0.8, 10 - y * 0.8])


// Hitches go round a bar along the x axis: z > 0 is in front of it. Both start with the loaded strand.
/** Munter: both ends of the crosspiece go up behind the bar. The brake strand comes forward over the top. */
const MUNTER: P3[] = [
  [0, 70, 0], [0, 30, 0], [-1, 14, 3], [-1, 0, 6], [-3, -7, 0], [-8, 0, -6], [-11, 9, -3], [-7, 16, 5], [0, 18, 10], [7, 16, 5],
  [10, 9, -3], [9, 0, -6], [7, -7, 0], [8, 0, 6], [12, 14, 5], [20, 40, 0], [26, 70, 0],
]
/** Clove: the crosspiece goes up in front of the bar, and the tail, coming from behind, is trapped over it. */
const CLOVE: P3[] = [
  [0, 70, 0], [0, 30, 0], [-2, 14, 3], [-3, 0, 6], [-4, -7, 0], [-9, 0, -6], [-12, 10, -2], [-7, 17, 8], [0, 18, 9], [8, 14, 9], [11, 8, 8],
  [11, 0, 6], [10, -7, 0], [5, 0, -6], [4, 9, -3], [3, 17, 15], [-4, 26, 14], [-8, 50, 8], [-10, 70, 0],
]

/**
 * Double munter: a munter whose brake strand goes on behind the loaded strand and once more round the bar, from the
 * front to the back.
 */
const DOUBLE_MUNTER: P3[] = [
  [0, 90, 0], [0, 44, 3], [0, 30, 3], [-1, 14, 3], [-1, 0, 6], [-3, -7, 0], [-7, 0, -6], [-10, 9, -3], [-6, 16, 5], [0, 18, 10], [6, 16, 5],
  [9, 9, -3], [8, 0, -6], [9, -7, 0], [12, 0, 6], [15, 14, 5], [12, 26, 0], [0, 30, -6], [-13, 26, 0], [-16, 12, 6], [-16, 0, 6], [-18, -7, 0], [-21, 0, -6], [-23, 14, -5], [-25, 40, 0], [-28, 90, 0],
]
/**
 * Munter tied off with a slip knot round the loaded strand: the brake strand makes a ring over the loaded strand, and a
 * bight of it comes round behind the loaded strand, over the rim of the ring and down through it.
 */
const TIED_OFF_MUNTER: P3[] = [
  [0, 150, 0], [0, 100, 0], [0, 50, 0], [0, 30, 0], [-1, 14, 3], [-1, 0, 6], [-3, -7, 0], [-8, 0, -6], [-11, 9, -3], [-7, 16, 5], [0, 18, 10], [7, 16, 5],
  [10, 9, -3], [9, 0, -6], [7, -7, 0], [8, 0, 6], [12, 14, 5], [16, 30, 2],
  // The ring.
  [12, 42, 3], [0, 47, 5], [-14, 48, 0], [-25, 53, 0], [-29, 61, 0], [-24, 69, 1], [-12, 72, 2], [0, 71, 5], [10, 66, 0], [14, 56, -1], [12, 46, -3],
  // Behind the loaded strand, over the rim, through the ring and out below it; and back beside itself.
  [6, 38, -5], [0, 34, -6], [-8, 34, -2], [-12, 41, 3], [-13, 48, 5], [-14, 60, 0], [-14, 72, -4], [-13, 88, 0], [-14, 98, 0], [-19, 103, 0], [-24, 98, 0],
  [-22, 88, 0], [-20, 72, -4], [-20, 60, 0], [-20, 48, 5], [-19, 38, 3], [-13, 28, -2], [0, 26, -6], [14, 24, -4], [34, 26, 0], [90, 34, 0],
]
/**
 * Munter mule overhand: the tied-off munter, whose slip loop is tied off once more, with an overhand round the loaded
 * strand. Both strands of the loop make the overhand.
 */
const MULE_OVERHAND: P3[] = (() => {
  const out = TIED_OFF_MUNTER.findIndex(([x, y]) => x === -14 && y === 72), back = TIED_OFF_MUNTER.findIndex(([x, y]) => x === -20 && y === 72)
  const middle = spline([
    [-17, 72, -4], [-18, 86, 2], [-20, 100, 6], [-20, 118, -6], [-15, 133, 4], [-6, 139, 9], [4, 139, 9], [16, 134, 4], [22, 119, 0], [14, 104, -5], [0, 100, -9],
    [-12, 99, -8], [-21, 99, -7], [-32, 102, -2], [-35, 111, 3], [-29, 118, 6], [-20, 119, 6], [-11, 123, 3], [-8, 131, -3], [-9, 140, -5], [-11, 154, 0], [-14, 172, 0],
  ])
  const a = beside(middle, 2.9), b = beside(middle, -2.9), [down, up] = a[0][0] > b[0][0] ? [a, b] : [b, a]
  const loaded = TIED_OFF_MUNTER.slice(0, out).map(([x, y, z]): P3 => [x, y === 150 ? 260 : y, z])
  return [...loaded, ...down, [-12, 178, 0], [-15, 181, 0], [-18, 178, 0], ...up.reverse(), ...TIED_OFF_MUNTER.slice(back + 1)]
})()
/** Girth hitch: the crosspiece comes from behind the bar and lies in front of both strands. */
const GIRTH: P3[] = [
  [-3.2, 70, 0], [-3.2, 30, 0], [-3.2, 14, 3], [-3.2, 0, 6], [-5, -7, 0], [-10, 0, -6], [-12, 9, -3], [-8, 16, 5], [0, 18, 10], [8, 16, 5],
  [12, 9, -3], [10, 0, -6], [5, -7, 0], [3.2, 0, 6], [3.2, 14, 3], [3.2, 30, 0], [3.2, 70, 0],
]
/**
 * The Halterbund: a munter hitch tied with doubled cord. Its two brake strands then go once more round the loaded ones,
 * and out between them, which holds them. The last two numbers say in which direction the one strand lies beside the other.
 */
const HALTERBUND = (() => {
  const way: [...P3, number, number][] = [
    [0, 150, 0, 1, 0], [0, 90, 0, 1, 0], [0, 40, 0, 1, 0], [0, 20, 3, 1, 0], [0, 0, 6, 1, 0], [-4, -8, 0, 1, 0], [-11, 0, -6, 1, 0], [-14, 12, -4, 1, 0],
    // The crosspiece, and round the bar again.
    [-14, 20, 0, 0.7, -0.7], [-8, 25, 6, 0, -1], [0, 25, 9, 0, -1], [8, 24, 6, 0, -1], [14, 19, 0, -0.7, -0.7], [14, 10, -4, -1, 0], [12, 0, -6, -1, 0], [14, -8, 0, -1, 0], [18, 0, 6, -1, 0], [20, 14, 6, -1, 0],
    // Round the loaded strands, and between them.
    [18, 30, 4, -0.7, -0.7], [10, 39, 6, 0, -1], [0, 43, 8, 0, -1], [-12, 46, 4, 0, -1], [-18, 51, 0, 0, -1], [-12, 56, -5, 0, -1], [0, 59, -8, 0, -1], [12, 62, -5, 0, -1], [18, 68, 0, 0, -1],
    [12, 74, 5, 0, -1], [5, 76, 6, 0, -1], [-5, 79, -6, 0, -1], [-14, 83, -5, 0, -1], [-30, 93, 0, 0, -1], [-80, 125, 0, 0, -1],
  ]
  return [2.9, -2.9].map((by) => spline(way.map(([x, y, z, u, v]): P3 => [x + u * by, y + v * by, z])))
})()
/**
 * Double figure of eight with two loops, tied on a bight: both strands make the eight and go out through its last lobe
 * as two loops, one beside the other. They come back the same way. What is left of the bight was passed over the whole
 * knot, so it lies round the ropes: beside the lobe there, over the ropes in front, and closed behind the knot.
 */
const TWO_LOOPS = (() => {
  const G = 2.3, eight = spline(EIGHT.map(([x, y, z]): P3 => [x * 2, y * 2, z * 1.8])).reverse()
  const from = (test: (x: number, y: number) => boolean) => eight.findIndex(([x, y], i) => i > eight.length / 4 && test(x, y))
  // From the standing part (+x) to the loops (-x). On the way back, the strand on the inside of the lobe round the ropes
  // turns behind the knot before it gets there; the other one follows the lobe on its outside, back to where it began.
  const begin = eight.findIndex(([x, y], i) => i > eight.length / 2 && x < 3 && y > 9), lobe = from((x, y) => x > 16 && y < -13)
  const strand = (s: 1 | -1) => {
    const out = beside(eight, s * G), back = beside(eight, 3 * s * G).slice(s > 0 ? begin : lobe).reverse()
    const a = last(out), b = back[0], n = -s
    const ear: P3[] = [[-62, n * 14, 0], [-80, n * 22, 0], [-92, n * 32, 0], [-88, n * 42, 0], [-76, n * 38, 0], [-60, n * 22, 0]]
    return { out, ear: spline([a, ...(Math.abs(a[1]) < Math.abs(b[1]) ? ear : ear.reverse()), b]).slice(1, -1), back }
  }
  const inner = strand(1), outer = strand(-1)
  const behind = spline([last(inner.back), [7, 6, -4.5], [11, 0, -7], [12, -9, -7.5], [13, -18, -5], last(outer.back)]).slice(1, -1)
  return [...inner.out, ...inner.ear, ...inner.back, ...behind, ...outer.back.reverse(), ...outer.ear.reverse(), ...outer.out.reverse()]
})()
/**
 * Figure of eight with three loops: a long bight is tied into an eight, and its end follows the knot all the way back.
 * That gives two loops side by side, and a third, the end of the bight, that stands free beside the ropes.
 */
const THREE_LOOPS = (() => {
  const G = 2.6, eight = spline(EIGHT.map(([x, y, z]): P3 => [x * 3.4, y * 3.4, z * 2])).reverse()
  // Side by side: one rope out, its way back, the other rope out, its way back.
  const [out1, back1, out2, back2] = [-3, -1, 1, 3].map((by) => beside(eight, by * G))
  const ear = (from: P3, to: P3): P3[] => {
    const s = Math.sign(from[1] + to[1]), inner: P3[] = [[-88, s * 7, 0], [-108, s * 16, 0], [-124, s * 28, 0], [-126, s * 40, 0], [-112, s * 42, 0], [-90, s * 23, 0]]
    return spline([from, ...(Math.abs(from[1]) < Math.abs(to[1]) ? inner : inner.reverse()), to]).slice(1, -1)
  }
  // The third loop goes over the second rope and out to that side.
  const a = back1[0], b = back2[0], s = Math.sign(b[1])
  const third = spline([a, [84, a[1], 4], [96, s * 6, 7], [110, s * 22, 5], [124, s * 38, 0], [118, s * 48, 0], [104, s * 42, 0], [88, s * 20, 0], b]).slice(1, -1)
  const strand = [...out1, ...ear(last(out1), last(back1)), ...back1.reverse(), ...third, ...back2, ...ear(last(back2), last(out2)), ...out2.reverse()]
  return { strand, side: s }
})()
/** Figure-eight bend with a loop: one rope makes a figure-eight on a bight, the other follows it from the loop's side. */
const LOOPED_BEND = (() => {
  const c = shift(EIGHT.map(([x, y, z]): P3 => [x * 3.4, y * 3.4, z * 2]), 92), G = 2.6
  const mid = spline(c), a = beside(mid, -G), b = beside(mid, G).reverse(), other = beside(mid, 3 * G)
  const loop = spline([last(b), ...LOOP, a[0]]).slice(1, -1)
  return [[...b, ...loop, ...a], other]
})()

/** Turns round the bar: up in front of it, over, and down behind. Angles in turns, 0 is in front. */
const coil = (x0: number, x1: number, t0: number, t1: number, r = 11): P3[] => {
  const n = Math.ceil(Math.abs(t1 - t0) * 10)
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = 2 * Math.PI * (t0 + ((t1 - t0) * i) / n)
    return [x0 + ((x1 - x0) * i) / n, -r * Math.sin(a), r * Math.cos(a)]
  })
}
// Friction hitches go round the main rope, which is the bar here. The load pulls towards +x.
/** Prusik: from the middle outwards, across the front of all turns, and back to the middle. Both legs leave under the crosspiece. */
const PRUSIK: P3[] = [
  [56, 25, 6], [40, 24, 7], [22, 23, 7], [8, 21, 6], [-1, 18, 6], ...coil(-3, -19, -0.15, 2.85),
  [-15, 8, 17], [-6, 5, 18], [6, 5, 18], [15, 8, 17],
  ...coil(3, 19, -0.15, 2.85).reverse(), [4, 14, 7], [12, 14, 9], [26, 16, 9], [40, 18, 8], [56, 19.4, 6],
]
/** Autoblock: wound from the top down. The upper leg comes down over the turns. */
const AUTOBLOCK: P3[] = [
  [56, 25, 6], [40, 24, 7], [22, 21, 9], [0, 19, 10], [-18, 16, 8], [-21, 10, 9], ...coil(-17, 15, 0, 4.85), [21, 11, 10], [38, 18, 8], [56, 19.4, 6],
]

export interface Loose {
  strands: P3[][]
  /** What the loop is tied round, and the way from there to the knot. */
  peg?: { x: number; y: number; r: number; out: [number, number] }
  /** What stands in the loops, where it is more or less than the peg. `from` is where it stands in the loose knot. */
  pegs?: { x: number; y: number; r: number; from?: [number, number] }[]
  /** The first end of each strand is loaded: it stays straight as far as this height below the bar. */
  taut?: number
  /** How strongly, up to 1. */
  stiff?: number
  /** Distance from the peg to the knot. */
  eye?: number
  /** Or the distance from the peg to the far side of the knot, where the loops cross each other. */
  reach?: number
  rounds?: number
  /** Half the thickness of the bar that a hitch goes round. */
  bar?: number
  /** How far the knot is blown up before it is tightened, across and in depth. */
  zoom?: number
  depth?: number
  flat?: number
  /** How far each strand reaches beyond the knot: at its start, at its end. */
  keep?: [number, number]
  /** Where along x the first strand starts in the end. */
  start?: number
  /** How strongly the knot is pushed up to the peg. */
  pull?: number
}

/** Leads both ends on in a straight line, so that they can be pulled. */
const led = (p: P3[], a: [number, number], b: [number, number]): P3[] => [[...a, 0], ...p, [...b, 0]]
const PEG = { x: 0, y: 0, r: 5.6, out: [1, 0] as [number, number] }
const bight = (centre: P3[]): P3[] => { const p = onABight(centre, LOOP, 2.5); return led(p, [last(p)[0] + 85, 8], [last(p)[0] + 85, 0]) }
/**
 * A figure-eight on a bight with `n` overhand knots in its tail, a little apart: the way some teams mark what a rope is
 * for (one on a traction rope, two on a belay rope). The tail turns off the standing part to make room for them.
 */
const marked = (n: number): P3[] => {
  const p = onABight(shift(EIGHT, 36), LOOP, 2.5), [x, y] = p[0], side = Math.sign(y) || 1
  const at = (k: number) => x + 16 + 30 * k
  const knots = Array.from({ length: n }, (_, k) => n - 1 - k).flatMap((k) => [...OVERHAND].reverse().map(([u, v, z]): P3 => [u + at(k), side * (10 + v), z]))
  const tail = spline([[at(n - 1) + 22, side * 10, 0], ...knots, [x + 10, y + side * 4, 0], [x + 3, y, 0]])
  return led([...tail.slice(0, -1), ...p], [at(n - 1) + 50, side * 10], [last(p)[0] + 160, 0])
}
/** Up and down from where each strand ends. */
const upDown = (p: P3[]): P3[] => led(p, [p[0][0], p[0][1] + Math.sign(p[0][1]) * 50], [last(p)[0], last(p)[1] + Math.sign(last(p)[1]) * 50])

export const LOOSE: Record<string, Loose> = {
  'eight-loop': { strands: [bight(shift(EIGHT, 36))], peg: PEG, eye: 13, keep: [9, 9] },
  'eight-loop-marked': { strands: [marked(1)], peg: PEG, eye: 13, keep: [9, 9] },
  'eight-loop-marked-twice': { strands: [marked(2)], peg: PEG, eye: 13, keep: [9, 9] },
  'overhand-loop': { strands: [bight(shift(OVERHAND, 33))], peg: PEG, eye: 13, keep: [9, 9] },
  bowline: { strands: [[...spline(BOWLINE), [130, 0, 0]]], peg: { ...PEG, x: -7 }, eye: 99, keep: [9, 9] },
  'slip-loop': { strands: [led(spline(SLIP), [118, -70], [140, 0])], peg: PEG, eye: 15, keep: [26, 9] },
  'eight-stopper': { strands: [led(spline(shift(EIGHT, 18)), [-50, 0], [90, 0])], keep: [7, 8], start: -6 },
  'barrel-stopper': { strands: [led(spline(BARREL), [-50, -3.4], [90, 0])], zoom: 1.05, depth: 3, flat: 0.01, rounds: 160, keep: [7, 8], start: -6 },
  'double-eight': { strands: [2.6, -2.6].map((by) => upDown(place(beside(spline(EIGHT), by), (x, y) => [y * 1.12, -x * 1.12]))), keep: [9, 0] },
  'bowline-bight': { strands: [led(BOWLINE_BIGHT, [2.8, -126], [-2.8, -126])], peg: { ...PEG, out: [0, -1] }, reach: 64, pull: 0.3, keep: [9, 9] },
  butterfly: { strands: [led(BUTTERFLY, [-94, -20], [94, -20])], peg: { x: 0, y: -44, r: 5.6, out: [0, 1] }, eye: 14, keep: [9, 9] },
  'flat-overhand': { strands: [2.6, -2.6].map((by) => upDown(place(beside(spline([[-30, 0, 0], ...OVERHAND, [24, 0, 0]]), by), (x, y) => [y * 1.15, x * 1.15]))), keep: [9, 9] },
  'munter-hitch': { strands: [MUNTER], bar: 3.4, zoom: 1.3, depth: 1.3, keep: [12, 12] },
  'clove-hitch': { strands: [CLOVE], bar: 3.4, zoom: 1.3, depth: 1.3, keep: [12, 12] },
  'double-munter': { strands: [DOUBLE_MUNTER], bar: 3.4, zoom: 1.3, depth: 1.3, keep: [12, 12] },
  'munter-tied-off': { strands: [TIED_OFF_MUNTER], bar: 3.4, zoom: 1.3, depth: 1.3, keep: [12, 12], taut: 24, peg: { x: 0, y: 0, r: 0, out: [0, 1] }, reach: 42, pegs: [{ x: -18, y: 74, r: 5, from: [-18, 92] }] },
  'munter-mule-overhand': { strands: [MULE_OVERHAND], bar: 3.4, zoom: 1.3, depth: 1.3, keep: [12, 12], taut: 24, peg: { x: 0, y: 0, r: 0, out: [0, 1] }, reach: 66, pegs: [{ x: -16, y: 100, r: 5, from: [-15, 173] }] },
  'girth-hitch': { strands: [GIRTH], bar: 3.4, zoom: 1.3, depth: 1.3, keep: [12, 12] },
  halterbund: { strands: HALTERBUND, taut: 26, stiff: 0.06, peg: { x: 0, y: 0, r: 0, out: [0, 1] }, reach: 62, bar: 4.6, zoom: 1.3, depth: 1.3, keep: [12, 12] },
  'double-eight-loops': {
    strands: [led(TWO_LOOPS, [TWO_LOOPS[0][0] + 90, TWO_LOOPS[0][1]], [last(TWO_LOOPS)[0] + 90, last(TWO_LOOPS)[1]])], peg: { x: 0, y: 0, r: 0, out: [1, 0] }, reach: 31, keep: [9, 9],
    pegs: [1, -1].map((s) => ({ x: -72, y: s * 26, r: 5.6, from: [-82, s * 31] as [number, number] })),
  },
  'eight-three-loops': {
    strands: [led(THREE_LOOPS.strand, [200, THREE_LOOPS.strand[0][1]], [200, last(THREE_LOOPS.strand)[1]])], zoom: 1.15, rounds: 6000, keep: [9, 9],
    pegs: [...[1, -1].map((s) => ({ x: -78, y: s * 26, r: 5.6, from: [-116, s * 33] as [number, number] })), { x: 66, y: THREE_LOOPS.side * 30, r: 5.6, from: [113, THREE_LOOPS.side * 38] }],
  },
  'eight-bend-loop': { strands: [led(LOOPED_BEND[0], [200, 2.6], [200, -2.6]), led(LOOPED_BEND[1], [-90, 12], [200, 7.8])], peg: PEG, eye: 16, zoom: 1.15, rounds: 9000, keep: [9, 9] },
  'friction-hitch': { strands: [PRUSIK], bar: 4.1, zoom: 1, depth: 1, keep: [99, 99] },
  autoblock: { strands: [AUTOBLOCK], bar: 4.1, zoom: 1, depth: 1, keep: [99, 99] },
  // Three loops tied as one: a figure of eight in six strands.
  'load-sharing-knot': {
    strands: [0.5, 1.5, 2.5].map((n) => {
      const c = spline(shift(EIGHT.map(([x, y, z]): P3 => [x * 3, y * 3, z]), 78), 10)
      const p = onABight2(c, 2.7 * n), x = last(p)[0]
      return led(p, [x + 90, 5.4 * n], [x + 90, -5.4 * n])
    }),
    peg: { ...PEG, r: 10 }, reach: 140, pull: 0.15, rounds: 7000, zoom: 1.6, depth: 12, keep: [0, 0],
  },
}

/** One of several loops that lie inside each other. */
function onABight2(c: P3[], by: number): P3[] {
  const a = beside(c, -by), b = beside(c, by).reverse(), w = 4 + by
  return [...b, ...spline([last(b), [10, w, 0], [-2, w * 0.8, 0], [-5 - by, 0, 0], [-2, -w * 0.8, 0], [10, -w, 0], a[0]]).slice(1, -1), ...a]
}
