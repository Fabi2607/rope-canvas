/**
 * How much a rope stretches under a force. Real rope gets stiffer the harder it is pulled: `FLAT` says how fast, and was
 * fitted to published slow pulls of static, low-stretch and dynamic ropes up to about 18 kN. What tells one rope from
 * another is a single number, its stretch at 1 kN in per cent. Forces are in kN.
 */
const FLAT = 0.12
/** Nobody measured beyond this. From here on the rope goes on as stiff as it is there, so that every stretch has a force. */
const MOST = 20
const G = 0.00981

/** Per cent at a force, of a rope that stretches `one` per cent at 1 kN. */
export function stretchAt(one: number, force: number): number {
  const a = one * (1 + FLAT), f = Math.min(force, MOST), s = 1 + FLAT * f
  return (a * f) / s + (a * (force - f)) / (s * s)
}

/** The force at a stretch in per cent, and the work done to reach it, in kN times per cent. */
export function pullAt(one: number, stretch: number): { force: number; work: number } {
  if (stretch <= 0) return { force: 0, work: 0 }
  const a = one * (1 + FLAT), s = 1 + FLAT * MOST, end = (a * MOST) / s, own = Math.min(stretch, end), over = stretch - own, rate = (s * s) / a
  // The first terms cancel for small stretches, so those take the series.
  const x = (FLAT * own) / a, work = (a / FLAT ** 2) * (x < 1e-3 ? x * x * (1 / 2 + x / 3) : -x - Math.log1p(-x))
  return { force: own / (a - FLAT * own) + rate * over, work: work + MOST * over + (rate * over * over) / 2 }
}

/**
 * What a label calls static elongation: how much longer a rope gets from one weight to another, 50 to 150 kg for
 * semi-static rope (EN 1891) and 5 to 80 kg for dynamic rope (EN 892).
 */
const shareOf = (dynamic?: boolean): number => (dynamic ? stretchAt(1, 80 * G) - stretchAt(1, 5 * G) : stretchAt(1, 150 * G) - stretchAt(1, 50 * G))
export const fromLabel = (elongation: number, dynamic?: boolean): number => elongation / shareOf(dynamic)
export const toLabel = (one: number, dynamic?: boolean): number => one * shareOf(dynamic)
