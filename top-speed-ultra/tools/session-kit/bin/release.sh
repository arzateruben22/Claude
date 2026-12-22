#!/bin/bash
# Release worktree: bring it to claude/pursuit-one's head and build everything there (never in the main checkout's dist).
# usage: release.sh <tag>   -> builds, then writes RELEASE_OK or RELEASE_FAIL to scratchpad/release-<tag>.log
R=/home/user/Claude/.claude/worktrees/release; S=/tmp/claude-0/s/578810119474/scratchpad
cd /home/user/Claude || exit 1
if [ ! -d "$R" ]; then
  git worktree add -q --no-checkout --detach "$R" claude/pursuit-one || exit 1
  cd "$R" && git sparse-checkout set --cone top-speed-ultra/src top-speed-ultra/tests top-speed-ultra/tools top-speed-ultra/server top-speed-ultra/ios-app top-speed-ultra/scripts top-speed-ultra/docs top-speed-ultra/owner-refs/briefs
fi
cd "$R" && git checkout -q -f --detach claude/pursuit-one || exit 1
[ -e top-speed-ultra/node_modules ] || ln -s /home/user/Claude/top-speed-ultra/node_modules top-speed-ultra/node_modules
cd top-speed-ultra || exit 1
echo "at $(git log -1 --format='%h %s' | cut -c1-100)"
set -o pipefail
npm run build 2>&1 | tail -2 || { echo RELEASE_FAIL main; exit 1; }
npx vite build --config src/onfoot/vite.config.ts 2>&1 | tail -1 || { echo RELEASE_FAIL onfoot; exit 1; }
npx vite build --config src/onfoot/vite.sportsbar.config.ts 2>&1 | tail -1 || { echo RELEASE_FAIL sportsbar; exit 1; }
rm -rf "$S/release-main" && cp -r dist "$S/release-main"
VITE_START_VENUE=stoppage npm run build 2>&1 | tail -1 || { echo RELEASE_FAIL vv; exit 1; }
cp dist/artifact.html "$S/release-vv.html"
rm -rf dist && cp -r "$S/release-main" dist && cp "$S/release-vv.html" dist/vv-artifact.html
ls -la dist/*.html | awk '{print $5, $9}'
echo "RELEASE_OK $(TZ=America/Los_Angeles date '+%-I:%M %p PT')"
