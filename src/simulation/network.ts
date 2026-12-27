import { gearType } from '../model/catalog'
import { spineOf, locksOf } from '../model/bars'
import { add, dist, findPort, gearPorts, mid, mul, sub, type WorldPort } from '../model/geometry'
import { joinReach } from '../model/ops'
import { fromLabel, stretchAt } from '../model/stretch'
import { REEVES } from '../model/reeve'
import type { Attach, Gear, Item, Rope, Terrain, Vec } from '../model/types'

/** A drawing as a system of bodies and ropes. Lengths are those of the drawing, forces are in kN. */

export interface Body {
  gear: Gear
  fixed: boolean
  /** Its weight in kN, and where it acts, from the body's own place. */
  weight: number
  centre: Vec
  /** The middle of what holds it. It turns about this, so that what hangs from one point stays turned as drawn. */
  pivot: Vec
}
/** A place that moves with a body, or stays where it is. */
export interface Place { body?: number; /** From the body's own place, as drawn; else the place itself. */ at: Vec }
export interface Joint { a: Place; b: Place }
/** A stretch of rope with the same tension all along: it runs through what is between its ends. */
export interface Run {
  rope: Rope
  places: Place[]
  /** Unstretched, in the lengths of the drawing. */
  length: number
  /** How much of it lies between each two places as drawn. */
  parts: number[]
  /** Its stretch at 1 kN, in per cent (see `model/stretch.ts`). */
  give: number
  /** The tension it is pulled to before anything hangs on it, in kN. `length` then fits the line as drawn, until `tightened` lets its ends give way. */
  line?: number
  /** Pulled with this force however long its way is, in kN. */
  held?: number
  /** What rope passes between its ends: how much of its tension is left after it has turned back there, and whether it stops rope from running back. */
  passes: Pass[]
}
export interface Pass { /** The same place of the same rope, however the rope is held. */ id: string; keeps: number; /** A progress capture. */ stops?: string; /** The way it lets the rope run: 1 towards the last end, -1 towards the first, 0 if neither is known, so that it holds both ways. */ lets?: 1 | -1 | 0 }
/** A place that holds a rope and is no gear: an end held by hand, or an edge that rope runs over. */
export interface Hold { kind: 'end' | 'edge'; rope: string; at: Vec }
/** Someone or something that holds a rope and could pull on it. */
export interface Hand { /** The person, or the rope and which end of it. */ id: string; gear?: string; rope: string; run: number; /** Which end of the run is in the hand. */ last: boolean; /** In kN, if it pulls. */ pull?: number }
export interface Network { bodies: Body[]; joints: Joint[]; runs: Run[]; holds: Hold[]; hands: Hand[] }

export const GRAVITY = 9.81
/** Usual values, all to be changed by the author. */
export const PERSON = 90
const MASS: Record<string, number> = { 'rescuer-hanging': PERSON, stretcher: 100, 'stretcher-plain': 100, 'stretcher-vertical': 100, 'stretcher-inclined': 100, 'stretcher-tyrolean': 100, 'stretcher-top': 100, sled: 100, pulka: 100, 'pulka-drawbar': 100, 'rescue-bag': 100, 'patient-triangle': PERSON, 'patient-sling': PERSON, load: 100, bag: 10, 'rope-coil': 4 }
/** Usual stretch in per cent at 1 kN. For ropes it follows from what their labels say: 3.5 % for semi-static nylon. */
export const STRETCH = { rope: fromLabel(3.5), low: fromLabel(2.5), dynamic: fromLabel(8, true), cord: 5, tape: 2 }
/**
 * The usual kinds of rope to choose from. Cord and webbing also set how thick the rope is drawn. No two have the same
 * stretch, as that tells which one a rope is; `old` ones are only shown for ropes that have them.
 */
export const ROPE_KINDS: { name: string; stretch: number; dynamic?: true; weight?: Rope['weight']; old?: true }[] = [
  { name: 'Semi-static, nylon', stretch: STRETCH.rope }, { name: 'Low stretch, polyester sheath', stretch: STRETCH.low }, { name: 'Dynamic', stretch: STRETCH.dynamic, dynamic: true },
  { name: 'Accessory cord', stretch: STRETCH.cord, weight: 'cord' }, { name: 'Dyneema cord, 5 mm', stretch: 0.4, weight: 'cord' }, { name: 'Aramid cord, 5.5 mm', stretch: 0.35, weight: 'cord' },
  { name: 'Webbing, nylon', stretch: STRETCH.tape, weight: 'tape' }, { name: 'Webbing, Dyneema', stretch: 1, weight: 'tape' }, { name: 'Very low stretch (Dyneema)', stretch: 0.3, old: true },
]
export const usualStretch = (r: Rope): number => STRETCH[r.load?.dynamic ? 'dynamic' : r.weight]

