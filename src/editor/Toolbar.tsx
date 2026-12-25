import { useCoarse } from './device'
import { set, setTool, useStore, type Tool } from './store'
import { fitView, zoomBy } from './view'

export const TOOLS: [Tool, string, string, string][] = [
  ['select', 'Select', 'V', 'M6 3l11 10h-6l3 6-3 1.4-3-6L6 18Z'],
  ['rope', 'Rope', 'R', 'M4 19C4 9 11 17 12 11S13 4 20 5'],
  ['terrain', 'Terrain', 'G', 'M3 19L7 9l4 2 4-7 6 15Z'],
  ['arrow', 'Arrow', 'A', 'M4 19L19 5M11 5h8v8'],
  ['dimension', 'Dimension', 'D', 'M3 7v10M21 7v10M4 12h16M8 8.5L4 12l4 3.5M16 8.5l4 3.5-4 3.5'],
  ['text', 'Text', 'T', 'M5 5h14M12 5v14'],
  ['inset', 'Magnifier', 'I', 'M10 3a7 7 0 1 1-.1 0ZM15 15l6 6'],
]
const HINTS: Partial<Record<Tool, string>> = {
  rope: 'Click to add points. Click a sheave to run the rope around it. Enter or double-click to finish.',
  terrain: 'Click to add corners. Enter or double-click to close the outline.',
  arrow: 'Drag from tail to tip.',
  dimension: 'Drag between the two ends.',
  text: 'Click where the text goes.',
  inset: 'Press on the detail to magnify, drag to where the circle goes.',
  place: 'Click to place. Hold Shift to place several.',
}
const TOUCH_HINTS: Partial<Record<Tool, string>> = {
  ...HINTS,
  rope: 'Tap to add points, on a sheave to run the rope around it. Double-tap or Finish to end.',
  terrain: 'Tap to add corners. Double-tap or Finish to close the outline.',
  text: 'Tap where the text goes.',
  place: 'Tap where it goes.',
}

export function Toolbar() {
  const { tool, grid, view, mode, viewing } = useStore()
  const hints = useCoarse() ? TOUCH_HINTS : HINTS
  return (
    <>
      {mode !== 'loads' && !viewing && <div className="toolbar" role="toolbar" aria-label="Tools">
        {TOOLS.map(([id, name, key, d]) => (
          <button key={id} aria-pressed={tool === id} onClick={() => { setTool(id); set({ panel: null }) }} title={`${name} (${key})`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg><span>{name}</span>
          </button>
        ))}
      </div>}
      {hints[tool] && <p className="tool-hint" role="status">{hints[tool]}</p>}
      <div className="zoom" role="group" aria-label="View">
        <button aria-pressed={grid} onClick={() => set({ grid: !grid })}>Grid</button>
        <button className="zoom-step" onClick={() => zoomBy(0.8)} aria-label="Zoom out">−</button>
        <output>{Math.round(view.z * 100)}%</output>
        <button className="zoom-step" onClick={() => zoomBy(1.25)} aria-label="Zoom in">+</button>
        <button onClick={fitView} title="Fit the figure (0)">Fit</button>
      </div>
    </>
  )
}
