# MENU + SETTINGS: the "Midnight Performance" menu, the light/dark settings, two graphics choices, four traffic modes and the leaderboards (owner, 2026-11-18..22: "MAXIMUM OVERDRIVE")

Worktree /home/user/Claude/tsu-menu/top-speed-ultra, branch claude/menu, from 5e16ab4 (live v24). Read the game's
CLAUDE.md, PROJECT_OC_STYLE_GUIDE.md, src/ui/App.tsx, src/ui/styles.css, src/game/settings.ts, src/ui/HUD.tsx. Open
EVERY reference with the Read tool first (scratchpad = /tmp/claude-0/-home-user-Claude/104ede24-b5bc-5131-bb4c-1bc7e86a4fd2/scratchpad):
- owner/menu-2026-11-18/midnight-performance.webp: the main menu, web and phone ("01 / Midnight Performance").
- owner/menu-2026-11-18/settings-dark-midnight.webp: Settings, DARK theme ("01 / Midnight Settings").
- owner/menu-2026-11-18/settings-light-velocity.webp: Settings, LIGHT theme ("02 / Velocity Settings").
- owner/menu-2026-11-18/settings-v24.webp: today's Settings (what to replace).
The owner's decisions are in wf/brief-roadmap-2026-11-18.md items 1, 2, 7 and wf/brief-modes-board.md: read both.

## Build

1. MAIN MENU (Midnight Performance), web and phone:
   - web: top bar (OC ULTRA logo; GARAGE / BESTS / PROFILE; the settings cog); a hero with the mode's headline (e.g.
     "THE 60 SECOND RUN / CHASE SPEED. HOLD YOUR NERVE.") over the game's own live 3D car on a night freeway (the
     menu's attract drive, not a photo); chips ("60 SEC | NO CRASHES" style for the selected mode); the car line
     ("OC HYPERCAR | CHANGE CAR"); "CHOOSE YOUR MODE" with FOUR tiles; the start location; a big START RUN; PERSONAL BEST.
   - phone (390x844): stacked, 2x2 mode tiles, START RUN, a bottom tab bar RACE / GARAGE / BESTS.
   - Keep every existing feature reachable (Store, Lifestyle/venues, Phone, World map, Radio, Profile, Feedback,
     the cast/driver picker) without clutter: secondary items in GARAGE / PROFILE or a compact overflow.
2. THE FOUR MODES (replace today's traffic density picker for the game's runs): ZERO TRAFFIC with DRIFT mode, LIGHT,
   MEDIUM, EXTREME. Map them onto the existing traffic/density and modes code (Free Drive / Speed Survival as needed);
   Zero traffic turns on the drift readout. Honest copy.
3. LEADERBOARDS (local personal bests for now, labelled honestly: "Your bests on this device"; global boards need the
   hosted backend): per traffic mode FASTEST MINUTE = best average speed over any continuous 60 s of a run (a crash or
   reset breaks it; one decimal mph); the Zero/Drift mode DRIFT SCORE = best single drift chain (angle x speed summed
   over the chain; a crash or > 1.5 s straight ends it). Two boards each: OPEN (all earnable cars; the OC Hypercar only
   in its race tune) and HYPERCAR UNLEASHED. HUD: a small live 60 s meter vs your best; a toast on a new best; an
   end-of-run card that slides in (rank on your device, the gap, best, a Share button that copies a text line + link).
   Update PROJECT_OC_MONETIZATION.md rule 3a's "Unleashed bests stay on your device" wording to the separate board.
4. SETTINGS redesign: a compact sheet in the templates' layout: web tabs (Graphics, HUD & Map, World, Driving, Sound,
   Testing), phone back arrow + title + a category dropdown, stacked sections, DONE pinned; one-line help per control;
   "Compare handling" and "Performance details" disclosures. THEMES: dark = Midnight, light = Velocity; follow the
   device (prefers-color-scheme) with an override (Auto / Light / Dark) in Settings. Apply the theme to the menu and
   Settings (the in-drive HUD stays as it is).
5. GRAPHICS = ONLY TWO CHOICES: "Retro Low" and "Ultra". Remove Futuristic/Realistic, Medium/High and the separate
   Retro switch from the UI. Adaptive quality stays on automatically behind Ultra (honest one-line note); keep "Show
   frame rate" as a small option. Migrate saved settings (bump the version): Low/Medium -> Retro Low; High/Ultra ->
   Ultra; a player's explicit pick maps to the nearer of the two. The first-run default stays Retro Low.
6. ULTRA REALISM card: Speed effects, Tunnel vision (move the threshold to 150 mph; today ~100), Camera shake, Muffled
   sound: same behaviour otherwise.

## Rules and boundaries

