#!/bin/bash
# free2 repair: the driver's cameras only (the hood and seat by day for the Vela E, the GT's hood at night). drive.sh <html> <outDir>
H=$1; O=$2; S=/home/user/cars-free2-repair/scripts
cd /home/user/Claude/.claude/worktrees/wf_3be0a219-6dc-7/top-speed-ultra
echo "start $(date)"
node $S/rshoot.mjs $H $O --looks=ultra --views=hood@straight,seat@left --car=vela-e --time=day --settle=20
node $S/rshoot.mjs $H $O --looks=ultra --views=hood@straight --car=rossini-gt --time=night --settle=20
echo "end $(date)"
