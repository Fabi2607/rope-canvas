import { useEffect, useState } from 'react'
import { LOAD_LIMITS } from '../model/file-format'
import { gearName, ropeProductOf } from '../model/products'
import { fromLabel, toLabel } from '../model/stretch'
import type { Gear, GearLoad, Item, Rope, RopeLoad } from '../model/types'
import { gearType } from '../model/catalog'
import type { Loads } from '../simulation/loads'
import { useLoads } from './use-loads'
import type { Hand } from '../simulation/network'
import { usualStretch, canGrip, canPull, captures, efficiencyOf, grips, massOf, standsFirm } from '../simulation/network'
import { kN, speedUp } from '../draw/Forces'
import { LeftOut, LoadHelp } from './LoadHelp'
import { ForceKinds } from './ForceKinds'
import { RopeKind } from './RopeKind'
import { designOf, editItem, set, showForces, stepOf, useStore } from './store'

/** A number that may be left empty, for the usual value. */
function Amount({ label, unit, value, usual, limits, onChange }: { label: string; unit: string; value?: number; usual?: string; limits: readonly [number, number]; onChange: (v?: number) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value))
  useEffect(() => { setText((t) => (Number(t.replace(',', '.')) === value && t !== '' ? t : value === undefined ? '' : String(value))) }, [value])
  const put = (t: string) => {
    setText(t)
    const n = Number(t.replace(',', '.'))
    if (t.trim() === '') onChange(undefined)
    else if (Number.isFinite(n) && n >= limits[0] && n <= limits[1]) onChange(n)
  }
  return <label className="field"><span>{label} ({unit})</span><input inputMode="decimal" value={text} placeholder={usual} onChange={(e) => put(e.target.value)} onBlur={() => setText(value === undefined ? '' : String(value))} /></label>
}
const clean = <T extends object>(l: T): T | undefined => { const e = Object.entries(l).filter(([, v]) => v !== undefined); return e.length ? (Object.fromEntries(e) as T) : undefined }
function change(item: Gear, patch: GearLoad, key: string): void
function change(item: Rope, patch: RopeLoad, key: string): void
function change(item: Gear | Rope, patch: GearLoad & RopeLoad, key: string): void {
  const load = clean({ ...item.load, ...patch }), undo = `load ${key} ${item.id}`
  if (item.type === 'gear') editItem<Gear>(item.id, { load }, undo)
  else editItem<Rope>(item.id, { load }, undo)
}

const nameOf = (i: Item | undefined): string => (i?.type === 'gear' ? i.label || gearName(i) : i?.type === 'rope' ? i.label || ropeProductOf(i)?.name || (i.weight === 'tape' ? 'Webbing' : i.weight === 'cord' ? 'Cord' : 'Rope') : '')
/** Names, with a number where several are the same. */
function names(items: Item[]): (id: string) => string {
  const all = items.filter((i) => (i.type === 'gear' || i.type === 'rope') && !i.ghost), count = new Map<string, number>()
  all.forEach((i) => count.set(nameOf(i), (count.get(nameOf(i)) ?? 0) + 1))
  const seen = new Map<string, number>()
  const by = new Map(all.map((i) => { const n = nameOf(i), k = (seen.get(n) ?? 0) + 1; seen.set(n, k); return [i.id, count.get(n)! > 1 ? `${n} ${k}` : n] }))
  return (id) => by.get(id) ?? ''
}

export function LoadPanel() {
  const s = useStore(), { items } = stepOf(s), { loads, old } = useLoads(items, `${designOf(s).id} ${s.stepId}`), name = names(items)
  const one = s.selected.size === 1 ? items.find((i) => s.selected.has(i.id)) : undefined
  return (
    <aside className={`inspector load-panel${old ? ' old' : ''}`} aria-label="Simulation" aria-busy={old || !loads}>
      {one?.type === 'gear' || one?.type === 'rope' ? <>
        <fieldset className="plain" disabled={!!s.viewing}>
          {one.type === 'gear' ? <GearLoads key={one.id} g={one} loads={loads} name={name(one.id)} /> : <RopeLoads key={one.id} r={one} loads={loads} name={name(one.id)} />}
        </fieldset>
        <Back />
      </> : loads ? <Overview loads={loads} name={name} items={items} /> : <><h2>Simulation</h2><Working /></>}
    </aside>
  )
}

const Pick = ({ id, children }: { id: string; children: string }) => <button onClick={() => set({ selected: new Set([id]) })}>{children}</button>
const Back = () => <button onClick={() => set({ selected: new Set() })}>Overview</button>

