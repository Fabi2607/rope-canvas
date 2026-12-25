import type { ReactNode } from 'react'
import { gear, on, rope, seat, v } from '../cases/kit'
import { Forces } from '../draw/Forces'
import { Scene } from '../draw/Scene'
import { frameOf } from '../document/loads'
import { Handles } from '../editor/Canvas'
import { zRigExample } from '../examples/z-rig'
import { stepBox, viewBox } from '../export/render'
import { gearType } from '../model/catalog'
import { gearBox, itemsBox } from '../model/geometry'
import type { Item } from '../model/types'
import { loadsIn } from '../simulation/loads'

/** The figures of the manual. The app draws them itself, so they always look like what it draws now. */

const Figure = ({ caption, children }: { caption: string; children: ReactNode }) => <figure>{children}<figcaption>{caption}</figcaption></figure>

const zRig = zRigExample()

export const StepsFigure = () => (
  <Figure caption="One method in three steps. Each step has a complete figure of its own.">
    <div className="manual-steps">
      {zRig.steps.map((s, i) => (
        <div key={s.id}>
          <svg viewBox={viewBox(stepBox(zRig, s))} role="img" aria-label={`Step ${i + 1}: ${s.title}`}><Scene items={s.items} layers={zRig.layers} /></svg>
          <span><b>{i + 1}</b> {s.title}</span>
        </div>
      ))}
    </div>
  </Figure>
)

/** A picked rope as the canvas shows it. */
function pickedRope(): { items: Item[]; line: Item } {
  const pulley = seat('pulley', 'pulley', 'eye', v(0, 0)), load = gear('load', 'load', -110, 170)
  const line = rope('line', [on(load, gearType('load')!.ports[0].id), on(pulley, 'wheel'), { ...v(150, 130), bend: v(-12, 26) }, v(230, 60)], { start: 'eight-loop', color: '#2196d3' })
  return { items: [pulley, load, line], line }
}
export function RopeFigure() {
  const { items, line } = pickedRope(), b = itemsBox(items, items)!
  return (
    <Figure caption="A selected rope. Filled dots are attached to gear, white dots are free. Diamonds add slack. The numbers mark its sections.">
      <svg className="manual-rope" viewBox={viewBox({ x: b.x - 24, y: b.y - 24, w: b.w + 48, h: b.h + 48 })} role="img" aria-label="A rope over a pulley, with its points, diamonds and section numbers" pointerEvents="none">
        <Scene items={items} /><Handles item={line} items={items} px={0.9} lit={null} />
      </svg>
    </Figure>
  )
}

export function LoadFigure() {
  const shot = { design: zRig, step: zRig.steps[1], loads: 'rest' as const }, loads = loadsIn(shot.step.items), frame = frameOf([shot], [150, 105], 'en')!
  return (
    <Figure caption="Step 2 of the example in the simulation. The arrows show the pull on what stands firm, the light labels the tension in the rope.">
      <svg viewBox={viewBox(frame.box)} role="img" aria-label="A 3:1 haul with its estimated forces"><Scene items={loads.items} layers={zRig.layers} /><Forces loads={loads} px={frame.px} /></svg>
    </Figure>
  )
}

/** Symbols side by side, with their names. */
export const Symbols = ({ kinds, caption }: { kinds: string[]; caption: string }) => (
  <Figure caption={caption}>
    <ul className="manual-symbols">
      {kinds.map((kind) => {
        const g = gear(kind, kind, 0, 0, kind === 'number' ? { label: '1' } : {}), b = gearBox(g), size = Math.max(b.w, b.h, 60) + 8, at = middle(b)
        return (
          <li key={kind}>
            <svg viewBox={viewBox({ x: at.x - size / 2, y: at.y - size / 2, w: size, h: size })} aria-hidden="true"><Scene items={[g]} /></svg>
            <span>{gearType(kind)!.name}</span>
          </li>
        )
      })}
    </ul>
  </Figure>
)
const middle = (b: { x: number; y: number; w: number; h: number }) => v(b.x + b.w / 2, b.y + b.h / 2)
