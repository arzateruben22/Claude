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

**What you do (it is automated: three commands from `spot-me/`, and the script does exactly the steps below):**

```sh
# 1. Check: run the schema twice on a scratch Postgres (NOT Supabase) and probe it as a visitor and as a member.
#    Anything the browser roles can reach that is not on the ALLOWED list in check-schema.mjs fails it. Needs psql. No Postgres handy:  docker run --rm -d --name spotme-check -e POSTGRES_PASSWORD=check -p 5544:5432 postgres:16
node scripts/check-schema.mjs --db=postgres://postgres:check@localhost:5544/postgres

# 2. Dry run (the default): prints every step and what it would send. Only GET requests, nothing is changed.
NODE_USE_ENV_PROXY=1 node scripts/setup-supabase.mjs

# 3. Apply.
NODE_USE_ENV_PROXY=1 MODERATOR_EMAIL=<the owner's address> node scripts/setup-supabase.mjs --apply
```

- **Token:** `SUPABASE_ACCESS_TOKEN` from the environment. In a cloud session the token saved in the credential form for
  `api.supabase.com` is added on the way out by the network proxy and never enters the sandbox: leave the variable unset
  and the script sends a placeholder. `NODE_USE_ENV_PROXY=1` is what makes Node's own `fetch` use that proxy.
- **Allowed hosts in a cloud session:** `api.supabase.com` (every step) and `<project-ref>.supabase.co` (step 9 only).
- **No project picked?** It uses the only project, or the one named `spot-me`; otherwise it lists them (name, ref, region)
  and stops: add `--ref=<ref>` (the 20 small letters in the dashboard address; anything else is refused before any request).
- **Something failed?** It stops at that step, prints what Supabase answered and the exact command to carry on from there.
  Every step is safe to run again. `--only=a,b` / `--skip=a,b` choose steps; `--offline` prints the plan with no request.
  The carry-on command names the settings that came from the environment (`MODERATOR_EMAIL=<your address>` …) without their
  values: put them back in front. A 429 or 5xx answer says to wait and repeat; an answer that moves the request to another
  address (3xx) is never followed, so nothing is sent on.
- **Tests:** `node scripts/test-setup.mjs` runs the script against a pretend Supabase on this machine (no network).
  `node scripts/test-check-schema.mjs --db=postgres://…` tests the schema check on a scratch Postgres (skipped without `--db`).

| # | Step (`--only=` name) | What the script sends |
|---|---|---|
| 1 | `project` | `GET /v1/projects` (the field is `ref`), then `GET /v1/projects/{ref}` every few seconds until `status` is `ACTIVE_HEALTHY` |
| 2 | `schema` | `POST /v1/projects/{ref}/database/query` with `{"query": <all of server/schema.sql>}` (success is **201**). **Refused** unless `check-schema.mjs` passed for this exact file (its fingerprint is in `scripts/.setup-state.json`, kept out of git) or `--schema-unchecked` is given |
| 3 | `auth` | `GET` then `PATCH /v1/projects/{ref}/config/auth`: `external_email_enabled: true`, `site_url` = `SITE_URL`, and `uri_allow_list` (one comma-separated string) gains `SITE_URL` and `SITE_URL/**`. What was already in the list is kept; only the parts that are wrong are sent |
| 4 | `secrets` | `GET` (names and a fingerprint of each value) then one `POST /v1/projects/{ref}/secrets` `[{name, value}]`: `SITE_URL`, `MODERATOR_EMAIL` (from the environment), and `FROM_EMAIL`, `RESEND_API_KEY`, `REMIND_HOURS` only when they are in the environment. A value whose fingerprint shows it is already right is not sent; when the fingerprint is in a form the script does not recognise it says so and sends the same value again (harmless). `CRON_KEY` is not set here: step 6 does it |
| 5 | `functions` | For every folder under `server/functions/` with an `index.ts` (not `_shared`): `POST /v1/projects/{ref}/functions/deploy?slug=<name>`, multipart: a `metadata` field (`{"name", "verify_jwt": false, "entrypoint_path": "supabase/functions/<name>/index.ts"}`) and one `file` part per source file, the entry file plus every relative import, followed recursively into `_shared/`. Success is **201** with the function's details (`slug` = the name); anything else, or a state of `REMOVED`/`THROTTLED`, stops with the CLI fallback below. No CLI download, no Docker |
| 6 | `reminders` | SQL through the same query call: is `pg_cron` / `pg_net` / Vault there (skips with a note if not), `create extension if not exists` for the first two; then the reminder key: the one already in Vault (`spotme_cron_key`) is reused, otherwise `CRON_KEY` from the environment or a new random 43 characters. It goes into the function settings (`POST …/secrets`) and, right after, into Vault (`vault.create_secret` / `vault.update_secret`), each only if it is not already there, so a second run changes nothing; then the commented `cron.schedule` block from the bottom of `schema.sql`, read from the file with the project address filled in |
| 7 | `config` | `GET /v1/projects/{ref}/api-keys`: the `sb_publishable_…` key first; none → `POST …/api-keys` `{"type":"publishable","name":"default"}`; if Supabase refuses, the legacy anon key (`--legacy-key` asks for that one outright). Writes the project URL and that key into `js/config.js` and touches nothing else in the file. A secret or service-role key is never written anywhere |
| 8 | `moderator` | `update public.lifters set role = 'moderator'` for `MODERATOR_EMAIL`, if that member exists. If not: sign in on the site once, then `--only=moderator` |
| 9 | `verify` | `POST https://<ref>.supabase.co/functions/v1/spotme` `{"action":"board"}` with only the public key in the `apikey` header (must answer), the same call again with the key also as `Authorization: Bearer` (the older page style: a refusal is reported as a note, not a failure), and a read-only query that every table in `public` has row level security on |

