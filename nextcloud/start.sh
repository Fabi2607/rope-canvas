#!/bin/sh
# Starts a Nextcloud for trying out the app at http://localhost:8088, with the users admin, anna and ben.
# It is for this computer only: the passwords are in this file.
set -e
cd "$(dirname "$0")"
NAME=ropecanvas-nextcloud
RUN=$(command -v docker || command -v podman)
[ -d build/ropecanvas/js ] || ./build.sh
if "$RUN" container inspect $NAME >/dev/null 2>&1; then
  "$RUN" start $NAME >/dev/null
else
  "$RUN" run -d --name $NAME -p 127.0.0.1:8088:80 -v $NAME:/var/www/html \
    -v "$PWD/build/ropecanvas:/var/www/html/custom_apps/ropecanvas:ro" \
    -e SQLITE_DATABASE=nextcloud -e NEXTCLOUD_ADMIN_USER=admin -e NEXTCLOUD_ADMIN_PASSWORD=admin \
    -e NEXTCLOUD_TRUSTED_DOMAINS=localhost docker.io/library/nextcloud:35-apache >/dev/null
fi
occ() { "$RUN" exec -u www-data "$@"; }
echo 'Waiting for Nextcloud…'
i=0
until occ $NAME php occ status 2>/dev/null | grep -q 'installed: true'; do
  i=$((i + 1)); [ $i -lt 90 ] || { echo 'Nextcloud did not start:'; "$RUN" logs --tail 20 $NAME; exit 1; }
  sleep 2
done
occ $NAME php occ app:enable ropecanvas
# Its welcome would lie over the page.
occ $NAME php occ app:disable firstrunwizard
# Just after the installation Nextcloud's own jobs may lock its small database for a moment: try again then.
for u in anna ben; do
  i=0
  until occ $NAME php occ user:info $u >/dev/null 2>&1; do
    i=$((i + 1)); [ $i -lt 10 ] || { echo "The user $u could not be created."; exit 1; }
    occ -e OC_PASS=rope-canvas-$u $NAME php occ user:add --password-from-env --display-name $u $u || sleep 2
  done
done
echo 'Ready: http://localhost:8088 (admin/admin, anna/rope-canvas-anna, ben/rope-canvas-ben)'
