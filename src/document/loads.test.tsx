import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { zRigExample } from '../examples/z-rig'
import { newBlock, newDoc, type Block, type Library } from '../model/documents'
import { parseLibrary, toBundle } from '../model/file-format'
import type { Gear, Lang } from '../model/types'
import { DocumentView } from './DocumentView'
import { frameOf, loadsNote } from './loads'

const design = zRigExample(), [, haul] = design.steps
const pulls = (pull: number) => ({ ...haul, items: haul.items.map((i) => (i.id === 'haul1' ? ({ ...i, load: { pull } } as Gear) : i)) })
const lib = (...blocks: Block[]): Library => ({ designs: [design], docs: [{ ...newDoc(), id: 'd', blocks }], releases: [], pictures: [] })
const html = (block: Block, lang: Lang = 'en') => { const l = lib(block); return renderToStaticMarkup(<DocumentView doc={l.docs[0]} lib={l} lang={lang} />) }

describe('forces in documents', () => {
  const figure = { ...newBlock('figure', { design: design.id, step: haul.id }), loads: 'drawn' } as Block
  it('shows them where asked, in the language of the document', () => {
    expect(html({ ...figure, loads: undefined } as Block)).not.toContain('class="forces"')
    expect(html(figure)).toContain('0.56 kN')
    expect(html(figure)).toContain('190 kg')
    expect(html(figure, 'de')).toContain('0,56 kN')
    expect(html(figure, 'de')).toContain('Kräfte geschätzt')
    expect(html({ type: 'method', id: 'm', design: design.id, loads: 'rest' }).match(/class="forces"/g)).toHaveLength(design.steps.length)
    expect(html({ type: 'compare', id: 'c', figures: [{ ref: { design: design.id, step: haul.id }, caption: {}, loads: 'rest' }, { ref: { design: design.id, step: haul.id }, caption: {} }] }).match(/class="forces"/g)).toHaveLength(1)
  })
  it('shows the kinds that were chosen, and says what dark labels are', () => {
    const only = (shows: string[]) => html({ ...figure, shows } as Block, 'de')
    expect(only(['ropes'])).not.toContain('class="pull"')
    expect(only(['ropes'])).not.toContain('Dunkle Felder')
    expect(only(['devices'])).toContain('tag through')
    expect(only(['devices'])).toContain('Dunkle Felder')
    const kept = (shows: unknown) => { const b = parseLibrary(toBundle(lib({ ...figure, shows } as Block))).docs[0].blocks[0]; return 'shows' in b ? b.shows : undefined }
    expect(kept(['connectors', 'ropes', 'red'])).toEqual(['ropes', 'connectors'])
    expect(kept([])).toEqual([])
    expect(kept(['anchors', 'ropes'])).toBeUndefined()
  })
  it('says when the system is only shown held back', () => {
    expect(loadsNote(haul, 'en')).not.toContain('Pull:')
    expect(loadsNote(pulls(1.5), 'en')).toMatch(/Pull: 1\.5 kN\. Loads set off/)
    expect(loadsNote(pulls(1.5), 'de')).toContain('Breite Pfeile')
    expect(loadsNote(haul, 'de')).not.toContain('Breite Pfeile')
    expect(loadsNote(pulls(0), 'de')).toContain('Lasten bewegen sich ein kurzes Stück und kommen wieder zur Ruhe')
    expect(loadsNote({ ...haul, items: [] }, 'en')).toBeNull()
  })
  it('draws them larger where the figure is smaller on paper, and keeps a crop', () => {
    const shot = [{ design, step: haul, loads: 'drawn' as const }], wide = frameOf(shot, [182, 120], 'en')!, narrow = frameOf(shot, [57, 120], 'en')!
    expect(narrow.px).toBeGreaterThan(2 * wide.px)
    const crop = { x: 0, y: 0, w: 100, h: 80 }
    expect(frameOf(shot, [182, 120], 'en', crop)!.box).toEqual(crop)
  })
  it('keeps the choice in a file', () => {
    const all: Block[] = [figure, { type: 'method', id: 'm', design: design.id, loads: 'rest' }, { type: 'compare', id: 'c', figures: [{ ref: { design: design.id, step: haul.id }, caption: {}, loads: 'rest' }] }]
    const l = lib(...all), back = parseLibrary(toBundle(l)).docs[0].blocks
    expect(back.map((b) => (b.type === 'compare' ? b.figures[0].loads : 'loads' in b && b.loads))).toEqual(['drawn', 'rest', 'rest'])
    expect('loads' in parseLibrary(toBundle(lib({ ...figure, loads: 'red' } as unknown as Block))).docs[0].blocks[0]).toBe(false)
  })
})