/** What is fixed unless the author says otherwise: anchors, whoever stands on the ground, and an edge roller. */
const PLATES = new Set(['rigging-plate', 'rigging-plate-8', 'rigging-plate-12'])
const FIRM = new Set(['rescuer-standing', 'rescuer-hauling', 'edge-roller', 'hand', 'person-sitting', 'person-lying', 'person-crawling', 'sled', 'pulka', 'pulka-drawbar', 'stretcher-top', 'helicopter', 'rope-coil-ground'])
export const isFixed = (g: Gear): boolean => g.load?.fixed ?? (FIRM.has(g.kind) || (gearType(g.kind)?.category === 'Anchors' && !PLATES.has(g.kind)))
/** Whether it stands firm in this drawing: a bag that rope runs into stands on the ground, unless it hangs by its handle. */
export function standsFirm(g: Gear, items: Item[]): boolean {
  if (g.load?.fixed !== undefined || g.kind !== 'bag') return isFixed(g)
  const there = items.filter((i) => !i.ghost && i.id !== g.id), eye = gearPorts(g).find((p) => p.id === 'eye')!
  const roped = (port: string) => there.some((i) => i.type === 'rope' && i.nodes.some((n) => n.attach?.gear === g.id && n.attach.port === port))
  const held = roped('eye') || there.some((i) => (i.type === 'gear' ? gearPorts(i).some((p) => !p.mouth && dist(p, eye) < joinReach(p, eye)) : i.type === 'rope' && [i.nodes[0], i.nodes.at(-1)!].some((n) => !n.attach && dist(n, eye) < KNOTTED)))
  return roped('mouth') && !held
}
/** Its mass in kilograms: as entered, as written on it, or the usual one. */
export function massOf(g: Gear): number {
  if (g.load?.mass !== undefined) return g.load.mass
  return (gearType(g.kind)?.category === 'People & loads' ? massIn(g.label) : undefined) ?? MASS[g.kind] ?? 0
}
/**
 * The mass written in a label: "85,5 kg", "2 x 80 kg", "1,200 kg". Three digits after a point or comma are thousands. A
 * plain space may also stand between a name and the mass ("Load 1 200 kg"), so it only counts at the start.
 */
