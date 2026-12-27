/** Reading and writing zip files: a folder as one file, for browsers that cannot write to a folder. */

export interface ZipEntry { path: string; data: Uint8Array }
export class ZipError extends Error {}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n })
function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** The files are stored as they are: nearly all of it is pictures, which do not get smaller. */
export function zip(entries: readonly ZipEntry[], now = new Date()): Blob {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const parts: BlobPart[] = [], index: Uint8Array<ArrayBuffer>[] = []
  let at = 0
  for (const { path, data } of entries) {
    const name = new TextEncoder().encode(path), crc = crc32(data)
    // What both headers of a file have in common: version, UTF-8 names, stored, when, checksum, sizes, length of the name.
    const common = (v: DataView, o: number) => {
      v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, date, true)
      v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, name.length, true)
    }
    const local = new Uint8Array(30 + name.length), l = new DataView(local.buffer)
    l.setUint32(0, 0x04034b50, true); common(l, 4); local.set(name, 30)
    const central = new Uint8Array(46 + name.length), c = new DataView(central.buffer)
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); common(c, 6); c.setUint32(42, at, true); central.set(name, 46)
    parts.push(local, data as Uint8Array<ArrayBuffer>)
    index.push(central)
    at += local.length + data.length
  }
  const size = index.reduce((n, x) => n + x.length, 0), end = new DataView(new ArrayBuffer(22))
  if (entries.length > 0xffff || at + size > 0xffffffff) throw new ZipError('This is too large for a zip file.')
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true)
  return new Blob([...parts, ...index, end.buffer], { type: 'application/zip' })
}

export const isZip = (data: Uint8Array): boolean => data[0] === 0x50 && data[1] === 0x4b && data[2] === 3 && data[3] === 4
const BROKEN = 'This zip file cannot be read. It may be damaged or incomplete.'
/** More than any handbook needs, and less than would bring the browser down. */
const MOST = 1024 ** 3

/** Lists a zip file. The content of each file is unpacked when asked for. */
export function unzip(data: Uint8Array): { path: string; size: number; read: () => Promise<Uint8Array> }[] {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength)
  try {
    let end = data.length - 22
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--
    if (end < 0) throw new ZipError(BROKEN)
    const out: ReturnType<typeof unzip> = []
    let at = v.getUint32(end + 16, true), total = 0
    for (let n = v.getUint16(end + 10, true); n > 0; n--) {
      if (v.getUint32(at, true) !== 0x02014b50) throw new ZipError(BROKEN)
      const flags = v.getUint16(at + 8, true), method = v.getUint16(at + 10, true), crc = v.getUint32(at + 16, true)
      const packed = v.getUint32(at + 20, true), size = v.getUint32(at + 24, true), nameLength = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true)
      const path = new TextDecoder().decode(data.subarray(at + 46, at + 46 + nameLength)).replace(/\\/g, '/')
      at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true)
      if (path.endsWith('/')) continue
      if ((total += size) > MOST) throw new ZipError('This zip file is too large.')
      const read = async (): Promise<Uint8Array> => {
        if (flags & 1 || (method !== 0 && method !== 8)) throw new ZipError('This zip file is encrypted or packed in a way that cannot be read here.')
        if (local + 30 > data.length || v.getUint32(local, true) !== 0x04034b50) throw new ZipError(BROKEN)
        const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
        const raw = data.subarray(from, from + packed)
        const content = method === 0 ? raw : await inflate(raw, size)
        if (content.length !== size || crc32(content) !== crc) throw new ZipError(BROKEN)
        return content
      }
      out.push({ path, size, read })
    }
    return out
  } catch (e) { throw e instanceof ZipError ? e : new ZipError(BROKEN) }
}

/** Stops at the size the file is said to have: one that unpacks to more is damaged, or meant to do harm. */
async function inflate(raw: Uint8Array, size: number): Promise<Uint8Array> {
  const out = new Uint8Array(size)
  let at = 0
  const reader = new Blob([raw as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return at === size ? out : out.subarray(0, at)
      if (at + value.length > size) { void reader.cancel(); throw new ZipError(BROKEN) }
      out.set(value, at)
      at += value.length
    }
  } catch { throw new ZipError(BROKEN) }
}
