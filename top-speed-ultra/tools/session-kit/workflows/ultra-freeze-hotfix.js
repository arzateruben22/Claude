export const meta = {
  name: 'ultra-freeze-hotfix',
  description: 'Urgent: on the owner\'s iPhone Ultra glitches, drops to Retro and leaves a frozen driving screen over the menu\'s camera with dead buttons. Find and reproduce the cause, measure what Ultra asks of a phone, fix both, one adversarial review, one repair',
  phases: [
    { title: 'Find', detail: 'the frozen state; Ultra\'s memory on a phone' },
    { title: 'Fix', detail: 'both, with tests that fail before' },
    { title: 'Review', detail: 'break it again' },
    { title: 'Repair', detail: 'one round' },
  ],
}
const WT = '/home/user/Claude/.claude/worktrees/hotfix/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad'
const V96 = '/home/user/Claude/.claude/worktrees/release/top-speed-ultra/dist/top-speed-ultra.html'
const COMMON = `
## The bug
The owner played v96 of "OC Ultra" (a phone web game; three.js) on an iPhone, inside the Claude app's viewer, upright. Their words: "When using ultra mode, it seems to be glitchy and it automagically loaded this screen and the buttons won't work either". LOOK at the screenshot (Read tool): \`owner-refs/bugs/2026-12-21-ultra-freeze/iphone-v96.png\`. What it shows: the driving HUD (70 mph, gear 3, "0.00 MI", "BEST 72", STEER, BRAKE, GAS lit), I-405 North, the Retro picture although they chose Ultra, and a camera that frames the car high and to the left with the road filling the screen. The session's guess, unproven: that is the MENU's camera and self-driving car (attract mode, about 72 mph, framed above the menu's sheet), with the driving UI on top: the UI thinks a drive is on and the game never left (or fell back to) the menu, after Ultra ran the phone out of graphics memory (\`onContextLost\` steps down to Retro in \`src/game/Game.ts\`; a killed page is caught at the next boot by \`takeGpuRisk\` in \`src/ui/App.tsx\`). Prove or refute it.

A second picture and new facts came a minute later: read \`owner-refs/bugs/2026-12-21-ultra-freeze/notes.md\` and LOOK at \`iphone-v96-graphics-reset.png\` there. In short: on Ultra, about 30 seconds into a Free Drive in neon Anaheim by day (0.30 miles, top 167 mph), the context was lost and came back and the game showed its "Graphics reset ... Resume" card on Retro. The phone is a recent one (393 x 852 points at 3x), not a weak one. So the memory loss is confirmed on a real phone; how the frozen picture followed (a second loss, a killed and reloaded page, Resume, or a new drive from the menu) is what is unknown. Drive that exact case: Ultra, Anaheim, day, fast, for 30 seconds and more, then the loss, then Resume, then a new drive; and watch what grows while driving (streets streamed in, reflections, pictures, traffic).

## Where you work
- Worktree \`${WT}\` (branch \`claude/ultra-freeze-2026-12-21\`, from the live line). Start EVERY command with \`cd ${WT} && ...\`. Touch nothing outside \`top-speed-ultra/\` there. The exact v96 build the owner had: \`${V96}\` (read only). Commit on this branch only; do not push. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- This is urgent and has its own lane: run builds and browser runs through \`${S}/bin/hotslot <command...>\` (one at a time; NOT the shared \`slot\` tool). Playwright and Chromium are installed; \`WEBGL_lose_context\` can lose and restore the graphics context on demand. Rendering is in software, so times are slow and real iPhone memory limits cannot be seen: say what a proof does not prove. Scratch: \`${S}/hotfix/\`. Disk is short: clean up.
- \`CLAUDE.md\` binds (one drive, no loading screens). Never invent a result, never loosen a check. Final message at most 25 short lines; the long version goes in \`PROJECT_OC_PROGRESS.md\` (Pacific time) only from the agents that commit.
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
phase('Find')
const [state, memory] = await parallel([
  () => agent(`You find how a driving screen can end up frozen over the menu.
