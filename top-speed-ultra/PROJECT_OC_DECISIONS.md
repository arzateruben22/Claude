# Project OC: decisions

The owner's answers to the open decisions, each with the facts it was made on, so a later session never re-opens
a settled question without a reason. Newest decisions at the end of each section. Dates are Pacific.

## 2026-10-18: the hypercar, the store, the names, the engine, the pushes

Walked through one at a time in the Fable 5.1 session of 2026-10-18 (the F6 prompt in PROJECT_OC_HANDOFF.md).

### 1. The hypercar's roof

- Pending.

### 2. What "never sold again" covers after December 31, 2026

- Pending.

### 3. Ground Lock on launch until all-wheel drive exists

- Pending.

### 4. Free Drive's credit earnings for the hypercar

- Pending.

### 5. Owner mode in public builds

- Pending.

### 6. The founder windows if the launch calendar moves

- Pending.

### 7. The names: Rossini, Vela and the in-game watches

- Pending.

### 8. The Unreal Engine 5 go/no-go

- Pending.

### 9. Pushes: when to resume, and the merge order

- Pending.

## 2026-10-19: the build order from here

Given by the owner in chat on 2026-10-19 (about 22:10 UTC), while the lanes were paused on the usage rule.

### 10. Priority: the hypercar fully drivable first, then on foot at the Golden Road's spot

- **Decision.** First, the OC Hypercar Prototype 01 fully drivable: its physics (the F1 dynamics model and the
  hypercar's interfaces on it), its two tunes, its driving profiles and its ability, verified in the game. Then the
  Sims-like on-foot slice at the Golden Road's spot (built as Lot 57, our own taproom on the real Orangewood Ave
  site, per `PROJECT_OC_ON_FOOT.md`, because a real business's name and look can't be used).
- **What moves behind them.** The UI pass (U4 onward), the realism-2 world pass (W3 onward), and the F3 review.
  The store SKU and the F2 review follow the hypercar's drivable milestone, since the Founder Edition sells a car
  that must drive first.
- **Facts it was made on.** Progress estimate at the time: about 60% of the whole vision, about 85% of a launchable
  freeway game. F1 had finished its repair round (uncommitted in tsu-drift, second verification pending); the
  hypercar had owner mode committed and M1 (the body) in repair; the store SKU was in repair; on foot had the plan
  and the people builder, no playable page.
- **Order of work.** 1) F1 dynamics: verify, repair, commit on claude/drift. 2) Hypercar M1 to M6 on
  claude/hypercar. 3) F4 streaming budgets at Unleashed speed (the car must stay on a loaded road at its top
  speed). 4) Merge drift, hypercar and stream into the live preview, run the suite groups (race, abilities,
  progression, phone, boot) and the dynamics harness, republish: the "fully drivable" milestone. 5) The store SKU,
  then F2-A and F2-B. 6) On foot: F5 people specs, then Lot 57 Phase 1 (the standalone page), Phase 2 (the
  streets), Phase 3 (into the game). 7) UI pass, realism-2, F3.

### 11. The map: Orange County only, all of it (LA County stopped)

- **Decision** (the owner in chat, 2026-10-20 about 07:00 UTC): "lets put a full stop into the la count and solely focus
  on the OC map including all freewats, neighborhood streets, roundabouts, etc." LA County and anything beyond Orange
  County are stopped, not deferred. The map's scope is Orange County, done deeply:
  - **Every freeway and expressway in the county**, the ten built plus the gaps: I-605's short stretch at Seal Beach and
    Los Alamitos, and the SR-90 Imperial Highway expressway in Yorba Linda and Brea. Exit numbers if a source has them.
  - **Every public street**: arterials, collectors and neighbourhood streets in all of OC's cities, drivable, with
    intersections, signals and stop signs, turn lanes, and traffic that uses them.
  - **Roundabouts** (OpenStreetMap junction=roundabout), **malls and their parking structures and lots**, and the other
    built places along the streets (from Overture buildings and land use).
- **Facts it was made on.** The OC freeway network is built (20 carriageways, 1,247 ramp pieces, 1,256 junctions); all of
  Anaheim's streets are already pulled (about 10,000 named segments with their intersections, no lane counts in the
  source); the game has no surface-street driving yet; the weekly usage limit (86% on 2026-10-20) means little new work
  starts before it resets on 2026-10-25 22:00 UTC.
