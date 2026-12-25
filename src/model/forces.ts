/** The kinds of forces that a drawing or a figure may show. What sets loads moving always shows: without it, a system would look at rest. */
export const FORCE_KINDS = ['anchors', 'ropes', 'devices', 'connectors'] as const
export type ForceKind = (typeof FORCE_KINDS)[number]
/** Shown unless chosen otherwise. */
export const USUAL_FORCES: readonly ForceKind[] = ['anchors', 'ropes']
export const FORCE_NAMES: Record<ForceKind, string> = { anchors: 'Pull on anchors, people and edges', ropes: 'Tension in ropes', devices: 'Force through devices', connectors: 'Force through connectors' }

/** A choice as read from somewhere: in the usual order, each kind once. */
export const forceKinds = (v: unknown): ForceKind[] | undefined => (Array.isArray(v) ? FORCE_KINDS.filter((k) => v.includes(k)) : undefined)
export const isUsual = (kinds: readonly ForceKind[]): boolean => kinds.length === USUAL_FORCES.length && USUAL_FORCES.every((k) => kinds.includes(k))
