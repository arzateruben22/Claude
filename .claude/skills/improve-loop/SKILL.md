---
name: improve-loop
description: Run one Spot Me improvement cycle (measure, find bugs and rough edges on a phone-sized screen, fix the top three, verify, log, commit). Use when asked to keep improving, polish, scan for bugs, or between roadmap items.
---

# One improvement cycle

Work from `spot-me/`. A cycle should end with something better, tested, committed, and logged.

## 1. Measure

```sh
npm start &            # if it isn't already serving :8811
npm test               # must stay green
npm run e2e:shots      # browser checks + screenshots in tests/e2e/out/
```

Open the phone and small-phone screenshots of every view and look at them as the owner would on an iPhone.

## 2. Scan (pick what's relevant; go deep on one area per cycle)

- **Breakage:** console errors; a view that doesn't show; a button with no visible result; anything cut off, overlapping or
  scrolling sideways at 320 / 390 / 1280.
- **Flows:** sign in (demo) → post → join → review → log → confirm; every sheet opens, closes with Escape, keeps focus sensible.
- **Parity:** every `demoApi` method has a `liveApi` method and a server action enforcing the same rule (`docs/handoff/FEATURES.md`).
- **Rules and edges:** time zones (sessions in another zone, midnight, DST), empty lists, one item, very long names/gyms/notes,
  full sessions, banned users, signed out vs in, women-only/men-only, Test Days.
- **Trust:** everything in `innerHTML` goes through `esc()`; contact details refused in public text; email/sex never leave
  the server; RLS on every table; rate limits on every write; no-shows moderator-only.
- **App:** offline after one visit, a new release arriving whole (bump `CACHE`), install banner, 16 px inputs, safe areas.
- **Feel:** one primary action per screen, consistent spacing, skeletons instead of "Loading…", reduced motion honoured
  (`docs/handoff/DESIGN.md`).

Write each finding into `docs/handoff/KNOWN_ISSUES.md` with a priority (P0 blocks users or makes a false claim, P1 a real
bug or clear UX problem, P2 polish).

## 3. Fix the top three by impact on the owner's phone

For each: reproduce it (ideally as a failing check in `tests/e2e/smoke.cjs` or a unit test), fix it at the right layer
(the server for rules, both backends for data), and watch the check pass. Keep `js/levels.js` and its server copy identical.

## 4. Verify

`npm test` and `npm run e2e` green; compare before/after screenshots at 390 px; no new console errors.

## 5. Log and ship

- Move fixed items to "Fixed" in `KNOWN_ISSUES.md`; add a line at the top of the Log in `docs/handoff/STATE.md`.
- Commit with a clear message (what the user sees, then why).
- Ship it with the `ship` skill when the batch is worth a release.
- Tell the owner in a few plain lines what changed and what to look at on their phone. Attach a screenshot.
