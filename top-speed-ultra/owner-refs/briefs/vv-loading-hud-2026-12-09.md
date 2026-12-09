# V&V: loading screen, passport off, 1st/3rd tap toggle, NPC through the wall (brief, 2026-12-09)

Owner, 2026-12-09 ~7:55 AM PT (full quote in owner-refs/DECISIONS.md). Refs in
`owner-refs/images/vv-loading-2026-12-09/`: `phone-inside-passport-npc-through-wall.png`, `loading-screen-ref.png`.

1. **Passport pill off** in Vega & Vinnie's (src/ui/progressVenue.ts places it; 78ed43f moved it top-left). Remove it
   from the V&V HUD. Passport progress keeps counting; it can still be seen from the Tonight sheet if it is there today.
   Lot 57 can keep its pill unless it shares the same code path; say what you chose.
2. **NPC through the wall.** In the shot an NPC walked through the wall with the window onto the patio (inside, near
   the "ON THE SCREENS TONIGHT" board). Find which crowd path or waypoint crosses a wall (likely the storefront mirror,
   77035b0, moved the patio/doors while some crowd paths, queue spots or patio-door routes still use old positions:
   crowd.ts, layout.ts, main.ts walk grid). Fix it and add a check: no NPC route segment crosses a wall over a
   simulated night (sample positions every frame, test against wall colliders). Also identify the small yellow
   rectangles floating in the room in the shot (string-light bulbs? tags? a texture?) and fix if they're a bug.
3. **1st/3rd as one tap toggle.** Today `#viewBtn` has two halves. Make one tap anywhere on it flip the view, and show
   the view it switched to: the switch's highlight moves, plus a short label/toast ("1st person" / "3rd person").
   Keep it 44 px+ and the settings sheet's camera row in sync.
4. **New loading screen** for Vega & Vinnie's (shown while the bar loads: entering from the game and the direct
   link's boot). Match the ref: the owner's image as the background (it is the owner's own art: use
   `loading-screen-ref.png` cropped to the storefront part, without its baked text/bar, compressed to a small webp,
   inlined), darkened toward the bottom; OC ULTRA logo top left (existing Mark); "SOUTH CLAUDINA WAY · ANAHEIM" small
   ice-blue italic caps; "VEGA & VINNIE'S" huge heavy italic; "Sports Bar & Cantina · Patio · Games"; a slanted
   progress bar (ice-blue fill, two slashes at its start) driven by the real load progress; a status line that
   names the real stage ("Lighting the patio…", "Pouring the taps…", "Seating the crowd…" mapped to real steps) and
   the percent on the right. Fade out into the game. Reduced motion: no animation. Keep the file size small.
5. Keep going on how the bar renders where you touch it, but no big new passes in this task.

Proof: shots at 390x844 (loading screen at a mid percent, HUD inside with no passport, the toggle before/after
with its label), the NPC check, `node tests/sportsbar.mjs --only=data,seats,vv,seamless,walks,closed` (on a saved
copy of the build), `npm run build && npm test -- --only=venues`. Log in PROGRESS and HANDOFF. Commit, push. Don't
publish.
