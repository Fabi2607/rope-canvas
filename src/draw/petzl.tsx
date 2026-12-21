import { PETZL_CARABINERS } from '../model/petzl'
import { PETZL_PULLEYS, type PulleyLook } from '../model/petzl-pulleys'
import { PETZL_ROPE_GRABS, type GrabLook } from '../model/petzl-rope-grabs'
import { CarabinerArt, type Looks } from './carabiners'
import type { Art } from './symbols'

/*
 * Our own drawings of real products: proportions, colours and working parts, simplified.
 * No logos, engravings or markings. Coordinates match model/petzl.ts.
 */
const INK = '#22262b'
const BLACK = '#33383e'
const SILVER = '#c9ced3'
const SILVER_DARK = '#969da4'
const GOLD = '#f2a51d'
const line = { stroke: INK, strokeWidth: 1.3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const edge = { fill: 'none', strokeWidth: 1, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const Pin = ({ x, y, r = 2.6 }: { x: number; y: number; r?: number }) => (
  <g><circle cx={x} cy={y} r={r} fill={SILVER} {...line} strokeWidth={1} /><path d={`M${x - r * 0.5} ${y - r * 0.4}a${r * 0.7} ${r * 0.7} 0 0 1 ${r} 0`} stroke="#fff" {...edge} strokeWidth={0.7} /></g>
)
const Nut = ({ x, y }: { x: number; y: number }) => <g><path d={`M${x} ${y - 3.2}l2.8 1.6v3.2l-2.8 1.6l-2.8 -1.6v-3.2Z`} fill={SILVER} {...line} strokeWidth={1} /><circle cx={x} cy={y} r={1.3} fill={SILVER_DARK} /></g>
const Wheel = ({ x, y, r }: { x: number; y: number; r: number }) => <g><circle cx={x} cy={y} r={r} fill={SILVER} {...line} /><circle cx={x} cy={y} r={r - 2} stroke={SILVER_DARK} {...edge} /></g>

const Gate = () => (
  <g>
    <path d="M-1 17Q2 13 6 15L8 18L7.5 30Q2 32 -3 30Q-3 21 -1 17Z" fill={BLACK} {...line} />
    {[19, 21.5, 24, 26.5].map((y) => <path key={y} d={`M5.5 ${y}H7.5`} stroke="#6d747b" strokeWidth={0.8} />)}
    <Pin x={4} y={17.5} r={1.6} />
    <path d="M-1 31Q-2 37 1 37.5Q5 37 4 32.5L2 31Z" fill="#fff" {...line} strokeWidth={1} />
  </g>
)

const NestBody = () => (
  <>
    {/* Hauling loop at the head */}
    <path d="M-72 -17Q-90 -15 -90 0Q-90 15 -72 17" fill="none" stroke={BLACK} strokeWidth={3.6} strokeLinecap="round" />
    <circle cx={-92} cy={0} r={4} fill="none" stroke={INK} strokeWidth={3.4} /><circle cx={-92} cy={0} r={4} fill="none" stroke={SILVER} strokeWidth={1.8} />
    {/* Carrying handles */}
    {[-58, 2, 56].flatMap((x) => [-1, 1].map((s) => <path key={`${x}${s}`} d={`M${x - 8} ${17 * s}q8 ${9 * s} 16 0`} fill="none" stroke={INK} strokeWidth={3.2} />))}
    {[-58, 2, 56].flatMap((x) => [-1, 1].map((s) => <path key={`${x}${s}w`} d={`M${x - 8} ${17 * s}q8 ${9 * s} 16 0`} fill="none" stroke="#f4f4f2" strokeWidth={1.8} />))}
    <path d="M78 -8q9 8 0 16" fill="none" stroke={INK} strokeWidth={3.2} /><path d="M78 -8q9 8 0 16" fill="none" stroke="#f4f4f2" strokeWidth={1.8} />
    {/* Bag and hood */}
    <path d="M-76 -14L-66 -18H74Q79 -18 79 -13V13Q79 18 74 18H-66L-76 14Z" fill="#e0261f" {...line} />
    <path d="M-76 -14L-66 -18H-46Q-42 0 -46 18H-66L-76 14Z" fill="#c61d18" {...line} />
    <path d="M-72 -6L-62 0L-72 6M-50 -15Q-58 0 -50 15" stroke="#8d1216" {...edge} />
    <ellipse cx={-54} cy={0} rx={6} ry={8} fill="#f1d3bb" {...line} /><path d="M-56 -8.5Q-66 -8 -66 0Q-66 8 -56 8.5Q-60 0 -56 -8.5Z" fill="#fff" {...line} />
    {/* Yellow harness at the shoulder */}
    <path d="M-44 -13L-34 -8M-44 13L-34 8" stroke={INK} strokeWidth={4.6} /><path d="M-44 -13L-34 -8M-44 13L-34 8" stroke="#f5cf2c" strokeWidth={2.6} />
    {/* Closing straps with buckles */}
    {[-32, -4, 30, 60].map((x) => <g key={x}><path d={`M${x} -20V20`} stroke={BLACK} strokeWidth={3} /><rect x={x - 2.6} y={-3} width={5.2} height={5} rx={1} fill={SILVER} {...line} strokeWidth={0.9} /></g>)}
    {/* Side attachment straps */}
    <path d="M36 -18L16 -5M36 18L16 5" stroke={BLACK} strokeWidth={3.2} strokeLinecap="round" />
    {[-4, 4].map((y) => <circle key={y} cx={13} cy={y} r={2.8} fill="none" stroke={SILVER_DARK} strokeWidth={1.8} />)}
  </>
)
const Bridle = () => <><path d="M-58 -18L0 -82L58 -18M-16 -18L0 -82L16 -18" fill="none" stroke={INK} strokeWidth={3.4} /><path d="M-58 -18L0 -82L58 -18M-16 -18L0 -82L16 -18" fill="none" stroke="#f5cf2c" strokeWidth={1.7} /><circle cy={-82} r={4.4} fill="#fff" {...line} /></>

const SCREW = { gate: 'screw', barrel: '#e6e9ec', sleeve: SILVER, grip: '#7b828a' } as const
const TRIACT = { gate: 'twist', barrel: '#e6e9ec', sleeve: '#f28a1e', grip: '#b55f0c' } as const
const GREY = { body: '#9ba1a7', groove: '#747b82' }, DARK = { body: '#666c73', groove: '#454a50' }, GILT = { body: '#f3b01c', groove: '#c9820f' }, ZINC = { body: '#cccab8', groove: '#a5a38f' }
const CARABINER_LOOKS: Record<string, Looks> = {
  ok: { ...GREY, ...SCREW }, oxan: { ...ZINC, ...SCREW }, amd: { ...GREY, ...SCREW }, smd: { ...GILT, ...SCREW }, vulcan: { ...ZINC, ...SCREW }, william: { ...DARK, ...SCREW }, attache: { ...GILT, ...SCREW },
  spirit: { body: '#b3b8bd', groove: '#878e95', gate: 'snap', barrel: '#4a4f55' }, djinn: { ...DARK, gate: 'snap', barrel: SILVER },
  'freino-z': { body: '#464b51', groove: '#2d3136', ...TRIACT },
}
const carabinerArt = PETZL_CARABINERS.map(({ id, shape }): [string, Art] => {
  const name = id.replace(/^petzl-|-(screw|triact)$/g, ''), steel = name === 'oxan' || name === 'vulcan'
  const looks = { ...CARABINER_LOOKS[name], ...(id.endsWith('-triact') && { ...TRIACT, ...(steel && { sleeve: SILVER, grip: '#7b828a' }) }) }
  return [id, { back: <CarabinerArt shape={shape} looks={looks} /> }]
})

const TONES: Record<PulleyLook['tone'], [fill: string, shade: string]> = {
  yellow: ['#f6b81c', '#c98b06'], orange: ['#f39a1e', '#c06d0b'], red: ['#d2232f', '#9c1520'], grey: ['#aeb3b8', '#80878e'],
}
/** A pulley from its measured outlines: black parts and the sheave behind the rope, the side plate in front. */
function pulleyArt({ tone, back, front, frontDark, metal, wheels, pins }: PulleyLook, double: boolean): Art {
  const [fill, shade] = TONES[tone]
  const pin = ([x, y, r]: [number, number, number], i: number) => <Pin key={i} x={x} y={y} r={r} />
  return {
    back: (
      <>
        {back.map((d, i) => <path key={i} d={d} fillRule="evenodd" fill={BLACK} {...line} strokeWidth={1} />)}
        {wheels.map((w, i) => <g key={i}><Wheel x={w.x} y={w.y} r={w.r} />{double && <circle cx={w.x} cy={w.y} r={w.r * 0.6} fill="none" stroke={SILVER_DARK} strokeWidth={1} />}</g>)}
      </>
    ),
    front: (
      <>
        {front.map((d, i) => <path key={i} d={d} fillRule="evenodd" fill={fill} {...line} strokeWidth={1} />)}
        {front.map((d, i) => <path key={`e${i}`} d={d} fillRule="evenodd" fill="none" stroke={shade} strokeWidth={0.6} transform="translate(0.5 0.6)" opacity={0.5} />)}
        {frontDark.map((d, i) => <path key={`d${i}`} d={d} fillRule="evenodd" fill={BLACK} {...line} strokeWidth={1} />)}
        {metal.map((d, i) => <path key={`m${i}`} d={d} fillRule="evenodd" fill={SILVER} {...line} strokeWidth={0.8} />)}
        {pins.map(pin)}
      </>
    ),
  }
}

/** A rope grab from its traced outline, all over the rope: the body in its colour, then black parts and bare metal. */
function grabArt({ tone, body, parts }: GrabLook): Art {
  const [fill, shade] = TONES[tone]
  const colour = { dark: BLACK, metal: SILVER, tone: fill }
  return {
    front: (
      <>
        <path d={body} fillRule="evenodd" fill={fill} {...line} strokeWidth={1} />
        <path d={body} fillRule="evenodd" fill="none" stroke={shade} strokeWidth={0.6} transform="translate(0.5 0.6)" opacity={0.5} />
        {parts.map(([c, d], i) => <path key={i} d={d} fillRule="evenodd" fill={colour[c]} {...line} strokeWidth={0.8} />)}
      </>
    ),
  }
}

export const PETZL_ART: Record<string, Art> = {
  ...Object.fromEntries(PETZL_PULLEYS.map((p) => [p.id, pulleyArt(p.look, p.kind === 'pulley-double')])),
  ...Object.fromEntries(PETZL_ROPE_GRABS.map((p) => [p.id, grabArt(p.look)])),
  ...Object.fromEntries(carabinerArt),
  'petzl-stop': {
    back: (
      <>
        <path d="M-12 -43L4 -42L9 -32V32L2 41L-5 36L-9 -30Z" fill={BLACK} {...line} />
        <Wheel x={1} y={-21} r={7.5} /><Wheel x={1} y={-2} r={7.5} />
      </>
    ),
    front: (
      <>
        {/* Handle with the braking cam */}
        <path d="M-12 -37L-15 -35L-25 4Q-25 15 -18.5 18.5L-9 16L-17 10L-16 2L-10 -33Z" fill={BLACK} {...line} />
        <path d="M-13 -24L-20 4" stroke="#6d747b" {...edge} />
        <path d="M-9 -7Q-5 -8 -5 -3L-6 12Q-9 19 -15 17.5Q-20 14 -19 8L-12 3Z" fill={SILVER_DARK} {...line} /><circle cx={-12} cy={10} r={1.4} fill={BLACK} />
        <path d="M-8 -42H2L6 -32V-26Q8.5 -21 6 -15L7 11L6.5 33Q4 42 -2 42Q-9 41 -8.5 34L-7 18L-4.5 -15L-5.5 -29L-8 -35Z" fill="#3b3fa4" {...line} />
        <path d="M-5 -39H1L4 -32M-3 -12L-5 16" stroke="#7b7fd6" {...edge} />
        <Pin x={-7} y={-39} r={2.4} /><Pin x={1} y={-21} r={3.2} /><Pin x={1} y={-2} r={3.2} /><Gate />
      </>
    ),
  },
  'petzl-simple': {
    back: <><path d="M-2 -42H4L10 -33V32L3 41H-5Z" fill={BLACK} {...line} /><Wheel x={2} y={-23} r={8.5} /><Wheel x={2} y={0} r={8.5} /></>,
    front: (
      <>
        <path d="M-9 -38Q-9 -42 -5 -42H2L7 -33L8 -23L7 -12L7.5 14L7 34Q4 42 -2 42Q-9 41 -8.5 33Q-9 18 -6 8L-6 -30L-9 -34Z" fill="#c2343c" {...line} />
        <path d="M-5 -39.5H1L5 -32M-4 -14L-5 14" stroke="#e88389" {...edge} />
        <Pin x={-8} y={-38} r={2.2} /><Nut x={0} y={-23} /><Nut x={0} y={0} /><Gate />
      </>
    ),
  },
  'petzl-id-s': {
    front: (
      // Drawn with the attachment hole down, as on the product, then turned to hang from it.
      <g transform="rotate(180)">
        <path d="M13 -19Q23 -8 24 13L20 36L12 55Q7 57 3 55L10 30L4 34L2 -10Z" fill={BLACK} {...line} />
        {[34, 39, 44, 49].map((y) => <path key={y} d={`M${17.5 - (y - 34) * 0.4} ${y}l-6 -1.5`} stroke="#6d747b" {...edge} />)}
        <path d="M-11 4Q-14 -22 3 -23Q14 -21 14 -8Q14 2 9 8L5 26Q6 37 0 38Q-8 38 -9 30L-10 18Z" fill={GOLD} {...line} />
        <path d="M-11.5 4Q-15 -22 3 -23.5Q8 -23 11 -20Q-9 -22 -7.5 3Z" fill={SILVER_DARK} {...line} />
        <path d="M-8 12Q-2 8 5 11M6 -10Q9 -4 5 3" stroke="#b97a0c" {...edge} />
        <path d="M-2 14Q2 11 6 14L5.5 28L-1 28.5L-5 23Z" fill={BLACK} {...line} />{[18, 20.5, 23, 25.5].map((y) => <path key={y} d={`M3.5 ${y}h2`} stroke="#6d747b" strokeWidth={0.8} />)}
        <path d="M-3 29Q-4 34 0 34.5Q4 34 3 29.5Z" fill="#fff" {...line} strokeWidth={1} />
        <Pin x={-1.5} y={-4.5} r={3} /><Pin x={8.5} y={-15} r={2.2} /><Pin x={2.5} y={5} r={2} /><Pin x={3} y={15.5} r={1.5} />
      </g>
    ),
  },
  'petzl-maestro-s': {
    front: (
      <>
        <path d="M-14 -42L-9 -45H0L-1 -40L-9 -34L-24 -2L-25 14L-21 20L-27 17Q-32 4 -25 -24Z" fill={BLACK} {...line} />
        <path d="M-20 21L-6 35Q-3 37 0 35L6 24L14 18Z" fill={BLACK} {...line} /><path d="M-7 25H2L-1 32H-5Z" fill="#fff" {...line} strokeWidth={1} />
        <path d="M-9 -31Q-5 -37 1 -37Q7 -37 10 -31L20 -13L25.5 4V11L12 20L-12 25Q-20 23 -25 12Q-26 4 -15 -20Z" fill={GOLD} {...line} />
        <path d="M-5 -34H3M22 -2L23 9L11 17" stroke="#ffd27a" {...edge} />
        <circle cy={-27} r={5} fill="#fff" {...line} />
        {['M4 -9L11 -15', 'M9.5 -4L16 -10', 'M14 1L19 -4'].map((d) => <g key={d}><path d={d} stroke={INK} strokeWidth={4.4} strokeLinecap="round" /><path d={d} stroke={SILVER_DARK} strokeWidth={1.8} strokeLinecap="round" /></g>)}
        <path d="M-14 -22Q-10 -25 -6 -22L5 -18L1 -13L-8 -6L-17 4L-23 3Z" fill={SILVER} {...line} /><path d="M-11 -18L-1 -15L-9 -8Z" fill={SILVER_DARK} />
        <path d="M-7 -5L0 0" stroke={INK} strokeWidth={4} /><Pin x={0} y={0} r={3.6} /><Pin x={-20} y={13} r={2.8} />
      </>
    ),
  },
  'petzl-croll-s': {
    front: (
      <>
        <path fillRule="evenodd" d="M-9 -21Q0 -25 10 -23Q13 -22 12.5 -16L12 5L12.5 18Q11 25 5 25Q-3 23 -5.5 13V5L-9 -1L-16 -5L-11.5 -19ZM0 -21.5Q-3 -18 0 -15L9 -13.5Q11 -17 9 -21ZM6 8.5A5.6 5.6 0 1 0 6.1 8.5Z" fill={GOLD} {...line} />
        <path d="M-9 -19L-13 -6" stroke="#ffd27a" {...edge} />
        <path d="M-4 -13L3 -11L3 -5L-2 -1L-5 -7Z" fill={SILVER} {...line} />
        <path d="M10 -12L4 -9Q2 -7 2.5 3Q3 6 10 8" fill="none" stroke={INK} strokeWidth={2.8} /><path d="M10 -12L4 -9Q2 -7 2.5 3Q3 6 10 8" fill="none" stroke={SILVER} strokeWidth={1.4} />
        <path d="M-8 -6Q-4 -7 -2 -3L3 1Q4 6 0 8L-8 7Q-13 3 -11 -1Z" fill={BLACK} {...line} /><path d="M-8 0Q-7 4 -1 5" stroke="#6d747b" {...edge} />
        <Pin x={-7} y={-12} r={1.9} /><Pin x={7} y={-6} r={1.4} /><Pin x={7} y={2} r={1.4} />
      </>
    ),
  },
  'petzl-micro-traxion': {
    back: (
      <g transform="rotate(28.8)">
        <path d="M-19 -32Q-28 -30 -27 -21L-17 8Q-12 14 -6 14.5L0 10L-8 -30Z" fill={BLACK} {...line} />
        <path d="M-15 -25Q-17 -15 -9 -14Q-5 -16 -7 -24Q-10 -30 -15 -25Z" fill="#fff" />
        <circle cx={-1} cy={0} r={12.5} fill={SILVER} {...line} />
      </g>
    ),
    front: (
      <g transform="rotate(28.8)">
        <path fillRule="evenodd" d="M-10.5 -34L7 -31Q13 -29 12.5 -23L11.5 3Q9 12 0 10Q-5 9 -8 2L-19.5 -20Q-22 -31 -10.5 -34ZM-15 -25Q-17 -15 -9 -14Q-5 -16 -7 -24Q-10 -30 -15 -25Z" fill="#f58a1f" {...line} />
        <path d="M-1 -23L8 -21.5" stroke={INK} strokeWidth={5} strokeLinecap="round" /><Pin x={-1} y={-23} r={2} />
        <path d="M-10 -8L-6 -10L9 -9M-6 -3a8 8 0 0 1 12 0" stroke="#b95e0c" {...edge} />
        <Pin x={0} y={0} r={4} />
      </g>
    ),
  },
  'petzl-tandem': {
    back: <><Wheel x={-20.5} y={0} r={9.5} /><Wheel x={20.5} y={0} r={9.5} /></>,
    front: (
      <>
        <path fillRule="evenodd" d="M-25 -15.5H-15L-9 -12Q0 -16 9 -12L15 -15.5H25L33 -8Q38 2 27 15Q14 28 3 34.5Q0 36 -3 34.5Q-14 28 -27 15Q-38 2 -33 -8ZM0 -9.5A6 6 0 1 0 0.1 -9.5ZM-11 16.5Q-15 17 -13 21L-3 29Q0 31 3 29L13 21Q15 17 11 16.5Z" fill="#c3182f" {...line} />
        <path d="M-24 -13H-16M16 -13H24M-31 8Q-18 23 -4 31" stroke="#ef7484" {...edge} />
        {[-20.5, 20.5].map((x) => <g key={x}>{[0, 60, 120, 180, 240, 300].map((a) => <circle key={a} cx={x + 8.6 * Math.cos((a * Math.PI) / 180)} cy={8.6 * Math.sin((a * Math.PI) / 180)} r={2} fill={SILVER} {...line} strokeWidth={0.9} />)}<Pin x={x} y={0} r={3.6} /></g>)}
      </>
    ),
  },
  'petzl-nest': { back: <NestBody /> },
  'petzl-nest-bridle': { back: <><Bridle /><NestBody /></> },
}
