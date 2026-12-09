#!/bin/bash
# The max-graphics pass: the brief's tests on a frozen build, one browser at a time.
#   tests.sh <scratch dir> <build tag>      (run from top-speed-ultra/)
# Logs: <scratch>/<tag>-groups.log and <scratch>/<tag>-phone.log, each ending with EXIT <code>.
S=$1; B=$2
GAME_HTML=$S/$B/top-speed-ultra.html node tests/regression.mjs --only=boot,render,perf,pursuit,scarlatta > "$S/$B-groups.log" 2>&1; echo "EXIT $?" >> "$S/$B-groups.log"
GAME_HTML=$S/$B/top-speed-ultra.html node tests/regression.mjs --only=phone "--check=hood from the seat|sleeves|forearms|steering wheel centre" > "$S/$B-phone.log" 2>&1; echo "EXIT $?" >> "$S/$B-phone.log"
