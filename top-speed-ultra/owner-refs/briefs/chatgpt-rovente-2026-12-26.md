Work in my repo arzateruben22/claude, only inside top-speed-ultra/.

GOAL: Give the Rovente a back end so exotic that people stop and stare, and butterfly doors on both sides. Right now its back is one big plain red panel with two small arrow lights. It should look like a million-dollar hypercar from behind, because that is the view you drive with.

START HERE
- Create the branch chatgpt/rovente-back from claude/pursuit-one.
- Read CLAUDE.md, PROJECT_OC_HANDOFF.md and owner-refs/briefs/rovente-front-rear-2026-12-01.md. Look at owner-refs/images/sunday-tasks-2026-12-24/7-rovente-back.jpg (how it looks now) and owner-refs/images/rovente-2026-12-26/target-back.jpg (how I want it).
- This new back REPLACES the plain back in that old brief. The front stays exactly as it is.
- In the code the car is rossini-scarlatta (never rename the id). Its shape is SCARLATTA in src/preview/car-shape.ts, its body is src/preview/car-body.ts (tailStyle 'rovente'), its lights and decals are src/preview/car-tex.ts and car.ts, and src/game/vehicle/PlayerCar.ts switches the lights in the game.
- First build a rough version. Commit pictures from behind, from the rear corner and from the side, next to the old car. Then keep going without waiting for me.

THE NEW BACK END: match owner-refs/images/rovente-2026-12-26/target-back.jpg as closely as the game allows
- Shape: low and very wide, with big round hips over the rear wheels. The red bodywork flows into sharp curved blades around a dark open middle.
- Lights: no light bar. Each side has three big glowing red arrows pointing to the center (>>> on the left, <<< on the right), set deep in a dark slot between two red blades. They must work as tail lights, brake lights, turn signals and reverse lights.
- Middle: two large six-sided exhausts side by side, high in the center, with brushed metal tips and dark insides, in a black honeycomb mesh that dips in the middle.
- Bottom: a huge carbon diffuser with three sharp claw-like fins, a thin gold line along its top edge and a soft red glow underneath at night.
- Top: black glass canopy with slats behind it and the mesh roof scoop.
- Side: a dark mesh vent behind the front wheel with thin gold slashes, and gold lines along the lower side. Change the side only as far as needed to match the picture. The front stays as it is.
- No rear wing.
- Copy the car only, not the background, the OC logo or the lighting. Any badge must be our own gold "R".
- It must look good in every paint color. The red must stay a rich red at night, never brown or black.
- It must not look like the OC Hypercar or any real car.
- Put your picture next to the target from the same angle. Keep improving until the shape, lights, exhausts and fins clearly match.

BUTTERFLY DOORS
- The driver's door is already a butterfly door (src/preview/car-doors.ts, carDoorKind in src/ultra/atelier.ts), but you only see it when getting out. Make the passenger side match: same shape, same motion, mirrored.
- Getting out and in: the driver's door opens as it does today. Don't change its timing or the walking animation.
- In the garage, add a clean way to open and close both doors on the Rovente so players can see them before they get the car.
- Both doors open smoothly up and forward, never cut through the body, mirror, glass or a car parked beside it, and show a finished interior inside.
- The Butterfly Doors item in the store stays the same for the other cars.

RULES
- Looks only. Speed, power, handling, weight, hit box and price must not change at all.
- The OC Hypercar shares parts with this car. It and every other car must look and measure exactly the same as before. Prove it.
- Don't change the view from the driver's seat, the steering wheel or the hands. Another chat is working on hands, characters, the arm when getting out, the driving screen and Pursuit. Don't edit src/preview/hands-*.ts, src/preview/car-mats.ts, src/onfoot/blocky, src/game/pursuit, src/ui/HUD.tsx or src/ui/Touch.tsx. If you need a change there, write it down for me.
- It must look right in Retro and Ultra, and in every place the car appears: driving, parked, garage, home screen, store and rewards. Update its menu pictures with the repo's own tools.
- Stay inside the car budgets in src/preview/spec.ts. Don't raise a budget or weaken a test to pass. Use shared materials, and add no new shader that could cause a stutter while driving.
- No real car brands, names or logos. No keys, emails or account details in the repo.
- Never touch main. Don't push to claude/pursuit-one or any other claude/ branch.

CHECK BEFORE YOU SAY IT IS DONE
- Run npx tsc --noEmit and npm run build.
- Run these tests on claude/pursuit-one first and then on your branch, so you can show which failures were already there: tests/getout-doors.mjs with --car=rossini-scarlatta and with --car=oc-hyper, tests/no-new-programs.mjs, tests/dynamics.mjs, tests/menu-pages.mjs, tests/venue-memory.mjs (once with lot57 and once with stoppage), and tests/regression.mjs. Read the top of each test for how to run it.
- Take before and after pictures at iPhone size (390 x 844) from the same spots: behind the car while driving, rear corner, side, both doors open, brake lights on, and the same rear corner angle as the target picture. Do day and night, Retro and Ultra, in red, white, black and blue.
- Look at every picture yourself. Fix holes, floating parts, flicker, jagged edges and lights that shine through the body.

DELIVER
- Put the pictures and a short README.md in top-speed-ultra/control/rovente-back-2026-12-26/: what changed, test results before and after, triangles and draw calls before and after, and what you couldn't do.
- Don't edit PROJECT_OC_PROGRESS.md, PROJECT_OC_HANDOFF.md or owner-refs/. That avoids clashes with the other chat.
- Open one pull request into claude/pursuit-one titled "Rovente: new back end and butterfly doors". Do not merge it.
- If something blocks you, finish the rest and tell me exactly what is missing. Never say you checked something you did not.
