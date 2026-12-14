---
name: ship
description: Release Spot Me (run the tests, bump the app cache, deploy to Cloudflare, verify the live site, commit and push, tell the owner what to check). Use when a batch of changes is ready to go live.
---

# Ship a release

From `spot-me/`:

1. **Green first:** `npm test` and `npm run e2e` (with `npm start` running). Stop and fix if anything fails.
2. **Cache:** bump `CACHE` in `sw.js` (`spotme-vN` → `spotme-vN+1`). Add any new `js/` or `css/` file to `SHELL`.
3. **Shared rules:** `cmp js/levels.js server/functions/_shared/levels.js` (same for `standards.js`, `workouts.js`).
4. **Docs:** README if behaviour changed; the Log in `docs/handoff/STATE.md`; `docs/handoff/FEATURES.md` for new features.
5. **Deploy the site:** `npx wrangler deploy`. If the asset upload fails: `python3 scripts/build-worker.py && (cd .worker && npx wrangler deploy)`.
   Credentials: `docs/handoff/CONNECT.md`.
6. **Server changes?** Re-run `server/schema.sql` (it's re-runnable) and redeploy the changed functions; test on a scratch
   project first if the schema changed.
7. **Verify live:** `curl -sI https://spot-me.arzateruben22.workers.dev/ | head -1` is 200, then
   `SPOTME_URL=https://spot-me.arzateruben22.workers.dev npm run e2e`.
8. **Commit and push** (never force-push).
9. **Tell the owner:** what's new in plain words, what to check on their phone, and that an installed app updates when
   it's fully closed and reopened.
