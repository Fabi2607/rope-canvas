import { describe, expect, it } from 'vitest'
import {
  addBlock, approve, bundleOf, itemKey, itemsIn, missingWords, sheetOf, wordsOfDesign, changedRefs, designFor, followCurrent, missingRefs, releasesOf, designRefs, designText, docFor, latestRelease, moveBlock, newBlock, newDoc, releaseDesign, removeBlock,
  reopen, textIn, todosOf, untranslated, updateBlock, withDesignText, withText, type Block, type Doc, type Library, picturesOf, trimShots, withShots,
} from './documents'
import { newDesign } from './ops'
import type { Design } from './types'

const design = (title: string, updated = 1): Design => ({ ...newDesign(title), updated })
const figure = (d: Design): Block => ({ ...newBlock('figure', { design: d.id, step: d.steps[0].id }) })

describe('blocks', () => {
  it('adds after a block or at the end, moves, changes and removes', () => {
    const a = newBlock('heading'), b = newBlock('paragraph'), c = newBlock('callout')
    let d = addBlock(addBlock(newDoc(), a), b)
    d = addBlock(d, c, a.id)
    expect(d.blocks.map((x) => x.type)).toEqual(['heading', 'callout', 'paragraph'])
    d = moveBlock(d, b.id, -1)
    expect(d.blocks.map((x) => x.id)).toEqual([a.id, b.id, c.id])
    expect(moveBlock(d, a.id, -1)).toBe(d)
    d = updateBlock(d, c.id, (x) => (x.type === 'callout' ? { ...x, tone: 'tip' } : x))
    expect(d.blocks[2]).toMatchObject({ tone: 'tip' })
    expect(removeBlock(d, b.id).blocks.map((x) => x.id)).toEqual([a.id, c.id])
  })
  it('starts each kind of block empty but complete', () => {
    for (const type of ['heading', 'paragraph', 'figure', 'compare', 'method', 'callout', 'todo', 'table', 'include', 'part', 'module', 'equipment', 'contents', 'pageBreak', 'revisions', 'glossary'] as const) {
      expect(newBlock(type).type).toBe(type)
    }
    expect(newBlock('compare')).toMatchObject({ figures: [{ caption: {} }, { caption: {} }] })
  })
})

describe('languages', () => {
  it('falls back to the original, then to any language written', () => {
    expect(textIn({ en: 'Rope', de: 'Seil' }, 'de', 'en')).toBe('Seil')
    expect(textIn({ en: 'Rope' }, 'de', 'en')).toBe('Rope')
    expect(textIn({ de: 'Seil' }, 'en', 'en')).toBe('Seil')
    expect(textIn({}, 'de', 'en')).toBe('')
  })
  it('removes a language when its text is emptied', () => {
    expect(withText({ en: 'Rope', de: 'Seil' }, 'de', '')).toEqual({ en: 'Rope' })
    expect(withText({ en: 'Rope' }, 'de', 'Seil')).toEqual({ en: 'Rope', de: 'Seil' })
  })
  it('lists blocks still to translate', () => {
    const done: Block = { type: 'paragraph', id: 'a', text: { en: 'Hi', de: 'Hallo' } }
    const todo: Block = { type: 'callout', id: 'b', tone: 'warning', text: { en: 'Check the gate' } }
    const empty: Block = { type: 'paragraph', id: 'c', text: {} }
    const d: Doc = { ...newDoc(), languages: ['en', 'de'], blocks: [done, todo, empty, newBlock('pageBreak')] }
    expect(untranslated(d, 'de').map((b) => b.id)).toEqual(['b'])
  })
  it('counts TODOs, those of a chapter too, and asks for no translation of them', () => {
    const open: Block = { type: 'todo', id: 't', text: { en: 'Picture of the knot' } }
    const chapter: Doc = { ...newDoc(), id: 'c', blocks: [open, { ...open, id: 'u' }] }
    const d: Doc = { ...newDoc('handbook'), languages: ['en', 'de'], blocks: [open, { type: 'include', id: 'i', doc: 'c' }, { type: 'include', id: 'j', doc: 'gone' }] }
    expect([...todosOf({ designs: [], docs: [chapter], releases: [], pictures: [] }, d)]).toEqual([['t', 1], ['i', 2]])
    expect(untranslated(d, 'de')).toEqual([])
  })
  it('translates the words of a design, keeping the original when there is none', () => {
    const d = design('Z-rig')
    const key = `${d.steps[0].id}.title`
    const de = withDesignText(d, 'de', key, 'Flaschenzug')
    expect(designText(de, 'de', key, 'Haul')).toBe('Flaschenzug')
    expect(designText(de, 'en', key, 'Haul')).toBe('Haul')
    expect(designText(withDesignText(de, 'de', key, ''), 'de', key, 'Haul')).toBe('Haul')
    // A design written in German shows its own words in German.
    expect(designText({ ...de, language: 'de' }, 'de', key, 'Original')).toBe('Original')
  })
})

