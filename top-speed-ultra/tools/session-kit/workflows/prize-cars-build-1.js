export const meta = {
  name: 'prize-cars-build-1',
  description: 'Prize cars at full detail, build 1: the OC Vespera to the paid cars\' standard with its own butterfly doors, its old-school cockpit, the fitted body in every picture and the case reveal showing the car; one fresh-eyes review; one repair',
  phases: [
    { title: 'Body', detail: 'the Vespera to standard, its doors, parked lamps, Tempesta light strips' },
    { title: 'Cockpit', detail: 'old school: wood rim, real needles, toggles' },
    { title: 'Pictures and reveal', detail: 'garage, menu, the case reveal' },
    { title: 'Review', detail: 'beside the OC Hypercar' },
    { title: 'Repair', detail: 'one round' },
  ],
}
const WT = '/home/user/Claude/.claude/worktrees/vespera/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad'
const COMMON = `
## Where you work

- Your worktree: \`${WT}\` (branch \`claude/prize-cars-2026-12-21\`). It was cut from \`claude/getout-doors-2026-12-21\`, the branch with the new opening-door system (\`src/preview/car-doors.ts\`, \`src/game/CabinStep.ts\`, \`src/ultra/door-pose.ts\`, \`carDoorKind\` in \`src/ultra/atelier.ts\`), which another agent is still polishing (camera path and timing of the step out). At the start and before you finish, \`git merge claude/getout-doors-2026-12-21\` to take its latest; where both changed a line, its camera and timing win and your Vespera parts stay.
- Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: read other pictures from \`${MAIN}\`. New pictures go in \`control/gfx/prize-cars-2026-12-21/build1/\`.
- An earlier stage of this job may already be on the branch: run \`git log --oneline claude/getout-doors-2026-12-21..HEAD\` and \`git status --short\` first and build on what is there.
- Other jobs in flight on their own branches: HD menu cars (\`claude/menu-cars-hd-2026-12-21\`: the menu's car pictures and their cache), faster cars (\`claude/speed-2026-12-21\`: \`cars.ts\` figures and physics), the Founder Edition's fire and emblem (the OC Hypercar's cockpit). Stay out of their files where you can; touch shared files with thin hooks and say each one.
- Commit on your branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/vespera/\` only.
- Take turns on the machine (4 cores, fifteen jobs, software rendering). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots: \`${S}/bin/slot <command...>\`. One command per call; never hold a slot while idle; start long ones in the background and wait for the notice. Builds: \`npm run build\`, then the two walking-page builds (\`npx vite build --config src/onfoot/vite.config.ts\`, \`npx vite build --config src/onfoot/vite.sportsbar.config.ts\`; a main build wipes them). Disk is short: delete your own leftovers.
- The brief binds: \`owner-refs/briefs/prize-cars-2026-12-21.md\` (Build 1, the OC Vespera column of the cockpit table, "Rules that bind this work", "Proof"), with the measurements in \`${MAIN}/control/gfx/prize-cars-2026-12-21/findings.md\`. Read \`PROJECT_OC_STYLE_GUIDE.md\` before visual work. \`CLAUDE.md\` binds: never power (the body's speed, acceleration, grip and collision box equal its donor's exactly), our own designs (no car maker's shape, dash, gauge face or badge), one drive with no loading screens.
- Never invent a result. Never loosen a check: where one names an old truth, change it to the new one and list it.
- Your final message: at most 25 short lines (what is built, each test in one line with its exact result, what is left, the pictures to look at first with full paths). The long version goes in \`PROJECT_OC_PROGRESS.md\` (Pacific time).
`
const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    body: { type: 'number', description: '1-10 beside the OC Hypercar' }, cockpit: { type: 'number', description: '1-10' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'body', 'cockpit', 'findings', 'summary'],
}

phase('Body')
const body = await agent(`You bring a prize car of the phone game "OC Ultra" up to the standard of its paid cars. The owner's words: "make the new cars that ar [unlocked] through chests etc. are fully rendered for maximum graphics as well too". The car is the OC Vespera, a body a player earns and fits on the Tempesta. Today it has 35 thousand triangles, no mirrors, nothing behind the wheels, box seats and flat lamps; the paid cars have about 150 thousand and are finished everywhere you look.
${COMMON}
Build items 1 to 4 and 6 of the brief's Build 1: the OC Vespera's body to the paid cars' standard at \`high\` and inside the phone budget at \`phone\` (study the OC Hypercar's and the Rovente's builders for what "standard" means: surfacing, panel gaps, lamps with depth, brakes behind the wheels, glass, clearcoat); its own butterfly doors as real leaves of its own body in the door system (clearance checked like the others); parked lamps dark for every car on the walking pages; the Tempesta's light strips; and no frame looking straight down when getting out (the doors branch's job: check it holds with this body). Work like a car modeller: turntable sheets from eight angles plus low three-quarter close-ups, beside the OC Hypercar at the same angles; LOOK at them (Read tool) and go round until the Vespera could sit beside it in a showroom. Then the checks the findings list ("Checks a builder should add"), the same-drive trace with and without the body (never power), the budgets at each level, \`tests/getout-doors.mjs --vespera\`. Log, commit.`, { label: 'build: the Vespera body and doors', model: 'opus', phase: 'Body' })

