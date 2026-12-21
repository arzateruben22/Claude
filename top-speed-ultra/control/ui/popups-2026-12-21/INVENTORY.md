# Pop-ups inventory (2026-12-21)

The owner's ask (Sunday list, 2026-12-17, item 4): "make the pop ups more organized and aesthetic with the screen menu".
Reference: `owner-refs/images/sunday-list-2026-12-17/menu-iphone-2026-12-17.png`. Brief: `owner-refs/briefs/sunday-list-2026-12-20.md` §4.

Everything below was found by reading `src/ui/`, `src/game/`, `src/store/`, `src/ultra/` and `src/ads/` (every
`toast(` call, every `role="dialog" | "alertdialog" | "status" | "alert"`, every `aria-live`, every overlay card).
Frames: `frames/before-*` (build `claude/pursuit-one` 0f3ee8a36, v87) and `frames/after-*` (this branch), each at
390x844 and 1440x900, DPR 1. Script: `shoot-inventory.mjs` (and `probe.mjs` for 844x390). "In the queue" = goes through
the new one-at-a-time system (`src/ui/notices.ts`, `Notices.tsx`, `notices.css`).

**Count: 42 entries.** 7 groups of transient notices (A1-A7) carried by one channel with 84 call sites (61
`this.ev.toast(` and 9 `this.say(` in `Game.ts`, 3 in `mileRun.ts`, 11 in `App.tsx`; counted with grep), 6 in-drive
cards and hints (B), 8 HUD banners and flashes (C), 13 panels, sheets and modals (D), 8 groups of in-panel status lines
(E). 11 were triggered from a script and have before/after frames (marked ✓).

## A. Transient notices: now ONE queue (all were "toasts")

Before: `App.tsx` kept the last **two** toasts (`[...t.slice(-1), new]`), stacked, each its own timer (1.4 s, or 4 s
over 60 characters). A burst of five showed two and **dropped the other three, including the critical one**
(`frames/before-05-drive-burst-of-five-390x844.jpg`: "Unlocked: Folata" and "Level 4" up, "No way to Vega & Vinnie's"
lost). Look: 11 px monospace, a 3 px coloured left bar on a skewed glass strip, left-aligned under the speed on a phone,
centred at 22 % elsewhere. **On the menu the toast was drawn under the menu** (`.toasts` came before the menu overlay
with no z-index: `frames/before-02-menu-toast-390x844.jpg`, "Online Free Drive: coming soon" ghosted behind the car name).

After: one card at a time in the menu's own style; priority critical > result > reward > info, first in first out
within a priority, at most 5 waiting (the lowest priority, newest, dropped first), duplicates collapse (×2), one place
per screen, tap / close button / Escape to dismiss, `aria-live` region, alerts `role="alert"`, reduced motion fades
only. Placement (notices.css): menu under the top bar; phone upright under the speed and the map/heat rail; phone
sideways centred under the top row; desktop under the top-middle readouts.

Review and repair (2026-12-21, after the review of d7414c6a3): a line pushed again while it shows only stays up longer
when nothing waits (it starved an alert before); one cut short by a higher priority goes back and shows again in full,
once; the cap drops tips and rewards first, then an older alert of the same kind, and past 10 the oldest alert, never
an unlock; the queue is held while the store sheet or its checkout is open (the notice covered "Founders Package" and
"$4.99" at 844 x 390), and shows when it closes; leaving a drive clears its alerts and tips (results and rewards stay);
with the radio card open on an upright phone the notice sits above the drive controls; the first-drive hint sits beside
the instruments again and is skipped while navigation is up. Screen readers: two hidden live regions (polite and
assertive), the card is no longer `role="status"`/`role="alert"` and its words are aria-hidden (no double reading).
Frames: `frames/repair-01` to `repair-07` and the reshot `after-*`.

