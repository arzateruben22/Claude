export const meta = {
  name: 'cops-robbers-build',
  description: 'Build Cops and Robbers (third mode) from the brief: Opus builds the driving round, then the on-foot stash; Fable reviews play and pictures; one Opus repair',
  phases: [
    { title: 'Driving round', detail: 'brief steps 1-6', model: 'opus' },
    { title: 'On-foot stash', detail: 'brief step 7, Diamond Boulevard', model: 'opus' },
    { title: 'First person: design', detail: 'numbers, controls, the launcher' },
    { title: 'First person: car', detail: 'launcher, paint, rules, one-tap start' },
    { title: 'First person: on foot', detail: 'the foot chase at Diamond Boulevard' },
    { title: 'Review', detail: 'rules, play-through and frames' },
    { title: 'Repair', detail: 'one repair round', model: 'opus' },
  ],
}
const WT = '/home/user/Claude/.claude/worktrees/tag/top-speed-ultra'
const COMMON = `You are working on Project OC in the git worktree ${WT} (local branch claude/cops-robbers-2026-12-21). Work ONLY inside that folder; never push; never touch other branches, worktrees or anything outside top-speed-ultra/. node_modules is a symlink (do not reinstall). Disk is very tight (under 4 GB free): write no large files, delete scratch output, keep only final proof frames. The machine is heavily loaded by other jobs: run at most ONE browser test at a time with long timeouts, prefer CPU-only unit tests while developing, and tell slow-machine timing failures apart from real ones (re-run a single failing check alone with --check='text').

The owner asked: "Also let's make the 3rd game - cops and robbers and make it super easy and fast paced and fun to play", then approved the plan: "Go with ur suggestion of all 3 and make it where you have to step off on foot as well too or have a bonus loot etc inside diamond boulevard".

THE BRIEF IS THE SPEC: read ${WT}/owner-refs/briefs/cops-and-robbers-2026-12-21.md fully first (including "Owner's answers and addition" at the end). Follow its rules, numbers, reuse list, corrections and test list. Rules that always apply: solo against the computer, and no on-screen text may say or imply online/multiplayer; one drive, no loading screen, fade or pause on the way in, between rounds or out; nothing sold, no car drives differently; rewards 40/20 credits once per round as the brief says; no real brands; pop-ups rare while driving (at most 3 notices a round); phone budgets (one extra car, at most 4 extra draw calls, no texture over 128 px). Never delete, skip or loosen an existing test. Commit as you go with messages ending:

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V`
phase('Driving round')
const drive = await agent(`${COMMON}

YOUR PART: the brief's build order steps 1-6 (the complete driving game: TagRules + unit tests; the bot as Cop; flee, swaps, re-entry; HUD, beacons, result card, AGAIN, rewards; the third menu card and the Anaheim activities entry, cash drop, mercy; regression group, transitions case, phone frames, one tuning pass). Do NOT build the on-foot stash (step 7); leave clean seams for it (the arena must already contain the Diamond Boulevard lot, and the Diamond Boulevard lot must be exempt from the venue-road handover rule).
Fun check before you finish: play three full rounds headless with scripted input (one as Robber that just drives away, one as Cop that chases, one idle) and report for each: final cash both sides, number of swaps, longest stretch with no event. A round with fewer than 2 swaps when both sides try, or more than 20 s with nothing happening, means tuning is off: fix the bot speeds/re-entry until it is lively but beatable (the idle player must lose; a player who drives well should win roughly half the time).
Proof to run and report with exact counts: npx tsc --noEmit -p . ; node --experimental-strip-types --no-warnings --test tests/cops-robbers.mjs ; npm run build ; GAME_HTML=$PWD/dist/top-speed-ultra.html node tests/regression.mjs --only=boot,cops-robbers,modes ; node tests/transitions.mjs dist/top-speed-ultra.html ; tests/street-chase.mjs and tests/anaheim-pursuit.mjs if they exist ; tests/phone-budget.mjs. Frames (deviceScaleFactor 2) to control/ui/cops-robbers-2026-12-21/: menu with three cards, Robber HUD, Cop HUD, HOT, last 15, result card, at 390x844 and 844x390. LOOK at your frames and fix clipping/overlap with the existing HUD.
Append a dated entry to PROJECT_OC_PROGRESS.md with exact results (never invent results). Return: what is built (files), every deviation from the brief and why, the three play-through results, exact test counts with any failing check's text, frame paths, what is not done.`, { label: 'build:driving-round', phase: 'Driving round', model: 'opus' })
phase('On-foot stash')
const foot = await agent(`## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

- Commit messages end with \`Co-Authored-By: Claude Code <noreply@anthropic.com>\` and the Claude-Session line below; no model name (this replaces the footer given further down).

${COMMON}

The driving round is built on this branch. Its builder reports:
---
${drive}
---
YOUR PART: the brief's section "The Diamond Boulevard stash (on foot)" (step 7). Read how parking, Get out, walking and Drive on work today (src/game/Game.ts localVenue/getOut, src/game/onfoot.ts, src/onfoot/lot57/, src/game/anaheim/LotSurface.ts, tests/anaheim-park.mjs) and reuse that flow exactly; add no loading screen, fade or pause. The round clock and tag state must keep running while the player is on foot (find how the walking page and the drive communicate and keep the state on the drive side). Keep the bot simple as the brief says. If the walking page cannot show the stash without breaking its memory or frame budgets, place the stash at the lot-side door so the walk is short, and say so.
Proof with exact counts: npx tsc --noEmit -p . ; unit tests ; npm run build plus the walking-page builds (npx vite build --config src/onfoot/vite.config.ts ; npx vite build --config src/onfoot/vite.sportsbar.config.ts) ; a headless round that parks, gets out, takes the stash, gets back in and finishes with +$500 and +15 s exactly once ; the Cop-at-the-entrance handover ; no stash when the player is Cop ; regression --only=cops-robbers,venues ; node tests/transitions.mjs dist/top-speed-ultra.html ; node tests/anaheim-park.mjs dist/top-speed-ultra.html (its raw display-gap assertion is a known failure on this software renderer; the 250 ms script-time limit must pass). Frames at 390x844: the stash chevron while driving, parked at the lot, on foot at the stash, back in the car with the bonus shown. Append exact results to PROJECT_OC_PROGRESS.md and commit. Return: what is built, deviations and why, exact test counts, frame paths, what is not done.`, { label: 'build:on-foot-stash', model: 'opus', phase: 'On-foot stash' })
const POV = '/home/user/Claude/top-speed-ultra/owner-refs/briefs/cops-robbers-pov-2026-12-21.md'
const HEAD = `## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

- Commit messages end with \`Co-Authored-By: Claude Code <noreply@anthropic.com>\` and the Claude-Session line below; no model name (this replaces the footer given further down).

## The newest direction wins

The owner has since asked: "Make cops and robbers a pov type of video game pursuit with ultra seamless menu and pov navigation. It's a simple shooter game but the gun isn't actually a gun and keeps this within a non restricted type of game." The brief for that is \`${POV}\`: read it fully; where it disagrees with anything below, it wins.

${COMMON}
`
phase('First person: design')
const design = await agent(`${HEAD}
The driving round and the on-foot stash are built on this branch. The stash builder reports:
---
${foot}
---
YOUR PART: turn the new brief into an exact build plan; write no game code. Read what is built (\`src/game/copsRobbers.ts\`, \`anaheim/TagBot.ts\`, the tag block in \`Game.ts\`, \`src/ui/TagHud.tsx\`), the cockpit and arms, the walking page (\`src/onfoot/main.ts\`, \`lot57/\`, \`walkgrid\`), and the touch controls. Decide with numbers: splash flight, reach, reload, aim cone and lead; what counts as a hit on a car and on a person; how the bag pops and who can grab it; how the existing touch-to-steal fits (keep it if it is still fun beside splashing, drop it if it confuses); the computer driver's aim and its on-foot body and route; both control layouts with sizes and thumb reach at 390x844 and 844x390; the one-tap start; the three teaching lines; the launcher's shape, described so nobody could take it for a gun, with a rendered sketch in \`control/ui/cops-robbers-2026-12-21/pov/\`. Name files, hooks, budgets, tests and build order. Write it as a "Build plan" section at the end of a copy of the new brief in \`owner-refs/briefs/\` on this branch and commit. Return the plan's key numbers and order in at most 40 lines.`, { label: 'design:first-person', model: 'opus', phase: 'First person: design' })
phase('First person: car')
const car = await agent(`${HEAD}
The plan (full version in this branch's copy of the new brief):
---
${design}
---
YOUR PART: the launcher, the paint, the splash rules and the whole first-person round in the car, the computer driver's splashing, the one-tap start from the menu card, the HUD, the result card, and the race-tune rule for every car in a round. Prove the rules in Node first. Then the brief's proof for the car part. LOOK at your pictures (Read tool) at phone size and go round until it is instantly fun and the launcher cannot be mistaken for a gun. Log, commit.`, { label: 'build:first-person-car', model: 'opus', phase: 'First person: car' })
phase('First person: on foot')
const walk = await agent(`${HEAD}
The plan:
---
${design}
---
The car part is built; its report:
---
${car}
---
YOUR PART: the on-foot stretch at Diamond Boulevard in first person: getting out and in as one unbroken shot, walking and looking, the launcher on foot, the computer driver as a person who chases or runs through the venue, the stash, guests who are never hit, the way back to the car. The clock and the rules keep running across both pages. Then the brief's whole proof, a full round with both parts included, and the 200 simulated rounds. LOOK at your pictures. Log, commit.`, { label: 'build:first-person-foot', model: 'opus', phase: 'First person: on foot' })
phase('Review')
const REVIEW = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    funScore: { type: 'number', description: '1-10: easy, fast, fun' },
    looksLikeAGun: { type: 'boolean', description: 'would a parent or an app reviewer call the launcher a gun' },
    findings: { type: 'array', items: { type: 'object', properties: { severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' } }, required: ['severity', 'where', 'problem', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'funScore', 'looksLikeAGun', 'findings', 'summary'],
}
const review = await agent(`${HEAD}
You are the adversarial reviewer. Change no file; at most two browser runs, through the slot tool. Assume the reports flatter the work.
--- stash ---
${foot}
--- car ---
${car}
--- on foot ---
${walk}
---
Check: (1) LOOK at every frame in ${WT}/control/ui/cops-robbers-2026-12-21/ as the owner on an iPhone: first person throughout, readable, exciting, no cut, fade or outside camera; (2) the launcher and every word, sound and effect against a non-restricted rating: gun outline, injury, menace, banned words; (3) bystanders can never be hit; (4) the rules are the same for player and computer, and match the plan; (5) farming credits (idle, Auto-drive, quitting, AGAIN spam, sitting on foot, the stash twice), pay twice, a round that never ends; (6) the paid cars run the race tune; (7) one-tap start, AGAIN and leaving; (8) \`git diff claude/pursuit-one...HEAD\`: work done every frame, budgets, memory, loosened checks (quote them), merge risk; (9) no text that says or implies online play.`, { label: 'review:cops-robbers', model: 'opus', phase: 'Review', schema: REVIEW })
if (!review) return { foot, design, car, walk, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length && !review.looksLikeAGun) return { foot, design, car, walk, review, repair: null }
phase('Repair')
const repair = await agent(`${HEAD}
A reviewer found the problems below (fun ${review.funScore}/10; launcher looks like a gun: ${review.looksLikeAGun}). Fix every 'must' and 'should', one round only, or prove one wrong; if the launcher looks like a gun, redesign it. Add a test for each rule hole. Run every proof again through the slot tool, reshoot and LOOK. Log, commit.
Summary: ${review.summary}
Findings:
${JSON.stringify(todo, null, 1)}
Return: each finding fixed or answered in one line, exact test results, the six pictures to look at first, what is left.`, { label: 'repair:cops-robbers', model: 'opus', phase: 'Repair' })
return { foot, design, car, walk, review, repair }
