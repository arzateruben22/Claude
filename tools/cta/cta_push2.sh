#!/bin/bash
# Push a staged cta folder to Prism, then free it.  usage: cta_push.sh <staged dir> <channel>
set -e
cd "$1"; STUDIO_URL=https://claude-production-f7fc.up.railway.app MEDIA_PUSH_TOKEN=proxy-injected-placeholder-0000000000000000 node prism-studio/scripts/push-media.mjs --no-import "$2" 2>&1 | grep -E "failed|sent .*mp4" | cut -c1-160
[ "${KEEP:-0}" = 1 ] || { cd / && rm -rf "${1:?}"; }
