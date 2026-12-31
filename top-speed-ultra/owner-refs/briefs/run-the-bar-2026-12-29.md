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

## Where it stands (2026-12-29)

Built and joined to the game on `claude/run-the-bar-local` (kept here as `run-the-bar/run-the-bar-2026-12-29.patch.gz`; apply with `git am`). **NOT in version 1: merge only once version 1 is uploaded to Apple.**
Alone on a page, private to the owner: https://claude.ai/artifact/6n8miP3c6FB2ybrb91mwQ5.

- **Ways in:** Menu > More > Run the Bar; Vega & Vinnie's > Tonight > Run the bar (nothing loads; what is under it rests).
- **The pay** (owner: a house "should take a relatively long time but not an exaggerated amount either"): the bar's till pays for the unlocks; 3 % of it goes home as the game's cash. (3 % of a small bar, about 1 % of the full one.) A robot takes home about 1,100 in the
  30 minutes to the Rovente, then 82 a minute: 4.5 hours of the bar alone for the first house (22,000). Nobody playing for 45 s: nothing goes home.
- **The Rovente:** 12,000 of the till for the first drive, 24,000 for each after. Lent for one drive, from the menu; Restart is your own car; the pack's two-tune rule holds. Owners of the Rovente don't get the pad.
- **Checks:** `tests/bar-sim.mjs` and `tests/bar-game.mjs <page> menu|venue`. Not run: an iPhone, the full suite, the memory test over many visits.
- **Left:** an iPhone's frame rate; the venue asks 1,200 cash after the first free visit, the menu's way in asks nothing.

### Bigger (owner, the same day: "make it look more fun and bigger space and have a soundtrack to match the atmosphere")

Six rooms (32 m by 42 m, three times the floor): bar, kitchen, dance floor, game room, VIP, beach patio; 27 unlocks in about 30 minutes; pizza and cocktails; guests who come in and stay (tables, dancing, the arcade, the fire);
a big spender in gold who tips ten times; the street outside. Two songs made with ElevenLabs (`owner-refs/audio/bar-music-2026-12-29/`, cut by `tools/bar-music.py`): the groove, muffled in a small bar and opening up with every unlock, and
the dance floor's once there is a DJ (on that floor, or in rush hour). The main menu's top bar shows the cash.
