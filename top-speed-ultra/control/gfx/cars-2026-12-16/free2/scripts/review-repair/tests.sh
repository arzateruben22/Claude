#!/bin/bash
cd /home/user/Claude/.claude/worktrees/wf_3be0a219-6dc-7/top-speed-ultra
export GAME_HTML=/home/user/cars-free2-final/top-speed-ultra.html
echo "render,boot start $(TZ=America/Los_Angeles date)"
node tests/regression.mjs --only=render,boot > /home/user/cars-free2-repair/test-render-boot.log 2>&1; echo "exit $?"
echo "phone start $(TZ=America/Los_Angeles date)"
node tests/regression.mjs --only=phone '--check=garage|steering wheel|forearms|hood from the seat' > /home/user/cars-free2-repair/test-phone.log 2>&1; echo "exit $?"
echo "end $(TZ=America/Los_Angeles date)"