/** Sets how hard a hand pulls; without a value it holds. */
function pullWith(hand: Hand, items: Item[], pull?: number): void {
  const i = items.find((x) => x.id === (hand.gear ?? hand.rope))
  if (i?.type === 'gear') change(i, { pull }, 'pull')
  if (i?.type === 'rope') change(i, { [hand.id.endsWith('/start') ? 'start' : 'end']: pull }, 'pull')
}

/** What the pulls that were entered do, and what holds. */
function Outcome({ loads, name, items }: { loads: Loads; name: (id: string) => string; items: Item[] }) {
  const { pulls, moving, shifted, holding } = loads, { viewing } = useStore()
  const who = (h: Hand) => (h.gear ? name(h.gear) : `${name(h.rope)}, ${h.id.endsWith('/start') ? 'first' : 'last'} end`)
  if (!pulls.length && !moving.length && !holding.length) return null
  return (
    <div className="notice" role="status">
      {pulls.map(({ hand, force }) => <p key={hand.id}><b>{who(hand)}: {force ? kN(force) : 'lets go'}</b>{!viewing && <> <button onClick={() => pullWith(hand, items)}>Hold instead</button></>}</p>)}
      <p>{moving.length ? `${pulls.length ? '' : 'Nothing holds the system as it is. '}Loads set off, as the wide arrows show. They are shown once they speed up evenly.`
        : shifted ? 'Loads go a short way and rest again. They are shown there.' : 'The loads stay where they are.'}</p>
      {holding.length > 0 && <p>Held by a progress capture: {holding.map(name).join(', ')}.</p>}
    </div>
  )
}

function Overview({ loads, name, items }: { loads: Loads; name: (id: string) => string; items: Item[] }) {
  const { settled, shows, viewing } = useStore(), [help, setHelp] = useState(false)
  const ropes = [...new Set(loads.runs.map((r) => r.rope))].map((id) => { const runs = loads.runs.filter((r) => r.rope === id); return { id, most: runs.reduce((a, b) => (b.tension > a.tension ? b : a)) } })
  const what = { gear: '', end: ', held end', edge: ', over the edge' }
  return (
    <>
      <h2>Simulation</h2>
      <p>An estimate. It does not say whether a system is safe. <button className="link" onClick={() => setHelp(true)}>How it works</button></p>
      {help && <LoadHelp onClose={() => setHelp(false)} />}
      {!loads.settled && <p className="notice" role="status">No balance was found for this drawing, so no forces are shown.</p>}
      {loads.falling.length > 0 && <p className="notice" role="status">Nothing holds: {loads.falling.map(name).join(', ')}. Attach it to an anchor or a rope to include it.</p>}
      {loads.settled && <>
        <label className="check"><input type="checkbox" checked={settled} onChange={(e) => set({ settled: e.target.checked })} />Show the system under load</label>
        <ForceKinds value={shows} onChange={showForces} />
        <p>{loads.mass > 0 ? `${Math.round(loads.mass)} kg hang in the system.` : 'Nothing with a weight hangs here yet. Click what should carry a load, such as a carabiner, and enter its weight.'}</p>
        <Outcome loads={loads} name={name} items={items} />
        {loads.moving.length > 0 && <>
          <table>
            <thead><tr><th>Speeds up</th><th>Force</th><th>Acceleration</th></tr></thead>
            <tbody>{loads.moving.map((m) => <tr key={m.id}><td><Pick id={m.id}>{name(m.id)}</Pick></td><td>{kN(Math.hypot(m.force.x, m.force.y))}</td><td>{speedUp(m.acceleration)}</td></tr>)}</tbody>
          </table>
          <p>The wide arrows: what is left over on each load and sets it moving. All forces are those of that moment, as they get under way.</p>
        </>}
        {loads.reactions.length > 0 && <table>
          <thead><tr><th>Pull on</th><th>Force</th></tr></thead>
          <tbody>{loads.reactions.map((r, i) => <tr key={i}><td><Pick id={r.id}>{name(r.id) + what[r.kind]}</Pick></td><td>{kN(Math.hypot(r.force.x, r.force.y))}</td></tr>)}</tbody>
        </table>}
        {ropes.length > 0 && <table>
          <thead><tr><th>Rope</th><th>Tension</th><th>Stretch</th></tr></thead>
          <tbody>{ropes.map(({ id, most }) => <tr key={id}><td><Pick id={id}>{name(id)}</Pick></td><td>{kN(most.tension)}</td><td>{most.stretch.toFixed(1)} %</td></tr>)}</tbody>
        </table>}
      </>}
      <p>{viewing ? 'Click a person, a load, an anchor or a rope to see its weight, stretch or tension. To try other values, edit a copy.' : 'Click a person, a load, an anchor or a rope to change its weight, stretch or tension.'}</p>
      <details>
        <summary>What is left out</summary>
        <LeftOut />
      </details>
    </>
  )
}

