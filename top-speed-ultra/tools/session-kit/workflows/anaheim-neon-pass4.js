export const meta = {
  name: 'anaheim-neon-pass4',
  description: 'Neon Anaheim pass 4 on the pass 3 branch: first the two eyesores (ghost people, balloon trees) as one mergeable commit; then soft wet-road reflections, wall-to-wall streets, day look; one reviewer; one repair',
  phases: [
    { title: 'Eyesores', detail: 'people and trees, one commit' },
    { title: 'Build', detail: 'wet road, wall to wall, day' },
    { title: 'Review', detail: 'pictures against the reference, budgets, tests' },
    { title: 'Repair', detail: 'one round' },
  ],
}

const WT = '/home/user/Claude/.claude/worktrees/neon3/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad/neon4'

const COMMON = `
## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

## Where you work

- The worktree \`${WT}\` (branch \`claude/anaheim-neon3-2026-12-21\`, head a35f880de or later: neon pass 3, repaired). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`.
- Commit on that branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/\` only (other jobs share the scratchpad; never overwrite or delete a file you did not create).
- The machine is shared and overloaded (4 cores, software rendering, about ten other jobs): think and write first, render late; one browser at a time; close it; stop only processes you started, by PID. A timing check that fails under load is re-run alone before you believe it. Disk is short: delete your own large leftovers.
- Read first: \`${MAIN}/owner-refs/briefs/anaheim-neon-pass4-2026-12-21.md\` (the owner's words, what pass 3 left, the four steps, the limits, the proof: it binds); \`owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md\` in the worktree (the budgets, the camera spots, where the two reference images are: LOOK at both references); \`control/gfx/anaheim-neon3/README.md\`; the code in \`src/game/anaheim/\` (\`Crowd.ts\`, \`Kit.ts\`, \`KitRules.ts\`, \`Blocks.ts\`, \`Neon.ts\`, \`Mirror.ts\`, \`StreetMesh.ts\`, \`CityFx.ts\`, \`District.ts\`); \`CLAUDE.md\` ("Rules that always apply").
- The picture script is \`control/gfx/anaheim-neon3/scripts/shoot.mjs\` (the same spots, desktop and phone). New pictures go in \`control/gfx/anaheim-neon4/\`.
- Never invent a result. Never loosen a check.
`

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    scores: { type: 'array', items: { type: 'object', properties: { spot: { type: 'string' }, pass3: { type: 'number' }, pass4: { type: 'number' } }, required: ['spot', 'pass3', 'pass4'] } },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'scores', 'findings', 'summary'],
}

phase('Eyesores')
const eyes = await agent(`You fix the two things that make the neon streets of the phone game "OC Ultra" look cheap: the people on the pavements glow like cyan ghosts, and the shade trees look like balloons on sticks.
${COMMON}
Do **step 1 of the brief only**. LOOK first at \`control/gfx/anaheim-neon3/final/final-plaza-night-rain-ultra.jpg\` (the figure at the right edge, the tree at the top right) and \`final-lincoln-night-ultra.jpg\` (the figures on the pavement, the trees). Write the new versions, then render: one person at 6 m and one tree at 6 m, by night in rain and by day, Ultra and Retro, beside pass 3's; then the plaza and Lincoln night frames, desktop and phone. Go round until a stranger would call them people and trees, looking at every picture yourself (Read tool). Then run: \`npx tsc --noEmit -p .\`, \`npm run build\`, \`node tests/anaheim-neon3.mjs\`, \`node tests/anaheim-neon2.mjs\`, \`tests/anaheim-budget.mjs\`, \`tests/anaheim-overlap-budget.mjs\`, \`GAME_HTML=$PWD/dist/top-speed-ultra.html node tests/regression.mjs --only=boot,venues\`, \`node tests/transitions.mjs dist/top-speed-ultra.html\`. Log it in \`PROJECT_OC_PROGRESS.md\` (Pacific time) with exact results. Make it ONE commit whose message starts "Neon pass 4, step 1:", because it is merged on its own.

Your final message: what changed, the cost before and after (calls, triangles, memory), test results word for word, the six pictures to look at first.`, { label: 'step 1: people and trees', model: 'opus', phase: 'Eyesores' })

phase('Build')
const build = await agent(`You make neon Anaheim in the phone game "OC Ultra" look like the owner's reference pictures. Two passes have not got there; he has said so in strong words. This is the pass that does.
${COMMON}
Step 1 of the brief (people and trees) is done on this branch; its report:
---
${eyes}
---
Do **steps 2, 3 and 4 of the brief**, in that order, a commit after each. Before you write code for step 2, put the two reference pictures and pass 3's Lincoln and plaza night frames side by side and write down, in ten lines, what the eye sees in the reference's road that ours lacks; then design to those ten lines. Shoot the brief's proof spots after each step and LOOK at every picture (Read tool) beside the reference; keep going round a step until its difference is obvious at phone size. Then run every test pass 3 ran (its README lists them) and say exactly what each printed.

Append to \`PROJECT_OC_PROGRESS.md\` (Pacific time), write \`control/gfx/anaheim-neon4/README.md\` with the before, after and reference sheets and the cost tables, commit. Your final message: what is built per step, cost per setting before and after, test results word for word, what is not done and why, the ten pictures to look at first.`, { label: 'steps 2 to 4', model: 'opus', phase: 'Build' })

phase('Review')
const review = await agent(`You judge pass 4 of neon Anaheim in the phone game "OC Ultra" as its owner would on his iPhone, with his two reference pictures in the other hand. He has rejected weak passes in strong words. Assume the builder's report flatters the work.
${COMMON}
Change no file. The builders' reports:
--- step 1 ---
${eyes}
--- steps 2 to 4 ---
${build}
---
LOOK at both references, then at every picture in \`control/gfx/anaheim-neon4/\` and the matching \`control/gfx/anaheim-neon3/final/\` ones. Score each spot for pass 3 and pass 4 (10 = the reference). Say, frame by frame, what still breaks the spell and the exact fix. Check \`git diff a35f880de...HEAD\` for budgets, allocation while driving, colliders or routes touched, real brands, loosened tests (quote them). 'must' = he would reject it or it is broken; 'should' = clearly better for modest work.`, { label: 'review: pictures and budgets', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { eyes, build, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { eyes, build, review, repair: null }
phase('Repair')
const repair = await agent(`You repair pass 4 of neon Anaheim in the phone game "OC Ultra" after a review. One round only: make the largest visible difference first.
${COMMON}
The review: ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' you can inside the budgets (say what you left and why). Reshoot and LOOK at every frame a fix touches. Run every test again. Update the README, \`PROJECT_OC_PROGRESS.md\`, commit. Your final message: each finding fixed or left and why, cost, test results word for word, the ten pictures to look at first.`, { label: 'repair', model: 'opus', phase: 'Repair' })
return { eyes, build, review, repair }
