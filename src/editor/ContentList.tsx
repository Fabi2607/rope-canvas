import { useRef, useState } from 'react'
import { download } from '../export/files'
import { PackError, type Pack, type PackStyle } from '../model/packs'
import { allPacks, importPack, isBuiltIn, isOn, isStored, isSupplied, packFile, packSource, removePack, setLogo, turnPack, usePacks } from '../packs/content'
import { say, setTool } from './store'

/** Pictures a logo may be: kept small, since a style carries its logo in every document file and web page. */
const LOGO_TYPES = 'image/png,image/jpeg,image/webp,image/svg+xml'
const LOGO_MAX = 1024 * 1024

const asDataUrl = (f: File) => new Promise<string>((done, fail) => {
  const r = new FileReader()
  r.onload = () => done(r.result as string)
  r.onerror = () => fail(r.error)
  r.readAsDataURL(f)
})

function Logo({ pack, s }: { pack: Pack; s: PackStyle }) {
  const file = useRef<HTMLInputElement>(null)
  const put = async (logo: Parameters<typeof setLogo>[2]) => {
    try { await setLogo(pack.id, s.id, logo) } catch (e) { say(e instanceof PackError ? e.message : 'The logo could not be stored.') }
  }
  const choose = async (f: File) => {
    if (!LOGO_TYPES.split(',').includes(f.type)) return say('A logo must be a PNG, JPEG, WebP or SVG picture.')
    if (f.size > LOGO_MAX) return say('That picture is larger than 1 MB. Use a smaller one.')
    await put({ src: await asDataUrl(f), height: s.logo?.height ?? 14, place: s.logo?.place ?? 'left', clear: s.logo?.clear ?? 0 })
  }
  return (
    <div className="pack-style">
      <b>{s.name}</b>
      <span className="hint">{s.about}</span>
      <div className="logo-row">
        {s.logo
          ? <>
              <img src={s.logo.src} alt={`Logo of ${s.name}`} />
              <label>Place <select value={s.logo.place} onChange={(e) => void put({ ...s.logo!, place: e.target.value })}><option value="left">Top left</option><option value="right">Top right</option></select></label>
              <label>Height <select value={s.logo.height} onChange={(e) => void put({ ...s.logo!, height: Number(e.target.value) })}>{[...new Set([8, 10, 12, 14, 18, 22, 28, s.logo.height])].sort((x, y) => x - y).map((h) => <option key={h} value={h}>{h} mm</option>)}</select></label>
              <button onClick={() => void put(null)}>Remove the logo</button>
            </>
          : <button onClick={() => file.current!.click()}>Add a logo…</button>}
        {s.logo && <button onClick={() => file.current!.click()}>Change…</button>}
        <input ref={file} type="file" accept={LOGO_TYPES} hidden aria-label={`Logo for ${s.name}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f) }} />
      </div>
    </div>
  )
}

/** A device picked in the library to be placed may be gone in a moment. */
const putDown = () => setTool('select')

/** The content packs on this device: devices, document styles and examples that are not part of the app itself. */
export function ContentList() {
  // Those turned off are listed too, to turn them on again.
  usePacks()
  const packs = allPacks(), source = packSource()
  const file = useRef<HTMLInputElement>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const open = async (f: File) => {
    try {
      const p = await importPack(await f.text())
      say(`Installed “${p.name}”: ${count(p)}.`)
    } catch (e) { say(e instanceof PackError ? e.message : 'The pack could not be read.') }
  }
  const remove = async (id: string) => { putDown(); await removePack(id); setConfirming(null) }
  return (
    <div className="content-packs">
      <p className="hint">
        Content packs add vendors’ devices to the symbol library, their ropes with the stretch on their labels, styles for notices and handbooks, and examples. They hold data only: drawings, colours, fonts, logos and example designs, checked when they are imported, and they stay on this device.
        Designs and documents keep working without a pack, or with it turned off: its devices show as generic symbols and its styles as the default.
      </p>
      <div className="buttons">
        <button className="primary" onClick={() => file.current!.click()}>Import a content pack</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Content pack file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f) }} />
      </div>
      {source && <source.Panel />}
      {packs.length === 0 && <p className="hint">No content packs installed.</p>}
      <ul className="pack-list">
        {packs.map((p) => {
          const there = isSupplied(p.id), where = there ? `From ${source?.name ?? 'elsewhere'}` : isStored(p.id) ? (isBuiltIn(p.id) ? 'Changed on this device' : 'Imported') : 'Built into this app'
          return (
            <li key={p.id} aria-label={p.name} className={isOn(p.id) ? undefined : 'off'}>
              <div className="pack-head">
                <b>{p.name}</b>
                <span className="hint">{[where, p.version && `version ${p.version}`, count(p)].filter(Boolean).join(' · ')}</span>
                <label className="check"><input type="checkbox" checked={isOn(p.id)} onChange={(e) => { putDown(); turnPack(p.id, e.target.checked) }} />In use</label>
              </div>
              {p.about && <p className="hint">{p.about}</p>}
              {isOn(p.id) && !there && p.styles.map((s) => <Logo key={s.id} pack={p} s={s} />)}
              <div className="buttons">
                <button onClick={() => download(`${p.id}.ropecanvas-pack.json`, packFile(p))}>Export pack file</button>
                {!there && isStored(p.id) && (confirming === p.id
                  ? <button className="danger" onClick={() => void remove(p.id)}>{isBuiltIn(p.id) ? 'Undo the changes' : 'Remove for good'}</button>
                  : <button onClick={() => setConfirming(p.id)}>{isBuiltIn(p.id) ? 'Undo changes…' : 'Remove…'}</button>)}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const some = (n: number, one: string) => n > 0 && `${n} ${one}${n === 1 ? '' : 's'}`
const count = (p: Pack) => [some(p.devices.length, 'device'), some(p.ropes?.length ?? 0, 'rope'), some(p.styles.length, 'style'), some(p.examples.length, 'example')].filter(Boolean).join(', ')
