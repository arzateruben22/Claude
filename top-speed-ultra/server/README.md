# OC Ultra store: the server, and how to go live

## Private rooms

The owner test uses [Cloudflare rooms](rooms/README.md) for positions. Supabase provides identity and the private moderation tables in `0011_rooms.sql`. Applying that schema does not enable rooms. The game has no production connection. See the [Free Drive checks](drive/README.md) before testing a map revision.

The store in the game runs in **TEST MODE** until you finish every step below and decide to switch it on. In test
mode nothing is charged, the card form takes Stripe's test cards only, and nothing leaves the player's browser. This
folder is everything the live store needs on the server side. **Nothing here is deployed yet.**

```
server/
  README.md                                    this file: the go-live steps, in order
  supabase/
    config.toml                                function settings for the Supabase CLI (both functions check their own auth)
    .env.example                               the function secrets to set (copy to .env, never commit .env)
    migrations/0001_oc_ultra_store.sql         the tables and their row-level security
    migrations/0002_founder_serials.sql        the OC Hypercar Founder Edition's numbers
    migrations/0008_founder_200.sql            the run of 333: the limit, the holds, the public count, settling a payment
    functions/create-checkout/index.ts         starts a purchase: checks the player and the item, holds a number, opens Stripe Checkout
    functions/stripe-webhook/index.ts          Stripe tells us what was paid, refunded or cancelled; this writes it down
    functions/_shared/catalog.json             the server's own copy of the catalog (npm run store:sync; never by hand)
    functions/_shared/store.ts                 catalog rules, Supabase and Stripe calls (fetch only, no SDKs)
    functions/_shared/cars.ts                  the OC Hypercar: holding a number, settling a payment (Stripe's or Apple's)
    functions/_shared/paid.ts                  what a paid Stripe checkout becomes; asking Stripe about one it said nothing of
    functions/_shared/stripe-signature.ts      the webhook signature check (Web Crypto)
    functions/_shared/form.ts                  Stripe's form encoding
    tests/run-local.sh                         optional: run the migrations on a throwaway local Postgres and probe their security
    tests/founder-run.mjs                      optional: the 333, the holds, the count and Apple, through the real functions
    tests/serial-webhook.mjs                   optional: the numbers through retries, refunds and races
```

The game side is `src/store/` (config, account, entitlements, payments, locker) and `src/ui/Store.tsx`. The game's
build reads three settings (`../.env.example`). How it fits together:

```
 game (browser)                                Supabase (free)                         Stripe
 ───────────────                               ───────────────                         ──────
 Store → Sign in ─── magic link email ───────▶ Auth (sends the link via Resend)
 Buy ── token + sku only ───────────────────▶ create-checkout ── price from its own ──▶ Checkout Session
     ◀──────────────── { url } ──────────────                     catalog copy
 → Stripe's hosted page (card, Apple Pay, Google Pay) ─────────────────────────────────▶ charge
 ◀── back to the game ?checkout=success ─────────────────────────────────────────────── 
                                               stripe-webhook ◀── signed event ──────── checkout.session.completed
                                               → purchases + entitlements rows
 game reads its entitlements (own rows only) ◀─ entitlements table (row-level security)
```

### The 333 Founder Editions: a purchase from tap to number

1. **Buy** → `create-checkout` checks the player, then asks the database for a **hold** (`take_hold`): numbers given out,
   plus everybody's holds, never pass 333. No hold, no payment page. "All 333 are taken" is said only when 333 numbers have
   been given out; while the last ones are only being paid for, the store says that and offers Try again.
2. With a hold, it opens Stripe's page, set to close after **31 minutes** (Stripe allows nothing under 30). The hold lasts
   **45 minutes**, so it always outlives the page. One hold and one open page a player: tapping Buy again gives the same
   page back.
3. The player pays → Stripe calls `stripe-webhook` → the database settles it in one transaction (`settle_purchase`): it
   uses the hold, gives the next number (1 to 333), and writes the car, the plaque and the paint with that number.
4. The game reads the number back: "042 / 333". The same player gets the same number on any device they sign in on.
5. If they don't pay, the number goes back: at once when they come back from Stripe or when Stripe says the page expired
   (`checkout.session.expired`). If no word comes within 45 minutes (your webhook is down, or set up wrong), the number
   stays kept and the server asks Stripe about that page the next time anybody opens the store or taps Buy: expired gives
   the number back, **paid gives it to the player who paid**. So nobody who paid loses their number to somebody later.
