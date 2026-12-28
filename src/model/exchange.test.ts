import { describe, expect, it } from 'vitest'
import { newDoc, type Doc, type Library } from './documents'
import { exported, importReport, knownKey, planImport, resolveImport } from './exchange'
import { fingerprint, knownIn, parseLibrary, toBundle, toFile, type Known } from './file-format'
import { newDesign } from './ops'
import type { Design } from './types'

const lib = (designs: Design[] = [], docs: Doc[] = []): Library => ({ designs, docs, releases: [], pictures: [] })
const design = (title = 'Haul'): Design => ({ ...newDesign(title), id: 'd1' })
const edit = (d: Design, title: string): Design => ({ ...d, title, updated: d.updated + 1 })

/** Sends a design from one side to the other through a file, as the app does: what each side knows afterwards. */
function send(d: Design, known: Known) {
  const marks = exported(known, [{ of: 'design', item: d }])
  const text = toFile(d, marks)
  return { marks, file: parseLibrary(text), fileKnown: knownIn(text) }
}

describe('exchange', () => {
  it('gives equal content the same fingerprint, whatever its save time, also once read back from a file', () => {
    const d = design()
    expect(fingerprint({ of: 'design', item: { ...d, updated: 5 } })).toBe(fingerprint({ of: 'design', item: d }))
    expect(fingerprint({ of: 'design', item: parseLibrary(toFile(d)).designs[0] })).toBe(fingerprint({ of: 'design', item: d }))
    expect(fingerprint({ of: 'design', item: edit(d, 'Lower') })).not.toBe(fingerprint({ of: 'design', item: d }))
    expect(fingerprint({ of: 'design', item: d })).toMatch(/^[0-9a-f]{16}$/)
  })

  it('updates what only the file changed, and keeps what only this side changed', () => {
    // A sends its design to B; B changes it and sends it back.
    const a = design()
    const first = send(a, {})
    const atA = first.marks
    const atB = resolveImport(planImport(lib(), {}, first.file, first.fileKnown)).known
    const changed = edit(first.file.designs[0], 'Haul, revised')
    const back = send(changed, atB)
    const plan = planImport(lib([a]), atA, back.file, back.fileKnown)
    expect(plan.items.map((x) => x.action)).toEqual(['update'])
    expect(resolveImport(plan).designs[0].title).toBe('Haul, revised')
    // B imports A's first file again: B's own change stays.
    expect(planImport(lib([changed]), atB, first.file, first.fileKnown).items.map((x) => x.action)).toEqual(['keep'])
    // The same content is the same.
    expect(planImport(lib([a]), atA, first.file, first.fileKnown).items.map((x) => x.action)).toEqual(['same'])
  })

  it('asks when both sides changed, and by default keeps both, with the documents of the file using the copy', () => {
    const a = design()
    const first = send(a, {})
    const atB = resolveImport(planImport(lib(), {}, first.file, first.fileKnown)).known
    const mine = edit(a, 'Changed at A')
    const theirs = edit(first.file.designs[0], 'Changed at B')
    const notice: Doc = { ...newDoc(), id: 'n1', blocks: [{ type: 'method', id: 'm', design: 'd1', pin: 2 }] }
    const marks = exported(atB, [{ of: 'design', item: theirs }, { of: 'doc', item: notice }])
    const text = toBundle(lib([theirs], [notice]), marks)
    const plan = planImport(lib([mine]), first.marks, parseLibrary(text), knownIn(text))
    expect(plan.items.map((x) => [x.of, x.action])).toEqual([['design', 'conflict'], ['doc', 'add']])

    const both = resolveImport(plan)
    const copy = both.designs[0]
    expect(copy.title).toBe('Changed at B (imported)')
    expect(copy.id).not.toBe('d1')
    expect(both.idOf.get('d1')).toBe(copy.id)
    // The file's notice shows the copy, at its latest drawing: the copy has no releases.
    expect(both.docs[0].blocks[0]).toEqual({ type: 'method', id: 'm', design: copy.id })
    // The copy is known as the file's state, under its own id.
    expect(both.known[knownKey('design', copy.id)]).toContain(fingerprint({ of: 'design', item: theirs }))
    expect(importReport(both)).toBe('Imported: 1 added, 1 imported as a copy.')

    const taken = resolveImport(plan, { 'design:d1': 'theirs' })
    expect(taken.designs.map((d) => [d.id, d.title])).toEqual([['d1', 'Changed at B']])
    expect(taken.docs[0].blocks[0]).toEqual(notice.blocks[0])
    const kept = resolveImport(plan, { 'design:d1': 'mine' })
    expect(kept.designs).toEqual([])
    expect(importReport(kept)).toBe('Imported: 1 added, 1 kept as changed here.')
  })

  it('asks about a file that says nothing of what it was exchanged in, when its content differs', () => {
    const old = parseLibrary(JSON.stringify({ format: 'ropecanvas', version: 8, design: edit(design(), 'Other') }))
    expect(planImport(lib([design()]), {}, old, {}).items.map((x) => x.action)).toEqual(['conflict'])
  })

  it('does not take going back to an earlier state for having changed nothing', () => {
    const lib = (d: Design): Library => ({ designs: [d], docs: [], releases: [], pictures: [] })
    const a = design(), b = edit(a, 'Second'), c = edit(a, 'Third'), key = 'design:d1'
    const one = exported({}, [{ of: 'design', item: a }]), two = exported(one, [{ of: 'design', item: b }])
    const act = (mine: Design, here: Known, theirs: Design, file: Known) => planImport(lib(mine), here, lib(theirs), file).items[0].action
    // Saved as b, then undone here: the file still says b.
    expect(act(a, two, b, two)).toBe('keep')
    // The undone state is exchanged, and reaches somebody who has b and changed nothing.
    const back = exported(two, [{ of: 'design', item: a }])
    expect(back[key].at(-1)).toBe(one[key][0])
    expect(act(b, two, a, back)).toBe('update')
    // Undone here, while somebody else went on from b.
    expect(act(a, two, c, exported(two, [{ of: 'design', item: c }]))).toBe('conflict')
  })

  it('adds releases not here yet, and reports one whose number is here with other content', () => {
    const d = design()
    const here: Library = { ...lib([d]), releases: [{ of: 'design', id: 'd1', number: 1, saved: 1, note: '', design: d }] }
    const file: Library = {
      ...lib([d]),
      releases: [
        { of: 'design', id: 'd1', number: 1, saved: 2, note: '', design: edit(d, 'Approved elsewhere') },
        { of: 'design', id: 'd1', number: 2, saved: 3, note: '', design: d },
      ],
    }
    const result = resolveImport(planImport(here, {}, file, {}))
    expect(result.releases.map((r) => r.number)).toEqual([2])
    expect(importReport(result)).toBe('Imported: 1 unchanged, 1 release added. 1 release has the number of one here with other content and was not imported.')
  })

  it('reads only well-formed known states from a file', () => {
    const text = JSON.stringify({ format: 'ropecanvas', version: 9, design: design(), known: { 'design:d1': ['0123456789abcdef', 'nope', 3], 'other:x': ['0123456789abcdef'], 'doc:n': 'x' } })
    expect(knownIn(text)).toEqual({ 'design:d1': ['0123456789abcdef'] })
  })
})
