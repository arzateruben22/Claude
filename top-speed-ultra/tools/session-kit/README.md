# Session kit

What a new chat needs from the session of 2026-12-21 and 22, which ran on a machine that is wiped when it ends.

- `workflows/`: the plan for each job (its prompt, rules, stages). A new chat can't resume an old run. Start the plan again on the same branch: each builder
  reads the branch's commits and the newest PROGRESS entries first and carries on. Take finished stages out of the script before starting it.
- `bin/`: `slot`, `lane3`, `turn`, `v99turns.sh` share one 4-core machine between jobs; `backup.sh` pushes every branch and unsaved files; `release.sh` builds
  the game for the live links; `keepboth.py` and `res.py` settle merge conflicts in the logs; `sparse.txt` keeps worktrees small.
- **Paths:** they all name the old scratchpad `/tmp/claude-0/s/578810119474/scratchpad` and worktrees in `/home/user/Claude/.claude/worktrees/`. Replace the first
  with the new session's scratchpad, and make each worktree again from its branch (the table in `PROJECT_OC_HANDOFF.md`).
- Unsaved files of each worktree are on `claude/backup-wip/<worktree>`; take what is newer than the branch.
- **Added 2026-12-28:** `buildtry.sh` (trial build of what is checked out in the worktree `hdcars`, split for the live links), `release-chain.sh` (release build,
  compared file by file with the trial build, then the tap tour), `live-tour.mjs <folder> <out>` (taps through menu, Free Drive and Pursuit), `door-dots.mjs` and `night-swap.mjs`
  (the picture as you get out, by night), `joinc.sh` (single commits onto a branch without a checkout), `log-release.py` (writes the log and the handoff of a release from the texts in
  `/dev/shm/log`), `evtext.py` (reads a saved list_events file of another chat), `wf.py` (a workflow's progress).