6. A payment that still finds no number is refused and **refunded in full**, like a second Founder Edition for the same
   player. In the app Apple gives the refunds: there the player gets the
   regular OC Hypercar at once, sees how to ask Apple, and you find the payment with `select * from apple_no_number;`
   (SQL Editor).
7. A refund retires the number. It is never sold again: "333 made" counts numbers given out. A card dispute the player wins
   (`charge.dispute.closed`, lost by you) counts as a full refund.
8. Nobody can sit on numbers: ten payment pages a player a day, and no more than about an hour and a half of unpaid ones.
   A page that Stripe couldn't open doesn't count.

**Test purchases never take a number.** With Stripe's test keys (and in Apple's sandbox) all of the above runs in a run of
its own, `hypercar-founder:test`, with its own counter and holds; the plaque reads TEST and the real count doesn't move. So
you can rehearse everything, the sold-out state too, before going live.

What it costs: Supabase Free is $0 (it pauses after a week with no activity; see step 10). Stripe has no monthly fee
and takes 2.9 % + 30¢ per successful US card charge. Resend (the sign-in email sender) is free up to 3,000 emails a
month and 100 a day. A domain is about $10 a year and is effectively needed for sign-in email (step 3). These figures
are from `PROJECT_OC_MONETIZATION.md` §5 and §7 (checked 2026-10-16); check them again at launch.

**Keys, once, before you start.** The publishable/anon key is public by design and goes in the game. The
**service-role key, any secret key, the Stripe secret key and the webhook secret never go in the game, in chat, in a
screenshot or in git.** They live in Supabase's function secrets only. If one leaks, roll it in the dashboard.

You'll type commands in a terminal, in the `top-speed-ultra` folder. The Supabase CLI runs through `npx` (nothing to
install in the project): the first run downloads it.

---

## 1. Create the Supabase project (free)

1. Go to supabase.com, sign in (GitHub sign-in is fine), and click **New project**.
2. Name: `oc-ultra`. Region: **West US** (the one closest to Orange County). Set a database password and save it in
   your password manager. Plan: **Free**.
3. Wait for it to finish setting up (a minute or two).

**It worked when** Project Settings → API (it may be called "Data API" or "API Keys") shows a **Project URL** like
`https://abcdefghijkl.supabase.co` and an **anon** (or **publishable**, `sb_publishable_…`) key. The 12 letters in the
URL are your **project ref**. Write the URL and the ref down; you need them below.

## 2. Run the migration

1. In the Supabase dashboard, open **SQL Editor** → **New query**.
2. Open `server/supabase/migrations/0001_oc_ultra_store.sql` in a text editor, copy all of it, paste it in, and
   click **Run**. It is safe to run twice.
3. Then the same with `server/supabase/migrations/0002_founder_serials.sql`: the OC Hypercar Founder Edition's
   numbers (a counter per numbered sku, the `serials` ledger, a `serial` column on `entitlements`, and a trigger that
   retires a refunded number). Also safe to run twice.
