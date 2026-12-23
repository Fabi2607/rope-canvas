/*
 * Pulls the loose knots tight and writes `src/model/knot-paths.ts`: npm run knots
 *
 * Each rope is a chain of points with a thickness. Tension shortens it, stiffness keeps its bends
 * round, and where it touches itself it is pushed apart. What is left is the shape of the dressed
 * knot. It is kept rather flat, so that the drawing shows how the knot is tied.
 * A knot whose strands came close to passing through each other is refused.
 */
import { writeFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { LOOSE, type P3 } from './loose.ts'

/** Distance between touching strands. Drawn strands are 6 wide, so neighbours share an outline. */
const THICK = 5.2
const STEP = 1.6

const apart = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

function spaced(s: P3[], h: number): P3[] {
  const upTo = [0]
  for (let i = 1; i < s.length; i++) upTo.push(upTo[i - 1] + apart(s[i], s[i - 1]))
  const all = upTo[upTo.length - 1], n = Math.max(4, Math.round(all / h))
  let j = 0
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = (all * k) / n
    while (j < upTo.length - 2 && upTo[j + 1] < t) j++
    const u = (t - upTo[j]) / (upTo[j + 1] - upTo[j] || 1)
    return s[j].map((v, c) => v + (s[j + 1][c] - v) * u) as P3
  })
}

/** Positions along each strand where it crosses a strand in the drawing. */
function crossed(strands: P3[][]): number[][] {
  const at: number[][] = strands.map(() => [])
  strands.forEach((p, a) => strands.forEach((q, b) => {
    if (b < a) return
    for (let i = 0; i < p.length - 1; i++) for (let j = a === b ? i + 2 : 0; j < q.length - 1; j++) {
      const rx = p[i + 1][0] - p[i][0], ry = p[i + 1][1] - p[i][1], sx = q[j + 1][0] - q[j][0], sy = q[j + 1][1] - q[j][1]
      const det = rx * sy - ry * sx
      if (Math.abs(det) < 1e-12) continue
      const t = ((q[j][0] - p[i][0]) * sy - (q[j][1] - p[i][1]) * sx) / det, u = ((q[j][0] - p[i][0]) * ry - (q[j][1] - p[i][1]) * rx) / det
      if (t >= 0 && t < 1 && u >= 0 && u < 1) { at[a].push(i + t); at[b].push(j + u) }
    }
  }))
  return at.map((l) => l.sort((x, y) => x - y))
}

