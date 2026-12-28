#!/bin/bash
# setup.sh: make a helper machine look like the main one (same paths), so that the briefs and job scripts work unchanged.
#   bash top-speed-ultra/tools/session-kit/helper/setup.sh            once: paths, packages, the live version (v123) built as "the version before" (about 5 minutes)
#   bash .../setup.sh job <folder> <branch>                            a job's work folder (again: brings it up to date)
set -e
REPO=$(git rev-parse --show-toplevel); [ -e /home/user/Claude ] || ln -s "$REPO" /home/user/Claude
S=/tmp/claude-0/s/578810119474/scratchpad; G=/home/user/Claude; T=$G/top-speed-ultra; W=$G/.claude/worktrees; LIVE=0d54c2b3233b14f2bbc74ca75239714f35f981d1
mkdir -p $S/bin $S/locks $S/sun $W
grep -q '^.claude/worktrees' $G/.git/info/exclude 2>/dev/null || echo '.claude/worktrees/' >> "$(git -C $G rev-parse --git-common-dir)/info/exclude"
cp -n $T/tools/session-kit/bin/* $S/bin/ || true; chmod +x $S/bin/*
[ -d $T/node_modules/vite ] || (cd $T && npm ci --no-audit --no-fund --ignore-scripts=false 2>&1 | tail -2)
# (about 23 tests import control/gfx/freeway-pass4/scripts/lib.mjs: without that folder they stop at once, in both versions, and look like an old fault; cockpit-reach.mjs reads control/gfx/followup-2026-12-13/cabin/lens.json)
need() { git -C "$1" sparse-checkout add top-speed-ultra/control/gfx/freeway-pass4/scripts top-speed-ultra/control/gfx/followup-2026-12-13/cabin 2>/dev/null || true; }
link() { [ -e "$1/top-speed-ultra/node_modules" ] || ln -s $T/node_modules "$1/top-speed-ultra/node_modules"; }
if [ "$1" = job ]; then
  git -C $G fetch -q origin "$3:refs/remotes/origin/$3"
  if [ -d $W/$2 ]; then git -C $W/$2 merge -q --ff-only "origin/$3"; else git -C $G worktree add -q -B "$3" $W/$2 "origin/$3"; fi
  for j in face arm parked hud pace swat shout garage small; do git -C $W/$2 sparse-checkout add top-speed-ultra/control/$j-2026-12-27 2>/dev/null || true; done   # pictures and scripts lie outside the slim checkout
  link $W/$2; need $W/$2; mkdir -p $S/sun; echo "JOB_OK $2 $(git -C $W/$2 log --oneline -1)"; exit 0
fi
git -C $G cat-file -e $LIVE 2>/dev/null || git -C $G fetch -q origin claude/pursuit-one
if [ -d $W/release ]; then git -C $W/release checkout -q -f --detach $LIVE; else git -C $G worktree add -q --detach $W/release $LIVE; fi
link $W/release; need $W/release; cd $W/release/top-speed-ultra
npm run build 2>&1 | tail -1
npx vite build --config src/onfoot/vite.config.ts 2>&1 | tail -1
npx vite build --config src/onfoot/vite.sportsbar.config.ts 2>&1 | tail -1
ls -la dist/*.html | awk '{print $5,$9}'; echo "SETUP_OK $(TZ=America/Los_Angeles date '+%-I:%M %p PT')"
