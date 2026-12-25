export interface Vec { x: number; y: number }

/** Languages that authors write in. The app's own interface stays English. */
export const LANGS = ['en', 'de'] as const
export type Lang = (typeof LANGS)[number]
/** Text written by an author, in each language it has been written in. */
export type Words = Partial<Record<Lang, string>>

export type LayerId = 'terrain' | 'rope' | 'gear' | 'notes'
export interface LayerState { visible: boolean; locked: boolean }

interface Base {
  id: string
  /** Items sharing a group id are selected and moved together. */
  group?: string
  /** Drawn faded, e.g. to show a previous position. */
  ghost?: boolean
  /** Drawn with a halo to point out what matters in this step. */
  highlight?: boolean
}

export type LabelSide = 'right' | 'left' | 'above' | 'below'

/** What the load view reckons with for a piece of gear. Without a value it takes the usual one for the symbol. */
export interface GearLoad {
  /** In kilograms. */
  mass?: number
  /** Whether it stands firm, such as an anchor or someone on the ground. */
  fixed?: boolean
  /** Whether it holds the rope that runs through it, or lets it run. */
  grip?: boolean
  /** How hard someone pulls on the rope in their hands, in kN; 0 lets it go. Without a value they hold it. */
  pull?: number
  /** Per cent of the tension left after rope has turned back round it. */
  efficiency?: number
  /** For a progress capture: towards which end of its rope it lets the rope run. Without a value, towards the side with a hand. */
  lets?: 'start' | 'end'
  /** A load that is stuck: what a pull has too much ends here. */
  jammed?: boolean
  /** Whether its force is always or never written on the drawing. Without a value it goes with its kind (see forces.ts). */
  label?: boolean
}
/** What the load view reckons with for a rope. */
export interface RopeLoad {
  /** Per cent longer at 1 kN (see stretch.ts). */
  stretch?: number
  /** A dynamic rope, whose label gives its stretch by another test. */
  dynamic?: boolean
  /** Tension of the line before anything hangs on it, in kN. */
  tension?: number
  /** Its real length in metres, to give the stretch in centimetres. */
  length?: number
  /** The pull on an end that is tied to nothing, in kN; 0 lets it go. Without a value the end is held where it is. */
  start?: number
  end?: number
  /** Whether its tension is always or never written on the drawing. Without a value it goes with the ropes. */
  label?: boolean
}

/** Any catalog symbol: hardware, people, loads, marks. */
export interface Gear extends Base {
  type: 'gear'
  kind: string
  /** Product id when a vendor version is shown instead of the generic symbol. */
  model?: string
  /** For symbols made of rope, such as knots. */
  color?: string
  /** For knots: where the author put their loops, by port, in symbol coordinates. */
  loops?: Record<string, Vec>
  x: number
  y: number
  rot: number
  scale: number
  flip: boolean
  label: string
  labelSide: LabelSide
  /** Shown in the equipment list, e.g. "11 mm, EN 12278". */
  spec: string
  load?: GearLoad
}

/** A port on gear, or the tail of the knot at one end of a rope: then `gear` is the rope's id and `port` 'start-tail' or 'end-tail'. */
export interface Attach { gear: string; port: string }

export interface RopeNode extends Vec {
  /** When set, the node follows this port; x/y is only the fallback. */
  attach?: Attach
  /** Offset of the curve's midpoint for the segment that STARTS at this node. */
  bend?: Vec
  /** Wrap the sheave on the other side than the natural one. */
  flip?: boolean
  /** The segment that STARTS at this node passes in front of gear. */
  over?: boolean
  /** The segment that STARTS at this node passes behind gear, such as one side of a carabiner. */
  under?: boolean
}

export type RopeEnd = 'none' | 'eight-loop' | 'eight-loop-marked' | 'eight-loop-marked-twice' | 'bowline' | 'overhand-loop' | 'slip-loop' | 'sewn-loop' | 'eight-stopper' | 'barrel-stopper' | 'arrow'

export interface Rope extends Base {
  type: 'rope'
  nodes: RopeNode[]
  /** Product id of a real rope. What it stretches is kept in `load`, so that forces stay the same without its pack. */
  model?: string
  color: string
  /** Rope, cord, or webbing: a flat band, which is sewn and has no twist marks. */
  weight: 'rope' | 'cord' | 'tape'
  start: RopeEnd
  end: RopeEnd
  /** How much longer than usual the loops of its end knots are, in knot units; negative is shorter. */
  startLoop?: number
  endLoop?: number
  label: string
  load?: RopeLoad
}

export interface Terrain extends Base {
  type: 'terrain'
  points: Vec[]
  fill: 'rock' | 'cave' | 'water' | 'open'
}

export interface Text extends Base { type: 'text'; x: number; y: number; text: string; size: number; bold: boolean }

export interface Arrow extends Base {
  type: 'arrow'
  a: Vec
  b: Vec
  bend: Vec
  style: 'arrow' | 'dimension' | 'line'
  label: string
}

/** A circle that shows another part of the figure magnified. */
export interface Inset extends Base { type: 'inset'; x: number; y: number; r: number; target: Vec; zoom: number }

export type Item = Gear | Rope | Terrain | Text | Arrow | Inset

/** One step of a method. Each step owns a complete figure. */
export interface Step { id: string; title: string; text: string; items: Item[] }

export interface SheetOptions { columns: 1 | 2; equipment: boolean; branding: boolean }

export interface Design {
  id: string
  title: string
  author: string
  notes: string
  /** What it is filed under in the lists. It is not printed. */
  topic?: string
  updated: number
  layers: Record<LayerId, LayerState>
  sheet: SheetOptions
  /** Never empty. */
  steps: Step[]
  /** The language its words are written in; English when not set. */
  language?: Lang
  /**
   * Its words in other languages. The design's own words are keyed by where they appear: `title`, `notes`,
   * `<stepId>.title`, `<stepId>.text`. Words in items (labels, text) are keyed by their original, `text:<original>`
   * (see `itemKey`). Missing ones fall back to the original.
   */
  translations?: Partial<Record<Lang, Record<string, string>>>
}
