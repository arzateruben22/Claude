export const meta = {
  name: 'schefller-build',
  description: 'The Schefller, built from its plan: the building outside with the R sign and ballpark, then the lobby, lift, stairs and four hallway floors with the cat, then the rooftop deck (pool, jacuzzi, screen) and its key; one fresh-eyes review; one repair',
  phases: [
    { title: 'Outside', detail: 'shell in both scenes, R sign, ballpark' },
    { title: 'Inside', detail: 'lobby, lift, stairs, floors 2 to 5, the cat' },
    { title: 'Roof and key', detail: 'deck, water, seats, screen, the Rooftop Key' },
    { title: 'Review', detail: 'walk it, compare with the owner\'s pictures' },
    { title: 'Repair', detail: 'one round' },
  ],
}
const WT = '/home/user/Claude/.claude/worktrees/schefller/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad'
const COMMON = `
## Where you work

- Your worktree: \`${WT}\` (branch \`claude/schefller-2026-12-21\`, from \`claude/pursuit-one\`). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: read the owner's pictures and other \`control/\` pictures from \`${MAIN}\` (\`owner-refs/images/schefller-2026-12-21/\`, \`owner-refs/images/schefller-rooftop-2026-12-21/\`). New pictures go in \`control/onfoot/schefller-2026-12-21/\`.
- An earlier stage of this job may already be on the branch: run \`git log --oneline claude/pursuit-one..HEAD\` and \`git status --short\` first, read the newest Schefller entries in \`PROJECT_OC_PROGRESS.md\`, and build on what is there.
- Other jobs are changing shared files right now on their own branches: the neon city (\`src/game/anaheim/\` kit files: KitRules, Crowd, Trees, Crosswalks), the chat boxes (the walking pages' CSS, \`hud.ts\`, \`speech.ts\`), the crowd (\`crowd.ts\`, \`blocky/\`, \`guests/\`), the car doors (\`src/onfoot/main.ts\` and \`lot57/lot.ts\` door hooks). Put everything new in the plan's own new files (\`src/onfoot/schefller/...\`, \`src/game/anaheim/Schefller.ts\`, \`RSign.ts\`, \`Ballpark.ts\`) and touch shared files with thin hooks only; say every shared file you touched.
- Commit on your branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/schefller/\` only.
- Take turns on the machine (4 cores, fifteen jobs, software rendering). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots: \`${S}/bin/slot <command...>\`. One command per call; never hold a slot while idle; start long ones in the background and wait for the notice. Prove what you can in Node; open a browser late and seldom. Builds: \`npm run build\`, then \`npx vite build --config src/onfoot/vite.config.ts\` and \`npx vite build --config src/onfoot/vite.sportsbar.config.ts\` (a main build wipes the \`dist\` subfolders). Disk is short: delete your own leftovers.
- The briefs bind: \`owner-refs/briefs/schefller-interior-rooftop-2026-12-21.md\` (its "Build plan", sections 1 to 12, with positions, budgets, files and each phase's proof) and \`owner-refs/briefs/schefller-exterior-2026-12-21.md\`. The owner answered its open questions "Yes to all" (own building across Orangewood; wade and sit now, swim later; the building's cat now; the Rooftop Key as written, 300 gems included). \`CLAUDE.md\` binds: one drive with no loading screen, fade or blackout; our own brands (no real team, league or broadcast); the gems and cases paragraph; nothing on offer before it exists.
- Never invent a result. Never loosen a check: where one names an old truth, change it to the new one and list it.
- Your final message: at most 25 short lines (what is built, each test in one line with its exact result, what is left, the pictures to look at first with full paths). The long version goes in \`PROJECT_OC_PROGRESS.md\` (Pacific time).
`
const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    score: { type: 'number', description: '1-10: would the owner say wow' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'score', 'findings', 'summary'],
}

phase('Outside')
const outside = await agent(`You build the outside of The Schefller for the phone game "OC Ultra": the owner's own five-storey apartment block across Orangewood from Diamond Boulevard, with the big ringed R sign and the ballpark behind it. The owner sent design images and said: "This will be the new outside building layout ... a future place to stay at"; "Incorporate this big sign to the side of the building"; "Make that the new sign but make it closer to the stadium and taller and also be working on the stadium in the background to be displayed like that".
${COMMON}
Build phase 1 of the plan's section 12 ("Outside") with everything the exterior brief asks: the building's shell in both scenes (the drive and the walking page) from one shared plan, to the owner's images; the R sign, version 2, taller and nearer the ballpark, lit at night; the ballpark as a real backdrop. Doors shut for now, the lobby's glass front in place, the grey stair bay where the plan puts it. LOOK at the owner's images (Read tool) before modelling and at your own frames after: shoot from the Diamond Boulevard lawn, from Orangewood driving past, and from the freeway, day and night, at 390x844 and 1280x720, Retro and Ultra, and go round until it is recognisably the building in the images. Then the phase's tests and budgets. Log, commit.`, { label: 'build: the outside, sign, ballpark', phase: 'Outside' })