${COMMON}
Change no tracked file. Map every state the UI (\`App.tsx\`: playing, busy, panels) and the game (\`Game.ts\`: attract, starts, paused, ctxLost, warming, intro) can hold, and every await in a start, a preset switch, a context loss and a restore. List every ordering that leaves them disagreeing. Then reproduce the owner's screen on the v96 build at 390x844: lose the graphics context on Ultra in the menu, while a drive is starting (at several moments), in the first seconds, while driving, while switching to Ultra in Settings, twice in a row, with a restore that comes late or never, and with a page reload under a saved Ultra. For each: the UI state, the game state, does Pause work, do GAS, STEER and BRAKE move the car, a small screenshot. Say which ordering gives the owner's picture (compare the camera), with file and line for each cause, and the smallest sound fix.`, { label: 'find: the frozen state', model: 'opus', phase: 'Find' }),
  () => agent(`You find why Ultra is "glitchy" on an iPhone and runs out of graphics memory.
${COMMON}
Change no tracked file. Using the game's own budget and byte counters (\`src/game/render/budget.ts\`, the graphics check, \`tests/phone-budget.mjs\`), measure what Ultra allocates at an upright iPhone screen at 3x (render targets, shadow maps, textures, geometry, the menu's extra canvases and turntables, car pictures made in a second context, both walking pages if they stay warm): the resting figure and the PEAK, at boot, in the menu, at a drive's start, in neon Anaheim, and while switching Retro to Ultra. Which moments hold two of something at once? How many graphics contexts exist together? What did recent versions add (compare v80-era and v90-era commits by reading, not building)? iPhone Safari typically kills a page well under a gigabyte: do not promise a limit, reason from the figures. Then list the cuts that a player would not see, each with its saving, risk and file and line, ordered by saving, enough to bring the peak down by at least a third. Say which visible glitches (flicker, missing parts, hitches) each problem would cause.`, { label: 'find: Ultra memory on a phone', model: 'opus', phase: 'Find' }),
])
phase('Fix')
const fix = await agent(`You fix the worst bug the owner has hit: Ultra on an iPhone glitches and ends on a frozen screen with dead buttons.
${COMMON}
Two investigations:
--- the frozen state ---
${state}
--- memory ---
${memory}
---
(1) Make the disagreement impossible: one source of truth for "driving or menu", and every start, switch, loss and restore ends either in a drive that obeys the controls or in the menu, never between, whatever fails. A loss during a start resumes that same start on Retro. Pause always answers. If the graphics do not come back within a few seconds, the player gets a plain card with one button that works. A watchdog that corrects a mismatch is welcome as a second line, not as the fix. (2) Take the unseen memory cuts, safest and largest first, and make a phone on Ultra step down gently (resolution, then costly effects) before the memory runs out, instead of losing everything. (3) A test file \`tests/ultra-loss.mjs\` that runs every scenario in the first investigation, fails on v96 and passes now. (4) \`npx tsc --noEmit -p .\`, \`npm run build\` and both walking-page builds, \`tests/transitions.mjs\`, \`tests/phone-budget.mjs\`, regression groups boot, modes and phone; before-and-after pictures of Ultra at the same spots to prove nothing visible was lost (LOOK at them). Log, commit.`, { label: 'fix: Ultra freeze', model: 'opus', phase: 'Fix' })
phase('Review')
const review = await agent(`You try to break the fix for a frozen screen on Ultra in the phone game "OC Ultra".
${COMMON}
Change no tracked file. The fixer's report:
---
${fix}
---
Write your own scenarios (do not reuse the fixer's): lose the context at random moments across 30 or more starts, switches and pauses, with taps going in at the same time, the app sent to the background and back, a turn of the phone, a venue page open, a restore that never comes. After each: do the UI and the game agree, do the buttons work, is the picture right? Is the v96 failure really reproduced by the new test? Did any memory cut change what a player sees, or cost speed? Read \`git diff claude/pursuit-one...HEAD\` for loosened checks (quote them), new work every frame, and conflicts with the Ultra add-on branch \`claude/ultra-addon-2026-12-21\`, which also decides when Ultra is on.`, { label: 'review: break it again', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { state, memory, fix, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { state, memory, fix, review, repair: null }
phase('Repair')
const repair = await agent(`You repair the fix for a frozen screen on Ultra in the phone game "OC Ultra". One round only.
${COMMON}
The fixer's report:
---
${fix}
---
Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and 'should' or prove one wrong; each hole becomes a scenario in \`tests/ultra-loss.mjs\`. Run every proof again. Log, commit. Final message: each finding in one line, each test's exact result, what only a real iPhone can confirm.`, { label: 'repair: Ultra freeze', model: 'opus', phase: 'Repair' })
return { state, memory, fix, review, repair }
