export const meta = {
  name: 'glass-and-people',
  description: 'Two jobs side by side on the walking pages: the finished Liquid Glass chat boxes go into the game (both venues, bubbles, the drive\'s chat, the Fan Club button); the crowd stops being clones and stops jumping into chairs. Each: build, review, one repair',
  phases: [
    { title: 'Build', detail: 'glass in the game; crowd variety and seating' },
    { title: 'Review', detail: 'pictures, phone cost, tests' },
    { title: 'Repair', detail: 'one round each' },
  ],
}

const MAIN = '/home/user/Claude/top-speed-ultra'
const common = (w, branch, pics) => `
## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

## Where you work

- Your worktree: \`/home/user/Claude/.claude/worktrees/${w}/top-speed-ultra\` (branch \`${branch}\`, from \`claude/pursuit-one\`, which has today's talk panel, walking fix, venue tracks, menus pass, Chad's look and the Fan Club emote). Start EVERY shell command with \`cd /home/user/Claude/.claude/worktrees/${w}/top-speed-ultra && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: read other pictures from \`${MAIN}\`. New pictures go in \`${pics}\`.
- Another agent works on the same two walking pages at the same time in its own worktree (${w === 'glass' ? 'the crowd: `crowd.ts`, `npcs.ts`, `blocky/`, names' : 'the chat boxes in glass: the two HTML pages\' CSS, `hud.ts`, `speech.ts`, `proximityChat.css`'}): stay out of its files; where you must touch one, change as little as possible and say so.
- Commit on your branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`/tmp/claude-0/s/578810119474/scratchpad/${w}/\` only.
- The machine is shared and overloaded (4 cores, a dozen jobs, software rendering): think and write first, open a browser late, one at a time, close it, stop only processes you started, by PID; re-run a single failing timing check before you believe it. Disk is short.
- \`CLAUDE.md\` ("Rules that always apply") binds. Builds: \`npm run build\`, then \`npx vite build --config src/onfoot/vite.config.ts\` and \`npx vite build --config src/onfoot/vite.sportsbar.config.ts\` (a main build wipes the \`dist\` subfolders).
- Never invent a result. Never loosen a check: where one names an old truth, change it to the new one and list it.
`
const G = common('glass', 'claude/chat-glass-2026-12-21', 'control/ui/chat-glass-2026-12-21/in-game/')
const P = common('people', 'claude/people-variety-2026-12-21', 'control/onfoot/people-variety-2026-12-21/')

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    score: { type: 'number', description: '1-10, as the owner on his iPhone' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'score', 'findings', 'summary'],
}

