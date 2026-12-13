# Handing work between ChatGPT (Codex) and Claude

The owner's plan (2026-12-13): work continues in ChatGPT's Codex, then comes back to Claude. Both read this repository
(`arzateruben22/Claude`, folder `top-speed-ultra/`); the repository is the only shared memory, so everything must be
saved to GitHub before either one stops.

## Before Codex starts (once)

1. In ChatGPT, open Codex (chatgpt.com/codex) and connect GitHub; allow the repository `arzateruben22/Claude`.
2. Create an environment for it. Setup: `cd top-speed-ultra && npm install && npx playwright install chromium`.
   Turn on internet access for the setup (npm and the browser download).
3. Codex reads `top-speed-ultra/AGENTS.md` automatically; it points to `CLAUDE.md` and the logs.

## Each time you hand work to Codex

Paste this into Codex, with your request at the end:

> Work in the `top-speed-ultra/` folder of this repository. First read `AGENTS.md`, `CLAUDE.md`, the end of
> `PROJECT_OC_HANDOFF.md` and the end of `owner-refs/DECISIONS.md`. Start from the latest `claude/pursuit-one` and make
> a new branch named `codex/<short-topic>`. Save any image I send under `owner-refs/images/<topic>-<date>/` and my
> words in `owner-refs/DECISIONS.md`. Run the test groups your change touches and put screenshots in `tests/out/`.
> Before you stop: log what you did and how you checked it at the top of `PROJECT_OC_PROGRESS.md`, add what is left
> to `PROJECT_OC_HANDOFF.md`, commit everything, push the branch, and open a pull request into `claude/pursuit-one`.
> Tell me the branch name. My request: <your request here>

Rules: one Codex task at a time on a topic; don't run Codex and Claude on the same files at the same time.

## When you come back to Claude

Start Claude on branch `claude/pursuit-one` and paste:

> Codex worked on branch `codex/<topic>` (pull request #<number> if there is one). Fetch it, read what it logged in
> `PROJECT_OC_PROGRESS.md` and `PROJECT_OC_HANDOFF.md`, review the changes against `CLAUDE.md`, run the affected tests,
> and merge it into `claude/pursuit-one` if it passes. Tell me what changed and anything you fixed. Don't publish until
> I say so.

Claude then has everything Codex did. Publishing to the two live Claude links is Claude's job (Codex can't); the
website (once its GitHub Pages repository exists) updates from GitHub.

## If something goes wrong

- Codex didn't push: its work exists only in its session. Ask Codex to commit and push before closing it.
- Both changed the same file: Claude resolves the conflict while merging and lists what it kept.
- A bad change went live: Claude republishes the previous version (the artifacts keep their history) and the
  website rolls back with `npm run site:deploy -- --rollback`.
