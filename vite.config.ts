import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { content } from './content.ts'

/** Emits a service worker that precaches every built file, so the app opens with no network. */
function offline(): Plugin {
  return {
    name: 'rope-canvas-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html'), ...readdirSync('public')]
      const hash = createHash('sha256')
      for (const [name, f] of Object.entries(bundle)) hash.update(name).update(f.type === 'chunk' ? f.code : f.source)
      const version = hash.digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'rope-canvas-${version}'
const FILES = ${JSON.stringify([...new Set(files)])}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rope-canvas-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  const key = e.request.mode === 'navigate' ? './' : e.request
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreVary: true })).then((hit) => hit || fetch(e.request)))
})
`,
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [content(), react(), offline()],
  // The simulation's worker (src/simulation/worker.ts).
  worker: { format: 'es', plugins: () => [content()] },
  // A merge or a script rewrites files several times at once: read them when they are complete, or the server keeps an old or empty one.
  server: { watch: { awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 } } },
  // React is found from here for a pack's sources in another repository (npm run pack).
  resolve: { dedupe: ['react', 'react-dom'] },
  test: {
    include: ['*.test.ts', 'tools/folder/*.test.ts', 'src/**/*.test.{ts,tsx}', 'packs/**/*.test.{ts,tsx}', ...(process.env.PACK ? [`${resolve(process.env.PACK)}/**/*.test.{ts,tsx}`] : [])],
    exclude: ['**/node_modules/**'],
  },
} as Parameters<typeof defineConfig>[0])
