import { describe, expect, it } from 'vitest'
import { OWN } from '../examples/own'
import { zRigExample } from '../examples/z-rig'
import type { Item } from '../model/types'
import { FORCE_KINDS } from '../model/forces'
import { loadsIn, loadsOf } from '../simulation/loads'
import { marksOf, throughOf } from './Forces'
import { H } from './labels'

const lower = OWN.find((e) => e.id === 'guided-lower')!.design.steps[0].items
/** Lowered by hand: the descender lets the rope run, and the operator pulls. */
const pulled = (pull: number) => lower.map((i): Item => (i.type !== 'gear' ? i : i.id === 'operator' ? { ...i, load: { pull } } : i.id === 'control-device' ? { ...i, load: { grip: false } } : i))

describe('where forces are written', () => {
  it.each([...[...OWN.map((e) => e.design), zRigExample()].map((d): [string, Item[][]] => [d.title, d.steps.map((s) => s.items)]), ['a guide line, with a pull', [pulled(0.3), pulled(2)]]])('never on each other, nor on an arrow: %s', (_, all) => {
    for (const items of all) for (const drawn of [false, true]) {
      const { tags, arrows, moves } = marksOf(loadsIn(items), 1.2, drawn)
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

describe('which forces are written', () => {
  const haul = zRigExample().steps[1].items, own = (id: string, label: boolean) => haul.map((i): Item => (i.id === id && (i.type === 'gear' || i.type === 'rope') ? { ...i, load: { ...i.load, label } } : i))
  const keys = (items: Item[], shows?: Parameters<typeof marksOf>[4]) => marksOf(loadsOf(items), 1.2, false, 'en', shows).tags.map((t) => t.key[0]).sort().join('')
  it('goes by their kind', () => {
    expect(keys(haul)).toMatch(/^r+t+$/)
    expect(keys(haul, [])).toBe('')
    expect(keys(haul, ['anchors'])).toMatch(/^r+$/)
    expect(marksOf(loadsOf(haul), 1.2, false, 'en', ['ropes']).arrows).toEqual([])
    // The capture, the roller unless it stands firm, the clamp and the travelling pulley; not the people and loads.
    const l = loadsOf(haul), on = throughOf(l, ['devices']).map((t) => t.gear.id)
    expect(on).toEqual(expect.arrayContaining(['capture', 'clamp', 'travel']))
    expect(on).not.toContain('stretcher')
    expect(throughOf(l, ['connectors']).map((t) => t.gear.kind).every((k) => k.startsWith('carabiner'))).toBe(true)
    expect(throughOf(l, ['devices']).find((t) => t.gear.id === 'capture')!.force).toBe(l.through.get('capture'))
  })
  it('goes by the item where that says so', () => {
    expect(keys(own('stretcher', true), [])).toBe('g')
    expect(keys(own('boulder', true), [])).toBe('r')
    expect(keys(own('main', true), [])).toMatch(/^t+$/)
    expect(keys(own('main', false), ['ropes']).length).toBeLessThan(keys(haul, ['ropes']).length)
    expect(throughOf(loadsOf(own('capture', false)), ['devices']).map((t) => t.gear.id)).not.toContain('capture')
  })
  it('always shows what sets loads moving', () => {
    const l = loadsOf(pulled(2))
    expect(l.moving.length).toBeGreaterThan(0)
    expect(marksOf(l, 1.2, false, 'en', []).moves).toHaveLength(l.moving.length)
  })
  it('finds room for all of them at once', () => {
    for (const items of [haul, pulled(0.3)]) {
      const { tags } = marksOf(loadsOf(items), 1.2, false, 'en', FORCE_KINDS)
      tags.forEach((a, i) => tags.slice(0, i).forEach((b) => expect(Math.abs(a.at.x - b.at.x) >= (a.w + b.w) / 2 || Math.abs(a.at.y - b.at.y) >= H, `${a.text} on ${b.text}`).toBe(true)))
    }
  })
})