describe('translating designs', () => {
  const base = newDesign('Haul')
  const s1 = { ...base.steps[0], title: 'Rig', text: 'Build the anchor.', items: [
    { id: 'a', type: 'arrow', a: { x: 0, y: 0 }, b: { x: 9, y: 0 }, bend: { x: 0, y: 0 }, style: 'arrow', label: 'PULL' },
    { id: 'n', type: 'text', x: 0, y: 0, text: '12', size: 12, bold: false },
  ] } as typeof base.steps[0]
  // The same arrow says something else in the next step.
  const s2 = { ...s1, id: 'two', title: '', text: '', items: [{ ...s1.items[0], label: 'RESET' } as typeof s1.items[0]] }
  const d: Design = { ...base, notes: 'Example.', steps: [s1, s2] }

  it('lists each wording once, leaving out numbers', () => {
    expect(wordsOfDesign(d).map((w) => w.key)).toEqual(['title', `${s1.id}.title`, `${s1.id}.text`, itemKey('PULL'), itemKey('RESET'), 'notes'])
  })
  it('shows items in a language, by their original wording', () => {
    const de = withDesignText(d, 'de', itemKey('PULL'), 'ZIEHEN')
    expect(itemsIn(de, 'de', s1.items)[0]).toMatchObject({ label: 'ZIEHEN' })
    expect(itemsIn(de, 'de', s2.items)[0]).toMatchObject({ label: 'RESET' })
    expect(itemsIn(de, 'en', s1.items)).toBe(s1.items)
    expect(missingWords(de, 'de').map((w) => w.original)).toEqual(['Haul', 'Rig', 'Build the anchor.', 'RESET', 'Example.'])
    expect(missingWords(de, 'en')).toEqual([])
  })
  it('gives the sheet its title in every language', () => {
    expect(sheetOf(withDesignText(d, 'de', 'title', 'Aufziehen')).title).toEqual({ en: 'Haul', de: 'Aufziehen' })
  })
})

