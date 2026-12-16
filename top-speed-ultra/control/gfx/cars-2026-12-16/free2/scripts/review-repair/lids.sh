#!/bin/bash
# free2 repair: the Rossinis' engine-lid cam covers from the chase camera. lids.sh <html> <outDir>
H=$1; O=$2; S=/home/user/cars-free2-repair/scripts
cd /home/user/Claude/.claude/worktrees/wf_3be0a219-6dc-7/top-speed-ultra
echo "start $(date)"
node $S/rshoot.mjs $H $O --looks=ultra --views=chase@straight --car=rossini-gt,rossini-brio --time=sunset --settle=20
node $S/rshoot.mjs $H $O --looks=ultra --views=chase@straight --car=rossini-gt --time=night --settle=20
node $S/rshoot.mjs $H $O --looks=retro --views=chase@straight --car=rossini-gt,rossini-brio --time=day --settle=20
echo "end $(date)"
