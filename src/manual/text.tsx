import type { ReactNode } from 'react'
import { TOOLS } from '../editor/Toolbar'
import { CHAPTERS, type ChapterId } from './chapters'
import { LoadFigure, RopeFigure, StepsFigure, Symbols } from './figures'

/**
 * The words of the manual. They name buttons and fields as the app does: a change there belongs here, too. Names of
 * products and brands do not, as every build contains the manual.
 */

const To = ({ c, children }: { c: ChapterId; children?: ReactNode }) => <a href={`#manual=${c}`}>{children ?? CHAPTERS.find(([id]) => id === c)![1]}</a>
const Key = ({ children }: { children: string }) => <kbd>{children}</kbd>

const USES: Record<string, string> = {
  select: 'Pick, move and change items.',
  rope: 'Draw a rope, cord or sling, point by point.',
  terrain: 'Outline rock, a cave wall, water or open space.',
  arrow: 'Drag from tail to tip.',
  dimension: 'Drag between two ends and write the length.',
  text: 'Put words into the figure.',
  inset: 'Show a detail larger in a circle.',
}

const KEYS: [string[], string][] = [
  [['Enter'], 'Finish the rope or outline being drawn'],
  [['Backspace'], 'Remove its last point, or delete what is selected'],
  [['Esc'], 'Cancel, or select nothing'],
  [['Ctrl+Z', 'Ctrl+Shift+Z'], 'Undo, redo'],
  [['Ctrl+C', 'Ctrl+X', 'Ctrl+V'], 'Copy, cut, paste, also into another step'],
  [['Ctrl+D'], 'Duplicate'],
  [['Ctrl+A'], 'Select everything in the step'],
  [['Ctrl+G', 'Ctrl+Shift+G'], 'Group, ungroup'],
  [['C'], 'Select the gear connected to what is selected'],
  [['Arrow keys'], 'Move by 1, with Shift by 10'],
  [['[', ']'], 'Turn by 15°'],
  [['Alt'], 'Hold while dragging: no snapping'],
  [['Shift'], 'Hold while clicking: select more, or place several symbols'],
  [['Space'], 'Hold and drag to move the view. The middle mouse button does the same'],
  [['0', '+', '−'], 'Fit the figure, zoom in, zoom out'],
  [['?'], 'Open this manual'],
]

