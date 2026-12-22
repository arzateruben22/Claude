export const meta = {
  name: 'founder-fire-emblem',
  description: 'Build the Founder Edition\'s flames past 150 mph and its 1-of-1 chromatic steering wheel emblem in one worktree; one reviewer judges the pictures and the code; one repair',
  phases: [
    { title: 'Build', detail: 'the emblem, then the fire' },
    { title: 'Review', detail: 'pictures and code' },
    { title: 'Repair', detail: 'one round' },
  ],
}

const WT = '/home/user/Claude/.claude/worktrees/founder/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad/founder'

const COMMON = `
## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

## Where you work

- Your worktree: \`${WT}\` (branch \`claude/founder-fire-2026-12-21\`, from \`claude/pursuit-one\`). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` (the main checkout) or another worktree. Never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: the pictures under \`control/\` and \`owner-refs/images/\` are not in it; read them from \`${MAIN}/control/\` and \`${MAIN}/owner-refs/\`. New pictures go in \`control/gfx/founder-fire-2026-12-21/\` in the worktree (it is in the sparse set).
- Commit on that branch only, a checkpoint after each working stage. Do not push, do not open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/\` only (other jobs share the scratchpad; never overwrite or delete a file you did not create).
- The machine is shared and overloaded (4 cores, eight other jobs, software rendering): one browser at a time, close it, stop only processes you started, by PID. Work out the design and write the code first; open the browser late and seldom. Disk is short (about 3 GB free): delete your own large leftovers.
- Read first: \`owner-refs/briefs/founder-flames-emblem-2026-12-21.md\` (the owner's words and the whole design: it binds), \`CLAUDE.md\` ("Rules that always apply"), and in the code: \`src/game/founder.ts\`, \`src/preview/cockpit.ts\` (the hypercar's hub, around lines 340-356 and 875-882, and \`wheel-sport.ts\`), \`src/preview/car-shape.ts\`, \`src/game/vehicle/PlayerCar.ts\` (\`configure\`, \`update\`, \`updateCockpit\`, \`nozzleWorld\`, \`wake\`), \`src/game/Game.ts\` (\`hypercarEdition\`, \`wakeFounder\`, the frame loop, the mirrors), \`src/game/anaheim/CityFx.ts\` and \`src/game/world/Roads.ts\` (how additive glows are drawn within budget), the Retro look (\`src/game/settings.ts\` and the render passes), \`src/game/audio/\`.
- Never invent a result. If something is not done or a check fails, say so with the output. Never loosen an existing check.
`

const BUILD = `You are building two looks for the phone game "OC Ultra" that only the Founder Edition hypercar has: flames that follow the car past 150 mph, and a 1-of-1 chromatic emblem with an aura of mist in the centre of the steering wheel. The owner asked for "something hella crazy": it has to make someone say "what is THAT" and still be well made.
${COMMON}
## What you build (the brief has the full design)

1. **The emblem** (brief, part B): a new \`src/preview/founder-emblem.ts\`: a pure function from the founder's number to the design (ring code, symmetry, blades, colour pair), a decoder for the ring, the texture or geometry, the chromatic material and the mist; fitted on the Founder Edition's wheel only; the flat version on the garage's Founder card. With no number: the TEST pattern.
2. **Founder Fire** (brief, part A): a new \`src/game/vehicle/FounderFire.ts\` (or a better home if the code suggests one): the tyre ribbons that follow the path the car really drove, the exhaust jets, the arch tongues, the embers, the road glow, the driver's-seat version with the mirrors, the Retro version, reduced motion, the setting, the sound. Colour by speed: orange and gold at 150, magenta and violet by 200, ice blue and white past 250.
3. **Tests**: \`tests/founder-fire.mjs\` and \`tests/founder-emblem.mjs\` as the brief says. Run also: \`npx tsc --noEmit -p .\`; \`npm run build\`; the regression groups that touch the car, the cockpit, Settings and the garage (\`GAME_HTML=$PWD/dist/top-speed-ultra.html node tests/regression.mjs --only=boot,render,modes\` and any founder group; if a check fails, run it alone before believing it, and say whether it also fails on the base branch); \`tests/phone-budget.mjs\`; \`npm run store:check\` if you touch anything it reads.
4. **Pictures** as the brief lists, in \`control/gfx/founder-fire-2026-12-21/\`, plus one contact sheet \`sheet.jpg\`. For how to put the game at a speed and place in a test, see \`tests/regression.mjs\` and \`tools/trailer/capture.mjs\` (the seeded virtual clock makes a clean, repeatable frame).

LOOK at your pictures (Read tool) and go round until they are good; that is most of this job. Ask of each: is it fire (soft, layered, alive, brighter at the root, torn at the tips) or orange triangles? Does it hold the road and bend with the car, or hang in the air? Does the night picture glow without burning out to white? By day, is it still there? From the driver's seat, do you feel it without losing the road? Is the emblem a jewel you would stare at at a red light, readable at the size it has on a phone, and unlike any car maker's badge?

## When you finish

Append a dated entry (Pacific time: \`TZ=America/Los_Angeles date\`) to \`PROJECT_OC_PROGRESS.md\` with what you built, the exact test results and what is not done. Commit. Your final message: what works, the numbers (draw calls, triangles, milliseconds), test results word for word, what is not as the brief says and why, the five pictures to look at first.`

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    fire: { type: 'number', description: '1-10: would the owner say this is crazy good' },
    emblem: { type: 'number', description: '1-10' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'fire', 'emblem', 'findings', 'summary'],
}

