import { Fragment, memo, useId, type ReactNode } from 'react'
import { gearType } from '../model/catalog'
import {
  ARROW_LABEL_SIZE, GEAR_LABEL_SIZE, add, arrowCtrl, arrowLabelAt, dist, gearBox, gearLabelAnchor, gearPorts, labelInside, len, mid, mul, resolveNodes, ropeShape, sub, textWidth, unit, type Box, type PathNode,
} from '../model/geometry'
import { KNOTS } from '../model/knots'
import { layerOf } from '../model/ops'
import { productOf } from '../model/products'
import type { Arrow, Design, Gear, Inset, Item, Rope, RopeEnd, Terrain, Vec } from '../model/types'
import { PRODUCT_ART } from './products'
import { ART, type Art } from './symbols'

const INK = '#22262b'
/** A known product's own drawing, else the generic symbol. */
const artOf = (g: Gear): Art | undefined => PRODUCT_ART[productOf(g)?.id ?? ''] ?? ART[g.kind]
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

export const ropeWidth = (r: Rope) => (r.weight === 'cord' ? 2.4 : 4)
/** Knots are drawn for a 6 wide strand. */
const knotScale = (r: Rope) => (ropeWidth(r) + 2) / 6
const knotRoom = (r: Rope, end: RopeEnd) => (KNOTS[end]?.length ?? 0) * knotScale(r)

/** A strand with its outline and twist marks, the same for plain rope and knots. */
function Strand({ d, core = d, rope, scale = 1, from = 0 }: { d: string; core?: string; rope: Rope; scale?: number; from?: number }) {
  const w = ropeWidth(rope)
  return (
    <>
      <path d={d} stroke={INK} strokeWidth={(w + 2) / scale} />
      <path d={core} stroke={rope.color} strokeWidth={w / scale} />
      {rope.weight === 'rope' && <path d={d} stroke="#fff" strokeWidth={1.3 / scale} strokeDasharray={`${2.5 / scale} ${5 / scale}`} strokeDashoffset={from} opacity={0.75} />}
    </>
  )
}

/** A knot tied at `at`, reaching to `cut` where the plain rope takes over. */
function KnotView({ end, at, cut, rope }: { end: RopeEnd; at: Vec; cut: Vec; rope: Rope }) {
  const k = KNOTS[end]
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
    </g>
  )
}

const LOOPS = new Set<RopeEnd>(['eight-loop', 'bowline', 'overhand-loop', 'slip-loop'])
const inBox = (p: Vec, b: Box) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h

/**
 * A rope tied to a connector, or bending round it, goes through it: one of its two legs lies behind
 * the bar. There the connector is drawn once more over the rope.
 */
function Through({ rope, items, nodes, uid }: { rope: Rope; items: Item[]; nodes: PathNode[]; uid: string }) {
  const end = nodes.length - 1
  const closed = end > 1 && rope.start === 'none' && rope.end === 'none' && dist(nodes[0], nodes[end]) < 0.01
  return rope.nodes.map((n, i) => {
    const knot = !i ? rope.start : i === end ? rope.end : 'none'
    const g = items.find((o): o is Gear => o.type === 'gear' && (n.attach ? o.id === n.attach.gear : LOOPS.has(knot) && gearType(o.kind)?.category === 'Connectors' && inBox(nodes[i], gearBox(o))))
    if (!g || (n.attach && !gearPorts(g).find((p) => p.id === n.attach!.port)?.bar)) return null
    if (closed ? i === end : (!i && rope.start === 'none') || (i === end && rope.end === 'none')) return null
    const back = nodes[i - 1] ?? nodes[closed ? end - 1 : i + 1], on = nodes[i + 1] ?? nodes[i - 1]
    const way = !closed && (!i || i === end) ? sub(i ? nodes[i - 1] : nodes[1], nodes[i]) : add(unit(sub(back, nodes[i])), unit(sub(on, nodes[i])))
    if (len(way) < 0.2) return null // straight past the bar
    const id = `${uid}${rope.id}-${i}`, s = ropeWidth(rope) / 4
    return (
      <Fragment key={i}>
        {/* A mask, not a clip path: a clipped outline would shimmer through along the edge. */}
        <mask id={id} maskUnits="userSpaceOnUse" x={nodes[i].x - 40} y={nodes[i].y - 40} width={80} height={80}><rect fill="#fff" x={-5} y={0.5} width={16} height={13 * Math.max(1, s)} transform={`translate(${nodes[i].x} ${nodes[i].y}) rotate(${(Math.atan2(way.y, way.x) * 180) / Math.PI})`} /></mask>
        <g mask={`url(#${id})`}><g transform={gearTransform(g)} color={g.color ?? ROPE_GREY}>{artOf(g)?.back}</g></g>
      </Fragment>
    )
  })
}

