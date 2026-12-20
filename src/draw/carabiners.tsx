import type { Carabiner } from '../model/carabiners'

const INK = '#22262b'
const line = { stroke: INK, strokeWidth: 1.3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

export interface Looks {
  body: string
  /** A darker line along the bar, for forged profiles. */
  groove?: string
  /** What closes it. A screw sleeve is drawn locked: against the nose, with a piece of the plain barrel showing. */
  gate: 'snap' | 'open' | 'screw' | 'twist'
  barrel: string
  sleeve?: string
  /** Ridges and knurling on the sleeve. */
  grip?: string
}

const bar = (d: string, color: string, thick: number) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={INK} strokeWidth={thick} />
    <path d={d} stroke={color} strokeWidth={thick - 2.6} />
  </g>
)

/** The gate, drawn down the y axis from the nose at 0 to the hinge pin at `long`. */
function Gate({ long, looks: { gate, barrel, sleeve, grip } }: { long: number; looks: Looks }) {
  const pin = <circle cy={long} r={0.9} fill={INK} />
  const tube = (w: number) => <rect x={-w / 2} y={-0.8} width={w} height={long + 3} rx={1.5} fill={barrel} {...line} />
  if (gate === 'snap' || gate === 'open') return <>{tube(4.6)}{pin}</>
  if (gate === 'twist') {
    const end = long + 1.6
    return (
      <>
        {tube(5)}{pin}
        {/* The sleeve has a slot at each end, for the nose and the hinge. */}
        <path d={`M-4.1 2.4H-2.5V5.2A2.5 2.5 0 0 0 2.5 5.2V2.4H4.1V${end - 1}Q4.1 ${end} 3 ${end}H2V${end - 3.4}A2 2 0 0 0 -2 ${end - 3.4}V${end}H-3Q-4.1 ${end} -4.1 ${end - 1}Z`} fill={sleeve} {...line} />
        {[0, 1, 2, 3].map((i) => { const y = 9.2 + (i * (end - 15.6)) / 3; return <path key={i} d={`M-3.9 ${y}H3.9`} stroke={grip} strokeWidth={1.6} /> })}
      </>
    )
  }
  return (
    <>
      {tube(5)}{pin}
      <path d="M-2.4 16.2H2.4" stroke={INK} strokeWidth={0.8} />
      <path d="M-2.9 2.4H2.9L4.2 4V12.2L2.9 14.4H-2.9L-4.2 12.2V4Z" fill={sleeve} {...line} />
      <path d="M-4.2 4.6H4.2M-4.2 11.6H4.2" stroke={INK} strokeWidth={0.7} />
      {[-2.4, 0, 2.4].map((x) => <path key={x} d={`M${x} 5.6V10.6`} stroke={grip} strokeWidth={1.1} strokeLinecap="round" />)}
    </>
  )
}

/** Turned about the hinge towards the spine, as far as a finger pushes it. */
const OPEN = 34

export function CarabinerArt({ shape: c, looks }: { shape: Carabiner; looks: Looks }) {
  const [dx, dy] = [c.hinge[0] - c.nose[0], c.hinge[1] - c.nose[1]], long = Math.hypot(dx, dy)
  const turn = (Math.atan2(-dx, dy) * 180) / Math.PI
  const inwards = dy > 0 ? -OPEN : OPEN
  return (
    <>
      {c.spur && (
        <>
          <path d={`M${c.spur.wire[0].join(' ')}L${c.spur.wire[1].join(' ')}`} stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
          <path d={`M${c.spur.wire[0].join(' ')}L${c.spur.wire[1].join(' ')}`} stroke="#c9ced3" strokeWidth={1.1} strokeLinecap="round" />
          {bar(c.spur.arm, looks.body, c.thick)}{bar(c.spur.hook, looks.body, c.thick * 0.8)}
        </>
      )}
      {bar(c.body, looks.body, c.thick)}
      {c.spur && <g fill="none" stroke={looks.body} strokeLinecap="round" strokeWidth={c.thick - 2.6}><path d={c.spur.arm} /><path d={c.spur.hook} strokeWidth={c.thick * 0.8 - 2.6} /></g>}
      {looks.groove && <path d={c.body} fill="none" stroke={looks.groove} strokeWidth={0.9} strokeLinecap="round" />}
      <g transform={`rotate(${looks.gate === 'open' ? inwards : 0} ${c.hinge.join(' ')}) translate(${c.nose.join(' ')}) rotate(${turn})`}>
        <Gate long={long} looks={looks} />
      </g>
    </>
  )
}