describe('releases', () => {
  const a = design('A', 1), b = design('B', 1)
  const notice: Doc = { ...newDoc(), blocks: [figure(a), { type: 'compare', id: 'c', figures: [{ ref: { design: a.id, step: a.steps[0].id }, caption: {} }, { ref: { design: b.id, step: b.steps[0].id }, caption: {} }] }] }

  it('follows the latest drawing until pinned', () => {
    const lib: Library = { designs: [a], docs: [], releases: [], pictures: [] }
    expect(designFor(lib, a.id)).toEqual({ design: a, changed: false })
  })
  it('releases only what changed since its last release', () => {
    const lib: Library = { designs: [a], docs: [], releases: [], pictures: [] }
    const r = releaseDesign(lib, a)!
    expect(r).toMatchObject({ of: 'design', id: a.id, number: 1 })
    expect(releaseDesign({ ...lib, releases: [r], pictures: [] }, a)).toBeNull()
    expect(releaseDesign({ ...lib, releases: [r], pictures: [] }, { ...a, updated: 2 })).toMatchObject({ number: 2 })
  })
  it('approves a document: releases its designs, pins every reference and releases itself', () => {
    const lib: Library = { designs: [a, b], docs: [notice], releases: [], pictures: [] }
    const { doc, releases } = approve(lib, notice, 'Team lead', 'First issue', 100)
    expect(doc.meta).toMatchObject({ status: 'approved', approvedBy: 'Team lead' })
    expect(releases.map((r) => `${r.of} ${r.number}`)).toEqual(['design 1', 'design 1', 'doc 1'])
    expect(designRefs(doc)).toEqual([{ design: a.id, pin: 1 }, { design: a.id, pin: 1 }, { design: b.id, pin: 1 }])

    // Editing the design afterwards leaves the approved figure as it was, and says it changed.
    const edited = { ...a, updated: 5, title: 'A, edited' }
    const after: Library = { designs: [edited, b], docs: [doc], releases, pictures: [] }
    expect(designFor(after, a.id, 1)).toMatchObject({ design: { title: 'A' }, changed: true })
    expect(designFor(after, b.id, 1).changed).toBe(false)

    // Approving again releases only the edited design.
    const again = approve(after, reopen(doc), 'Team lead', '', 200)
    expect(again.releases.map((r) => `${r.of} ${r.id === a.id ? 'A' : r.id === b.id ? 'B' : 'doc'} ${r.number}`)).toEqual(['design A 2', 'doc doc 2'])
    expect(latestRelease({ ...after, releases: [...releases, ...again.releases], pictures: [] }, 'doc', doc.id)).toBe(2)
  })
  it('makes an edited approved document a draft again', () => {
    const d: Doc = { ...newDoc(), meta: { ...newDoc().meta, status: 'approved' } }
    expect(reopen(d).meta.status).toBe('draft')
  })
  it('finds figures changed since release, and lets them follow the current drawing again', () => {
    const lib: Library = { designs: [a, b], docs: [notice], releases: [], pictures: [] }
    const { doc, releases } = approve(lib, notice, 'Lead', '', 100)
    const after: Library = { designs: [{ ...a, updated: 5 }, b], docs: [doc], releases, pictures: [] }
    const changed = changedRefs(after, doc)
    expect(changed.map((r) => r.block)).toEqual([doc.blocks[0].id, 'c'])
    expect(changedRefs(after, followCurrent(doc, 'c')).map((r) => r.block)).toEqual([doc.blocks[0].id])
    const all = followCurrent(doc)
    expect(designRefs(all).every((r) => r.pin === undefined)).toBe(true)
    expect(changedRefs(after, all)).toEqual([])
    expect(releasesOf({ ...after, releases: [...releases, ...approve(after, all, 'Lead', '', 200).releases], pictures: [] }, 'doc', doc.id).map((r) => r.number)).toEqual([2, 1])
  })
  it('lists blocks without a drawing before approving', () => {
    const empty = newBlock('figure')
    const gone: Block = { type: 'method', id: 'm', design: 'deleted' }
    const d: Doc = { ...notice, blocks: [...notice.blocks, empty, gone] }
    expect(missingRefs({ designs: [a, b], docs: [], releases: [], pictures: [] }, d)).toEqual([empty.id, 'm'])
  })
  it('falls back to the latest drawing when a pinned release is missing', () => {
    expect(designFor({ designs: [a], docs: [], releases: [], pictures: [] }, a.id, 3)).toEqual({ design: a, changed: false })
  })
})

describe('bundles', () => {
  it('holds a handbook, its notices, the designs they use and their pinned releases', () => {
    const a = design('A'), b = design('B'), unused = design('Unused')
    const notice: Doc = { ...newDoc(), blocks: [figure(a)] }
    const lib0: Library = { designs: [a, b, unused], docs: [notice], releases: [], pictures: [] }
    const { doc: approved, releases } = approve(lib0, notice, 'Lead')
    const handbook: Doc = { ...newDoc('handbook'), blocks: [{ type: 'include', id: 'i', doc: notice.id, pin: 1 }, { type: 'method', id: 'm', design: b.id }] }
    const lib: Library = { designs: [{ ...a, updated: 9 }, b, unused], docs: [approved, handbook], releases, pictures: [] }
    const out = bundleOf(lib, handbook)
    expect(out.docs.map((d) => d.id).sort()).toEqual([handbook.id, notice.id].sort())
    expect(out.designs.map((d) => d.title).sort()).toEqual(['A', 'B'])
    expect(out.releases.map((r) => r.of).sort()).toEqual(['design', 'doc'])
    expect(docFor(out, notice.id, 1).doc?.meta.status).toBe('approved')
  })
  it('survives documents that include each other', () => {
    const x = newDoc(), y = newDoc()
    const a: Doc = { ...x, blocks: [{ type: 'include', id: '1', doc: y.id }] }, b: Doc = { ...y, blocks: [{ type: 'include', id: '2', doc: x.id }] }
    expect(bundleOf({ designs: [], docs: [a, b], releases: [], pictures: [] }, a).docs).toHaveLength(2)
  })
})

