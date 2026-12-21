# Paused work, 2026-12-16 ~9:20 AM PT (owner's weekly usage near 90%; pause at 94%)

The owner: "Pause at 94% weekly usage", then "It's near 90%". To make the last few percent count, only cars round 2
kept running (it can go live today); these four runs were stopped and their work saved. The branches below are LOCAL
to the session's container; these patches (code and notes, no images) are the copy that survives if the container
goes. Restore one with:

    git checkout -b <branch> <base> && git am control/paused-2026-12-16/<folder>/*.patch

| Folder (branch `claude/<folder>`) | Base | Local head | State when stopped | Resume with |
| --- | --- | --- | --- | --- |
| `vv-lot-2026-12-16` | `973395b13` | `6e3b96ad9` | 3 of 15 audit items fixed (night asphalt lit by its poles; parked cars and people lit at night; weathered day asphalt); not reviewed | fix items 4-15 from `control/gfx/vv-lot-2026-12-16/audit/README.md`, then review and one repair (run `wf_8bbae627-11b`) |
| `house-core-2026-12-16` | `0bf848423` | `4c7033d76` | slice 1 built (src/game/house, data.json, tests/house.mjs, the sim); the builder's final report and the review not done | review, one repair (run `wf_e131273d-eac`); then the Fable review before anything is sold |
| `house-venue-2026-12-16` | `0bf848423` | `6bd251db5` | WIP, ~1 h in: the game side (venue spot, Game/onfoot hooks, homes.ts move, StreetGraph link) and a first `src/onfoot/venues/house/main.ts`; NOT built or tested | finish slice 2 per PROJECT_OC_HOUSE.md §16.2, then review and repair |
| `house-ui-2026-12-16` | `d890fa77c` | `1c57c992e` | WIP, ~35 min in: slice 3 screens (crate area, opening, odds sheet, card book, Counter), CSS, a preview page; not tested | finish, test, review, repair (run `wf_02f59ff2-78e`) |
| `house-cards-a-2026-12-16` | `d890fa77c` | `e6788eab0` | all 40 cards drawn (70.3 KB); reviewed; repair not done | the review's must-fix list is in run `wf_e709041b-1de`'s journal; one repair |
| `house-cards-b-2026-12-16` | `d890fa77c` | `d517b114a` | all 40 cards drawn (76.8 KB); reviewed; repair not done | same |

Still running at the pause: cars round 2 (run `wf_3be0a219-6dc`): the paid cars in review, the free cars finishing.
The Founder reveal waits for Fable (resets Sun Dec 20, 2 PM PT, with the weekly limit).

## Second pause, 2026-12-16 ~8:36 PM PT (owner: "Pause everything")

At ~6:32 PM PT the owner asked to finish what was running and pause the rest; at ~8:36 PM PT, "Pause everything". All
three runs below were stopped and checkpointed. Each folder holds the branch's own commits as patches (code and notes,
no images; frames stay on the local branch) and the workflow script that was running (`workflow-script.js`). The run
ids only resume inside the session that started them; a new session reads the script and continues by hand.

| Folder (branch `claude/<folder>`) | Base | Local head | State when stopped | Resume with |
| --- | --- | --- | --- | --- |
| `anaheim-cyberpunk-2026-12-16` | `8c2c5bef6` | `aa9067b6b` | built and reviewed; repair round done in code (MF1 sign gates clear of other links, MF2 neon glazing only on cyber-tagged buildings so the venues keep their windows, the cheap should-fixes); its rebuild and retest were cut off | rebuild, `tests/anaheim-neon.mjs`, the three budget tests, anaheim-park both ways, transitions, regression render; then merge, QC, update both links (run `wf_7a10b575-eca`) |
| `codex-integrate-2026-12-16` | `97c5f773e` | `2b94b0f10` | ChatGPT's nine PRs merged (in order: the `f7e44e840` base merge, then `codex/drive-routes`, `drive-lots`, `drive-venues`, `drive-journeys`, `r8-cloud`, `r8-rewards`, `r8-wardrobe`, `r8-garage`, `r8-showcase`), both reviews' fixes and frame-time fixes committed; QC queue partly failing (below) | fix the failures, rerun the queue (`control/integrate-2026-12-16/queue.txt` on the branch), then merge, QC, update both links (run `wf_6f3eb589-b2a`) |
| `trailer-promo-2026-12-16` | `d09902dfa` | `8030ae4c9` | part A: plan and tools committed; shots p2-405 done, p3-exit partial (scratchpad, may be gone) | part A from the script, then part B after the two above are live (run `wf_a4f75bee-4bc`) |

To restore the integration branch from patches: `git checkout -b claude/codex-integrate-2026-12-16 97c5f773e`, merge
the nine `origin/codex/*` branches in the order above, then `git am control/paused-2026-12-16/codex-integrate-2026-12-16/*.patch`.

The integration QC queue when stopped (`queue-summary.txt` on the branch; times UTC):

- **Passed:** transitions at 375 and wide (Ultra), the direct build, three frame traces, vv-title pinned, regression
  phone, regression nav and store.
- **Failed:** the Ultra Park loops at 375 and wide (`tests/anaheim-park.mjs`: frame callbacks over 250 ms, the taproom
  and bar out and back up to 709 ms); regression venues 23/24 ("Drive on returns at zero speed to the same Anaheim lot
  pose": parked pose changed); regression economy (the Diamond Boulevard passport check, which may be stale now that
  the passport visit and the simulated-crowd text were removed; its phone half was cut off by the pause).
- **Known, not new:** regression boot and render 60/61, only "blocky arms ... no metal mesh".
- **Not run:** venue-guests (cut off).
