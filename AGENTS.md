# Working on RopeCanvas

## Rules that do not bend

1. **Offline first.** No account, backend, analytics or runtime network request.
2. **No judgement in the drawing tool.** No force calculation, compatibility check or safe/unsafe rating. The correct/avoid/caution marks are symbols the author places.
3. **Original artwork only.** `references/` is git-ignored third-party material: use it for style, never copy figures, symbols or layouts. See [docs/drawing-style.md](docs/drawing-style.md).
4. **The model stands alone.** `src/model` imports nothing from other folders and no UI library (lint enforces this). A future simulation may read the model; the model never depends on it.

## Where things are

| Folder | Contents |
|---|---|
| `src/model` | Types, geometry, symbol catalog (size and ports), item and step operations, undo history, file format. Pure functions. |
| `src/draw` | Symbol artwork and `Scene`, the only figure renderer. Canvas, thumbnails, sheet and exports all use it. |
| `src/cases` | Reference figures. They are test cases and, through `examples.ts`, the examples library in the app (loaded on demand). A new case needs a group there. |
| `src/examples` | Our own examples. Every build contains them, so they use no products and follow no publication. |
| `src/editor` | Store, canvas interaction, panels. |
| `tools/knots` | Ties knots and pulls them tight; runs on the developer's machine, not in the app. |
| `src/document` | `DocumentView`, the one renderer of documents (notices, handbooks) and of the sheet; the document editor and its store (own undo history); the words documents write themselves in each language. |
| `src/sheet` | Printable instruction sheet: the design as a document with one method in it. |
| `src/export`, `src/storage` | SVG/PNG/project files; IndexedDB designs and versions. |

## Things to know