4. Then `server/supabase/migrations/0008_founder_200.sql`: 333 Founder Editions, ever. It needs only 0001 and 0002 (run
   0003 to 0007 before it if you are setting up the Ultra accounts too). It puts the limit on the counter and the ledger,
   adds the holds (`serial_holds`), the functions only the server may call (`take_hold`, `hold_page`, `release_hold`,
   `late_pages`, `take_back`, and `settle_purchase`, which takes the place of 0002's `assign_serial`), the public count
   (`founder_left`), your list of Apple payments that got no number (`apple_no_number`), the run at a glance
   (`founder_watch`) and the go-live clean-up (`clear_test_items`). Run it before you deploy the functions: every purchase uses it. Also safe to run twice.

**It worked when** the editor says "Success. No rows returned", and **Table Editor** lists `profiles`, `purchases`,
`entitlements`, `waitlist`, `invite_codes`, `serial_counters`, `serials`, `serial_holds` and `apple_no_account`, each marked **RLS enabled** (no
"RLS disabled" warning). `serial_counters` has two rows, `hypercar-founder` and `hypercar-founder:test`, each with `next` 1
and `cap` 333. The first row's cap can't be changed: the table refuses.

Optional checks (if you have Postgres 16 on your computer; no account and no key needed):

- `server/supabase/tests/run-local.sh` runs every migration twice on a throwaway local database and tries every read, write
  and call a player or a stranger must not be able to make. It prints each as `refused` and ends with `PASS`.
- `node server/supabase/tests/founder-run.mjs` runs the real `create-checkout`, `stripe-webhook` and Apple functions through
  the whole run: 333 numbers to 333 purchases and the 334th refused everywhere, fifty players at once for the last one,
  holds that run out, second payments, late payments, refunds, test purchases, and the count; then the attacks a review tried
  (a run blocked by accounts that never pay, a Stripe outage, a silent webhook, a dispute, two events at one moment).
- `node server/supabase/tests/serial-webhook.mjs` checks the numbers through retried and concurrent deliveries, refunds that
  arrive first, and refunds racing the numbering.

Before live mode, one optional hardening (not built; `PROJECT_OC_MONETIZATION.md` §12): call `restore()` at boot
when a player is signed in, so a locally edited cache can't keep the OC Hypercar or show a made-up number past the
next launch.

## 3. Sign-in email: settings and a mail sender

Supabase's built-in email only sends to your own team (2 an hour), so players can't sign in until you add a sender.

1. **Authentication → URL Configuration.**
   - **Site URL**: the game's address, for example `https://<org>.github.io/` (the hosting plan is
     `PROJECT_OC_LAUNCH_90.md` F4).
   - **Redirect URLs**: add the game's page with a wildcard, for example `https://<org>.github.io/**`. Sign-in links
     come back to the page the player was on, with `?store=signin`. A URL that isn't listed here is not an error:
     Supabase sends the player to the Site URL instead (reported by a third-party write-up, checked 2026-10-16;
     verify at launch), so the link still signs in but may land on a different page.
2. **Authentication → Sign In / Providers → Email**: email sign-in on. Magic links need no password.
3. **A sender (Resend, free).** Make an account at resend.com, add your domain and the DNS records it shows (at your
   domain registrar), wait for "Verified", then create an API key. In Supabase, **Authentication → Emails → SMTP
   Settings**: turn on custom SMTP. Host `smtp.resend.com`, port `465`, user `resend`, password = the Resend API key,
   sender `signin@<your domain>`, sender name `OC Ultra`. Turn Resend's click tracking **off** (tracking rewrites the
   link and can break it).

**It worked when** you sign in from the game (step 8) with an email address that is *not* on your Supabase team and
the link arrives within a minute.

## 4. Create the Stripe account, in test mode

1. Go to dashboard.stripe.com/register and create the account. **Don't activate payments yet.** Keep the
   **Test mode** switch (top right) on for every step until step 10.
2. **Settings → Business → Customer emails**: turn on **Successful payments** and **Refunds**, so Stripe emails every
   receipt.
3. **Settings → Public details**: statement descriptor `OC ULTRA` (TODO: or your legal name), support email (TODO).
4. **Developers → API keys**: copy the **Secret key** (`sk_test_…`). You need it in the next step. Never paste it
   anywhere else.

**It worked when** the dashboard shows the orange "Test mode" banner and the secret key starts with `sk_test_`.

## 5. Set the function secrets

1. Copy `server/supabase/.env.example` to `server/supabase/.env` and fill it in:
   - `STRIPE_SECRET_KEY`: the `sk_test_…` key from step 4.
   - `STRIPE_WEBHOOK_SECRET`: leave as is for now; step 7 gives you this.
   - `SITE_URL`: the exact page players play on, for example `https://<org>.github.io/` (Stripe sends players back
     here).
   - `ALLOWED_ORIGINS`: the site's origin, for example `https://<org>.github.io` (no path). Comma-separate several. For the
     iPhone app add `capacitor://localhost`: it asks this server to hold a Founder Edition's number.
2. In a terminal, in `top-speed-ultra/server`:
   ```
   npx supabase@latest login
   npx supabase@latest link --project-ref <your project ref>
   npx supabase@latest secrets set --env-file supabase/.env
   ```
   Supabase gives every function `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` by itself; don't
   set those. (If your project only has the newer secret keys, set `STORE_SERVICE_KEY` to the `sb_secret_…` key.)

**It worked when** `npx supabase@latest secrets list` shows `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SITE_URL`
and `ALLOWED_ORIGINS` (the values stay hidden).

## 6. Check and deploy the sandbox functions

