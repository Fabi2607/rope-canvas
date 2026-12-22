import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { stepSvg } from '../export/render'
import { toFile } from '../model/file-format'
import { checkCases } from './checks'
import { CASES } from './index'

it('covers every figure once', () => {
  expect(CASES).toHaveLength(10)
  expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length)
})

checkCases(CASES)

// `npm run cases` writes the drawings for looking at them, and project files to open in the app.
if (process.env.CASES_OUT) it('writes the gallery', () => {
  const out = process.env.CASES_OUT!
  mkdirSync(out, { recursive: true })
  for (const c of CASES) writeFileSync(`${out}/${c.id}.ropecanvas.json`, toFile(c.design))
  const part = (c: (typeof CASES)[number]) => `<section id="${c.id}"><h2>${c.design.title}</h2><p>${c.source}, ${c.figure}${c.simplified ? `. Simplified: ${c.simplified}` : ''}</p><div>${c.design.steps.map((s) => `<figure>${stepSvg(c.design, s).replace(/^<\?xml.*\?>\n/, '').replace(/id="s/g, `id="${c.id}${c.design.steps.indexOf(s)}s`).replace(/url\(#s/g, `url(#${c.id}${c.design.steps.indexOf(s)}s`)}<figcaption>${s.title}</figcaption></figure>`).join('')}</div></section>`
  writeFileSync(`${out}/index.html`, `<!doctype html><meta charset="utf-8"><title>RopeCanvas reference cases</title><style>body{font:15px sans-serif;margin:24px}h2{margin:28px 0 0;font-size:18px}p{margin:2px 0 8px;color:#555}div{display:flex;flex-wrap:wrap;gap:14px;align-items:end}figure{margin:0}svg{height:260px;width:auto;max-width:640px;border:1px solid #ddd}</style><h1>Reference cases</h1>${CASES.map(part).join('')}`)
})