function RopeView({ rope, items, labels, uid }: { rope: Rope; items: Item[]; labels: boolean; uid: string }) {
  const nodes = resolveNodes(rope, items)
  const s = ropeShape(nodes, { start: knotRoom(rope, rope.start), end: knotRoom(rope, rope.end) })
  const w = ropeWidth(rope)
  const at = s.mids[Math.floor(s.mids.length / 2)]
  const first = nodes[0], last = nodes[nodes.length - 1]
  return (
    <g>
      <g fill="none" strokeLinejoin="round">
        {rope.highlight && <path d={s.d} stroke={HALO} strokeWidth={w + 12} strokeLinecap="round" opacity={0.55} />}
        <Strand d={s.d} rope={rope} />
      </g>
      <KnotView end={rope.start} at={first} cut={s.startCut} rope={rope} />
      <KnotView end={rope.end} at={last} cut={s.endCut} rope={rope} />
      <Through rope={rope} items={items} nodes={nodes} uid={uid} />
      {rope.start === 'arrow' && <ArrowEnd at={first} dir={s.startDir} color={rope.color} />}
      {rope.end === 'arrow' && <ArrowEnd at={last} dir={s.endDir} color={rope.color} />}
      {labels && rope.label && at && <text x={at.x + 9} y={at.y - 7} fontSize={GEAR_LABEL_SIZE} fill={INK} {...outlined}>{rope.label}</text>}
    </g>
  )
}

/** The parts of a rope that pass in front of gear, drawn once more over it. */
function RopeInFront({ rope, items }: { rope: Rope; items: Item[] }) {
  const { samples, segmentOf } = ropeShape(resolveNodes(rope, items))
  const lengthTo = samples.reduce<number[]>((l, p, i) => [...l, i ? l[i - 1] + dist(samples[i - 1], p) : 0], [])
  return (
    <g fill="none" strokeLinejoin="round">
      {rope.nodes.map((n, s) => {
        if (!n.over || s === rope.nodes.length - 1) return null
        const from = Math.max(0, segmentOf.indexOf(s) - 1), to = segmentOf.lastIndexOf(s)
        return <Strand key={s} d={`M${samples.slice(from, to + 1).map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')}`} rope={rope} from={lengthTo[from]} />
      })}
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
  const uid = `s${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const shown = layers ? items.filter((i) => layers[layerOf(i)].visible) : items
  const of = <T extends Item['type']>(type: T) => shown.filter((i): i is Extract<Item, { type: T }> => i.type === type)
  const gear = of('gear')
  const solid = gear.filter((g) => gearType(g.kind)?.category !== 'Marks')
  const marks = gear.filter((g) => gearType(g.kind)?.category === 'Marks')
  const front = (g: Gear, labels = true) => <Faded key={g.id} item={g}><g transform={gearTransform(g)} color={g.color ?? ROPE_GREY}>{artOf(g)?.front}</g>{(labels || labelInside(g.kind)) && <GearLabel g={g} />}</Faded>

  // Magnifiers leave names out: they would be cut off and repeat what stands next to them.
  const picture = (labels: boolean) => (
    <>
      {of('terrain').map((t) => <Faded key={t.id} item={t}><TerrainView t={t} uid={uid} /></Faded>)}
      {/* Areas, such as a radio range, lie under everything but the rock. */}
      {marks.map((g) => { const area = artOf(g)?.back; return area && <Faded key={g.id} item={g}><g transform={gearTransform(g)} color={g.color ?? ROPE_GREY}>{area}</g></Faded> })}
      {gear.filter((g) => g.highlight).map((g) => <GearHalo key={g.id} g={g} />)}
      {solid.map((g) => (
        <Faded key={g.id} item={g}>
          <g transform={gearTransform(g)} color={g.color ?? ROPE_GREY}>
            {artOf(g)?.back ?? (!artOf(g) && <rect x={-15} y={-15} width={30} height={30} fill="#fff" stroke={INK} strokeDasharray="3 3" />)}
          </g>
        </Faded>
      ))}
      {/* Attachments are looked up in all items: hiding the gear layer must not move ropes. */}
      {of('rope').map((r) => <Faded key={r.id} item={r}><RopeView rope={r} items={items} labels={labels} uid={`${uid}${labels ? '' : 'i'}`} /></Faded>)}
      {solid.map((g) => front(g, labels))}
      {of('rope').filter((r) => r.nodes.some((n) => n.over)).map((r) => <Faded key={r.id} item={r}><RopeInFront rope={r} items={items} /></Faded>)}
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
