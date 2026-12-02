#!/bin/sh
# Runs ON THE SERVER, piped over SSH by the deploy job:  ssh … sh -s -- <commit> < deploy/activate.sh
# ~/speed-demo/incoming (just uploaded) becomes ~/speed-demo/app; the old app is kept as ~/speed-demo/previous.
set -eu
ROOT=$HOME/speed-demo
DOCROOT=$HOME/public_html/speed-demo.uniguard.co.id

[ -f "$ROOT/shared/.env" ] || { echo "Missing $ROOT/shared/.env - create it first (see README)" >&2; exit 1; }
for dir in app/public framework/cache/data framework/sessions framework/views logs; do
    mkdir -p "$ROOT/shared/storage/$dir"
done

cd "$ROOT/incoming"
ln -s "$ROOT/shared/.env" .env
ln -s "$ROOT/shared/storage" storage
ln -s ../storage/app/public public/storage
echo "$1" >VERSION
php artisan migrate --force

rm -rf "$ROOT/previous"
if [ -d "$ROOT/app" ]; then mv "$ROOT/app" "$ROOT/previous"; fi
mv "$ROOT/incoming" "$ROOT/app"
cd "$ROOT/app"
php artisan optimize # caches config and routes with the final paths

# cPanel forces document roots inside public_html: point ours at the app (first deploy only).
if [ ! -L "$DOCROOT" ]; then
    if [ -d "$DOCROOT" ]; then mv "$DOCROOT" "$DOCROOT.cpanel-default"; fi
    ln -s "$ROOT/app/public" "$DOCROOT"
fi
echo "deployed $1"
