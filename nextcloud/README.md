# RopeCanvas in Nextcloud (prototype)

A Nextcloud app that contains RopeCanvas. Drawings and documents open from Files with a click, “New rope drawing” is in the New menu, and “Save to Nextcloud” writes them back. A drawing is one file; a document is a folder with a file for each chapter, drawing and picture ([docs/folder-format.md](../docs/folder-format.md)), so several people can work on the chapters of one handbook. Sharing, permissions and earlier versions are Nextcloud's.

```sh
./build.sh                                  # builds the app into build/ropecanvas
./start.sh                                  # a Nextcloud with it, at http://localhost:8088 (Docker)
../node_modules/.bin/playwright test        # tests against that Nextcloud
docker rm -f ropecanvas-nextcloud && docker volume rm ropecanvas-nextcloud   # removes it with all its files
```

`start.sh` creates the users admin/admin, anna/rope-canvas-anna and ben/rope-canvas-ben. The container shows `build/ropecanvas` as it is: after another `build.sh`, reload the page. For a real Nextcloud (33 to 35), copy `build/ropecanvas` to its `custom_apps` and enable the app.

## How it works

- `app/` is the PHP side: one page, and a listener that adds `src/files.ts` to Files. It stores nothing.
- `src/main.tsx` starts the app with a bar above it (`host` of `App`). The standalone app contains nothing of this folder and makes no network requests.
- The copy in the browser stays the one that is worked on, in a database for each user.
- `src/dav.ts` makes a folder in Nextcloud an `OpenFolder` (`src/storage/folders.ts`), so documents are saved by the same code as in a folder on the computer (`saveInFolder`): it brings in what others changed, asks where both changed the same chapter or drawing, and writes only what differs. Project files that did not change since are not fetched again while the page is open.
- Every file is written only while it is in the state it was last seen in (`If-Match` with its ETag). If somebody else was faster, everything is read and brought together again.
- `src/sync.ts` knows what is saved where. A click on a chapter's or drawing's file in a document's folder opens it as part of that document. A version of a single drawing that is kept beside ours gets a file of its own.
- A whole document in one file, as the app exports it, opens too, and gets a folder of its own when it is saved.

## Not done

- Showing how far a long save is: the first one of a large handbook with hundreds of pictures takes about a minute, later ones a few seconds.
- Removing files of chapters, drawings and pictures that a document no longer uses.
- Opening the app without a network. Once open, drawing goes on without one, and saving waits.
- Saving to Nextcloud by itself, and noticing changes of others before saving.
- Following a file that was moved or renamed: open it from its new place.
- Content packs for everybody; each user imports them in their browser.
- A preview picture or an icon of its own in Files, translations, and signing for the app store.
