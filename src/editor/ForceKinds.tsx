import { FORCE_KINDS, FORCE_NAMES, type ForceKind } from '../model/forces'

/** Chooses which kinds of forces are written on a drawing. */
export function ForceKinds({ value, onChange }: { value: readonly ForceKind[]; onChange: (v: ForceKind[]) => void }) {
  return (
    <fieldset className="plain force-kinds">
      <legend>Forces shown</legend>
      {FORCE_KINDS.map((k) => (
        <label key={k} className="check"><input type="checkbox" checked={value.includes(k)} onChange={(e) => onChange(FORCE_KINDS.filter((x) => (x === k ? e.target.checked : value.includes(x))))} />{FORCE_NAMES[k]}</label>
      ))}
    </fieldset>
  )
}
