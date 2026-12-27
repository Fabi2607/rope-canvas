import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { content } from '../content.ts'

const out = resolve(import.meta.dirname, 'build/ropecanvas/js')

/**
 * Two builds, chosen with --mode: `app` is RopeCanvas with the bar for Nextcloud, `files` the script for Nextcloud's
 * Files. Neither contains content packs, as with the public build.
 */
export default defineConfig(({ mode }) => ({
  root: import.meta.dirname,
  base: './',
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [content('none'), react()],
  worker: { format: 'es', plugins: () => [content('none')] },
  resolve: { dedupe: ['react', 'react-dom'] },
  build: mode === 'files'
    ? { outDir: out, emptyOutDir: false, lib: { entry: 'src/files.ts', formats: ['es'], fileName: () => 'files.mjs' } }
    // Nextcloud's page is made by PHP: it finds the names of the files in the manifest. It trusts what a script imports, but not preload links.
    : { outDir: out, emptyOutDir: true, manifest: 'manifest.json', modulePreload: false, rollupOptions: { input: resolve(import.meta.dirname, 'src/main.tsx') } },
}))