function tighten(name: string): P3[][] {
  const { strands, peg, pegs = peg ? [peg] : [], eye = 0, bar = 0, zoom = 1.8, depth = 5, flat = 0.03, pull = 0.12, reach, taut, stiff = 0.5, rounds: ROUNDS = 3000 } = LOOSE[name]
  let S = strands.map((s) => spaced(s.map(([x, y, z]) => [x * zoom, y * zoom, z * depth]), STEP))
  const from = S.map((s) => [s[0], s[s.length - 1]].map((p) => [...p]))
  const to = strands.map((s) => [s[0], s[s.length - 1]])
  let closest = 1, where = '', slide = false
  for (let round = 0; round < ROUNDS; round++) {
    const k = Math.min(1, (2 * round) / ROUNDS)
    // What stands in the loops comes in from where the blown up knot has it.
    const q = Math.min(1, 1.2 * k), posts = pegs.map((o) => { const [x, y] = 'from' in o && o.from ? o.from : [o.x, o.y]; return o === peg ? o : { r: o.r, x: x * zoom * (1 - q) + o.x * q, y: y * zoom * (1 - q) + o.y * q } })
    const thick = THICK * Math.min(1, 0.35 + 1.3 * k)
    const away = (p: P3) => (peg ? (p[0] - peg.x) * peg.out[0] + (p[1] - peg.y) * peg.out[1] : 0)
    if (peg && round % 10 === 0) {
      const at = crossed(S)
      const far = S.flatMap((s, i) => at[i].map((a) => away(s[Math.round(a)])))
      slide = k > 0.5 && round < ROUNDS * 0.93 && (reach ? Math.max(...far) > reach : Math.min(...far) > eye)
    }
    S.forEach((s, n) => {
      const old = s.map((p) => [...p]), end = s.length - 1
      for (let i = 1; i < end; i++) for (let c = 0; c < 3; c++) {
        s[i][c] += 0.35 * ((old[i - 1][c] + old[i + 1][c]) / 2 - old[i][c])
        if (i > 1 && i < end - 1) s[i][c] -= 0.06 * (old[i - 2][c] - 4 * old[i - 1][c] + 6 * old[i][c] - 4 * old[i + 1][c] + old[i + 2][c])
      }
      for (const p of s) p[2] *= 1 - flat * k
      // The knot slides up to what its loop is tied round.
      if (slide && peg) for (let i = 1; i < end; i++) {
        const w = pull * Math.min(1, Math.max(0, (away(s[i]) - 6) / 8)) * Math.min(1, i / 12, (end - i) / 12)
        s[i][0] -= peg.out[0] * w; s[i][1] -= peg.out[1] * w
      }
      // A loaded strand stays straight, whatever is wound round it.
      if (taut) for (let i = 1; i < end && s[i][1] > taut; i++) { s[i][0] += stiff * (s[0][0] - s[i][0]); s[i][2] *= 1 - 0.4 * stiff }
      for (const [e, i] of [[0, 0], [1, end]]) for (let c = 0; c < 3; c++) s[i][c] = from[n][e][c] + ((c < 2 || bar ? to[n][e][c] : 0) - from[n][e][c]) * q
    })
    const all = S.flatMap((s, n) => s.map((p, i) => ({ p, n, i, free: i > 0 && i < s.length - 1 })))
    for (let pass = 0; pass < 3; pass++) {
      const grid = new Map<number, number[]>()
      const cell = (p: P3) => Math.floor(p[0] / THICK) * 10000 + Math.floor(p[1] / THICK)
      all.forEach((a, n) => { const g = cell(a.p); const l = grid.get(g); if (l) l.push(n); else grid.set(g, [n]) })
      all.forEach((a, n) => {
        const g = cell(a.p)
        for (const dx of [-10000, 0, 10000]) for (const dy of [-1, 0, 1]) for (const m of grid.get(g + dx + dy) ?? []) {
          if (m <= n) continue
          const b = all[m], along = a.n === b.n ? Math.abs(a.i - b.i) * STEP : Infinity
          if (along < 2.5) continue
          // Along one bend the rope may be as close to itself as its tightest radius allows.
          const r = 0.62 * thick
          const want = along < Math.PI * r ? Math.min(thick, 2 * r * Math.sin(along / (2 * r))) * 0.98 : thick
          const l = apart(a.p, b.p)
          if (!pass && along > 8 && l / want < closest) { closest = l / want; where = `round ${round}, at ${a.p.map(Math.round)}` }
          if (l >= want || l < 1e-9) continue
          const push = (0.4 * (want - l)) / l
          for (let c = 0; c < 3; c++) { const d = (b.p[c] - a.p[c]) * push; if (a.free) a.p[c] -= d; if (b.free) b.p[c] += d }
        }
        if (bar) { const l = Math.hypot(a.p[1], a.p[2]), m = bar + thick / 2; if (l < m && l > 1e-9) { a.p[1] *= m / l; a.p[2] *= m / l } }
        for (const o of posts) { const u = a.p[0] - o.x, w = a.p[1] - o.y, l = Math.hypot(u, w); if (l < o.r && l > 1e-9) { a.p[0] = o.x + (u * o.r) / l; a.p[1] = o.y + (w * o.r) / l } }
      })
    }
    if (round % 8 === 0) S = S.map((s) => spaced(s, STEP))
  }
  const says = `${name}: strands stayed ${closest.toFixed(2)} of their thickness apart (${where})`
  if (closest < 0.5 && !process.env.DRAFT) throw new Error(says)
  console.log(says)
  return S
}

/** Cuts off what was only there to pull on. */
function trimmed(name: string): P3[][] {
  const S = tighten(name), { keep = [9, 9], bar, start, peg } = LOOSE[name]
  const line: P3[] = Array.from({ length: 81 }, (_, i) => [i * 2 - 80, 0.01, 0])
  const at = crossed(bar ? [...S, line] : S)
  const cut = S.map((s, n) => {
    const a = Math.max(0, Math.floor(at[n][0] - keep[0] / STEP)), b = Math.min(s.length - 1, Math.ceil(at[n][at[n].length - 1] + keep[1] / STEP))
    return s.slice(a, b + 1).map((p) => p.map((v) => Math.round(v * 100) / 100) as P3)
  })
  // Rope ends are tied at the origin.
  const by = bar ? 0 : start === undefined ? -(peg?.x ?? 0) : start - cut[0][0][0]
  if (!by) return cut
  return cut.map((s) => s.map(([x, y, z]): P3 => [Math.round((x + by) * 100) / 100, y, z]))
}

if (!isMainThread) parentPort!.postMessage(trimmed(workerData as string))
else {
  const only = process.argv.slice(2)
  const names = Object.keys(LOOSE)
  const file = new URL('../../src/model/knot-paths.ts', import.meta.url)
  const before: Record<string, P3[][]> = only.length ? (await import(file.href)).KNOT_PATHS : {}
  const made = await Promise.all(names.map((name) => only.length && !only.includes(name) ? before[name] : new Promise<P3[][]>((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: name })
    w.once('message', done); w.once('error', fail)
  })))
  const body = names.map((n, i) => `  '${n}': [\n${made[i].map((s) => `    ${JSON.stringify(s)},`).join('\n')}\n  ],`).join('\n')
  writeFileSync(file, `// Made by tools/knots/tighten.ts (npm run knots). Do not edit.\n/** Centre lines of tightened knots: one list of [x, y, depth] per rope. */\nexport const KNOT_PATHS: Record<string, [number, number, number][][]> = {\n${body}\n}\n`)
  console.log(names.map((n, i) => `${n}: ${crossed(made[i]).reduce((t, l) => t + l.length, 0) / 2} crossings`).join('\n'))
}
