until grep -q "build exit" /tmp/claude-0/s/578810119474/scratchpad/build125m.log; do sleep 3; done
grep -q "build exit 0" /tmp/claude-0/s/578810119474/scratchpad/build125m.log || { echo TRIAL_FAILED; exit 1; }
bash /tmp/claude-0/s/578810119474/scratchpad/release.sh v125 && cd /home/user/Claude/.claude/worktrees/release/top-speed-ultra && node tools/three-file-page/split.mjs dist/artifact.html /tmp/claude-0/s/578810119474/scratchpad/live/main && node tools/three-file-page/split.mjs dist/vv-artifact.html /tmp/claude-0/s/578810119474/scratchpad/live/vv
for d in main vv; do for f in index.html game.js parts.js; do cmp /tmp/claude-0/s/578810119474/scratchpad/live/$d/$f /tmp/claude-0/s/578810119474/scratchpad/parts/live/$d/$f && echo same $d/$f; done; done
node /tmp/claude-0/s/578810119474/scratchpad/sun/live-tour.mjs /tmp/claude-0/s/578810119474/scratchpad/live/main /dev/shm/v125/tour-b
echo CHAIN_DONE
