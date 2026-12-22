#!/usr/bin/env bash
# Builds sites/studio/dist: the showcase, the live viewer, and a copy of each
# live demo under dist/work/, so every link works from one folder.
# Run from anywhere:  bash sites/studio/build.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
out="$here/dist"

rm -rf "$out"
mkdir -p "$out/work"

# The showcase itself
cp "$here"/{index.html,viewer.html,styles.html,style.css,viewer.css,app.js,viewer.js,swirl.js,work.js} "$out/"
cp -R "$here/fonts" "$here/shots" "$out/"

copy() { # copy <from> <to>, leaving out notes, tests, screenshots and server code
  mkdir -p "$2"
  (cd "$1" && tar cf - --exclude='*.md' --exclude='screenshots' --exclude='shots' \
     --exclude='server' --exclude='dist' --exclude='node_modules' .) | (cd "$2" && tar xf -)
}

# Taqueria Los Güeros lives at the repo root
mkdir -p "$out/work/los-gueros"
cp -R "$repo"/{index.html,css,js,fonts,media,icons,manifest.webmanifest,sw.js} "$out/work/los-gueros/"

# Shawarma Queen is off the showcase for now (off: true in work.js).
# copy "$repo/sites/shawarma-queen" "$out/work/shawarma-queen"
rm -f "$out"/shots/shawarma-queen-*
# Ship only the screenshots the pages use (the rest stay in shots/ for later).
for f in "$out"/shots/*; do
  grep -q "shots/$(basename "$f")" "$out"/{index.html,viewer.html,app.js,viewer.js,work.js} || rm -f "$f"
done
copy "$repo/sites/upscale-site"   "$out/work/upscale-site"
copy "$repo/sites/basalt"         "$out/work/upscale-app"
copy "$repo/sites/upscale"        "$out/work/upscale-templates"
copy "$repo/sites/fade-district"  "$out/work/fade-district"
copy "$repo/sites/md-cleaning"    "$out/work/md-cleaning"

# Lumevina is not copied: its site is large and lives on another branch.
# Its card says "Live demo shown on request" until it has a link.

# Same rule as everywhere else: nothing here is listed in search yet. Every page
# must carry the full line itself, so a copy put online by hand is safe too.
left=""
while IFS= read -r -d '' f; do
  grep -qiE '<meta[^>]*name="robots"[^>]*content="noindex, *nofollow"' "$f" || left="$left  ${f#$out/}"$'\n'
done < <(find "$out" -name '*.html' -print0)
[ -z "$left" ] || { printf 'These pages need <meta name="robots" content="noindex, nofollow">:\n%s' "$left"; exit 1; }
echo "Built $(find "$out" -type f | wc -l) files, $(du -sh "$out" | cut -f1) in $out"
