# RopeCanvas

Draw rope systems and step-by-step methods for professional mountain and cave rescue. Runs in the browser, works without a network, and keeps everything on your device.

RopeCanvas is a drawing tool. It does not calculate forces or judge whether a system is safe.

## How it works

- A **design** is a list of **steps**. Each step has a title, instructions and its own complete figure. A new step starts as a copy of the one before.
- **Ropes run around sheaves.** Click a pulley while drawing a rope and it wraps the wheel. Ropes follow the gear they are attached to. A section can also be set to pass in front of gear.
- **Knots:** rope ends take a figure-eight by default, or another knot such as a slip knot. Knots in the middle of a system (butterfly, clove hitch, load-sharing knot and others) are in the library under Knots.
- The **Sheet** view turns the steps into an A4 instruction sheet with an equipment list, ready to print or save as PDF.
- **Examples:** Designs → Examples holds 50 ready-made drawings: cave rescue figures, tyrolean tests and the 14 tips Petzl lists under caving. Opening one makes your own copy.
- Figures export as SVG and PNG. Project files (`.ropecanvas.json`) move designs between devices.

- Symbols come as **generic** or as a **specific product** (so far Petzl STOP, SIMPLE, I'D S, MAESTRO S, CROLL S, MICRO TRAXION, TANDEM and NEST). Choose the set at the top of the library, search by product name, or switch a placed item under "Version"; its ropes stay attached.

## Run it

```bash
npm install
npx playwright install chromium   # once, for the end-to-end tests
npm run dev                       # development server
npm run check                     # types, lint, unit tests, build, end-to-end tests
npm run cases                     # draws the reference cases into cases-out/index.html
npm run build && npm run preview  # production build, with offline support
npm run build:public              # the same without third-party content, in dist-public/
npm run deploy                    # runs the check, then publishes dist-public/
npm run icons                     # redraws the PNG app icons in public/
```

Offline support comes from a service worker, so it needs the production build served over HTTPS or localhost. After the first visit the app opens without a network.

On a phone the canvas takes the screen; Symbols, Steps and Details open from the bar at the bottom. Tap to place and to add rope points, drag with one finger to move the view and pinch to zoom. Installed from the browser menu, the app gets its own icon.

## Choosing what a build contains

`npm run build` includes everything. `CONTENT` selects the parts that show other companies' products or retell their publications:

| Part | Contents |
|---|---|
| `petzl-products` | Petzl products in the symbol library |
| `petzl-caving-tips` | Examples after Petzl's caving tech tips |
| `petzl-tyrolean-tips` | Examples after Petzl's tyrolean tech tip |
| `handbook` | Examples after the Cave Rescue handbook |

```bash
CONTENT=petzl-products npm run build           # only this part
CONTENT=petzl-products,handbook npm run build  # several
CONTENT=none npm run dev                       # also works for the development server
```

**To publish, use `npm run deploy`. It uploads `dist-public/`, never `dist/`.** It contains none of these parts. A design that uses a left-out product shows the generic symbol and keeps the product in its file.

The site is the Cloudflare Pages project `rope-canvas` (https://rope-canvas.pages.dev). Log in once with `npx wrangler login`. Do not run `wrangler deploy`: it may set the project up as a Worker and publish `dist/`.

Forgejo does this by itself: `.forgejo/workflows/deploy.yml` checks every push and publishes `main`. It needs a runner with the label `docker` and two secrets under Settings → Actions → Secrets:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with only the permission Account → Cloudflare Pages → Edit
- `CLOUDFLARE_ACCOUNT_ID`: the account ID from the Cloudflare dashboard

## Keys

| Key | Action |
|---|---|
| V R G A D T I | Select, rope, terrain, arrow, dimension, text, magnifier |
| Enter / Backspace / Esc | Finish / remove last point / cancel while drawing |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Ctrl+C, X, V, D | Copy, cut, paste, duplicate |
| Ctrl+G, Ctrl+Shift+G | Group, ungroup |
| Arrows, with Shift | Move by 1 or 10 |
| [ and ] | Rotate by 15° |
| C | Select gear connected at its ports |
| 0, + and − | Fit, zoom |
| Alt while dragging | No snapping |
| Space or middle button, drag | Pan |

## Product names

Product names and trademarks belong to their owners. The product drawings are our own simplified illustrations, without logos. They are not supplied or endorsed by the manufacturers and do not replace the instructions for use.

## License

[MIT](LICENSE)
