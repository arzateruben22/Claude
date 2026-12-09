# OWNER DIRECTION, 2026-11-18 (NOT STARTED: "dont do any work")

1. MENU STYLE: "01 / Midnight Performance" (owner/menu-2026-11-18/midnight-performance.webp): web and phone versions.
   Web: top bar (OC ULTRA logo, GARAGE / BESTS / PROFILE, settings cog); hero "THE 60 SECOND RUN / CHASE SPEED. HOLD YOUR
   NERVE." over the car on a night freeway with a real-looking 91 East Anaheim sign; chips "60 SEC | NO CRASHES"; car
   line "OC HYPERCAR | CHANGE CAR"; "CHOOSE YOUR MODE" with 4 mode tiles; location "91 EAST · ANAHEIM"; big ice-blue
   START RUN; PERSONAL BEST; a compact Settings sheet (Graphics, Sound, Haptics, DONE). Phone: same, stacked, 2x2 mode
   tiles, START RUN, bottom tab bar RACE / GARAGE / BESTS. Render the hero from OUR OC Hypercar in-engine (not the
   mockup's photo); the 4 modes = Zero+Drift, Light, Medium, Extreme (brief-modes-board.md).
2. GRAPHICS: only TWO styles: LOW = Retro (default) and ULTRA = the best, most realistic. (Adaptive quality keeps
   Ultra smooth on weaker phones behind the scenes; label it honestly.)
3. ECONOMY (in-game cash, earned only, never sold): cash from races and from driving at/above set speeds (e.g. per
   mile over X mph); cash unlocks access to Vega & Vinnie's; there players talk/socialize and earn cash as the bar's
   "marketer" (an in-game job: venue time, conversations with NPCs, check-ins); cash buys in-game items such as the
   OC Hypercar (ties to Founders' Road / Road Points). Keep the store rules: no selling cash/credits, no loot boxes,
   no premium currency, nothing paid that's faster than earnable.
4. ENGAGEMENT SYSTEM ("like candy crush"): a reward/progression engine: daily goals, streaks, escalating challenges,
   well-paced unlocks, "near miss" encouragement, session-length-aware pacing. Guardrails: no manipulative dark patterns,
   no pay pressure, nothing gambling-like, honest odds (no random paid rewards), purchases 13+ / Chad pack 18+, play
   reminders, and it never targets spending; Apple/Google/Steam rules apply.
5. LATER: a sneak peek of a customizable home + throwing parties.
Socializing with REAL players needs the multiplayer/LIVE work (room capability or the hosted backend); NPC chat needs
the AI-reply service (LIVE brief). Until then label it honestly.

6. CARS UNLOCK BY MILES (owner, 2026-11-19, "make the[m] unlockable by x amount of miles driven ... but on sunday"):
   today cars are bought with credits (src/game/cars.ts: GT free; Brio 9,000 cr / level 2; Corsa 30,000 / level 5;
   Vela E 60,000 / level 8). Proposed ladder (awaiting OK): Rossini GT from the start; Brio at 50 miles; Corsa at
   150 miles; Vela E at 300 miles; the OC Hypercar at 500 Road Points by Dec 31 (Founders' Road). Same active-driving
   rule (unpaused, above 40 mph, recent input). The garage card shows "Unlocks at 150 mi · 87 / 150" with a bar, and
   an unlock moment. Credits/cash stay for cosmetics, Vega & Vinnie's access and later the home. Players who already
   bought a car keep it. START ON SUNDAY.

7. SETTINGS NAVIGATION (owner, 2026-11-19, START SUNDAY; screenshot owner/menu-2026-11-18/settings-v24.webp): "make sure
   to find a way to make all the settings navigation seamless". Keep ULTRA REALISM (the world closes in at speed,
   tunnel vision above ~100 mph, camera shake). Today: a left tab list (Graphics / HUD and map / World / Driving / Sound
   / Testing), two columns, Look Futuristic/Realistic + Graphics Low/Medium/High/Ultra + Style: Retro toggle +
   explanatory paragraphs. Plan: rebuild Settings in the Midnight Performance style as a compact sheet (web: tabs left,
   phone: segmented tabs on top / swipe), graphics reduced to TWO choices (Retro Low | Ultra, per item 2) so the
   Look/Graphics/Style overlap disappears, one-line help under each control instead of paragraphs, Ultra Realism as one
   card with its sub-toggles, thumb-size targets, everything reachable in 2 taps, DONE always visible. Keep the
   player's saved choices.
8. ADS (owner/ChatGPT idea, 2026-11-19): recommended NO ads at launch; later OPT-IN rewarded ads (2x miles next drive,
   2x cash, a challenge reroll; capped a few a day); no forced interstitials, no "gas" energy limit. Awaiting the
   owner's decision.
   SETTINGS DESIGN TEMPLATES (owner, 2026-11-19): LIGHT mode = "02 / Velocity Settings"
   (owner/menu-2026-11-18/settings-light-velocity.webp: cream background, black header bar, cobalt-blue active tab and
   DONE, top tab row on web, section title "04 / DRIVING" + subtitle "Tune the feel of your next run."); DARK mode =
   "01 / Midnight Settings" (settings-dark-midnight.webp: navy glass panels over a blurred night scene, ice-blue accents,
   left tab list on web). Both: Gearbox and Handling segmented controls, the Arcade-Sim slider with its value and a
   one-line description, a "Compare handling" disclosure, an ULTRA REALISM card (Speed effects; Tunnel vision 150+ mph;
   Camera shake; Muffled sound), Feedback link, big DONE; phone: back arrow + title, a category DROPDOWN, stacked
   sections, DONE pinned at the bottom; Graphics as a compact card with a "Performance details" disclosure. Pick light
   or dark from the device setting (prefers-color-scheme) with an override in Settings. Note: the templates still show
   Futuristic/Realistic + Low/Medium/High/Ultra + Retro style; the owner's item 2 says only Retro Low | Ultra:
   confirm on Sunday (likely: Quality = Retro Low | Ultra, details under Performance details). Tunnel vision threshold
   in the template is 150+ mph (today ~100): confirm.
   OWNER (2026-11-20): Tunnel vision threshold -> 150 mph (was ~100). Graphics choices still to confirm (default plan: Retro Low | Ultra, finer controls under Performance details).
   OWNER (2026-11-20): graphics = ONLY two choices, Retro Low | Ultra. No Futuristic/Realistic, no Medium/High, no separate Retro switch, no finer-controls panel. (Adaptive quality stays automatic behind Ultra; the frame-rate toggle can stay as a small option.)

9. "SPEED ZONE" WORLD SHIFT (owner, 2026-11-20; LATER, once the graphics are better and more rendered): at 275 mph
   the freeway starts flickering/fading in and out with a racing-circuit environment (grandstands, kerbs, pit wall,
   track lighting); at 300 mph it transitions seamlessly onto a full race circuit, and holding 300 mph there for 10 s
   pays bonus points. Our own fictional circuit and branding: no "F1"/Formula 1 name, logo, team liveries or a copied
   real circuit (F1 is a trademark). Needs: a circuit environment asset, a cross-fade/portal transition shader that
   keeps the car and the speed continuous, a way back (dropping below ~250 mph fades back to the freeway), bonus rules
   that fit Fastest Minute / Road Points, and phone performance on Ultra and Retro Low. Rendering-architecture work
   (Fable-class core). Not before the graphics upgrade.

10. AI MUSIC STATIONS (owner idea, 2026-11-22; LATER, with hosting): four stations: EDM, Country, R&B and Hip-hop (the
    4th, the most popular US genre), from a commercially licensed AI music service (e.g. ElevenLabs' music generation;
    check its licence allows commercial use in a sold game at the time), ~5-8 tracks each, streamed from the hosted game
    (too big for the single-file link); the owner's account and API key go into the environment/dashboard, never chat.
    Replaces today's live-composed radio. Not quick: needs the account, the licence check, the hosting.
