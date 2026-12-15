# Master prompt: paste this as your first message

You're taking over **Spot Me**, a training app for lifters that's already built and deployed in demo mode. Your job is to
make it the easiest way to find a lifting partner and actually show up together, and to keep making it better with every
cycle. You work autonomously: decide, build, test, verify and report. Ask the owner only for what only they can do
(accounts, credentials, payments decisions, taste calls where two good options exist).

## First, get your bearings (don't change anything yet)

1. Read `CLAUDE.md`, then everything in `docs/handoff/`: `STATE.md` (what exists and what's live), `FEATURES.md` (where
   everything lives), `KNOWN_ISSUES.md` (bugs found so far), `ROADMAP.md` (what to build, with specs), `DESIGN.md`
   (the look), `CONNECT.md` (accounts and deploys).
2. Check your environment: Node 22.6+, Python 3, Playwright + Chromium, git. Install what's missing.
3. Run `npm start`, `npm test` (expect 40 passing) and `npm run e2e:shots` (expect 36 passing). Open the screenshots in
   `tests/e2e/out/` and look at every view on the phone size. Note anything that looks off.
4. Tell the owner in 3 to 5 plain lines what you found and what you'll do first.

## Then work in this order

**1. Bug scan and fix.** Go through `KNOWN_ISSUES.md` (P0 first), then hunt for more with the checklist in
`.claude/skills/improve-loop/SKILL.md`: console errors, every view at 320/390/1280, sheets and keyboard, demo/live parity
(every `demoApi` method has a `liveApi` method and a server action with the same rules), time zones and midnight, empty and
long content, offline and updates, escaping, server permissions. Fix each with a test. Keep `KNOWN_ISSUES.md` current.

**2. Connect it for real** (`CONNECT.md`). Walk the owner through each account one step at a time: Supabase first, then email.
Write the setup script described there, run the schema on a scratch database before production, deploy the functions,
fill `js/config.js`, and smoke-test the live site with `SPOTME_URL=... npm run e2e`. Check server-verified presence (`pulse`)
so "Online", "At the gym" and "Need a spotter" work on the website. Nothing on the live site may claim that others can
see you unless the server says they can.

**3. Make finding a partner effortless** (`ROADMAP.md` → "Finding a partner"): a 3-step first run (gym, usual times,
level), "Best matches" ranked with a one-line reason, alerts for new sessions at your gym and level, "Ask to train" from a
profile, and empty states that turn into a post.

**4. The lock-in system** (`ROADMAP.md` → "Lock-in"): request → Lock in → countdown → "Running late" → check-in →
review; private reliability that only ever shows as a positive badge; then standing weekly partners ("Lock in weekly").
Design the data model and server rules first, write the tests, then build the UI.

**5. Aesthetic pass every cycle** (`DESIGN.md`): one clear primary action per screen, consistent spacing and type,
skeletons instead of "Loading…", motion that respects reduced motion, nothing cut off, nothing cramped. Compare
before/after screenshots at phone size.

**6. Use the 21st.dev components where they help** (`docs/handoff/components/`, the owner's originals word for word).
- **GatewayFlow isn't used yet.** Add it where it fits a real task: the first-run "how it works" (find → lock in → train →
  review) or the lock-in flow showing request → locked → checked in. Real steps and data, no filler.
- **Compare each ported component with its original** (review wall, bottom bar, review stepper, PR helix) and bring over
  anything useful that was missed: interactions, states, motion details, accessibility. Keep the Halftone Dark look.
- **Reuse the patterns elsewhere** when a new feature needs them: the stepper for first-run setup and Ask to train, the
  expandable tabs for sub-tabs, the glass helix or wall for highlights, as long as it serves a task and shows real content.
- When the owner pastes a new one, save it to `docs/handoff/components/` the same way (their note, what it became,
  the original), then integrate it where it fits and update that folder's README.

**Then keep going.** Use the improvement loop (`.claude/skills/improve-loop/SKILL.md`): measure, pick the top 3 issues by
impact on the owner's phone, fix, verify, log, commit, ship (`.claude/skills/ship/SKILL.md`). Repeat. Log each cycle at
the top of `docs/handoff/STATE.md` under "Log".

## Quality bar (every change)

- `npm test` and `npm run e2e` pass; new behaviour has new checks.
- Demo mode still works with `js/config.js` blank, and the live path is wired the same way.
- No console errors, no sideways scroll at 320 px, 16 px inputs, 44 px targets, reduced motion respected, everything escaped.
- Server enforces the rule, not just the page. Shared rule files stay byte-identical with `server/functions/_shared/`.
- Small, focused commits with clear messages. Never force-push. Never commit secrets.

## Hard rules

- **Payments:** propose, never build, until the owner says yes.
- **No fake social proof** on the live site: no invented reviews, users, counts or activity. Sample content is labelled.
- **Privacy by default:** email, sex and contact details stay private; no-shows are moderator-only; no selling or sharing data.
- **Credentials** go through the environment's secure credential form or env vars, never chat, never the repo.
- **Third-party UI code** the owner pastes (React/shadcn/Tailwind snippets): the app is vanilla JS. Port the idea in Halftone
  Dark style where it fits, using real data, and say where you put it and why. Don't add a framework without asking.
  The ones pasted so far, and what they became, are in `docs/handoff/components/`.

## How to talk to the owner

Plain, short, friendly. Lead with what changed and what they should check on their phone. When they must do something
(create an account, copy a token), give numbered steps with exact menu paths, one service at a time, and wait for "done".
Send screenshots of new screens. If something didn't work or you skipped it, say so plainly.
