import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PackError, cleanArt, parsePack, toPackFile, withLogo, type Pack, type PackStyle } from './packs'
import { parseFile, toFile } from './file-format'
import { newDesign } from './ops'

describe('drawings from a pack', () => {
  it('keeps plain shapes as they are', () => {
    const art = '<g fill="currentColor" transform="translate(2 3) rotate(10)"><path d="M0 0L10 10Z" stroke="#222" stroke-width="1.3"/><circle cx="1" cy="2" r="3"/></g>'
    expect(cleanArt(art, 'x')).toBe(art)
  })
  it.each([
    ['a script', '<script>alert(1)</script>'],
    ['an event handler', '<path d="M0 0" onload="alert(1)"/>'],
    ['a link', '<a href="https://example.com"><path d="M0 0"/></a>'],
    ['a picture', '<image href="https://example.com/x.png"/>'],
    ['foreign content', '<foreignObject><div/></foreignObject>'],
    ['a style', '<path d="M0 0" style="fill:url(https://example.com)"/>'],
    ['a paint from a file', '<path d="M0 0" fill="url(https://example.com/x.svg#a)"/>'],
    ['text', '<g>hello</g>'],
    ['unclosed elements', '<g><path d="M0 0"/>'],
    ['an entity', '<path d="M0 0&#x3c;"/>'],
  ])('refuses %s', (_, art) => {
    expect(() => cleanArt(art, 'x')).toThrow(PackError)
  })
})

const style: PackStyle = {
  id: 'team', name: 'Team', about: 'Ours.', colors: { accent: '#00784b', warn: '#f59100', headings: '#00784b', text: '#000', soft: '#333', line: '#b2b2b2' },
  fonts: { headings: 'Georgia, serif', body: 'Arial, sans-serif', headingWeight: 700, bodySize: 10, lineHeight: 1.4, titleSize: 22, captionSize: 8, subheadingsInBody: true },
  page: { top: 20, right: 15, bottom: 20, left: 20 }, captions: 'accent', faces: [], titleRule: false, callouts: 'outline',
}
const pack = (p: Partial<Pack> = {}): string => toPackFile({ id: 'team', name: 'Team', about: '', version: '1', devices: [], styles: [style], examples: [], ...p })
const device = { id: 'acme-roll', kind: 'pulley', brand: 'Acme', name: 'Roll', box: [-20, -30, 20, 20], ports: [{ id: 'eye', x: 0, y: -22 }, { id: 'wheel', x: 0, y: 0, r: 12 }], spec: '', art: { back: '<circle r="12"/>' } }