/** Shows only when it takes a moment (see `.working`). */
const Working = () => <p className="working" role="status">Working out the forces…</p>

/** Whether the force of one item is written on the drawing. */
function OwnLabel({ value, kind, onChange }: { value?: boolean; kind: string; onChange: (v?: boolean) => void }) {
  return (
    <label className="field"><span>Force on the drawing</span>
      <select value={value === undefined ? '' : value ? 'always' : 'never'} onChange={(e) => onChange(e.target.value ? e.target.value === 'always' : undefined)}>
        <option value="">{kind}</option><option value="always">Always shown</option><option value="never">Never shown</option>
      </select>
    </label>
  )
}

/** Which way a progress capture lets its rope run. */
function Lets({ g }: { g: Gear }) {
  const { items } = stepOf(useStore()), name = names(items), r = items.find((i): i is Rope => i.type === 'rope' && !i.ghost && i.nodes.some((n) => n.attach?.gear === g.id))
  if (!r) return null
  const end = (n: Rope['nodes'][number] | undefined, which: string) => { const at = n?.attach && name(n.attach.gear); return `Towards the ${which} end${at ? ` (${at})` : ''}` }
  return (
    <label className="field"><span>Lets the rope run</span>
      <select value={g.load?.lets ?? ''} onChange={(e) => change(g, { lets: (e.target.value || undefined) as GearLoad['lets'] }, 'lets')}>
        <option value="">Towards whoever pulls</option>
        <option value="start">{end(r.nodes[0], 'first')}</option>
        <option value="end">{end(r.nodes.at(-1), 'last')}</option>
      </select>
    </label>
  )
}

function GearLoads({ g, loads, name }: { g: Gear; loads: Loads | null; name: string }) {
  const force = loads?.reactions.find((r) => r.kind === 'gear' && r.id === g.id), through = loads?.through.get(g.id) ?? 0, fixed = standsFirm(g, stepOf(useStore()).items), moves = loads?.moving.find((m) => m.id === g.id), category = gearType(g.kind)?.category
  return (
    <>
      <h2>{name}</h2>
      {!loads && <Working />}
      {loads?.settled && <><p>{fixed ? 'Pull on it' : 'Force through it'}</p><p className="big">{kN(force ? Math.hypot(force.force.x, force.force.y) : fixed ? 0 : through)}</p></>}
      {moves && <p>Not in balance: {kN(Math.hypot(moves.force.x, moves.force.y))} would speed it up by {speedUp(moves.acceleration)}.</p>}
      <label className="check"><input type="checkbox" checked={fixed} onChange={(e) => change(g, { fixed: e.target.checked }, 'fixed')} />Stands firm, such as an anchor</label>
      {!fixed && <Amount label="Weight" unit="kg" value={g.load?.mass} usual={String(massOf({ ...g, load: undefined }))} limits={LOAD_LIMITS.mass} onChange={(mass) => change(g, { mass }, 'mass')} />}
      {canPull(g) && <Amount label="Pulls with" unit="kN" value={g.load?.pull} usual="holds" limits={LOAD_LIMITS.pull} onChange={(pull) => change(g, { pull }, 'pull')} />}
      {canPull(g) && <p>Empty holds the rope, 0 lets it go. The overview says what the loads do.</p>}
      {!fixed && massOf(g) > 0 && <label className="check"><input type="checkbox" checked={!!g.load?.jammed} onChange={(e) => change(g, { jammed: e.target.checked || undefined }, 'jammed')} />Stuck: does not move, however hard the pull</label>}
      {g.kind === 'pulley-capture' && <label className="check"><input type="checkbox" checked={captures(g)} onChange={(e) => change(g, { grip: e.target.checked ? undefined : false }, 'grip')} />Stops the rope from running back</label>}
      {captures(g) && <Lets g={g} />}
      {canGrip(g) && g.kind !== 'pulley-capture' && <label className="check"><input type="checkbox" checked={grips(g)} onChange={(e) => change(g, { grip: e.target.checked }, 'grip')} />Holds the rope that runs through it</label>}
      {(canGrip(g) || g.kind === 'edge-roller') && !grips(g) && <Amount label="Efficiency at half a turn" unit="%" value={g.load?.efficiency} usual={String(efficiencyOf({ ...g, load: undefined }))} limits={LOAD_LIMITS.efficiency} onChange={(efficiency) => change(g, { efficiency }, 'efficiency')} />}
      <OwnLabel value={g.load?.label} kind={!fixed && category === 'People & loads' ? 'As usual: not shown' : `As chosen for ${fixed ? 'anchors' : category === 'Connectors' ? 'connectors' : 'devices'}`} onChange={(label) => change(g, { label }, 'label')} />
      {category === 'Descenders' && grips(g) && <p>It holds the rope as if the brake strand were held firmly.</p>}
    </>
  )
}

