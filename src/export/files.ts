import { toFile } from '../model/file-format'
import { markExported } from '../storage/db'
import type { Design, Step } from '../model/types'
import { stepBox, stepSvg } from './render'

export const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ropecanvas'

export function download(name: string, data: Blob): void {
  const url = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const stepName = (d: Design, s: Step) => `${slug(d.title)}-step-${d.steps.indexOf(s) + 1}`

/** A project file with the design, saying which states of it have been exchanged (see model/exchange.ts). */
export async function exportJson(d: Design): Promise<void> {
  const known = await markExported([{ of: 'design', item: d }])
  download(`${slug(d.title)}.ropecanvas.json`, new Blob([toFile(d, known)], { type: 'application/json' }))
}
export const exportSvg = (d: Design, s: Step) => download(`${stepName(d, s)}.svg`, new Blob([stepSvg(d, s)], { type: 'image/svg+xml' }))

export async function exportPng(d: Design, s: Step): Promise<void> {
  const box = stepBox(d, s)
  // Print quality, capped to a canvas size every browser accepts.
  const scale = Math.min(3, 8000 / Math.max(box.w, box.h))
  const url = URL.createObjectURL(new Blob([stepSvg(d, s)], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(box.w * scale)
    canvas.height = Math.round(box.h * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
    if (!blob) throw new Error('The browser could not create the PNG.')
    download(`${stepName(d, s)}.png`, blob)
  } finally {
    URL.revokeObjectURL(url)
  }
}
