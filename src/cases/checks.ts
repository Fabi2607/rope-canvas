/// <reference types="node" />
// Test helpers: only tests import this.
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { stepSvg } from '../export/render'
import { gearType } from '../model/catalog'
import { findPort, itemsBox, resolveNodes, ropeShape } from '../model/geometry'
import { parseFile, toFile } from '../model/file-format'
import { equipment } from '../model/ops'
import type { Gear, Rope, Step } from '../model/types'
import { PX_PER_M, type Case } from './kit'

const ropes = (s: Step) => s.items.filter((i): i is Rope => i.type === 'rope')
/** The line of a tyrolean; a drawing with several kinds of rope numbers them. */
const isLine = (r: Rope) => /^line(-\d+)?$/.test(r.id)
const gearIn = (s: Step) => s.items.filter((i): i is Gear => i.type === 'gear')

/** Strands pulling on a set of gear: two per sheave, one per tied end, one where a clamp grips. */
function strandsOn(s: Step, ids: string[]): number {
  const clamps = gearIn(s).filter((g) => ids.includes(g.id) && gearType(g.kind)?.category === 'Rope grabs').length
  // Cords only link gear together; they are not part of the tackle.
  const outer = ropes(s).filter((r) => r.weight === 'rope')
  return clamps + outer.flatMap((r) => r.nodes.map((n, i) => (n.attach && ids.includes(n.attach.gear) ? (i > 0 && i < r.nodes.length - 1 ? 2 : 1) : 0))).reduce<number>((a, b) => a + b, 0)
}

/**
 * The checks every reference case passes: known symbols and attachments, rope around sheaves, words and values of the
 * figure, saving, and the rigging facts it states. Content packs run them on their own cases too.
 */
export function checkCases(cases: Case[]): void {
  describe.each(cases)('$source $figure: $id', (c) => {
    const svgs = c.design.steps.map((s) => stepSvg(c.design, s))

    it('draws with known symbols and valid attachments', () => {
      for (const s of c.design.steps) {
        expect(new Set(s.items.map((i) => i.id)).size, `${s.title}: ids`).toBe(s.items.length)
        for (const g of gearIn(s)) expect(gearType(g.kind), g.kind).toBeDefined()
        for (const r of ropes(s)) for (const n of r.nodes) if (n.attach) expect(findPort(s.items, n.attach), `${s.title}: ${r.id}`).toBeDefined()
        const box = itemsBox(s.items)!
        expect([box.x, box.y, box.w, box.h].every(Number.isFinite)).toBe(true)
      }
      for (const svg of svgs) expect(svg).not.toMatch(/NaN|undefined|Infinity/)
    })

    it('wraps rope around every sheave without cutting through it', () => {
      for (const s of c.design.steps) for (const r of ropes(s)) {
        const nodes = resolveNodes(r, s.items)
        const shape = ropeShape(nodes)
        nodes.forEach((n, i) => {
          if (!n.r) return
          // Only the strands that meet this sheave; others may pass in front of it.
          const near = shape.samples.filter((_, k) => shape.segmentOf[k] === i || shape.segmentOf[k] === i - 1).map((p) => Math.hypot(p.x - n.x, p.y - n.y))
          expect(Math.min(...near), `${s.title}: ${r.id} node ${i}`).toBeGreaterThan(n.r - 0.5)
          expect(Math.min(...near), `${s.title}: ${r.id} node ${i}`).toBeLessThan(n.r + 0.5)
        })
      }
    })

    it('explains every step and runs the line under a carriage', () => {
      for (const s of c.design.steps) {
        if (c.id !== 'legend') expect(s.text, s.title).not.toBe('')
        const line = ropes(s).find((r) => isLine(r))
        const at = line?.nodes.findIndex((n) => n.attach?.gear === 'carriage') ?? -1
        if (!line || at < 0) continue
        const nodes = resolveNodes(line, s.items)
        const shape = ropeShape(nodes)
        const near = shape.samples.filter((p) => Math.hypot(p.x - nodes[at].x, p.y - nodes[at].y) < nodes[at].r + 1)
        expect(Math.min(...near.map((p) => p.y)), s.title).toBeGreaterThan(nodes[at].y)
      }
    })

    it('shows the words and values of the figure', () => {
      const all = svgs.join('').replaceAll('&#x27;', "'")
      // Multi-line text is split into spans.
      for (const t of c.shows) expect(all).toContain(t.replace(/(?<!&lt|&gt) < /g, ' &lt; '))
    })

    it('survives saving to a project file', () => {
      const again = parseFile(toFile(c.design))
      expect(again.steps.map((s) => stepSvg(again, s))).toEqual(svgs)
      expect(equipment(again)).toEqual(equipment(c.design))
    })

    ;[c.strands ?? []].flat().forEach((strands, i) => strands && it(`has ${strands.count} strands on the moving gear in step ${i + 1}`, () => {
      expect(strandsOn(c.design.steps[i], strands.moving)).toBe(strands.count)
    }))

    if (c.sag) it('draws the sag to scale', () => {
      c.sag!.forEach((sag, i) => {
        if (sag === null) return
        const s = c.design.steps[i]
        const line = ropes(s).find((r) => isLine(r))!
        const nodes = resolveNodes(line, s.items)
        const shape = ropeShape(nodes)
        const loadedPart = shape.samples.filter((_, k) => shape.segmentOf[k] < nodes.length - 2)
        expect((Math.max(...loadedPart.map((p) => p.y)) - s.items.find((x): x is Gear => x.id === 'far-clip')!.y) / PX_PER_M).toBeCloseTo(sag, 1)
      })
    })
  })

  // `npm run cases` writes the drawings for looking at them, and project files to open in the app.
  if (process.env.CASES_OUT) it('writes the gallery', () => {
    const out = process.env.CASES_OUT!
    mkdirSync(out, { recursive: true })
    for (const c of cases) writeFileSync(`${out}/${c.id}.ropecanvas.json`, toFile(c.design))
    const part = (c: (typeof cases)[number]) => `<section id="${c.id}"><h2>${c.design.title}</h2><p>${c.source}, ${c.figure}${c.simplified ? `. Simplified: ${c.simplified}` : ''}</p><div>${c.design.steps.map((s) => `<figure>${stepSvg(c.design, s).replace(/^<\?xml.*\?>\n/, '').replace(/id="s/g, `id="${c.id}${c.design.steps.indexOf(s)}s`).replace(/url\(#s/g, `url(#${c.id}${c.design.steps.indexOf(s)}s`)}<figcaption>${s.title}</figcaption></figure>`).join('')}</div></section>`
    writeFileSync(`${out}/index.html`, `<!doctype html><meta charset="utf-8"><title>RopeCanvas reference cases</title><style>body{font:15px sans-serif;margin:24px}h2{margin:28px 0 0;font-size:18px}p{margin:2px 0 8px;color:#555}div{display:flex;flex-wrap:wrap;gap:14px;align-items:end}figure{margin:0}svg{height:260px;width:auto;max-width:640px;border:1px solid #ddd}</style><h1>Reference cases</h1>${cases.map(part).join('')}`)
  })
}
