// Draws the PNG app icons in public/ from the mark in icon.svg: `npm run icons`.
// Phones want PNG files: Android a full-bleed "maskable" one it cuts to its own shape,
// iOS an opaque square it rounds itself.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'

const INK = '#1d2329'
const MARK = '<path d="M19 58V28a13 13 0 0 1 26 0v30" fill="none" stroke="#fff" stroke-width="6"/><circle cx="32" cy="28" r="8" fill="#d4252a"/>'
// The arch stands on the bottom edge of the rounded icon, as in icon.svg.
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${INK}"/>${MARK}</svg>`
// Full bleed, with the arch kept inside the central circle that every mask shape leaves.
const square = (scale: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${INK}"/><g transform="translate(32 33) scale(${scale}) translate(-32 -40)">${MARK}</g></svg>`

const ICONS: [file: string, size: number, svg: string][] = [
  ['icon-192.png', 192, rounded],
  ['icon-512.png', 512, rounded],
  ['icon-maskable-512.png', 512, square(0.74)],
  ['apple-touch-icon.png', 180, square(0.8)],
]

const browser = await chromium.launch()
try {
  for (const [file, size, svg] of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
    writeFileSync(`public/${file}`, await page.screenshot({ omitBackground: true }))
    await page.close()
    console.log(`public/${file}`)
  }
} finally {
  await browser.close()
}
