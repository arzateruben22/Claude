# LAST MILE: real streets from the I-5 exits into Vega & Vinnie’s lot and back out to the on-ramps, with a seamless car handoff both ways

THE OWNER (2026-11-16, Pacific): "Make sure to accurately go off freeway exits into Vegas and vinnies" (6:05 PM); "make
sure the bar exit goes to the parking lot accurately and seamlessly" (6:40 PM). The venue (formerly Stoppage Time) is
being renamed "Vega & Vinnie’s" by the parallel V&V LOOK lane; use the venue's display-name constant, never a literal.

## Today (read the code first)

- src/data/anaheim/sportsbar-freeway-link.json (Overture/OSM, credited): the 7 real exits into the venue at 1759 S
  Claudina Way and the street route from each ramp's end to the lot. The two nearest: I-5 N "Disney Way / Katella
  Avenue" (ramp 124, ends on Anaheim Way; 352 m via Anaheim Way > S Claudina Way > lot) and I-5 S "Katella Avenue /
  Orangewood Avenue" (ramps 791/573, ends at E Katella/Manchester; 545 m via Manchester > E Katella > Anaheim Way >
  S Claudina Way > lot). No on-ramp routes back exist in the file.
- Go To auto-drives to the end of the exit ramp and parks there ("street driving isn't built yet"); Get out fades into
  the venue. Drive at your car's door (src/game/Game.ts drive(), about line 2124) FADES TO BLACK and places the car on the
  on-ramp near the exit with the toast "street driving isn't built yet".
- The venue's own street set (src/onfoot/venues/sportsbar/, engine/streets.ts buildStreets) already draws the slice's
  streets, the lot (aisles 415/416), your car in site.yourStall with its door and spawn (lot.ts), the substation, the
  I-5 decks; Lot 57 has the same engine.

## Build

1. ARRIVAL: from the two nearest exits, the real streets are DRIVABLE from the ramp's end into the lot: Anaheim Way,
   Manchester, E Katella, S Claudina Way, the lot's driveway and aisle 415; the mapped signals at Katella/Anaheim Way
   working (simple cycles); speed limits from the data; lanes and one-way tags from the data. Auto-drive and manual
   both continue off the ramp; the HUD's Go To next-turn guidance follows the streets; the car parks in a stall near
   the front door (not an ADA stall; site.yourStall or the nearest free stall to the door) and Get out hands over to
   the venue on foot.
2. LEAVING: Drive at your car's door = a short get-in (in the venue scene: the camera moves into the driver's seat; if
   the car has butterfly doors from the Scarlatta lane, use its door API when present, else none), then the game takes
   over at the SAME spot and pose in the lot (within 0.1 m and 2 degrees) with a crossfade of at most 250 ms, NO fade to
   black, NO "street driving isn't built yet" toast. You pull out of the stall, follow aisle 415 to the real driveway
   onto S Claudina Way (the painted exit arrows), then real streets to the nearest I-5 on-ramps in BOTH directions,
   derived from the slice data with a tool (add an `onramps` section to the link file via tools/, not by hand; OSM/
   Overture, credited); Auto-drive can take you out to the freeway; Go To to anywhere else starts from the lot.
3. THE WORLD DRAWS IT: the game's world draws the lot, the strip building (low detail is fine: its massing and the
   unit's front) and the local streets around the venue while you drive there (reuse engine/streets.ts and the bar's lot
   builder where possible; stream them in near the venue and out beyond it), so the handoff in both directions matches
   what the venue draws. Phone budgets kept (state the measured calls/triangles near the venue on Low/HD/Ultra).
4. HONEST LABELS: the longer exits (Anaheim Blvd/Disney Way, Gene Autry, Harbor) stay ramp-parking for now and say so;
   no claim of streets beyond what is built.
5. CONTRACT with the parallel V&V LOOK lane: it may restyle everything in the venue but does NOT move the door,
   def.parking.stalls or site.yourStall; read them from the venue def, never copy coordinates.

## Do not edit

The venue's look files (V&V LOOK owns src/onfoot/venues/sportsbar/ except the minimal hook you need for the handoff;
keep that hook small and say where), src/onfoot/people/*, src/preview/hands*, src/game/vehicle/Physics.ts.

## Prove

npx tsc --noEmit (both configs); npm run build (exactly one owner-test mark); npm test -- --only=boot,venues,
venues-trips,nav-hud,phone; NEW checks: both arrival routes drivable by Auto-drive from the ramp into a stall near the
door (time, final pose); Get out lands at the car's door; Drive from the venue keeps the car's pose across the handoff
(<= 0.1 m, <= 2 deg) with no black frame (sample every frame of the handoff: no frame with mean luminance below 5 % of
its neighbours); both on-ramp routes drivable by Auto-drive back to the I-5 (N and S); the longer exits still label
honestly; heap and calls near the venue within budget. FRAMES at 1280x720 and the phone (390x844 phone viewport copy,
DPR 3): a 10-frame strip ramp end -> Anaheim Way -> Claudina -> the lot -> parked; a 10-frame strip inside the bar ->
door -> car -> seat -> pulling out -> Claudina -> on-ramp; the signal at Katella/Anaheim Way. Log in
PROJECT_OC_PROGRESS.md, PROJECT_OC_SPORTS_BAR.md and PROJECT_OC_TECHNICAL_NOTES.md.
