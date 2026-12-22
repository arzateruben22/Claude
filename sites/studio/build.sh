#!/usr/bin/env bash
# Builds sites/studio/dist: the showcase, the live viewer, and a working copy of
# every site under dist/work/, with the shared backend's browser files beside
# them, so every link works from one folder.
# Run from anywhere:  bash sites/studio/build.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
sites="$repo/sites"
out="$here/dist"

rm -rf "$out"
mkdir -p "$out/work"

copy() { # copy <from> <to>, leaving out notes, tests, screenshots, tools and server code
  mkdir -p "$2"
  (cd "$1" && tar cf - --exclude='*.md' --exclude='*.test.mjs' --exclude='screenshots' --exclude='shots' \
     --exclude='./server' --exclude='./test' --exclude='./tools' --exclude='./example' \
     --exclude='dist' --exclude='node_modules' .) | (cd "$2" && tar xf -)
}

# UPSCALE's facts live in upscale-site/shop.js. Its two style studies carry a copy, because the
# checks compare a page with the shop.js beside it. Edit the first; this keeps the copies the same.
for study in house-menu studio; do
  [ -d "$sites/upscale/$study" ] || continue
  cmp -s "$sites/upscale-site/shop.js" "$sites/upscale/$study/shop.js" || cp "$sites/upscale-site/shop.js" "$sites/upscale/$study/shop.js"
done

# The showcase itself
cp "$here"/*.{html,css,js} "$out/"
cp -R "$here/fonts" "$here/shots" "$out/"
# Ship only the pictures the pages use (the rest stay in shots/ for later).
for f in "$out"/shots/*; do
  grep -qF "shots/$(basename "$f")" "$out"/*.{html,js,css} || rm -f "$f"
done

# The shared backend. Sites load it from ../core/, so it sits beside them.
copy "$sites/core" "$out/work/core"

# Every site the showcase links to: <folder under sites/> <name under work/>
while read -r from to; do
  [ -d "$sites/$from" ] || { echo "Not there yet, left out: sites/$from" >&2; continue; }
  copy "$sites/$from" "$out/work/$to"
done <<'LIST'
timetable         timetable
upscale-site      upscale-site
upscale           upscale-templates
fade-district     fade-district
md-cleaning       md-cleaning
work-order        work-order
route             route
paint-code        paint-code
lane-board        lane-board
the-room          the-room
tray-and-tongs    tray-and-tongs
over-the-coals    over-the-coals
now-serving       now-serving
stationery        stationery
the-hour          the-hour
hot-cold          hot-cold
pressure-map      pressure-map
LIST

# Taqueria Los Güeros lives at the root of the repo, one level higher than the
# others, so its path to the shared backend is shortened on the way in.
g="$out/work/los-gueros"
mkdir -p "$g"
for f in index.html account.html owner.html shop.js sw.js manifest.webmanifest owner.webmanifest css js fonts media icons img; do
  [ -e "$repo/$f" ] && cp -R "$repo/$f" "$g/"
done
sed -i.bak 's#"sites/core/#"../core/#g' "$g"/*.html && rm -f "$g"/*.bak

# Not here: Lumevina (a live client site on another branch) and Shawarma Queen (off in work.js).

fail=""
# Nothing is listed in search yet. Every page must carry the full line itself,
# so a copy put online by hand is safe too.
while IFS= read -r -d '' f; do
  grep -qiE '<meta[^>]*name="robots"[^>]*content="noindex, *nofollow"' "$f" ||
    fail="$fail  no robots line: ${f#"$out"/}"$'\n'
done < <(find "$out" -name '*.html' -print0)
# Every page the showcase offers is really there. (Styles with off: true are not offered.)
if command -v node >/dev/null; then
  while IFS= read -r href; do
    [ -f "$out/$href" ] || fail="$fail  linked in work.js, not there: $href"$'\n'
  done < <(cd "$out" && node -e 'global.window = {}; require("./work.js");
    window.STUDIO.styles.filter((s) => !s.off).forEach((s) => s.pages.forEach((p) => p.href && console.log(p.href.split(/[?#]/)[0])))')
fi
# Nothing that looks like a secret key leaves this folder.
if grep -rlE '(sk|rk)_(live|test)_[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9]{16,}|sb_secret_[A-Za-z0-9]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY' "$out" >/dev/null 2>&1; then
  fail="$fail  a file looks like it holds a secret key"$'\n'
fi
[ -z "$fail" ] || { printf 'Not built. Fix these first:\n%s' "$fail" >&2; rm -rf "$out"; exit 1; }
echo "Built $(find "$out" -type f | wc -l) files, $(du -sh "$out" | cut -f1) in $out"
