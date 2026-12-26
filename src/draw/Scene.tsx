import { Fragment, memo, useId, type ReactNode } from 'react'
import type { Led } from '../model/reeve'
import { backOrder, clipsOf, knotOn, locksOf, type Clip } from '../model/bars'
import { gearType } from '../model/catalog'
import {
  ARROW_LABEL_SIZE, GEAR_LABEL_SIZE, add, arrowCtrl, arrowLabelAt, boxOf, dist, gearBox, gearLabelAnchor, gearPoint, isSling, knotRooms, labelInside, mid, mul, resolveNodes, ropeShape, stretches, sub, textWidth, unit, gearPorts,
} from '../model/geometry'
import type { Knot } from '../model/knots'
import { layerOf } from '../model/ops'
import { productOf, shapeOf } from '../model/products'
import { knotAt, passesOf, type Pass } from '../model/through'
import type { Arrow, Design, Gear, Inset, Item, Rope, Terrain, Vec } from '../model/types'
import { productArt, useProductArt } from './products'
import { ART, loopedArt, OPEN_BAG, type Art } from './symbols'

const INK = '#22262b'
/** A known product's own drawing, else the generic symbol. */
const artOf = (g: Gear): Art | undefined => productArt(productOf(g)?.id ?? '') ?? loopedArt(g) ?? ART[g.kind]
export const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif"
/** Rope symbols draw in `currentColor`. */
const ROPE_GREY = '#a9afb5'
const HALO = '#ffd84d'

/** White outline keeps text readable on top of ropes and rock. */
const outlined = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3.5, strokeLinejoin: 'round' } as const

export const gearTransform = (g: Gear) =>
  `translate(${g.x} ${g.y}) rotate(${g.rot}) scale(${g.scale * (g.flip ? -1 : 1)} ${g.scale})`

function GearLabel({ g }: { g: Gear }) {
  if (!g.label) return null
  if (labelInside(g.kind)) {
    const size = (g.kind === 'number' ? (g.label.length > 2 ? 10 : 15) : g.label.length > 4 ? 8.5 : 11) * g.scale
    return <text x={g.x} y={g.y + size * 0.36 + (g.kind === 'load' ? 6 * g.scale : 0)} fontSize={size} fontWeight={700} textAnchor="middle" fill="#fff">{g.label}</text>
  }
  const at = gearLabelAnchor(g)
  return <text x={at.x} y={at.y} textAnchor={at.anchor} fontSize={GEAR_LABEL_SIZE} fill={INK} {...outlined}>{g.label}</text>
}

function GearHalo({ g }: { g: Gear }) {
  const b = gearBox(g)
  return <rect x={b.x - 5} y={b.y - 5} width={b.w + 10} height={b.h + 10} rx={Math.min(18, (Math.min(b.w, b.h) + 10) / 2)} fill={HALO} opacity={0.55} />
}

function ArrowEnd({ at, dir, color }: { at: Vec; dir: Vec; color: string }) {
  const turn = (Math.atan2(dir.y, dir.x) * 180) / Math.PI
  return <path transform={`translate(${at.x} ${at.y}) rotate(${turn})`} d="M-4 0L12 -7V7Z" fill={color} stroke={INK} strokeWidth={1} strokeLinejoin="round" />
}

export const ropeWidth = (r: Rope) => (r.weight === 'cord' ? 2.4 : r.weight === 'tape' ? 5 : 4)
/** Knots are drawn for a 6 wide strand. */
const knotScale = (r: Rope) => (ropeWidth(r) + 2) / 6

/** A strand with its outline and twist marks, the same for plain rope and knots. */
function Strand({ d, core = d, rope, scale = 1, from = 0 }: { d: string; core?: string; rope: Rope; scale?: number; from?: number }) {
  const w = ropeWidth(rope)
  return (
    <>
      <path d={d} stroke={INK} strokeWidth={(w + 2) / scale} />
      <path d={core} stroke={rope.color} strokeWidth={w / scale} />
      {rope.weight === 'tape' && <path d={core} stroke="#fff" strokeWidth={(w - 2.4) / scale} opacity={0.28} />}
      {rope.weight === 'rope' && <path d={d} stroke="#fff" strokeWidth={1.3 / scale} strokeDasharray={`${2.5 / scale} ${5 / scale}`} strokeDashoffset={from} opacity={0.75} />}
    </>
  )
}