describe('reading a pack', () => {
  it('reads back what it wrote', () => {
    const p = parsePack(pack({ devices: [device as Pack['devices'][number]] }))
    expect(p.styles[0]).toEqual(style)
    expect(p.devices[0]).toMatchObject({ id: 'acme-roll', kind: 'pulley' })
  })
  it('reads ropes with what their labels say, and may hold nothing else', () => {
    const ropes = [{ id: 'acme-line', brand: 'Acme', name: 'Line 11 mm', elongation: 3, spec: 'EN 1891 type A' }, { id: 'acme-lead', brand: 'Acme', name: 'Lead 10 mm', elongation: 8, dynamic: true, spec: '' }]
    expect(parsePack(pack({ styles: [], ropes })).ropes).toEqual(ropes)
    expect(() => parsePack(pack({ ropes: [{ ...ropes[0], elongation: 90 }] }))).toThrow(/static elongation/)
    expect(() => parsePack(pack({ ropes: [ropes[0], ropes[0]] }))).toThrow(/two parts/)
  })
  it('refuses a device whose ports are not those of its symbol, so switching would drop a rope', () => {
    expect(() => parsePack(pack({ devices: [{ ...device, ports: [{ id: 'eye', x: 0, y: 0 }] } as Pack['devices'][number]] }))).toThrow(/other ports/)
    expect(() => parsePack(pack({ devices: [{ ...device, kind: 'warp-drive' } as Pack['devices'][number]] }))).toThrow(/does not have/)
  })
  it('takes eyes of a product’s own besides the ports of its symbol', () => {
    const port = (id: string) => ({ id, x: 0, y: 0 }), trolley = (...ports: object[]) => pack({ devices: [{ ...device, kind: 'trolley', ports } as unknown as Pack['devices'][number]] })
    const own = ['left', 'right', 'eye', 'eye-left', 'eye-right', 'top'].map(port)
    expect(parsePack(trolley(...own, { ...port('outer'), hole: 4 })).devices[0].ports.at(-1)).toMatchObject({ id: 'outer', hole: 4 })
    expect(() => parsePack(trolley(...own, port('outer')))).toThrow(/other ports/)
    expect(() => parsePack(trolley(...own, port('top')))).toThrow(/other ports/)
    expect(() => parsePack(trolley(...own.slice(1), { ...port('outer'), hole: 4 }))).toThrow(/other ports/)
  })
  it('reads the way of a rope through a device, and refuses one that names no port of it', () => {
    const way = { ports: ['wheel'], line: [[0, -20], [3, 4, 'front'], [0, 20, 'clip']], spur: [[0, -20], [0, 20]] }
    const read = (over: object) => parsePack(pack({ devices: [{ ...device, listed: 'T1', way: { ...way, ...over } } as unknown as Pack['devices'][number]] })).devices[0]
    expect(read({})).toMatchObject({ way, listed: 'T1' })
    for (const bad of [{ ports: ['handle'] }, { ports: [] }, { line: [[0, 0]] }, { line: [[0, 0], [1, 1, 'above']] }, { spur: [[0, 0], ['x', 1]] }]) expect(() => read(bad), JSON.stringify(bad)).toThrow(PackError)
  })
  it.each([
    ['a colour that is CSS', { colors: { ...style.colors, accent: 'red; } body { display: none' } }],
    ['a font stack that leaves its rule', { fonts: { ...style.fonts, body: 'Arial; } * { background: url(https://example.com)' } }],
    ['a font from the network', { faces: [{ family: 'X', weight: 400, style: 'normal', src: 'https://example.com/x.woff2' }] }],
    ['a logo from the network', { logo: { src: 'https://example.com/logo.png', height: 10, place: 'left' } }],
    ['page art with a script', { backdrop: { first: '<script/>' } }],
    ['cover art with a script', { backdrop: { cover: '<script/>' } }],
    ['chapter art that loads a picture', { backdrop: { chapter: '<image href="https://example.com/x.png"/>' } }],
  ])('refuses %s', (_, change) => {
    expect(() => parsePack(pack({ styles: [{ ...style, ...change } as PackStyle] }))).toThrow(PackError)
  })
  it('reads page art for each kind of page', () => {
    const backdrop = { first: '<rect width="210" height="10"/>', cover: '<rect width="210" height="297"/>', chapter: '<circle cx="105" cy="40" r="20"/>' }
    expect(parsePack(pack({ styles: [{ ...style, backdrop }] })).styles[0].backdrop).toEqual(backdrop)
  })
  it('reads the cover, the chapter openers and the lead a style sets, and refuses sizes out of range', () => {
    const page = { blocks: ['facts' as const, 'picture' as const], count: 2 }
    const set = { cover: { titleSize: 34, lineHeight: 1.24, logoHeight: 20, pictureHeight: 160 }, chapters: { look: 'plain' as const, size: 30, lineHeight: 1.2, page }, lead: { size: 12, lineHeight: 1.46, weight: 300 } }
    expect(parsePack(pack({ styles: [{ ...style, ...set }] })).styles[0]).toMatchObject(set)
    const chapters = (p: unknown) => pack({ styles: [{ ...style, chapters: { ...set.chapters, page: p as typeof page } }] })
    expect(() => parsePack(chapters({ blocks: ['include'], count: 2 }))).toThrow(/cannot stand there \(include\)/)
    expect(() => parsePack(chapters({ blocks: [], count: 2 }))).toThrow(/names no blocks/)
    expect(() => parsePack(chapters({ blocks: ['facts'], count: 9 }))).toThrow(PackError)
    expect(() => parsePack(chapters(true))).toThrow(PackError)
    expect(() => parsePack(pack({ styles: [{ ...style, cover: { ...set.cover, titleSize: 200 } }] }))).toThrow(PackError)
    expect(() => parsePack(pack({ styles: [{ ...style, chapters: { ...set.chapters, size: 2 } }] }))).toThrow(PackError)
    expect(() => parsePack(pack({ styles: [{ ...style, lead: { ...set.lead, weight: 5000 } }] }))).toThrow(PackError)
  })
  it('reads examples as project files are read, and refuses one that is not a drawing', () => {
    const design = { ...newDesign('Lowering'), id: 'd1' }
    const p = parsePack(pack({ examples: [{ id: 'lower', group: 'Lowering', source: 'Ours', design }] }))
    expect(p.examples[0]).toMatchObject({ id: 'lower', group: 'Lowering', source: 'Ours' })
    expect(p.examples[0].design).toEqual(parseFile(toFile(design)))
    expect(() => parsePack(pack({ examples: [{ id: 'x', group: 'G', source: '', design: 'nope' }] as unknown as Pack['examples'] }))).toThrow(/no drawing/)
    expect(() => parsePack(pack({ examples: [{ id: 'x', group: '', source: '', design }] }))).toThrow(PackError)
  })
  it('reads the made-up pack the tests use', () => {
    const p = parsePack(readFileSync('e2e/fixtures/test-content.ropecanvas-pack.json', 'utf8'))
    expect([p.devices.length, p.styles.length, p.examples.length]).toEqual([1, 1, 1])
  })
  it('refuses what is not a pack, and two parts with one id', () => {
    expect(() => parsePack('{"format":"ropecanvas","design":{}}')).toThrow(/not a content pack/)
    expect(() => parsePack(pack({ styles: [style, style] }))).toThrow(/two parts/)
  })
  it('takes a logo only as a picture inside the pack', () => {
    const src = 'data:image/png;base64,iVBORw0KGgo='
    expect(withLogo(style, { src, height: 12, place: 'right' }).logo).toEqual({ src, height: 12, place: 'right', clear: 0 })
    expect(() => withLogo(style, { src: 'javascript:alert(1)' })).toThrow(PackError)
    expect(withLogo({ ...style, logo: { src, height: 12, place: 'left', clear: 0.17 } }, null)).not.toHaveProperty('logo')
  })
})
