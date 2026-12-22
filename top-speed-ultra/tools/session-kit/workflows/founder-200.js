export const meta = {
  name: 'founder-200',
  description: 'Limit the Founder Edition to 200 numbered cars at $24.99 (server-enforced holds, no 201st payment) and add the regular OC Hypercar at $9.99; an adversarial server and rules review; one repair',
  phases: [
    { title: 'Build', detail: 'server limit and holds, catalog, editions, store cards, docs' },
    { title: 'Review', detail: 'attack the limit; check the rules, the states and the words' },
    { title: 'Repair', detail: 'one round' },
  ],
}

const WT = '/home/user/Claude/.claude/worktrees/founder200/top-speed-ultra'
const MAIN = '/home/user/Claude/top-speed-ultra'
const S = '/tmp/claude-0/s/578810119474/scratchpad/founder200'

const COMMON = `
## Read this first: an earlier run of this job was cut off

- A machine restart at about 7:30 PM PT on 2026-12-21 stopped an earlier run of this exact job. Everything it committed and every file it had changed but not committed is still in the worktree; its background processes are gone; scratchpad files are still there. Before anything else run \`git log --oneline claude/pursuit-one..HEAD\`, \`git status --short\`, \`git diff --stat\`, and read the newest entries of \`PROJECT_OC_PROGRESS.md\`. That is the work so far: a builder continues from it (keep what is done, check that half-written files compile before trusting them, finish what is half done, never start over); a reviewer judges what is there.
- Take turns on the machine (4 cores, a dozen jobs). Run EVERY build, EVERY browser run and every Node run longer than a few seconds through the slot tool, which waits for one of three machine slots and then runs your command: \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot <command...>\` (for example \`/tmp/claude-0/s/578810119474/scratchpad/bin/slot npm run build\`). One command per call, and never hold a slot while idle. The wait can be minutes: start long ones in the background and wait for the notice. Never start a build or a browser outside it.
- Your final message: at most 25 short lines (what is done, each test in one line with its exact result, what is left, the pictures to look at first). The long version goes in \`PROJECT_OC_PROGRESS.md\`.

## The number changed: 333, not 200

The owner said at about 8:50 PM PT on 2026-12-21: "Well also make it 333 instead of 200". Wherever this job, its brief, the code, the unmerged migration 0008, the tests or the words say 200 Founder Editions, it is now 333 (numbers 1 to 333, "042 / 333", the 334th refused). The code on the branch still says 200: change it everywhere, the database cap and every test included, in one commit, then search for leftovers. Prices stay. File and branch names stay. Check that three wide digits fit on the plaques, cards and emblem. The $24.99 Founder Edition also includes the Ultra graphics add-on now; another branch (\`claude/ultra-addon-2026-12-21\`) builds that, so leave it out here.

## Where you work

- Your worktree: \`${WT}\` (branch \`claude/founder-200-2026-12-21\`, from \`claude/pursuit-one\`). Start EVERY shell command with \`cd ${WT} && ...\`. Never edit or commit in \`${MAIN}\` or another worktree; never touch anything outside \`top-speed-ultra/\`. It is a sparse checkout: read pictures under \`control/\` and \`owner-refs/images/\` from \`${MAIN}\`. New pictures go in \`control/ui/founder-200-2026-12-21/\`.
- Commit on that branch only, a checkpoint after each working stage. Do not push or open a pull request. End commit messages with these two lines and no model name:
  \`Co-Authored-By: Claude Code <noreply@anthropic.com>\`
  \`Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V\`
- Scratch files: \`${S}/\` only (other jobs share the scratchpad).
- The machine is shared and overloaded: one browser at a time, late and seldom; stop only processes you started, by PID. The server tests need no browser: Postgres 16 is installed (\`/usr/lib/postgresql/16/bin\`), and \`server/supabase/tests/run-local.sh\` runs the migrations on a throwaway local database.
- Read first: \`owner-refs/briefs/founder-200-2026-12-21.md\` (the owner's words, what is sold, how the 200 are kept honest, the proof: it binds); \`CLAUDE.md\` ("Rules that always apply", the store and the never-sell-power parts); \`PROJECT_OC_MONETIZATION.md\` rule 3a; \`server/README.md\`; \`server/supabase/migrations/0001\` and \`0002\`; the functions \`create-checkout\`, \`stripe-webhook\`, \`apple-notifications\`; \`src/store/\` (catalog, iap, entitlements, payments, locker); \`src/game/founder.ts\`; \`hypercarEdition\` in \`src/game/Game.ts\`; \`src/ui/Store.tsx\`; \`ios-app/store/products.md\`.
- Another branch (\`claude/founder-fire-2026-12-21\`) is building the flames and the emblem, reading \`founderSerial()\` from \`src/game/founder.ts\`: keep that function's name and meaning. This branch merges with it, not before it.
- No keys, tokens or personal details anywhere. Nothing is deployed; no outside service is called.
- Never invent a result. Never loosen a check: where one names the old price or date, change it to the new truth and list it.
`

