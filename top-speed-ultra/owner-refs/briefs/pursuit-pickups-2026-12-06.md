# Brief: abilities from pickups in Pursuit, not from the character (owner, 2026-12-06)

The owner: "were also gonna drop the character skills and add just add mini-items to pick up while driving on the
pursuit game mode to use the abilities instead" (`owner-refs/DECISIONS.md`, Sunday 2026-12-06).

Today (`src/game/drivers.ts`, `Game.ts` applyDriver / useAbility / tryAbility, the HUD's round ability button, Settings >
Driver): the driver archetype (The Closer, The Ace, The Wrench) carries one ability on a cooldown: Clear Path (traffic
eases 35 % for 6 s), Focus Time (the world at 70 % for 5 s), Locked In (30 % more grip for 5 s). The OC Hypercar's
JUMP (the Thrust Hop) is the car's own system, not a character skill: it stays as it is.

To build (Opus; one agent):
1. **No ability from the character or the driver archetype**, in any mode. The archetype's look and pose stay cosmetic
   (or the Driver choice goes if it means nothing else: say which, and keep the cast picker). The HUD's ability button
   shows only when an item is held.
2. **Pursuit: small pickups on the road ahead**: three kinds, one per ability (Clear Path, Focus Time, Locked In), our
   own simple icon shapes, floating a little over a lane, lit so they read at speed by day and night on Retro and
   Ultra; spaced so one comes along every 20 to 40 s, never inside a car or on a ramp's gore; drive through one to
   take it.
3. **One item held at a time** (a new one while holding: the held one stays, or is replaced: pick one and say why);
   the HUD button shows the held item's icon and name; a tap (or F) uses it with the ability's existing effect and
   duration; no cooldown, the item is spent.
4. **Free Drive**: no pickups and no ability (the hypercar's JUMP as now). Say in the report if a Free Drive item would
   be wanted, for the owner to decide.
5. Honest text everywhere the abilities are described (Settings' keys line, the Driver panel, the menu, store text if
   any): abilities come from Pursuit's pickups.
Proof: Pursuit on a phone (390 x 844) on Retro and Ultra: a pickup ahead, taken, the HUD's button with it, used (its
effect measured as the ability's own check measures it); none in Free Drive. Checks: the `abilities` and `pursuit`
groups updated to the new rule, `modes`, `phone`, `boot`. Costs of the pickups (draw calls, triangles) within the
frame's budget.
