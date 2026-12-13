# Project OC (OC Ultra): guide for other coding agents (Codex / ChatGPT and others)

This folder is the whole game. The full project rules live in `CLAUDE.md` in this folder: read it first and follow
it. It applies to any agent, not only Claude. The short version:

- **Read first:** `CLAUDE.md`, `PROJECT_OC_HANDOFF.md` (what is in flight), `PROJECT_OC_PROGRESS.md` (what is done and
  how it was checked), `owner-refs/DECISIONS.md` (the owner's own words; newest at the end).
- **Stay in this folder.** The repository root is a separate client website (Taqueria Los Güeros): never edit it for
  game work. `../top-speed-oc/` holds old versions: leave them.
- **Branches.** Work on your own branch (for example `codex/<topic>`), never directly on `claude/pursuit-one` or
  `main`. Open a pull request into `claude/pursuit-one` so the work can be reviewed and merged.
- **Build and test.**
  - `npm install && npm run build` writes `dist/artifact.html` (the full game, one file).
  - Vega & Vinnie's alone: `npx vite build --config src/onfoot/vite.sportsbar.config.ts`.
  - Website: `npm run site` writes `dist/site/`; iPhone app build: `npm run build:ios`.
  - Tests are Playwright in headless Chromium (`--use-angle=swiftshader`): `npm test -- --only=<groups>` and
    `node tests/sportsbar.mjs --only=<groups>`. Run the groups your change touches; the full suite takes over an hour.
  - Renders/screenshots go in `tests/out/` (git-ignored).
- **Rules that always hold** (details in `CLAUDE.md`): the store stays in test mode; never sell power or credits; no
  loot boxes or premium currency; ads only as the owner set them (iPhone app, billboards and an opt-in continue); our
  own brands only (no real car brands, logos or team marks); honest claims (multiplayer and live weather are not
  claimed); original or licensed audio only; never copy Google Maps data; purchases 13+.
- **Owner material** (photos, references, decisions) is saved under `owner-refs/` in the same change it arrives.
- **Log results** in `PROJECT_OC_PROGRESS.md` (never invent a result) and update `PROJECT_OC_HANDOFF.md`.
- Never put API keys, tokens or personal details in the repository.