const BUILD = `You build the limited run of the Founder Edition hypercar for the phone game "OC Ultra": 200 numbered cars at $24.99, never a 201st, with a regular OC Hypercar at $9.99 beside it. Real money will depend on this, so be exact.
${COMMON}
## Do it in this order

1. **Server.** A new migration (next free number) and changes to the functions: the limit on the counter; holds taken before any payment page opens (one a player, expiring with the page, returned if unused); numbering that uses the hold and never passes the limit, under the same locks; the refund and retire rules kept; the last line of defence for Apple as the brief says; a public count that tells how many are left and nothing else, that a visitor can read and cannot abuse; row-level security so a browser can never take, move, extend or read another's hold. Stripe's page can't expire in under 30 minutes: make the hold outlive it. Extend \`server/supabase/tests/\` with the brief's server proofs, including the 50-at-once race with real parallel connections, and run them all.
2. **Catalog and editions.** The two items, the limit, no date for the car; \`npm run store:sync\`; \`hypercarEdition\`; the plaque line "042 / 200"; restore and second phone; owner mode; a player who earned it, bought the regular one, or has a Founder Edition, and every step between.
3. **The Store.** Two cards that a new player understands in five seconds, the free route named in both, the sold-out state, the count only when live and answered, the server silent. Plain words, no pressure. Keep the current look (the menus are restyled later) and the 44 px, 12 px and 4.5:1 floors.
4. **The app's product list and the documents** as the brief says, including exactly what the owner types into App Store Connect for each product.
5. **Tests**: the server proofs; a node test for the editions and states; \`npm run store:check\`; \`npx tsc --noEmit -p .\`; \`npm run build\`; \`GAME_HTML=$PWD/dist/top-speed-ultra.html node tests/regression.mjs --only=store,store-founders,store-live\`; \`tests/founder-extras.mjs\`; \`tests/progress.mjs\`; the iPhone build's store checks in \`tests/app-build.mjs\` if they name these products.
6. **Pictures**: the Store's two cards at 390 x 844 and 844 x 390, and the sold-out state. LOOK at them.

Append a dated entry (Pacific time: \`TZ=America/Los_Angeles date\`) to \`PROJECT_OC_PROGRESS.md\` with the exact results and what is not done. Commit. Your final message: how a purchase runs from tap to number, on the web and in the app, in ten lines; the test results word for word; every existing check you changed; what the owner must do in App Store Connect and Stripe; what is not as the brief says and why.`

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'repair'] },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['must', 'should', 'note'] }, where: { type: 'string' }, problem: { type: 'string' }, howToTrigger: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'howToTrigger', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'findings', 'summary'],
}

phase('Build')
const build = await agent(BUILD, { label: 'build: 200 Founder Editions', model: 'opus', phase: 'Build' })
phase('Review')
const [attack, rules] = await parallel([
  () => agent(`You attack the limited run of 200 Founder Edition cars built for the phone game "OC Ultra". Your goal: sell a 201st, get a number without paying, take or block someone else's number, learn who bought, or make an honest buyer lose money. Assume one of these is possible.
${COMMON}
Change no file in the worktree (your own scripts go in \`${S}/attack/\`). You may run the migrations on a throwaway local Postgres (copy \`server/supabase/tests/run-local.sh\`'s way, on another port) and write your own attack scripts against it.

The builder's report:
---
${build}
---

Try at least: many checkouts at once for the last number, with real parallel connections; a hold expiring while the payment page is open, on the web and in the app; the webhook delivered twice, late, out of order, or after the 200th; a refund racing the numbering; a player holding again and again, or thousands of accounts holding and never paying (the run looks sold out for free); calling each function and table as a visitor, as another player and with a forged hold; reading the count to learn more than the count; a restore on a second phone; Apple paid but the server was down; the same purchase told twice by Apple; the clock on the phone changed; test mode numbers leaking into live. For each thing that works, give the exact steps.`, { label: 'review: attack the limit', model: 'opus', phase: 'Review', schema: FINDINGS }),
  () => agent(`You review the store side of the limited run of 200 Founder Edition cars built for the phone game "OC Ultra", for the owner's rules, the truth of every word, and a buyer's understanding.
${COMMON}
Change no file.

The builder's report:
---
${build}
---

Check \`git diff claude/pursuit-one...HEAD\` and the pictures: (1) every rule in \`CLAUDE.md\` and the brief: no power sold, the two-tune rule for both editions, ages and consent, test mode, nothing offered before it exists, the free route named and still free, the Founders package's own terms untouched; (2) every word a player reads in the Store, the garage, the plaque, the result card, the app's product text and the documents: true, plain, no pressure, the same price everywhere (search for every old "9.99", "Mar 31", "founder window"); (3) each kind of player (nothing, earned, bought the regular, Founder Edition, owner mode, sold out, server silent, test mode) sees the right car, paint, plaque, cards and restore; (4) Apple's rules for a limited product: what the reviewer at Apple would ask, and whether the notes answer it; (5) tests: can each fail, and was any loosened (quote it)?`, { label: 'review: rules, words, states', model: 'opus', phase: 'Review', schema: FINDINGS }),
])
const todo = [attack, rules].filter(Boolean).flatMap((r) => r.findings).filter((f) => f.severity !== 'note')
log(`Reviews: ${todo.length} findings to fix (${todo.filter((f) => f.severity === 'must').length} must)`)
if (!todo.length) return { build, attack, rules, repair: null }
phase('Repair')
const repair = await agent(`You repair the limited run of 200 Founder Edition cars for the phone game "OC Ultra" after two reviews. One round only.
${COMMON}
The builder's report:
---
${build}
---
Reviews: ${attack ? attack.summary : '(the attack review did not return)'} / ${rules ? rules.summary : '(the rules review did not return)'}

Findings:
${JSON.stringify(todo, null, 1)}

Fix every 'must' and every 'should' (or prove one wrong). Turn every successful attack into a test that failed before your fix and passes after. Run all the tests the builder ran again. Update the entry in \`PROJECT_OC_PROGRESS.md\`. Commit. Your final message: each finding fixed or answered, test results word for word, what is left, what the owner must do.`, { label: 'repair: 200 Founder Editions', model: 'opus', phase: 'Repair' })
return { build, attack, rules, repair }
