# The Schefller, the stadium and the R: make them as good from the car as on foot (2026-12-22)

The owner asked how the outside looks, was shown ChatGPT's result (PR #63, merged into `claude/v97-2026-12-22`) with four
weak points, and said: "No you fix them". Owner's rule for this subject: the outside architecture uses Fable.

Branch: `claude/schefller-car-view-2026-12-22`, started from `claude/v97-2026-12-22`. Never touch `main` or anything outside
`top-speed-ultra/`. Do not merge into `claude/pursuit-one` and do not update the live links: message the landing chat.

Look first: `owner-refs/images/schefller-target-2026-12-22/` (the owner's three targets) and
`control/onfoot/schefller-2026-12-21/22-drive-day.jpg`, `22-drive-night.jpg`, `22-near-evening.jpg`, `22-checks.md`.

## The four fixes
1. **The sign reads from the car.** Driving Orangewood both ways, street trees cover the name. Move, thin or swap for tall palms the
   trees in front of the sign only. Done when THE SCHEFLLER is fully readable from the lane, from chase and cockpit, for at least 3 s at 35 mph
   each way (from the side where the front faces you).
2. **Night.** The building is nearly black but for the sign. Warm light in the balconies in their own colours, more lit windows in a
   natural mix, a bright lobby and shop glass, thin light lines on the parapet and the balcony edges, washes on the orange corner. It must hold its
   own beside Anaheim's neon and still look like an expensive apartment building. Baked or emissive: no new real-time lights or shadow passes.
3. **The side wall.** The Dupont side reads as a grey wall with small windows from the car. Give it the front's depth: recessed windows with frames,
   balcony stacks with colour, the orange piers, a break in the roofline. It also has to look right in the owner's long-wing view (target 2).
4. **The stadium and the R from the CA-57.** The bowl is small and half behind the freeway wall and the R can't be seen. Make both a landmark
   from the freeway, day and night (lights on at night). Keep the R's and the bowl's place, size and look from the lawn exactly as the owner's target
   shows; work with sight lines, the freeway model's detail and light. If a real-world sight line can't show the R, say so with the picture.

## Rules
- The on-foot daytime views must not get worse against the three targets. Same plan feeds car and walk.
- Spelling THE SCHEFLLER is the owner's. Only our own R. No real team, league or brand. No Google Maps data.
- Retro Low and Ultra both. Lampposts, signs and trees stay clear of lanes (`tests/schefller-clearance.mjs`).
- Budgets as in the schefller tests, anaheim-budget and anaheim-overlap-budget; phone-budget no worse than v97. No new image files if possible: the
  artifact is 16.07 MB of a 16.78 MB hard limit.
- One builder, one fresh-eyes review, at most one repair round. No timers. Times in Pacific.

## Proof
- Phone-size sheets, before (v97) beside after, at `control/onfoot/schefller-car-view-2026-12-22/`: Orangewood west and east from the car by day,
  sunset and night; the Dupont side; CA-57 by day and night; the three target views again. Say "Ultra sold separately" on Ultra pictures.
- schefller-budget, -drive, -clearance, -road-light; anaheim-budget, anaheim-overlap-budget, anaheim-art; regression boot and venues;
  transitions; `npx tsc --noEmit -p .`; build and artifact size.
- Results in `PROJECT_OC_PROGRESS.md`. Never invent results.