const JOBS = [
  { key: 'glass', common: G,
    build: `You put a finished design into the phone game "OC Ultra": the chat boxes in Liquid Glass, take G1 "Clear", which the owner picked ("Let's do G1 for the chat boxes") and has seen as pictures.
${G}
Read first: \`owner-refs/briefs/chat-glass-2026-12-21.md\`, and in \`control/ui/chat-glass-2026-12-21/\`: \`report-g1.md\` (every change the game needs, the four rules that keep Safari right), \`g1.css\` (the material, with a table from the study's classes to the game's elements), \`inventory.md\` (every chat box today), \`review.md\`, the pictures in \`shots/\` (the \`-hud\` ones show the glass among the game's own buttons: that is the target).

Do: the talk panel, the typing state, the speech bubbles (\`speech.ts\`: at most three blurred, spacing, a far speaker never over the near one's face), the drive's chat panel (\`src/ui/ProximityChat.tsx\`, \`proximityChat.css\`), and Chad's Fan Club button, ring, "Photos N" chip and \`.fanSay\` bubbles (they read \`--fan-*\` variables). The two typefaces load from the game's own font files (add Inter once, for every page that needs it, with its licence line in Settings > Credits). \`data-light="dim"\` at night and indoors. A Settings switch in plain words for the solid version ("Clear glass": on), the solid version also with Increase Contrast, with no blur support, and on the Low graphics setting **only if** the blur costs too much: measure the frame time with the talk panel open and closed at Low and at HD on the phone-size page, and say the numbers. Nothing else on those pages changes its look.

Proof: the talk checks in \`tests/onfoot-talkwalk.mjs\` (its walking part has known failures another agent is fixing), \`tests/chad-fans.mjs\`, \`onfoot-social-page\`, the chat groups of the regression suite and \`boot,venues,phone\`; a new \`tests/chat-glass.mjs\` (sizes, targets, contrast measured on real frames, at most three blurs, the fallbacks, the switch); in-game pictures of every state in \`control/ui/chat-glass-2026-12-21/in-game/\`, day and night, upright and sideways, beside the study's. LOOK at them (Read tool): they must match the study. Also one WebKit check if Playwright's WebKit is there, as the study did.

Log in \`PROJECT_OC_PROGRESS.md\` (Pacific time), commit. Your final message: what changed, the frame times, test results word for word, every changed expectation, what differs from the study and why, the six pictures to look at first.` },
  { key: 'people', common: P,
    build: `You make the crowd at the two venues of the phone game "OC Ultra" look like real people, each one different, and make sure nobody jumps into a chair.
${P}
Read first: \`owner-refs/briefs/people-variety-2026-12-21.md\` (it binds); \`src/onfoot/blocky/\` (\`spec.ts\`, \`figure.ts\`, \`faces.ts\`, \`person.ts\`: how a look becomes a body, near and far); \`src/onfoot/lot57/npcs.ts\` and \`crowdview.ts\`; \`src/onfoot/venues/sportsbar/crowd.ts\` and \`src/onfoot/engine/sim/crowd.ts\` (regulars, parties, names); \`src/onfoot/engine/fan-club.ts\` (who can be a fan); \`tests/onfoot-talkwalk.mjs\` and today's entries in \`PROJECT_OC_PROGRESS.md\` on walking.

Do part 2 of the brief first (it is a fix), then part 1. For the looks, work like a casting director: make a sheet of 60 guests in rows, LOOK at it (Read tool), and go round until no two neighbours look related and every one could be someone you'd see in Anaheim on a Saturday night. Keep them in the game's own blocky style. Then the proofs, the pictures at both venues, the budgets.

Log in \`PROJECT_OC_PROGRESS.md\` (Pacific time), commit. Your final message: how a guest's look is made in five lines, the budgets before and after, test results word for word, every changed expectation, what is not done and why, the six pictures to look at first.` },
]

const results = await pipeline(JOBS,
  (j) => agent(j.build, { label: `build: ${j.key}`, model: 'opus', phase: 'Build' }),
  (built, j) => agent(`You review a change to the walking pages of the phone game "OC Ultra" (${j.key === 'glass' ? 'the chat boxes in Liquid Glass, take G1 "Clear", which the owner picked from pictures' : 'the crowd: guests who all look different, and nobody who jumps into a chair'}) as the owner would on his iPhone. Assume the builder's report flatters the work.
${j.common}
Change no file; at most one browser, only for a frame that is missing.

The builder's report:
---
${built}
---

LOOK at every new picture (Read tool) at phone size${j.key === 'glass' ? ' beside the study\'s matching picture in `control/ui/chat-glass-2026-12-21/shots/`: any difference the owner would see? a word hard to read? glass that became a grey box? a tail, rim or shade that breaks? anything covering a face or a button?' : ': any two people who look like copies, any face that is wrong, any outfit that breaks, anyone floating, sunk or sliding, anyone who changes clothes between near and far?'} Then \`git diff claude/pursuit-one...HEAD\`: the brief's points one by one, phone cost, allocation every frame, memory, loosened checks (quote them), what a player with no blur support or reduced motion gets. Exact fixes. 'must' = the owner would send it back or it is broken.`, { label: `review: ${j.key}`, model: 'opus', phase: 'Review', schema: FINDINGS }).then((review) => ({ built, review })),
  ({ built, review }, j) => {
    const todo = review ? review.findings.filter((f) => f.severity !== 'note') : []
    if (!todo.length) return { job: j.key, built, review, repair: null }
    return agent(`You repair a change to the walking pages of the phone game "OC Ultra" (${j.key === 'glass' ? 'the chat boxes in Liquid Glass G1' : 'the crowd without clones, seating without jumps'}) after a review (${review.score}/10). One round only.
${j.common}
The builder's report:
---
${built}
---
The review: ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (or prove one wrong). Reshoot and LOOK at what changed. Run the same tests again. Update \`PROJECT_OC_PROGRESS.md\`, commit. Your final message: each finding fixed or answered, test results word for word, the six pictures to look at first, what is left.`, { label: `repair: ${j.key}`, model: 'opus', phase: 'Repair' }).then((repair) => ({ job: j.key, built, review, repair }))
  })
return results
