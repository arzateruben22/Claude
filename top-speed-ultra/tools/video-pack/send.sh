#!/bin/bash
# send.sh <letter> <file>...: puts finished files on the branch claude/vclips-<letter>-2026-12-27 and pushes it. That branch holds nothing
# else and is deleted once the files have been collected. Call it again with more files; a file of the same name is replaced.
set -euo pipefail
B="claude/vclips-$1-2026-12-27"; shift
F=(); for f in "$@"; do F+=("$(realpath "$f")"); done; set -- "${F[@]}"
cd "$(git rev-parse --show-toplevel)"
export GIT_INDEX_FILE; GIT_INDEX_FILE="$(mktemp -u)"
P=""; if git fetch -q --depth 1 origin "$B" 2>/dev/null; then P="$(git rev-parse FETCH_HEAD)"; git read-tree "$P"; else git read-tree --empty; fi
for f in "$@"; do git update-index --add --cacheinfo "100644,$(git hash-object -w "$f"),$(basename "$f")"; done
C="$(git commit-tree "$(git write-tree)" ${P:+-p "$P"} -m "Video pack clips: $(for f in "$@"; do basename "$f"; done | tr '\n' ' ')

Co-Authored-By: Claude Code <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V")"
rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
for i in 1 2 3 4; do git push -q origin "$C:refs/heads/$B" && break; sleep $((i * 3)); done
git ls-tree -l "$C" | cat
