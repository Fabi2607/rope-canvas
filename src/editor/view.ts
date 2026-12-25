import { itemsBox } from '../model/geometry'
import { getState, set, stepOf, type State } from './store'

export const CANVAS_ID = 'figure'
const size = () => document.getElementById(CANVAS_ID)?.getBoundingClientRect() ?? { width: 800, height: 600 }
export const clampZoom = (z: number) => Math.min(8, Math.max(0.1, z))

/** The view as last fitted: while it is still this one, the figure stays fitted when the canvas changes its size. */
let fitted: State['view'] | null = null
const fit = (view: State['view']) => { fitted = view; set({ view }) }

/** Called when the canvas has changed its size. A view the user chose keeps its middle. */
export function resized(from: { width: number; height: number }, to: { width: number; height: number }): void {
  const { view } = getState()
  if (view === fitted) fitView()
  else set({ view: { ...view, x: view.x + (to.width - from.width) / 2, y: view.y + (to.height - from.height) / 2 } })
}

export function fitView(): void {
  const { items } = stepOf(getState())
  const { width, height } = size()
  const b = itemsBox(items)
  if (!b) { fit({ x: width / 2, y: height / 2, z: 1 }); return }
  // Room for the toolbar and the zoom buttons, less of it on a small screen.
  const z = Math.min(1.6, clampZoom(Math.min((width - Math.min(80, width * 0.08)) / Math.max(b.w, 1), (height - Math.min(120, height * 0.3)) / Math.max(b.h, 1))))
  fit({ z, x: width / 2 - (b.x + b.w / 2) * z, y: height / 2 + 20 - (b.y + b.h / 2) * z })
}

/** Zooms around a point given in canvas pixels; defaults to the centre. */
export function zoomBy(factor: number, at?: { x: number; y: number }): void {
  const { view } = getState()
  const { width, height } = size()
  const c = at ?? { x: width / 2, y: height / 2 }
  const z = clampZoom(view.z * factor)
  set({ view: { z, x: c.x - ((c.x - view.x) / view.z) * z, y: c.y - ((c.y - view.y) / view.z) * z } })
}

export function viewCenter() {
  const { view } = getState()
  const { width, height } = size()
  return { x: (width / 2 - view.x) / view.z, y: (height / 2 - view.y) / view.z }
}
