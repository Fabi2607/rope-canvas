# Plan: documents (sheets, technical notices, handbooks)

RopeCanvas today makes one kind of output: a design (one method, a list of steps) printed as a sheet.
This plan adds documents that assemble designs: technical notices and full instruction handbooks.
The sheet becomes the simplest document.

## Decisions

- **Who:** both teams making their own training material and formal procedures that need approval and versioning.
- **Figures are linked, not copied.** A document refers to a design's step. It follows the latest drawing unless it is
  pinned to a release. Approving a document pins everything it uses. A pinned figure whose design changed since shows a
  badge and can be updated in one click.
- **A4 pages, broken automatically:** documents show on screen as the A4 pages they print on. Blocks do not break
  inside; a method runs over pages row by row; headings stay with what follows; the contents give page numbers.
- **Languages:** English and German first, others later as dictionaries. **Content only:** what authors write and the
  words documents generate. The app's own interface is not translated in this work.
- **Examples:** our own sample notice and handbook ship in every build; notices made from other
  publications come with their content pack.

The rules in [AGENTS.md](../AGENTS.md) hold: offline only, no judgement (callouts and correct/avoid marks are the
author's), original artwork, third-party content removable.

## Model

New file `src/model/documents.ts`, pure like the rest of the model.

```ts
type Lang = 'en' | 'de'                 // more later
type Text = Partial<Record<Lang, string>>

interface FigureRef { design: string; step: string; pin?: number }   // pin: a release number

type Block =
  | { type: 'heading'; id; level: 1 | 2 | 3; text: Text }
  | { type: 'paragraph'; id; text: Text }
  | { type: 'figure'; id; ref: FigureRef; caption: Text; crop?: Box }
  | { type: 'compare'; id; figures: { ref: FigureRef; caption: Text }[] }
  | { type: 'method'; id; design: string; pin?: number }       // a whole design, laid out as the sheet does today
  | { type: 'callout'; id; tone: 'warning' | 'note' | 'tip'; text: Text }
  | { type: 'table'; id; rows: Text[][] }
  | { type: 'include'; id; doc: string; pin?: number }        // a notice as a chapter of a handbook
  | { type: 'part' | 'module'; id; text: Text; number?: string } // optional divisions of a handbook, over its chapters
  | { type: 'equipment' | 'contents' | 'pageBreak'; id }

interface Doc {
  id; kind: 'notice' | 'handbook'; title: Text
  languages: Lang[]                     // the first is the original
  blocks: Block[]
  meta: { author; revision; status: 'draft' | 'approved'; approvedBy; validFrom }
  updated
}
```

- **A handbook** is a document of `include` blocks plus front matter and generated blocks (contents, equipment index,
  glossary). Its notices also stand alone.
- **Releases** are deliberate, numbered snapshots of a design or document (number, date, note), apart from the automatic
  version history. Approving a document releases it and pins its figures and included notices.
- **Translations of designs** sit next to the original text, so existing designs need no change:
  `Design.translations?: Partial<Record<Lang, Record<string, string>>>`, keyed by `<stepId>.title`, `<stepId>.text`,
  `<itemId>.label` and so on. `Scene` takes a language and falls back to the original.
- **Generated words** (equipment names, "Figure", "Equipment", "Contents", "Step") come from a small dictionary per
  language.

## Storage and files

- IndexedDB: new stores `documents` and `releases`.
- Files: `FILE_VERSION` 3. A bundle holds documents, the designs they use and the releases they are pinned to.
  `parseFile` keeps reading single-design files.

## Phases

Each phase is its own branch, merged when it works and `npm run check` passes.

1. **Model, storage, bundle files.** Types, block operations, releases and pinning, translation fallback, unit tests.
   No interface.
2. **Renderer.** One document renderer in `src/document`. The sheet becomes a one-block document and looks as it does
   now. Approximate print layout: figures and callouts do not break across pages, a running header.
3. **Notice editor.** Designs and documents side by side in the library. An outline, blocks shown as printed, a block
   panel, a figure picker with thumbnails, a way from a figure into the design editor and back. Phone layout and touch.
   **Phases 1 to 3 are the first merge to `main`.**
4. **Releases and approval.** Release, approve, the revision block, changed-since-release badges, pinned figures in
   bundles.
5. **Languages.** Language switcher in the document and design editors with the original beside the translation,
   missing translations marked, printing in either language.
6. **Handbooks.** Notices as chapters, chapter and figure numbers (Fig. 3.2), cross-references that survive reordering,
   contents (with page numbers, since pages are laid out in the app), a combined equipment index, a glossary.
   Cross-references are `[[ref:<block id>]]` tokens in text, inserted from a list; each chapter starts a page.
7. **Examples.** Our own sample notice and short handbook in every build; a notice for each group of reference cases
   or of a content pack's examples.
   Done as one notice for each source and group of reference cases, built from the cases a build holds.

## Later

- Exact pagination with page numbers in the contents.
- ~~Standalone HTML export~~ (done: Export → Web page, and Save as a web page on the sheet); DOCX export if teams need to submit Word files (needs a library bundled into the app).
- More languages; translating the app's interface.
