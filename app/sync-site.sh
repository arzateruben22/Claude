#!/bin/sh
# Copy the restaurant's site into the app bundle, then sync the iOS project.
# Run from anywhere: app/sync-site.sh
set -e
cd "$(dirname "$0")"
rm -rf www
mkdir -p www/sites/core
cp -r ../*.html ../*.webmanifest ../shop.js ../sw.js ../css ../js ../fonts ../icons www/
# The shared core, without its tests, its server and its notes. The pages expect it at sites/core.
for part in ../sites/core/*.js ../sites/core/console ../sites/core/kit; do cp -r "$part" www/sites/core/; done
npx cap sync ios
echo "Synced. Open ios/App/App.xcodeproj in Xcode to build."
