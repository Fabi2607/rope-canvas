# The folder format

A notice or handbook with everything it uses, as a folder:

```
lehrbuch/
  handbook.ropecanvas.json                     the document itself (notice.ropecanvas.json for a notice)
  chapters/knots-3f9a1c.ropecanvas.json        a chapter
  drawings/haul-3-1-b2207e.ropecanvas.json     a drawing
  releases/haul-3-1-2-9d41aa.ropecanvas.json   a release that something is pinned to
  pictures/p0a…f3-1600x1200.jpg                a picture: its id, and its size in pixels
```

A zip file of it holds this folder.

## Rules

- **Each JSON file is a project file** as `model/file-format.ts` reads it, with one design, document or release. `known` holds the states that part was exchanged in (`model/exchange.ts`). There is no list of the files.
- **A part is known by the id in its file.** Its name is made from the title once and then kept, so a new title does not move the file. The six digits come from the id, so two people never give different chapters the same name.
- **The document lies at the top**, one to a folder. What it does not refer to, directly or through a chapter, is ignored.
- **A second file with the same id is another version of that part.** Sync clients leave one when two people changed a file (`… (conflicted copy …).json`, `….sync-conflict-….json`). The shortest name counts as the original.
- **Pictures are named by their content** (`pictureId`, of the picture as a data URL), so they never change. One whose content does not match its name was edited, or has arrived only in part, and is not used.
- **A missing file means nothing.** It may not have arrived yet. The app says how much is missing and takes nothing out of the document because of it.

## Saving

1. Read the project files. If one cannot be read, stop.
2. Import them, and further versions after them. Where both sides changed a part, ask.
3. Look at the folder again. If anything changed since step 1, start over.
4. Write the parts that differ: pictures, releases, drawings, chapters, and the document last. A save that breaks off leaves no reference to something that is missing.
5. Remove the further versions that were imported.
6. Remove the files of what the document in the folder used at step 1 and no longer uses. Step 2 has brought all of it into the library, so nothing is lost. Files that it did not use at step 1 stay: they may belong to a save that is still under way, or to somebody else.

Between steps 3 and 4 a sync client can still replace a file. Browsers offer no way to write only if a file is unchanged.
