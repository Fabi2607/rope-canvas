/** Undo history over immutable snapshots. */
export interface History<T> { past: T[]; now: T; future: T[]; key: string | null }

const LIMIT = 200

export const startHistory = <T>(now: T): History<T> => ({ past: [], now, future: [], key: null })

/** Consecutive commits with the same key (e.g. typing in one field) become one undo step. */
export function commit<T>(h: History<T>, now: T, key: string | null = null): History<T> {
  if (now === h.now) return h
  if (key && key === h.key) return { ...h, now, future: [] }
  return { past: [...h.past, h.now].slice(-LIMIT), now, future: [], key }
}

export const undo = <T>(h: History<T>): History<T> =>
  h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future], key: null } : h

export const redo = <T>(h: History<T>): History<T> =>
  h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), key: null } : h