In `top-speed-ultra`:

```
npm run store:sync                 # catalog, Ultra wallet rules and settings version
npm run store:check                # review the generated files before deployment
cd server
npx supabase@latest functions deploy create-checkout --no-verify-jwt
npx supabase@latest functions deploy stripe-webhook --no-verify-jwt
npx supabase@latest functions deploy ultra-wallet --no-verify-jwt
npx supabase@latest functions deploy apple-notifications --no-verify-jwt
```

For the two Ultra account functions, first follow [the sandbox account instructions](supabase/ULTRA_ACCOUNTS.md).
Apply 0003 and 0004 in order. If 0003 was previously applied in a test project, run the updated idempotent script
again for pending approvals and held payments. The wallet verifies bearer tokens through Auth. Apple notifications
require signed App Store messages. Leave Ultra checkout closed outside the dedicated sandbox.

The functions verify their own callers. `create-checkout` checks the player's sign-in itself (it asks Supabase Auth
who the token belongs to), which works with the old and the new API keys. `stripe-webhook` is called by Stripe, which
has no Supabase token: the Stripe signature is its check. (`config.toml` says the same, for the CLI.)

**It worked when** opening `https://<ref>.supabase.co/functions/v1/create-checkout` in a browser shows
`{"livemode":false,"on_sale":[ …skus… ]}` with the items you expect, and no `left` (the count of Founder Editions is told only
with live keys). Re-run sync, review the diff, run checks and redeploy affected functions after changes to the catalog, wallet rules or settings version.

## 7. Add the webhook endpoint in Stripe

