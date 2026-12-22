#!/usr/bin/env bash
# Makes a folder that works by itself, from a site in this repository.
#
#   bash sites/core/tools/package.sh <site folder> <out folder> [--public] [--live <file>]
#
#     The website: the site's own files, and the core beside them in core/. Put it online
#     as it is. It is refused when check-static.mjs finds a fault (a page without noindex,
#     a price that is not on the page, a key in a file), when a page asks for something
#     outside the folder, or for a file that is not there.
#
#     --public      takes noindex off the pages search engines may list. Without it every
#                   page keeps it. The owner's page and the pages that open emailed links
#                   keep it always.
#     --live <file> connects the site to its server. The file is JSON and stays out of the
#                   repository:  { "api": "https://.../functions/v1/api", "stripeKey": "pk_..." }
#                   Both values are public ones: every visitor's browser gets them.
#
#   bash sites/core/tools/package.sh --server <site folder> <out folder>
#
#     The server: a supabase/ folder with the three functions, the core and this shop's
#     shop.js, ready for "npx supabase functions deploy". There are no keys in it.
#
# The out folder must be new or empty. Nothing in the repository is changed.
set -euo pipefail

tools="$(cd "$(dirname "$0")" && pwd)"
core="$(cd "$tools/.." && pwd)"

stop() { echo "package.sh: $*" >&2; exit 1; }
usage() { sed -n '4,21p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }

mode="site"; site=""; out=""; public="no"; live=""
while [ $# -gt 0 ]; do
  case "$1" in
    --server) mode="server" ;;
    --public) public="yes" ;;
    --live) shift; [ $# -gt 0 ] || usage; live="$1" ;;
    --*) usage ;;
    *) if [ -z "$site" ]; then site="$1"; elif [ -z "$out" ]; then out="$1"; else usage; fi ;;
  esac
  shift
done
[ -n "$site" ] && [ -n "$out" ] || usage
[ -d "$site" ] || stop "there is no folder $site"
site="$(cd "$site" && pwd)"
[ -f "$site/shop.js" ] || stop "there is no shop.js in $site"
if [ -n "$live" ]; then
  [ "$mode" = "site" ] || stop "--live is for the website. The server gets its settings in the dashboard."
  [ -f "$live" ] || stop "there is no file $live"
  live="$(cd "$(dirname "$live")" && pwd)/$(basename "$live")"
fi
if [ "$mode" = "server" ] && [ "$public" = "yes" ]; then stop "--public is for the website"; fi

if [ -e "$out" ]; then
  [ -d "$out" ] || stop "$out is not a folder"
  [ -z "$(ls -A "$out")" ] || stop "$out is not empty. Give a new folder, so that nothing old goes online with it."
fi
case "$(realpath -m "$out")/" in "$site"/*|"$core"/*) stop "the out folder can not be inside the site or the core" ;; esac

# Half a folder must never be put online: what was made is taken away again when something is wrong.
made="no"
clean() { if [ "$made" != "yes" ] && [ -d "$out" ]; then rm -rf "$out"; fi; }
trap clean EXIT

# copy <from> <to> [more tar options]: the files a visitor or a server needs, and no notes, tests, pictures of tests or hidden files.
copy() {
  local from="$1" to="$2"; shift 2
  mkdir -p "$to"
  (cd "$from" && tar cf - --exclude='.[!./]*' --exclude='*.md' --exclude='*.test.mjs' --exclude='node_modules' \
     --exclude='screenshots' --exclude='shots' --exclude='dist' --exclude='./server' --exclude='./test' --exclude='./tools' "$@" .) | (cd "$to" && tar xf -)
}

if [ "$mode" = "server" ]; then
  mkdir -p "$out/supabase/functions/_shared/core/server"
  out="$(cd "$out" && pwd)"
  node "$tools/package.mjs" server "$site" "$out"
else
  # The site as it is in the repository: section 3 of API.md, checked by the tool every site is checked with.
  report="$(node "$tools/check-static.mjs" "$site")" || { echo "$report" >&2; stop "this site is not ready. Fix what is marked FAIL and try again."; }
  # A link would point at a file on this computer, or put one online that nobody looked at.
  links="$(find "$site" -type l)"
  [ -z "$links" ] || stop "this is a link to another file. Put the file itself there: $links"
  copy "$site" "$out"
  copy "$core" "$out/core" --exclude='./example'
  out="$(cd "$out" && pwd)"
  node "$tools/package.mjs" site "$site" "$out" "$public" "$live"
fi
made="yes"
echo "Ready: $out"
