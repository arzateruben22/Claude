# Spot Me: project memory

Spot Me is a training app for lifters: find a partner at your level, lock in a session, train, log it, review each other.
Static HTML/CSS/vanilla JS modules (no build step, no framework), Halftone Dark style, Supabase backend (Postgres + Deno
edge functions), installable PWA. Read `MASTER_PROMPT.md` for the mission and `docs/handoff/` for everything else.

## Commands (run from this folder)

```sh
npm install            # once: brings in axe-core (dev only, never shipped) for the e2e accessibility checks
npm start              # serve the site on http://localhost:8811 (python3 -m http.server)
npm test               # 436 unit tests: shared rules + both edge functions against a fake database and email
npm run e2e            # 382 browser checks on phone, small-phone and desktop sizes, 70 of them accessibility (needs npm start running)
npm run e2e:shots      # same, and saves screenshots of every view to tests/e2e/out/
SPOTME_URL=https://spot-me.arzateruben22.workers.dev npm run e2e   # smoke-test the live site
npx wrangler deploy    # deploy the static site to Cloudflare Workers (see docs/handoff/CONNECT.md)
```

Playwright missing? `npm i -D playwright && npx playwright install chromium`. Without `npm install` the e2e prints one line and
skips only the accessibility checks (axe-core's WCAG 2.0/2.1 A + AA rules on every view and sheet; serious or critical fails).

## Layout

| Path | What |
|---|---|
| `index.html` | every view and sheet (native `<dialog>`); views are `[data-view-panel]` sections switched by `#hash` |
| `js/board.js` | app shell: routing, partner board, filters, post/join, profile, people, sheets; boots the other modules |
| `js/train.js` | feed, workout log, progress, leaderboards, challenges, messages, moderation |
| `js/online.js` | "Online" strip and "Show me as" (Online / At the gym / Need a spotter) |
| `js/reviews.js` | partner reviews: the 4-step sheet, profile summaries, the 3D review wall |
| `js/helix.js` | "This week's PRs" glass helix on the Feed |
| `js/api.js` | one API, two backends: `demoApi` (localStorage) and `liveApi` (Supabase). Same method names |
| `js/levels.js`, `js/standards.js`, `js/workouts.js` | shared rules, **byte-identical copies** in `server/functions/_shared/` |
| `js/app.js`, `sw.js`, `manifest.webmanifest`, `icons/` | PWA: install prompt, offline, icons |
| `css/style-kit.css` | Halftone Dark tokens and base components (don't fork it; extend in `css/spotme.css`) |
| `server/schema.sql` | the whole database, one re-runnable migration, RLS on every table |
| `server/functions/spotme*/` | edge functions: `spotme` (board, profiles, reviews), `spotme-train` (workouts, feed, mod), reminders, calendar |
| `server/scripts/` | function tests with a mock Postgres/email (`test-policy/mock.mjs`) |
| `tests/e2e/smoke.cjs` | the browser test |
| `scripts/build-worker.py` | fallback deploy: bundles the site into one Worker script when asset upload is blocked |

## Rules that keep it working

- **Demo mode must always work.** `js/config.js` blank = demo. Every feature needs a demo path in `demoApi` and a live path in `liveApi`, plus a server action.
- **The server enforces every rule**; the page only mirrors them. Shared rule files stay byte-identical: after editing `js/levels.js` (or standards/workouts) run `cp js/levels.js server/functions/_shared/levels.js` (a test checks this).
- **Every fix or feature gets a test**: unit (`npm test`) for rules and server actions, a check in `tests/e2e/smoke.cjs` for UI flows.
- **Escape everything** that goes into `innerHTML` with `esc()`. Presence and other members' text is display data, never markup.
- **Phone first.** The owner uses an iPhone. Check 320, 390 and 1280 widths. No sideways scroll, inputs 16px (iOS zoom), tap targets 44px, safe-area insets.
- **Releases:** bump `CACHE` in `sw.js` and add any new `js/`/`css/` file to `SHELL`; run `npm test` and `npm run e2e`; then deploy.
- **CSS class names are global.** Search before you name one (`st-line` already belonged to the review stepper and broke a panel).
- **Privacy:** email, sex and contact details are never sent to other members (contact only to accepted connections). No-show reports go to moderators only. Contact details are refused in posts, notes and reviews.
- **Honesty:** never fabricate testimonials, activity or users on the live site. Demo/sample content is always labelled "Sample".
- **Ask the owner before building anything for payments.** Ideas are in `docs/handoff/ROADMAP.md`.
- **Secrets never go in chat or in the repo.** Use the environment's credential form or env vars. `js/config.js` holds only public values.

## Owner

Casual and direct; sends iPhone screenshots; wants things seamless and good-looking. Give plain-language updates, short
step-by-step instructions with exact menu paths for anything they must do by hand, and tell them what to check on their phone.
