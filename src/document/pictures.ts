import { pictureId, type Picture } from '../model/documents'

/** Long side of a stored picture, in pixels: sharp on an A4 page at 300 dpi across the column. */
export const MAX_SIDE = 2000
/** A picture file larger than this is refused before it is read. */
export const MAX_FILE = 30 * 1024 * 1024

/**
 * Reads a picture file, scales it down to `MAX_SIDE` and stores it as a data URL: JPEG for photos, PNG where it has
 * transparency. The picture is drawn on a canvas, so whatever the file holds besides its pixels (location, camera,
 * other metadata) is left behind.
 */
export async function readPicture(file: Blob): Promise<Picture> {
  if (file.size > MAX_FILE) throw new Error('That picture file is larger than 30 MB.')
  if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)) throw new Error('Choose a PNG, JPEG, WebP, GIF or BMP picture.')
  const image = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
  const width = Math.max(1, Math.round(image.width * scale)), height = Math.max(1, Math.round(image.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  g.drawImage(image, 0, 0, width, height)
  image.close()
  const src = hasTransparency(g, width, height) ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85)
  return { id: pictureId(src), src, width, height }
}

function hasTransparency(g: CanvasRenderingContext2D, width: number, height: number): boolean {
  const data = g.getImageData(0, 0, width, height).data
  for (let i = 3; i < data.length; i += 4 * 7) if (data[i] < 250) return true
  return false
}
