# Connecting accounts and deploying

Secrets never go in chat or in the repo. In a cloud session, ask for each one with the environment's secure credential
form (it injects the key for that host). Locally, use env vars or the tool's own login. `js/config.js` holds only public values.

## What exists

| Service | Status | Notes |
|---|---|---|
| GitHub | `schflrr/claude`, branch `claude/great-mayer-al2lz8`, folder `spot-me/` | Connect the same GitHub user to this Claude account to reach it, or create a new private repo from this zip |
| Cloudflare | Worker `spot-me` on the owner's account, account ID `ff0679aa3bb9030159144789e19f8cce` | https://spot-me.arzateruben22.workers.dev |
| Supabase | not created | step 2 of the launch |
| Resend | not created | needs a domain first |

## Cloudflare (deploy the site)

- **Locally:** `npx wrangler login` (opens a browser), then from `spot-me/`: `npx wrangler deploy`. `wrangler.jsonc` serves
  the folder as static assets; `.assetsignore` keeps `server/`, `scripts/`, docs and tests off the public site.
- **In a cloud session:** the owner creates a token: Cloudflare dashboard → profile icon → **My Profile → API Tokens →
  Create Token → "Edit Cloudflare Workers" template** → Continue → Create. Ask for it with the credential form for
  `api.cloudflare.com`, and set `CLOUDFLARE_ACCOUNT_ID=ff0679aa3bb9030159144789e19f8cce`.
- **If the asset upload fails** (it did behind one session's proxy): `python3 scripts/build-worker.py && (cd .worker && npx wrangler deploy)`
  bundles every file into one Worker script. Same URL, same result.
- **After deploying:** `curl -sI https://spot-me.arzateruben22.workers.dev/ | head -1` should be 200, then
  `SPOTME_URL=https://spot-me.arzateruben22.workers.dev npm run e2e`.
- Every release: bump `CACHE` in `sw.js` (and add new files to `SHELL`) so installed apps pick it up on the next launch.

## Supabase (step 2: not done yet)

**What the owner does (walk them through it, one step at a time):**
1. Sign up at supabase.com.
2. **New project:** name `spot-me`; generate a database password and save it in a password manager; pick the region
   closest to them; Create.
3. **Access token:** avatar (top right) → **Account preferences → Access Tokens → Generate new token**, name it `spot-me`.
   Then reply "done" and you open the credential form for `api.supabase.com`.

**What you do (automate it as `scripts/setup-supabase.mjs`, with a dry run that prints each step):**
1. Find the project ref: `GET https://api.supabase.com/v1/projects` (Bearer token).
2. **Schema:** first on a throwaway project or a local Postgres (`docker run postgres` / `npx supabase start`) to catch
   errors, then production: `POST /v1/projects/{ref}/database/query` with `{"query": <server/schema.sql>}`. It's re-runnable.
3. **Auth:** email sign-in on; site URL and redirect URLs = the live site
   (`PATCH /v1/projects/{ref}/config/auth` with `site_url` and `uri_allow_list`).
4. **Secrets:** `POST /v1/projects/{ref}/secrets` with `RESEND_API_KEY`, `FROM_EMAIL` ("Spot Me <hello@domain>"),
   `SITE_URL`, `MODERATOR_EMAIL`, `CRON_KEY` (24+ random characters), optional `REMIND_HOURS`.
5. **Functions:** the Supabase CLI expects `supabase/functions/<name>/`, but the code lives in `server/functions/`. From
   `spot-me/`: `mkdir -p supabase && ln -sfn ../server/functions supabase/functions`, then for each of `spotme`,
   `spotme-train`, `spotme-reminders`, `spotme-calendar`:
   `SUPABASE_ACCESS_TOKEN=… npx supabase functions deploy <name> --project-ref <ref> --no-verify-jwt`
   (add `--use-api` if Docker isn't available). Untested so far: confirm and fix the README if it differs.
6. **Reminders:** store `CRON_KEY` in Vault and run the commented `cron.schedule` block at the bottom of `schema.sql`.
7. **Config:** `GET /v1/projects/{ref}/api-keys` → put the project URL and the publishable/anon key in `js/config.js`
   (both public). Commit, deploy, then sign in on the live site and run the e2e against it.
8. Make the owner a moderator: `update lifters set role = 'moderator' where email = '<their email>';`

Check the endpoints against Supabase's current Management API docs before relying on them; they change.

## Email (Resend): needs a domain

1. Domain: Cloudflare dashboard → **Domain Registration → Register Domains** (about $10/year), e.g. `spotme.fit`.
2. Resend: sign up → **Domains → Add Domain** → add the DNS records it shows (one click if the domain is on Cloudflare).
3. **API Keys → Create** (sending access) → credential form → set as the `RESEND_API_KEY` Supabase secret.
4. Optional: point the domain at the Worker (Workers → spot-me → Settings → Domains & Routes → Add custom domain) and
   update `SITE_URL` and the auth redirect URLs.

## Later

- **Web Push:** generate VAPID keys (`npx web-push generate-vapid-keys`); the public key goes in `js/config.js`, the private
  key in Supabase secrets.
- **Stripe:** only after the owner approves payments. Stripe Checkout + webhooks into an edge function; test mode first.