phase('Build')
const build = await agent(BUILD, { label: 'build: emblem and fire', model: 'opus', phase: 'Build' })
phase('Review')
const review = await agent(`You are the reviewer of two looks built for the Founder Edition hypercar in the phone game "OC Ultra": flames that follow the car past 150 mph, and a 1-of-1 chromatic emblem with an aura of mist in the centre of the steering wheel. The owner asked for "something hella crazy" and has thrown out effects that looked cheap. Assume the builder's report flatters the work.
${COMMON}
Change no file. You may run node-only tests; open at most one browser for a frame the builder should have taken and did not.

The builder's report:
---
${build}
---

Check:
1. **Every picture** in \`control/gfx/founder-fire-2026-12-21/\` (Read tool), at the size a phone shows it. Fire: real or cheap? Does it follow the path, touch the road, light it? Is the colour change with speed clear? Does anything clip through the body, float, cut off at an edge, or pop? Day as well as night? The driver's seat: felt but never in the way? The emblem: a jewel or a sticker? Readable? Does the mist read as mist? Like any real car maker's badge?
2. **The code** (\`git diff claude/pursuit-one...HEAD\`): only the Founder Edition gets it; the thresholds; nothing changes physics, score or police; nothing allocated a frame; everything disposed when the car changes; the uniqueness proof (the ring really encodes the number and decodes back); no number made up; the setting; reduced motion; the photosensitivity limit; Retro.
3. **The budgets** in the brief against the numbers and the code.
4. **The tests**: can each fail? Any existing check loosened (quote it)?

Return findings with exact fixes. 'must' = the owner would reject it, or it is wrong; 'should' = it would look clearly better.`, { label: 'review: pictures and code', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { build, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
log(`Review: fire ${review.fire}/10, emblem ${review.emblem}/10, ${todo.length} findings to fix`)
if (review.verdict === 'ship' && !todo.length) return { build, review, repair: null }
phase('Repair')
const repair = await agent(`You are repairing the Founder Edition's flames and steering wheel emblem in the phone game "OC Ultra" after a review. One round only: make it count.
${COMMON}
The builder's report:
---
${build}
---
The review (fire ${review.fire}/10, emblem ${review.emblem}/10): ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (if you disagree with one, prove it instead). Add or extend a check for anything that was wrong. Reshoot every picture a change touches and LOOK at it. Run again: \`npx tsc --noEmit -p .\`, \`npm run build\`, both founder tests, the regression groups the builder ran, \`tests/phone-budget.mjs\`. Update the entry in \`PROJECT_OC_PROGRESS.md\` with exact results. Commit.

Your final message: each finding fixed or answered, test results word for word, the numbers, the five pictures to look at first, what is left.`, { label: 'repair', model: 'opus', phase: 'Repair' })
return { build, review, repair }
