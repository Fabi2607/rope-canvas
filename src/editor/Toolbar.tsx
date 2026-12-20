import { set, setTool, useStore, type Tool } from './store'
import { fitView, zoomBy } from './view'

const TOOLS: [Tool, string, string, string][] = [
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

export function Toolbar() {
  const { tool, grid, view } = useStore()
  return (
    <>
      <div className="toolbar" role="toolbar" aria-label="Tools">
        {TOOLS.map(([id, name, key, d]) => (
          <button key={id} aria-pressed={tool === id} onClick={() => setTool(id)} title={`${name} (${key})`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg><span>{name}</span>
          </button>
        ))}
      </div>
      {HINTS[tool] && <p className="tool-hint" role="status">{HINTS[tool]}</p>}
      <div className="zoom" role="group" aria-label="View">
        <button aria-pressed={grid} onClick={() => set({ grid: !grid })}>Grid</button>
        <button onClick={() => zoomBy(0.8)} aria-label="Zoom out">−</button>
        <output>{Math.round(view.z * 100)}%</output>
        <button onClick={() => zoomBy(1.25)} aria-label="Zoom in">+</button>
        <button onClick={fitView} title="Fit the figure (0)">Fit</button>
      </div>
    </>
  )
}
