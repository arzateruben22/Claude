cd /home/user/Claude/.claude/worktrees/neonui/top-speed-ultra
npm run build && cp dist/top-speed-ultra.html /tmp/claude-0/s/578810119474/scratchpad/neonui/hud.html || exit 1
GAME_HTML=/tmp/claude-0/s/578810119474/scratchpad/neonui/hud.html node tests/regression.mjs --only=phone '--check=HUD|Retro look|THRUST|Pursuit minimum speed|plate'
