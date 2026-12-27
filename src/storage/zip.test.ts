import { deflateRawSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { ZipError, isZip, unzip, zip } from './zip'

const bytes = (s: string) => new TextEncoder().encode(s)
const packed = async (e: Parameters<typeof zip>[0]) => new Uint8Array(await zip(e).arrayBuffer())

it('reads back what it writes, with names in any script', async () => {
  const files = [{ path: 'Buch/kapitel/höhle.json', data: bytes('eins') }, { path: 'empty', data: new Uint8Array() }]
  const data = await packed(files)
  expect(isZip(data)).toBe(true)
  const out = unzip(data)
  expect(out.map((f) => [f.path, f.size])).toEqual([['Buch/kapitel/höhle.json', 4], ['empty', 0]])
  expect(await Promise.all(out.map((f) => f.read()))).toEqual(files.map((f) => f.data))
})

/** A zip file with one packed entry, as other programs write them. */
async function deflated(text: string, claimed = text.length) {
  const raw = deflateRawSync(bytes(text)), stored = await packed([{ path: 'a', data: bytes(text) }])
  const local = stored.slice(0, 31), central = stored.slice(31 + text.length)
  const out = new Uint8Array([...local, ...raw, ...central]), v = new DataView(out.buffer), at = 31 + raw.length
  v.setUint16(at + 10, 8, true); v.setUint32(at + 20, raw.length, true); v.setUint32(at + 24, claimed, true)
  v.setUint32(out.length - 6, at, true)
  return out
}
it('unpacks files that other programs have packed', async () => {
  const text = 'rope '.repeat(5000)
  expect(new TextDecoder().decode(await unzip(await deflated(text))[0].read())).toBe(text)
})
it('refuses damaged files, and those that unpack to more than they say', async () => {
  const data = await packed([{ path: 'a', data: bytes('some words') }])
  expect(() => unzip(data.slice(0, 40))).toThrow(ZipError)
  expect(() => unzip(bytes('PK and no more'))).toThrow(ZipError)
  data[33] ^= 1
  await expect(unzip(data)[0].read()).rejects.toThrow(ZipError)
  await expect(unzip(await deflated('rope '.repeat(5000), 100))[0].read()).rejects.toThrow(ZipError)
})
