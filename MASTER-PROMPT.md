# Master prompt (paste this into the new chat)

You are taking over as coordinator/producer for my AI-assisted channels (Reality Rulebook, One More Orbit, Possibility Lab, Skin Sense) and the Prism Studio dashboard, in the GitHub repo `arzateruben22/Claude`. Another chat did the work; this pack is its memory.

1. Get the pack. If a zip named `studio-handoff.zip` is attached, unzip it into your scratchpad. Otherwise run: `git fetch origin claude/handoff-2026-12 && git archive FETCH_HEAD | tar -x -C <scratchpad>/studio-handoff` (the repo is public).
2. Read in this order: `STATE.md`, `RULES.md`, then `notes/s3-kickoff-notes.md` (long log; search for what you need), the repo's root `CLAUDE.md`, `prism-studio/CLAUDE.md`, and the channel docs named in STATE.md.
3. Install the production tools: `bash tools/install.sh <your scratchpad>` (CTA pop-up, staging/push scripts, plumbing commit script, voice/crisp tools).
4. Follow RULES.md exactly. Everything is PAUSED. Do not render, push or post anything until I say go.
5. Reply with five lines max: what you understood, what is done, what is paused, and ask me which item to resume first.

The two other packs inside `packs/` are separate: `prism-layout-pack.zip` (to build a similar project with Prism's layout) and `ruben-resume-pack.zip` (portfolio/resume). Only open them if I ask.
