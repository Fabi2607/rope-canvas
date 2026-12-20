import { useCallback, useSyncExternalStore } from 'react'

// Keep in step with the same media queries in styles.css.
const COMPACT = '(max-width: 760px), (max-height: 500px)'
const COARSE = '(pointer: coarse)'

const lists = new Map<string, MediaQueryList>()
const list = (q: string) => {
  let m = lists.get(q)
  if (!m) { m = matchMedia(q); lists.set(q, m) }
  return m
}
function useMedia(q: string): boolean {
  const subscribe = useCallback((fn: () => void) => {
    const m = list(q)
    m.addEventListener('change', fn)
    return () => m.removeEventListener('change', fn)
  }, [q])
  return useSyncExternalStore(subscribe, () => list(q).matches)
}

/** A phone or a small window: the canvas takes the screen and panels open one at a time. */
export const useCompact = () => useMedia(COMPACT)
/** A finger rather than a mouse: handles and snapping need more room. */
export const useCoarse = () => useMedia(COARSE)