1. Stripe dashboard (still in Test mode) → **Developers → Webhooks** → **Add endpoint** (it may be called "Add
   destination").
2. Endpoint URL: `https://<ref>.supabase.co/functions/v1/stripe-webhook`.
3. Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`,
   `charge.refunded`, `charge.dispute.closed`, `customer.subscription.deleted`. Nothing else is needed (anything else is
   answered 200 and ignored). (`checkout.session.expired` gives an unpaid Founder Edition's number back as soon as its page
   closes. Without it, the server asks Stripe itself, 14 minutes later at the earliest. `charge.dispute.closed` takes the items
   back when a player gets their money through their bank: without it they would keep both.)
4. Open the endpoint, reveal the **Signing secret** (`whsec_…`), put it in `server/supabase/.env` as
   `STRIPE_WEBHOOK_SECRET`, then in `top-speed-ultra/server`:
   ```
   npx supabase@latest secrets set --env-file supabase/.env
   npx supabase@latest functions deploy stripe-webhook --no-verify-jwt
   ```

**It worked when** the endpoint's **Send test event** with `checkout.session.completed` shows a **200** response
(Stripe's sample event has no player in it, so the body says `"ignored"`). A request without a signature should fail:
`curl -X POST https://<ref>.supabase.co/functions/v1/stripe-webhook -d '{}'` answers `400 {"error":"bad signature"}`.

## 8. Set the game's settings and rebuild

1. Copy `top-speed-ultra/.env.example` to `top-speed-ultra/.env.production.local` (git ignores it) and fill in:
   ```
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<the anon or publishable key from step 1>
   VITE_PAYMENTS_LIVE=true
   ```
   Only the anon or publishable key, ever. Vite bakes every `VITE_` value into the page for anyone to read.
2. `npm run build`, then deploy `dist/top-speed-ultra.html` to the game's website the usual way.
3. The Claude artifact preview (`dist/artifact.html`) should stay in test mode: build it **without** this file (move
   `.env.production.local` aside, `npm run build`, republish, move it back).

**It worked when** the Store on the game's website says **Secure checkout** where it said **Test mode**, and the
checkout sheet's button says "Checkout" instead of "Pay … (test)".

### The Tempesta from cases (migration 0006)

Apply `server/supabase/migrations/0006_tempesta_legacy.sql` once, in the same deploy as the `ultra-wallet` function
that reads it, and before any game build with the Tempesta in cases reaches accounts. It records, once, every account
whose cloud save already showed the Tempesta (in the garage, its unlock announced, or 150+ active miles); `ultra-wallet`
then grants the car into that account's wallet before any case opens, so a case never hands it over as the guaranteed
item. Saves written after the migration never add to the list. Re-running the file changes nothing.

### Optional Showcase links and Photo Mode

Keep checkout in test mode while setting up sharing. Install Accounts (8D) first, with migrations
0001 through 0004. Apply `server/supabase/migrations/0005_ultra_showcase.sql` and deploy
`ultra-showcase` from the same checkout as the game. The function accepts anonymous reads by
bearer link and checks every other request with Supabase Auth. Keep the project configured for
Accounts. Set `ULTRA_OFF=social` on the server to pause sharing while still allowing revocation.

Set `VITE_OC_GAME_URL` in the game's build environment to the public HTTPS page running this
game, with no credentials, query or fragment. Rebuild the web and app versions. Without that
address players can still browse their own garage, but cannot create new public links. For
iPhone Photo Mode only, optionally set `VITE_OC_IOS_GAME_URL` to the published App Store listing
or official game page. Photos otherwise use the game page, then the project's existing preview
address if neither is configured. Profile links never use the photo fallback.

Test a link in a signed-out browser, then revoke it and reload. Listing the featured car and
wrap in Recent shares requires a separate opt-in. Entries appear newest first. Public cars
are limited to the starter and active server grants for the OC Hypercar and Rovente. Local
vehicle unlocks stay off the public card until there is a verified source for them. Each account
can publish 12 times and load the recent list 20 times per minute. The active link allows
120 reads per minute across all visitors.

## 9. One test purchase, end to end (Stripe test mode)

On your phone or computer, on the game's website:

1. **Store** → **Buy · $3** on the Coast Paint Pack → answer the month and year → type your email → **Send my sign-in
   link**.
2. Open the email **on the same device** and tap the link. The game opens with the Store showing you signed in.
3. **Buy · $3** again → tick "I'm 18 or over…" → **Checkout · $3.00**. Stripe's page opens and says **Test mode**.
4. Card `4242 4242 4242 4242`, any future date, any CVC, any ZIP → **Pay**.
5. Stripe sends you back. The Store says "Confirming your purchase…", then shows the receipt.

**It worked when** all of these are true:

- Supabase **Table Editor → purchases** has one row: sku `paint-pack-coast`, status `paid`, amount `300`.
- **entitlements** has four rows for you (the four Coast paints), `revoked_at` empty.
- Stripe **Payments** shows a $3.00 test payment, **Succeeded**, and the webhook endpoint shows the event delivered
  with **200**. Stripe emailed a test receipt.
- In the game, **Your items** lists the four paints, and one goes on your car.

Then try the two other paths:

- **Decline**: buy another item and use `4000 0000 0000 0002` on Stripe's page. Stripe says declined; no new row in
  `purchases`.
- **Refund**: in Stripe, open the $3.00 payment → **Refund** (full). Within a few seconds `purchases.status` becomes
  `refunded` and the four `entitlements` rows get a `revoked_at`. In the game, **Restore purchases**: the paints are
  gone and the car is back in its factory paint.
- **Restore on another device**: sign in with the same email on a second browser and tap **Restore purchases**.

And the Founder Edition, still in test mode:

- Buy it with 4242. The plaque, the garage card and the receipt read **TEST**; **serials** has a row
  `hypercar-founder:test`, number 1; `hypercar-founder` in **serial_counters** still says `next` 1.
- **Sold out**: in the SQL Editor, `update serial_counters set cap = next - 1 where sku = 'hypercar-founder:test';`. Buy with
  another account: the store says "All 333 are taken" and no Stripe page opens. (With `cap = next` and one account on Stripe's
  page, a second account is told that the last ones are being paid for.) Put it back:
  `update serial_counters set cap = 333 where sku = 'hypercar-founder:test';`.
- **Back out**: buy, then go back from Stripe's page without paying. In **serial_holds** the row's `expires_at` is now, and
  its `page` is empty.
- **Refund** it in Stripe: the test number gets a `retired_at`, and the car leaves the garage.

## 10. Live keys, only when you decide

Not before every item in `PROJECT_OC_MONETIZATION.md` §10 is done: the prices approved, the support email and
statement descriptor set, the terms, refund policy and privacy policy reviewed by a lawyer, the trademark searches
done, and your decision on an individual seller or an LLC. Then:

0. Take back what test purchases gave, Stripe's and Apple's sandbox's alike: in the SQL Editor, `select clear_test_items();`.
   Then `select count(*) from entitlements where test and revoked_at is null;` must say 0. Run it again after any later sandbox
   test: a sandbox purchase can still arrive once you are live. (Until you do, a live store already looks past test items: a
   tester is offered the real ones.) Test purchases never took a number, so there is nothing to reset:
   `select next, cap from serial_counters where sku = 'hypercar-founder';` says 1 and 333.
1. Stripe: **Activate payments** (business details, identity, bank account). Switch **Test mode** off.
2. **Developers → API keys** (live): copy the live secret key (`sk_live_…`) into `server/supabase/.env` as
   `STRIPE_SECRET_KEY`.
3. **Developers → Webhooks** (live): add the same endpoint and the same six events again. Live and test endpoints
   have different signing secrets: copy the live `whsec_…` into `STRIPE_WEBHOOK_SECRET`.
4. `npx supabase@latest secrets set --env-file supabase/.env`, then deploy both functions again (step 6).
5. Make one real purchase yourself and refund it end to end (`PROJECT_OC_LAUNCH_90.md` L6). **Use the regular OC Hypercar
   ($9.99) or the Founders Package, not a Founder Edition**: a refunded number is retired for good, so a rehearsal with one
   would leave 332 for players.
6. **Before the Founder Edition goes on sale, see that the live webhook answers.** In Stripe, Developers → Webhooks → your live
   endpoint, that rehearsal purchase and its refund must both show **200**. A wrong signing secret shows as 400 on every
   event. Nobody who pays would lose a number over it, but they would wait for it, and refunds would not be recorded.
7. **A CAPTCHA on sign-in, before the Founder Edition goes on sale.** The one way left to block the run is many accounts that each
   open a payment page and never pay (about 4,000 of them to hold all 333 for a day). A CAPTCHA makes those expensive.
   Supabase has it (Authentication → Attack Protection), **but the game doesn't send its token yet: switching it on today would
   stop everybody from signing in.** It is a small job in the game first ("Not built yet", below).

**What live keys change.** With an `sk_live_`/`rk_live_` key, `create-checkout` sells only items whose every grant is
`ready` in `src/store/cosmetics.json` (`CLAUDE.md`: nothing is sold before it exists in the game). **On 2026-10-16
none is**: the paints are `hook` (their finish hook is now built, see `PROJECT_OC_TECHNICAL_NOTES.md` → Store, but
the statuses wait for the review pass to check the renders), and the Founder badge, frame and roll are `build`. So a
live store shows every item as "On sale once it is in the game" until those statuses change, `npm run store:sync`
runs and the functions are redeployed. The OC Hypercar's grants are `ready`: the regular car can be sold at once. **The
Founder Edition can't, until the flames and the emblem are in the game**: its lines in `src/store/catalog.json` (`looks`)
must each say `in_game: true` (owner, 2026-12-21: nothing is offered before they are). **It worked when**
`…/functions/v1/create-checkout` says `"livemode":true`, `on_sale` lists exactly the items you meant to sell, and `left`
says `{"hypercar-founder":333}`.

**While the 333 are selling.** How many are left: that same address, or `select founder_left();`. Who has which number:
**serials** (`retired_at` set: refunded). Never edit these
by hand: a number is given once, and the tables refuse a 334th. **Once a day, and whenever players say they can't buy:**
`select * from founder_watch;`. It shows how many are given out, held and left, how many payment pages were opened in the last
day and how many were paid. If `look` is true, many numbers are held and hardly any get paid: somebody may be blocking the run.
`waiting_for_stripe` above 0 for more than an hour means your webhook isn't working. Nothing emails you about this.

**Keep Supabase awake.** A Free project pauses after a week with no activity, and a paused project can't answer
Stripe's webhook (Stripe retries for up to three days in live mode; after that, resend the event from the dashboard).
Check the project weekly, or use Pro ($25 a month) for the live months (`PROJECT_OC_MONETIZATION.md` §8.5).

**Switching the store off.** Set `VITE_PAYMENTS_LIVE=false` (or delete the file), rebuild and deploy: the store goes
back to test mode for everyone. Purchases stay in Supabase and Stripe; refund anyone affected from Stripe.

---

## What each part checks

- `create-checkout` refuses: no or expired sign-in (401); an unknown, unavailable or expired item, or (live keys) one
  not yet in the game (409); a missing 18-or-guardian tick, or for the club a missing renewal tick (400); a profile not
  marked 13+ (403); an item whose grants you already all own (409); a Founder Edition when all 333 are taken, when the last ones
  are being paid for, or when you already have one (409), or after too many unpaid pages in a day (429). It never reads a price, a number or an account from the page. The tip's
  pay-what-you-want price is a Stripe Price it makes once (lookup key `tip-fuel-the-build`, $2 to $100, $5 suggested)
  and reuses.
- `stripe-webhook` refuses any delivery whose `Stripe-Signature` doesn't match (HMAC-SHA256, 300 s tolerance) with a
  400 and writes nothing. A redelivered event changes nothing (`stripe_session_id` is unique, and a refunded purchase is
  never re-granted). A refund takes back only what no other paid purchase of yours grants (a test purchase never covers a real one). A cancelled club takes back
  only its while-subscribed items. A database error is a 500, so Stripe retries.
- The Founder Edition's count and holds are the database's (migration 0008). A browser can't take, move, extend, drop or
  read a hold, its own or anyone's; it can read one number, how many are left.
- Row-level security: players read only their own purchases and entitlements, and only the service role writes them;
  the waitlist takes anonymous sign-ups (email, ZIP, referrer) and shows them to nobody but the service role.

## Not built yet (each is a small, separate job)

- **Real money in the iPhone app.** The numbered car's purchase is built and tested here against a stand-in for Apple
  (`src/store/iap.ts`, `_shared/cars.ts`), but the server accepts Apple's sandbox only (`_shared/apple.ts`) and the
  purchase handler is in debug builds only (`ios-app/ios/App/App/OCApple.swift`). Opening it needs three things at the same
  moment: Apple's production environment on the server (with the app's Apple ID number), the app's holds counted in the real
  run (`test` in `create-checkout`, which today says every purchase through Apple is a test), and the handler in the release
  build. Then a real iPhone test.
