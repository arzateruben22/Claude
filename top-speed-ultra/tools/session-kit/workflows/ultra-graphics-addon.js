export const meta = {
  name: 'ultra-graphics-addon',
  description: 'Sell the Ultra graphics mode as a one-time add-on: one product, one gate, a free try, one clear sheet; two reviewers (bypass and money; words, looks and Apple rules); one repair',
  phases: [
    { title: 'Build', detail: 'product, gate, free try, sheet' },
    { title: 'Review', detail: 'try to get it free or lose it; words and looks' },
    { title: 'Repair', detail: 'one round' },
  ],
}
const WT = '/home/user/Claude/.claude/worktrees/ultraaddon/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad'
const COMMON = `
## Where you work
- Your worktree: \`${WT}\` (branch \`claude/ultra-addon-2026-12-21\`, cut from \`claude/founder-200-2026-12-21\`, whose store work is still being finished by another agent: do not redo or change it, and merge that branch again before you finish). Start EVERY command with \`cd ${WT} && ...\`. Never edit another worktree or anything outside \`top-speed-ultra/\`. Sparse checkout: read other files from \`/home/user/Claude/top-speed-ultra\`. Pictures go in \`control/ui/ultra-addon-2026-12-21/\`.
- Run \`git log --oneline claude/founder-200-2026-12-21..HEAD\` and \`git status --short\` first and build on what is there. Commit on this branch only, a checkpoint per working stage; do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- The price is $9.99, set by the owner. The $24.99 Founder Edition includes Ultra free, also the owner's decision: test buy, own, refund and restore for every order of the two purchases. An earlier run stopped minutes in, when the brief still said $4.99: change any $4.99 it left for this add-on (other products keep their prices).
- Scratch files: \`${S}/ultraaddon/\` only. Disk is very short (about 2 GB free): delete your leftovers.
- Run EVERY build, EVERY browser run and every Node run longer than a few seconds through \`${S}/bin/slot <command...>\`, one command per call, never holding a slot while idle. Builds: \`npm run build\`, then \`npx vite build --config src/onfoot/vite.config.ts\` and \`npx vite build --config src/onfoot/vite.sportsbar.config.ts\`.
- The spec is \`owner-refs/briefs/ultra-graphics-addon-2026-12-21.md\`; \`CLAUDE.md\` binds (looks only, never power; store stays in test mode; no keys or personal details in the repo). Never invent a result, never loosen a check.
- Final message: at most 25 short lines (built, each test with its exact result, what is left, pictures to look at first with full paths). The long version goes in \`PROJECT_OC_PROGRESS.md\` (Pacific time).
`
const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'findings', 'summary'],
}
phase('Build')
const build = await agent(`You make the Ultra graphics mode of the phone game "OC Ultra" a paid one-time add-on. The owner's words: "Let's also charge ultra as an add on. Like only for that graphic mode".
${COMMON}
Read the brief fully, then \`src/store/entitlements.ts\` (the unused \`graphics-ultra\` flag), \`src/game/settings.ts\` (\`graphicsPatch\`, \`graphicsOf\`), \`src/ui/Settings.tsx\`, \`src/ui/App.tsx\`, \`src/game/Game.ts\` (the graphics check, the memory step-down), \`src/onfoot/venues/sportsbar/\` (its own older Ultra lock: join it to the one gate) and how the shop sells its other one-time items. Build everything in "What to build" and prove everything in "Proof". The sheet follows \`PROJECT_OC_STYLE_GUIDE.md\` and must feel calm and premium at phone size; LOOK at your pictures (Read tool) and go round. Write what the owner types into App Store Connect into the progress log. Log, commit.`, { label: 'build: Ultra add-on', model: 'opus', phase: 'Build' })
phase('Review')
const reviews = (await parallel([
  () => agent(`You attack the new paid Ultra graphics add-on of the phone game "OC Ultra".
${COMMON}
Change no file; at most one browser run, through the slot tool. The builder's report:
---
${build}
---
Try to (1) get Ultra without paying: every setting, saved value, page address, walking page, cloud save, crash return, internal preset, test switch left in a live build, the free try restarted by any trick a normal player would find; (2) make a payer lose it: offline, restart, restore, new phone, sign-out and back, step-down after a crash, a second purchase, a refund done right; (3) find a difference in speed, handling, visibility of hazards or score between the modes; (4) find a loading screen, fade or restart when it switches; (5) read \`git diff claude/founder-200-2026-12-21...HEAD\` for loosened checks (quote them), a product missing on the server, and merge risk with the HD menu cars, speed and neon branches.`, { label: 'review: bypass and money', model: 'opus', phase: 'Review', schema: FINDINGS }),
  () => agent(`You review the new paid Ultra graphics add-on of the phone game "OC Ultra" as a player, a parent and an App Store reviewer.
${COMMON}
Change no file and run no browser. The builder's report:
---
${build}
---
LOOK (Read tool) at every picture in \`control/ui/ultra-addon-2026-12-21/\`: is the comparison honest (same spot, same moment), does the free game still look worth playing, is the sheet clear, calm and readable at 390 points wide, is the price and what it does plain, is there any pressure trick? Read every word shown. Check that nothing says the graphics are free or shows Ultra unlabelled where a player decides to download or pay; that a phone unlikely to run it is told before paying; that the under-18 step, Restore and test-mode labels are there; and that nothing hints at better driving. List any claim you cannot confirm from the code.`, { label: 'review: words and looks', model: 'opus', phase: 'Review', schema: FINDINGS }),
])).filter(Boolean)
const todo = reviews.flatMap((r) => r.findings).filter((f) => f.severity !== 'note')
if (reviews.length < 2) log('a reviewer returned nothing; that side is unreviewed')
if (!todo.length) return { build, reviews, repair: null }
phase('Repair')
const repair = await agent(`You repair the paid Ultra graphics add-on of the phone game "OC Ultra" after two reviews. One round only.
${COMMON}
The builder's report:
---
${build}
---
Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and 'should', or prove one wrong. Every bypass becomes a test. Merge \`claude/founder-200-2026-12-21\` again, run every proof again, reshoot and LOOK. Log, commit. Final message: each finding fixed or answered in one line, each test's exact result, the pictures to look at first, what is left.`, { label: 'repair: Ultra add-on', model: 'opus', phase: 'Repair' })
return { build, reviews, repair }
