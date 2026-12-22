export const meta = {
  name: 'pursuit-crazier',
  description: 'Pursuit, crazier with every heat: fast heat to 5 and holding it, spikes in the empty left lane, nitro you swing through, searchlight helicopter, fighter jets, a one-line police radio; rules first, then the show, a play and picture review, one repair',
  phases: [
    { title: 'Rules', detail: 'the heat bar, waves, spikes, nitro, the bots' },
    { title: 'Show', detail: 'units, helicopter, jets, radio, effects, HUD' },
    { title: 'Review', detail: 'play it, look at it, try to break it' },
    { title: 'Repair', detail: 'one round' },
  ],
}

const WT = '/home/user/Claude/.claude/worktrees/heat/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad/heat'

const COMMON = `
## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

## Where you work

- Your worktree: \`${WT}\` (branch \`claude/pursuit-crazier-2026-12-21\`, from \`claude/pursuit-one\`). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: read pictures under \`control/\` and \`owner-refs/images/\` from \`${MAIN}\`. New pictures go in \`control/pursuit-crazier-2026-12-21/\`.
- Commit on that branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/\` only (other jobs share the scratchpad).
- The machine is shared and overloaded (4 cores, ten other jobs, software rendering): the rules are measured in Node with bots, without a browser; open a browser late and seldom, one at a time, close it, stop only processes you started, by PID. Re-run a single failing timing check before you believe it. Disk is short (about 3 GB free).
- Read first: \`owner-refs/briefs/pursuit-crazier-2026-12-21.md\` (the owner's words, the design, the limits, the proof: it binds); \`CLAUDE.md\` ("Rules that always apply"); in \`src/game/Game.ts\` everything named \`pur\`, \`pursuitTick\`, \`FLOOR_*\`, \`HEAT_*\`, \`copTune\`; \`src/game/traffic/\` (patrol cars, \`spawnCop\`, \`spawnBlock\`, why the far left lane is empty); \`src/game/pickups.ts\`; \`src/game/runHighlights.ts\`; \`src/game/anaheim/StreetChase.ts\` and \`CityFx.ts\`; \`src/game/audio/\`; the notices (\`src/ui/notices.ts\`); the HUD's heat stars and lane arrows; the bots in \`tests/max-heat*.mjs\`; the log entries of 2026-12-20 and 21 in \`PROJECT_OC_PROGRESS.md\` on Heat 4 and 5.
- New code lives in its own small files under \`src/game/pursuit/\` with thin hooks in \`Game.ts\`: other branches are changing \`Game.ts\` too (\`claude/speed-2026-12-21\` makes cars and police faster, \`claude/cops-robbers-2026-12-21\` adds a mode, \`claude/founder-fire-2026-12-21\` adds flames past 150 mph). Every number of the brief sits in one table.
- Never invent a result. Never loosen a check: where one names the old 30-second steps or an old notice, change it to the new truth and list it.
`

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    fun: { type: 'number', description: '1-10: would you play again at once' },
    look: { type: 'number', description: '1-10: does Heat 5 look like everything is on you' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'fun', 'look', 'findings', 'summary'],
}

phase('Rules')
const rules = await agent(`You build the rules of a crazier Pursuit for the phone game "OC Ultra": the part that must be fun with the picture turned off.
${COMMON}
Build sections 1, 3 and 4 of the brief and the unit side of section 2 (who comes at each heat, how they drive, the waves with a breath between them, the searchlight's and the jets' effect as rules, not yet their pictures), on the freeway and on Anaheim's streets, with plain placeholder shapes where a new thing must be seen. Extend the bots (weak, average, strong) and use them to tune: run the brief's 200-run proofs, look at how runs end, and keep changing numbers until the proofs hold and a run reads like a rising story. Write down three played-through runs as a timeline (what happened each second that mattered). Unit tests for every rule in \`tests/pursuit-crazier.mjs\` (the heat bar, holding and cooling, the left lane clock, spikes and recovery, nitro and chaining, waves always leaving a lane, Founders' Road's 4:00).

Log it in \`PROJECT_OC_PROGRESS.md\` (Pacific time) with exact results, commit. Your final message: the number table, the proofs' results word for word, the three timelines in short, what is a placeholder, what is not as the brief says and why.`, { label: 'rules: heat, spikes, nitro, waves', model: 'opus', phase: 'Rules' })

