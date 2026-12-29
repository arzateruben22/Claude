# Run the bar (Vega & Vinnie's, offline)

**Owner, 2026-12-29:** wants Vega & Vinnie's "more fun or engaging for offline play", "a way to earn cash", cash that buys the houses and a one-time ride in the Rovente; pool is "barely acceptable"; then a 57-second
screen recording: "Think something like this, where it gets more progressive etc". The recording is somebody else's clip and shows the owner's friends' pictures, so it is described here and not kept in this public repository.

**What the recording shows.** A small business that grows, seen from above. The character gathers (wood), a tall stack piles up on their back, they drop it on a counter, a line of customers pays, green cash piles up and flies to them
as they walk over it. Dashed pads on the floor show a price; standing on one pours the cash in and the thing appears with a pop: a bridge (200), a helper (50), a bigger tool (250), a second counter with a new line (150). Helpers then do
the carrying. There is always one more pad in sight. No menus, one thumb.

**The same loop at the bar (proposal, not built).**
1. Nearly empty bar, one tap, one short line. Fill a tray at the tap, the glasses stack up on it, drop them on the counter, scoop the cash.
2. Pads on the floor: second tap, bigger tray, kitchen window (wings, fries), a runner, a bartender, more tables, the stage and DJ, the patio, the VIP room.
3. Rushes: a match on the TVs or a late crowd doubles the line for a minute.
4. The last pad on each floor is Vinnie's keys: the Rovente for one drive, paid with cash earned in the game.
5. What is unlocked stays (saved on the phone) and shows in the bar when you walk in.

**Rules that hold.** Cash is only earned, never sold, and never bet. The Rovente keeps its two tunes: fastest in Free Drive only, the race tune wherever a score counts. Nothing here is an advert or a timer you pay to skip.
**Decided (owner, 2026-12-29: "Yes the bar game checks out"):** the first free update after version 1 is uploaded, not in version 1.

## Where it stands (2026-12-29, 3:30 PM PT)

First playable, on its own page only: https://claude.ai/artifact/6n8miP3c6FB2ybrb91mwQ5 (private to the owner). Code: branch `claude/run-the-bar-local` on the build machine, kept here as
`run-the-bar/first-playable-2026-12-29.patch.gz` (`src/game/bar/`, `tests/bar-sim.mjs`, `tools/bar-preview/`). It is NOT in version 1.
`tests/bar-sim.mjs` all pass: a robot unlocks all 18 in about 17 minutes, the first at 16 s, never more than about 2 minutes 15 s between two. Not tried on an iPhone.

**Left:** the way in from Vega & Vinnie's (no loading screen) and from the menu; the game's own cash; the player's own character; the Rovente's one drive (two-tune rule); music; the pay against driving's (about 1,000 cash a minute
early, 2,500 at the end: too much next to driving, and it would make the houses quick to buy).
