Work in my repo arzateruben22/claude, only inside top-speed-ultra/.

GOAL: Give the Rovente a back end so exotic that people stop and stare, and butterfly doors on both sides. Right now its back is one big plain red panel with two small arrow lights. It should look like a million-dollar hypercar from behind, because that is the view you drive with.

START HERE
- Create the branch chatgpt/rovente-back from claude/pursuit-one.
- Read CLAUDE.md, PROJECT_OC_HANDOFF.md and owner-refs/briefs/rovente-front-rear-2026-12-01.md. Look at owner-refs/images/sunday-tasks-2026-12-24/7-rovente-back.jpg (how it looks now) and owner-refs/images/rovente-2026-12-01/.
- This new back REPLACES the plain back in that old brief. The front stays exactly as it is.
- In the code the car is rossini-scarlatta (never rename the id). Its shape is SCARLATTA in src/preview/car-shape.ts, its body is src/preview/car-body.ts (tailStyle 'rovente'), its lights and decals are src/preview/car-tex.ts and car.ts, and src/game/vehicle/PlayerCar.ts switches the lights in the game.
- First build a rough version. Commit pictures from behind, from the rear corner and from the side, next to the old car. Then keep going without waiting for me.

THE NEW BACK END
- Wide sculpted hips over the rear wheels with deep open vents you can see into.
- One thin light bar across the full width. Keep the red arrows (>>> and <<<) glowing inside it as the car's signature. It must work as tail lights, brake lights, turn signals and reverse lights.
- Real depth: a dark recessed panel under the light bar with a fine metal mesh, not a flat painted wall.
- Big stacked exhausts, high in the center, with metal tips and dark insides.
- A large carbon diffuser with tall fins.
- A slim rear wing that sits flush when slow and rises smoothly above about 80 mph. Looks only.
- Keep the small gold "R" badge in the middle.
- It must look good in every paint color, not only red. The red must stay a rich red at night, never brown or black.
- It must not look like the OC Hypercar or any real car. Use your own shapes.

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
- Take before and after pictures at iPhone size (390 x 844) from the same spots: behind the car while driving, rear corner, side, both doors open, brake lights on, wing up and wing down. Do day and night, Retro and Ultra, in red, white, black and blue.
- Look at every picture yourself. Fix holes, floating parts, flicker, jagged edges and lights that shine through the body.

DELIVER
- Put the pictures and a short README.md in top-speed-ultra/control/rovente-back-2026-12-26/: what changed, test results before and after, triangles and draw calls before and after, and what you couldn't do.
- Don't edit PROJECT_OC_PROGRESS.md, PROJECT_OC_HANDOFF.md or owner-refs/. That avoids clashes with the other chat.
- Open one pull request into claude/pursuit-one titled "Rovente: new back end and butterfly doors". Do not merge it.
- If something blocks you, finish the rest and tell me exactly what is missing. Never say you checked something you did not.
