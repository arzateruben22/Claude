Work in my repo arzateruben22/claude, only inside top-speed-ultra/.

GOAL: Make the Anaheim streets around my two venues, Diamond Boulevard and Vega & Vinnie's, wide and fun to drive fast. You should have room to pass, drift and turn around without scraping a curb. It must feel like a real city boulevard, not an empty runway.

START HERE
- Create the branch chatgpt/wide-streets from claude/pursuit-one.
- Read CLAUDE.md, PROJECT_OC_HANDOFF.md and the "Anaheim street grid · #60" and "Arterial review · #60" entries in PROJECT_OC_PROGRESS.md. You built those streets, so keep the same method and tools.
- Street data is src/data/anaheim/drive.json. In each road, the first number is the name and the second is the lanes: positive = one-way lanes, negative = a two-way street with that many lanes EACH WAY. src/game/anaheim/StreetGraph.ts turns it into roads.
- First widen one street only (South Dupont Drive). Commit before and after pictures of it from the driver's seat and from above. Then keep going without waiting for me.

WHAT TO WIDEN (within about 600 m of each venue, plus the roads that lead to it from the freeway exits)
Diamond Boulevard is in the code as lot57, near x -5100, z -8350:
- East Orangewood Avenue: 2 each way now, make it 3 each way.
- South State College Boulevard: 3 each way now, make it 4 where it fits, otherwise keep 3.
- South Dupont Drive, Rampart Street, North Rampart Street, Artisan Court, South Jacaranda Street: 1 each way now, make them 2 each way.
Vega & Vinnie's is in the code as stoppage, near x -6613, z -9375:
- Anaheim Boulevard and South Anaheim Boulevard: 2 each way now, make them 3 each way.
- East and West Katella Avenue: 3 each way now, make it 4 where it fits, otherwise keep 3.
- South Claudina Way, East Howell Avenue, Haster Street: 1 each way now, make them 2 each way.
- South Lewis Street is already 2 each way. Leave it.
- Claudina Court is the bar's narrow private lane with parked cars. Don't add lanes. Just make its entrance easy to turn into.
Every lane stays 3.6 m wide. If a street can't be widened without cutting into a building or a venue lot, use the most lanes that fit (3 in total is fine on a small street) and list it in the README.

MAKE IT DRIVE WELL
- Lanes must join smoothly. No lane that just ends, no sudden width jump. Taper over at least 40 m.
- Wide, smooth corners, and dead ends you can turn around in without reversing.
- Move everything that was at the old curb: sidewalks, curbs, driveways, crosswalks, lane arrows, stop lines, signals, street lights, palm trees, neon signs, benches, fences and shop fronts. Nothing may stand in the road or float, and the invisible edge must match the curb you see.
- Traffic, police, people crossing, GPS directions and the map must use the new lanes. Traffic fills the lanes naturally, never side by side blocking the whole street.
- Venue entrances and exits, parking and getting in or out must work exactly as before, with no loading screen and no pop.

RULES
- This replaces "real lane counts" only for the streets above. Leave every other street alone.
- The widening is a game design choice. Never write anywhere that these are the real lane counts.
- Never copy Google Maps data. The map credit in the game must stay.
- Keep the neon look by night and by day. The wider road shouldn't make the city feel empty.
- Retro and Ultra must both stay smooth. Memory and triangles are nearly at the limit: don't raise a budget or weaken a test to pass. Reuse meshes and materials, and remove as much as you add.
- Another chat is changing the controls, HUD, characters and Pursuit rules. Don't edit src/ui, src/preview, src/ultra or src/game/pursuit. If you need a change there, write it down for me.
- No real brands. No keys, emails or account details in the repo.
- Never touch main. Don't push to claude/pursuit-one or any other claude/ branch.

CHECK BEFORE YOU SAY IT IS DONE
- Run npx tsc --noEmit and npm run build.
- Run every tests/anaheim-*.mjs, plus transitions, traffic-deadlock, traffic-reach, venue-memory (once with lot57 and once with stoppage), foot-ground and street-chase. Run the same tests on claude/pursuit-one first, so you can show which failures were already there. Read the top of each test for how to run it.
- If a test checks an old lane count on a street above, update that number and say so. Don't loosen anything else.
- Drive every widened street in both directions at 60 and 120 mph with traffic on. No scraping, no stuck cars, no hidden walls.
- Drive from the freeway into each venue, park, get out, get back in and leave, in one go with no loading screen.
- Take before and after pictures at iPhone size (390 x 844) from the same spots: driver's seat and behind the car, day and night, Retro and Ultra, at least 3 spots per venue. Look at every picture yourself and fix what looks wrong.

DELIVER
- Put pictures and a short README.md in top-speed-ultra/control/wide-streets-2026-12-25/: a table of every street with old lanes, new lanes and why; test results before and after; memory and triangles before and after; what you couldn't do.
- Don't edit PROJECT_OC_PROGRESS.md, PROJECT_OC_HANDOFF.md or owner-refs/. That avoids clashes with the other chat.
- Open one pull request into claude/pursuit-one titled "Wide streets around the venues". Do not merge it.
- If something blocks you, finish the other streets and tell me exactly what is missing. Never say you checked something you did not.
