# hud: faults found in the joined game, each confirmed by a second agent

Found at a71944c4f on `claude/v117-try` (line numbers are from that commit). Four readers and four sceptics, Dec 27, 2026, 3:48 to 4:07 PM PT.
`blocker` and `fix before live` must be repaired before v117 goes live. `later` is repaired now only where it is a small safe edit in files this job already owns.

## screen P2 · fix before live · With the corner window Off, the Map key and the road's sign now sit on Pursuit's heat box for the whole chase

**Where:** src/ui/hud-layout.css:57 (Map key exempt from the Minimal tuck), :60 (its place), :74 (`:has(.mapbtn) { --rise }` with no heat test), :79-80 (road sign moved up by --rise); src/ui/App.tsx:1027 (Map key shown in every mode); src/ui/hud-neon.css:301 (heat box in the same corner), last rule of hud-neon.css (hides .corner and .hud-compass in Pursuit, not .mapbtn)

**The moment:** Upright phone, Settings > Corner window: Off. In v116 two taps on the map also set it to Off and it was saved, so players may have it by accident. Start Pursuit. A 44 px Map key covers the right part of the heat box: the end of "Heat 5 · 0:42 · x2.5" (what each second is worth) and the last bars. It stays all run. For 8 s after the start and after every road change, the green road sign lies behind the same box, its lower part sticking out under it. A tap there switches the window back to Road map, which Pursuit hides, so the player only sees the key vanish and loses the Off choice.

**Why it is real:** The new rule at hud-layout.css:57 exempts .mapbtn from the Minimal tuck in every mode. App.tsx renders the key whenever corner is 'off'. The last rule of hud-neon.css hides only .corner and .hud-compass in Pursuit.

The key is position: fixed (styles.css:1391) at right 15, top 15, 44 px, so x 334..378, y 15..59 at 393 wide. The heat box is x 265..383 from y 10. .tbar comes after .hud in the page, so the key covers the end of the heat line and the last bars and takes the tap. That tap calls setCorner('map'), which Pursuit then hides, so the player loses the Off choice.

In v116, Minimal (the default on a touch phone, settings.ts firstHud) faded the key after 4 s. Modern had this fault already. The --rise rule at line 74 has no heat test either: with a 112 px map it lifts the road sign to y 65, behind the box. In v116 it stood at y 138 (the swat pictures show it clear there).

v116's own map tap cycled map, sky, off and saved it, so players can be in this state without having chosen it. It only affects players with the window Off. Sideways the key (y 8..52) does not touch the heat box (y 62 on), so there it is only a useless key.

**The repair:** src/ui/hud-layout.css: (1) line 74 becomes `.app[data-skin][data-hud="pp"]:not([data-heat]):has(.mapbtn) { --rise: calc(var(--map) - 39px); }`. (2) After line 60 add `.app[data-skin]:is([data-hud="pp"], [data-hud="pl"])[data-heat] .tbar .tbtn.mapbtn { display: none; }   /* (in a Pursuit that corner is the heat box's) */`. Free Drive is untouched, because data-heat leaves .app when pursuit is null (NeonSpeed.tsx). A hidden key also drops out of focusHudControl, which skips anything with no width.

## screen P4 · later · Sideways, the road's sign now goes half under Pursuit's heat box

**Where:** src/ui/hud-layout.css:90 (.hud-road right: var(--keys-r), width 148px) against src/ui/hud-neon.css:405 (.hud-heat sideways: right 12 px, top 62 px, width 176 px)

**The moment:** Phone on its side, Pursuit: for the first 8 s of every run, for 8 s after each road change, and for 4 s after a hard brake. The green sign ("91 EAST") slides under the heat box: the direction is hidden, and green shows through the box behind "Heat 1".

**Why it is real:** Sideways --keys-r = safe area + 14 + 88 + 10 = +112, so the sign spans 112..260 px in from the safe edge. The heat box (hud-neon.css:405) spans 12..188 from y 62, comes later in the page and has a 72 to 78 % dark ground. 76 of the sign's 148 px are covered. In v116 the sign began 166 px in (hud-layout.css:67 there), so 22 px of empty green were covered.

The sign still shows in Pursuit through styles.css:1409 (data-road-new for 8 s, data-wake for 4 s after a hard brake). The new "always up" rule excludes data-heat, so it is only those moments.

The reader's fix has a side effect. With the sign at 198 px in and 148 wide, on 852 with 59 px insets it starts at x 446. Game.rearPlace then has only 125 px between plate and sign, under its 150 px minimum, and drops the police mirror down over the road for those 8 s. The sign must be narrower.

**The repair:** src/ui/hud-layout.css, after line 90: `.app[data-skin][data-hud="pl"][data-heat] .hud-road { right: calc(var(--sa-r) + 198px); width: 110px; }   /* (left of the heat box; narrow, so the rear view keeps its place) */`. On 852x393 with 59 px insets the sign is x 485..595 and the mirror gets 164 px (v116: 162), so it stays in the top row. 110 px holds a shield and "NORTH" at 12 px; a street name in a street chase ends in an ellipsis.

## words M1 · later · On a phone, 'Modern keeps every control on screen' is no longer true: the map goes away past 100 mph in Modern too

**Where:** top-speed-ultra/src/ui/Settings.tsx:157 (Modern's help) and :155 ('The map, your speed ... stay' in Minimal's); the rule: top-speed-ultra/src/ui/hud-layout.css:85 with HUD.tsx:394-395 (data-fast)

**The moment:** A phone player has picked Settings > HUD & Map > HUD style > Modern to keep everything up. In Free Drive they pass 100 mph and the map and its compass ring fade off the right edge until they are under 90. The help under their choice says every control stays. The next paragraph, under Corner window, does say 'The map steps aside past 100 mph', so the two help texts contradict each other. In v116 no such rule existed and Modern kept the map at every speed.

**Why it is real:** (found by the second agent)

**The repair:** Text only, Settings.tsx:157: `: coarse ? 'Modern keeps every control on screen; only the map steps aside past 100 mph.' : 'Modern keeps every control on screen.'`. In line 155 change 'The map, your speed, the guidance and Pause stay.' to 'The map (under 100 mph), your speed, the guidance and Pause stay.'

## words W8 · later · The README still says a tap on the corner window also turns it off

**Where:** top-speed-ultra/README.md:36; the new behaviour: top-speed-ultra/src/ui/App.tsx:1014-1016

**The moment:** Someone who follows the README taps the map, then the sky camera, expecting it to go away. It goes back to the map, because off is now in Settings only.

**Why it is real:** README.md:36 says a tap switches 'or off'. App.tsx:1010-1014 now calls setCorner('sky' or 'map') only. No player reads this file, and it is long out of date elsewhere ('Speed Survival', 'M: automatic or manual', five traffic levels).

**The repair:** README.md:36: 'Tap it to switch between a road map with your route in yellow and a live sky camera (N on a keyboard goes on to off; off is in Settings > HUD & Map).' Don't rewrite the rest now.