describe('copying a bundle', async () => {
  const { copyOfBundle } = await import('./documents')
  it('gives every design and document a new id and keeps the references between them', () => {
    const a = design('A')
    const notice: Doc = { ...newDoc(), blocks: [{ type: 'figure', id: 'f', caption: {}, ref: { design: a.id, step: a.steps[0].id, pin: 2 } }, { type: 'method', id: 'm', design: 'elsewhere' }] }
    const book: Doc = { ...newDoc('handbook'), blocks: [{ type: 'include', id: 'i', doc: notice.id, pin: 1 }], meta: { ...newDoc().meta, status: 'approved', approvedBy: 'Team' } }
    const { lib, root } = copyOfBundle({ designs: [a], docs: [notice, book], releases: [], pictures: [] }, book.id)
    const [copyA] = lib.designs, [copyNotice, copyBook] = lib.docs
    expect([copyA.id, copyNotice.id, copyBook.id]).not.toContain(a.id)
    expect([copyNotice.id, copyBook.id]).not.toContain(notice.id)
    expect(root).toBe(copyBook.id)
    expect(copyBook.blocks[0]).toEqual({ type: 'include', id: 'i', doc: copyNotice.id })
    expect(copyNotice.blocks[0]).toMatchObject({ ref: { design: copyA.id, step: a.steps[0].id } })
    expect('pin' in (copyNotice.blocks[0] as { ref: object }).ref).toBe(false)
    // A reference to something outside the bundle stays as it was.
    expect(copyNotice.blocks[1]).toMatchObject({ design: 'elsewhere' })
    expect(copyBook.meta).toMatchObject({ status: 'draft', approvedBy: '' })
  })
})

