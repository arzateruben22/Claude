#!/bin/bash
# Copy the production tools into THIS session's scratchpad and point their hard-coded paths at it.
# usage: bash install.sh <this session's scratchpad dir>
set -e; S=${1:?scratchpad dir}; HERE=$(cd "$(dirname "$0")" && pwd); OLD=/tmp/claude-0/-home-user-Claude/4a3ba513-421d-5923-9d9f-eb1b1341c5b2/scratchpad
mkdir -p "$S/cta" "$S/rr-p3/b" "$S/rr-p2v" "$S/oo-c" "$S/crisp"
cp -r "$HERE/cta/." "$S/cta/"; cp "$HERE/commit_files.sh" "$S/rr-p3/"; cp "$HERE/misc/push-one.sh" "$HERE/misc/git-trim.sh" "$HERE/misc/grab.sh" "$HERE/misc/yt1440-all.sh" "$S/"
cp "$HERE/rr-p3-v2/." "$S/rr-p3/b/" -r; cp "$HERE/rr-p2/." "$S/rr-p2v/" -r; cp "$HERE/misc/cover_p1_fix.py" "$S/oo-c/"; cp "$HERE/misc/crisp_mix.py" "$S/crisp/"
grep -rIl "$OLD" "$S" --include=*.sh --include=*.py 2>/dev/null | xargs -r sed -i "s#$OLD#$S#g"
echo "installed. Python needs numpy+Pillow: use ~/.cache/cinema-voice/venv if it exists (voice tools), else pip install numpy pillow."
