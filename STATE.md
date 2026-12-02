# STATE as of 2 Dec 2026 (everything is PAUSED until the owner says go)

> 2 Dec 2026: Skin Sense DROPPED by the owner. Only One More Orbit, Reality Rulebook and Possibility Lab are active.

## Where things live
- GitHub repo `arzateruben22/Claude` (public). Working branches: `claude/physics-s2` (Reality Rulebook, films/channels/physics), `claude/space-s2`
  (One More Orbit, films/channels/space), `claude/whatif-s2` (Possibility Lab, films/channels/whatif), Skin Sense on `claude/skincare-s3-masters`,
  `claude/skincare-s3-masters-b`, `claude/skincare-s3-v2b`, `claude/skin-sense-art`. Prism Studio source = `prism-studio/` on `claude/made-with-claude-film`.
  Layout/visual refs: `claude/prism-studio-layout`. `main` = Taqueria Los Gueros site (DO NOT TOUCH). Trigger trig_0146TF58oJg72pAmqh19Jo3F (Lumevina): DO NOT TOUCH.
- Finished episodes are in those branches under `films/channels/<channel>/epNN*/out/` (mp4 1080 + YouTube 1440 versions, covers, film.json captions, claims.json)
  AND in Prism (hosted dashboard on Railway; URL in `prism-studio/docs/LAUNCH-CHECKLIST.md`). Prism slots: Season 3 Parts 1-8 = ep13..ep20 per channel.
- Prism media push: `prism-studio/scripts/push-media.mjs` via `tools/misc/push-one.sh` / `tools/cta/cta_push2.sh` (MEDIA_PUSH_TOKEN is a proxy-injected
  placeholder; the real token is an environment network secret for the Railway host. If pushes get 401, use request_credential for that host; never ask for it in chat).
  Push, then check the response says `"queued":true`; verify by GET listing.
- Studio process docs in the repo: root `CLAUDE.md`, `prism-studio/{CLAUDE,DECISIONS,RUNBOOK,PROJECT_STATE}.md`, `films/channels/studio/*` (episode blueprint),
  per-channel `CTA.md`, `PACKAGING.md`, `PRODUCTION.md`, `bible.md`.

## Season 3 status (Prism)
| Channel | In Prism now | Not in Prism / waiting |
|---|---|---|
| Skin Sense (Evelyn's real voice) | ep13-18 all six; ep13/14 ultra-crisp voice | nothing |
| Reality Rulebook | P1 (ChatGPT Ep1 + owner's voice), P2 v2 (owner's voice, smooth joins), P3 v1 + P4 (pictures, NO narration yet) | P3 v2 rendered in scratch only (tools/rr-p3-v2); P2 Guess chips not applied (tools/rr-p2/chips2.py); P5-P8 await owner's ChatGPT images |
| Possibility Lab | P1, P2 (new rules, owner's voice) | P3 built (repo whatif-s2 5a9975fe) with 2 stand-in AI sentences, not pushed; P4-P8 + long film not built |
| One More Orbit | P1 (owner's miles takes), P2, P3 (shadow + tides), P4-P8 older versions | P3 approach rework + P2 tide-line rewrite; P5 v4 built, not pushed (stand-in line); long film not final |

## Paused work, in order of value (do nothing without the owner's go)
1. RR P3 v2: cold open on the burst, Guess chips. RESUME: `tools/rr-p3-v2/` (cfg2, render2, bed2, post3). Needs `seg1.mp4` (run seg1.sh from the repo ep15v2/src, ~7 min), render2 (~8 min), post3.sh, QA, commit ep15v2, push Prism ep15.
   Final RR P3 lines (10): see `notes/Rewrite-last-two-episodes-draft.md` and `notes/s3-kickoff-notes.md` (search "RR P3").
2. Formula rewrite of the last two shorts per set of three (attention formula in `notes/Rewrite-last-two-episodes-draft.md`) for PL, OO, RR.
3. Long YouTube video per 3 shorts (~8 min target; PL = one continuous simulation; OO = Part1-3 chapters).
4. Owner's recordings still needed: RR P3 (10 lines) + P4 (10 lines); PL 2 sentences (1,040 mph; 250 mph gust); OO line 3. Scripts in `notes/`.

## Builders
The PL / OO / RR builder sessions are separate chat sessions (idle, WIP saved, RESUME notes in their branches, e.g. `films/channels/space/RESUME-OO-S3.md`).
Spawn fresh builders from those notes when resuming; builders never push to Prism, the coordinator does after QA.
