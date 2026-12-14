# Start here

This folder is the whole Spot Me app plus everything another Claude needs to keep building it.

## What's inside

| File | For |
|---|---|
| `MASTER_PROMPT.md` | **paste this into Claude as your first message** |
| `CLAUDE.md` | project notes Claude Code reads automatically when it opens this folder |
| `docs/handoff/` | the current state, feature map, known bugs, roadmap (finding a partner, lock-in), design, account setup |
| `docs/handoff/screens/` | screenshots of every screen as of the handoff |
| `docs/handoff/components/` | every 21st.dev component prompt you pasted, word for word, and what each became |
| `.claude/skills/` | two routines Claude can run: `improve-loop` (find and fix, repeat) and `ship` (release) |
| `tests/e2e/smoke.cjs` | 36 automatic checks in a real browser |
| everything else | the app (`index.html`, `css/`, `js/`), the backend (`server/`), and scripts |

## Use it with your other Claude account

**Option A: Claude Code on your computer (easiest)**
1. Unzip this folder somewhere you'll keep it.
2. Open Claude Code (the desktop app, or `claude` in a terminal) in the `spot-me` folder.
3. Pick the model you want in the model menu (or type `/model`).
4. Open `MASTER_PROMPT.md`, copy all of it, paste it as your first message.

**Option B: Claude Code on the web (works from your phone)**
1. Put the code on GitHub in a **private** repository: either the one it's already in (`schflrr/claude`, folder `spot-me`),
   or a new one. This folder is already a git repository with the full history, so from a terminal:
   `git remote add origin <your new repo URL> && git push -u origin main`.
2. In your other account, open claude.ai/code, connect GitHub when it asks, and start a session on that repository.
3. Pick the model, then paste `MASTER_PROMPT.md` as your first message.

## Keys it will ask you for (never paste them in chat; it opens a secure form)

- **Cloudflare** (to update the live site): Cloudflare → My Profile → API Tokens → Create Token → "Edit Cloudflare Workers".
- **Supabase** (real accounts and data): supabase.com → Account preferences → Access Tokens → Generate new token.
- **Resend** (email), later, after you buy a domain.

Your live site keeps running the whole time: https://spot-me.arzateruben22.workers.dev