| # | What | When | Where it comes from | Priority now | Frames |
|---|------|------|---------------------|--------------|--------|
| A1 | Pursuit warnings: "Heat N · Keep moving above X mph", "Under X mph: speed up or you're busted", "Too slow: a unit is on you…", "Rolling roadblock in your lane" | Pursuit, heat up / under the floor / a roadblock | `Game.ts` (heat step, floor, roadblock), kind `bad` | critical | ✓ 11 |
| A2 | Failures: "No way to X from here", "No street route to X", "No X exit ahead", "Too late. The errand is off…", "Could not open that venue…" | a route, errand or venue that can't be done | `Game.ts` routes/errands, `App.tsx goVenue`, kind `bad` | critical | ✓ 05 |
| A3 | Unlocks and action results: "Unlocked: Folata · 50 miles driven", "OC Hypercar unlocked…", "Copied", "Copied. Paste it to share", "Shared" / "Run card saved" / "Could not save the card", "Photo taken · Save unavailable" | progress unlocks; Share / Copy / photo buttons | `Game.ts say()` (carUnlock, hypercar), `App.tsx` feedback copy, Bests share, run card share; `Game.ts` photo | result | ✓ 05 |
| A4 | Rewards: "Level N", "Achievement: …", "Goal done: … · +cash", "All three goals done", "Weekly challenge done", "N-day streak", "Near miss +N" / "Clean pass +N", "One clean mile", "Lost the tail", "New Best drift N" / "New Fastest Minute", "Delivered for … · +cash", "<name>: job done", pickups ("Clear Path: tap the round key…") | while driving | `Game.ts` (scoring, progress, errands, jobs, pickups), kind `good` | reward | ✓ 05 |
| A5 | Road info and how-to: "Rerouting", "You're on X", "Back on X", "End of the freeway. Turned around…", "Joining · ramp", camera names ("Chase", "Hood"…), radio station names, "Auto-drive to X…", "Manual for a moment…", "Back on the road", "Thrust Hop…" refusals, "Focus Time on landing", "Crash forgiven…", "Keep right · the exit puts you on Anaheim streets", venue membership / guest-pass lines, "Graphics check: …" | while driving; the graphics check on the menu | `Game.ts`, `mileRun.ts` (standing mile), `App.tsx` graphics check, kind `info` | info (tip) | ✓ 07 |
| A6 | First-drive hints: "Hold Pause for Camera, Go to, Radio and Garage" (the new HUD on a phone, once), "Hold Pause for the quick menu" (touch, once) | 2.6 s into the first drive | `App.tsx drive()`; before: a separate `.tbar-hint` element beside the toasts with its own placement rules in `hud-layout.css` | info (tip), 4 s | ✓ 04 |
| A7 | Menu: "Online Free Drive: coming soon" (tap on Online) | menu | `App.tsx` `.mp-net .soon` | info | ✓ 02 |

## B. In-drive cards and hints (not in the queue: they are controls or anchored to a control)

| # | What | When | Component | Look | Now |
|---|------|------|-----------|------|-----|
| B1 | "Park at <venue> ›" / street prompt (exit ahead, way back to an entrance) | near a venue lot or an Anaheim entrance | `App.tsx` `.venue-prompt`, `.street-prompt` | a tappable glass button above the controls | unchanged (an action, not a notice) |
| B2 | Parked card: note, membership, Get out / Drive on | parked at a venue | `App.tsx` `.venue-park`, `progress.tsx VenueMembership` | replaces the pedals | unchanged |
| B3 | "Slide up to drift" | first touches of the brake | `Touch.tsx` `.hb-hint` | a small label on the brake pedal | unchanged (anchored to the pedal it explains) |
| B4 | Radio card | from the quick menu | `RadioCard.tsx` | docked under the cluster | unchanged (opened by the player) |
| B5 | Graphics check card ("Checking graphics on this device…", Skip) | Settings > Performance details > check | `App.tsx` `.bench-card` | foot-of-screen card | unchanged (has a Skip control and progress) |
| B6 | Proximity chat notices (owner-only test) | owner mode, chat on | `ProximityChat.tsx` `.pc-notice` | inside its dock | unchanged |

## C. HUD banners and flashes (part of the instruments; not pop-ups to queue)