- **Order.** The hypercar (in progress) and the owner's sky-camera and debris fixes (in progress) finish first. OC streets
  come next, ahead of the walkable Lot 57 page: their first slice is the drive from the 57 into the Golden Road spot (the
  on-foot plan's Phase 3b, 804 m of real streets with signals), so the Golden Road work continues inside it. The owner can
  move the walkable page back ahead of the streets with one message.
- **What it costs.** It is the largest remaining system: a street pipeline for every OC city (Overture/OSM, credited), a
  tiled street-and-intersection model that stays inside the single-file build's size limit, intersection and signal logic,
  surface traffic and pedestrians, and phone budgets. A design pass comes first (the Fable prompt "OC streets" in
  PROJECT_OC_HANDOFF.md).

## 2026-10-21: maximum overdrive

### 12. Maximum graphics for the hypercar and Lot 57, then a Sims-like world at Lopez and Lefty's, and every OC freeway at full throttle

- **Decision** (the owner in chat, 2026-10-21 about 00:00 UTC): "FULL FUCKEN MAXIMUM OVERDRIVE FOR MAMXIMUM GRAPHICS AND
  RENDERING OF THE HYPERCAR AND GOLDEN ROAD AND IMMEDIATELY AFTER MAKE A PLAYABLE SIMS INTERACTION WORLD FOR LOPEZ AND
  LEFTYS IN ANAHEIM!!!! FULL MAXIMUM OVERDRIVE AND DONT STOP!!!! RENDER ALL OC FREEWAY GRAPHICS FULL THROTTLE".
- **What runs, all at once.** The hypercar's lights, cockpit, seat, body fidelity and abilities (claude/hypercar,
  claude/hypercar-drive); the sky camera and debris fixes (claude/fix-sky, claude/fix-road); Lot 57 on foot at maximum
  graphics, the standalone page, Phase 1 plus a graphics milestone (claude/onfoot); an Ultra render tier, a hypercar
  showroom and photo mode, and the hypercar's materials at Ultra (claude/gfx, off the live preview); every OC freeway's
  graphics: surfaces, furniture and signs, interchanges and landscaping, night and horizon, I-605 and SR-90, and a sweep
  of every carriageway (claude/realism-2). Lot 57 moves back ahead of the OC streets (decision 11 allowed that with one
  message); OC streets follow.
- **Lopez and Lefty's.** Next after Lot 57: a playable Sims-like world there, built on the on-foot machinery. A web search
  found no business of that name; asked the owner whether it is a real Anaheim place (and where) or their own concept. A
  real business's name and look can't be used unless it is the owner's or they have permission; otherwise it is built as
  our own venue at the real site, like Lot 57.
- **Facts it was made on.** The weekly limit read 0 at 23:43 UTC on Oct 20 after hitting 1.0 at about 15:30; the machine
  has 4 cores shared by all the workflows' Playwright renders; the five-hour and weekly limits, not the number of lanes,
  set the total amount of work per day, so more lanes trade depth for breadth.

## 2026-11-30: the GLB hypercar (PROJECT_OC_HYPERCAR.md section 13.7)

The owner handed all three to the session that built the loader ("For all 3, whatever decision you think is best",
2026-11-30). They are the session's calls on the measurements in section 13, and the owner can overturn any of them.

### 1. Does the page carry the car?

- **Not the public page, yet.** The main link keeps the default build: no asset, 6.14 MB, the flag does nothing.
- Once the bake has passed its proof, a build with the asset goes to a **test link only**, for the owner's phone.
- The main link carries the car when the flag goes on by default (decision 2). Tier 0 stays out of the single-file
  page until the game has a server to fetch it from.
- Why: the car isn't baked, and 2.45 MB on every player's download for a feature that is switched off buys nothing in
  a launch week.

### 2. The seat view: ship outside views first, or hold the car back?

- **Hold it back and ship it whole. No hybrid.** Order: the bake; a trim panel over the canopy frame's inner side;
  Fable prompt C (live displays, the seat camera); the owner's look at the test link; then the flag on by default.
- Why: the game is first-person first, so a car that is only right from outside isn't shippable. A hybrid (GLB outside,
  code-built cabin from the seat) either keeps both cars on the GPU, which gives back the memory the GLB car saves
  (about 318 + 12 MB on a phone on Ultra, against 263 MB), or swaps cars on every View press; and the two cabins
  were shaped to different bodies and don't line up.

**Reopened the same night by the owner.** Shown the modelled cockpit on a test link (revision 1, then revision 2), he
said: "tbh it looks garbage and our original cockpit / steering wheel was looking better". So "ship it whole" as it
stands would ship a seat view he has rejected. The choices put to him: the original cockpit and wheel inside the new
body (the hybrid this decision ruled out: its memory cost and the two cabins' fit would have to be worked through);
the original car kept whole; or a properly modelled cabin, by hand. Until he answers, no more work on the modelled
cabin, and the flag stays off.

**His answer, the same night: keep improving the model.** Done since: the original steering wheel and the original
trim's materials on the modelled cabin (the game lends them: `PROJECT_OC_HYPERCAR.md` 14.8), and the seat's geometry
brought to the original's (revision 3). So decision 2 stands as written (ship it whole, no hybrid of two cabins), with
the wheel and the materials shared between the two. The flag stays off until he has looked at the test link again.

### 3. Retro Low

- **Retro Low keeps the code-built car.** The GLB car is for Ultra and High (tier 1 on a phone, tier 0 on a desktop)
  and a desktop on Medium. Standard Low keeps the code-built car too.
- So tier 2 isn't built or inlined. With tier 1 alone the page would be about 7.7 MB, not 8.59 MB.
- Why: Retro Low is where new players and most phones start, and its look was tuned by hand, car by car. The memory
  it would save there is 10 MB on a page at 118 MB of 350. And tier 2 is where the decimated body is weakest (about
  1 cm off at the 95th percentile).
- Not in the code yet: `car3dTier` still gives tier 2 there. With the flag off nobody sees it; the change and its
  test updates are the Opus queue's first step.