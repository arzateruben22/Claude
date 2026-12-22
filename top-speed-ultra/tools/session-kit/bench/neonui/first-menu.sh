cd /home/user/Claude/.claude/worktrees/neonui/top-speed-ultra
node tools/menu-street.mjs cars /home/user/Claude/.claude/worktrees/hdcars/top-speed-ultra/dist/top-speed-ultra.html /tmp/claude-0/s/578810119474/scratchpad/neonui/art; echo "cars exit $?"
node tools/menu-street.mjs street /home/user/Claude/.claude/worktrees/neon3/top-speed-ultra/dist/top-speed-ultra.html /tmp/claude-0/s/578810119474/scratchpad/neonui/art; echo "street exit $?"
python3 tools/menu-street.py /tmp/claude-0/s/578810119474/scratchpad/neonui/art src/ui/menu/art; echo "art exit $?"
npm run build && cp dist/top-speed-ultra.html /tmp/claude-0/s/578810119474/scratchpad/neonui/menu.html && node /tmp/claude-0/s/578810119474/scratchpad/neonui/shots.mjs /tmp/claude-0/s/578810119474/scratchpad/neonui/menu.html /tmp/claude-0/s/578810119474/scratchpad/neonui/shot1