/** As a label would say it, without the noise of reckoning. */
const labelled = (one: number, dynamic?: boolean) => Math.round(toLabel(one, dynamic) * 1000) / 1000
function RopeLoads({ r, loads, name }: { r: Rope; loads: Loads | null; name: string }) {
  const load = r.load ?? {}, stretch = load.stretch ?? usualStretch(r), product = ropeProductOf(r), runs = loads?.runs.filter((x) => x.rope === r.id) ?? [], most = runs.reduce((a, b) => Math.max(a, b.tension), 0)
  // Over the whole rope, of which each stretch has its own tension.
  const whole = runs.reduce((l, x) => l + x.length, 0), longer = whole ? runs.reduce((l, x) => l + x.stretch * x.length, 0) / whole : 0
  const tip = (which: 'start' | 'end') => {
    const n = which === 'start' ? r.nodes[0] : r.nodes.at(-1)!
    if (n.attach) return null
    const v = load[which], how = v === undefined ? 'held' : v === 0 ? 'loose' : 'pulled'
    return (
      <div key={which}>
        <label className="field"><span>{which === 'start' ? 'First end' : 'Last end'}</span>
          <select value={how} onChange={(e) => change(r, { [which]: e.target.value === 'held' ? undefined : e.target.value === 'loose' ? 0 : 0.3 }, which)}>
            <option value="held">Held where it is</option><option value="pulled">Pulled with a force</option><option value="loose">Let go</option>
          </select>
        </label>
        {how === 'pulled' && <Amount label="Pull" unit="kN" value={v} limits={[0.01, LOAD_LIMITS.end[1]]} onChange={(f) => f !== undefined && change(r, { [which]: f }, which)} />}
      </div>
    )
  }
  return (
    <>
      <h2>{name}</h2>
      {!loads && <Working />}
      {loads?.settled && <><p>Highest tension</p><p className="big">{kN(most)}</p><p>{longer.toFixed(1)} % longer in all{load.length ? `: about ${Math.round(longer * load.length)} cm on its ${load.length} m` : ''}</p></>}
      <RopeKind r={r} />
      <Amount label="Static elongation" unit="%" value={load.stretch === undefined ? undefined : labelled(load.stretch, load.dynamic)} usual={String(labelled(usualStretch(r), load.dynamic))} limits={[0.05, 30]} onChange={(v) => change(r, { stretch: v === undefined ? undefined : fromLabel(v, load.dynamic) }, 'stretch')} />
      <label className="check"><input type="checkbox" checked={!!load.dynamic} onChange={(e) => change(r, { dynamic: e.target.checked || undefined, stretch: load.stretch === undefined ? undefined : fromLabel(labelled(load.stretch, load.dynamic), e.target.checked) }, 'dynamic')} />Dynamic rope</label>
      <p>{load.dynamic ? 'As on the label of a dynamic rope: from 5 to 80 kg.' : 'As on the label of a semi-static rope: from 50 to 150 kg.'} That makes {stretch.toFixed(1)} % at 1 kN.{product ? '' : ' The kinds have typical values: use that of your rope where you know it.'}</p>
      <Amount label="Line tension before loading" unit="kN" value={load.tension} usual="0" limits={LOAD_LIMITS.tension} onChange={(v) => change(r, { tension: v || undefined }, 'tension')} />
      <Amount label="Real length" unit="m" value={load.length} usual="not set" limits={LOAD_LIMITS.length} onChange={(v) => change(r, { length: v }, 'length')} />
      {tip('start')}{tip('end')}
      <OwnLabel value={load.label} kind="As chosen for ropes" onChange={(label) => change(r, { label }, 'label')} />
    </>
  )
}