**What the script can't do, so the owner does (it prints these at the end):**
- **Resend key:** a key typed into the cloud session's credential form can't be read by the script. The owner adds it
  themselves: Supabase dashboard → the project → **Edge Functions → Secrets → Add new secret**, name `RESEND_API_KEY`
  (and `FROM_EMAIL`, e.g. `Spot Me <hello@domain>`). Everything except email works without it. On their own computer
  instead: `RESEND_API_KEY=… FROM_EMAIL=… node scripts/setup-supabase.mjs --apply --only=secrets`.
- **Go live:** commit `js/config.js`, deploy the site (above), sign in on the live site, run the e2e against it, then
  `MODERATOR_EMAIL=… node scripts/setup-supabase.mjs --apply --only=moderator`.
- **CRON_KEY** lives in two places (function secrets and Vault). Step 6 writes both, one right after the other, and reuses
  the key already in Vault, so a failure in another step can't leave them different, and repeating the step mends a
  half-done one. To change it on purpose: `CRON_KEY=<24+ letters, digits, - or _> node scripts/setup-supabase.mjs --apply --only=reminders`.

**If the upload in step 5 is refused,** the script prints the fallback: Supabase's own CLI (v3; a 67 MB download).
`--project-ref` is now `--remote=<ref>`, `--yes` is needed in a script, and the code is found through `supabase/config.toml`
(`[functions.<name>]`, `verify_jwt = false`, `entrypoint = "../server/functions/<name>/index.ts"`), not a symlink:
`npx supabase functions deploy <name> --remote=<ref> --no-verify-jwt --use-api --yes`.

**Checked 2026-12-14** against the operation table inside Supabase CLI 3.6.0 and tested against a pretend Supabase. It
has **not** been run against a real project yet: the first real dry run and apply are the test. The query call takes
`parameters` and `read_only` (both are in the CLI's operation table): values such as the moderator's address and the reminder
key always travel in `parameters`, never inside the SQL text, and if Supabase ever answers that it does not take them, the
script stops and says so rather than writing them into the statement. Success for a query is **201**, as the CLI checks; any
other answer stops the step. How Supabase makes the fingerprint it lists for each secret is not documented: the script
recognises a SHA-256 of the value and otherwise sends the same value again. Supabase changes this API: if a step fails with
404, check it first.

## Email (Resend): needs a domain

1. Domain: Cloudflare dashboard → **Domain Registration → Register Domains** (about $10/year), e.g. `spotme.fit`.
2. Resend: sign up → **Domains → Add Domain** → add the DNS records it shows (one click if the domain is on Cloudflare).
3. **API Keys → Create** (sending access). The owner adds it as the `RESEND_API_KEY` secret themselves: Supabase
   dashboard → **Edge Functions → Secrets** (see above: the setup script can't read a key from the credential form).
   Sign-in emails need it too: until the project has its own sender, Supabase's built-in mail only reaches the
   project's own team, two an hour. Dashboard → **Authentication → Emails → SMTP Settings**: host `smtp.resend.com`,
   port `465`, user `resend`, password = the Resend key, then raise the email rate limit.
4. **Sign-in email (owner, by hand):** Supabase dashboard → **Authentication → Emails → Templates → Magic Link**. Put the
   code in the message next to the link, e.g. `<p>Your Spot Me code: <b>{{ .Token }}</b></p>` above `{{ .ConfirmationURL }}`,
   and do the same in **Confirm signup** (a first sign-in uses that one). The installed iPhone app signs in only with the
   code: a link opens Safari, which has its own storage (scan #1). Check it on the phone: Home Screen app → Sign in →
   type the code.
5. Optional: point the domain at the Worker (Workers → spot-me → Settings → Domains & Routes → Add custom domain) and
   update `SITE_URL` and the auth redirect URLs.

## Photo screening (AWS Rekognition): needs the owner's keys

Gym photos stay "being checked" until these are set. AWS console → IAM → a new user with one inline policy allowing only
`rekognition:DetectModerationLabels` → **Security credentials → Create access key**. The owner adds `AWS_ACCESS_KEY_ID`,
`AWS_SECRET_ACCESS_KEY` and optionally `AWS_REGION` (default `us-west-2`) as Supabase **Edge Functions → Secrets**
themselves; never in chat or the repo. Pending photos are re-screened by the reminders cron.

## Later

- **Web Push:** generate VAPID keys (`npx web-push generate-vapid-keys`); the public key goes in `js/config.js`, the private
  key in Supabase secrets.
- **Stripe:** only after the owner approves payments. Stripe Checkout + webhooks into an edge function; test mode first.
