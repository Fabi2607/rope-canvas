# RopeCanvas in Nextcloud (prototype)

A Nextcloud app that contains RopeCanvas. Project files open from Files with a click, “New rope drawing” is in the New menu, and “Save to Nextcloud” writes the file back. Sharing, permissions and earlier versions are Nextcloud's.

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
- The copy in the browser stays the one that is worked on, in a database for each user. `src/sync.ts` writes a file only while it is in the state it was last read in (`If-Match` with its ETag). Otherwise it brings both together as an import does (`src/model/exchange.ts`), and asks where both changed. A version kept beside ours gets a file of its own.

## Not done

- Opening the app without a network. Once open, drawing goes on without one, and saving waits.
- Saving to Nextcloud by itself, and noticing changes of others before saving.
- Following a file that was moved or renamed: open it from its new place.
- Content packs for everybody; each user imports them in their browser.
- A preview picture or an icon of its own in Files, translations, and signing for the app store.
