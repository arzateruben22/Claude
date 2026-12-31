# Heat 6: handover to the helper chat (Dec 29, 2026)

> **The name (owner, 2026-12-29: "Get rid of heat 6 remember cause it's the new unstoppable heat level").** Players never see or hear
> "Heat 6". The level is **UNSTOPPABLE HEAT** on the screen, in the HUD, on the comic page, in menus and in the text for screen readers. The five-level
> heat icon goes away and nothing replaces it with a number. "Heat 6" in this file, in the patch and in file names is only the
> code's own name for it: change every word a player can read. Do not use `08-heat-6.webp`.
>
> **The pictures** (from the owner, in `owner-refs/images/vv-heat6-2026-12-29/`): `05-heat-6-portrait.webp` and
> `06-heat-6-landscape.webp` are the comic page (the panels are see-through: the frozen frame of the drive goes in them),
> `07-shout-bubble.webp` is the bubble for "They've cut my brakes!!".

For a second Claude account, while the main chat builds Vega & Vinnie's. You build Heat 6 only.

## Rules
- Start from `claude/pursuit-one`. Work and push on your own session's branch. **Never push to `claude/pursuit-one` or `main`, never update either live link**: the main chat merges and updates.
- Stay out of `src/onfoot/`, `src/ui/menu/`, the store and the catalog. Read `CLAUDE.md`, the "START HERE" of `PROJECT_OC_HANDOFF.md`, and `owner-refs/DECISIONS.md` (search "Heat 6").
- The repository is public: no keys, no personal details. No real brands, agencies or aircraft names in the game's text. No em dashes. No test limit loosened.

## Start
From the repository's root:
`gunzip -c top-speed-ultra/owner-refs/briefs/heat-six/heat-six-wip.patch.gz | git apply --3way`
Then `cd top-speed-ultra && npm ci && npx tsc --noEmit`.

## What the owner asked for
- It starts after 60 s held at Heat 5. Minimum speed 225 mph. No brakes.
- At the start a comic pop-up of the driver being played, in a speech bubble: "They've cut my brakes!!". The picture freezes to a comic frame, then goes back to the art style in use. The art is in the pictures named above.
- A deep, dramatic, heroic voice (original, no known character): "Unstoppable heat. There's no going back."
- Fighter jets and black spy planes hover over you. Faster, more upbeat EDM, looping without a seam.
- The five-level heat icon goes away. The view pulls back wide to show the jets.
- The feeling: pursuit, flight and winning in equal parts, with big danger behind you.

## Done in the patch
- `src/game/pursuit/table.ts` `CHASE.six`; `Chase.ts` (`six`, `sixT`, `goSix()`, event `'six'`); `radio.ts` line `heat6`; `Game.ts` (`floorMph`, `noBrakes`, `comicShot()` calling `ev.comic?.(canvas, secs)`, `wideK`, HUD field `pursuit.six`).
- The song (`audio/heat6Track.ts`, `music/heat6-edm.m4a`, 56.47 s at 170 bpm, `Score.ts` with two hot buffers) and the voice (`audio/radio/heat6.mp3`; four takes in `owner-refs/audio/heat6-2026-12-29/`).
- `chase.six` is a flag; the heat number stays 5 for the police's own tables.

- **The voice is final**: `owner-refs/audio/heat6-2026-12-29/voice-final.mp3` (2.4 s) as `audio/radio/heat6.mp3`, in place of the takes in the patch. The owner's pick: "Dramatic 2 was the best but slightly deeper, with a hint of a perfect radio type like voice".
- Sound effects, made here with ElevenLabs (the other account does not need it): `owner-refs/audio/heat6-2026-12-29/effects/`: `brake-line-cut`, then `comic-slam` as the page freezes, `heat6-riser` under the voice, `fighter-flyover` as the jets come in, `spyplane-overhead` as a quiet loop while they hold station (check its loop point). Wire them through the game's own audio, following its volume. For any other sound, ask the owner's main chat.

## To do
1. `src/ui/ComicPage.tsx` and its CSS: the comic page over the game (the frozen frame filtered to ink and dots, the driver's portrait from `CastPicker.tsx` `PORTRAITS`, the bubble, "UNSTOPPABLE HEAT", "NO BRAKES · 225 MPH MINIMUM"). Wire `comic:` in `App.tsx`'s Game events and draw it by `<HUD>`. Respect reduced motion; hide it from the pause and end screens.
2. `HUD.tsx`: with `pursuit.six` the heat icon, its label and its pips go; the minimum speed and the too-slow and bust warnings stay.
3. `src/game/pursuit/show/heatSix.ts`: two black spy planes ahead and three fighters nearer, flying in from behind after the comic and holding station; instanced, `userData.retroSkip = noAO = true`; released with the chase.
4. A test for Heat 6 (start at 60 s, the 225 floor, no brakes, the icon gone, the end), plus `tests/heat5-shout.mjs` and `tests/pursuit-crazier.mjs` still passing. Check it in both graphics styles, upright and on its side.
5. Pictures or a short clip for the owner, then push your branch and give the owner its name for the main chat.

## Built (Dec 29, 2026): ready to merge
- Everything under "To do" is done: `src/ui/ComicPage.tsx`, `comicInk.ts`, `comicPage.css`; `HUD.tsx` (`data-six`); `src/game/pursuit/show/heatSix.ts` (drawn by `airShow.ts`); the effects in `src/game/audio/heat/` (`pursuitSound.ts` `six`, `flyover`, `hold`). The brake key is greyed out. Air One leaves the sky to the jets.
- Tests: `node tests/unstoppable-heat.mjs`; seen in the real page, `node tests/unstoppable-heat-shoot.mjs <game.html> <out dir> [--look=ultra] [--size=844x390] [--cam=cockpit]`.
- Failing before this work, on `claude/pursuit-one` itself, and still: one street check in `heat5-shout.mjs`, four in `pursuit-crazier.mjs` ("reading 'label'").
- Not tried on a real phone.