phase('Inside')
const inside = await agent(`You build the inside of The Schefller for the phone game "OC Ultra": the owner asked to "go full overdrive with the Scheffler apartment and make their be hallways to navigate within the inside as well too and it has 5 floors". The outside is built on this branch; its report:
---
${outside}
---
${COMMON}
Build phase 2 of the plan's section 12 ("Inside, free"): walking in through the sliding doors from the street with no cut, the lobby (concierge, mail wall, sofas), the lift and both stairs, floors 2 to 5 as colour-coded hallways (red, yellow, blue, teal) with their big numerals and sixteen numbered doors, the window bench, and the building's cat (plan section 8) at one of its spots each visit, which you can pet. This is the game's first place with more than one level: design the levels (plan sections 4 and 11) so walking, the camera, the crowd view, the minimap and the car's "Drive" hand-off all stay right on every floor, and so a later roof just adds a level. Riding the lift must be a continuous ride (doors, a moving cab, the floor indicator), never a fade. Make the hallways feel like a real, cared-for building worth exploring, not empty boxes: light, art, door numbers, sounds, a view from each window. Then \`tests/schefller.mjs\` (the plan's journeys under the no-blackout rules), the state budgets, and frames of the lobby, the lift and each floor colour; LOOK at them. Log, commit.`, { label: 'build: lobby, lift, stairs, floors, cat', model: 'opus', phase: 'Inside' })

phase('Roof and key')
const roof = await agent(`You build the rooftop deck of The Schefller for the phone game "OC Ultra", and the key that opens it. The owner sent three reference images and said: "one rooftop deck that'll have a big pool and jacuzzi area ... this will be an unlock able play area as well too through chest rolls ... you'll find something interesting or unique that'll separate this from the other places". The outside and the inside are built on this branch; the inside's report:
---
${inside}
---
${COMMON}
Build phase 3 of the plan's section 12 ("Roof and key"): the deck to the plan's layout and the owner's three images (LOOK at them first: \`${MAIN}/owner-refs/images/schefller-rooftop-2026-12-21/\`): the lap pool with its steps and sun shelf, the jacuzzi, daybeds, loungers, cabana, pergola bar, lawn, the big screen (our own simulated match: no real team, league or broadcast), the gym you look into, the Overlook; water you can wade into and sit in (plan section 6: no swimming yet); one water material that looks great by day, at sunset and at night. Then the Rooftop Key exactly as the plan's section 9 and \`CLAUDE.md\` put it: a Rare case item with the odds, guarantee arithmetic and disclosure shown before every case purchase and open; the fixed routes (12,000 cash, 100 Style Credits, 300 gems, or with the apartment later); the glass door at the top of the stairs and the lift's R button that explain how to get it; the key in the pool of items only now that the deck exists; the server's copy of the rules in step (\`npm run store:sync\`, \`npm run store:check\`); \`tests/rooftop-key.mjs\` (odds sum, the key's guarantee, the Tempesta's 3% and its counter unchanged, no route that gives the key twice or pays anything back). Then the roof's budgets and memory, lobby to roof by lift within 9 s, and frames from the plan's three camera positions beside the owner's images; LOOK at them and go round until the day view and the sunset views are close to the references. Log, commit.`, { label: 'build: the rooftop deck and its key', model: 'opus', phase: 'Roof and key' })

phase('Review')
const review = await agent(`You review The Schefller in the phone game "OC Ultra" as its owner would on an iPhone: a five-storey apartment block with hallways, a lift, a cat, and a rooftop deck with a pool that a key unlocks. The owner asked for "full overdrive". Assume the builders' reports flatter the work.
${COMMON}
Change no file (your own scripts go in \`${S}/schefller/review/\`); at most two browser runs, through the slot tool.

The roof builder's report:
---
${roof}
---

Do: (1) LOOK (Read tool) at every frame in \`control/onfoot/schefller-2026-12-21/\` beside the owner's images: is it the building, the sign and the deck in the pictures; is any frame empty, flat, dark, broken or toy-like; does the water look like water? (2) The journeys in \`tests/schefller.mjs\`: street to lobby, lift to each floor, stairs, the roof with and without the key, back to the car and away: any cut, fade, held frame, fall through a floor, wrong level, camera in a wall, stuck state? (3) The key in Node: odds add up, the disclosure matches the arithmetic, the Tempesta untouched, nothing pays back, under-13 and Belgium routes as the plan says, no way in without it (walk, lift, stairs, a saved position, a second tab). (4) \`git diff claude/pursuit-one...HEAD\`: budgets at each state, anything allocated every frame, memory given back when you leave, every shared file touched and how it will merge, loosened checks (quote them), words shown to players that must be true. 'must' = the owner would send it back, or it is broken.`, { label: 'review: The Schefller, fresh eyes', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { outside, inside, roof, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { outside, inside, roof, review, repair: null }
phase('Repair')
const repair = await agent(`You repair The Schefller in the phone game "OC Ultra" after a fresh-eyes review (${review.score}/10). One round only.
${COMMON}
The roof builder's report:
---
${roof}
---
The review: ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (or prove one wrong with a picture or a number). Every way in without the key that worked becomes a test. Run every proof again through the slot tool, reshoot what changed and LOOK at it. Log, commit. Final message: each finding fixed or answered in one line, each test with its exact result, the six pictures to look at first, what is left (the apartment and the roof nights are later phases).`, { label: 'repair: The Schefller', model: 'opus', phase: 'Repair' })
return { outside, inside, roof, review, repair }