- **Asking Apple for a refund inside the app** (StoreKit's own refund sheet): today the app opens reportaproblem.apple.com.
- **The club**: `club-monthly` and `club-yearly` are `available: false`. Before they open: Stripe's customer portal for
  cancelling online (Settings → Billing → Customer portal), an `invoice.paid` handler that adds each month's club paint,
  the consent record kept three years (California's automatic renewal law; `PROJECT_OC_MONETIZATION.md` §4), and a
  lawyer's read of the renewal terms. The game already shows the terms before an unticked checkbox.
- **A refund-request button** in the store (today the terms point to a support email, TODO).
- **Invite codes and the waitlist form**: the tables exist; nothing in the game or on a site writes to them yet.
- **The Founders roll**: the opt-in name is stored on the purchase (`purchases.roll_name`); baking approved names into
  a credits screen is still to build.
- **A CAPTCHA token from the game's sign-in** (step 10.7): the sign-in form has to show Supabase's CAPTCHA (hCaptcha or
  Cloudflare Turnstile) and send its token, before the switch in Supabase is turned on.
- **An open dispute** changes nothing until it is decided (no account is ever locked over a dispute, per the FTC's Epic order
  cited in the monetization doc): answer it from the Stripe dashboard. One you lose takes back that purchase's items and
  nothing else.

## Checked on 2026-10-16, and what to verify at launch

Checked here: the migration ran twice on PostgreSQL 16 with a stub of Supabase's roles, and every forbidden write was
refused (`tests/out/store-rls.log`); the webhook's signature check passes RFC 4231's HMAC-SHA256 vector and a
Stripe-style delivery signed independently with Node's crypto, and refuses a tampered body, a wrong secret, a
timestamp 301 s off either way, and missing or malformed headers; the form encoding (`npm test -- --only=store`).
Both functions type-check under TypeScript 5.5 in strict mode with only `Deno.env.get` and `Deno.serve` declared (no
Deno here to run them). The game's live code path was run against a mock project (`npm test -- --only=store-live`): the game built with live
settings, served over http, with Supabase and Stripe's page answered by the test. That checks the game's side of every
call below; it can't check that the real services answer the same way.

**Checked by web search on 2026-10-16** (the build machine still can't open docs.stripe.com or supabase.com
directly, so these come from search results quoting those pages, not from reading them whole):

- The signature scheme the webhook checks: `Stripe-Signature: t=…,v1=…` (test events can add a `v0` to ignore), the
  signed payload is the timestamp, a `.` and the raw body, HMAC-SHA256 keyed with the endpoint's `whsec_` secret,
  one `v1` per active secret while a secret is rolled, and Stripe's own libraries allow **5 minutes** between the
  timestamp and now (`_shared/stripe-signature.ts` uses 300 s). Each retry is signed again with a new timestamp, so
  the tolerance doesn't break retries. Source: [docs.stripe.com/webhooks](https://docs.stripe.com/webhooks) and
  [docs.stripe.com/webhooks/signature](https://docs.stripe.com/webhooks/signature).
- Test cards: `4242 4242 4242 4242` is a successful Visa charge
  ([docs.stripe.com/testing](https://docs.stripe.com/testing)); `4000 0000 0000 0002` is the generic decline
  (`card_declined` / `generic_decline`). Stripe's page shows that row, but the number itself was confirmed only by
  third-party references ([bug0.com](https://bug0.com/blog/stripe-test-cards-2026)). Test cards work only with test
  keys.
- Checkout: `{CHECKOUT_SESSION_ID}` goes into `success_url` literally and Stripe fills it in on the way back
  ([docs.stripe.com/payments/checkout/custom-success-page](https://docs.stripe.com/payments/checkout/custom-success-page));
  `client_reference_id` holds up to 200 characters, and a Supabase user id is 36
  ([docs.stripe.com/api/checkout/sessions](https://docs.stripe.com/api/checkout/sessions)).
- Pay what you want (the tip): a Price with `custom_unit_amount` (`enabled`, `minimum`, `maximum`, `preset`), used by
  its id in the Checkout Session, quantity 1 and no other line items
  ([docs.stripe.com/payments/checkout/pay-what-you-want](https://docs.stripe.com/payments/checkout/pay-what-you-want),
  [docs.stripe.com/api/prices/create](https://docs.stripe.com/api/prices/create)). That is how `create-checkout` builds it.
- Fees: Stripe's standard US domestic card rate is **2.9 % + 30¢** per successful charge, plus 1.5 % for
  international cards and 1 % when currency is converted ([stripe.com/pricing](https://stripe.com/pricing)).
- Supabase Auth: `POST /auth/v1/otp` with `create_user` in the body sends a magic link (the client libraries' option
  of the same name defaults to true); the redirect must be allow-listed, otherwise the Site URL is used (step 3)
  ([Supabase signInWithOtp reference](https://supabase.com/docs/reference/dart/auth-signinwithotp); the body fields
  from a [community thread](https://forum.nordcraft.com/SOLVED-Supabase-Prevent-non-registered-users-from-using-Magic-Link-Login)).
- Supabase Free pauses a project after **one week** with no activity; the data is kept and it can be restored from
  the dashboard. Only third-party summaries said so
  ([jetadmin.io, 2026](https://www.jetadmin.io/blog/supabase-pricing-2026-guide-to-plans-limits-and-real-world-costs/)),
  so read Supabase's own pricing page before you rely on it.

**Not checked**, because nothing is deployed: the functions have never run in Supabase's Edge Runtime or against
Stripe's API, and the details below come from documentation rather than from a real call. Step 9 is the real test.
Verify each at launch:

- Supabase Auth's REST endpoints and the magic-link return: `POST /auth/v1/otp?redirect_to=…` with `{ email,
  create_user }`, the session in the URL's `#access_token=…&refresh_token=…` fragment, `GET /auth/v1/user`,
  `POST /auth/v1/token?grant_type=refresh_token`, `POST /auth/v1/logout`.
- The Edge Runtime's JSON import (`import … with { type: 'json' }`), its default secrets, and `--no-verify-jwt` with
  the newer API keys.
- Stripe: Checkout Sessions with `price_data` (and `recurring` for the club), `client_reference_id`, `metadata`,
  `payment_intent_data.metadata`, `subscription_data.metadata`, the `{CHECKOUT_SESSION_ID}` placeholder; Prices with
  `custom_unit_amount` and `transfer_lookup_key`; `expires_at` on a session (30 minutes to 24 hours),
  `POST /v1/checkout/sessions/{id}/expire` for an open one, the session's `status` (`open`, `complete`, `expired`), its `url`
  staying the same while it is open, and the `checkout.session.expired` event; hosted Checkout URLs on `checkout.stripe.com` (the game only follows
  those, so a custom checkout domain needs a one-line change in `src/store/payments.ts`); the signature scheme above;
  the test cards `4242 4242 4242 4242` (succeeds) and `4000 0000 0000 0002` (declined).