/** A knot tied at `at`, reaching to `cut` where the plain rope takes over. */
function KnotView({ knot: k, at, cut, rope }: { knot?: Knot; at: Vec; cut: Vec; rope: Rope }) {
  if (!k) return null
  const scale = dist(at, cut) / k.length
  if (scale < 0.05) return null
  const turn = (Math.atan2(cut.y - at.y, cut.x - at.x) * 180) / Math.PI
  // On short ropes the knot shrinks, and its strand with it.
  const strand = knotScale(rope)
  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${turn}) scale(${scale})`} fill="none" strokeLinejoin="round">
      {rope.highlight && <path d={k.outline} stroke={HALO} strokeWidth={14} strokeLinecap="round" />}
      {k.runs.map((r) => <Strand key={r.from} d={r.d} core={r.core} from={r.from} rope={rope} scale={strand} />)}
      {k.stitches && <path d={k.stitches.map((x) => `M${x} -2.2V2.2`).join('')} stroke={INK} strokeWidth={1.3} />}
    </g>
  )
}

const polyline = (points: Vec[]) => `M${points.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')}`

/** The colour reaches a little further than the outline, so that no line shows where a strand is drawn on. */
const longer = (p: Vec[]) => {
  const on = (a: Vec, b: Vec) => add(b, mul(unit(sub(b, a)), 0.6))
  return [on(p[1], p[0]), ...p, on(p[p.length - 2], p[p.length - 1])]
}

interface Crossing { rope: Rope; pass: Pass }

/**
 * Ropes going through one piece of gear. It is drawn once more over the strands that lie behind it,
 * and then the strands that lie over it. That way several ropes can share a bar.
 */
function Through({ gear: g, crossings, id }: { gear: Gear; crossings: Crossing[]; id: string }) {
  // A little more on the plain bark of a tree, where the edge of a strand behind it would shimmer through.
  const wide = (r: Rope) => ropeWidth(r) + (gearPorts(g).some((p) => p.post) ? 4 : 2.6)
  const box = boxOf(crossings.flatMap((c) => c.pass.hidden), 8)
  if (!box) return null
  return (
    <>
      {/* A mask, not a clip path: a clipped outline would shimmer through along the edge. */}
      <mask id={id} maskUnits="userSpaceOnUse" x={box.x} y={box.y} width={box.w} height={box.h}>
        <g fill="none" stroke="#fff" strokeLinejoin="round">{crossings.map((c, i) => <path key={i} d={polyline(c.pass.hidden)} strokeWidth={wide(c.rope)} />)}</g>
      </mask>
      <g mask={`url(#${id})`}><g transform={gearTransform(g)} color={g.color ?? ROPE_GREY}>{artOf(g)?.back}</g></g>
      <g fill="none" strokeLinejoin="round">
        {crossings.map((c, i) => c.pass.front && <Strand key={i} d={polyline(c.pass.front.points)} core={polyline(longer(c.pass.front.points))} rope={c.rope} from={c.pass.front.from} />)}
      </g>
    </>
  )
}

/**
 * A connector clipped into an eye: on one side of the eye it lies over the rim, on the other side the rim lies over it.
 * Both are drawn once more there, whatever order and layer they have.
 */
function Clipped({ clip: { connector: c, gear: g, side, at, hole, ring, rim }, art, id, high, held, other }: { clip: Clip; art: (g: Gear) => Art | undefined; id: string; high: boolean; held: boolean; other?: Vec }) {
  const far = 80 * c.scale, near = rim ?? 17 * Math.max(c.scale, 1)
  const box = (r: number) => ({ x: at.x - r, y: at.y - r, width: 2 * r, height: 2 * r }), up = { x: -side.y, y: side.x }
  const corner = (a: number, b: number) => `${(at.x + side.x * a + up.x * b).toFixed(2)} ${(at.y + side.y * a + up.y * b).toFixed(2)}`
  // A rope that runs past stays behind the front side all the way. What is tied to the other end stays on top of it, and an eye at the other end (`other`) keeps its rim.
  const on = up.x * (c.x - at.x) + up.y * (c.y - at.y) < 0 ? -1 : 1, start = 17 * c.scale
  // As far as the gear itself reaches that way: a tilted connector lies over a wide plate up to its edge.
  const [x0, y0, x1, y1] = shapeOf(g)?.box ?? [0, 0, 0, 0], reach = Math.max(...[[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => { const p = gearPoint(g, { x, y }); return on * (up.x * (p.x - at.x) + up.y * (p.y - at.y)) }))
  const end = held ? Math.max(start, dist(at, c), Math.min(reach, 2 * dist(at, c) - 12 * c.scale)) : other ? Math.max(start, dist(at, other) - start) : far, more = 8 * c.scale
  const over = <path d={`M${corner(-far, -on * start)}L${corner(0, -on * start)}L${corner(0, on * start)}${held ? '' : `L${corner(more, on * start)}L${corner(more, on * end)}`}L${corner(held ? 0 : more, on * end)}L${corner(-far, on * end)}Z`} fill="#fff" />
  const half = (s: 1 | -1) => <path d={`M${corner(0, -2 * far)}L${corner(s * 2 * far, -2 * far)}L${corner(s * 2 * far, 2 * far)}L${corner(0, 2 * far)}Z`} fill="#fff" />
  const again = (o: Gear) => <g transform={gearTransform(o)} color={o.color ?? ROPE_GREY}>{art(o)?.back}{(high || o === c) && art(o)?.front}</g>
  const opening = (fill: string) => hole > 0 && <circle cx={at.x} cy={at.y} r={hole - 0.4 * g.scale} fill={fill} />
  return (
    <>
      <mask id={`${id}a`} maskUnits="userSpaceOnUse" {...box(far)}>{high ? over : half(-1)}{rim ? half(1) : opening('#fff')}</mask>
      <g mask={`url(#${id}a)`}>{again(c)}</g>
      <mask id={`${id}c`} maskUnits="userSpaceOnUse" {...box(near)}>{half(1)}</mask>
      <mask id={`${id}b`} maskUnits="userSpaceOnUse" {...box(near)}>
        <g mask={`url(#${id}c)`}><path d={`${polyline(ring)}Z`} fill="none" stroke="#fff" strokeWidth={9 * c.scale} /></g>
        {opening('#000')}
      </mask>
      <g mask={`url(#${id}b)`}>{rim ? <Rim clip={{ at, rim }} id={id}>{again(g)}</Rim> : again(g)}</g>
    </>
  )
}
/** A connector that lies across a device, over it and over what is clipped into it. Only round the slots, rope lies over the connector. */
function Across({ device, connector, art, id }: { device: Gear; connector: Gear; art: (g: Gear) => Art | undefined; id: string }) {
  const [top, bottom] = [-1, 1].map((s) => s * 12.5), far = 120
  const band = (a: number, b: number) => <path fill="#fff" d={polyline([[-far, a], [far, a], [far, b], [-far, b]].map(([x, y]) => gearPoint(device, { x, y })))} />
  const r = 2 * far * device.scale
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x={device.x - r} y={device.y - r} width={2 * r} height={2 * r}>{band(-far, top)}{band(bottom, far)}</mask>
      <g mask={`url(#${id})`}><Faded item={connector}><g transform={gearTransform(connector)} color={connector.color ?? ROPE_GREY}>{art(connector)?.back}{art(connector)?.front}</g></Faded></g>
    </>
  )
}
/** Only a round part of what is in it. */
const Rim = ({ clip: { at, rim }, id, children }: { clip: { at: Vec; rim: number }; id: string; children: ReactNode }) => (
  <><clipPath id={`${id}r`}><circle cx={at.x} cy={at.y} r={rim} /></clipPath><g clipPath={`url(#${id}r)`}>{children}</g></>
)

/** All gear that the given ropes go through. A pale rope and solid gear do not touch. */
function Crossings({ all, id }: { all: Crossing[]; id: string }) {
  const through = [...new Set(all.filter((c) => !c.pass.gear.ghost === !c.rope.ghost).map((c) => c.pass.gear))]
  return through.map((g) => <Through key={g.id} gear={g} crossings={all.filter((c) => c.pass.gear === g)} id={`${id}${g.id}`} />)
}

/** The seam that closes a sling of webbing, in the middle of its longest section. */
function Seam({ rope, items }: { rope: Rope; items: Item[] }) {
  if (rope.weight !== 'tape' || !isSling(rope)) return null
  const { samples, segmentOf, mids } = ropeShape(resolveNodes(rope, items))
  const lengths = mids.map((_, k) => samples.reduce((l, p, i) => (i && segmentOf[i] === k ? l + dist(samples[i - 1], p) : l), 0)), k = lengths.indexOf(Math.max(...lengths)), m = mids[k]
  if (!m || lengths[k] < 24) return null
  const near = samples.reduce((n, p, i) => (dist(p, m) < dist(samples[n], m) ? i : n), 0), u = unit(sub(samples[Math.min(samples.length - 1, near + 1)], samples[Math.max(0, near - 1)]))
  const at = (along: number, across: number) => `${(m.x + u.x * along - u.y * across).toFixed(2)} ${(m.y + u.y * along + u.x * across).toFixed(2)}`
  return <path d={[-4.5, 0, 4.5].map((k) => `M${at(k, -2.5)}L${at(k, 2.5)}`).join('')} fill="none" stroke={INK} strokeWidth={1.4} />
}

function RopeView({ rope, items, labels }: { rope: Rope; items: Item[]; labels: boolean }) {
  const nodes = resolveNodes(rope, items)
  const s = ropeShape(nodes, knotRooms(rope))
  const w = ropeWidth(rope)
  const at = s.mids[Math.floor(s.mids.length / 2)]
  const first = nodes[0], last = nodes[nodes.length - 1]
  return (
    <g>
      <g fill="none" strokeLinejoin="round">
        {rope.highlight && <path d={s.d} stroke={HALO} strokeWidth={w + 12} strokeLinecap="round" opacity={0.55} />}
        <Strand d={s.d} rope={rope} />
        <Seam rope={rope} items={items} />
      </g>
      <KnotView knot={knotAt(rope, 'start', items)} at={first} cut={s.startCut} rope={rope} />
      <KnotView knot={knotAt(rope, 'end', items)} at={last} cut={s.endCut} rope={rope} />
      {rope.start === 'arrow' && <ArrowEnd at={first} dir={s.startDir} color={rope.color} />}
      {rope.end === 'arrow' && <ArrowEnd at={last} dir={s.endDir} color={rope.color} />}
      {labels && rope.label && at && <text x={at.x + 9} y={at.y - 7} fontSize={GEAR_LABEL_SIZE} fill={INK} {...outlined}>{rope.label}</text>}
    </g>
  )
}

/** The stretches in front of a device, the one tied last on top. */
const inOrder = (way: Led) => { const all = stretches(way, 'front'); return way.back ? all.reverse() : all }

/** The parts of a rope that pass in front of gear, drawn once more over it. */
function RopeInFront({ rope, items }: { rope: Rope; items: Item[] }) {
  const nodes = resolveNodes(rope, items), { samples, segmentOf } = ropeShape(nodes)
  const lengthTo = samples.reduce<number[]>((l, p, i) => [...l, i ? l[i - 1] + dist(samples[i - 1], p) : 0], [])
  return (
    <g fill="none" strokeLinejoin="round">
      {rope.nodes.map((n, s) => {
        if (!n.over || s === rope.nodes.length - 1) return null
        const from = Math.max(0, segmentOf.indexOf(s) - 1), to = segmentOf.lastIndexOf(s)
        const part = samples.slice(from, to + 1)
        return part.length > 1 && <Strand key={s} d={polyline(part)} core={polyline(longer(part))} rope={rope} from={lengthTo[from]} />
      })}
      {/* Inside a device, some stretches lie in front of it and of what is clipped into it. */}
      {nodes.flatMap(({ way }, i) => (way ? inOrder(way).map((part, k) => {
        const from = segmentOf.indexOf(i - 0.5) + way.points.indexOf(part[0])
        return <Strand key={`${i}-${k}`} d={polyline(part)} core={polyline(longer(part))} rope={rope} from={lengthTo[from]} />
      }) : []))}
    </g>
  )
}

export const terrainPath = (t: Terrain) => `M${t.points.map((p) => `${p.x} ${p.y}`).join('L')}Z`

function TerrainView({ t, uid }: { t: Terrain; uid: string }) {
  const fill = t.fill === 'rock' ? '#d6d6d3' : t.fill === 'water' ? '#cfe6f5' : t.fill === 'open' ? '#fff' : `url(#${uid}cave)`
  return (
    <g>
      {t.fill === 'cave' && <path d={terrainPath(t)} fill="#f3f3f1" />}
      {t.fill === 'rock' && <path d={terrainPath(t)} fill={fill} />}
      <path d={terrainPath(t)} fill={t.fill === 'rock' ? `url(#${uid}rock)` : fill} stroke={t.fill === 'water' ? '#6ba9cf' : '#55585b'} strokeWidth={t.highlight ? 4 : 1.8} strokeLinejoin="round" />
    </g>
  )
}

function ArrowView({ a }: { a: Arrow }) {
  const c = arrowCtrl(a)
  const bent = dist(c, mid(a.a, a.b)) > 1
  const out = unit(sub(a.b, bent ? c : a.a))
  const back = unit(sub(a.a, bent ? c : a.b))
  const m = arrowLabelAt(a)
  const head = (tip: Vec, dir: Vec, size: number) => {
    const n = { x: -dir.y, y: dir.x }
    const base = sub(tip, mul(dir, size))
    const [l, r] = [add(base, mul(n, size * 0.42)), sub(base, mul(n, size * 0.42))]
    return <path d={`M${tip.x} ${tip.y}L${l.x} ${l.y}L${r.x} ${r.y}Z`} fill={INK} />
  }
  const tick = (p: Vec, dir: Vec) => <path d={`M${p.x - dir.y * 7} ${p.y + dir.x * 7}L${p.x + dir.y * 7} ${p.y - dir.x * 7}`} stroke={INK} strokeWidth={1.4} />
  const size = a.style === 'arrow' ? 13 : 8
  const from = a.style === 'dimension' ? sub(a.a, mul(back, size - 1)) : a.a
  const to = a.style === 'line' ? a.b : sub(a.b, mul(out, size - 1))
  const d = bent ? `M${from.x} ${from.y}Q${c.x} ${c.y} ${to.x} ${to.y}` : `M${from.x} ${from.y}L${to.x} ${to.y}`
  const w = textWidth(a.label, ARROW_LABEL_SIZE)
  return (
    <g>
      {a.highlight && <path d={d} fill="none" stroke={HALO} strokeWidth={14} strokeLinecap="round" opacity={0.55} />}
      <path d={d} fill="none" stroke={INK} strokeWidth={a.style === 'arrow' ? 3 : 1.4} />
      {a.style !== 'line' && head(a.b, out, size)}
      {a.style === 'dimension' && <>{head(a.a, back, size)}{tick(a.a, back)}{tick(a.b, out)}</>}
      {a.label && <>{!m.beside && <rect x={m.x - w / 2 - 4} y={m.y - 10} width={w + 8} height={20} rx={3} fill="#fff" />}<text x={m.x} y={m.y + 5} fontSize={ARROW_LABEL_SIZE} fontWeight={600} textAnchor="middle" fill={INK} {...outlined}>{a.label}</text></>}
    </g>
  )
}

function InsetView({ i, uid, children }: { i: Inset; uid: string; children: ReactNode }) {
  const r2 = i.r / i.zoom
  const d = dist(i, i.target)
  const u = unit(sub(i, i.target))
  const n = { x: -u.y, y: u.x }
  // Outer tangents from the small circle to the large one.
  const k = d > i.r ? (r2 - i.r) / d : 0
  const s = Math.sqrt(1 - k * k)
  const side = (q: number) => {
    const t = add(mul(u, k), mul(n, q * s))
    const a = add(i.target, mul(t, r2)), b = add(i, mul(t, i.r))
    return `M${a.x} ${a.y}L${b.x} ${b.y}`
  }
  const id = `${uid}clip${i.id}`
  return (
    <g>
      <clipPath id={id}><circle cx={i.x} cy={i.y} r={i.r} /></clipPath>
      {d > i.r + r2 && <path d={side(1) + side(-1)} stroke={INK} strokeWidth={1.1} />}
      <circle cx={i.target.x} cy={i.target.y} r={r2} fill="none" stroke={INK} strokeWidth={1.2} />
      <circle cx={i.x} cy={i.y} r={i.r} fill="#fff" />
      <g clipPath={`url(#${id})`}>
        <g transform={`translate(${i.x} ${i.y}) scale(${i.zoom}) translate(${-i.target.x} ${-i.target.y})`}>{children}</g>
      </g>
      <circle cx={i.x} cy={i.y} r={i.r} fill="none" stroke={i.highlight ? '#e0a800' : INK} strokeWidth={2.6} />
    </g>
  )
}

const Faded = ({ item, children }: { item: Item; children: ReactNode }) => (item.ghost ? <g opacity={0.32}>{children}</g> : <g>{children}</g>)

/** Shared definitions are prefixed per drawing, so several drawings can live on one page. */
function Defs({ uid }: { uid: string }) {
  const blobs = ['M6 8l7 -3 5 5 -4 6 -8 -1Z', 'M26 5l6 2 -1 6 -7 1Z', 'M40 14l8 -2 2 8 -7 3 -5 -4Z', 'M22 22l7 -2 4 6 -6 5 -7 -3Z', 'M5 30l6 -3 5 5 -5 6Z', 'M38 34l6 -3 5 5 -6 6 -6 -3Z', 'M22 41l6 -2 3 6 -7 4 -5 -4Z', 'M9 46l3 -1 1 4 -4 1Z', 'M34 25l3 1 -1 3 -3 -1Z', 'M16 19l2 1 -1 3 -3 -1Z', 'M35 47l3 0 0 3 -3 0Z']
  return (
    <defs>
      <pattern id={`${uid}cave`} width={54} height={54} patternUnits="userSpaceOnUse">{blobs.map((d) => <path key={d} d={d} fill="#9b9ea1" />)}</pattern>
      <pattern id={`${uid}rock`} width={260} height={190} patternUnits="userSpaceOnUse">
        <path d="M14 30l46 -6 22 7M150 22l34 4M196 70l30 -9 20 5M60 92l52 5 10 -6M20 140l30 -4M120 150l44 -7 26 6M216 130l-8 20 12 14M92 50l-5 16 9 12" fill="none" stroke="#a3a5a5" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" />
        {[[130, 60], [137, 66], [128, 70], [66, 160], [73, 164], [230, 96]].map(([x, y]) => <circle key={`${x}`} cx={x} cy={y} r={1.2} fill="#8f9191" />)}
      </pattern>
    </defs>
  )
}

/**
 * Draws a figure. The canvas, thumbnails, instruction sheet and exports all use
 * this component, so what is drawn is what gets printed.
 */
export const Scene = memo(function Scene({ items, layers }: { items: Item[]; layers?: Design['layers'] }) {
  useProductArt()
  const uid = `s${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const shown = layers ? items.filter((i) => layers[layerOf(i)].visible) : items
  const of = <T extends Item['type']>(type: T) => shown.filter((i): i is Extract<Item, { type: T }> => i.type === type)
  const gear = of('gear')
  const solid = gear.filter((g) => gearType(g.kind)?.category !== 'Marks')
  const marks = gear.filter((g) => gearType(g.kind)?.category === 'Marks')
  // Hitches follow the bar they are on.
  const knots = new Map(solid.map((g) => [g, knotOn(g, solid)]))
  // A bag opens for the rope that ends in it.
  const open = new Set(of('rope').flatMap((r) => r.nodes.flatMap((n) => (n.attach?.port === 'mouth' ? [n.attach.gear] : []))))
  const art = (g: Gear) => { const on = knots.get(g); return on ? loopedArt(g, on) : g.kind === 'bag' && open.has(g.id) ? OPEN_BAG : artOf(g) }
  const front = (g: Gear, labels = true) => <Faded key={g.id} item={g}><g transform={gearTransform(g)} color={g.color ?? ROPE_GREY}>{art(g)?.front}</g>{(labels || labelInside(g.kind)) && <GearLabel g={g} />}</Faded>

  const ropes = of('rope')
  // Attachments are looked up in all items: hiding the gear layer must not move ropes.
  const crossings = ropes.flatMap((rope) => passesOf(rope, items).filter((p) => shown.includes(p.gear)).map((pass) => ({ rope, pass })))
  const back = (g: Gear) => (
    <Faded key={g.id} item={g}>
      <g transform={gearTransform(g)} color={g.color ?? ROPE_GREY}>
        {art(g)?.back ?? (!artOf(g) && <rect x={-15} y={-15} width={30} height={30} fill="#fff" stroke={INK} strokeDasharray="3 3" />)}
      </g>
    </Faded>
  )
  // Gear with a front part is clipped once more over the ropes, as that part lies there.
  // So is gear that is drawn again over a rope which runs behind it.
  const roped = new Set(crossings.filter((c) => !gearPorts(c.pass.gear).some((p) => p.bar)).map((c) => c.pass.gear))
  const clips = clipsOf(solid), clipped = (high: boolean, id: string) => clips.map((c, i) => (!high || (!c.rim && !c.low && (art(c.gear)?.front || roped.has(c.gear)))) && <Clipped key={i} clip={c} art={art} id={`${id}${high ? 'high' : 'clip'}${i}`} high={high} held={high && holds(c.connector)} other={clips.find((o) => o.connector === c.connector && dist(o.at, c.at) > 17 * c.connector.scale)?.at} />)
  const holds = (c: Gear) => ropes.some((r) => r.nodes.some((n) => n.attach?.gear === c.id)) || [...knots].some(([k, on]) => on && gearPorts(k).some((p) => gearPorts(c).some((q) => q.bar && dist(p, q) < 7 * c.scale)))
  /** What a rope goes through is finished after the last rope that shares it, so that later ropes can lie over all of it. */
  const low = crossings.filter((c) => !c.pass.raised && !c.rope.ghost)
  const lastOn = new Map(low.map((c) => [c.pass.gear, c.rope]))
  const doneAt = (r: Rope) => (r.ghost ? crossings.filter((c) => c.rope === r) : low.filter((c) => lastOn.get(c.pass.gear) === r))

  // Magnifiers leave names out: they would be cut off and repeat what stands next to them.
  const picture = (labels: boolean) => (
    <>
      {of('terrain').map((t) => <Faded key={t.id} item={t}><TerrainView t={t} uid={uid} /></Faded>)}
      {/* Areas, such as a radio range, lie under everything but the rock. */}
      {marks.map((g) => { const area = artOf(g)?.back; return area && <Faded key={g.id} item={g}><g transform={gearTransform(g)} color={g.color ?? ROPE_GREY}>{area}</g></Faded> })}
      {gear.filter((g) => g.highlight).map((g) => <GearHalo key={g.id} g={g} />)}
      {backOrder(solid).map(back)}
      {clipped(false, `${uid}${labels ? '' : 'i'}`)}
      {ropes.map((r) => (
        <Fragment key={r.id}>
          <Faded item={r}>
            <RopeView rope={r} items={items} labels={labels} />
            {r.ghost && <Crossings all={doneAt(r)} id={`${uid}${labels ? '' : 'i'}${r.id}-`} />}
          </Faded>
          {!r.ghost && <Crossings all={doneAt(r)} id={`${uid}${labels ? '' : 'i'}${r.id}-`} />}
        </Fragment>
      ))}
      {solid.map((g) => front(g, labels))}
      {clipped(true, `${uid}${labels ? '' : 'i'}`)}
      {locksOf(solid).map((l, i) => !l.behind && <Across key={i} {...l} art={art} id={`${uid}${labels ? '' : 'i'}across${i}`} />)}
      {ropes.filter((r) => r.nodes.some((n) => n.over) || resolveNodes(r, items).some((n) => n.way?.layers.includes('front'))).map((r) => <Faded key={r.id} item={r}><RopeInFront rope={r} items={items} /></Faded>)}
      <Crossings all={crossings.filter((c) => c.pass.raised && !c.rope.ghost)} id={`${uid}${labels ? '' : 'i'}top-`} />
    </>
  )
  return (
    <g fontFamily={FONT}>
      <Defs uid={uid} />
      {picture(true)}
      {of('inset').map((i) => <Faded key={i.id} item={i}><InsetView i={i} uid={uid}>{picture(false)}</InsetView></Faded>)}
      {of('arrow').map((a) => <Faded key={a.id} item={a}><ArrowView a={a} /></Faded>)}
      {of('text').map((t) => (
        <Faded key={t.id} item={t}>
          <text fontSize={t.size} fontWeight={t.bold ? 700 : 400} fill={INK} {...outlined}>
            {t.text.split('\n').map((l, n) => <tspan key={n} x={t.x} y={t.y + n * t.size * 1.25}>{l || ' '}</tspan>)}
          </text>
        </Faded>
      ))}
      {marks.map((g) => front(g))}
    </g>
  )
})
