#!/bin/sh
# Builds the Nextcloud app into nextcloud/build/ropecanvas.
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm ci --no-audit --no-fund
# In place, as a running container has the folder mounted.
mkdir -p build/ropecanvas
cp -r app/. build/ropecanvas/
cp ../LICENSE build/ropecanvas/
../node_modules/.bin/tsc -p . --noEmit
../node_modules/.bin/vite build --mode app
../node_modules/.bin/vite build --mode files