| # | What | Component | Now |
|---|------|-----------|-----|
| C1 | Heat rail (heat pips, "Too slow" bust bar) | `HUD.tsx` `.hud-heat` | unchanged; notices are placed clear of it (checked) |
| C2 | Bests meter (60 s / drift) | `HUD.tsx` `.hud-bests` | unchanged |
| C3 | WRONG WAY | `HUD.tsx` `.hud-wrong` | unchanged (a safety banner on the road itself) |
| C4 | Pickup flash in the item's colour | `HUD.tsx` `.hud-flash` | unchanged (item 6 of the Sunday list) |
| C5 | Siren glow at the edges | `HUD.tsx` `.hud-siren` | unchanged |
| C6 | Pursuit intro lights and "Tap to skip" | `App.tsx` `.pintro` | unchanged ✓ 10 |
| C7 | The item key's ring timer | `HUD.tsx` `.hud-ability` | unchanged; notices are placed clear of it (checked) |
| C8 | Performance overlay (opt-in) | `PerfOverlay.tsx` | unchanged |

## D. Panels, sheets and modals

| # | What | Component | Now |
|---|------|-----------|-----|
| D1 | Pause panel | `App.tsx` `.panel.paused` | unchanged ✓ 08 |
| D2 | End card (result, Bests card, share) | `App.tsx` `.result`, `BestsCard.tsx` | unchanged ✓ 09 (its Copy/Share outcomes now come as result notices) |
| D3 | Store / Rewards (gems, cases, Ultra Pass, Club) | `Store.tsx`, `src/ultra/Rewards.tsx` `.ur` | unchanged ✓ 03 |
| D4 | Store purchase sheet (price, test-mode card form) | `Store.tsx` `.store-sheet` | **unchanged on purpose**: price and checkout disclosures |
| D5 | Case odds, guarantee counters, real-money cost and most-to-guarantee before a case purchase/open | `Rewards.tsx` `Odds` (`.ur-odds`) | **unchanged on purpose** (CLAUDE.md "Gems and cases"; App Store 3.1.1): not a toast, never queued |
| D6 | Account / cloud save | `src/ultra/Account.tsx` `.oc-cloud` | unchanged |
| D7 | World Map | `WorldMap.tsx` | unchanged |
| D8 | Photo mode | `PhotoMode.tsx` | unchanged |
| D9 | "Started on Retro Low" (first boot on a weak device) | `App.tsx` alertdialog | unchanged |
| D10 | Graphics reset (WebGL context lost) | `App.tsx` | unchanged (must sit over everything) |
| D11 | Venue direct-link loading title | `VenueTitle.tsx` | unchanged (the one allowed loading screen) |
| D12 | Rewarded-ad ask and card (iPhone app only) | `src/ads/AdLayer.tsx` | unchanged |
| D13 | Device test report (owner tool) | `DeviceTest.tsx` | unchanged |

## E. In-panel status lines (inline in their panel; not pop-ups)

Store notes and errors (`Store.tsx` `.store-note`, `.store-err`, checkout return receipt), Rewards' wallet note
(`Rewards.tsx`), Account's status (`Account.tsx`), Lifestyle / Homes message (`Homes.tsx`), progress widget message
(`progress.tsx`), activity recap (`Activities.tsx`), wardrobe note (`Wardrobe.tsx`), club / showcase / driver-card
status lines. They stay where they are: each belongs to the panel the player is looking at.

## Out of scope here

The walking pages' own notices (`src/onfoot/lot57/hud.ts toast`, the sports bar's HUD) live in a separate page with
its own HUD; the drive's notices are routed to the venue card there (`Game.say` → `footMsg`).

## Frames to look at first

- `frames/before-05-drive-burst-of-five-390x844.jpg` → `frames/after-05-drive-burst-of-five-390x844.jpg` (two stacked, critical lost → one card, the critical first)
- `frames/before-02-menu-toast-390x844.jpg` → `frames/after-02-menu-toast-390x844.jpg` (under the menu → on top, under the bar)
- `frames/after-11-pursuit-critical-390x844.jpg` (an alert with the heat rail up)

Note on the 1440 x 900 burst frame: the software renderer takes over two seconds to draw the frames between the burst
and the screenshot, so `after-05-...-1440x900.jpg` already shows the second card ("Near miss +250", a reward) and
`after-06` the last ("Rerouting", info). The order itself is checked by the regression (phone group, "notices: a burst
of five ...").