export function massIn(label: string): number | undefined {
  const m = /(?:(\d+)\s*[x×]\s*)?(^\s*\d{1,3}(?: \d{3})+|\d{1,3}(?:[.,'’\u00a0\u202f]\d{3})+|\d+(?:[.,]\d+)?)\s*kg\b/i.exec(label)
  if (!m) return undefined
  const n = m[2].trim(), one = /^\d{1,3}(\D\d{3})+$/.test(n) ? n.replace(/\D/g, '') : n.replace(',', '.')
  return Number(m[1] ?? 1) * Number(one)
}
/** Whether a rope that passes is held, as descenders, rope grabs and hands do, or runs. */
export const grips = (g: Gear): boolean => g.load?.grip ?? (g.kind === 'hand' || ['Descenders', 'Rope grabs', 'People & loads'].includes(gearType(g.kind)?.category ?? ''))
/** Whoever may pull on a rope in their hands. */
export const canPull = (g: Gear): boolean => ['rescuer-standing', 'rescuer-hauling', 'hand'].includes(g.kind)
/** A pulley that lets rope run one way only, unless told otherwise. */
export const captures = (g: Gear): boolean => g.kind === 'pulley-capture' && g.load?.grip === undefined
/** Usual values, in per cent of the tension, for a rope that turns back (half a turn). For less of a turn less is lost. */
export const EFFICIENCY = { pulley: 90, trolley: 95, roller: 85, connector: 55, device: 50, edge: 40 }
export function efficiencyOf(g: Gear): number {
  const c = gearType(g.kind)?.category
  return g.load?.efficiency ?? (g.kind === 'trolley' ? EFFICIENCY.trolley : gearType(g.kind)?.ports.some((p) => p.post) ? EFFICIENCY.edge : g.kind === 'edge-roller' ? EFFICIENCY.roller : c === 'Pulleys' ? EFFICIENCY.pulley : c === 'Descenders' || c === 'Rope grabs' ? EFFICIENCY.device : EFFICIENCY.connector)
}
export const canGrip = (g: Gear): boolean => ['Descenders', 'Rope grabs', 'Pulleys', 'Connectors'].includes(gearType(g.kind)?.category ?? '')

/** Of a line that bends away from straight, how much longer it is. */
function sagLength(a: Vec, b: Vec, bend?: Vec): number {
  if (!bend) return dist(a, b)
  const c = add(mid(a, b), mul(bend, 2))
  let l = 0, last = a
  for (let i = 1; i <= 24; i++) {
    const t = i / 24, p = { x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y }
    l += dist(last, p); last = p
  }
  return l
}
function nearSegment(p: Vec, a: Vec, b: Vec): { d: number; t: number } {
  const u = sub(b, a), t = Math.max(0, Math.min(1, ((p.x - a.x) * u.x + (p.y - a.y) * u.y) / (u.x * u.x + u.y * u.y || 1)))
  return { d: dist(p, add(a, mul(u, t))), t }
}
/** A point of a rope this near to rock lies on it. */
const EDGE = 10
export const onEdge = (p: Vec, items: Item[]): boolean => items.some((i): i is Terrain => i.type === 'terrain' && !i.ghost && i.fill !== 'water' && i.points.some((a, k) => nearSegment(p, a, i.points[(k + 1) % i.points.length]).d < EDGE))
/** Slings that end this near to each other share a knot, and what lies there hangs in it. */
const KNOTTED = 10
/** A grab placed on a rope without a point of the rope in it. */
const ON_ROPE = 12

export function networkOf(items: Item[]): Network {
  const gear = items.filter((i): i is Gear => i.type === 'gear' && !i.ghost && !!gearType(i.kind) && !['Marks', 'Site & tools'].includes(gearType(i.kind)!.category) || (i.type === 'gear' && !i.ghost && ['hand', 'helicopter'].includes(i.kind)))
  const ropes = items.filter((i): i is Rope => i.type === 'rope' && !i.ghost && i.nodes.length > 1)
  const index = new Map(gear.map((g, i) => [g.id, i]))
  const ports = gear.map(gearPorts), used = gear.map(() => new Map<string, Vec>())
  /** Where a rope pulls on what it is attached to. */
  const pullsAt = (at: Attach): WorldPort | undefined => { const g = gear[index.get(at.gear)!], other = g && REEVES[`${g.kind}/${at.port}`]?.pulls; return findPort(items, other ? { ...at, port: other } : at) }
  const placeOn = (i: number, p: Vec, name: string): Place => { used[i].set(name, p); return { body: i, at: sub(p, gear[i]) } }

  // ---- gear on gear
  const joints: Joint[] = []
  const join = (i: number, p: WorldPort, j: number, q: WorldPort) => {
    // Both hold on to one point, so that nothing jumps where a drawing is not exact.
    const at = p.bar ? { x: q.x, y: q.y } : { x: p.x, y: p.y }
    joints.push({ a: placeOn(i, at, p.id), b: placeOn(j, at, q.id) })
  }
  const solid = (p: WorldPort) => (!p.r || p.bar) && !p.lock && !p.screw && !p.mouth
  /** An eye that may also hang right in another one, as drawings leave out the connector between them. */
  const plain = (p: WorldPort) => !p.bar && !p.hitch && !p.lead && !['rope', 'hand', 'release', 'tip', 'line'].includes(p.id)
  const eyes = new Map<string, string[]>()
  const pairs: [number, WorldPort, number, WorldPort][] = []
  gear.forEach((_, i) => gear.forEach((_, j) => {
    if (j <= i) return
    for (const p of ports[i].filter(solid)) for (const q of ports[j].filter(solid)) {
      if (!(p.bar || q.bar || (plain(p) && plain(q))) || dist(p, q) >= Math.max(joinReach(p, q), p.hitch || q.hitch ? 8 : 0)) continue
      if (p.bar && q.bar) { pairs.push([i, p, j, q]); continue }
      if (!p.bar && !q.bar) { join(i, p, j, q); continue }
      const [bar, eye] = p.bar ? [`${i}/${p.id}`, `${j}/${q.id}`] : [`${j}/${q.id}`, `${i}/${p.id}`]
      eyes.set(bar, [...(eyes.get(bar) ?? []), eye])
      join(i, p, j, q)
    }
  }))
  // Two connectors in one eye hang side by side and not in each other.
  for (const [i, p, j, q] of pairs) if (!eyes.get(`${i}/${p.id}`)?.some((e) => eyes.get(`${j}/${q.id}`)?.includes(e))) join(i, p, j, q)
  for (const { device, connector } of locksOf(gear)) {
    const lock = gearPorts(device).find((p) => p.lock)!, side = spineOf(connector)
    if (side) joints.push({ a: placeOn(index.get(device.id)!, lock, 'lock'), b: placeOn(index.get(connector.id)!, lock, 'side') })
  }

  // ---- master points: slings that end together at a point without gear are knotted there
  const rings: { at: Vec; body: number }[] = []
  const closed = ropes.filter((r) => !r.nodes[0].attach && !r.nodes.at(-1)!.attach && dist(r.nodes[0], r.nodes.at(-1)!) < 1 && r.nodes.some((n) => n.attach && index.has(n.attach.gear)))
  const nearest = (p: Vec) => closed.some((r) => dist(r.nodes[0], p) < KNOTTED)
  const ringAt = (p: Vec): { at: Vec; body: number } | undefined => rings.find((r) => dist(r.at, p) < KNOTTED)
  const ring = (p: Vec) => { const old = ringAt(p) ?? { at: { x: p.x, y: p.y }, body: gear.length + rings.length }; if (!rings.includes(old)) rings.push(old); return old }
  gear.forEach((_, i) => {
    const p = ports[i].find((q) => solid(q) && (q.bar || plain(q)) && !used[i].has(q.id) && nearest(q))
    if (p) { const r = ring(p); joints.push({ a: placeOn(i, r.at, p.id), b: { body: r.body, at: { x: 0, y: 0 } } }) }
  })
  for (const r of ropes) if (!closed.includes(r)) for (const [n, pull] of [[r.nodes[0], r.load?.start], [r.nodes.at(-1)!, r.load?.end]] as const) if (!n.attach && pull === undefined && nearest(n)) ring(n)

  // ---- ropes
  const holds: Hold[] = [], hands: Hand[] = [], runs: Run[] = []
  /** The gear and port an end is tied to, also by way of the tail of another rope's knot. */
  const tiedTo = (r: Rope, tip: 'start' | 'end', seen: string[] = []): { i: number; port: WorldPort } | undefined => {
    const n = tip === 'start' ? r.nodes[0] : r.nodes.at(-1)!
    if (!n.attach || seen.includes(r.id + tip)) return undefined
    const i = index.get(n.attach.gear), port = findPort(items, n.attach)
    if (i !== undefined) return port && 'gear' in port ? { i, port } : undefined
    const other = ropes.find((o) => o.id === n.attach!.gear)
    return other && tiedTo(other, n.attach.port === 'start-tail' ? 'start' : 'end', [...seen, r.id + tip])
  }
  const grabs = gear.flatMap((g, i) => (gearType(g.kind)!.category === 'Rope grabs' ? ports[i].filter((p) => p.id === 'rope').map((port) => ({ g, i, port })) : []))
  for (const rope of ropes) {
    const load = rope.load ?? {}, last = rope.nodes.length - 1
    interface Stop { at: Vec; place: Place; /** The rope is held here. */ stop: boolean; /** What it runs through moves with the load. */ moves?: boolean; pass?: Omit<Pass, 'id'>; hand?: Omit<Hand, 'run' | 'last'> }
    let stops: (Stop & { /** Length of the rope as drawn from the one before. */ way: number })[] = []
    let since = 0
    const passOf = (g: Gear): Omit<Pass, 'id'> => ({ keeps: efficiencyOf(g) / 100, ...(captures(g) && { stops: g.id }) })
    const handOf = (i: number, port: string): Stop['hand'] => (canPull(gear[i]) && ['hand', 'rope'].includes(port) ? { id: gear[i].id, gear: gear[i].id, rope: rope.id, pull: gear[i].load?.pull } : undefined)
    const drawn = rope.nodes.map((n) => { const p = n.attach && pullsAt(n.attach); return p ? { x: p.x, y: p.y } : { x: n.x, y: n.y } })
    rope.nodes.forEach((n, k) => {
      if (k) since += sagLength(drawn[k - 1], drawn[k], rope.nodes[k - 1].bend)
      const tip = k === 0 ? 'start' : k === last ? 'end' : null, at = drawn[k]
      const put = (s: Stop) => { stops.push({ ...s, way: since }); since = 0 }
      if (tip) {
        const tied = tiedTo(rope, tip)
        if (tied) return put({ at, place: placeOn(tied.i, tied.port, tied.port.id), stop: true, hand: handOf(tied.i, tied.port.id) })
        const knot = load[tip] === undefined && ringAt(at)
        if (knot) return put({ at, place: { body: knot.body, at: { x: 0, y: 0 } }, stop: true })
        holds.push({ kind: 'end', rope: rope.id, at })
        return put({ at, place: { at }, stop: true, hand: { id: `${rope.id}/${tip}`, rope: rope.id, pull: load[tip] } })
      }
      const i = n.attach && index.get(n.attach.gear), port = n.attach && pullsAt(n.attach)
      if (i !== undefined && port) return put({ at, place: placeOn(i, port, port.id), stop: grips(gear[i]), moves: !isFixed(gear[i]), pass: passOf(gear[i]), hand: handOf(i, port.id) })
      if (!n.attach && onEdge(at, items)) { holds.push({ kind: 'edge', rope: rope.id, at }); put({ at, place: { at }, stop: false, pass: { keeps: EFFICIENCY.edge / 100 } }) }
      // Any other point only gives the drawn rope its shape: under load the rope is straight there.
    })
    for (const { g, i, port } of grabs) {
      if (rope.nodes.some((n) => n.attach?.gear === g.id)) continue
      const k = stops.findIndex((s, j) => j > 0 && nearSegment(port, stops[j - 1].at, s.at).d < ON_ROPE)
      if (k < 0) continue
      const { t } = nearSegment(port, stops[k - 1].at, stops[k].at), at = add(stops[k - 1].at, mul(sub(stops[k].at, stops[k - 1].at), t))
      stops = [...stops.slice(0, k), { at, place: placeOn(i, at, 'rope'), stop: grips(g), pass: passOf(g), way: stops[k].way * t }, { ...stops[k], way: stops[k].way * (1 - t) }, ...stops.slice(k + 1)]
    }
    // A capture lets rope run towards who pulls on it, unless told otherwise.
    stops.forEach((s, k) => {
      const g = s.pass?.stops && gear[index.get(s.pass.stops)!]
      if (!g) return
      const [before, after] = [stops.slice(0, k), stops.slice(k + 1)].map((side) => side.some((x) => x.hand))
      s.pass = { ...s.pass!, lets: g.load?.lets ? (g.load.lets === 'end' ? 1 : -1) : before === after ? 0 : after ? 1 : -1 }
    })
    const give = load.stretch ?? usualStretch(rope)
    for (let a = 0; a < stops.length - 1;) {
      let b = a + 1
      while (b < stops.length - 1 && !stops[b].stop) b++
      const part = stops.slice(a, b + 1)
      // The tension of a line is that before a load hangs on it, so without what runs on it.
      const bare = part.filter((s, k) => k === 0 || k === part.length - 1 || !s.moves)
      const length = load.tension ? bare.slice(1).reduce((l, s, k) => l + dist(bare[k].at, s.at), 0) / (1 + stretchAt(give, load.tension) / 100) : part.slice(1).reduce((l, s) => l + s.way, 0)
      if (length > 0.5) {
        const drawnLong = part.slice(1).reduce((l, s) => l + s.way, 0) || 1
        for (const [s, last] of [[part[0], false], [part.at(-1)!, true]] as const) if (s.hand) hands.push({ ...s.hand, run: runs.length, last })
        runs.push({ rope, places: part.map((s) => s.place), length, parts: part.slice(1).map((s) => (length * s.way) / drawnLong), give, ...(load.tension && { line: load.tension }), passes: part.slice(1, -1).map((s, k) => ({ keeps: 1, ...s.pass, id: `${rope.id}/${a + 1 + k}` })) })
      }
      a = b
    }
  }

  const bodies = gear.map((g, i): Body => {
    const at = [...used[i].values()], known = gearType(g.kind)!
    const middle = at.length ? mul(at.reduce(add, { x: 0, y: 0 }), 1 / at.length) : { x: g.x, y: g.y }
    // What hangs from one point hangs as drawn. A stretcher held at several has its weight in the middle, and so has a coil or a bag with the rope that goes on from it.
    const [x0, y0, x1, y1] = known.box, spin = (g.rot * Math.PI) / 180, m = { x: ((x0 + x1) / 2) * g.scale * (g.flip ? -1 : 1), y: ((y0 + y1) / 2) * g.scale }
    const own = { x: m.x * Math.cos(spin) - m.y * Math.sin(spin), y: m.x * Math.sin(spin) + m.y * Math.cos(spin) }
    return { gear: g, fixed: standsFirm(g, items), weight: (massOf(g) * GRAVITY) / 1000, centre: at.length > 1 && (g.kind.startsWith('stretcher') || ['rope-coil', 'bag'].includes(g.kind)) ? own : sub(middle, g), pivot: sub(middle, g) }
  })
  for (const r of rings) bodies.push({ gear: { type: 'gear', id: `knot at ${r.at.x} ${r.at.y}`, kind: 'maillon', x: r.at.x, y: r.at.y, rot: 0, scale: 1 } as Gear, fixed: false, weight: 0, centre: { x: 0, y: 0 }, pivot: { x: 0, y: 0 } })
  return { bodies, joints, runs, holds, hands }
}