phase('Cockpit')
const cockpit = await agent(`You build a car's cockpit for the phone game "OC Ultra", which is played from the driver's seat: this is what a player of this car looks at most. The owner's words: "give [the] new cars a unique cockpit as well too - whether ultra super simplistic, or one has ambient lighting, one looks old school with widgets and buttons". This car, the OC Vespera, gets the old-school one: "a gentleman's racer from another age". Its body is finished on this branch; that report:
---
${body}
---
${COMMON}
Build the OC Vespera's cockpit exactly as the brief's table and the points under it describe: a thin wood-rim wheel with three drilled metal spokes and a horn button; round cream dials with real moving needles (speed and revs big; fuel, oil and heat small) that show the game's real values; a row of toggle switches that click over for lights and wipers; turned metal knobs; a radio with a tuning needle that moves with the station; a gated shifter; walnut, oxblood leather, chrome; warm bulbs behind the dials at night; needles that sweep at start-up. Its own file beside \`src/preview/cockpit.ts\`, reached through one table of body and cockpit, so the six cars' cockpits never change (prove it: their frames identical before and after). Everything today's cockpits do still works in it: mirrors, warnings, the arms on the wheel at the right grip points, the sun shade, Retro, reduced motion, left and right turns, upright and sideways. The outside matches: through the glass from the chase camera you see this cockpit's low version. Phone cost no higher than the Tempesta's cockpit it replaces; say the numbers. Shoot it by day, at dusk and at night, at speed with the needles up, upright and sideways at phone size; LOOK and go round until it is a place you want to sit. Log, commit.`, { label: 'build: the old-school cockpit', model: 'opus', phase: 'Cockpit' })

phase('Pictures and reveal')
const pics = await agent(`You finish a prize car's presentation in the phone game "OC Ultra": wherever the game shows a picture of a car, it shows the body the player has fitted, and opening a case shows the car that was won. The OC Vespera's body and cockpit are finished on this branch; the cockpit's report:
---
${cockpit}
---
${COMMON}
Build item 5 of the brief's Build 1. Today, with the Vespera fitted, the garage card and the menu's car pictures still show the stock Tempesta, and the case-opening reveal shows no car at all, the Tempesta included (\`src/ui/Rewards.tsx\`). Make the garage card, the menu and every other car picture show the fitted body, and make the case reveal a moment: the car that was won, turning under light, with its name, for the Tempesta and for anything that changes a car's look. The HD menu cars job is rebuilding the menu's car pictures on \`claude/menu-cars-hd-2026-12-21\` (read its files with \`git show\`): build your part so it fits that pipeline (it already keys pictures by the fitted body) and merges cleanly, with thin hooks. Reduced motion gets a still. No loading screen and no stall when the reveal starts (build and warm what it needs beforehand). Then the proof pictures the brief lists (garage card, menu, case reveal with a prize body fitted; the Park, Get out, Drive on strip with the Vespera at both venues), the \`store\`, \`economy\` and \`cast\` regression groups, \`tests/ultra-rewards.mjs\`, \`tests/transitions.mjs\`. LOOK at every picture. Log, commit.`, { label: 'build: fitted body in every picture, the case reveal', model: 'opus', phase: 'Pictures and reveal' })

phase('Review')
const review = await agent(`You review a prize car of the phone game "OC Ultra", the OC Vespera, as the owner would on an iPhone: its body (asked to be "fully rendered for maximum graphics"), its old-school cockpit (asked to be unique), its pictures and the case reveal. Assume the builders' reports flatter the work.
${COMMON}
Change no file (your own scripts go in \`${S}/vespera/review/\`); at most two browser runs, through the slot tool.

The last builder's report:
---
${pics}
---

Do: (1) LOOK (Read tool) at every picture in \`control/gfx/prize-cars-2026-12-21/build1/\`: beside the OC Hypercar, is the Vespera's body as finished from every angle (gaps, lamps, wheels and brakes, glass, underside, the doors open)? Is the cockpit beautiful, readable at phone size upright and sideways, and clearly its own? Any real maker's shape, dial face or badge? Anything floating, cut, flat or unlit? (2) Truth: the needles and the radio show real values; the six other cockpits are unchanged; the same-drive traces prove no power. (3) The reveal and the pictures in every state (not owned, owned, fitted, reduced motion). (4) \`git diff claude/getout-doors-2026-12-21...HEAD\`: budgets at each level, work done every frame, memory, how it merges with the HD menu and speed branches, loosened checks (quote them). 'must' = the owner would send it back, or it is broken.`, { label: 'review: the Vespera, fresh eyes', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { body, cockpit, pics, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { body, cockpit, pics, review, repair: null }
phase('Repair')
const repair = await agent(`You repair a prize car of the phone game "OC Ultra", the OC Vespera, after a fresh-eyes review (body ${review.body}/10, cockpit ${review.cockpit}/10). One round only.
${COMMON}
The last builder's report:
---
${pics}
---
The review: ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (or prove one wrong with a picture or a number). Run every proof again through the slot tool, reshoot what changed and LOOK at it. Merge \`claude/getout-doors-2026-12-21\` once more. Log, commit. Final message: each finding fixed or answered in one line, each test with its exact result, the six pictures to look at first, what is left.`, { label: 'repair: the Vespera', model: 'opus', phase: 'Repair' })
return { body, cockpit, pics, review, repair }
