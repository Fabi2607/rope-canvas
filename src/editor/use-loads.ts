import { useEffect, useRef, useState } from 'react'
import type { Item } from '../model/types'
import { knownLoads, type Loads } from '../simulation/loads'
import { reckon } from '../simulation/reckon'

/**
 * The forces in the drawing being worked on, null until they are known. After a change in the same `place` (a step),
 * the forces from before stay until the new ones are there; `old` says so.
 */
export function useLoads(items: Item[] | null, place: string): { loads: Loads | null; old: boolean } {
  const now = items && knownLoads(items), last = useRef<{ place: string; loads: Loads } | null>(null)
  const [, again] = useState(0), [failed, setFailed] = useState<{ items: Item[]; error: unknown } | null>(null)
  useEffect(() => {
    if (!items) last.current = null
    else if (now) last.current = { place, loads: now }
    else {
      let live = true
      reckon(items, true).then(() => { if (live) again((n) => n + 1) }, (error: unknown) => { if (live) setFailed({ items, error }) })
      return () => { live = false }
    }
  }, [items, now, place])
  if (failed && failed.items === items) throw failed.error
  const before = items && !now && last.current?.place === place ? last.current.loads : null
  return { loads: now ?? before, old: !!before }
}
