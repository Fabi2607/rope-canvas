import { portOf, seat } from '../cases/kit'
import { newDesign, newGear, newRope } from '../model/ops'
import type { Arrow, Design, Gear, Inset, Item, Rope, RopeNode, Terrain, Text, Vec } from '../model/types'

/**
 * A drawing example: a 3:1 haul over an edge, in three steps. It shows what the
 * editor can do. It is not operational guidance.
 */

const gear = (id: string, kind: string, x: number, y: number, over: Partial<Gear> = {}) => newGear(kind, { x, y }, { id, ...over })
// The position of an attached node comes from its port, so x/y is only a placeholder.
const on = (id: string, port: string): RopeNode => ({ x: 0, y: 0, attach: { gear: id, port } })

const rock: Terrain = {
  id: 'rock', type: 'terrain', fill: 'rock',
  points: [[20, 440], [150, 434], [330, 440], [520, 434], [700, 440], [742, 446], [750, 466], [738, 492], [686, 520], [672, 580], [680, 660], [664, 730], [668, 800], [20, 800]].map(([x, y]) => ({ x, y })),
}

const haulers: Item[] = [gear('haul1', 'rescuer-hauling', 150, 364), gear('haul2', 'rescuer-hauling', 82, 364)]

/** The rope clamp, and the pulley that a carabiner joins to it. */
function travelling(clampX: number): Gear[] {
  const clamp = gear('clamp', 'rope-clamp', clampX, 423, { rot: 90, flip: true })
  const link = seat('link', 'carabiner-lock', 'top', portOf(clamp, 'eye'), { rot: 108 })
  return [clamp, link, seat('travel', 'pulley', 'eye', portOf(link, 'bottom'), { rot: 108 })]
}
function system(clampX: number, loadY: number, tail: RopeNode[]): Item[] {
  return [
    rock,
    gear('boulder', 'boulder', 224, 412),
    gear('clip', 'carabiner-lock', 307.5, 414, { rot: -90 }),
    newRope([on('clip', 'top'), on('boulder', 'sling'), on('clip', 'top')], { id: 'sling', weight: 'cord', color: '#f0932b' }),
    gear('capture', 'pulley-capture', 355, 414, { rot: -90, label: 'Progress capture', labelSide: 'above' }),
    gear('roller', 'edge-roller', 734, 430, { rot: 12 }),
    gear('stretcher', 'stretcher', 757, loadY, { scale: 0.8 }),
    gear('attendant', 'rescuer-hanging', 864, loadY - 4, { flip: true }),
    ...travelling(clampX),
    newRope([{ ...on('stretcher', 'master'), bend: { x: 6, y: 10 } }, on('attendant', 'harness')], { id: 'cowstail', weight: 'cord', color: '#4caf50' }),
    newRope([on('stretcher', 'master'), on('roller', 'roller'), on('capture', 'wheel'), on('travel', 'wheel'), ...tail], { id: 'main', start: 'eight-loop' }),
  ]
}
const held: RopeNode[] = [{ ...on('haul1', 'hand'), bend: { x: -18, y: 26 } }, { x: 46, y: 432 }]

const arrow = (id: string, a: Vec, b: Vec, label = ''): Arrow => ({ id, type: 'arrow', style: 'arrow', a, b, bend: { x: 0, y: 0 }, label })
const state = (text: string): Text => ({ id: 'state', type: 'text', x: 690, y: 780, text, size: 15, bold: true })
const inset: Inset = { id: 'inset', type: 'inset', x: 400, y: 236, r: 92, target: { x: 357, y: 414 }, zoom: 2.2 }
const ghostClamp: Rope | Gear = gear('clamp-before', 'rope-clamp', 520, 423, { rot: 90, flip: true, ghost: true })

export function zRigExample(): Design {
  return {
    ...newDesign('3:1 haul over an edge'),
    author: 'RopeCanvas example',
    topic: 'Hauling and lowering',
    notes: 'Example drawing to explore the editor. Not operational guidance.',
    steps: [
      {
        id: 'step1', title: 'Rig the system',
        text: 'Build the anchor and clip in the progress-capture pulley.\nRun the main line over the edge roller.\nSet the rope clamp near the edge and reeve the travelling pulley.',
        items: [...system(660, 690, [{ x: 452, y: 352 }]).filter((i) => i.id !== 'attendant' && i.id !== 'cowstail'), inset, state('STRETCHER ATTACHED')],
      },
      {
        id: 'step2', title: 'Haul',
        text: 'The haul team pulls on command. The travelling pulley moves towards the anchor and the stretcher rises.',
        items: [...system(590, 650, held).map((i) => (i.id === 'travel' ? { ...i, highlight: true } : i)), ...haulers, arrow('pull', { x: 400, y: 290 }, { x: 250, y: 290 }, 'PULL'), arrow('lift', { x: 930, y: 660 }, { x: 930, y: 560 }), state('STRETCHER CLEAR')],
      },
      {
        id: 'step3', title: 'Reset',
        text: 'The progress-capture pulley holds the load. Slide the rope clamp back to the edge, then haul again.',
        items: [...system(660, 610, held), ghostClamp, ...haulers, arrow('reset', { x: 520, y: 320 }, { x: 660, y: 320 }, 'RESET')],
      },
    ],
  }
}
