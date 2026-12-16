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
