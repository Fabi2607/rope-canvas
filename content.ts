import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

/**
 * Parts of the app that show other people's products or retell their publications. Devices and document styles are
 * content packs (packs/): every build can import them, and a part here only installs one in advance.
 * A build leaves out every part that CONTENT does not name: each file below is then
 * replaced by one with empty exports, so nothing of it reaches the bundle.
 */
export const PARTS = {
  'petzl-products': { about: 'the Petzl devices pack, installed in advance', files: { 'src/packs/petzl.ts': { PETZL_PACK: 'null' } } },
  'petzl-caving-tips': { about: 'examples after Petzl caving tech tips', files: { 'src/cases/caving.ts': { CAVING: '[]' } } },
  'petzl-tyrolean-tips': { about: 'examples after the Petzl tyrolean tech tip', files: { 'src/cases/tyrolean.ts': { TYROLEAN: '[]' } } },
  handbook: { about: 'examples after the Cave Rescue handbook', files: { 'src/cases/cave.ts': { CAVE: '[]' } } },
  'local-packs': { about: 'packs from other repositories in packs/local, installed in advance', files: { 'src/packs/local.ts': { LOCAL_PACKS: '[]' } } },
} satisfies Record<string, { about: string; files: Record<string, Record<string, string>> }>
export type Part = keyof typeof PARTS
const ALL = Object.keys(PARTS) as Part[]

/** Reads CONTENT: `all` (also when not set), `none`, or names separated by commas. */
export function chosenParts(value: string | undefined): Part[] {
  const names = (value ?? 'all').split(',').map((s) => s.trim()).filter(Boolean)
  if (names.length === 1 && names[0] === 'all') return ALL
  if (names.length === 1 && names[0] === 'none') return []
  const wrong = names.filter((n) => !ALL.includes(n as Part))
  // A typing error must not decide what is published.
  if (!names.length || wrong.length) throw new Error(`CONTENT: ${wrong.length ? `unknown part ${wrong.join(', ')}` : 'is empty'}. Use all, none, or some of: ${ALL.join(', ')}`)
  return ALL.filter((p) => names.includes(p))
}

export function content(value = process.env.CONTENT): Plugin {
  const parts = chosenParts(value)
  const empty = new Map<string, string>()
  for (const part of ALL) for (const [file, names] of Object.entries(PARTS[part].files)) {
    const path = resolve(import.meta.dirname, file)
    if (!existsSync(path)) throw new Error(`content.ts: ${file} does not exist`)
    for (const name of Object.keys(names)) if (!readFileSync(path, 'utf8').includes(`export const ${name}`)) throw new Error(`content.ts: ${file} does not export ${name}`)
    if (!parts.includes(part)) empty.set(path, Object.entries(names).map(([name, nothing]) => `export const ${name} = ${nothing}`).join('\n'))
  }
  return {
    name: 'rope-canvas-content',
    enforce: 'pre',
    configResolved(config) {
      if (config.command === 'build') config.logger.info(`Content: ${parts.join(', ') || 'our own only'}${empty.size ? `\nLeft out: ${ALL.filter((p) => !parts.includes(p)).join(', ')}` : ''}`)
    },
    load: (id) => empty.get(id.split('?')[0]),
  }
}
