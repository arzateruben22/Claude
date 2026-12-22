cd /home/user/Claude/.claude/worktrees/heatshow/top-speed-ultra
W=/tmp/claude-0/s/578810119474/scratchpad/heatshow
npx esbuild $W/look/look.ts --bundle --platform=node --format=esm --outfile=$W/look/look.mjs --log-level=error && node $W/look/look.mjs $W/look/m.json && python3 $W/look/draw.py $W/look/m.json $W/look/models.png
