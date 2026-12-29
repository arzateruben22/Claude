#!/bin/bash
# builds the joined version in the trial folder the way release-part.mjs does, and points the runner's `next` at it
set -e
S=/tmp/claude-0/s/578810119474/scratchpad; W=/home/user/Claude/.claude/worktrees; N=$W/hdcars/top-speed-ultra
cd $N; [ -e node_modules ] || ln -s /home/user/Claude/top-speed-ultra/node_modules node_modules
mkdir -p $S/parts/live $S/parts/part-1; rm -rf ./dist
VITE_START_VENUE=stoppage npm run build > $S/parts/build-vv.log 2>&1; mv dist/artifact.html $S/parts/part-1/vv-artifact.html
npm run build > $S/parts/build.log 2>&1
npm run build:test > $S/parts/build-test.log 2>&1   # the tests' page, with the demo checkout
npx vite build --config src/onfoot/vite.config.ts > $S/parts/build-foot.log 2>&1 & npx vite build --config src/onfoot/vite.sportsbar.config.ts > $S/parts/build-bar.log 2>&1; wait
mv $S/parts/part-1/vv-artifact.html dist/vv-artifact.html
for p in artifact:main vv-artifact:vv; do rm -rf "/tmp/claude-0/s/578810119474/scratchpad/parts/live/${p#*:}"; node tools/three-file-page/split.mjs dist/${p%%:*}.html $S/parts/live/${p#*:}; done
git rev-parse HEAD | tr -d '\n' > dist/BUILT; [ -e $W/next ] || ln -s $W/hdcars $W/next
echo "built $(git rev-parse --short HEAD)"; ls -la $S/parts/live/main $S/parts/live/vv | awk '{print $5,$9}'
