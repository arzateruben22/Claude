export const meta = {
  name: 'pursuit-drops',
  description: 'Pursuit drops: Autopilot (ten seconds of perfect self-driving down a line of gems) and the ultra-rare loop track (seamless ribbon up from the freeway, loop, corkscrew, flight, dive back), with earned gems capped in the wallet rules; one reviewer; one repair',
  phases: [
    { title: 'Gems and Autopilot', detail: 'the wallet rules, the pickup, the self-driving' },
    { title: 'Loop track', detail: 'the ribbon, the ride, the return' },
    { title: 'Review', detail: 'ride it, cheat it, look at it' },
    { title: 'Repair', detail: 'one round' },
  ],
}

const WT = '/home/user/Claude/.claude/worktrees/drops/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad/drops'

const COMMON = `
## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

## Where you work

- Your worktree: \`${WT}\` (branch \`claude/pursuit-drops-2026-12-21\`, from \`claude/pursuit-one\`). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never change anything outside \`top-speed-ultra/\` (\`../top-speed-oc/loop.html\` is there to read, not to edit). It is a sparse checkout: read pictures under \`control/\` and \`owner-refs/images/\` from \`${MAIN}\`. New pictures go in \`control/pursuit-drops-2026-12-21/\`.
- Commit on that branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/\` only (other jobs share the scratchpad).
- The machine is shared and badly overloaded (4 cores, a dozen jobs, software rendering): prove everything you can in Node; open a browser late and seldom, one at a time, close it, stop only processes you started, by PID. Disk is short (about 2.5 GB free): keep builds small and delete your own leftovers.
- Read first: \`owner-refs/briefs/pursuit-drops-2026-12-21.md\` (the owner's words, the design, the limits, the proof: it binds) and \`owner-refs/briefs/pursuit-crazier-2026-12-21.md\` (the crazier Pursuit being built on \`claude/pursuit-crazier-2026-12-21\`: read its new files with \`git show\` as they appear, use the same folder \`src/game/pursuit/\`, the same way of naming and one table of numbers, so the two merge cleanly); \`CLAUDE.md\` ("Rules that always apply", the gems and cases part above all); \`../top-speed-oc/loop.html\` (the Loop Lab: how its track, its upside-down travel and its camera work); in the game: \`src/game/pickups.ts\`, the Auto-drive in \`src/game/Game.ts\` and \`src/game/drivers.ts\`, \`pursuitTick\`, \`src/game/world/Path.ts\`, the cameras, \`src/ultra/rules.ts\`, \`wallet.ts\` and \`authority.ts\`, \`server/\`'s copy of the ledger rules (\`npm run store:sync\`, \`npm run store:check\`), \`tests/ultra-ledger.mjs\`, \`tests/transitions.mjs\`.
- Never invent a result. Never loosen a check: where one names an old truth, change it to the new one and list it.
`

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    autopilot: { type: 'number', description: '1-10' }, loop: { type: 'number', description: '1-10: would you tell a friend about it' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'autopilot', 'loop', 'findings', 'summary'],
}

phase('Gems and Autopilot')
const first = await agent(`You build the first of two new finds in Pursuit, in the phone game "OC Ultra": **Autopilot**, and the gems both finds pay.
${COMMON}
Build sections 1 and 3 of the brief. Start with the gems: the wallet's rules, the day's limit, the ledger entry, the server copy, the tests that try to cheat it. Then the pickup and the ten seconds: a path planner that looks far enough ahead to thread traffic at top speed (the game's Auto-drive is a careful lane follower: this must look like a genius at the wheel), the gem line laid along that path, leaning for a richer line, braking out, the soft hand-over. Then its look and sound from the seat and from behind. Run the brief's Autopilot and gem proofs. LOOK at your pictures (Read tool).

Log in \`PROJECT_OC_PROGRESS.md\` (Pacific time) with exact results, commit. Your final message: how the planner works in five lines, the proofs word for word, every changed expectation, what is not done and why, the pictures to look at first, and the hooks the loop track should use for its gems.`, { label: 'gems and Autopilot', model: 'opus', phase: 'Gems and Autopilot' })

phase('Loop track')
const loop = await agent(`You build the rarest thing in the phone game "OC Ultra": the **loop track**, an ultra-rare find at Heat 5. A golden ribbon peels up from the freeway; drive up it and you are on a crazy looping road over the neon city at 500 mph, collecting gems, until the last dive drops you back into the chase. Most players will see it once and talk about it.
${COMMON}
Autopilot and the gems are built on this branch; the report:
---
${first}
---
Build section 2 of the brief. Think in this order: the ride itself as a line in space (its length, its speed curve, its seven moments, drawn and measured in Node before any picture); how the car leaves its normal physics for the ribbon and comes back without a step in position, speed, angle or camera; how the track is built in slices on the way up and given back afterwards; what the player does (lines of gems across three lanes, boost pads, no failing); comfort; then the look: our own violet night, glowing rails, a tower of light, Orange County's neon below; the sound (wind, a rising tone, gems); Retro; reduced motion. Run the brief's proofs for the track and its rarity, and \`tests/transitions.mjs\` with the ride added. Shoot the frames and LOOK at every one (Read tool): go round until the loop, the corkscrew and the flight each make you grin at phone size. Log, commit.

Your final message: the ride second by second, cost (calls, triangles, memory before, during and after), the proofs word for word, what is not done and why, the ten pictures to look at first.`, { label: 'the loop track', model: 'opus', phase: 'Loop track' })

phase('Review')
const review = await agent(`You review two new finds in Pursuit for the phone game "OC Ultra": Autopilot (ten seconds of self-driving down a line of gems) and the ultra-rare loop track. Assume the builders' reports flatter the work.
${COMMON}
Change no file (your own scripts go in \`${S}/review/\`).

Autopilot and gems:
---
${first}
---
Loop track:
---
${loop}
---

Do: (1) cheat the gems in Node every way you can think of: two tabs, a changed clock, a replayed or edited message, quitting at the right moment, restarting, a reset profile, the day's edge in Pacific time and at the two clock changes a year; can a player reach the Tempesta earlier than a player's second week? (2) 300 Autopilot activations and 100 rides of your own with other seeds and the worst traffic: crash, block, jump, wrong lane, a stuck state, a ride that starts near a freeway's end or an exit? (3) every picture at phone size: does Autopilot look like a genius or like a bot; does the track look like a wonder or like a test scene; does anything look like a toy brand's track? would it make someone sick? (4) \`git diff claude/pursuit-one...HEAD\`: allocation, anything loaded mid-run, memory given back, how it merges with \`claude/pursuit-crazier-2026-12-21\`, loosened checks (quote them), words shown to players about gems that must be true.`, { label: 'review: cheat it, ride it, look at it', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { first, loop, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { first, loop, review, repair: null }
phase('Repair')
const repair = await agent(`You repair two new finds in Pursuit for the phone game "OC Ultra" after a review (Autopilot ${review.autopilot}/10, loop track ${review.loop}/10). One round only.
${COMMON}
The loop track's report:
---
${loop}
---
The review: ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (or prove one wrong). Every cheat that worked becomes a test. Run every proof again, reshoot what changed and LOOK at it. Update \`PROJECT_OC_PROGRESS.md\`, commit. Your final message: each finding fixed or answered, proofs word for word, the ten pictures to look at first, what is left, how to merge with the crazier Pursuit branch.`, { label: 'repair: drops', model: 'opus', phase: 'Repair' })
return { first, loop, review, repair }