describe('reading order', async () => {
  const { readingOrder } = await import('./documents')
  it('opens included documents in place as numbered chapters, with figures numbered within them', () => {
    const a = design('A')
    const notice: Doc = { ...newDoc(), blocks: [figure(a), { type: 'compare', id: 'c', figures: [{ ref: { design: a.id, step: '' }, caption: {} }, { ref: { design: a.id, step: '' }, caption: {} }] }] }
    const book: Doc = { ...newDoc('handbook'), blocks: [newBlock('contents'), figure(a), { type: 'include', id: 'i', doc: notice.id }, { type: 'include', id: 'j', doc: 'gone' }] }
    const order = readingOrder({ designs: [a], docs: [notice, book], releases: [], pictures: [] }, book)
    expect(order.map((p) => (p.kind === 'chapter' ? `chapter ${p.number} ${p.doc ? 'found' : 'missing'}` : `${p.block.type} ${p.figures.join(',')}`)))
      .toEqual(['contents ', 'figure 1', 'chapter 1 found', 'figure 1.1', 'compare 1.2,1.3', 'chapter 2 missing'])
    // A notice on its own numbers its figures plainly.
    expect(readingOrder({ designs: [a], docs: [notice], releases: [], pictures: [] }, notice).flatMap((p) => (p.kind === 'block' ? p.figures : []))).toEqual(['1', '2', '3'])
    expect(new Set(order.map((p) => p.key)).size).toBe(order.length)
  })
  it('keeps cross-references pointing at their block when chapters move', async () => {
    const { brokenRefs, refToken, targetsOf } = await import('./documents')
    const a = design('A')
    const one: Doc = { ...newDoc(), blocks: [figure(a)] }
    const two: Doc = { ...newDoc(), blocks: [{ type: 'heading', id: 'h', level: 1, text: { en: 'Reset' } }, figure(a)] }
    const fig = two.blocks[1].id
    const book: Doc = { ...newDoc('handbook'), blocks: [{ type: 'paragraph', id: 'p', text: { en: `See ${refToken(fig)} and ${refToken('nowhere')}.` } }, { type: 'include', id: 'i1', doc: one.id }, { type: 'include', id: 'i2', doc: two.id }] }
    const lib: Library = { designs: [a], docs: [one, two], releases: [], pictures: [] }
    expect(targetsOf(readingOrder(lib, book)).get(fig)).toMatchObject({ kind: 'figure', numbers: ['2.1'] })
    const moved = { ...book, blocks: [book.blocks[0], book.blocks[2], book.blocks[1]] }
    expect(targetsOf(readingOrder(lib, moved)).get(fig)).toMatchObject({ numbers: ['1.1'] })
    expect(targetsOf(readingOrder(lib, moved)).get('i2')).toMatchObject({ kind: 'chapter', number: '1' })
    expect(targetsOf(readingOrder(lib, moved)).get('h')).toMatchObject({ kind: 'heading' })
    expect(brokenRefs(lib, book)).toEqual(['nowhere'])
  })
  describe('with parts and modules', () => {
    const a = design('A')
    const one: Doc = { ...newDoc(), id: 'one', blocks: [figure(a)] }
    const ch = (id: string): Block => ({ type: 'include', id, doc: 'one' })
    const div = (type: 'part' | 'module', id: string, number?: string): Block => ({ type, id, text: { en: id }, ...(number ? { number } : {}) })
    const read = (blocks: Block[], docs: Doc[] = [one]) => readingOrder({ designs: [a], docs, releases: [], pictures: [] }, { ...newDoc('handbook'), blocks })
      .map((p) => (p.kind === 'chapter' ? p.number : p.number !== undefined ? `${p.block.type} ${p.number}` : p.figures.join()))
    it('numbers chapters within their module, and anew in each part', () => {
      expect(read([div('part', 'A'), div('module', 'x'), ch('1'), ch('2'), div('part', 'B'), div('module', 'y'), ch('3')]))
        .toEqual(['part I', 'module 1', '1.1', '1.1.1', '1.2', '1.2.1', 'part II', 'module 1', '1.1', '1.1.1'])
    })
    it('takes parts without modules, and modules without parts', () => {
      expect(read([div('part', 'A'), ch('1'), ch('2'), div('part', 'B'), ch('3')])).toEqual(['part I', '1', '1.1', '2', '2.1', 'part II', '1', '1.1'])
      expect(read([div('module', 'x'), ch('1'), div('module', 'y'), ch('2')])).toEqual(['module 1', '1.1', '1.1.1', 'module 2', '2.1', '2.1.1'])
    })
    it('counts chapters outside modules with the modules', () => {
      expect(read([ch('1'), div('module', 'x'), ch('2'), { ...ch('3'), endsModule: true } as Block, ch('4'), div('module', 'y')]))
        .toEqual(['1', '1.1', 'module 2', '2.1', '2.1.1', '3', '3.1', '4', '4.1', 'module 5'])
    })
    it('counts on from the numbers an author gives', () => {
      expect(read([div('part', 'A', 'III'), div('module', 'x', '0'), ch('1'), div('module', 'y'), ch('2'), div('part', 'B'), div('module', 'z', 'A'), ch('3'), div('module', 'w')]))
        .toEqual(['part III', 'module 0', '0.1', '0.1.1', 'module 1', '1.1', '1.1.1', 'part IV', 'module A', 'A.1', 'A.1.1', 'module 1'])
    })
    it('writes numbers as the handbook says, and takes a chapter’s own number', async () => {
      const { targetsOf } = await import('./documents')
      const { parseLibrary, toBundle } = await import('./file-format')
      const own = (id: string, number: string) => ({ ...ch(id), number }) as Block
      const book: Doc = {
        ...newDoc('handbook'), numbering: { module: 'H{n:00}', chapter: '{module}-{n}' },
        blocks: [div('module', 'x', '0'), ch('1'), div('module', 'y'), own('2', '0'), ch('3'), own('4', '3b'), ch('5'), own('6', 'H07-1'), div('module', 'z', 'HT02'), ch('7'), { ...ch('8'), endsModule: true } as Block],
      }
      const lib: Library = { designs: [a], docs: [one, book], releases: [], pictures: [] }
      const order = readingOrder(lib, book)
      expect(order.flatMap((p) => (p.kind === 'chapter' || p.number !== undefined ? [p.number] : [])))
        .toEqual(['H00', 'H00-1', 'H01', 'H01-0', 'H01-1', 'H01-3b', 'H01-4', 'H07-1', 'HT02', 'HT02-1', '2'])
      expect(targetsOf(order).get('3')).toMatchObject({ number: 'H01-1' })
      expect(order.find((p) => p.kind === 'block' && p.figures.length)).toMatchObject({ figures: ['H00-1.1'], chapter: 'H00-1' })
      const back = parseLibrary(toBundle(lib)).docs[1]
      expect([back.numbering, back.blocks]).toEqual([book.numbering, book.blocks])
    })
    it('does not name the part twice where the number says it', async () => {
      const { targetsOf } = await import('./documents')
      const book: Doc = { ...newDoc('handbook'), numbering: { module: '{part}.{n}' }, blocks: [div('part', 'A'), div('module', 'x'), ch('1'), div('part', 'B'), div('module', 'y'), ch('2'), { ...ch('3'), endsModule: true } as Block] }
      const at = targetsOf(readingOrder({ designs: [a], docs: [one], releases: [], pictures: [] }, book))
      expect(['x', '1', '2', '3'].map((id) => (at.get(id) as { number: string }).number)).toEqual(['I.1', 'I.1.1', 'II.1.1', 'II 2'])
    })
    it('names the part in references where there are several', async () => {
      const { targetsOf } = await import('./documents')
      const two: Doc = { ...newDoc(), id: 'two', blocks: [figure(a)] }
      const at = (blocks: Block[]) => targetsOf(readingOrder({ designs: [a], docs: [one, two], releases: [], pictures: [] }, { ...newDoc('handbook'), blocks }))
      const book = [div('part', 'A'), ch('1'), div('part', 'B'), div('module', 'x'), { type: 'include', id: '2', doc: 'two' } as Block]
      expect(at(book).get('2')).toMatchObject({ number: 'II 1.1' })
      expect(at(book).get('x')).toMatchObject({ number: 'II 1' })
      expect(at(book).get(two.blocks[0].id)).toMatchObject({ numbers: ['II 1.1.1'] })
      expect(at(book.slice(2)).get('2')).toMatchObject({ number: '1.1' })
    })
    it('does not count the divisions of an included document', () => {
      const inner: Doc = { ...newDoc('handbook'), id: 'inner', blocks: [div('module', 'q'), figure(a)] }
      expect(read([div('module', 'x'), { type: 'include', id: 'i', doc: 'inner' }, div('module', 'y')], [inner])).toEqual(['module 1', '1.1', '', '1.1.1', 'module 2'])
    })
    it('lets cross-references point at them, and keeps them in files', async () => {
      const { targetsOf } = await import('./documents')
      const { parseLibrary, toBundle } = await import('./file-format')
      const book: Doc = { ...newDoc('handbook'), blocks: [div('part', 'A', 'III'), div('module', 'x'), { ...ch('1'), endsModule: true } as Block] }
      const lib: Library = { designs: [], docs: [book], releases: [], pictures: [] }
      expect(targetsOf(readingOrder(lib, book)).get('A')).toMatchObject({ kind: 'part', number: 'III' })
      expect(parseLibrary(toBundle(lib)).docs[0].blocks).toEqual(book.blocks)
    })
  })
  it('shows a document that includes itself once', () => {
    const d = newDoc()
    const self: Doc = { ...d, blocks: [{ type: 'include', id: 'i', doc: d.id }, newBlock('paragraph')] }
    expect(readingOrder({ designs: [], docs: [self], releases: [], pictures: [] }, self).map((p) => p.kind)).toEqual(['chapter', 'block'])
  })
})

