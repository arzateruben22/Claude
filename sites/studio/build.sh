#!/usr/bin/env bash
# Builds sites/studio/dist: the showcase, the live viewer, and a working copy of
# every site under dist/work/, with the shared backend's browser files beside
# them, so every link works from one folder.
# Run from anywhere:  bash sites/studio/build.sh
#   --public          only the sites whose owners agreed: for a copy that anybody can open (STUDIO_OUT says where)
#   --no-pictures     leaves the pictures unchecked, so that tools/shoot.mjs has something to photograph
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
sites="$repo/sites"
out="${STUDIO_OUT:-$here/dist}"

rm -rf "${out:?}"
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

# The showcase itself, and the one file of the backend it needs: the code a phone's camera reads.
cp "$here"/*.{html,css,js,svg,png} "$out/"
cp -R "$here/fonts" "$here/shots" "$out/"
cp "$sites/core/qr.js" "$out/qr.js"

# The shared backend. Sites load it from ../core/, so it sits beside them.
copy "$sites/core" "$out/work/core"

# Every site the showcase links to: <folder under sites/> <name under work/>
while read -r from to; do
  [ -d "$sites/$from" ] || { echo "Not there yet, left out: sites/$from" >&2; continue; }
  copy "$sites/$from" "$out/work/$to"
done <<'LIST'
timetable         timetable
walk-in           walk-in
upscale-site      upscale-site
upscale/house-menu upscale-templates/house-menu
upscale/studio     upscale-templates/studio
fade-district     fade-district
md-cleaning       md-cleaning
cumulus           cumulus
work-order        work-order
route             route
paint-code        paint-code
lane-board        lane-board
the-room          the-room
tray-and-tongs    tray-and-tongs
over-the-coals    over-the-coals
now-serving       now-serving
cat-eye           cat-eye
stationery        stationery
the-hour          the-hour
hot-cold          hot-cold
pressure-map      pressure-map
LIST

# The car wash as a made-up shop, for the public copy.
node "$sites/md-cleaning/tools/sample.mjs" "$out/work/md-cleaning" "$out/work/last-rinse"

# Taqueria Los Güeros lives at the root of the repo, one level higher than the
# others, so its path to the shared backend is shortened on the way in.
g="$out/work/los-gueros"
mkdir -p "$g"
for f in index.html account.html owner.html shop.js sw.js manifest.webmanifest owner.webmanifest css js fonts media icons img; do
  [ -e "$repo/$f" ] && cp -R "$repo/$f" "$g/"
done
sed -i.bak 's#"sites/core/#"../core/#g' "$g"/*.html && rm -f "${g:?}"/*.bak

# Not here: Lumevina (a live client site on another branch) and Shawarma Queen.

case " $* " in *" --public "*) node "$here/tools/public.mjs" "$out" || { rm -rf "${out:?}"; exit 1; } ;; esac

fail=""
# Writes the studio's name, the links and the counts into the two pages, so that both read without
# scripts, and says when work.js offers a page or implies a picture that is not there.
checks="$(node "$here/tools/fill.mjs" "$out" "$@")" || { rm -rf "${out:?}"; exit 1; }
[ -z "$checks" ] || fail="$checks"$'\n'
# Nothing is listed in search yet. Every page must carry the full line itself,
# so a copy put online by hand is safe too.
while IFS= read -r -d '' f; do
  grep -qiE '<meta[^>]*name="robots"[^>]*content="noindex, *nofollow"' "$f" ||
    fail="$fail  no robots line: ${f#"$out"/}"$'\n'
done < <(find "$out" -name '*.html' -print0)
# Nothing that looks like a secret key leaves this folder.
if grep -rlE '(sk|rk)_(live|test)_[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9]{16,}|sb_secret_[A-Za-z0-9]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY' "$out" >/dev/null 2>&1; then
  fail="$fail  a file looks like it holds a secret key"$'\n'
fi
[ -z "$fail" ] || { printf 'Not built. Fix these first:\n%s' "$fail" >&2; rm -rf "${out:?}"; exit 1; }
echo "Built $(find "$out" -type f | wc -l) files, $(du -sh "$out" | cut -f1) in $out"
