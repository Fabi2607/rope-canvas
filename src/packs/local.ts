// Packs kept outside this repository, such as an organisation's own style, put in packs/local by `npm run pack` (ignored
// by Git). The full build installs them in advance; a build without the local-packs part leaves them out (content.ts).
const files = import.meta.glob<string>('../../packs/local/*.ropecanvas-pack.json', { query: '?raw', import: 'default', eager: true })

export const LOCAL_PACKS: string[] = Object.values(files)