phase('Show')
const show = await agent(`You build the show of a crazier Pursuit for the phone game "OC Ultra": what the player sees and hears as the heat climbs to 5. The rules are built and tuned on this branch; the report:
---
${rules}
---
${COMMON}
Build the rest of the brief: the units' looks for each heat (heavier SUVs, armoured trucks), flares and spike strips, the tyres-gone wobble with sparks, the nitro canister and its burn, the news helicopter, the police helicopter with its searchlight, the two jets with their approach, pass, boom and what it does to the traffic, the light on the road at each heat; sections 5 (the radio line and its sounds, the file list and script for the owner) and the HUD ("Heat 5 · 1:24", the heat bar, the lane arrow for spikes), reduced motion, the Retro look, and the same ladder over Anaheim's neon streets. Nothing may cover the road or the readouts; no card over the windscreen.

Shoot the brief's frames, LOOK at every one (Read tool) and go round until each heat has a moment someone would screenshot, and Heat 5 looks like the whole county is after you. Fire, light and smoke must look like fire, light and smoke at phone size, not like coloured triangles. Then the budgets and every test in the brief's Proof. Log, commit. Your final message: what each heat shows, cost per heat (calls, triangles, milliseconds), test results word for word, every expectation you changed, what is not done and why, the ten pictures to look at first.`, { label: 'show: air, radio, effects, HUD', model: 'opus', phase: 'Show' })

phase('Review')
const review = await agent(`You review a crazier Pursuit for the phone game "OC Ultra" as its owner would: on his iPhone, thumb on the wheel, already bored twice this week. He asked for spike traps in the empty left lane, a nitro you swing through, heat that shoots to 5, and each heat crazier up to a helicopter and fighter jets. He hates pop-ups over the windscreen, a loud engine, and getting stuck through no fault of his own. Assume the builders' reports flatter the work.
${COMMON}
Change no file (your own scripts go in \`${S}/review/\`).

Rules report:
---
${rules}
---
Show report:
---
${show}
---

Do: (1) your own bot runs in Node, including a camper in the left lane, a coward at the floor speed, a nitro chaser, a weaver, and one that never brakes: is any of them unbeatable or hopeless, is any death unfair, does anything repeat until it is dull? (2) every picture, at phone size: which heat has no moment, what looks cheap, what hides the road? (3) \`git diff claude/pursuit-one...HEAD\`: allocation while driving, anything loaded mid-run, strobing, reduced motion, sound levels, notices left behind, the words (real agencies, aircraft types), Founders' Road, loosened checks (quote them), budgets. Say what you would cut and the one thing that would make it unforgettable.`, { label: 'review: play and look', model: 'opus', phase: 'Review', schema: FINDINGS })
if (!review) return { rules, show, review: null, repair: null }
const todo = review.findings.filter((f) => f.severity !== 'note')
if (!todo.length) return { rules, show, review, repair: null }
phase('Repair')
const repair = await agent(`You repair a crazier Pursuit for the phone game "OC Ultra" after a review (fun ${review.fun}/10, look ${review.look}/10). One round only: fun first, then looks.
${COMMON}
The show report:
---
${show}
---
The review: ${review.summary}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (or prove one wrong with runs). Bench again, reshoot what changed and LOOK at it, run every test again. Update \`PROJECT_OC_PROGRESS.md\`, commit. Your final message: each finding fixed or answered, the benches, test results word for word, the ten pictures to look at first, what is left.`, { label: 'repair: Pursuit', model: 'opus', phase: 'Repair' })
return { rules, show, review, repair }
