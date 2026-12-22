export const meta = {
  name: 'menu-cars-hd',
  description: 'Cars look HD on the main menu while moving between them: sharp stills kept as encoded pictures, shipped defaults, neighbours made first, no jump to the live car, the full model in the menu; one reviewer; one repair',
  phases: [
    { title: 'Build', detail: 'measure, then change the stills and the stage' },
    { title: 'Review', detail: 'frames, memory, code' },
    { title: 'Repair', detail: 'one round' },
  ],
}

const WT = '/home/user/Claude/.claude/worktrees/hdcars/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad/hdcars'

const COMMON = `
## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

## Where you work

- Your worktree: \`${WT}\` (branch \`claude/menu-cars-hd-2026-12-21\`, from \`claude/pursuit-one\`). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: read pictures under \`control/\` and \`owner-refs/images/\` from \`${MAIN}\`. New pictures go in \`control/ui/menu-cars-hd-2026-12-21/\` in the worktree.
- Commit on that branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/\` only (other jobs share the scratchpad).
- The machine is shared and overloaded (4 cores, software rendering, many jobs): one browser at a time, close it, stop only processes you started, by PID; re-run a single failing timing check before believing it. Disk is short: delete your own large leftovers.
- Read first: \`owner-refs/briefs/menu-cars-hd-2026-12-21.md\` (the owner's words, what happens today, what to build, the proof: it binds); \`CLAUDE.md\` ("Rules that always apply"); the 2026-12-21 "menu car pictures that sometimes don't show" entry in \`PROJECT_OC_PROGRESS.md\` (why iPhone Safari blanked the cards, and the checks that guard it: do not bring that back); in the code: \`src/game/Game.ts\` (\`showroomStill\`, \`renderStills\`, \`keepStill\`, \`showroomStillUrl\`, \`founderStillUrl\`, \`seedStage\`, \`revealQuality\`, \`stageShow\`), \`src/ui/App.tsx\` (\`ShowroomStill\`, \`Showroom\`, the home strip, the garage carousel), \`src/ui/styles.css\` for the cards.
- A look and a sharpness job only: no change to physics, prices, unlocks, rules, or the menu's layout (the menus are rebuilt in a new look right after this; your work is the picture pipeline it will reuse, so keep it behind small, clear functions).
- Never invent a result. Never loosen an existing check.
`

const BUILD = `You make the cars look HD on the main menu of the phone game "OC Ultra", also while the player swipes from car to car.
${COMMON}
## Do it in this order

1. **Measure today** on an iPhone-sized page (393 x 852, deviceScaleFactor 3): film a swipe through all the cars in the garage and on the home strip frame by frame; the sharpness of the moving card against the settled live car (edge energy over the car's box); blank or soft frames; canvas memory during the swipe (sum of width x height x 4 over live canvases). Keep these numbers and the "before" frames.
2. **Build** what the brief's "What to build" lists (1 to 6). Choose the encoded format by size and by what iPhone Safari decodes fast; decode before swapping in (\`img.decode()\`). Pictures shipped with the game are rendered by the game's own stage with a small script you leave in \`tools/\`, one per car in its default paint, about 50 KB each, and their total added to the single file is stated. Free every canvas you no longer need at once.
3. **Measure again**, same way. The brief's "Proof" says what must hold.
4. **Tests**: add \`tests/menu-cars-hd.mjs\` for the proof. Run: \`npx tsc --noEmit -p .\`, \`npm run build\`, \`GAME_HTML=$PWD/dist/top-speed-ultra.html node tests/regression.mjs\` for the garage, menu and phone checks that mention cars, stills, cards or the carousel (find them by name; use \`--only=\` and \`--check=\`), and \`tests/phone-budget.mjs\`.
5. **Pictures** in \`control/ui/menu-cars-hd-2026-12-21/\`: the home strip, the garage settled, and the garage mid-swipe, before and after, at full phone resolution. LOOK at them (Read tool): crop in on the moving car; it must look like the same photograph as the settled one.

## When you finish

Append a dated entry (Pacific time: \`TZ=America/Los_Angeles date\`) to \`PROJECT_OC_PROGRESS.md\` with the before and after numbers, the tests' exact results and what is not done. Commit. Your final message: before and after numbers, test results word for word, the size added to the build, what is not as the brief says and why, the pictures to look at first.`

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'findings', 'summary'],
}

phase('Build')
const build = await agent(BUILD, { label: 'build: HD menu cars', model: 'opus', phase: 'Build' })
phase('Review')
const review = await agent(`You review a change that makes the cars look HD on the main menu of the phone game "OC Ultra" while the player moves between them. The owner has twice complained about these cards on his iPhone (cars that didn't show, cars that look soft). Assume the builder's report flatters the work.
${COMMON}
Change no file; no browser unless one frame is missing.

The builder's report:
---
${build}
---

Check: (1) every picture, cropped in on the moving car: the same sharpness, angle, light and colour as the settled car? any soft edge, halo, band, wrong paint? (2) \`git diff claude/pursuit-one...HEAD\`: canvas memory really lower; no path that can leave a card blank (a failed encode, a failed decode, a lost WebGL context, a refused canvas, a repaint while a still is being made, leaving the page mid-render); pictures freed (object URLs revoked, maps bounded); the fitted body and the Founder Edition and the standard edition show their own pictures; the shipped defaults are used only for the default paint; the queue never blocks the live stage or a drive; (3) the full model in the menu: what happens on a phone that can't hold it; does leaving the menu free it before the drive starts; (4) the numbers: measured the same way before and after? (5) tests: can each fail; any existing check loosened (quote it)?

Return findings with exact fixes.`, { label: 'review: HD menu cars', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { build, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { build, review, repair: null }
phase('Repair')
const repair = await agent(`You repair the change that makes the cars look HD on the main menu of the phone game "OC Ultra", after a review. One round only.
${COMMON}
The builder's report:
---
${build}
---
The review: ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (or prove one wrong). Add a check for anything that was wrong. Re-measure and reshoot what changed, and LOOK at it. Run the same tests again. Update the entry in \`PROJECT_OC_PROGRESS.md\`. Commit. Your final message: each finding fixed or answered, test results word for word, the final numbers, what is left.`, { label: 'repair: HD menu cars', model: 'opus', phase: 'Repair' })
return { build, review, repair }
