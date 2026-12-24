import { describe, expect, it } from 'vitest'
import { OWN } from '../examples/own'
import { zRigExample } from '../examples/z-rig'
import type { Item } from '../model/types'
import { loadsOf } from '../simulation/loads'
import { marksOf } from './Forces'
import { H } from './labels'

const lower = OWN.find((e) => e.id === 'guided-lower')!.design.steps[0].items
/** Lowered by hand: the descender lets the rope run, and the operator pulls. */
const pulled = (pull: number) => lower.map((i): Item => (i.type !== 'gear' ? i : i.id === 'operator' ? { ...i, load: { pull } } : i.id === 'control-device' ? { ...i, load: { grip: false } } : i))

describe('where forces are written', () => {
  it.each([...[...OWN.map((e) => e.design), zRigExample()].map((d): [string, Item[][]] => [d.title, d.steps.map((s) => s.items)]), ['a guide line, with a pull', [pulled(0.3), pulled(2)]]])('never on each other, nor on an arrow: %s', (_, all) => {
    for (const items of all) for (const drawn of [false, true]) {
      const { tags, arrows, moves } = marksOf(loadsOf(items), 1.2, drawn)
      tags.forEach((a, i) => tags.slice(0, i).forEach((b) => expect(Math.abs(a.at.x - b.at.x) >= (a.w + b.w) / 2 || Math.abs(a.at.y - b.at.y) >= H, `${a.text} on ${b.text}`).toBe(true)))
      for (const { from, tip } of [...arrows, ...moves]) for (const t of tags) for (const k of [0, 0.25, 0.5, 0.75, 1])
        expect(Math.abs(from.x + k * (tip.x - from.x) - t.at.x) >= t.w / 2 || Math.abs(from.y + k * (tip.y - from.y) - t.at.y) >= H / 2, `${t.text} on an arrow`).toBe(true)
    }
  }, 60000)
  it('beside the ropes as they are shown, drawn or under load', () => {
    const l = loadsOf(pulled(0.3)), [rest, drawn] = [marksOf(l, 1.2), marksOf(l, 1.2, true)], main = l.runs.find((r) => r.rope === 'line')!
    expect(drawn.tags.map((t) => t.at)).not.toEqual(rest.tags.map((t) => t.at))
    // The guide line hangs lower under load, and so does the label on it.
    const p = main.parts.at(-1)!, y = (m: typeof rest) => m.tags.find((t) => t.key === `t${l.runs.indexOf(main)}-${p.from}`)!.at.y
    expect(y(rest)).toBeGreaterThan(y(drawn) + 10)
  })
})
