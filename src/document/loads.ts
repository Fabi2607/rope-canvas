import { forcesBox, kN, marksOf, throughOf } from '../draw/Forces'
import { stepBox } from '../export/render'
import { designFor, readingOrder, type Doc, type FigureRef, type Forced, type Library } from '../model/documents'
import type { ForceKind } from '../model/forces'
import { union, type Box } from '../model/geometry'
import type { Design, Item, Lang, Step } from '../model/types'
import { loadsIn } from '../simulation/loads'
import { wordsIn } from './words'

/** Forces in the figures of a document: how large they are drawn, the frame that holds them, and what is said under them. */

export interface Shot extends Forced { design: Design; step: Step }

/** The drawings whose forces a document shows, with its chapters. They are to be reckoned before it is laid out. */
export function forcedIn(lib: Library, doc: Doc): Item[][] {
  const steps = (ref: FigureRef) => designFor(lib, ref.design, ref.pin).design?.steps.filter((s) => s.id === ref.step) ?? []
  return [...new Set(readingOrder(lib, doc).flatMap((p): Step[] => {
    if (p.kind !== 'block') return []
    const b = p.block
    if (b.type === 'figure') return b.loads ? steps(b.ref) : []
    if (b.type === 'compare') return b.figures.flatMap((f) => (f.loads ? steps(f.ref) : []))
    return b.type === 'method' && b.loads ? designFor(lib, b.design, b.pin).design?.steps ?? [] : []
  }).map((s) => s.items))]
}

/** What a figure draws: the step as drawn, or as it hangs under load. */
export function itemsOf({ step, loads }: Shot): Item[] {
  const l = loads === 'rest' ? loadsIn(step.items) : null
  return l?.settled ? l.items : step.items
}

/** How high the words of a force stand on paper, in millimetres. */
const TEXT = 2.7
/**
 * The frame that figures share, and the size of a screen pixel in it with which forces can be read on paper, for figures
 * of at most `width` by `height` millimetres. A crop the author chose stays as it is.
 */
export function frameOf(shots: Shot[], [width, height]: readonly [number, number], lang: Lang, crop?: Box): { box: Box; px: number } | null {
  const own = crop ?? union(shots.map((s) => stepBox(s.design, { ...s.step, items: itemsOf(s) })))
  if (!own) return null
  const size = (b: Box) => TEXT / 12 / Math.min(width / b.w, height / b.h)
  let box = own, px = size(box)
  const forced = shots.filter((s) => s.loads)
  // Forces need room of their own, and more room makes them larger in the drawing.
  if (!crop && forced.length) for (let k = 0; k < 3; k++) {
    box = union([own, ...forced.flatMap((s) => forcesBox(marksOf(loadsIn(s.step.items), px, s.loads === 'drawn', lang, s.shows), px) ?? [])])!
    px = size(box)
  }
  return { box, px }
}

/** What a reader has to know about the forces of a figure. Null where nothing carries a load. */
export function loadsNote(step: Step, lang: Lang, shows?: readonly ForceKind[]): string | null {
  const l = loadsIn(step.items), w = wordsIn(lang), fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '')
  if (!l.settled) return w.noBalance
  const notes = [
    l.reactions.length ? fill(w.forces, { mass: String(Math.round(l.mass)) }) : '',
    l.pulls.length ? fill(w.pull, { force: l.pulls.map((p) => kN(p.force, lang)).join(', ') }) : '',
    l.moving.length ? w.moving : l.shifted ? w.shifted : l.pulls.length ? w.pullStays : '',
    throughOf(l, shows).length ? w.through : '',
    l.falling.length ? w.notHeld : '',
  ].filter(Boolean)
  return notes.length ? notes.join(' ') : null
}
