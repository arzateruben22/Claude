export const meta = {
  name: 'doors-polish',
  description: 'Opening car doors, final polish: stepping out and back in never passes a dark frame, stays inside its own limits, every door variant is run; one fresh-eyes review; one fix',
  phases: [
    { title: 'Polish', detail: 'daylight in every frame, margins, all variants' },
    { title: 'Review', detail: 'fresh eyes on the frame sheets' },
    { title: 'Fix', detail: 'one round' },
  ],
}
const WT = '/home/user/Claude/.claude/worktrees/doors/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad'
const COMMON = `
## Where you work

- Your worktree: \`${WT}\` (branch \`claude/getout-doors-2026-12-21\`; it already has today's main line merged in, head b7f209344, plus four untracked \`merged-oc-hyper-*\` pictures from a check). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: read other pictures from \`${MAIN}\`.
- An earlier run of this job was cut short at about 8:10 PM PT; its commits and uncommitted files are in the worktree. Look at \`git log\`, \`git status --short\` and \`git diff\` first and continue from there.
- Commit on that branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch: \`${S}/doorsqc/\`. It holds \`A.html\` (today's game without the doors) and \`B.html\` (this branch as built at 7:14 PM PT), and \`hyper.log\` (the OC Hypercar run that failed its brightness checks).
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots: \`${S}/bin/slot <command...>\`. One command per call; never hold a slot while idle; start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- \`CLAUDE.md\` binds ("One drive, no loading screens": no fade, veil or blackout). Never invent a result. Never loosen a check: where a limit is wrong for an honest reason, say why and keep the stricter form that still tells good from bad.
- Your final message: at most 25 short lines. The long version goes in \`PROJECT_OC_PROGRESS.md\` (Pacific time).
`
const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    smoothness: { type: 'number', description: '1-10, as the owner on an iPhone' },
    doors: { type: 'number', description: '1-10' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'smoothness', 'doors', 'findings', 'summary'],
}

phase('Polish')
const polish = await agent(`You finish the opening car doors of the phone game "OC Ultra". The owner's words: "make sure the animations when getting out the car and parking is super smooth and butterfly doors work accordingly". A first build, a review (smoothness 5/10, doors 4/10) and one repair are on the branch.
${COMMON}
Read first: the newest doors entries in \`PROJECT_OC_PROGRESS.md\` ("Repair round"), the header of \`tests/getout-doors.mjs\`, \`src/game/CabinStep.ts\`, \`src/preview/car-doors.ts\`, \`src/onfoot/engine/car-door-walk.ts\`. LOOK (Read tool) at \`control/anim/getout-2026-12-21/after-rossini-scarlatta-lot57.jpg\` and \`after-rossini-gt-lot57.jpg\`: each is a sheet of the whole Park, Get out, steps, Drive on sequence.

What is still wrong:
1. **Dark frames in the middle of the step.** Get out and Drive on pass frames that are mostly the car's black ground shadow, black trim, the door's dark inside or bare asphalt (the test's "a frame went dark": mean 57 to 78 against floors 81 to 91, near-black share up to 0.46). Fix it by design, not by limits: where the eye is and what it looks at all the way through (towards the place you are going and the horizon, never down at the ground, never through the door card or the roof), how the door's inside and its opening are lit, the shadow under the car on both pages. It should read as: the door opens, you rise out and turn towards the place, with daylight in every frame; and the same in reverse.
2. **The picture's brightness jumps at the swap** between the driving scene and the walking page on Drive on at Diamond Boulevard (23 to 25 against a limit of 15). Find why the two scenes differ for the same view (exposure, fog, sky, ground colour, the car's paint) and match them at the swap.
3. **No margin.** Camera speed 3.52 to 3.58 m/s against 3.5; the step 1.813 s against 1.8. Retime so every limit has at least 5% to spare.
4. **Never run:** \`--third\`, \`--chase\`, \`--reduced\`, \`--kit\`, \`--vespera\`, \`--neighbour\`, and \`--car=oc-hyper\` (the OC Hypercar now has butterfly doors: \`carDoorKind\` in \`src/ultra/atelier.ts\`). Run each once at one venue and fix what they show.
5. **Script time at the swap** (limit 250 ms a tick) failed while the machine was at load 20 to 35. Measure it properly: \`tests/anaheim-park.mjs\` on \`${S}/doorsqc/A.html\` and on your build, back to back, twice, through the slot tool; give both sets of numbers. If the doors add real time at the swap (the cockpit's door group, the carried mirror, shaders compiling on first use), remove it by building and warming them before the step.

Then the proof, all through the slot tool: \`npx tsc --noEmit -p .\`; \`npm run build\` and the two walking-page builds (\`npx vite build --config src/onfoot/vite.config.ts\`, \`npx vite build --config src/onfoot/vite.sportsbar.config.ts\`: a main build wipes them); \`node tests/getout-doors.mjs --car=<car> --closeups\` for \`rossini-gt\`, \`rossini-scarlatta\` and \`oc-hyper\`; \`node tests/transitions.mjs dist/top-speed-ultra.html\`; \`node tests/anaheim-park.mjs dist/top-speed-ultra.html\` (its display-gap check is a known failure on this software renderer; its script-time check is not); \`GAME_HTML=$PWD/dist/top-speed-ultra.html node tests/regression.mjs --only=boot,venues,venues-trips\`. LOOK at every new sheet and go round until you would be proud to show it. Log, commit.

Final message: what you changed in five lines, each test with its exact result, anything still failing with its numbers, the four sheets to look at first (full paths).`, { label: 'polish: doors', model: 'opus', phase: 'Polish' })

phase('Review')
const review = await agent(`You judge the Park, Get out and Drive on animation and the opening doors of the phone game "OC Ultra" with fresh eyes, as the owner would on an iPhone. The owner asked for "super smooth" and for butterfly doors that "work accordingly". Assume the builder's report flatters the work.
${COMMON}
Change no file. At most one browser run, only for a frame that is missing.

The builder's report:
---
${polish}
---

LOOK (Read tool) at every \`after-*\` and newer sheet and close-up in \`control/anim/getout-2026-12-21/\`: frame by frame, is there any frame that is dark, empty, inside a surface, cut by a door or roof, looking at nothing, or a jump between neighbours? Does the door visibly open before you move and shut behind you? Do butterfly doors rise correctly on the Rovente and the OC Hypercar and clear the mirror and body? Does the swap between the two scenes show? Then read the test logs for anything failing or skipped, and \`git diff b7f209344...HEAD\` for a loosened check (quote it), work done every frame, and anything that could break Park or the one-drive rule. 'must' = the owner would send it back.`, { label: 'review: doors, fresh eyes', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { polish, review: null, fix: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { polish, review, fix: null }
phase('Fix')
const fix = await agent(`You fix the opening car doors of the phone game "OC Ultra" after a fresh-eyes review (smoothness ${review.smoothness}/10, doors ${review.doors}/10). One round only.
${COMMON}
The polish report:
---
${polish}
---
The review: ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and 'should' (or prove one wrong with a picture or a number). Run the same proof again through the slot tool, reshoot and LOOK at what changed. Log, commit. Final message: each finding fixed or answered in one line, each test with its exact result, the four sheets to look at first, what is left.`, { label: 'fix: doors', model: 'opus', phase: 'Fix' })
return { polish, review, fix }
