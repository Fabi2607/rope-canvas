import { renderToStaticMarkup } from 'react-dom/server'
import type { Pack } from '../../src/model/packs'
import { PETZL_ART } from './art'
import { PETZL } from './devices'

/** Markup of a drawing, without the wrapper React needs to render it. */
const markup = (node: React.ReactNode) => (node ? renderToStaticMarkup(<svg>{node}</svg>).replace(/^<svg>|<\/svg>$/g, '') : undefined)

/** Petzl devices as versions of our generic symbols, with our own drawings of them (no logos or markings). */
export function petzlPack(version: string): Pack {
  return {
    id: 'petzl', name: 'Petzl devices', version,
    about: 'Petzl carabiners, pulleys, descenders, ascenders, rope clamps and stretchers as versions of the generic symbols, drawn for RopeCanvas from Petzl’s product views and specifications, without logos or markings. Not made or endorsed by Petzl.',
    devices: PETZL.map((p) => {
      const art = PETZL_ART[p.id] ?? {}
      return { id: p.id, kind: p.kind, brand: p.brand, name: p.name, box: p.box, ports: p.ports, spec: p.spec, art: { ...(art.back ? { back: markup(art.back) } : {}), ...(art.front ? { front: markup(art.front) } : {}) } }
    }),
    styles: [],
  }
}