describe('pictures in the cells of a table', () => {
  const table = { type: 'table' as const, id: 't', rows: [[{ en: 'Symbol' }, { en: 'Meaning' }], [{}, { en: 'Entrance' }], [{}, { en: 'Water' }]] }
  const shot = { picture: 'p1' }
  it('go where they are put, and are gone with their cell', () => {
    const one = withShots(table, 1, 0, (now) => [...now, shot])
    expect(one.shots).toEqual([[], [[shot]]])
    expect(withShots(one, 1, 0, () => [])).toEqual(table)
    expect(trimShots({ ...one, rows: one.rows.slice(0, 1) })).toEqual(table.rows.length ? { ...table, rows: table.rows.slice(0, 1) } : table)
    expect(trimShots({ ...one, rows: one.rows.slice(0, 2) }).shots).toEqual([[], [[shot]]])
  })
  it('belong to the document, and are missed when they are not stored', () => {
    const doc = { ...newDoc('notice'), blocks: [withShots(table, 2, 0, () => [shot])] }
    expect(picturesOf(doc)).toEqual(['p1'])
    expect(missingRefs({ designs: [], docs: [doc], releases: [], pictures: [] }, doc)).toEqual(['t'])
    expect(missingRefs({ designs: [], docs: [doc], releases: [], pictures: [{ id: 'p1', src: '', width: 1, height: 1 }] }, doc)).toEqual([])
  })
})
