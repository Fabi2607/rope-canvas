import type { ReactNode } from 'react'
import { INCLINED, gearType } from '../model/catalog'
import { CARABINERS, HALF_ROUND } from '../model/carabiners'
import { END_TIED, SHARING, TIED, withLoops, type KnotRun, type Tied } from '../model/knots'
import type { Gear } from '../model/types'
import { CarabinerArt, type Looks } from './carabiners'

/*
 * Original RopeCanvas artwork. Coordinates match the boxes and ports in model/catalog.ts.
 * `back` is drawn under the ropes, `front` over them, so rope visibly runs around a sheave
 * but disappears inside a clamp.
 */
export interface Art { back?: ReactNode; front?: ReactNode }

const INK = '#22262b'
const STEEL = '#b9bfc5'
const STEEL_DARK = '#858d95'
const RED = '#d4252a'
const ORANGE = '#f0932b'
const AMBER = '#f7bd3f'
const HARNESS = '#2b4ea2'
const line = { stroke: INK, strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

/** A tube: dark outline with a lighter core. */
const Tube = ({ d, w = 6, color = STEEL }: { d: string; w?: number; color?: string }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={INK} strokeWidth={w + 2.6} />
    <path d={d} stroke={color} strokeWidth={w} />
  </g>
)
const Hole = ({ x = 0, y = 0, r = 4 }) => <circle cx={x} cy={y} r={r} fill="#fff" {...line} />
const DARK = '#3b4046'
const BOBBIN_BACK = 'M-4 -50.5H4.5L10.5 -41V25Q9 33 2 33.5L-5 30Z'
const BobbinFront = () => (
  <>
    <path d="M-6 -50H1.5L7.6 -41V-37Q9.6 -32 7.6 -27L7.8 6L8.6 25Q7.5 34 0 34Q-9 34 -9 25Q-8.6 10 -6 0L-5.7 -37L-8.6 -43Q-9 -50 -6 -50Z" fill={RED} {...line} />
    <path d="M-3.5 -47H0.5L5 -40M-3.6 -23L-4 0L-6.4 14" fill="none" stroke="#fff" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" opacity={0.5} />
    <path d="M-3.5 18Q-3.5 6 3 6Q7.8 6.5 7.9 11L8.2 18.5Q2 20.5 -3.5 18Z" fill={DARK} {...line} />
    <circle cx={3.6} cy={9.6} r={1.5} fill={STEEL} /><circle cx={-6} cy={-46} r={2.2} fill={STEEL} {...line} />
    <Axle y={-32} r={3.2} /><Axle y={-10} r={3.2} /><Hole y={26} />
  </>
)
/** A rigging plate: a trapezoid round its rows of holes, wider at the bottom, one hole spacing wider than each row. */
const plate = (kind: string): Art => {
  const holes = gearType(kind)!.ports
  const half = (y: number) => Math.max(...holes.filter((h) => h.y === y).map((h) => Math.abs(h.x)))
  const top = half(-12) + 9, bottom = half(11) + 9
  return {
    back: (
      <>
        <path d={`M${-top} -19H${top}q4 0 7 4L${bottom} 7q3 14 -9 14H${-bottom + 9}q-12 0 -9 -14L${-top - 7} -15q3 -4 7 -4Z`} fill={ORANGE} {...line} />
        {holes.map((h) => <Hole key={h.id} x={h.x} y={h.y} r={4.6} />)}
      </>
    ),
  }
}
/** A small ring to clip into, where the thing itself has no opening. */
const Ring = ({ x = 0, y = 0, color = STEEL }) => <Tube d={`M${x} ${y - 5}a5 5 0 1 1 -0.1 0Z`} w={1.8} color={color} />
/** The bolt of a hanger, from the side: its thread lies in the rock, or in the sleeve that is there. */
const Screw = () => (
  <>
    <path d="M-22 -3.2H0V3.2H-22Z" fill={STEEL} {...line} strokeWidth={1.2} /><path d="M-18.5 -3.2V3.2M-15 -3.2V3.2M-11.5 -3.2V3.2M-8 -3.2V3.2M-4.5 -3.2V3.2" stroke={STEEL_DARK} strokeWidth={1.2} />
    <path d="M4.5 -7H6.5V7H4.5ZM6.5 -6H12V6H6.5ZM6.5 0H12" fill={STEEL_DARK} {...line} />
  </>
)
const Axle = ({ x = 0, y = 0, r = 4 }) => (
  <g><circle cx={x} cy={y} r={r} fill={STEEL_DARK} {...line} /><circle cx={x} cy={y} r={r * 0.35} fill={INK} /></g>
)
const Sheave = ({ x = 0, y = 0, r = 14 }) => (
  <g><circle cx={x} cy={y} r={r} fill="#e4e7ea" {...line} /><circle cx={x} cy={y} r={r - 3.5} fill="none" stroke={STEEL_DARK} strokeWidth={1} /></g>
)

const pulley = (plate: string, cam: boolean): Art => ({
  back: (
    <>
      <path d="M-7 -27a7 7 0 0 1 14 0L18 4a18.5 18.5 0 1 1 -36 0Z" fill={plate} {...line} />
      <Hole y={-24} r={4} />
      <Sheave y={6} r={13} />
    </>
  ),
  front: (
    <>
      <path d="M-5 -17h10l3 22a8 8 0 0 1 -16 0Z" fill={plate} {...line} />
      <Axle y={6} r={4} />
      {cam && <path d="M8 -9l11 2 2 9 -8 -1Z" fill={INK} {...line} />}
    </>
  ),
})

const LOCKING: Looks = { body: STEEL, gate: 'screw', barrel: '#e4e7ea', sleeve: STEEL_DARK, grip: INK }

/** The fist at the hand port, over the rope it holds. */
const Grip = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={5.4} fill={INK} />

// ---- people: rounded limbs, red helmet, blue harness

const Limb = ({ d, w = 10 }: { d: string; w?: number }) => (
  <path d={d} fill="none" stroke={INK} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
)
const Head = ({ x, y, tilt = 0 }: { x: number; y: number; tilt?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
    <ellipse cy={1} rx={8} ry={9} fill={INK} />
    <path d="M-10 -1.5a10 10.5 0 0 1 20 0l3 1.8H-10Z" fill={RED} stroke={INK} strokeWidth={1} strokeLinejoin="round" />
    <rect x={6} y={-7} width={5} height={4} rx={1} fill={AMBER} stroke={INK} strokeWidth={0.8} />
  </g>
)
const Belt = ({ d }: { d: string }) => <path d={d} fill="none" stroke={HARNESS} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />

const Litter = () => (
  <>
    <path d="M-76 2C-78 -8 -70 -12 -60 -12H62C72 -12 79 -6 78 2C77 11 70 14 60 14H-62C-71 14 -75 10 -76 2Z" fill={RED} {...line} />
    <path d="M-72 8H74" stroke="#9c171b" strokeWidth={2} fill="none" />
    <path d="M-52 -12C-48 -5 -48 6 -52 14H-64C-72 13 -75 9 -75 2C-76 -7 -70 -12 -60 -12Z" fill="#8f979f" {...line} />
    <circle cx={-61} cy={0} r={7} fill="#f1d3bb" {...line} />
    <path d="M-61 -8.5a8.5 8.5 0 0 0 0 17a12 12 0 0 1 0 -17Z" fill="#fff" {...line} />
    {[-32, -6, 20, 46].map((x) => <path key={x} d={`M${x} -12q5 13 0 26`} fill="none" stroke={AMBER} strokeWidth={4} />)}
    <path d="M-44 14v3H60v-3" fill="none" {...line} />
    <Ring x={-76} y={2} /><Ring x={76} y={2} />
  </>
)

const disc = (fill: string, inner: ReactNode): Art => ({ front: <><circle r={12} fill={fill} />{inner}</> })

/** Drawn as cord is in the figure: thinner, and without the marks of a rope. */
const CordRuns = ({ runs }: { runs: KnotRun[] }) => (
  <g fill="none" strokeLinejoin="round">
    {runs.map((r) => <g key={r.d}><path d={r.d} stroke={INK} strokeWidth={4.4} /><path d={r.core} stroke="currentColor" strokeWidth={2.4} /></g>)}
  </g>
)
/** `pale` is the rope drawn lighter, to tell two ropes apart. */
const Runs = ({ runs, pale, scale = 1 }: { runs: KnotRun[]; pale?: number; scale?: number }) => (
  <g fill="none" strokeLinejoin="round">
    {runs.map((r) => {
      const light = r.strand === pale
      return (
        <g key={r.d}>
          <path d={r.d} stroke={INK} strokeWidth={6 * scale} /><path d={r.core} stroke="currentColor" strokeWidth={4 * scale} />
          {light && <path d={r.core} stroke="#fff" strokeWidth={4 * scale} opacity={0.55} />}
          <path d={r.d} stroke={light ? INK : '#fff'} strokeWidth={1.3 * scale} strokeDasharray={`${2.5 * scale} ${5 * scale}`} strokeDashoffset={r.from} opacity={light ? 0.4 : 0.75} />
        </g>
      )
    })}
  </g>
)
const run = (d: string): KnotRun => ({ strand: 0, d, core: d, from: 0 })
/**
 * A loop of a butterfly coil. The rope is laid to one side and the other in turn, and the bundle folded in the middle: so
 * each loop hangs from the neck to its own side (`s`), and ends `low` with its turn `out` from the middle, `half` wide.
 */
const wing = (s: 1 | -1, out: number, half: number, low: number): KnotRun => {
  const x = (v: number) => s * v, a = out - half, b = out + half
  return run(`M${x(2)} -14C${x(3)} 2 ${x(a)} 12 ${x(a)} ${low - half}A${half} ${half} 0 0 ${s > 0 ? 0 : 1} ${x(b)} ${low - half}C${x(b)} 8 ${x(7.5)} 0 ${x(5.5)} -14`)
}
/** A ring of rope that lies on the ground, seen at a slant. */
const ring = (x: number, y: number, rx: number, ry: number): KnotRun => run(`M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y + 0.1}Z`)
/** Over the ropes, which end below it. */
const tied = (t: Tied, pale?: number, scale?: number): Art => ({ ...(t.behind.length ? { back: <Runs runs={t.behind} pale={pale} scale={scale} /> } : {}), front: <Runs runs={t.runs} pale={pale} scale={scale} /> })
/** The rope of a knot that is drawn lighter. */
const PALE: Record<string, number> = { 'flat-overhand': 1, 'eight-bend-loop': 1 }
/**
 * A bag that a rope runs into stands open: the rope goes in between the far side of the mouth and the front, which is
 * drawn over it.
 */
export const OPEN_BAG: Art = {
  back: <><path d="M-8 -21C-9 -44 9 -44 8 -21" fill="none" {...line} strokeWidth={2.4} /><ellipse cy={-19} rx={13} ry={4.6} fill="#6d0e12" {...line} /></>,
  front: <><path d="M-13 -19A13 4.6 0 0 0 13 -19V24Q0 31 -13 24Z" fill={RED} {...line} /><path d="M-13 -10Q0 -4 13 -10M-13 16Q0 22 13 16" fill="none" stroke="#8d1216" strokeWidth={2.4} /></>,
}

/** A knot whose loops the author has moved, or a hitch as it lies `on` a connector. */
export function loopedArt(g: Gear, on?: Tied): Art | undefined {
  const t = on ?? (g.loops && withLoops(g.kind, g.loops))
  return t && (g.kind === 'halterbund' ? cordHitch(t) : tied(t, PALE[g.kind], g.kind === 'load-sharing-knot' ? SHARING.scale : undefined))
}
/** A hitch goes round the bar of a connector: place it before the connector. */
const hitch = (t: Tied): Art => ({ back: <Runs runs={t.behind} />, front: <Runs runs={t.runs} /> })
const cordHitch = (t: Tied): Art => ({ back: <CordRuns runs={t.behind} />, front: <CordRuns runs={t.runs} /> })

/** A plastic shell on runners, with a hood at the head and a cover over the patient, whose face shows in its window. */
const Pulka = () => (
  <>
    <path d="M-77 -22Q-73 -31 -60 -31Q-44 -32 -34 -22Q-20 -15 6 -16L44 -15Q68 -14 78 -5L-58 -4Q-70 -10 -77 -22Z" fill={RED} {...line} />
    <path d="M-66 -26.5Q-52 -30 -42 -23L-47 -12Q-58 -12 -65 -18Z" fill="#dfe8ef" {...line} /><path d="M-60 -24.5L-63 -19.5M-54 -25L-58 -16.5" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
    <path d="M-82 -26Q-80 -30 -75.5 -27Q-69 -8 -54 -5H80Q79 6 66 11Q60 14 50 14H-38Q-52 14 -63 5Q-79 -8 -82 -26Z" fill="#eef1f3" {...line} />
    <path d="M-44 9.5H56" stroke={STEEL_DARK} strokeWidth={1.8} strokeLinecap="round" />
    {[-30, 38].map((x) => <g key={x} fill="none"><path d={`M${x} ${x < 0 ? -19 : -15}V-4`} stroke={INK} strokeWidth={4} /><path d={`M${x - 5} -4V2Q${x} 7 ${x + 5} 2V-4`} stroke={INK} strokeWidth={2} /></g>)}
  </>
)

export const ART: Record<string, Art> = {
  hanger: {
    back: (
      <>
        <path d="M-12.5 -9a12.5 12.5 0 0 1 25 0C12.5 -1 10 4 9.5 12a9.5 9.5 0 0 1 -19 0C-10 4 -12.5 -1 -12.5 -9Z" fill={STEEL} {...line} />
        <path d="M-9 1q9 5 18 0" fill="none" stroke={STEEL_DARK} strokeWidth={1.2} />
        <path d="M0 -17l6.5 3.75v7.5L0 -2l-6.5 -3.75v-7.5Z" fill={STEEL_DARK} {...line} />
        <circle cy={-9.5} r={2.6} fill={INK} />
        <Hole y={12} r={4.6} />
      </>
    ),
    // One side of the rim lies over what is clipped in, so a carabiner goes through the eye.
    front: <><path d="M3.25 8.75L9.7 8L9.5 12A9.5 9.5 0 0 1 0.8 21.46L0.4 16.58A4.6 4.6 0 0 0 3.25 8.75Z" fill={STEEL} /><path d="M9.7 8L9.5 12A9.5 9.5 0 0 1 0.8 21.46M0.4 16.58A4.6 4.6 0 0 0 3.25 8.75" fill="none" {...line} /></>,
  },
  'glue-in-side': {
    back: (
      <>
        <Tube d="M0 -57V0" w={5.6} />
        {[-54, -48, -42, -36, -30, -24].map((y) => <path key={y} d={`M-3.5 ${y + 2}L3.5 ${y}`} stroke={STEEL_DARK} strokeWidth={1.6} />)}
        <Tube d="M0 3.5a8.5 8.5 0 1 1 -0.1 0Z" w={5} />
      </>
    ),
  },
  'glue-in': {
    back: (
      <>
        <circle cy={-14} r={8} fill="#d9d2c5" {...line} />
        <Tube d="M-3 -14V3a7.5 7.5 0 1 0 6 0V-14" w={4} />
      </>
    ),
  },
  // Round bar bent into an eye that hangs below its rough shank. The face of the rock is at x = 0.
  'glue-in-drop': {
    back: (
      <>
        <Tube d="M-6 0H0C6 0 10 3 11 8L13 15C14.5 21 18 24 23 24C29 24 32.5 19 32 12C31.5 5 27 1.5 21 1.5H8" w={4.4} />
        <path d="M-3 -3.5H-54L-48 3.5H-3Z" fill={STEEL} {...line} />
        <path d={[-46, -41, -36, -31, -26, -21, -16, -11].map((x) => `M${x} 3L${x + 5} -3M${x} -3L${x + 5} 3`).join('')} stroke={STEEL_DARK} strokeWidth={1.1} />
      </>
    ),
  },
  // The end of the shank, smooth and round, with the ring through it: there is no screw to see.
  'ring-bolt': {
    back: (
      <>
        <circle cy={-6} r={9} fill={STEEL} {...line} /><path d="M-5.2 -8.5a6 6 0 0 1 5.2 -3.5" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
        <Tube d="M0 1.5a9.5 9.5 0 1 1 -0.1 0Z" w={3.6} />
        <path d="M-4.5 -4.5a4.5 4.5 0 0 1 9 0V3Q0 6 -4.5 3Z" fill={STEEL} {...line} />
      </>
    ),
  },
  // The face of the rock is at x = 0, the hole to the left of it.
  'expansion-bolt-side': {
    back: (
      <>
        <path d="M-54 -8.5L-42 -6.8H12V-1.2H-42L-54 0.5Z" fill={STEEL} {...line} />
        <path d="M-46 -8.2L-31 -7.6V-0.4L-46 0.2L-43 -4Z" fill={STEEL_DARK} {...line} />
        <path d="M-22 -6V-2M-18 -6V-2M-14 -6V-2M-10 -6V-2M-6 -6V-2" stroke={STEEL_DARK} strokeWidth={1.2} />
        <path d="M0 -15H4.5V2Q14 0 20.5 5.5a10 10 0 0 1 -8 17.4Q2 21 0 11Z" fill={STEEL} {...line} />
        <path d="M4.5 -10H10V2H4.5ZM4.5 -4H10" fill={STEEL_DARK} {...line} /><Hole x={14} y={13} r={4.6} />
      </>
    ),
  },
  // The cone, driven against the bottom of the hole, spreads the slotted end of the sleeve.
  'self-drilling-anchor': {
    back: (
      <>
        <path d="M0 -7H-43L-47 -5L-44.5 -2.8L-47 0L-44.5 2.8L-47 5L-43 7H0Z" fill={STEEL} {...line} />
        <path d="M-0.7 -3.4H-26V3.4H-0.7Z" fill="#e4e7ea" stroke={STEEL_DARK} strokeWidth={1} /><path d="M-3 -3.4V3.4M-7 -3.4V3.4M-11 -3.4V3.4M-15 -3.4V3.4M-19 -3.4V3.4M-23 -3.4V3.4" stroke={STEEL_DARK} strokeWidth={1} />
        <path d="M-42 0H-31" {...line} />
        <path d="M-58 -5.5V5.5L-43 2.6V-2.6Z" fill={AMBER} {...line} />
      </>
    ),
  },
  'hanger-angled-side': { back: <><path d="M0 -12H4.5V6Q14 4 20.5 9.5a10 10 0 0 1 -8 17.4Q2 25 0 15Z" fill={STEEL} {...line} /><Hole x={14} y={17} r={4.6} /></>, front: <Screw /> },
  'hanger-twisted-side': { back: <><path d="M0 -12H4.5V9Q5 13 11 15a10 10 0 1 1 -9.6 12.6Q0 24 0 16Z" fill={STEEL} {...line} /><path d="M4.5 9Q4 13 1 16" fill="none" stroke={STEEL_DARK} strokeWidth={1.3} /><Hole x={11} y={25} r={4.6} /></>, front: <Screw /> },
  // Round bar bent into a D: the bolt goes through its straight side, which is pressed flat there.
  'hanger-ring-side': { back: <><Tube d="M2.6 -11V11C2.6 15 5 17.5 9 17.5H14C22 17.5 28 9.5 28 0C28 -9.5 22 -17.5 14 -17.5H9C5 -17 2.6 -15.5 2.6 -11Z" w={3.4} /><path d="M0.4 -10.5L0 -8.5V8.5L0.4 10.5H4.8L4.5 8.5V-8.5L4.8 -10.5Z" fill={STEEL} {...line} /></>, front: <Screw /> },
  'removable-bolt': {
    back: (
      <>
        <path d="M-36 -5.5H6V5.5H-36Z" fill={STEEL} {...line} />
        <path d="M-52 -6.5L-34 -5.5V-1.2H-52ZM-52 6.5L-34 5.5V1.2H-52Z" fill={STEEL_DARK} {...line} /><path d="M-54 -3.4V3.4L-36 1V-1Z" fill={AMBER} {...line} />
        <Tube d="M18 -7.6a7.6 7.6 0 1 1 -0.1 0Z" w={3} color={ORANGE} />
        <path d="M3 -11H8.5V11H3Z" fill={STEEL_DARK} {...line} />
      </>
    ),
  },
  'rock-spike': {
    back: (
      <>
        <path d="M-35 22L-30 8L-15 -4L-11 -32L-2 -43L9 -34L13 -6L27 6L35 22L18 27L-16 26Z" fill="#c9c9c6" {...line} />
        <path d="M-2 -43L1 -22L-4 -2L4 20M-15 -4L-8 6M27 6L16 10" fill="none" stroke="#8c8c88" strokeWidth={1.3} strokeLinejoin="round" />
      </>
    ),
  },
  // A column between two holes, with the sling led behind it.
  'rock-thread': {
    back: (
      <>
        <path d="M-39 12L-36 -18L-20 -31L14 -30L34 -20L39 6L30 22L-28 23Z" fill="#c9c9c6" {...line} />
        <path d="M-26 -8Q-25 -19 -15 -18Q-9 -12 -10 -2Q-13 8 -20 6Q-26 2 -26 -8ZM26 -6Q25 -18 15 -17Q9 -11 11 -1Q14 9 21 6Q26 3 26 -6Z" fill="#55585b" {...line} />
      </>
    ),
  },
  stalagmite: {
    back: (
      <>
        <path d="M-27 19Q-16 13 -13 -4L-9 -34L-3 -62Q0 -66 3 -62L8 -34L13 -4Q16 13 27 19Z" fill="#d9d2c5" {...line} />
        <path d="M-7 -30Q0 -26 7 -30M-9.5 -16Q0 -11 9.5 -16M-5 -46Q0 -43 5 -46" fill="none" stroke="#9c9484" strokeWidth={1.3} strokeLinecap="round" />
      </>
    ),
  },
  nut: {
    back: (
      <>
        <Tube d="M-2.6 -16L-5.4 16Q-6.5 27 0 27Q6.5 27 5.4 16L2.6 -16" w={1.6} />
        <path d="M-9.5 -31H9.5L6.5 -14H-6.5Z" fill={AMBER} {...line} /><path d="M-3.5 -31L-2.4 -14M3.5 -31L2.4 -14" stroke={INK} strokeWidth={1} />
      </>
    ),
  },
  cam: {
    back: (
      <>
        <Tube d="M0 -20V12" w={3} /><path d="M-13 -13L-8 1M13 -13L8 1" stroke={INK} strokeWidth={1.2} />
        <path d="M2 -29C-8 -33 -18 -27 -17.5 -14C-13 -9 -4 -11 2 -17Z" fill={STEEL} {...line} />
        <path d="M-2 -29C8 -33 18 -27 17.5 -14C13 -9 4 -11 -2 -17Z" fill={AMBER} {...line} />
        <Axle y={-22} r={3} /><path d="M-11 0H11V4.5H-11Z" fill={STEEL_DARK} {...line} />
        <Tube d="M0 13.5a7 7 0 1 1 -0.1 0Z" w={2.8} color={ORANGE} />
      </>
    ),
  },
  'rigging-plate': plate('rigging-plate'),
  'rigging-plate-8': plate('rigging-plate-8'),
  'rigging-plate-12': plate('rigging-plate-12'),
  boulder: {
    back: (
      <>
        <path d="M-40 26L-41 4L-29 -18L-8 -28L16 -25L33 -10L40 12L37 26Z" fill="#c9c9c6" {...line} />
        <path d="M-29 -18L-15 -7L-18 12M-15 -7L12 -10L33 -10M12 -10L19 8" fill="none" stroke="#8c8c88" strokeWidth={1.3} strokeLinejoin="round" />
      </>
    ),
  },
  tree: {
    back: (
      <>
        <path d="M-7 -20L-9 46L-18 58H18L9 46L7 -20Z" fill="#9a7a5a" {...line} />
        <path d="M0 -82L22 -50H12L31 -22H17L37 8H-37L-17 -22H-31L-12 -50H-22Z" fill="#6f9a63" {...line} />
      </>
    ),
  },
  'tree-tall': {
    back: (
      <>
        <path d="M-8 -150L-11.5 42Q-14 51 -24 58H24Q14 51 11.5 42L8 -150Z" fill="#9a7a5a" {...line} />
        <path d="M-4 -92L-5 -58M4 -74L4.5 -44M-3 -14L-3.5 12M5 -6L5.5 20" fill="none" stroke="#6f563d" strokeWidth={1.3} strokeLinecap="round" />
        <path d="M-9 -118L-24 -130M9 -122L22 -136" stroke="#9a7a5a" strokeWidth={4} strokeLinecap="round" />
        <path d="M0 -256L24 -218H13L35 -180H20L50 -126H-50L-20 -180H-35L-13 -218H-24Z" fill="#6f9a63" {...line} />
      </>
    ),
  },
  // It opens wide enough for a tube or the rung of a ladder.
  'scaffold-hook': {
    back: (
      <>
        <Tube d="M0 15C-3 6 -18 4 -18 -14V-30A18 17 0 0 1 18 -30V-24" w={6} />
        <path d="M18 -26L10 5" stroke={INK} strokeWidth={7} strokeLinecap="round" /><path d="M18 -26L10 5" stroke={AMBER} strokeWidth={4.4} strokeLinecap="round" />
        <path fillRule="evenodd" d="M-9 8Q0 2 13 4Q14 12 9 20A11.5 11.5 0 1 1 -9 21.5Q-11 14 -9 8ZM5 29a5 5 0 1 0 -10 0a5 5 0 1 0 10 0Z" fill={STEEL} {...line} />
      </>
    ),
  },
  'ice-screw': {
    back: (
      <>
        <path d="M-4 -8H4V26L0 33L-4 26Z" fill={STEEL} {...line} />
        {[0, 7, 14, 21].map((y) => <path key={y} d={`M-5.5 ${y + 3}L5.5 ${y}`} {...line} />)}
        <path d="M-10 -15a10 8.5 0 0 1 20 0q0 8 -10 8t-10 -8Z" fill={ORANGE} {...line} /><Hole y={-14} r={4} />
      </>
    ),
  },
  tripod: {
    back: (
      <>
        <Tube d="M0 -82L10 72" w={5} color={STEEL_DARK} />
        <Tube d="M0 -82L-62 78" w={6} /><Tube d="M0 -82L62 78" w={6} />
        <path d="M-46 38Q8 52 46 38" fill="none" stroke={INK} strokeWidth={1.2} strokeDasharray="4 3" />
        {[-63, 63].map((x) => <ellipse key={x} cx={x} cy={80} rx={8} ry={3.4} fill={INK} />)}
        <path d="M-13 -90H13L10 -74H-10Z" fill={RED} {...line} /><Hole y={-76} r={4} />
      </>
    ),
  },

  carabiner: { back: <CarabinerArt shape={CARABINERS['carabiner']} looks={{ body: ORANGE, gate: 'snap', barrel: AMBER }} /> },
  'carabiner-open': { back: <CarabinerArt shape={CARABINERS['carabiner-open']} looks={{ body: ORANGE, gate: 'open', barrel: AMBER }} /> },
  'carabiner-lock': { back: <CarabinerArt shape={CARABINERS['carabiner-lock']} looks={LOCKING} /> },
  maillon: {
    back: <><Tube d="M-8 -12a8 8 0 0 1 16 0V12a8 8 0 0 1 -16 0Z" w={4} /><path d="M4 -6h8v12H4Z" fill={AMBER} {...line} /></>,
  },
  'maillon-half': {
    back: <><Tube d={HALF_ROUND} w={4} /><path d="M4.5 9H14L15 10.5V15.5L14 17H4.5L3.5 15.5V10.5Z" fill={AMBER} {...line} /></>,
  },
  swivel: {
    back: <><Tube d="M-5 -6a8 8 0 1 1 10 0Z" w={4} /><Tube d="M-5 6a8 8 0 1 0 10 0Z" w={4} /><rect x={-8} y={-6} width={16} height={12} rx={3} fill={RED} {...line} /></>,
  },

  'carabiner-pear': { back: <CarabinerArt shape={CARABINERS['carabiner-pear']} looks={LOCKING} /> },
  'carabiner-d': { back: <CarabinerArt shape={CARABINERS['carabiner-d']} looks={LOCKING} /> },
  // A plate for the palm lies along the spine: pressed, it unlocks the gate.
  'carabiner-ferrata': { back: <><CarabinerArt shape={CARABINERS['carabiner-ferrata']} looks={{ body: ORANGE, gate: 'snap', barrel: STEEL }} /><path d="M-13.6 -8L-10.4 12" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" /><path d="M-13.6 -8L-10.4 12" fill="none" stroke={STEEL_DARK} strokeWidth={4.4} strokeLinecap="round" /></> },
  'carabiner-braking': { back: <CarabinerArt shape={CARABINERS['carabiner-braking']} looks={{ ...LOCKING, body: AMBER }} /> },
  ...Object.fromEntries(Object.entries(END_TIED).map(([end, t]) => [end, tied(t)])),
  'double-eight': tied(TIED['double-eight']),
  'bowline-bight': tied(TIED['bowline-bight']),
  butterfly: tied(TIED.butterfly),
  'flat-overhand': tied(TIED['flat-overhand'], PALE['flat-overhand']),
  'clove-hitch': hitch(TIED['clove-hitch']),
  'munter-hitch': hitch(TIED['munter-hitch']),
  'double-munter': hitch(TIED['double-munter']),
  'munter-tied-off': hitch(TIED['munter-tied-off']),
  'munter-mule-overhand': hitch(TIED['munter-mule-overhand']),
  'girth-hitch': hitch(TIED['girth-hitch']),
  halterbund: cordHitch(TIED.halterbund),
  'eight-three-loops': tied(TIED['eight-three-loops']),
  'double-eight-loops': tied(TIED['double-eight-loops']),
  'eight-bend-loop': tied(TIED['eight-bend-loop'], PALE['eight-bend-loop']),
  autoblock: cordHitch(TIED.autoblock),

  'load-sharing-knot': tied(TIED['load-sharing-knot'], undefined, SHARING.scale),

  pulley: pulley(STEEL, false),
  'pulley-capture': pulley(RED, true),
  'pulley-double': {
    back: (
      <>
        <path d="M-7 -30a7 7 0 0 1 14 0L20 0q1 12 -13 22V33a7 7 0 0 1 -14 0V22Q-21 12 -20 0Z" fill={STEEL} {...line} />
        <Hole y={-28} /><Hole y={32} /><Sheave y={2} r={16} /><Sheave y={2} r={9} />
      </>
    ),
    front: <><path d="M-4 -20H4L5 2a5 5 0 0 1 -10 0Z" fill={STEEL} {...line} /><Axle y={2} r={3.4} /></>,
  },
  trolley: {
    back: <><Sheave x={-19} y={-6} r={9} /><Sheave x={19} y={-6} r={9} /></>,
    front: (
      <>
        <path fillRule="evenodd" d="M-24 -13Q0 -20 24 -13Q30 -8 27 1Q22 14 7 24Q0 28 -7 24Q-22 14 -27 1Q-30 -8 -24 -13ZM-11 4.5Q-16 5 -14 10L-3.5 21Q0 24 3.5 21L14 10Q16 5 11 4.5Z" fill={ORANGE} {...line} />
        <Axle x={-19} y={-6} r={3} /><Axle x={19} y={-6} r={3} /><Hole y={-7} r={4.5} />
      </>
    ),
  },
  'edge-roller': {
    back: <><path d="M-24 18V4L-8 -2H8L24 4V18Z" fill={STEEL_DARK} {...line} /><Sheave y={-2} r={11} /></>,
    front: <><path d="M-4 -2H4V18H-4Z" fill={STEEL} {...line} /><Axle y={-2} r={3} /></>,
  },

  descender: {
    front: (
      <>
        <path d="M9 -5L17 -9L22 24Q22 31 16 30L11 10Z" fill={INK} {...line} />
        <path d="M-7 -27a7 7 0 0 1 14 0Q18 -14 17 2Q16 20 0 22Q-17 20 -18 4Q-17 -14 -7 -27Z" fill={RED} {...line} />
        <Hole y={-24} /><path d="M-9 -3a9.5 9.5 0 1 1 1 11Z" fill="#f2c6c7" {...line} /><Axle x={1} y={2} r={3.4} />
      </>
    ),
  },
  // Side plate, latch and pulleys: the rope goes under the lower one and over the upper one.
  bobbin: {
    back: <><path d={BOBBIN_BACK} fill={STEEL_DARK} {...line} /><Sheave y={-32} r={9} /><Sheave y={-10} r={9} /></>,
    front: <BobbinFront />,
  },
  // The lower pulley is a cam on the handle: under load its corner presses the rope against the upper one.
  'bobbin-braking': {
    back: (
      <>
        <path d={BOBBIN_BACK} fill={STEEL_DARK} {...line} />
        <path d="M-9.5 -45L-14 -43L-24.5 -4Q-25 9 -16 10.5L-7 8L-15.5 1L-14.5 -7L-7.5 -40Z" fill={DARK} {...line} /><path d="M-13.5 -34L-19.5 -8" fill="none" stroke="#7a828a" strokeWidth={1.2} strokeLinecap="round" />
        <path d="M-7 -16L-12.5 -4L-18.5 -1Q-20 7 -14 9.5Q-6 10.5 -3 3Z" fill={STEEL} {...line} /><circle cx={-13} cy={3} r={1.5} fill={INK} />
        <Sheave y={-32} r={9} />
        <path d="M-9 -17Q-9.5 -21.5 -5.5 -20.5L6 -15.5Q9 -14 9 -10A9 9 0 0 1 -8.5 -7Z" fill="#e4e7ea" {...line} />
      </>
    ),
    front: <BobbinFront />,
  },
  'figure-eight': {
    back: (
      <>
        <path fillRule="evenodd" d="M4.5 9.5Q4 6 6.5 1.7A17.5 17.5 0 1 0 -6.5 1.7Q-4 6 -4.5 9.5A11 11 0 1 0 4.5 9.5ZM0 -26a11.3 11.3 0 1 1 -0.1 0ZM0 14.2a5.6 5.6 0 1 1 -0.1 0Z" fill={ORANGE} {...line} />
        <path d="M-13.5 -20A15 15 0 0 1 -3 -29.2" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" opacity={0.6} />
      </>
    ),
  },
  'figure-eight-horns': {
    back: (
      <>
        <path d="M-13 -4L-20 -8Q-25 -8 -24 -3L-9 8ZM13 -4L20 -8Q25 -8 24 -3L9 8Z" fill={ORANGE} {...line} />
        <path fillRule="evenodd" d="M4.5 9.5Q4 6 6.5 1.7A17.5 17.5 0 1 0 -6.5 1.7Q-4 6 -4.5 9.5A11 11 0 1 0 4.5 9.5ZM0 -26a11.3 11.3 0 1 1 -0.1 0ZM0 14.2a5.6 5.6 0 1 1 -0.1 0Z" fill={ORANGE} {...line} />
        <path d="M-13.5 -20A15 15 0 0 1 -3 -29.2" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" opacity={0.6} />
      </>
    ),
  },
  // Seen from the front, with the brake horns on the right. The cams are on the other side.
  'radeberger-haken': {
    back: (
      <>
        <path
          fillRule="evenodd" fill={STEEL} {...line}
          d={'M-5 -57.5H5Q7.5 -57.5 9 -55.5L22 -39.5Q23.5 -37.5 23.5 -35V-29C23.5 -23 32.5 -23 34 -29C35.5 -35 34.5 -39.5 31 -43.5L20.8 -53C17.5 -57 22 -61 26 -57.5L37 -46.5C43 -40 45 -33 42.5 -24L38.7 -12V-2L50.5 13.5C52 17.5 47.5 20 45 17.5L40 9.5Q35 4.5 30.5 7.5L29.6 12V18C29 21.5 24.5 21.5 24 18L22.5 11.5Q17 7 11 10.5Q8 13 8.5 18C9 25 24.5 27.5 25 38C25 44 21.5 49 17.5 53.5Q15.5 56 12 56H-12Q-15.5 56 -17.5 53.5C-21.5 49 -25 44 -25 38C-24.5 27.5 -9 25 -8.5 18Q-8 13 -11 10.5Q-15 8 -19.5 9L-27.5 17.5C-30.5 19.5 -33.5 16.5 -31.5 13.5L-23.5 1V-35Q-23.5 -37.5 -22 -39.5L-9 -55.5Q-7.5 -57.5 -5 -57.5Z'
            + 'M-11.5 -36Q-14.5 -36 -14.5 -33V-15.5Q-14.5 -12.7 -11.5 -12.7H-5V-9.5Q-5 -7.5 -3 -7.5H3Q5 -7.5 5 -9.5V-12.7H11.5Q14.5 -12.7 14.5 -15.5V-33Q14.5 -36 11.5 -36Z'
            + 'M-4 -49.5V-44.5A4 4 0 0 0 4 -44.5V-49.5A4 4 0 0 0 -4 -49.5ZM-4.2 0V4A4.2 5 0 0 0 4.2 4V0A4.2 4.2 0 0 0 -4.2 0ZM-4 37V45A4 4 0 0 0 4 45V37A4 4 0 0 0 -4 37Z'
            + 'M-20.4 38.4L-16.2 45.8A4 4 0 0 0 -8.8 43L-12.6 35.8A4 4 0 0 0 -20.4 38.4ZM20.4 38.4L16.2 45.8A4 4 0 0 1 8.8 43L12.6 35.8A4 4 0 0 1 20.4 38.4Z'
            + 'M22 -13V-3A4 4 0 0 0 30 -3V-13A4 4 0 0 0 22 -13Z'}
        />
        <path d="M-20 -36L-7 -53M39.5 -40Q42 -34 40 -26M-21 36Q-20 31 -13 27.5" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" opacity={0.6} />
      </>
    ),
  },
  'assisted-braking': {
    back: <path d="M-17 -6Q-16 -22 0 -22Q17 -22 18 -7Q18 6 9 15A10 10 0 1 1 -10 17Q-17 6 -17 -6Z" fill={STEEL_DARK} {...line} />,
    front: (
      <>
        <path fillRule="evenodd" d="M-17 -6Q-16 -13 -9 -14H8Q18 -12 18 -5Q17 6 9 15A10 10 0 1 1 -10 17Q-17 6 -17 -6ZM4.5 20a4.5 4.5 0 1 0 -9 0a4.5 4.5 0 1 0 9 0Z" fill={HARNESS} {...line} />
        <circle cx={0} cy={-3} r={6.5} fill={STEEL} {...line} /><Axle x={0} y={-3} r={3} />
        <path d="M11 -9L22 -4Q26 -1 24 4L20 15Q17 18 15 14L17 5L9 0Z" fill={INK} {...line} />
      </>
    ),
  },
  'belay-plate': {
    back: (
      <>
        <Tube d="M-10 6V14C-10 27 10 27 10 14V6" w={1.8} />
        <path d="M-14 -11L-11.5 -15H11.5L14 -11L13.7 -9H-13.7Z" fill={INK} {...line} />
      </>
    ),
    front: (
      <>
        <path d="M-14 -11H14L11.5 8Q11.2 11 8.5 11H-8.5Q-11.2 11 -11.5 8Z" fill={STEEL_DARK} {...line} />
        <path d="M-9.5 -6.5L-8 6M9.5 -6.5L8 6" stroke={INK} strokeWidth={1.6} strokeLinecap="round" opacity={0.55} />
        <path d="M-11 -8.3H11" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" opacity={0.45} />
      </>
    ),
  },

  'guide-plate': {
    back: (
      <>
        <path fillRule="evenodd" d="M-8.5 -18.5Q-7 -24.5 0 -24.5T8.5 -18.5L10 -11Q16 -9 16 -4L14 12Q13.5 16 9 16H4.5L3.6 21.5Q3 24.5 0 24.5T-3.6 21.5L-4.5 16H-9Q-13.5 16 -14 12L-16 -4Q-16 -9 -10 -11ZM0 -21.2a5.2 5.2 0 1 1 -0.1 0ZM0 18.6a2 2 0 1 1 -0.1 0ZM-9.7 -4V8.5a3.7 3.7 0 0 0 7.4 0V-4a3.7 3.7 0 0 0 -7.4 0ZM2.3 -4V8.5a3.7 3.7 0 0 0 7.4 0V-4a3.7 3.7 0 0 0 -7.4 0Z" fill={STEEL_DARK} {...line} />
        <path d="M-12.9 -4L-11.6 9M12.9 -4L11.6 9" stroke="#fff" strokeWidth={1.3} strokeLinecap="round" opacity={0.45} />
      </>
    ),
  },
  'belay-rigging-plate': {
    back: (
      <>
        <path fillRule="evenodd" d="M-14 -23C-14 -39 14 -39 14 -23Q14 -18.5 12.4 -14C11 -10 11.5 -1 18 8.5C25 14 21.5 25.5 13.5 25.8Q9.5 26 8 27.5C5 33 -5 33 -8 27.5Q-9.5 26 -13.5 25.8C-21.5 25.5 -25 14 -18 8.5C-11.5 -1 -11 -10 -12.4 -14Q-14 -18.5 -14 -23ZM0 -30.2a8.4 6.2 0 1 1 -0.1 0ZM-13 12.7a4.8 4.8 0 1 1 -0.1 0ZM0 17.7a4.8 4.8 0 1 1 -0.1 0ZM13 12.7a4.8 4.8 0 1 1 -0.1 0ZM-9.7 -8V8a3.7 3.7 0 0 0 7.4 0V-8a3.7 3.7 0 0 0 -7.4 0ZM2.3 -8V8a3.7 3.7 0 0 0 7.4 0V-8a3.7 3.7 0 0 0 -7.4 0Z" fill={AMBER} {...line} />
        <path d="M-9.5 -29Q-6.5 -32.6 -0.5 -32.7" fill="none" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" opacity={0.6} />
      </>
    ),
  },

  'hand-ascender': {
    front: (
      <>
        <path fillRule="evenodd" d="M-12 -30H2Q8 -29 9 -18L15 -10Q18 12 11 30Q4 36 -5 30Q-9 24 -5 16V-4H-12ZM0 -2V17Q4 20 7 16Q10 4 7 -4Z" fill={AMBER} {...line} />
        <path d="M-2 -25L7 -19L3 -9L-3 -12Z" fill={INK} {...line} /><Hole x={2} y={26} r={3.4} />
      </>
    ),
  },
  'chest-ascender': {
    front: <><path d="M-12 -20H2Q12 -13 12 2L11 17a8 6 0 0 1 -15 1L-6 9H-12Z" fill={AMBER} {...line} /><path d="M-3 -12L8 -4L3 6L-4 2Z" fill={INK} {...line} /><Hole x={3} y={16} r={3.6} /></>,
  },
  'rope-clamp': {
    front: (
      <>
        <path fillRule="evenodd" d="M8 -3Q15 -2 19 3.5Q22.5 9 21.2 14.2Q19.5 18.8 14.5 18.4Q10 17.8 8 13ZM15 10m4 0a4 4 0 1 1 -8 0a4 4 0 1 1 8 0Z" fill="#3a3f45" {...line} />
        <path d="M-7 -22Q-7 -25 -4 -25H2C7 -25 11 -13 11 -3V12Q11 19 3 19H-4Q-7 19 -7 15Z" fill={ORANGE} {...line} />
        <path d="M7.5 -9Q6 -18 1 -18H-1Q-4 -18 -4 -15V10Q-4 13 -1 13H4.5Q7.5 13 7.5 10Z" fill={STEEL} {...line} />
        <rect x={-4} y={-10} width={5} height={11} rx={1.5} fill={INK} />
        <circle cx={3} cy={-13.5} r={1} fill={STEEL_DARK} />
      </>
    ),
  },
  // The lever comes out of the shell, and the pull on its ring presses the rope against the back.
  // A short band, sewn together between its two eyes.
  'quickdraw-sling': {
    back: (
      <>
        <path fillRule="evenodd" d="M-6.5 -23a6.5 7 0 0 1 13 0V23a6.5 7 0 0 1 -13 0ZM0 -28A3.6 5 0 0 0 0 -18A3.6 5 0 0 0 0 -28ZM0 18A3.6 5 0 0 0 0 28A3.6 5 0 0 0 0 18Z" fill={ORANGE} {...line} />
        <path d="M-3.4 -12V12M3.4 -12V12" stroke="#fff" strokeWidth={1} opacity={0.6} />
        <path d="M-4.5 -13H4.5M-4.5 -10H4.5M-4.5 10H4.5M-4.5 13H4.5" stroke={INK} strokeWidth={1.2} />
      </>
    ),
  },
  // The rope runs through under a cam. The connector in the eye turns it, which lets the rope slip.
  'lanyard-adjuster': {
    front: (
      <>
        <path fillRule="evenodd" d="M-8 -11Q-8 -15 -4 -15H4Q8 -15 9.5 -10L18 -7.5a7.6 7.6 0 0 1 0 15L9.5 10Q8 15 4 15H-4Q-8 15 -8 11ZM20.6 0a4.6 4.6 0 1 0 -9.2 0a4.6 4.6 0 1 0 9.2 0Z" fill={AMBER} {...line} />
        <path d="M-4.5 -9Q3 -10 6 -3Q7 4 0 9H-4.5Z" fill={STEEL_DARK} {...line} /><circle cx={0.5} cy={-1} r={2} fill={INK} />
      </>
    ),
  },
  'foot-loop': {
    back: (
      <>
        <Tube d="M-2 -20L-14 14M2 -20L14 14" w={4.4} color={ORANGE} />
        <Tube d="M0 -37a5 5.6 0 0 1 4 9L1 -22H-1L-4 -28a5 5.6 0 0 1 4 -9Z" w={2.6} color={ORANGE} />
        <path d="M-4.5 -24H4.5L5.5 -14H-5.5Z" fill={ORANGE} {...line} /><path d="M-3 -21.5H3M-3.4 -17H3.4" stroke={INK} strokeWidth={1.2} />
        <path d="M-17.5 13H17.5V18Q17.5 21 14 21H-14Q-17.5 21 -17.5 18Z" fill={STEEL_DARK} {...line} />
      </>
    ),
  },
  // Cloth round the rope, closed along its length.
  'rope-protector': {
    front: (
      <>
        <path d="M-7 -33Q0 -35.5 7 -33V33Q0 35.5 -7 33Z" fill={HARNESS} {...line} />
        <path d="M2.5 -34V34" stroke={INK} strokeWidth={1.2} /><path d="M4.8 -30V31" stroke="#fff" strokeWidth={0.9} strokeDasharray="2.5 2.5" opacity={0.7} />
        <path d="M-7 -28.5Q0 -31 7 -28.5M-7 28.5Q0 31 7 28.5" fill="none" stroke={INK} strokeWidth={1.1} />
      </>
    ),
  },
  'lever-grab': {
    front: (
      <>
        <path fillRule="evenodd" d="M0 21C5 17 6 9 7 -1Q11 -4 17 -4a7 7 0 0 1 0 14Q11 11 8 18L4 24ZM21 3a4 4 0 1 0 -8 0a4 4 0 1 0 8 0Z" fill={STEEL} {...line} />
        <path d="M-5 -28C-1 -30.5 4 -29 6 -24C8 -17 7 -10 8.5 -2V20Q8.5 25 3 25H-5Q-9.5 25 -9.5 20V2C-9.5 -7 -5.5 -10 -5.5 -18Z" fill={ORANGE} {...line} />
        <path d="M0 -29C1 -19 3.5 -13 8 -7C7 -13 7.5 -19 6 -24C5 -27.5 3 -29 0 -29Z" fill={STEEL_DARK} {...line} />
        <path d="M-9.5 13.5H8.5V20Q8.5 25 3 25H-5Q-9.5 25 -9.5 20Z" fill="#3a3f45" {...line} /><circle cx={-3} cy={19.5} r={3.2} fill={STEEL} {...line} />
      </>
    ),
  },
  // On the inner side of the boot, with a strap round the ankle and one under the foot.
  'foot-ascender': {
    back: <Tube d="M4 -7C12 -13 37 -13 38 -5" w={3.4} color={HARNESS} />,
    front: (
      <>
        <Tube d="M3 14C7 31 35 31 38 -4" w={3.4} color={HARNESS} /><Tube d="M5 -2C14 5 38 3 38 -5" w={3.4} color={HARNESS} />
        <path d="M-7 12H9L11 18H-5Z" fill={STEEL} {...line} />
        <path d="M-8 -16H4Q8.5 -16 8.5 -11V13H-3L-8 4Z" fill={AMBER} {...line} />
        <path d="M-5 -11L3 -8L5 -4L4 0L-2 -3Z" fill={INK} {...line} /><circle cx={-4.5} cy={-11} r={2} fill={STEEL} {...line} />
      </>
    ),
  },
  'friction-hitch': cordHitch(TIED['friction-hitch']),

  'rescuer-standing': {
    back: (
      <>
        <Limb d="M-4 -4L-9 32L-12 66L-4 67" w={11} /><Limb d="M3 -4L10 31L10 66L19 67" w={11} />
        <Limb d="M-2 -48L-1 -8" w={20} /><Head x={2} y={-66} />
        <Limb d="M-6 -49L-9 -28L11 -17" w={8} /><Limb d="M4 -49L13 -30L30 -22" w={8} />
        <Belt d="M-11 -7H9M-10 4Q-4 9 -1 -2Q5 8 12 5" /><Ring x={7} y={-6} color={HARNESS} />
      </>
    ),
    front: <Grip x={30} y={-22} />,
  },
  'rescuer-hauling': {
    back: (
      <>
        <Limb d="M-18 -6L-2 22L-8 62L1 67" w={11} /><Limb d="M-14 -4L10 14L24 58L34 62" w={11} />
        <Limb d="M-27 -44L-16 -8" w={20} /><Head x={-28} y={-64} tilt={-10} />
        <Limb d="M-28 -46L-12 -32L22 -28" w={8} /><Limb d="M-20 -47L4 -38L38 -30" w={8} />
        <Belt d="M-26 -4L-6 -9M-23 7Q-14 10 -12 -2Q-4 5 1 1" /><Ring x={-8} y={-4} color={HARNESS} />
      </>
    ),
    front: <Grip x={38} y={-30} />,
  },
  'rescuer-hanging': {
    back: (
      <>
        <Limb d="M-4 -2L26 -8L30 28L38 32" w={11} /><Limb d="M-4 2L22 6L16 42L24 48" w={11} />
        <Limb d="M-8 -42L-3 -4" w={20} /><Head x={-5} y={-62} tilt={-8} />
        <Limb d="M-10 -44L-2 -26L14 -34" w={8} /><Limb d="M-4 -45L12 -44L16 -62" w={8} />
        <Belt d="M-13 -2L9 -6M6 3Q12 6 12 -7M-12 -20L4 -24" /><Ring x={10} y={-4} color={HARNESS} /><Ring x={10} y={-26} color={HARNESS} />
      </>
    ),
    front: <Grip x={16} y={-62} />,
  },
  stretcher: {
    back: <><path d="M-60 -10L0 -66L60 -10M-24 -11L0 -66L24 -11" fill="none" stroke={INK} strokeWidth={3} /><path d="M-60 -10L0 -66L60 -10M-24 -11L0 -66L24 -11" fill="none" stroke={AMBER} strokeWidth={1.4} /><Litter /><Ring y={-66} /></>,
  },
  'stretcher-plain': { back: <><Litter /><Ring x={40} y={-15} /></> },
  'stretcher-vertical': { back: <g transform="rotate(90)"><Litter /></g> },
  'stretcher-inclined': {
    back: (() => {
      const { master: m, headLeg: h, footLeg: f } = INCLINED, legs = `M${h.x} ${h.y}L${m.x} ${m.y}L${f.x} ${f.y}`
      return <><path d={legs} fill="none" stroke={INK} strokeWidth={3} /><path d={legs} fill="none" stroke={AMBER} strokeWidth={1.4} /><g transform={`rotate(${INCLINED.angle})`}><Litter /></g><Ring x={m.x} y={m.y} /></>
    })(),
  },
  'stretcher-tyrolean': {
    back: (
      <>
        {[-46, 46].map((x) => { const d = `M${x - 17} -10L${x} -58L${x + 17} -10`; return <g key={x} fill="none"><path d={d} stroke={INK} strokeWidth={5} /><path d={d} stroke={ORANGE} strokeWidth={2.6} /></g> })}
        <Litter />{[-46, 46].map((x) => <Ring key={x} x={x} y={-58} />)}
      </>
    ),
  },
  'stretcher-top': {
    back: (
      <>
        <path d="M-78 0C-78 -19 -68 -24.5 -54 -24.5H54C68 -24.5 78 -17 78 0C78 17 68 24.5 54 24.5H-54C-68 24.5 -78 19 -78 0Z" fill={RED} {...line} />
        <path d="M-71 0C-71 -14 -63 -19 -52 -19H52C64 -19 71 -13 71 0C71 13 64 19 52 19H-52C-63 19 -71 14 -71 0Z" fill="#e4e7ea" {...line} />
        <path d="M-40 -13Q-30 -17 -16 -14L40 -11Q58 -10 60 -4V4Q58 10 40 11L-16 14Q-30 17 -40 13Q-44 0 -40 -13Z" fill="#8f979f" {...line} />
        <circle cx={-52} r={9.5} fill="#f1d3bb" {...line} /><path d="M-50 -10.5a10.5 10.5 0 1 0 0 21Q-54 0 -50 -10.5Z" fill="#fff" {...line} />
        <path d="M-38 -21L-14 21L10 -21L34 21L56 -21M-38 21L-14 -21L10 21L34 -21L56 21" fill="none" stroke={INK} strokeWidth={4.4} strokeLinejoin="round" /><path d="M-38 -21L-14 21L10 -21L34 21L56 -21M-38 21L-14 -21L10 21L34 -21L56 21" fill="none" stroke={AMBER} strokeWidth={2.4} strokeLinejoin="round" />
        <Ring x={-76} y={0} /><Ring x={76} y={0} />
      </>
    ),
  },
  // The brake claws are at the back, where the head is.
  pulka: {
    back: (
      <>
        <Tube d="M-60 1L-100 -28" w={3.4} /><Tube d="M-100 -28L-113 -37.5Q-119 -38 -119 -33Q-118 -28 -112 -27L-104 -26" w={2.8} />
        <Tube d="M64 1L102 -14" w={3.4} /><Tube d="M102 -14L114 -19Q119.5 -18 119 -13Q117 -9 112 -9L104 -10" w={2.8} />
        <Pulka /><path d="M-58 1L-68 12L-76 19L-73 9Z" fill={INK} {...line} /><circle cx={-59} cy={1} r={3} fill={STEEL_DARK} {...line} />
        <Ring x={-68} y={-4} /><Ring x={74} y={1} />
      </>
    ),
  },
  'pulka-drawbar': { back: <><Tube d="M58 1L92 10H121" w={3.8} /><Pulka /><circle cx={59} cy={1} r={3} fill={STEEL_DARK} {...line} /><Ring x={-68} y={-4} /><Ring x={126} y={10} /></> },
  sled: {
    back: (
      <>
        <Tube d="M-66 -4L-100 -17" w={3.6} /><Tube d="M66 -4L100 -17" w={3.6} />
        <path d="M-50 -6Q-46 -17 -30 -16L30 -15Q50 -15 56 -4Z" fill="#8f979f" {...line} />
        <circle cx={-54} cy={-11} r={8} fill="#f1d3bb" {...line} /><path d="M-52 -20a9 9 0 1 0 -5 17Q-59 -12 -52 -20Z" fill="#fff" {...line} />
        <path d="M-73 -7H73L64 11Q61 16 54 16H-54Q-61 16 -64 11Z" fill={STEEL} {...line} /><path d="M-66 7H66" stroke={STEEL_DARK} strokeWidth={1.6} />
        {[-28, 2, 32].map((x) => <path key={x} d={`M${x} -16V-7`} stroke={ORANGE} strokeWidth={4.5} />)}
        <Ring x={-73} y={3} /><Ring x={73} y={3} />
      </>
    ),
  },
  'rescue-bag': {
    back: (
      <>
        {['M0 -62L-40 -8', 'M0 -62L2 -8', 'M0 -62L44 -6'].map((d) => <g key={d}><path d={d} stroke={INK} strokeWidth={5} /><path d={d} stroke={HARNESS} strokeWidth={2.6} /></g>)}
        <Head x={-59} y={-1} tilt={-90} />
        <path d="M-46 -13Q-20 -18 8 -15L50 -11Q64 -9 65 2Q65 14 50 15H-44Q-54 14 -54 1Q-54 -11 -46 -13Z" fill={ORANGE} {...line} />
        <path d="M-40 -14Q-34 0 -40 15M2 -15Q8 0 2 15M44 -12Q49 1 44 15" fill="none" stroke={HARNESS} strokeWidth={3.4} /><path d="M-50 5H62" stroke={INK} strokeWidth={1} strokeDasharray="3 2.5" />
        <Ring y={-62} />
      </>
    ),
  },
  // A cloth round the hips, whose three corners meet in front of the chest.
  'patient-triangle': {
    back: (
      <>
        <Limb d="M-4 2L23 -2L25 28L33 32" w={11} /><Limb d="M-4 -2L26 -7L31 23L38 26" w={11} />
        <Limb d="M-8 -42L-3 -4" w={20} /><Head x={-3} y={-61} tilt={8} />
        <path d="M-19 -31L-15 3Q-11 10 1 9L13 3L15 -33L9 -37Z" fill={ORANGE} {...line} /><path d="M-18 -26L13 -34M-14 5L13 -34" fill="none" stroke={INK} strokeWidth={1.1} />
        <Limb d="M-9 -43L-6 -24L14 -12" w={8} /><Ring x={13} y={-34} />
      </>
    ),
  },
  'patient-sling': {
    back: (
      <>
        <Tube d="M-11 -38L0 -91L11 -38" w={3.6} color={ORANGE} />
        <Limb d="M-4 -4L-7 32L-9 64L-2 68" w={11} /><Limb d="M4 -4L6 32L7 64L15 67" w={11} />
        <Limb d="M0 -44V-8" w={20} /><Head x={0} y={-62} tilt={6} />
        <Tube d="M-11 -36Q0 -29 11 -36" w={4.6} color={ORANGE} />
        <Limb d="M-10 -45L-14 -24L-12 -2" w={8} /><Limb d="M10 -45L15 -24L16 -2" w={8} /><Ring x={0} y={-96} />
      </>
    ),
  },
  'person-sitting': {
    back: (
      <>
        <Limb d="M-12 4L18 3L42 9" w={11} /><Limb d="M-12 2L16 -18L28 8L38 9" w={11} />
        <Limb d="M-14 -38L-12 -2" w={20} /><Head x={-13} y={-58} />
        <Limb d="M-16 -40L-6 -20L14 -14" w={8} /><Belt d="M-22 -4L-3 -5M-15 7Q-6 4 -4 -4" /><Ring x={-3} y={-4} color={HARNESS} />
      </>
    ),
  },
  'person-lying': {
    back: (
      <>
        <Limb d="M4 5L40 6L74 8" w={11} /><Limb d="M4 3L32 -13L50 9L60 9" w={11} />
        <Limb d="M-30 2L4 4" w={20} /><Head x={-48} y={0} tilt={-90} />
        <Limb d="M-30 -4L-14 6L2 -8" w={8} /><Belt d="M7 -6V13" /><Ring x={7} y={-4} color={HARNESS} />
      </>
    ),
  },
  'person-crawling': {
    back: (
      <>
        <Limb d="M-28 -16L-4 8L-32 16" w={11} /><Limb d="M10 -22L32 -4L36 15L45 16" w={8} />
        <Limb d="M-30 -14L-28 14L-56 17" w={11} /><Limb d="M-28 -18L8 -24" w={20} />
        <Head x={29} y={-32} tilt={18} /><Limb d="M8 -20L14 0L10 16L20 17" w={8} />
        <Belt d="M-18 -30L-20 -10M-36 -8L-20 -10" /><Ring x={-20} y={-10} color={HARNESS} />
      </>
    ),
  },
  spineboard: {
    back: (
      <>
        <path d="M-66 -13Q-76 -12 -78 -4V4Q-76 12 -66 13L-40 18H40L70 11Q78 9 78 0Q78 -9 70 -11L40 -18H-40Z" fill={AMBER} {...line} />
        {[-56, -30, -4, 22, 48].flatMap((x) => [-1, 1].map((s) => <rect key={`${x} ${s}`} x={x - 6} y={s * (Math.abs(x) > 40 ? 8.5 : 12.5) - 1.8} width={12} height={3.6} rx={1.8} fill="#fff" {...line} strokeWidth={1.2} />))}
        <path d="M-46 0H60" stroke={INK} strokeWidth={1} opacity={0.5} />
      </>
    ),
  },
  // Two halves, which come apart along the middle.
  'scoop-stretcher': {
    back: (
      <>
        <Tube d="M-70 -14Q-77 -13 -77 -5V5Q-77 13 -70 14H66Q77 12 77 5V-5Q77 -12 66 -14Z" w={3} />
        {[-1, 1].map((s) => <path key={s} d={`M-60 ${s * 13}L-54 ${s * 2.5}H52L60 ${s * 11}V${s * 14}H-60Z`} fill={STEEL} {...line} />)}
        {[-36, -8, 20].flatMap((x) => [-1, 1].map((s) => <rect key={`${x} ${s}`} x={x - 8} y={s * 8.4 - 2} width={16} height={4} rx={2} fill="#fff" {...line} strokeWidth={1.2} />))}
        <circle cx={-77} r={3.4} fill={RED} {...line} /><circle cx={77} r={3.4} fill={RED} {...line} />
      </>
    ),
  },
  'vacuum-mattress': {
    back: (
      <>
        <path d="M-66 -22H66Q78 -22 78 -10V10Q78 22 66 22H-66Q-78 22 -78 10V-10Q-78 -22 -66 -22Z" fill={HARNESS} {...line} />
        <path d="M-52 -21V21M-26 -21V21M0 -21V21M26 -21V21M52 -21V21" stroke="#fff" strokeWidth={1.2} strokeDasharray="3 3" opacity={0.6} />
        {[-39, -13, 13, 39].map((x) => <path key={x} d={`M${x} -22V22`} stroke={ORANGE} strokeWidth={4} />)}
        <circle cx={66} cy={-13} r={3.6} fill={INK} /><circle cx={66} cy={-13} r={1.5} fill={STEEL} />
      </>
    ),
  },
  load: {
    back: <><path d="M-12 -12H12L20 20H-20Z" fill="#59616a" {...line} /><circle cy={-21} r={6} fill="#fff" {...line} strokeWidth={3} /></>,
  },
  bag: {
    back: <><path d="M-8 -20C-9 -44 9 -44 8 -20" fill="none" {...line} strokeWidth={2.4} /><path d="M-13 -20H13V24Q0 31 -13 24Z" fill={RED} {...line} /><path d="M-13 -12H13M-13 16Q0 22 13 16" fill="none" stroke="#8d1216" strokeWidth={2.4} /></>,
  },

  // A butterfly coil: the fold of the bundle above the turns round its neck, the loops of both sides below them, and a
  // bight through the fold to hang it by. The rope goes on from the last turn.
  'rope-coil': {
    back: (
      <>
        <path d="M16.6 -29L17.4 -23.2" stroke={INK} strokeWidth={1.4} />
        <Runs runs={[
          run('M-3 -26C-9 -46 -6 -57 0 -57S9 -46 3 -26'),
          ...([[12.5, 5.5, 50], [7, 4, 57]] as const).flatMap(([out, half, low], n) => [wing(-1, out, half, low - n), wing(1, out, half, low + 2 - n)]),
        ]} />
      </>
    ),
    front: (
      <Runs runs={[
        run('M-8.5 -26C-9.5 -37 -4 -39 0 -39S9.5 -37 8.5 -26'), run('M-4.5 -26C-5 -33 -3 -34.5 0 -34.5S5 -33 4.5 -26'),
        run('M-7 -15.9Q-10.5 -13.9 -6 -12.5Q0 -10.5 6 -12.5Q10.5 -13.9 7 -15.9'), run('M-7 -20.4Q-10.5 -18.4 -6 -17Q0 -15 6 -17Q10.5 -18.4 7 -20.4'), run('M-7 -24.9Q-10.5 -22.9 -6 -21.5Q0 -19.5 6 -21.5Q10.5 -22.9 7 -24.9'), run('M-7 -29.4Q-10.5 -27.4 -6 -26Q2 -23.5 16.6 -26'),
      ]} />
    ),
  },
  'rope-coil-ground': {
    back: <Runs runs={[ring(0, 7, 38, 11), ring(-2, 4, 36, 11), ring(2, 1, 37, 11), ring(-1, -2, 34, 10.5), ring(1, -5, 35, 10.5), run('M-31 -10C-31 -4 -16 1 2 0C24 -1 28 -11 43 -17')]} />,
  },

  hand: {
    front: (
      <>
        <path d="M-13 -8Q-13 -12 -8 -12H7Q13 -12 13 -6V4Q13 12 5 12H-6Q-13 12 -13 5Z" fill="#f1d3bb" {...line} />
        <path d="M-13 -5.5H4M-13 0.5H4M-12.5 6.5H3M4 -9Q8 0 3 9" fill="none" {...line} strokeWidth={1.2} />
      </>
    ),
  },
  rock: { back: <><path d="M-15 4L-11 -8L-1 -12L10 -8L15 3L8 12L-8 11Z" fill="#a39a90" {...line} /><path d="M-11 -8L-2 -2L10 -8M-2 -2L0 11" fill="none" stroke="#6f675f" strokeWidth={1.2} /></> },
  drill: {
    back: (
      <>
        <path d="M-60 0L-56 -2H-24V2H-56Z" fill={STEEL} {...line} />
        {[-50, -43, -36, -29].map((x) => <path key={x} d={`M${x} 2L${x + 4} -2`} {...line} strokeWidth={1} />)}
        <path d="M-24 -5H-14V5H-24Z" fill={STEEL_DARK} {...line} />
        <path d="M-14 -13H26Q36 -13 36 -3V5Q36 11 28 11H27L33 30H17L12 11H-14Z" fill={HARNESS} {...line} />
        <path d="M10 30H38V44H10Z" fill={INK} {...line} /><path d="M11 13L6 15L10 22L14 21Z" fill={RED} {...line} />
        <path d="M-9 11H-2V32Q-5.5 36 -9 32Z" fill={INK} {...line} />
      </>
    ),
  },
  hammer: {
    back: (
      <>
        <path d="M-3 -18H4L5 34Q1 39 -4 34Z" fill="#9a7a5a" {...line} /><path d="M-3.4 14H4.6L5 34Q1 39 -4 34Z" fill={INK} {...line} />
        <path d="M-18 -31H-8L-5 -29H8Q17 -29 22 -19Q13 -23 7 -19H-5L-8 -16H-18Z" fill={STEEL_DARK} {...line} />
      </>
    ),
  },
  wedge: { back: <><path d="M-9 -20H9L2 24H-2Z" fill={STEEL} {...line} /><path d="M-10.5 -24H10.5V-18H-10.5Z" fill={STEEL_DARK} {...line} /><path d="M2 -18L0.4 20" stroke={STEEL_DARK} strokeWidth={1.4} /></> },
  // A grip with a guard for the hand, a head to hit, and a thread that holds the anchor.
  'bolt-setter': {
    back: (
      <>
        <path d="M-44 -4.5H-30V4.5H-44Z" fill={STEEL} {...line} /><path d="M-40 -4.5V4.5M-36.5 -4.5V4.5M-33 -4.5V4.5" stroke={STEEL_DARK} strokeWidth={1.2} />
        <path d="M-30 -6H-22V6H-30Z" fill={STEEL_DARK} {...line} /><path d="M-22 -10Q-18 -11 -17 -7H26Q28 -10 31 -10V10Q28 10 26 7H-17Q-18 11 -22 10Z" fill={RED} {...line} />
        <path d="M31 -6H40Q44 -6 44 -2V2Q44 6 40 6H31Z" fill={STEEL} {...line} />
      </>
    ),
  },
  helicopter: {
    back: (
      <>
        <path d="M-30 -30L-122 -33L-136 -52H-146L-138 -24L-36 6Z" fill={RED} {...line} />
        <circle cx={-134} cy={-33} r={12} fill="#fff" {...line} /><path d="M-142 -41L-126 -25M-126 -41L-142 -25" {...line} strokeWidth={2} />
        <path d="M-44 -18Q-30 -36 10 -36H48Q84 -34 104 -4Q110 8 98 16Q88 22 60 22H-14Q-34 20 -48 -8Z" fill={RED} {...line} />
        <path d="M58 -28Q80 -24 97 -3H62Q57 -3 57 -9Z" fill="#cfe6f5" {...line} /><path d="M6 -14H44V14H6Z" fill="#cfe6f5" {...line} /><path d="M25 -14V14" {...line} />
        <path d="M-40 4Q-10 12 104 8" fill="none" stroke="#fff" strokeWidth={3} opacity={0.8} />
        <path d="M-6 -36L0 -46H24L32 -36Z" fill={STEEL_DARK} {...line} /><path d="M12 -46V-53" {...line} strokeWidth={4} />
        <path d="M-92 -54Q12 -57 110 -54Q12 -50 -92 -54Z" fill={INK} {...line} />
        <path d="M-2 22L-8 40M58 22L64 40" {...line} strokeWidth={3} /><path d="M-32 42H78Q86 42 90 36" fill="none" {...line} strokeWidth={3.6} />
        <path d="M0 22V32" {...line} strokeWidth={3} /><Ring x={0} y={38} />
        <path d="M14 -32H30V-26H14Z" fill={STEEL_DARK} {...line} /><Ring x={22} y={-22} />
      </>
    ),
  },
  'landing-site': { back: <><circle r={18} fill="#fff" stroke={INK} strokeWidth={2.6} /><path d="M-7 -10V10M7 -10V10M-7 0H7" fill="none" stroke={INK} strokeWidth={4} /></> },
  telephone: {
    back: (
      <>
        <path d="M-13 -10H13L16 18Q16 20 14 20H-14Q-16 20 -16 18Z" fill={AMBER} {...line} />
        <path d="M-16 -13Q-16 -23 0 -23Q16 -23 16 -13Q16 -9 12 -9H9Q6 -9 6 -14H-6Q-6 -9 -9 -9H-12Q-16 -9 -16 -13Z" fill={INK} {...line} />
        <circle cy={5} r={7.5} fill="#fff" {...line} /><path d="M0 5L4 1M0 5H-3" {...line} />
      </>
    ),
  },
  'cable-reel': {
    back: (
      <>
        <path d="M-14 22L0 -4L14 22M-18 22H18" fill="none" {...line} strokeWidth={3.4} />
        <circle r={19} fill={STEEL} {...line} /><circle r={14} fill={INK} /><path d="M-13 0a13 13 0 0 1 26 0M-10 0a10 10 0 0 0 20 0M-7 0a7 7 0 0 1 14 0" fill="none" stroke={ORANGE} strokeWidth={1.6} />
        <circle r={5} fill={STEEL} {...line} /><path d="M0 0L9 -21" {...line} strokeWidth={3} /><circle cx={10} cy={-24} r={3.4} fill={RED} {...line} />
      </>
    ),
  },
  'heated-shelter': {
    back: (
      <>
        <path d="M-44 24L-34 -28Q0 -44 34 -28L44 24Z" fill={AMBER} {...line} /><path d="M-15 24V-10Q0 -20 15 -10V24Z" fill="#fff" {...line} />
        <path d="M-44 24L-34 -28L-15 -10M44 24L34 -28L15 -10" fill="none" stroke={INK} strokeWidth={1} />
        <path d="M-7 18Q-11 12 -7 7T-7 -4M0 18Q-4 12 0 7T0 -4M7 18Q3 12 7 7T7 -4" fill="none" stroke={RED} strokeWidth={2.2} strokeLinecap="round" />
      </>
    ),
  },
  'radio-node': { front: <><circle r={11} fill="#fff" stroke={HARNESS} strokeWidth={2.4} /><rect x={-5} y={-5} width={10} height={10} rx={2} fill={HARNESS} /><circle r={1.8} fill="#fff" /></> },

  failure: { front: <path d="M0 -17L5 -8L14 -14L13 -5L23 -4L15 2L21 10L11 8L8 17L1 9L-7 16L-9 8L-20 11L-14 2L-23 -3L-13 -5L-15 -14L-5 -8Z" fill={RED} {...line} /> },
  dot: { front: <circle r={4.5} fill={INK} /> },
  shortened: { front: <><path d="M-5 8L1 -8H5L-1 8Z" fill="#fff" /><path d="M-5 9L1 -9M-1 9L5 -9" stroke={INK} strokeWidth={1.6} strokeLinecap="round" /></> },
  'badge-anchor': disc('#6c747c', <g fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round"><path d="M-7 -7L0 0L7 -7M0 -8V0" /><circle cy={4} r={3.4} /></g>),
  'badge-load': disc('#6c747c', <><path d="M-4 -2H4L7 7H-7Z" fill="#fff" /><circle cy={-4.5} r={2.6} fill="none" stroke="#fff" strokeWidth={1.8} /></>),
  'badge-rescuer': disc('#6c747c', <><path d="M2 -11V11" stroke="#fff" strokeWidth={2} /><rect x={-6} y={-5} width={12} height={10} rx={3} fill="#fff" /><path d="M-6 -1.5H2M-6 2H2" stroke="#6c747c" strokeWidth={1} /></>),
  'radio-reach': { back: <circle r={49} fill="#2196d3" fillOpacity={0.12} stroke={HARNESS} strokeWidth={1.2} strokeDasharray="4 3" /> },

  number: disc('#6c747c', null),
  correct: disc('#3c9a45', <path d="M-6 0L-1.5 5L6.5 -5" fill="none" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />),
  avoid: { front: <path d="M-9 -9L9 9M9 -9L-9 9" stroke={RED} strokeWidth={6.5} strokeLinecap="round" /> },
  caution: { front: <><path d="M0 -12L13 11H-13Z" fill={AMBER} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" /><path d="M0 -4V3" stroke={INK} strokeWidth={2.8} strokeLinecap="round" /><circle cy={7.2} r={1.6} fill={INK} /></> },
}
/** A tied-off bobbin is the same one: only its rope runs on. */
for (const kind of ['bobbin', 'bobbin-braking']) ART[`${kind}-tied`] = ART[kind]
