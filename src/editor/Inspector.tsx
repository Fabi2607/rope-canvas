import { useEffect, useRef, type ReactNode } from 'react'
import { gearType } from '../model/catalog'
import { LOOP_KEY, findPort } from '../model/geometry'
import { KNOTS, LOOPS, LOOP_RANGE, loopLength, loopOfLength, loopsOf, longerRange, loopEnd } from '../model/knots'
import { SLOTS } from '../model/reeve'
import { gearName, productOf, productsFor } from '../model/products'
import { ROPE_COLORS, applyToLaterSteps, sectionLayer, setSectionLayer, updateStep, type SectionLayer } from '../model/ops'
import type { Arrow, Gear, Inset, Item, LayerId, Rope, RopeEnd, Terrain, Text } from '../model/types'
import { RopeKind } from './RopeKind'
import { groupSelected, selectConnected, sendTo, ungroupSelected } from './shortcuts'
import { deleteSelected, designOf, duplicateSelected, edit, editItem, editItems, say, set, stepOf, useStore } from './store'

const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <Field label={label}><select value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></Field>
}
const Check = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="check"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />{label}</label>
)
const Range = ({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) => (
  <Field label={label}><div className="range"><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /><output>{Math.round(value * 100) / 100}{unit}</output></div></Field>
)

export function Inspector() {
  const s = useStore()
  const items = stepOf(s).items.filter((i) => s.selected.has(i.id))
  return (
    <aside className="inspector" aria-label="Properties">
      {items.length === 0 ? <StepPanel /> : items.length === 1 ? <ItemPanel key={items[0].id} item={items[0]} /> : <h2>{items.length} items selected</h2>}
      {items.length > 0 && <Actions items={items} />}
    </aside>
  )
}

function StepPanel() {
  const s = useStore()
  const d = designOf(s)
  const step = stepOf(s)
  const layers: [LayerId, string][] = [['notes', 'Notes & marks'], ['gear', 'Gear & people'], ['rope', 'Ropes'], ['terrain', 'Terrain']]
  return (
    <>
      <h2>Step {d.steps.indexOf(step) + 1}</h2>
      <Field label="Title"><input value={step.title} placeholder="e.g. Build the anchor" onChange={(e) => edit((x) => updateStep(x, step.id, (q) => ({ ...q, title: e.target.value })), `title ${step.id}`)} /></Field>
      <Field label="Instructions"><textarea rows={8} value={step.text} placeholder="What the team does in this step" onChange={(e) => edit((x) => updateStep(x, step.id, (q) => ({ ...q, text: e.target.value })), `text ${step.id}`)} /></Field>
      <h2>Layers</h2>
      <ul className="layers">
        {layers.map(([id, name]) => {
          const l = d.layers[id]
          const put = (patch: Partial<typeof l>) => edit((x) => ({ ...x, layers: { ...x.layers, [id]: { ...x.layers[id], ...patch } } }))
          return (
            <li key={id}>
              <span>{name}</span>
              <button aria-pressed={!l.visible} onClick={() => put({ visible: !l.visible })}>{l.visible ? 'Hide' : 'Hidden'}</button>
              <button aria-pressed={l.locked} onClick={() => put({ locked: !l.locked })}>{l.locked ? 'Locked' : 'Lock'}</button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function ItemPanel({ item }: { item: Item }) {
  switch (item.type) {
    case 'gear': return <GearPanel g={item} />
    case 'rope': return <RopePanel r={item} />
    case 'terrain': return <><h2>Terrain</h2><Choice label="Surface" value={item.fill} options={[['rock', 'Rock face'], ['cave', 'Cave wall'], ['water', 'Water'], ['open', 'Open space']]} onChange={(fill) => editItem<Terrain>(item.id, { fill })} /><p className="hint">Double-click the outline to add a point, double-click a point to remove it.</p></>
    case 'text': return <TextPanel t={item} />
    case 'arrow': return (
      <>
        <h2>{item.style === 'dimension' ? 'Dimension' : 'Arrow'}</h2>
        <Field label="Label"><input id="first-field" value={item.label} placeholder={item.style === 'dimension' ? 'e.g. 100 m' : 'e.g. PULL'} onChange={(e) => editItem<Arrow>(item.id, { label: e.target.value }, `label ${item.id}`)} /></Field>
        <Choice label="Style" value={item.style} options={[['arrow', 'Arrow'], ['dimension', 'Dimension'], ['line', 'Plain line']]} onChange={(style) => editItem<Arrow>(item.id, { style })} />
      </>
    )
    case 'inset': return <><h2>Magnifier</h2><Range label="Magnification" value={item.zoom} min={1} max={6} step={0.1} unit="×" onChange={(zoom) => editItem<Inset>(item.id, { zoom }, `zoom ${item.id}`)} /><p className="hint">Drag the small circle’s centre to choose what is shown.</p></>
  }
}

function TextPanel({ t }: { t: Text }) {
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (box.current?.value === 'Text') { box.current.focus(); box.current.select() } }, [])
  return (
    <>
      <h2>Text</h2>
      <Field label="Text"><textarea id="first-field" ref={box} rows={3} value={t.text} onChange={(e) => editItem<Text>(t.id, { text: e.target.value }, `text ${t.id}`)} /></Field>
      <Range label="Size" value={t.size} min={8} max={60} step={1} unit="" onChange={(size) => editItem<Text>(t.id, { size }, `size ${t.id}`)} />
      <Check label="Bold" on={t.bold} onChange={(bold) => editItem<Text>(t.id, { bold })} />
    </>
  )
}

const Colour = ({ value, onChange }: { value: string; onChange: (color: string, typing?: boolean) => void }) => (
  <div className="field"><span>Colour</span>
    <div className="swatches">
      {ROPE_COLORS.map((c) => <button key={c.value} title={c.name} aria-label={c.name} aria-pressed={value === c.value} style={{ background: c.value }} onClick={() => onChange(c.value)} />)}
      <input type="color" aria-label="Other colour" title="Other colour" value={value} onChange={(e) => onChange(e.target.value, true)} />
    </div>
  </div>
)

function GearPanel({ g }: { g: Gear }) {
  const t = gearType(g.kind)
  const mark = t?.category === 'Marks'
  const listed = !mark && !t?.rope
  const product = productOf(g)
  const versions = productsFor(g.kind)
  return (
    <>
      <h2>{gearName(g)}</h2>
      {versions.length > 0 && <Choice label="Version" value={product?.id ?? ''} options={[['', `Generic ${t!.name.toLowerCase()}`], ...versions.map((p): [string, string] => [p.id, `${p.brand} ${p.name}`])]} onChange={(id) => editItem<Gear>(g.id, { model: id || undefined })} />}
      <Field label={g.kind === 'number' ? 'Number' : 'Label'}><input value={g.label} onChange={(e) => editItem<Gear>(g.id, { label: e.target.value }, `label ${g.id}`)} /></Field>
      {t?.rope && <Colour value={g.color ?? ROPE_COLORS[0].value} onChange={(color, typing) => editItem<Gear>(g.id, { color }, typing ? `color ${g.id}` : undefined)} />}
      {listed && <Field label="Specification, for the equipment list"><input value={g.spec} placeholder={product?.spec || 'e.g. EN 362, steel'} onChange={(e) => editItem<Gear>(g.id, { spec: e.target.value }, `spec ${g.id}`)} /></Field>}
      {g.label && g.kind !== 'number' && g.kind !== 'load' && <Choice label="Label position" value={g.labelSide} options={[['right', 'Right'], ['left', 'Left'], ['above', 'Above'], ['below', 'Below']]} onChange={(labelSide) => editItem<Gear>(g.id, { labelSide })} />}
      <Range label="Rotation" value={((g.rot % 360) + 360) % 360} min={0} max={359} step={1} unit="°" onChange={(rot) => editItem<Gear>(g.id, { rot }, `rot ${g.id}`)} />
      <Range label="Size" value={g.scale} min={0.2} max={4} step={0.05} unit="×" onChange={(scale) => editItem<Gear>(g.id, { scale }, `scale ${g.id}`)} />
      {!product && <KnotLoops g={g} />}
      <Check label="Mirrored" on={g.flip} onChange={(flip) => editItem<Gear>(g.id, { flip })} />
    </>
  )
}

/** The length of each loop of a knot. Its direction is set on the canvas. */
function KnotLoops({ g }: { g: Gear }) {
  const loops = loopsOf(g.kind)
  if (!loops.length) return null
  return (
    <>
      {loops.map((l, i) => (
        <Range key={l.id} label={loops.length > 1 ? `Length of loop ${i + 1}` : 'Length of the loop'} value={loopLength(g.kind, l.id, g.loops?.[l.id])} min={LOOP_RANGE.least} max={LOOP_RANGE.most} step={0.1} unit="×"
          onChange={(length) => editItem<Gear>(g.id, { loops: { ...g.loops, [l.id]: loopOfLength(g.kind, l.id, g.loops?.[l.id], length) } }, `loop ${l.id} ${g.id}`)} />
      ))}
      <p className="hint">Drag the diamond in a loop to turn it or make it longer. Double-click it to reset the loop.</p>
      {g.loops && <button onClick={() => editItem<Gear>(g.id, { loops: undefined })}>{loops.length > 1 ? 'Reset the loops' : 'Reset the loop'}</button>}
    </>
  )
}

function RopePanel({ r }: { r: Rope }) {
  const { items } = stepOf(useStore())
  const ends: [RopeEnd, string][] = [['none', 'Plain'], ...Object.entries(KNOTS).map(([id, k]): [RopeEnd, string] => [id as RopeEnd, k.name]), ['arrow', 'Arrow']]
  const wheels = r.nodes.map((n, i) => ({ n, i })).filter(({ n, i }) => i > 0 && i < r.nodes.length - 1 && n.attach && findPort(items, n.attach)?.r)
  return (
    <>
      <h2>Rope</h2>
      <RopeKind r={r} />
      <Field label="Label"><input value={r.label} placeholder="e.g. Main line, 11 mm" onChange={(e) => editItem<Rope>(r.id, { label: e.target.value }, `label ${r.id}`)} /></Field>
      <Colour value={r.color} onChange={(color, typing) => editItem<Rope>(r.id, { color }, typing ? `color ${r.id}` : undefined)} />
      <Choice label="Thickness" value={r.weight} options={[['rope', 'Rope'], ['cord', 'Cord'], ['tape', 'Webbing']]} onChange={(weight) => editItem<Rope>(r.id, { weight })} />
      <Choice label="Start knot" value={r.start} options={ends} onChange={(start) => editItem<Rope>(r.id, { start })} />
      {LOOPS.has(r.start) && <EndLoop r={r} tip="start" />}
      <Choice label="End knot" value={r.end} options={ends} onChange={(end) => editItem<Rope>(r.id, { end })} />
      {LOOPS.has(r.end) && <EndLoop r={r} tip="end" />}
      {wheels.map(({ n, i }) => {
        const g = items.find((x): x is Gear => x.id === n.attach!.gear)
        return <Check key={i} label={g && `${g.kind}/${n.attach!.port}` in SLOTS ? 'Load on the other strand' : `Other side of ${gearType(g?.kind ?? '')?.name.toLowerCase() ?? 'sheave'}`} on={!!n.flip} onChange={(flip) => editItem<Rope>(r.id, { nodes: r.nodes.map((q, k) => (k === i ? { ...q, flip } : q)) })} />
      })}
      <Sections r={r} items={items} />
      <p className="hint">Drag a diamond to add slack. Double-click the rope to add a point, double-click a point to remove it.</p>
    </>
  )
}

/** How long the loop of a rope's end knot is. */
function EndLoop({ r, tip }: { r: Rope; tip: 'start' | 'end' }) {
  const [least, most] = longerRange(r[tip]), usual = loopEnd(r[tip])!
  const at = (longer: number) => Math.round(((usual + longer) / usual) * 100) / 100
  return (
    <Range label={tip === 'start' ? 'Length of the start loop' : 'Length of the end loop'} value={at(r[LOOP_KEY[tip]] ?? 0)} min={at(least)} max={at(most)} step={0.1} unit="×"
      onChange={(length) => editItem<Rope>(r.id, { [LOOP_KEY[tip]]: Math.round((length - 1) * usual) || undefined }, `loop ${tip} ${r.id}`)} />
  )
}

const LAYERS: [SectionLayer, string, string][] = [
  ['auto', 'Auto', 'Between the back and front of each symbol'],
  ['front', 'Front', 'In front of all gear'],
  ['behind', 'Behind', 'Behind all gear'],
]

/** One row per rope section, named by what it runs between, to put it in front of or behind gear. */
function Sections({ r, items }: { r: Rope; items: Item[] }) {
  const s = useStore()
  const end = (i: number) => {
    const n = r.nodes[i], it = n.attach && items.find((x) => x.id === n.attach!.gear)
    if (it?.type === 'gear') return it.label || gearName(it)
    if (it?.type === 'rope') return `${it.label || 'Rope'}, knot tail`
    return i === 0 || i === r.nodes.length - 1 ? 'Free end' : 'Point'
  }
  const show = (index: number | null) => set({ section: index === null ? null : { rope: r.id, index } })
  useEffect(() => () => set({ section: null }), [])
  return (
    <div className="field sections" role="group" aria-label="Sections in front of or behind gear">
      <span>In front of or behind gear</span>
      <ol onPointerLeave={() => show(null)}>
        {r.nodes.slice(0, -1).map((_, i) => {
          const on = sectionLayer(r, i)
          return (
            <li key={i} className={s.section?.rope === r.id && s.section.index === i ? 'lit' : ''} onPointerEnter={() => show(i)} onFocus={() => show(i)} onBlur={() => show(null)}>
              <span className={`tag ${on}`} aria-hidden>{i + 1}</span>
              <span className="ends" title={`${end(i)} to ${end(i + 1)}`}>{end(i)} → {end(i + 1)}</span>
              <span className="segmented" role="radiogroup" aria-label={`Section ${i + 1}, ${end(i)} to ${end(i + 1)}`}>
                {LAYERS.map(([layer, name, hint]) => (
                  <button key={layer} role="radio" aria-checked={on === layer} title={hint} onClick={() => editItem<Rope>(r.id, { nodes: setSectionLayer(r, i, layer) })}>{name}</button>
                ))}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Actions({ items }: { items: Item[] }) {
  const s = useStore()
  const d = designOf(s)
  const ids = s.selected
  const later = d.steps.length - 1 - d.steps.indexOf(stepOf(s))
  const all = (patch: Partial<Item>) => editItems((list) => list.map((i) => (ids.has(i.id) ? ({ ...i, ...patch } as Item) : i)))
  const grouped = items.some((i) => i.group)
  return (
    <>
      <h2>In this step</h2>
      <Check label="Highlight" on={items.every((i) => i.highlight)} onChange={(highlight) => all({ highlight })} />
      <Check label="Faded, as a previous position" on={items.every((i) => i.ghost)} onChange={(ghost) => all({ ghost })} />
      {later > 0 && <button className="wide" onClick={() => { edit((x) => applyToLaterSteps(x, s.stepId, ids)); say(`Copied to ${later} later ${later === 1 ? 'step' : 'steps'}.`) }}>Copy to later steps</button>}
      <h2>Arrange</h2>
      <div className="buttons">
        <button onClick={() => sendTo('front')}>To front</button>
        <button onClick={() => sendTo('back')}>To back</button>
        <button onClick={duplicateSelected}>Duplicate</button>
        {items.some((i) => i.type === 'gear') && <button onClick={selectConnected}>Select connected</button>}
        {grouped ? <button onClick={ungroupSelected}>Ungroup</button> : items.length > 1 && <button onClick={groupSelected}>Group</button>}
        <button className="danger" onClick={deleteSelected}>Delete</button>
      </div>
    </>
  )
}