- Another lane (claude/economy) adds miles/cash/unlock data in src/game/progress*.ts and small UI components in
  src/ui/progress*.tsx; leave those files alone and leave a clear slot in the GARAGE car cards and on the menu for
  "Unlocks at 150 mi · 87/150" bars and a "Road Points" widget (a prop or a render slot). Another lane (claude/drift)
  edits src/ui/Touch.tsx: don't edit Touch.tsx. Don't edit src/onfoot/people/*, src/preview/hands*, Physics.ts.
- Our own brands only; store stays test mode; no real-money changes. Phone-first: everything thumb-size at 390x844.

## Prove

npx tsc --noEmit (both configs); npm run build (exactly one data-build="owner-test"); npm test -- --only=boot,modes,
store,phone,perf (one group at a time; check df -h first and delete old tests/out frames if under 1 GB free). Update
or add checks: the menu's four modes start runs with the right traffic; Fastest Minute and Drift Score computed
correctly on synthetic runs; the two graphics choices and the settings migration; light/dark theme by
prefers-color-scheme and the override; tunnel vision starts at 150 mph. Frames (look at each): the menu at 1280x720
and 390x844 (DPR 3) in dark and light; Settings Driving and Graphics in both themes and both sizes; the end-of-run
card; the 60 s meter in a drive. Log in PROJECT_OC_PROGRESS.md.

## OWNER UPDATE (2026-11-22 ~4:45 PM PT): THREE DIFFICULTIES, NOT FOUR MODES (overrides item 2 and the Drift Score board)
The owner: "besides free drive which is gonna have the offline / online setting for live server access ... take off
drift mode and just have 3 modes being easy, medium, extreme" -> "Yes". So the menu's FOUR TILES are: FREE DRIVE (its
own tile; an Offline / Online switch shown on it: Online is labelled honestly "coming soon: live servers" until the
LIVE work lands, so it stays offline today) + EASY + MEDIUM + EXTREME (the timed runs). Map: Easy = light traffic and a
forgiving crash rule; Medium = normal traffic; Extreme = heavy, faster traffic. NO Zero-traffic/Drift mode tile.
Leaderboards: FASTEST MINUTE per difficulty (Easy, Medium, Extreme), each with OPEN and HYPERCAR UNLEASHED boards.
Drift moves to FREE DRIVE: the drift readout/score is tracked there (a "Best drift" personal best on the Free Drive
card), not a separate mode. If you already built the four-mode version, convert it (don't keep both).
   OWNER (2026-11-22 ~4:50 PM PT): ONLINE servers default to LOW (light) traffic. Record it in the Free Drive Online setting's defaults (when online exists, Free Drive Online starts with light traffic; offline Free Drive keeps the player's traffic choice).

## OWNER UPDATE (2026-11-22 ~5:15 PM PT): IN-GAME MENUS TOO, NO GEARBOX, NO APPEARANCE
The owner (with the Midnight Settings template again, owner/menu-2026-11-18/settings-dark-midnight-2.webp): "make sure
the new menu looks like this too when we're playing - we can also take off the gearbox section ... and should we also
take off appearance section and just incorporate that into the ultra-graphics?" -> agreed:
1. The IN-DRIVE menus use the same Midnight/Velocity design: the PAUSE screen (Resume, Map, Radio, Phone, Store,
   Settings, Restart, End drive, the run line) and Settings opened from it, matching the template (glass panel, tabs
   left on web / dropdown on phone, DONE pinned). Same component as the main menu's Settings, not a second copy.
2. REMOVE the Gearbox section from Settings: automatic for everyone. Keep the paddles / Q-E shift keys as an on-the-fly
   manual override (a shift holds the gear briefly, then automatic takes back over), so nothing breaks for keyboard and
   pad players; saved "manual" settings migrate to automatic.
3. REMOVE the Appearance (Futuristic / Realistic) section: fold it into the two graphics choices: ULTRA = the realistic
   look at full quality; RETRO LOW = the retro look. Migrate saved settings accordingly.

## OWNER UPDATE (2026-11-22 ~5:30 PM PT): THE PAUSE SCREEN LOSES PHONE AND RADIO
The owner (pause screenshot owner/menu-2026-11-18/pause-v25.webp): "we can also get rid of the mobile phone section and
also the radio". The PAUSE screen keeps: the run line, RESUME, MAP, STORE, SETTINGS, RESTART, END DRIVE (in the
Midnight design). Remove the PHONE and RADIO tiles. The Phone's story messages and profile card move to PROFILE on
the main menu (nothing written is deleted). The radio (music composed live in code) stays reachable only from the
in-drive radio button/key (B) and its toggle in Settings > Sound, until AI-made music stations replace it later.
