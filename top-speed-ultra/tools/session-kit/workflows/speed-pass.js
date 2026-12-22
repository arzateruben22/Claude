export const meta = {
  name: 'speed-pass',
  description: 'Harder acceleration and higher top speeds for every car, with police, streaming, stability, the two-tune rule and every quoted figure moving with them; one tuner, one adversarial reviewer who drives it, one repair',
  phases: [
    { title: 'Tune', detail: 'measure, tune the physics, make it feel fast, rebalance Pursuit' },
    { title: 'Review', detail: 'measure again, try to break it' },
    { title: 'Repair', detail: 'one round' },
  ],
}

const WT = '/home/user/Claude/.claude/worktrees/speed/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad/speed'

const COMMON = `
## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

## Where you work

- Your worktree: \`${WT}\` (branch \`claude/speed-2026-12-21\`, from \`claude/pursuit-one\`). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: read pictures and records under \`control/\` from \`${MAIN}\`. New tables and pictures go in \`control/dynamics-2026-12-21/\` in the worktree.
- Commit on that branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/\` only (other jobs share the scratchpad).
- The machine is shared and overloaded (4 cores, ten other jobs): almost all of this can be measured in Node without a browser (\`tests/dynamics.mjs\`, \`tests/max-heat.mjs\`, \`tests/max-heat-bench.mjs\`). Open a browser late and seldom, one at a time; stop only processes you started, by PID. Disk is short (about 3 GB free).
- Read first: \`owner-refs/briefs/speed-2026-12-21.md\` (the owner's words, the targets, what moves with them, the proof: it binds); \`PROJECT_OC_DYNAMICS.md\` (the model, how it is measured, its invariants); \`PROJECT_OC_MONETIZATION.md\` rule 3a (two tunes); \`CLAUDE.md\` ("Rules that always apply"); \`src/game/cars.ts\`, \`src/game/vehicle/Physics.ts\`, \`src/game/vehicle/PlayerCar.ts\`; in \`src/game/Game.ts\` the camera (field of view, shake, settle), Pursuit's police and speed floors, traffic spawning, Auto-drive; \`src/game/world/\` (tile streaming); the log entries of 2026-12-20 and 21 in \`PROJECT_OC_PROGRESS.md\` about high-speed physics and Heat 5.
- Other branches in flight touch some of the same files (car doors in \`PlayerCar.ts\`, Founder Fire in \`PlayerCar.ts\` and \`Game.ts\`, Cops and Robbers in \`Game.ts\`): keep your changes in small, clear places.
- Never invent a result. Never loosen a check: where one names an old figure, change it to the new truth and list it.
`

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    feel: { type: 'number', description: '1-10: would the owner say "now THAT is fast" without losing control' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'feel', 'findings', 'summary'],
}

phase('Tune')
const tune = await agent(`You are the vehicle dynamics lead of the phone game "OC Ultra". The owner drove it on his iPhone and said: "I feel like physics need to be faster when accelerating and make a higher speed limit".
${COMMON}
## Do it in this order

1. **Before:** the brief's measurements for every car and tune with the existing harness (extend it for 60-150, 100-200, 200-0 and pedal response), and the Pursuit bench at every heat. Save the tables.
2. **Tune** to the brief's targets with the model as it is: power, torque curve, gearing, shift time, tyre and traction limits, drag, downforce, brakes. Keep the numbers physical and coherent (the horsepower on a card is the horsepower that makes the pull). Respect the invariants in \`PROJECT_OC_DYNAMICS.md\`. Check every handling setting (0.15, 0.5, 0.9), not only the default.
3. **Feel:** the response and sensation the brief lists, small and well timed; reduced motion; nothing louder.
4. **What moves with it:** Pursuit's police, traffic look-ahead and near-miss rules, tile streaming at 400 mph, Anaheim's turns, the earnings cap, every quoted figure (search the code, the store, Rewards, documents and tests for each old number).
5. **After:** the same measurements, side by side. The browser minute at top speed. The regression groups. The frames.

Append a dated entry (Pacific time: \`TZ=America/Los_Angeles date\`) to \`PROJECT_OC_PROGRESS.md\` and update \`PROJECT_OC_DYNAMICS.md\` with the new record. Commit. Your final message: the before and after table for every car (0-60, 60-150, 100-200, top, 100-0, 200-0), the Pursuit bench before and after, test results word for word, every expectation you changed, what is not as the brief says and why.`, { label: 'tune: faster cars', model: 'opus', phase: 'Tune' })

phase('Review')
const review = await agent(`You review a physics change to the phone game "OC Ultra": every car accelerates harder and goes faster. The owner asked for it, and he has complained before about cars that steer by themselves, a steering button that stops working at speed, Heat 5 being unplayable, and an engine that is too loud. Assume the tuner's report flatters the work and that something at high speed is broken.
${COMMON}
Change no file in the worktree (your own scripts go in \`${S}/review/\`).

The tuner's report:
---
${tune}
---

Measure again yourself, in Node: every car, every tune, every handling setting: the figures; lane changes with a thumb-like step and release at 100, 200, 300 and 400 mph; hands off for ten seconds at each; a lift and a brake in a bend; a tap of the brake at top speed; wheelspin and shifts from a stop; a wall and a traffic touch at speed; 60 against 120 steps a second. Check the two-tune rule on every number. Run the Pursuit bench at heats 1, 3 and 5. Read \`git diff claude/pursuit-one...HEAD\` for sensation effects that hide the road or ignore reduced motion, anything louder, streaming that can't keep up, quoted figures left behind (search for each old number yourself), loosened checks (quote them). Say what a player would feel, not only what the numbers say.`, { label: 'review: try to break it', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { tune, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { tune, review, repair: null }
phase('Repair')
const repair = await agent(`You repair the speed change to the phone game "OC Ultra" after a review. One round only.
${COMMON}
The tuner's report:
---
${tune}
---
The review (feel ${review.feel}/10): ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (or prove one wrong with a measurement). Turn each real failure into a check that fails before your fix. Measure everything again, run the same tests, update \`PROJECT_OC_PROGRESS.md\` and \`PROJECT_OC_DYNAMICS.md\`, commit. Your final message: each finding fixed or answered, the final table for every car, the Pursuit bench, test results word for word, what is left.`, { label: 'repair: faster cars', model: 'opus', phase: 'Repair' })
return { tune, review, repair }
