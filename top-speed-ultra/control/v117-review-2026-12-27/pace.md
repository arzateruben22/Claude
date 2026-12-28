# pace: faults found in the joined game, each confirmed by a second agent

Found at a71944c4f on `claude/v117-try` (line numbers are from that commit). Four readers and four sceptics, Dec 27, 2026, 3:48 to 4:07 PM PT.
`blocker` and `fix before live` must be repaired before v117 goes live. `later` is repaired now only where it is a small safe edit in files this job already owns.

## words W3 · later · The Pursuit description on Home does not mention the two rules that now end most runs: the minimum speed and the SWAT wall

**Where:** top-speed-ultra/src/ui/App.tsx:124 (FASTEST, shown at :894); top-speed-ultra/src/game/settings.ts:275 (line shown at App.tsx:953)

**The moment:** On Home the player picks Pursuit and reads 'spikes, roadblocks, a helicopter. Hold Heat 5 ...' and 'A crash ends the run'. They start and drive at 70 mph in traffic, and the Busted bar fills, because the minimum is 75 from Heat 1 (it was 50). About a minute later they reach Heat 5 and meet a wall in the far left lane that ends the run on touch.

**Why it is real:** The gap is real: no menu text mentions a minimum speed or the SWAT wall. The reader's fix would be seen by almost nobody. FASTEST (#run-brief) and 'Heat 5 in about a minute' (.heat-one) are clipped to 1 px for sighted players at every size by ui/menu/kit.css:91, and only a screen reader meets them. The one run description a player can see under Pursuit is #mode-line (kit.css:199 makes it visible, 13 px, about three lines), which is DIFFICULTY.medium.line in settings.ts:275: 'Normal traffic, simulated: gaps close and open. A crash ends the run. ...'. v116 had a minimum speed and no text for it, so only the wall is new. During the run the toast, the MIN tag, the radio line and the SWAT tab do say it.

**The repair:** Change src/game/settings.ts:275, the medium `line`, not App.tsx:124: 'Keep over the minimum speed shown by your mph. A crash ends the run; at Heat 5 so does a SWAT wall. Your Fastest Minute is your best 60 s average speed.' It has no numbers to go stale, and settings.ts can't import FLOOR_MPH from Game.ts without a circle. It keeps the two phrases tests/regression.mjs:2882-2890 demands ('A crash ends the run' and the Fastest Minute sentence). It should fit three lines at 13 px; look at Home, Pursuit picked, at 375 x 667 and 393 x 739. Optionally add 'SWAT walls' to FASTEST for VoiceOver.

## words M2 · later · The Anaheim chases still promise 'one patrol', but up to four units, spikes, a truck and jets come, and now a shouted SWAT warning

**Where:** top-speed-ultra/src/ui/StartPicker.tsx:173; the numbers: top-speed-ultra/src/game/pursuit/table.ts, street.units [0, 1, 2, 3, 3, 4]

**The moment:** The player opens the Start list > Chases, reads 'Stay ahead of one patrol.' and taps Harbor Blvd. By Heat 3 three units are on them, and about 65 to 80 s in the shout says 'SWAT is moving in!'. The line has been wrong since the streets got the heat ladder (v116 has it too); the shout makes the gap larger.

**Why it is real:** (found by the second agent)

**The repair:** StartPicker.tsx:173: change 'Stay ahead of one patrol.' to 'Stay ahead of the patrols: more join as the heat climbs.' In the same commit change the expectation in tests/start-picker.mjs:197 from /Stay ahead of one patrol/ to /Stay ahead of the patrols/.

## words W5 · later · The App Store description says the heat climbs every 30 seconds

**Where:** top-speed-ultra/ios-app/store/listing.md:34

**The moment:** The owner pastes the description into App Store Connect, and a buyer reads 'The heat climbs every 30 seconds'. In the game Heat 5 comes in about a minute, which the Home text also says.

**Why it is real:** ios-app/store/listing.md:34 says 'The heat climbs every 30 seconds', which means Heat 5 after two minutes. The table's slowest climb is 90 s in all (table.ts bar.slow), and the average driver reaches Heat 5 at 60.3 s. It was already wrong in v116 (75 s). Only the App Store text is affected.

**The repair:** ios-app/store/listing.md:34: 'Pursuit: Coast Patrol is on you. The heat climbs fast, to Heat 5 in about a minute; stay over its minimum speed, keep ahead, weave through traffic and' (the rest unchanged). Do it before the App Store submission.
