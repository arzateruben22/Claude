# Neon Anaheim pass 4: handed over, 2026-12-22 10:25 PM PT

Branch `claude/anaheim-neon-pass4-2026-12-22`, joined with v99 beab2585 (3d71ca49), not with v101-try.

**Done:** step 1 (people, trees), step 2 (wet road, soft long reflections), step 3 (wall to wall: `Frontage.ts`, `Rooms.ts` for rooms behind shop
and flat windows, atlas words on sign boxes, kerb rail, leaf palms after dark). Fronts keep off the ballpark R's and The Schefller's sign ground.
Pictures, v99 on top and step 3 below (Ultra, night, 8:06 PM and 9:38 PM PT builds): `step3/own-*.jpg`. The owner has been sent these three.

**Half done, the last commit:** `Kit.ts` by day and sunset: each building its own glass tint, sky and sunlit street filling the shaded faces,
shop light showing at the counters. Type check clean; NOT built, NOT looked at. The round before (step 3) also has first sunset light and signs on at dusk.

**Checked on the last commit's code:** tsc clean; Node tests anaheim-neon2, neon3, neon4, frontage and graph exit 0. Nothing else: no browser test, no budget
or phone memory run, no Retro picture judged after step 3, no review. Before-pictures' costs are in the shoot script's stats; phone Ultra Lincoln before: 179.7 MB, 317 calls.

**Left:** look at day, sunset, Retro and phone; `scripts/finaltests.sh` lists the browser tests meant for the end (its paths are this machine's); one review
against the two references; one repair. Trial merge with v101-try a35ddb85 conflicts in `src/data/anaheim/towers.json`, `Kit.ts` and `tests/anaheim-neon4.mjs`.