export const TEXT: Record<ChapterId, ReactNode> = {
  start: <>
    <p>RopeCanvas draws rope systems and step-by-step methods for mountain and cave rescue. You can print a drawing as a sheet, or use it in notices and handbooks.</p>
    <p className="manual-note">RopeCanvas is a drawing tool. It does not check whether a system is safe, and its examples are not operational guidance.</p>
    <h3>Your first drawing</h3>
    <ol>
      <li>Open <b>Designs</b> at the top left and choose <b>New design</b>. Give it a title in the top bar.</li>
      <li>Click an anchor in the symbol library on the left, then click where it goes.</li>
      <li>Place a carabiner and a pulley near it. They snap together at their attachment points.</li>
      <li>Choose the <b>Rope</b> tool. Click the points the rope runs through: the load, the wheel of the pulley, the free end. Double-click to finish.</li>
      <li>Click the empty canvas, then give the step a title and instructions on the right.</li>
      <li>Choose <b>Add step</b> at the bottom. The new step is a copy: change only what moves.</li>
      <li>Open <b>Sheet</b> at the top to see the printable result.</li>
    </ol>
    <p>To start from something finished, open <b>Designs → Examples</b> and choose <b>Edit a copy</b>.</p>
    <h3>The screen</h3>
    <ul>
      <li><b>Top bar:</b> your designs, the title, the views Draw, Simulation and Sheet, the language, undo and redo, export, and this manual.</li>
      <li><b>Left:</b> the symbol library.</li>
      <li><b>Middle:</b> the canvas with its tools.</li>
      <li><b>Right:</b> what you can change about the selected item, or about the step if nothing is selected.</li>
      <li><b>Bottom:</b> the steps.</li>
    </ul>
    <p>Small screens have <To c="phone">a layout of their own</To>.</p>
    <h3>Your work is saved by itself</h3>
    <p>There is no save button and no account. Everything stays in this browser on this device, and after the first visit the app also opens without a network. Clearing the browser’s data deletes your work, so <To c="exchange">keep backups</To>.</p>
  </>,

  steps: <>
    <p>A design is a list of steps. Each step has a title, instructions and a complete figure.</p>
    <StepsFigure />
    <ul>
      <li><b>Add step</b> copies the current step and puts the copy after it.</li>
      <li><b>← and →</b> move the step, <b>Delete</b> removes it.</li>
      <li><b>Title and instructions</b> are on the right while nothing is selected. Write one instruction per line.</li>
    </ul>
    <h3>Change something in several steps</h3>
    <p>A change applies only to the step you are in. To carry it on, select the items and choose <b>Copy to later steps</b>. It replaces the same items in all later steps and adds those that are missing.</p>
    <h3>Show what changes</h3>
    <ul>
      <li><b>Highlight</b> stresses an item in this step.</li>
      <li><b>Faded, as a previous position</b> shows where something was before. Faded items do not count in the equipment list or the simulation.</li>
    </ul>
  </>,

  symbols: <>
    <p>The library holds anchors, connectors, pulleys, descenders, rope grabs, knots, people and loads, tools and marks. Search by name, or show only <b>Mountain</b> or <b>Cave</b>.</p>
    <ul>
      <li><b>Place:</b> click a symbol, then the canvas. You can also drag it there. Hold <Key>Shift</Key> to place several.</li>
      <li><b>Connect:</b> drag gear close to an attachment point of other gear. It snaps there.</li>
      <li><b>Turn and resize:</b> drag the round handle above a selected symbol to turn it, and the square one to resize it.</li>
      <li><b>Move a whole assembly:</b> double-click gear to select everything connected to it, then drag.</li>
    </ul>
    <h3>Properties</h3>
    <ul>
      <li><b>Version</b> swaps a symbol for a similar one, or for a product from a <To c="packs">content pack</To>. Ropes stay attached.</li>
      <li><b>Label</b> is written beside the symbol. <b>Label position</b> chooses the side.</li>
      <li><b>Specification</b> appears only in the equipment list.</li>
      <li><b>Mirrored</b> turns a symbol to face the other way.</li>
    </ul>
    <h3>Marks</h3>
    <Symbols kinds={['correct', 'avoid', 'caution', 'number']} caption="Marks are yours to place. RopeCanvas never sets them by itself." />
  </>,

  ropes: <>
    <ol>
      <li>Choose the <b>Rope</b> tool.</li>
      <li>Click each point the rope runs through. Near an attachment point, the rope snaps to it.</li>
      <li>Click the wheel of a pulley to run the rope around it.</li>
      <li>Press <Key>Enter</Key> or double-click to finish.</li>
    </ol>
    <p>A rope follows the gear it is attached to. An end tied to gear gets a figure-eight, which you can change.</p>
    <RopeFigure />
    <h3>Change a rope</h3>
    <ul>
      <li><b>Move a point:</b> drag its dot. Drop it on an attachment point to attach it, or away from one to free it.</li>
      <li><b>Add a point:</b> double-click the rope. <b>Remove one:</b> double-click its dot.</li>
      <li><b>Add slack:</b> drag a diamond. Close to the straight line, the rope becomes taut again.</li>
      <li><b>Run it around the other side:</b> tick “Other side of …” on the right.</li>
      <li><b>Kind, colour and thickness:</b> on the right. A cord or webbing sling is a rope, too: draw it back to the attachment point where it starts and set both end knots to <b>Plain</b> to close it.</li>
      <li><b>Show spare rope:</b> end the rope in a <b>Butterfly coil</b> or in <b>Rope in rings on the ground</b>, from the library under <b>People & loads</b>. Set the coil to the colour of the rope. Or end the rope just below the opening of a <b>Rope bag</b>: the bag opens, and the rope runs into it.</li>
    </ul>
    <h3>In front or behind</h3>
    <p>Ropes usually pass between the back and the front of a symbol. If that looks wrong, click the number of a section: it goes in front of all gear, then behind it, then back to normal. The list on the right does the same.</p>
  </>,

  knots: <>
    <h3>At the end of a rope</h3>
    <p>Select the rope and choose its <b>Start knot</b> or <b>End knot</b>. Another rope can be tied to the tail of such a knot: start it at the tail’s tip.</p>
    <h3>Anywhere else</h3>
    <p>Other knots are symbols in the library under <b>Knots</b>. Place the knot, then attach ropes to its strands. Set the knot to the colour of its rope.</p>
    <Symbols kinds={['butterfly', 'clove-hitch', 'munter-hitch', 'double-eight-loops']} caption="Some of the knots in the library." />
    <h3>Loops</h3>
    <ul>
      <li>Drag the diamond in a loop to make it longer. The loops of knot symbols also turn.</li>
      <li>Drag the loop of a knot symbol onto a carabiner to clip it in.</li>
      <li>Double-click the diamond to reset the loop.</li>
    </ul>
    <p>Hitches such as the clove hitch and the munter hitch snap onto the bar of a carabiner.</p>
  </>,

  notes: <>
    <table>
      <thead><tr><th>Tool</th><th>Use</th><th>Key</th></tr></thead>
      <tbody>{TOOLS.map(([id, name, key, d]) => (
        <tr key={id}><td><svg className="tool-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg> {name}</td><td>{USES[id]}</td><td><Key>{key}</Key></td></tr>
      ))}</tbody>
    </table>
    <ul>
      <li><b>Terrain:</b> click the corners, then double-click to close the outline. Choose its surface on the right. Double-click the outline to add a corner, or a corner to remove it.</li>
      <li><b>Arrows and dimensions:</b> drag the diamond to bend the line. The label and the style are on the right.</li>
      <li><b>Magnifier:</b> press on the detail and drag to where the circle goes. Set the magnification on the right.</li>
    </ul>
  </>,

  arrange: <>
    <ul>
      <li><b>Select several:</b> hold <Key>Shift</Key> and click, or drag a box around them on the empty canvas.</li>
      <li><b>Group</b> keeps items together, so a click selects all of them. <b>Ungroup</b> separates them.</li>
      <li><b>Select connected</b> adds all gear that is clipped to the selection.</li>
      <li><b>To front</b> and <b>To back</b> change what covers what.</li>
      <li><b>Turn off snapping:</b> hold <Key>Alt</Key> while dragging. <b>Grid</b> at the bottom of the canvas turns the grid off for good.</li>
    </ul>
    <h3>Move around</h3>
    <ul>
      <li><b>Move the view:</b> scroll, or hold <Key>Space</Key> and drag.</li>
      <li><b>Zoom:</b> hold <Key>Ctrl</Key> and scroll, or use − and +. <b>Fit</b> shows the whole figure.</li>
    </ul>
    <h3>Layers</h3>
    <p>With nothing selected, the panel on the right lists the layers: notes and marks, gear and people, ropes, terrain. <b>Lock</b> the terrain once it is finished, so you do not move it by accident. <b>Hide</b> also hides a layer in the sheet and in exports.</p>
  </>,

  simulation: <>
    <p>The <b>Simulation</b> view estimates the forces in the current step: a system at rest, with friction and rope stretch, but without falls. It does not say whether a system is safe.</p>
    <LoadFigure />
    <ol>
      <li>Draw the system in its real proportions. The forces follow from the angles.</li>
      <li>Open <b>Simulation</b>.</li>
      <li>Click a person or load and enter its <b>Weight</b>.</li>
      <li>Read the forces in the drawing and in the tables on the right.</li>
    </ol>
    <h3>Try something</h3>
    <ul>
      <li><b>Pull:</b> click someone who holds the rope and enter <b>Pulls with</b>. Empty means they hold, 0 means they let go. For a free rope end, choose how it is held.</li>
      <li><b>Rope:</b> click a rope to choose its kind or enter the elongation on its label, the tension of a line before anything hangs on it, and its real length.</li>
      <li><b>Device:</b> click it to set its efficiency, or whether it holds the rope.</li>
      <li><b>Anchor:</b> tick <b>Stands firm</b> for anything that should hold like one.</li>
    </ul>
    <p>If loads set off, wide arrows show the force that moves them.</p>
    <h3>What is shown</h3>
    <ul>
      <li><b>Show the system under load</b> switches between the system as it hangs and the drawing as you made it.</li>
      <li><b>Forces shown</b> chooses the kinds of forces. Click a single item to always or never show its force.</li>
    </ul>
    <p><b>How it works</b> in the simulation panel explains the method, its usual values, and how to check results by hand.</p>
  </>,

  sheet: <>
    <p>The <b>Sheet</b> view lays the steps out on A4 pages, with their instructions, your notes and an equipment list.</p>
    <ul>
      <li>Set the author, notes, figures per row and equipment list on the left.</li>
      <li>The equipment list counts an item once, even if it appears in several steps. A coiled rope counts as a rope, unless a drawn rope ends in it.</li>
      <li><b>Print or save as PDF</b> opens the browser’s print dialog. Choose “Save as PDF” there for a file.</li>
      <li><b>Save as a web page</b> makes one file that opens in any browser, also offline.</li>
    </ul>
    <h3>The Export menu</h3>
    <ul>
      <li><b>This figure as SVG</b> stays sharp at any size and can be edited in a drawing program.</li>
      <li><b>This figure as PNG</b> is a picture for slides and messages.</li>
      <li><b>Project file</b> holds the whole design, to <To c="exchange">pass on or keep</To>.</li>
    </ul>
  </>,

  designs: <>
    <p><b>Designs</b> at the top left lists everything on this device, in four tabs: <b>My designs</b>, <b>Documents</b>, <b>Examples</b> and <b>Content</b>. One search covers the first three.</p>
    <ul>
      <li><b>Group by</b> sorts the list by date, topic or document.</li>
      <li><b>Topic</b> is where a design is filed. Changing it does not count as an edit.</li>
      <li><b>Duplicate</b> makes a copy to work on.</li>
    </ul>
    <h3>Examples</h3>
    <p>Examples open to look at. <b>Edit a copy</b> makes one your own. <b>Export → Copy a link to this example</b> makes a link that opens it at the same step.</p>
    <h3>Go back to an earlier version</h3>
    <p>RopeCanvas keeps up to 20 earlier versions of each design. Open the design, then <b>Designs → My designs → Earlier versions of the open design</b>, and choose <b>Restore</b>.</p>
  </>,

  notices: <>
    <p>A notice combines figures from your designs with text, warnings and lists on A4 pages. Choose <b>Designs → Documents → New notice</b>.</p>
    <ul>
      <li>The left side is the outline. <b>Add block</b> adds a block after the selected one, <b>Up</b> and <b>Down</b> move it.</li>
      <li>Click a block on the page to change it on the right. Click beside the page for the settings of the document: author, revision, date and style.</li>
      <li>Drawings are not copied. When you change a drawing, the notice shows the change until it is <To c="approval">approved</To>.</li>
    </ul>
    <h3>Blocks</h3>
    <table>
      <thead><tr><th>Block</th><th>What it is for</th></tr></thead>
      <tbody>
        <tr><td>Heading, Paragraph, List</td><td>Text</td></tr>
        <tr><td>Figure</td><td>One step of a design</td></tr>
        <tr><td>Comparison</td><td>Two or three figures side by side</td></tr>
        <tr><td>Method</td><td>All steps of a design, with their instructions</td></tr>
        <tr><td>Picture</td><td>Your own photos, one or several side by side</td></tr>
        <tr><td>Callout</td><td>A warning, note or tip</td></tr>
        <tr><td>TODO</td><td>What is still to be written or settled. It stands out on the page and prints with it, so delete it when it is done. The outline of a handbook counts the TODOs in each chapter, and <To c="approval">approval</To> says how many are open</td></tr>
        <tr><td>Table, Facts</td><td>Rows of text, or labelled facts for the head of a chapter. A cell of a table can also hold pictures, such as the symbols of a legend: pick the cell, then <b>Put a picture in this cell…</b></td></tr>
        <tr><td>Equipment list, Contents, Revisions</td><td>They fill themselves in</td></tr>
        <tr><td>Glossary</td><td>Terms and their meaning, in alphabetical order</td></tr>
        <tr><td>Page break</td><td>Starts a new page</td></tr>
      </tbody>
    </table>
    <h3>Text</h3>
    <ul>
      <li>Write <code>**bold**</code> and <code>*italic*</code>, or use the buttons below the field.</li>
      <li>Web addresses become links. <code>[text](https://…)</code> gives a link other words.</li>
      <li><b>Cross-reference</b> inserts the number of a figure or chapter. The number follows when things move.</li>
    </ul>
    <h3>Forces in a figure</h3>
    <p>Select a figure or method and set <b>Forces</b>. The values come from the simulation of the drawing, and the document says that they are an estimate.</p>
  </>,

  handbooks: <>
    <p>A handbook puts notices together as chapters, with a cover, common page numbers and one contents list.</p>
    <ol>
      <li>Write each chapter as a notice.</li>
      <li>Choose <b>Designs → Documents → New handbook</b>.</li>
      <li>Add a <b>Chapter</b> block for each notice and choose the notice.</li>
      <li>Add <b>Contents</b>, and <b>Equipment list</b> or <b>Glossary</b> if you need them.</li>
    </ol>
    <ul>
      <li><b>Part</b> and <b>Module</b> blocks divide a long handbook. Both are optional.</li>
      <li><b>Cover:</b> set the organisation and a picture in the settings of the document.</li>
      <li><b>Numbering:</b> chapters and figures are numbered by themselves. The settings of the document change how the numbers look. A chapter, module or part can also have a number of its own.</li>
      <li><b>Open the notice</b> leads from a chapter block to its notice.</li>
    </ul>
  </>,

  approval: <>
    <p>A release is a numbered copy that no longer changes. It lets you keep working on a drawing without changing an approved document.</p>
    <ul>
      <li><b>Approve and release</b>, in the settings of a document, releases the document and its drawings. From then on its figures stay as they are.</li>
      <li>If you edit an approved document, it becomes a draft again.</li>
      <li>If a drawing has changed since, the block is marked <b>Changed</b>. <b>Use the current drawing</b> takes over the change.</li>
      <li>Approve the notices of a handbook before the handbook.</li>
      <li>The <b>Revisions</b> block lists all releases, with who approved them and what changed.</li>
      <li><b>Export → Release this drawing…</b> releases a single drawing.</li>
    </ul>
    <p>Approval records who approved a document. It is not a signature, and RopeCanvas does not check the content.</p>
  </>,

  languages: <>
    <p>Designs and documents can be in English and German. The menus of the app are in English.</p>
    <ul>
      <li>Choose <b>EN</b> or <b>DE</b> in the top bar. In a language that is not the original, you translate.</li>
      <li>In a design, the panel on the right lists all words with the original above each field. In a document, select a block to translate it.</li>
      <li>What is not translated yet shows the original and is marked in yellow.</li>
      <li>Names of equipment and words such as “Figure” or “Contents” are translated for you.</li>
      <li>The original language of a design is set in the Sheet view under <b>Written in</b>.</li>
    </ul>
    <p>Printed pages and web pages use the language that is shown. Single figures as SVG or PNG use the original.</p>
  </>,

  exchange: <>
    <p>RopeCanvas has no server, so you pass on work as files.</p>
    <ul>
      <li><b>A design:</b> Export → <b>Project file</b>.</li>
      <li><b>A notice or handbook:</b> Export → <b>Document file, with its drawings</b>. It includes chapters and pictures.</li>
      <li><b>Open a file:</b> Designs → <b>Import project file</b>.</li>
    </ul>
    <h3>A folder instead of one file</h3>
    <p>A document can also be a folder, with a file for each chapter and drawing, and each picture once. This suits long handbooks and folders that a program such as Nextcloud keeps in sync: only what changed is written.</p>
    <ul>
      <li><b>Export → Save in a folder…</b> (Chrome and Edge on a computer) asks for a folder. If other things are in it, the document gets a new folder there. Later, <b>Save in the folder “…”</b> saves again. A chapter is saved with its handbook.</li>
      <li>Saving first brings in what others changed in the folder. If you both changed the same chapter, you choose what to keep.</li>
      <li><b>Export → Folder as a zip file</b> works in every browser.</li>
      <li><b>Open it:</b> Designs → Documents → <b>Import folder</b>, or <b>Import project file</b> for the zip file.</li>
    </ul>
    <p>Do not rename or change the pictures in the folder. If you take a chapter, drawing or picture out of a document, the next save removes its file from the folder. Chapters and drawings stay under Designs on your device.</p>
    <h3>Work on the same thing in turns</h3>
    <p>Import updates your copy if only the file has changed. If both sides have changed, you choose for each item: the file’s, your own, or both.</p>
    <h3>Backup</h3>
    <p>Your work is only in this browser. Export what matters and keep the files somewhere safe. A private window forgets everything when you close it.</p>
  </>,

  packs: <>
    <p>A content pack adds products with their own drawings, ropes with the elongation on their label, document styles, and examples. It is one file and holds data only.</p>
    <ul>
      <li><b>Install:</b> Designs → Content → <b>Import a content pack</b>. The import checks the file.</li>
      <li><b>Use products:</b> choose the set at the top of the symbol library, or change the <b>Version</b> of a placed symbol.</li>
      <li><b>Use a style:</b> choose it in the settings of a document. You can add your logo to it under Content.</li>
      <li><b>Turn off or remove</b> a pack under Content. Your drawings keep working and show generic symbols instead.</li>
    </ul>
    <p>If you send someone a file that uses a pack, they need the pack to see its products and styles.</p>
  </>,

  phone: <>
    <p>On a small screen the canvas takes all the space. The bar at the bottom opens one panel at a time: <b>Symbols</b>, the steps, and <b>Details</b>, which is called <b>Edit</b> while something is selected. On a phone, this manual is in the <b>Export</b> menu at the top right.</p>
    <table>
      <thead><tr><th>Touch</th><th>What it does</th></tr></thead>
      <tbody>
        <tr><td>Tap</td><td>Select, place a symbol, or add a rope point</td></tr>
        <tr><td>Drag an item</td><td>Move it</td></tr>
        <tr><td>Drag the empty canvas</td><td>Move the view</td></tr>
        <tr><td>Two fingers</td><td>Zoom and move the view</td></tr>
        <tr><td>Double-tap</td><td>Finish a rope or outline. The <b>Finish</b> button does the same</td></tr>
      </tbody>
    </table>
    <p><b>Install the app:</b> choose “Install app” or “Add to Home Screen” in the browser’s menu. RopeCanvas then has its own icon and opens without a network.</p>
  </>,

  keys: <>
    <table className="manual-keys">
      <thead><tr><th>Key</th><th>Action</th></tr></thead>
      <tbody>
        <tr><td>{TOOLS.map(([id, , key]) => <Key key={id}>{key}</Key>)}</td><td>{TOOLS.map(([, name], i) => (i ? name.toLowerCase() : name)).join(', ')}</td></tr>
        {KEYS.map(([keys, does]) => <tr key={does}><td>{keys.map((k) => <Key key={k}>{k}</Key>)}</td><td>{does}</td></tr>)}
      </tbody>
    </table>
    <p>On a Mac, use <Key>Cmd</Key> in place of <Key>Ctrl</Key> and <Key>Option</Key> in place of <Key>Alt</Key>.</p>
    <p>In text fields of documents, <Key>Ctrl+B</Key> makes text bold and <Key>Ctrl+I</Key> italic.</p>
  </>,
}