- Every step owns all its items. Items keep their `id` when a step is copied; the equipment list and "Copy to later steps" rely on that.
- Attached rope nodes store a gear id and port. Their x/y is only a fallback; always go through `resolveNodes`.
- A knot at a rope's end has a port at the tip of its tail (`knotTail` in `geometry.ts`), for another rope to tie on: its `attach.gear` is the rope's id and its port `start-tail` or `end-tail`. A rope tied on starts plain and leaves along the tail. Ropes that hang off each other's tails have no port, so they fall back to their stored x/y.
- A port with a radius is a sheave. `ropeShape` computes the tangents and the arc. Rope ends always go to the port centre.
- Knots are tied loosely in `tools/knots/loose.ts`, pulled tight by `npm run knots [name…]`, and stored in the generated `model/knot-paths.ts` (never edit it by hand). `model/knots.ts` cuts them into runs in drawing order. Hitches and knots with an eye have parts behind a connector: place them before it in the item list. A knot's line ports have a `lead`, the way the strand points, and rope leaves along it. Rope and eyes pass through connector bars: `model/through.ts` finds which leg lies behind, and `Through` in `Scene.tsx` draws the bar over it and then the front legs, so several ropes can share a bar. `knots.test.ts` checks the crossings, so a new knot needs a test that it is the knot it claims to be. Knots placed as symbols are marked `rope: true` in the catalog: they take a rope colour and stay out of the equipment list.
- Carabiners are built from the measured frames in `model/carabiners.ts`: path, box and ports come from one frame, at one scale (113 mm = 54 units). `draw/carabiners.tsx` adds colours and the gate (snap, open, screw, twist); a pack's carabiners use both. Generic ones all have their ports at ±23.5, so they can replace each other.
- Ropes pass between a symbol's back and front. `over` on a rope node draws the section that starts there in front of all gear, `under` behind it (one side of a carabiner, when a rope is threaded through the opening).
- Symbols have a `back` part (under ropes) and a `front` part (over ropes).
- Adding a symbol: an entry in `model/catalog.ts` plus artwork in `draw/symbols.tsx` in the same coordinates. A test checks that both exist.
- Devices, document styles and examples that are not ours are content packs (`model/packs.ts`): data files with devices (size, ports, drawing as SVG markup), styles (colours, font stacks, fonts and logo as data URLs, page art) and examples (designs as project files hold them, read by `parseDesign`, each with a group and a source). `parsePack` checks everything; `cleanArt` lets through plain shapes only, so a pack can neither run code nor reach the network. Products and their drawings are registries (`installProducts`, `installArt`) that `packs/install.ts` fills; an item whose product is not installed draws as its generic symbol. The examples library and its notices (`cases/examples.ts`) add the installed packs' examples after ours. The Content tab imports, removes and exports packs, and adds a team's logo to a style. Every pack lives in a repository of its own, never here (the Petzl devices and tech tips in `rope-canvas-petzl`, an organisation's style in its own private one), next to this one: `PACK=../that-repository npm run pack` runs that repository's tests, builds its `pack.ts(x)` with `packs/build.test.ts`, and copies the result into `packs/local/` (ignored by Git), which the full build installs in advance (the local-packs part). Pack sources import from `../rope-canvas/src`; reference cases there run `checkCases` from `cases/checks.ts`. Tests never depend on such a pack; they import `e2e/fixtures/test-content.ropecanvas-pack.json`, a made-up one.
- Vendor products are versions of a generic symbol, in their pack's repository. They must have the generic symbol's port ids (`parsePack` refuses others). Use `shapeOf`, `gearName` and `productOf` for placed items, not `gearType(g.kind)`. Draw from photos of the real product, without logos, and leave a product out rather than guess.
- Third-party content must stay removable. `content.ts` lists the files of each part, and a build without a part replaces them with empty exports. So keep brand names, product names and sources out of every file here, including catalog search words: a new brand or source gets a pack of its own. `e2e/public.spec.ts` scans the public build.
- A rope that returns to its first port without end knots is a closed sling. Connector ports lie on the centre of the bar (`bar` in the catalog), so they sit in an eye and rope bends around them. Plain waypoints are rounded by `ropeShape`.
- Reference cases check rigging facts (strand counts, sag to scale, values), so fix the drawing or the tool, not the expected number. `npm run cases` writes a gallery; look at it after changing symbols or rope geometry. They use our own layouts: never trace the PDFs.
- Drags preview with `previewItems` and commit once, so one drag is one undo step.
- Phones and small windows get their own layout (`useCompact` in `editor/device.ts`, `.compact` and the same media query in `styles.css`): the canvas takes the screen, `Dock` opens one panel at a time over it, and the top bar shows icons. A finger taps to act and drags to pan, two fingers pinch; handles and port snapping grow for coarse pointers. Every mouse or keyboard action needs a way by touch. `e2e/mobile.spec.ts` checks this.
- The PNG app icons in `public/` are drawn by `npm run icons` (`tools/icons/make.ts`); change the mark there and in `icon.svg` together.
- Documents (`model/documents.ts`, plan in [docs/documents-plan.md](docs/documents-plan.md)) refer to designs and never copy them. A reference follows the latest drawing unless it is pinned to a release; approving pins everything. Author text is `Words` (one string per language), with the original as fallback; a design's own words are translated in `Design.translations` (its title, notes and steps by place; words in its items by their original wording, `itemKey`, so each wording is translated once). Show a step in a language with `itemsIn`. Equipment names in each language are in `document/gear-words.ts`; a test checks every symbol the list can show has one. Words a document writes itself come from `document/words.ts`, in every language. `DocumentView` lays documents out on A4 pages itself, on screen as in print: it measures each piece (a block, or one row of a method) and `document/pages.ts` splits them into pages; print CSS only prints those pages, one per sheet.
- A handbook's chapters are the notices it includes (`include` blocks). `readingOrder` numbers chapters and figures within them (3.2); a notice on its own numbers figures plainly. Cross-references in text are `[[ref:<block id>]]` tokens (`REF`, `targetsOf`), so they show the current number wherever the target moves; `brokenRefs` finds those pointing nowhere. Each chapter starts a page (`breakBefore`).
- Document examples are bundles (`DOC_EXAMPLES` in `cases/examples.ts`): our own notice and handbook in `examples/documents.ts`, in English and German, and one notice for each group of reference cases, made from whatever cases the build holds, so content parts stay removable. Opening one stores a copy with new ids (`copyOfBundle`). Generated blocks (contents, equipment) inside a chapter cover only that chapter.
- `export/html.tsx` saves a document or sheet as one web page: it renders `DocumentView` offscreen without author marks, waits for the pages to settle, and inlines the app's styles with their fonts as data URLs (relative to their stylesheet). No script; it prints like the app.
- Document styles (`document/styles.tsx`) change only the look: fonts, colours (`--doc-accent`, `--doc-warn`), a logo row and a `backdrop` behind each page, scoped to `.document.style-<class>`; pagination measures whatever they produce. Two are built in; a pack's styles get CSS from `style-css.ts` and the id `<pack>.<style>`, and may set page margins, which pagination follows. `Doc.style` names one; one not installed falls back to the first.
- Changing the saved shape: raise `FILE_VERSION` and convert old files in `parseFile`.

## Done means

`npm run check` passes, and changes to drawing or layout were looked at in the browser. Work on branches, with short imperative commit messages.
