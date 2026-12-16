#!/bin/bash
# free2 repair: one build's frames. batch.sh <html> <outDir>
H=$1; O=$2; S=/home/user/cars-free2-repair/scripts
cd /home/user/Claude/.claude/worktrees/wf_3be0a219-6dc-7/top-speed-ultra
echo "start $(date)"
node $S/photo.mjs $H $O --look=ultra --time=day --car=vela-e --shots=3.5:0.72:1.2,5:0.72:1.4 --steer=left
node $S/photo.mjs $H $O --look=ultra --time=night --car=rossini-gt --shots=3.5:0.72:1.2 --steer=left
node $S/rshoot.mjs $H $O --looks=ultra --views=hood@straight,seat@left --car=vela-e --time=day --settle=20
node $S/rshoot.mjs $H $O --looks=ultra --views=hood@straight --car=rossini-gt --time=night --settle=20
echo "end $(date)"
