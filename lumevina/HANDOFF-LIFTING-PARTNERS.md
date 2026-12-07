# Handoff: building the lifting-partner club on top of the Lumevina app

Written Dec 5 2026. The next session is adding a **lifting-partner club** (people post when and where they are lifting, tag a skill level of Beginner / Intermediate / Advanced / Elite, and others at a similar level join as partners). It is to be built **on top of this existing app, not from scratch**.

No secrets are in this document. Every key, token and password is written as a placeholder such as `STRIPE_SECRET_KEY`. Real values live in Supabase Secrets or in the hosting environment, never in the repo (the repo is public).

---

## 0. Read this first (ground rules inherited from the project)

- **Repo layout.** The repo root (`/home/user/Claude`) also contains an unrelated site (Taqueria Los Güeros: root `index.html`, `css/`, `js/`, `media/`, `starter-kit/`). **Do not touch it.** Everything for this app is in `lumevina/`.
- **Branch.** Work on `claude/landing-page-redesign-payments-mqp9sd`. Commit and push there only. **Do not open pull requests.**
- **Commit trailer.** End commit messages with the attribution lines the harness gives you (a `Co-Authored-By:` line and a `Claude-Session:` line).
- **No build step.** The site is static HTML + CSS + vanilla JS. Do not introduce React, a bundler or npm for the front end unless the user asks.
- **No secrets in the repo, ever.** Do not paste keys into chat or code. Server secrets are set with `supabase secrets set NAME=...` (the user does this) or via the environment's network secrets.
- **Stripe is in test mode** (card `4242 4242 4242 4242`) until the owner switches to live keys. `paymentsLive` in `js/site-config.js` is `false`.
- **Never invent** claims, testimonials, reviews or numbers in user-facing copy. For this feature that means: do not make up member counts, "X people lifting near you", ratings, etc.
- **Legal pages** (`privacy.html`) need the user's OK before any edit. A lifting club that shows other people's names and gym locations needs a privacy-page update, so **ask before touching it**.
- **Voice.** Site copy speaks as the studio owner in first person (I, we, you). Keep copy short and plain.
- **Test at phone (390 px) and desktop (1280 px)** with Playwright before committing.
- **Product framing to confirm with the user:** the current app is a spa/skincare business site for one owner (Evelyn Romero, Lumevina Aesthetics Spa, Woodland Hills CA). A lifting club is a different product. Before building, ask the user whether it lives **inside** the Lumevina site (a new section/page) or is a **separate branded app that reuses this stack**. Section 11 is written so either works.

---

## 1. Overview

**What the app does.** Lumevina is a one-owner spa business site with a real backend:

- **Booking** of spa treatments on a calendar, with deposits, a card on file, reminders, move/cancel rules and a waitlist.
- **A skincare shop** (products, cart, live shipping rates, pickup, gift certificates) paid through Stripe Checkout.
- **Glow Membership** (monthly Stripe subscription that adds one facial credit per paid month) and **Glow Points** (a rewards ledger).
- **My Profile** for clients: sign in by emailed link, see appointments, skin plan, points, memberships.
- **Ask Lumevina**: a chat assistant (Claude) that answers from the owner's own playbook and hands anything medical or personal to the owner.
- **Lumevina Studio**: the owner's private dashboard/PWA (`dashboard.html`, `checkout.html`) for appointments, clients, orders, hours, prices, reviews, site text and photos.

**Who uses it.**

| Role | What they do |
|---|---|
| Visitor / guest | Browse, book as a guest (name + email), buy from the shop |
| Client (signed in) | Same, plus My Profile, points, memberships, reviews, saved details |
| Owner (Evelyn) | Runs everything from Studio; only person with admin powers |

**Main user flows.**

1. *Book a treatment:* Book section (`#book`) → pick client type (new/returning) → treatment → day and time → details + consent + forms → Stripe Checkout for the deposit (and card on file) → `stripe-webhook` confirms → confirmation email with a manage link.
2. *Move/cancel:* link in the email (`/?manage=<manage_token>`) → `book` function `get`/`reschedule`/`cancel` with the 24-hour policy.
3. *Shop:* product → cart → checkout panel (pickup or shipping, live carrier rate by ZIP) → Stripe Checkout → webhook finishes the order (stock, gift codes, emails, owner alert).
4. *Join a membership:* Membership section → `membership` function → Stripe subscription Checkout → webhook creates the membership and adds a facial credit each paid invoice.
5. *Sign in:* My Profile → email → emailed magic link (Supabase Auth). No passwords.
6. *Owner runs the business:* Studio (signed in with emailed code + authenticator app) → appointments, check-out at the visit, hours, days off, prices, reviews.

---

## 2. Tech stack

| Layer | What | Notes |
|---|---|---|
| Front end | Static **HTML + CSS + vanilla JS (ES5-style `var`/IIFEs)** | No framework, no bundler, no package.json for the site. `index.html` is ~2,300 lines and holds all public page content. |
| Animation | **GSAP 3.12.5** + ScrollTrigger, self-hosted in `js/vendor/` | Also several hand-written effects (`js/react-bits.js`, `js/liquid-metal.js`, `js/water.js`). |
| Fonts | **Inter** (variable, `fonts/inter-var.woff2`) used by the design tokens; Cormorant Garamond and Jost are also in `fonts/` (older). | Self-hosted woff2. |
| Backend | **Supabase**: Postgres + Row Level Security + Auth + Storage + **Edge Functions (Deno/TypeScript)** | One Supabase project. Public URL and publishable key are in `js/site-config.js` (`SHOP.supabase`, `SHOP.key`); the service-role key exists only as the function secret `SUPABASE_SERVICE_ROLE_KEY`. |
| DB features | `btree_gist` (exclusion constraint), `pg_cron` + `pg_net` + Vault (scheduled jobs), RLS policies, `security definer` SQL functions, views | See `server/schema.sql` (876 lines). |
| Payments | **Stripe** (hosted Checkout, Billing subscriptions, refunds, optional Stripe Tax) via plain `fetch` to `https://api.stripe.com/v1/…` in `server/functions/_shared/stripe.ts` | No Stripe SDK. Form-encoded requests with idempotency keys. |
| Email | **Resend** (`https://api.resend.com/emails`) in `_shared/mail.ts`; Supabase Auth also sends its login emails through Resend SMTP | |
| SMS | **Twilio** in `_shared/sms.ts` (optional, off until secrets are set) | |
| Push | **Web Push** (VAPID) via `npm:web-push@3.6.7` in `_shared/notify.ts` (owner's phone only) | |
| Calendar | **Google Calendar API** (`_shared/google.ts`) reads free/busy and writes events; plus an `.ics` feed (`calendar-feed`) | |
| AI | **Anthropic API** via `npm:@anthropic-ai/sdk@0.131.0` in `functions/ask/index.ts` (model constant `MODEL` near line 81) | Needs `ANTHROPIC_API_KEY`; without it the website falls back to keyword answers in `js/ask.js`. |
| Shipping rates | **Shippo** (`_shared/shipping.ts`), optional | Falls back to a flat $6. |
| Supabase client | `npm:@supabase/supabase-js@2` in every function | |
| Hosting (site) | **Cloudflare Workers static assets**: `wrangler.jsonc` at the repo root serves `./lumevina` as static files; `lumevina/.assetsignore` keeps `server/`, `scripts/`, `*.md`, etc. off the public site | Cloudflare builds from the git branch (production branch = the `claude/…` branch) and runs `npx wrangler deploy`. Custom domain lumevina.com. |
| Hosting (backend) | Supabase edge functions, deployed with the Supabase CLI | e.g. `SUPABASE_ACCESS_TOKEN=<token> npx supabase@latest functions deploy <fn> --project-ref <project-ref> --use-api --no-verify-jwt --yes` |
| Tests | Node scripts (server) and Playwright scripts (browser) | See section 12. |
| Mobile wrapper | `app/` holds a Capacitor config (`app/capacitor.config.json`, `app/copy-site.js`) for an iPhone app that wraps the site. Not published. | |
| PWA | `sw.js` (service worker, `VERSION = "lumevina-v4"`, network-first for pages/CSS/JS), `manifest.webmanifest`, `studio.webmanifest` | |

Runtime/version notes: Node 22 is what the sandbox used for scripts. Deno version is whatever Supabase Edge Runtime provides. Playwright is preinstalled in the cloud sandbox (`require('playwright')` works with `NODE_PATH=$(npm root -g)`).

---

## 3. File and folder structure

```
/home/user/Claude                      repo root (also holds an unrelated Taqueria site: ignore)
├── wrangler.jsonc                     Cloudflare: serve ./lumevina as static assets
└── lumevina/                          THE APP
    ├── index.html                     the whole public site: hero, shop, services/menu, booking, membership,
    │                                  Glow Points, My Profile, results, reviews, gift certificates, Ask card,
    │                                  About, FAQs & Policies, footer, plus the cart drawer, booking modal,
    │                                  checkout modal, account (My Profile) panel and other dialogs at the bottom
    ├── dashboard.html                 Lumevina Studio (owner's app shell, ~4,000 lines)
    ├── checkout.html                  Studio "Check out" screen used at a visit
    ├── invoice.html, shipping-kit.html, school.html, privacy.html, 404.html
    ├── css/
    │   ├── styles.css                 the design system + every section's styles (~7,900 lines, appended chronologically;
    │   │                              later rules override earlier ones)
    │   └── studio-app.css             Studio app styles
    ├── js/                            browser code, one file per feature (loaded by <script> tags at the end of index.html)
    │   ├── site-config.js             feature switches + Supabase URL/publishable key (loads first)
    │   ├── main.js                    nav, mobile menu, scroll effects
    │   ├── account.js                 My Profile panel, Supabase Auth magic-link sign-in, session in localStorage
    │   ├── booking.js (2.7k lines)    the booking engine/modal: calendar, availability, pricing, deposits, move/cancel
    │   ├── book-section.js            the on-page Book section (client type, treatment picker, calendar, waitlist links)
    │   ├── hours.js                   the owner's hours/days-off/blocked-time rules (browser copy of server/_shared/hours.ts)
    │   ├── services.js                the menu: every service, price, duration, deposit (source of truth for the generator)
    │   ├── cart.js, shop.js, catalog.js, inventory.js, shipping.js   shop + checkout
    │   ├── membership.js, rewards.js, my-lumevina.js, profile.js, skin-plans.js
    │   ├── ask.js (1.8k lines), ask-rules.js, ask-card.js, ask-typos.js   the chat assistant + its safety rules
    │   ├── reviews.js, results.js, giftcards.js, consult.js, intake.js, visit-forms.js, flash.js, request-time.js
    │   ├── site-text.js, site-photos.js, plan-prices.js, service-settings.js   owner-editable content, read from site_settings
    │   └── studio-*.js                Studio modules (studio-app.js is the router/shell; studio-auth.js the owner sign-in)
    ├── server/
    │   ├── schema.sql                 the whole Postgres schema (run in the Supabase SQL editor)
    │   ├── seed-products.sql
    │   ├── README.md                  backend overview + the "turn on v3" checklist (READ THIS)
    │   ├── functions/                 Supabase Edge Functions (Deno/TS), one folder each with index.ts
    │   │   ├── book, availability, membership, rewards, profile, reviews, consult, ask, gift-cards, client-plans,
    │   │   │   client-prefs, create-checkout, shipping-quote, calendar-feed          (client-facing)
    │   │   ├── studio, studio-book, studio-digest                                  (owner-only)
    │   │   ├── stripe-webhook, client-reminders                                    (Stripe / cron)
    │   │   └── _shared/               logic shared by the functions (see below)
    │   └── scripts/                   Node tests (`test-*.mjs`) + `test-policy/register.mjs` (TS loader for tests)
    ├── scripts/
    │   ├── build-services.mjs         GENERATES the menu + gift sections in index.html and `_shared/catalog.ts` from js/services.js
    │   ├── app-tests/                 Playwright browser tests (several are stale, see section 12)
    │   ├── preview/                   builds the single-file preview hub for the Claude artifact
    │   └── build-feed.mjs, build-product-details.mjs, seed-products.mjs, …
    ├── knowledge/                     the chat assistant's knowledge (prompt, playbook, build-bundle.mjs → _shared/knowledge.ts)
    ├── docs/                          growth plan / blueprint builders (Python) and sample pages
    ├── img/, fonts/, _headers, manifest.webmanifest, sw.js, app/ (Capacitor)
    └── *.md                           project notes: NEXT-STEPS.md, GO-LIVE.md, LAUNCH-DAY.md, EVELYN-NOTES.md (the owner's requests, newest at the end), PARITY.md, SHIPPING.md …
```

`server/functions/_shared/` (the reusable server toolbox):

| File | What it is |
|---|---|
| `bookings.ts` | price a visit (`priceVisit`), confirm (`confirmBooking`), cancel (`cancelBooking`), fees (`chargeFee`, `lateFeeCents`, `noShowFeeCents`), waitlist offers, booking emails; constants `LATE_RATE=0.5`, `NO_SHOW_RATE=1`, `CANCEL_HOURS=24`, `MAX_MOVES=1`, `TZ="America/Los_Angeles"`; helpers `laInstant`, `hoursUntil`, `fmtWhen` |
| `catalog.ts` | GENERATED service catalog: `CATALOG[id] = { name, price_cents, dur_min, deposit_cents, offered }`. Do not edit; edit `js/services.js` and run `node scripts/build-services.mjs` |
| `hours.ts` | server copy of the owner's hours rules (`loadHours`, `hoursFor`, `fitsHours`, `CLEAN = 30`) |
| `stripe.ts` | `stripe(path, params, {method, idempotency})`, `customerFor`, `cardLabel` |
| `mail.ts` | `sendEmail(to, subject, html, replyTo?)`, `page(title, body)` (branded email wrapper), `esc`, `money` |
| `sms.ts`, `notify.ts` | Twilio texts; owner alerts (`studio_alerts` row + Web Push + email) |
| `studio.ts` | owner auth gate for the studio functions; `cronGate` for scheduled jobs |
| `guard.ts` | rate limiting: `tooMany`, `tooManyMisses`, `noteMiss`, `ipOf` (backed by `request_log`) |
| `membership.ts`, `points.ts`, `gifts.ts`, `contacts.ts`, `orders.ts`, `sales.ts`, `visits.ts`, `fulfillment.ts`, `shipping.ts`, `consults.ts`, `openings.ts`, `plans.ts`, `profiles.ts`, `photos.ts`, `lookups.ts`, `learn.ts`, `priorities.ts`, `service-settings.ts`, `paylater.ts`, `google.ts`, `knowledge.ts` (GENERATED), `typos.ts`, `bought.ts` | domain logic for each feature |

---

## 4. Data models

All in `server/schema.sql`. Times: dates are `date`, times of day are **minutes after midnight** (`start_min`, `int`), money is **integer cents**, timezone is hard-coded **America/Los_Angeles**. Almost every table has RLS enabled; most have **no policy for browsers** because the edge functions use the service-role key and enforce rules in code.

### People

**`clients`**: one row per Supabase Auth user.
`id uuid PK → auth.users(id)`, `email text unique`, `name`, `birth_month int(0-11)`, `birthday_claimed_year int`, `ref_code text unique`, `referred_by text`, `referral_credited bool`, `last_visit date`, `created_at`. RLS: `"own profile"` (a client reads/updates only their own row).

**`contacts`**: the studio's CRM, keyed by **lowercase email** (includes people who never signed in, and GlossGenius imports).
`email PK`, `name`, `phone`, `birthday text`, `birth_month`, `birthday_claimed_year`, `notes` (owner-private), `source ('website'|'glossgenius'|'studio')`, `sms_ok bool`, `email_ok bool`, `stripe_customer`, `payment_method`, `card_label`, `deposit_credit_cents`, `deposit_credit_until`, `ref_code`, `referred_by`, `referral_credited`, `first_booked_at`, `last_visit`, `visits int`, `imported_at`, `invited_at`, `created_at`. RLS: `"clients read their own contact"`.

**`client_profiles`** (`email PK`, `profile jsonb`, `consent_at`, `updated_at`), **`client_memory`** (`id`, `email`, `kind`, `fact`, `source`, `created_at`), **`client_plans`** (`email PK`, `client_id`, `name`, `plan jsonb`, `updated_at`), **`intake_forms`** (`email PK`, `answers jsonb`, `signature`, `signed_at`), **`form_responses`** (per booking/form, `unique(booking_id, form_id)`).

### Scheduling

**`bookings`**: the core table.
`id uuid PK`, `client_id → clients (set null)`, `guest_name`, `guest_email`, `phone`, `sms_ok`, `note`, **`manage_token text unique`** (the secret in every emailed manage link), `consent jsonb`, **`date date`, `start_min int (0-1439)`, `dur_min int (>0, multiple of 30)`**, `services jsonb` (array of service ids), `total_cents`, `deposit_cents`, `paid_cents`, `points_redeemed`, `points_earned`, `referral_code`, `flash bool`, `source ('web'|'app'|'admin')`, `stripe_payment_intent`, `stripe_session`, `stripe_customer`, `payment_method`, `card_label`, `membership_id`, `gift_code`, `gift_applied_cents`, `credit_applied_cents`, `google_event_id`, **`status ('pending'|'held'|'completed'|'cancelled'|'no_show')`**, `cancelled_at`, `cancel_kind ('in_time'|'late'|'evelyn')`, `checkout jsonb`, `balance_paid_cents`, `tip_cents`, `completed_at`, `fee_cents`, `fee_kind ('late_cancel'|'no_show')`, `created_at` (plus a few columns added by later `alter table` statements, e.g. `reschedule_count`, `fee_charge`).
**Double-booking guard (database level):**
```sql
alter table bookings add constraint no_overlap
  exclude using gist (date with =, int4range(start_min, start_min + dur_min + 30) with &&)
  where (status in ('pending','held','completed'));
```
Each booking blocks its own time **plus 30 minutes of cleaning time**. This is a *single-provider* model: only one booking can exist at a time.

**`waitlist`** (`id`, `date`, `services jsonb`, `name`, `email`, `phone`, `sms_ok`, `status ('waiting'|'offered'|'booked'|'removed')`, `offered_at`), **`flash_slots`** (older last-minute table; current openings live in `site_settings.openings`), **`notifications`** (older queue table: `booking_id`, `kind`, `channel`, `send_after`, `sent_at`), **`sent_messages`** (`kind`, `ref`, `unique(kind, ref)`: the "send each message once" ledger).

### Money

**`orders`** (shop): `id`, `ref` (generated `LUM-XXXXXXXX`), `status ('pending'|'paid'|'cancelled'|'refunded')`, `email`, `name`, `client_id`, `items jsonb`, `gifts jsonb`, `delivery ('ship'|'pickup'|'none')`, `subtotal_cents`, `shipping_cents`, `tax_cents`, `total_cents`, `address jsonb`, `gift_codes text[]`, `stripe_session unique`, `stripe_payment_intent`, `paid_at`.
**`products`** (`id text PK`, `name`, `brand`, `category`, `price_cents`, `stock`, `low_at`, `hidden`, `kind ('product'|'consult')`, `consult bool`, `cost_cents`, `weight_oz`…), view **`shelf`** (public: id, stock, price, hidden, kind, consult; never cost). Function **`take_stock(p_items jsonb)`** decrements stock atomically.
**`shipments`**, **`gift_cards`** (`code PK ^LUM-XXXX-XXXX$`, `kind`, `amount_cents`, `balance_cents`, `status`, recipient/buyer fields, `source`), **`gift_redemptions`**, function **`redeem_gift(p_code, p_bill_cents, …)`**.
**`memberships`** (`id`, `email`, `client_id`, `plan ('glow'|'ageless')`, `price_cents`, `status ('active'|'cancelling'|'cancelled')`, `credits int`, `min_ends_at`, `next_bill_at`, `on_hold`, `stripe_customer_id`, `stripe_subscription_id unique`, …) and **`membership_ledger`** (`kind`, `amount_cents`, `booking_id`, `invoice_id unique`).
**`rewards_ledger`** (append-only; `email`, `delta`, `label`, `booking_id`, `order_id`; balance = sum; view **`reward_balances`**).
**`consults`** (the gate on skincare "actives"), **`questions`** (client → owner, with `draft`, `reply`, `due_at`), **`learned_answers`** (owner-approved chat answers).

### Site / ops

**`site_settings`** (`key text PK`, `value jsonb`, `updated_at`; **RLS: anyone can select**, only the owner writes via the `studio` function). Keys in use: `hours`, `extra_mondays`, `openings`, `service_settings` (deposits, forms, edited names/prices, added services), `site_text`, `site_photos`, `plan_prices`, `fulfillment`.
**`studio_alerts`** (owner notification feed), **`studio_push`** (owner's push subscriptions), **`request_log`** (rate-limit counters: `key`, `at`), **`reviews`** (+ view **`public_reviews`**, granted to `anon`), **`push_tokens`** (for the iPhone app).

Public-read helpers: `day_availability(p_date)` (security definer: returns only `start_min, dur_min` of taken times, never names), view `public_reviews`, view `shelf`.

### Relationships (short)

`auth.users 1—1 clients`; `clients 1—* bookings`; `bookings *—1 memberships` (`membership_id`); `bookings 1—* form_responses`; `bookings 1—* notifications`; `contacts` are joined to everything **by lowercase email**, not by id (this is how guests and signed-in users stay one person); `orders *—1 clients`; `gift_cards 1—* gift_redemptions`; `memberships 1—* membership_ledger`.

---

## 5. Auth

**Two completely separate auth systems.**

### Clients (public users): Supabase Auth, magic link, no passwords
- UI: the **My Profile** panel (`index.html` `.account-modal`, logic in `js/account.js`). Email → `POST <supabase>/auth/v1/otp` with `{ email, create_user: true, data: { name } }` → Supabase emails a one-tap link through Resend SMTP → user returns to the site → `js/account.js → arrive()` reads the tokens from the URL.
- Session: `localStorage["lumevina_auth"] = { access, refresh, expiresAt }` (access JWT + refresh token), refreshed shortly before expiry. `lumevina_account` holds the display profile.
- Server side: functions that need a signed-in client read the `Authorization: Bearer <access token>` header and call `db.auth.getUser(jwt)` (see `server/functions/profile/index.ts` line ~34 and `book/index.ts` ~131). **The email always comes from the verified token, never from the request body.**
- `clients` row is created for the auth user; `contacts` (by email) ties guest history to the account.
- **Roles for clients: none.** A client is just "signed in". There is no admin/moderator role in the client system.
- Guests: booking and shop checkout work with just name + email. The `book` function gives guests an emailed **`manage_token`** link instead of a login.

### Owner (Studio): allow-listed email + emailed code + authenticator app
- UI: `js/studio-auth.js` (lock screen) in `dashboard.html`/`checkout.html`.
- Server gate: `server/functions/_shared/studio.ts`. With the secret `STUDIO_SIGNIN_EMAILS` set (comma list of owner emails), a request must carry a Supabase access token in the `x-studio-key` header whose user email is on that list, with **assurance level aal2** (passed the authenticator code too), and the account must not have extra authenticator factors (`STUDIO_MAX_FACTORS`).
- Before sign-in is enabled the old shared secret `STUDIO_KEY` (20+ chars) works instead.
- Scheduled jobs use `CRON_KEY` in the same header (`cronGate`).
- Brute-force brake: `request_log` + `guard.ts` (10 misses in 15 minutes → locked out for the rest of the window).

### Row Level Security pattern (client data)
```sql
alter table clients enable row level security;
create policy "own profile" on clients using (auth.uid() = id);
```
The same "own rows" shape is used on `bookings` (by `client_id`), `memberships`, `rewards_ledger`, `questions`, `client_plans`, etc. Everything else is service-role-only.

---

## 6. Scheduling and booking

**Time model.** Dates are `YYYY-MM-DD`. A time is minutes after midnight in **America/Los_Angeles**. The calendar grid is **30-minute cells** (`CELL` in `js/booking.js`; `dur_min` must be a multiple of 30; an owner-set "opening" may use an exact start like 1:15 PM). Helper `laInstant(date, min)` in `_shared/bookings.ts` converts to a real instant (handles DST); `hoursUntil()` is used for the 24-hour rules.

**Availability = hours − blocks − existing bookings − cleaning time.**
- **Hours** (`site_settings.hours`): `{ week: [Sun..Sat → {open, close, lunch, lunchEnd} | null], off: {"YYYY-MM-DD": true}, extra: {"YYYY-MM-DD": Day}, blocks: {"YYYY-MM-DD": [[from,to],…]}, mondays }`. Defaults: Tue 12:00–19:00, Wed/Thu 11:00–19:00, Fri 10:00–17:00, Sat 9:30–18:00, closed Sun/Mon. The browser (`js/hours.js`) and the server (`_shared/hours.ts`) implement **the same rules** so a booking can't be forced outside hours by skipping the website. Owner edits through Studio (`studio` → `hours_set`).
- **Existing bookings**: public function `availability` (`GET ?from=&to=`) returns `{ busy: { "YYYY-MM-DD": [[start,end],…] }, google: bool }` from the `bookings` table **and** the owner's Google Calendar free/busy (`_shared/google.ts`). Times only, never names.
- **Cleaning time:** `CLEAN = 30` minutes after every appointment (client adds it for display; DB enforces it in `no_overlap`).
- **Booking window:** `BOOK_AHEAD_DAYS = 31` in `js/booking.js`.
- **Extra days:** "extra Mondays" and per-date extras; members get first access (`MEMBERS_FIRST_HOURS = 72`).
- **Last-Minute Openings** (`site_settings.openings`, `_shared/openings.ts`, `js/flash.js`): owner-posted specific times with an incentive; priced and validated on the server.

**Capacity.** **Exactly one booking at a time** (single provider). Enforced by the `no_overlap` exclusion constraint. There is **no concept of "N spots in one session"**. This is the biggest difference from a lifting club (see section 11).

**Creating a booking** (`book` → `create`): server prices it from its own `CATALOG` (never trusts the browser), checks hours and both calendars, inserts a `pending` row (the constraint rejects clashes → reason `slot_taken`), then returns a Stripe Checkout URL for the deposit (card saved for fees). `stripe-webhook` → `confirmBooking` flips it to `held`, saves the card, awards points, writes a Google Calendar event, sends the confirmation. An abandoned Checkout frees the time (`checkout.session.expired` / `book` → `release`).

**Cancel / move rules** (constants in `_shared/bookings.ts`, copy in `js/policy.js`, FAQ in `index.html #policies`):
- ≥ 24 h ahead: free. Deposit moves with the client to a new date **in the same month**.
- < 24 h ahead: **50%** of the service price charged to the card on file (deposit counts toward it).
- **No-show: 100%** of the service price (deposit counts toward it).
- A booking can be **moved once** online (`MAX_MOVES = 1`). **Saturdays can't be moved**; cancelling a Saturday carries the 50% fee.
- 10-minute grace period; services non-refundable.
- Fees are charged automatically to the card on file unless `AUTO_LATE_FEE=off`.

**Waitlist.** `book` → `waitlist` writes `waitlist`; on a cancellation `offerWaitlist()` emails/texts the first person waiting for that day.

**Reminders** (`client-reminders`, run **hourly** by pg_cron; each message sent once via `sent_messages`): reminder email 3 days before; text the day before (only `sms_ok` clients); **form reminder ~24 h before**; review request the day after; rebook nudge 4 weeks after; restock nudge 2 months after a shop order; owner nudges for unanswered questions. Morning digest (`studio-digest`, daily 15:00 UTC) goes to the owner only.

Cron setup is in `server/README.md` (SQL using `cron.schedule`, `net.http_post`, and the Vault secret `cron_key`).

---

## 7. Payments and checkout

**Provider:** Stripe, hosted Checkout pages (the site never touches card numbers). Only the secret key `STRIPE_SECRET_KEY` is used server side. Inline `price_data` is used (no Stripe Product catalog to sync); the server's own prices are the source of truth.

| Thing | How |
|---|---|
| **Booking deposit** | Checkout (payment mode) `book` → `create`; card-only on purpose (saves the card for fees). Amounts: facials $50 (none for members), ProCell $100, peels $50, waxes $30 when over $30, consultations paid in full. |
| **Shop order** | `create-checkout`: cart prices re-checked against `products`; pickup or shipping; live carrier rate by ZIP (`shipping-quote`, Shippo) else flat $6; members ship free; `STRIPE_TAX=on` adds Stripe Tax; `PAY_LATER=off` forces card-only (otherwise Klarna/Afterpay/Affirm/Apple Pay/Google Pay appear when enabled in the Stripe Dashboard). |
| **Memberships** | `membership` → `join`: Checkout in **subscription** mode, `price_data.recurring.interval = "month"`. Plans: **Glow $175/mo** (regularly $200 facial), **Glow Premium $240/mo** (regularly $310). Owner can change prices in Studio (`site_settings.plan_prices`). |
| **Gift certificates** | Sold through the shop Checkout; webhook calls `issueGift`; redeemed in the studio via `redeem_gift`. |
| **Visit pay link** | `studio-book` → `checkout` with `method: "link"` creates a Checkout the client pays on their phone. |
| **Webhook** | `stripe-webhook`. Events: `checkout.session.completed`, `…async_payment_succeeded`, `…async_payment_failed`, `…expired`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`. Verifies `STRIPE_WEBHOOK_SECRET`. Dispatches on `session.metadata.kind` = `booking` / `card` / `visit` / `membership` / (none = shop order). |
| **Refunds** | `stripe("refunds", { payment_intent, metadata })` in `cancelBooking` (owner-cancelled bookings refund the deposit), `stripe-webhook` (card-save cleanups) and `studio-book` (`fee_refund`). Fee charges use `chargeFee()` with idempotency keys so a retry never double charges. |
| **Rewards** | Glow Points: 1 point per $1 on full-price spend, 100 points = $5 off; $10 welcome reward on a first $75+; "Give $15, get $15" referrals. Ledger in `rewards_ledger`. |

Going live = owner supplies live keys as secrets, a live webhook endpoint, and `paymentsLive: true` in `js/site-config.js` (hides the footer's "demo" notice). Checklist: `GO-LIVE.md`, `LAUNCH-DAY.md`.

---

## 8. API / routes

There is **no REST framework**: each edge function is one URL, `POST https://<project-ref>.supabase.co/functions/v1/<name>` with a JSON body `{ action, … }`. All are deployed `--no-verify-jwt` and do their own auth. Responses are JSON; failures return `{ reason: "<code>" }` with an HTTP error status. CORS is handled per function. Static pages: `/` (index), `/dashboard.html`, `/checkout.html`, `/privacy.html`, `/school.html`, `/invoice.html`; deep links `/?manage=<token>`, `/?review=<token>`, `/?card=saved`, `/?booked=<token>`, `#book`, `#contact`, `#policies`, etc.

Auth key: **none** = public; **JWT** = `Authorization: Bearer <client access token>`; **studio** = `x-studio-key` (owner sign-in token); **cron** = `x-studio-key` with `CRON_KEY`; **token** = a secret link token in the body.

### Client-facing

| Function | Action / method | Inputs → outputs | Auth |
|---|---|---|---|
| `availability` | `GET ?from&to` (≤45 days) | → `{ busy: {date: [[start,end]]}, google }` | none |
| `book` | `create` | `{services, date, start_min, name, email, phone?, sms_ok?, note?, consent:{signature,policies}, flash?, offer?, ref_code?, points?, gift_code?, use_member?, returnUrl, forms?}` → `{url}` \| `{confirmed, booking}` \| `{reason}` (`services,time,hours,members_first,slot_taken,email,consent,payment_unavailable`) | none (JWT optional: uses member credit/points) |
| | `get` / `cancel` / `reschedule` / `forms` / `forms_submit` / `release` | `{token, …}` → booking / `{kind, fee?}` / `{booking, fee?}` / forms / saved | token |
| | `waitlist` | `{date, services, name, email, phone?, sms_ok?}` | none |
| | `mine` | → `{bookings}` | JWT |
| `membership` | `plans` | → `{founding_left, prices}` | none |
| | `join` | `{plan, name, email, agreed, returnUrl}` → `{url}` | none |
| | `status`, `pause`, `unpause`, `cancel`, `keep`, `card`, `gift` | → member state / `{url}` | JWT |
| `rewards` | `status`, `birthday` | → points, history, ref code | JWT |
| `profile` | `get`, `save`, `forget`, `forget_all`, `delete` | skin profile + chat memory | JWT |
| `reviews` | `submit` | `{email, name, rating, body, about?, token?}` → `{ok}`/`{reason}` | JWT or booking token |
| `consult` | `request`, `status` | unlock request / status | JWT or email |
| `ask` | `POST {message, history?, name?, email?, client?}` | → JSON assistant answer (hand-off flag, optional `show_products`) | JWT optional |
| `client-plans` | `mine` | → `{plan}` | JWT |
| `client-prefs` | `GET ?e&t` | unsubscribe page | HMAC token (`PREFS_SECRET`) |
| `gift-cards` | `check` | `{code}` → balance | none |
| `create-checkout` | POST | `{items, gifts, delivery, email, name?, save_address?, zip?, returnUrl}` → `{url}` | none (JWT optional) |
| `shipping-quote` | POST | `{items, zip}` → `{options, live}` | none |
| `calendar-feed` | `GET ?t=<CALENDAR_TOKEN>` | `.ics` feed | token |

### Owner-only (`studio` auth)

| Function | Actions |
|---|---|
| `studio` | `push_subscribe`, `push_unsubscribe`, `push_test`, `priorities`, `alerts`, `orders`, `order_update`, `shelf_set`, `shelf_add`, `shelf_private`, `sell`, `sale`, `client_orders`, `questions`, `answer`, `consults`, `consult_decide`, `consult_done`, `contacts`, `contact_note`, `import_clients`, `invite`, `hours_get`, `hours_set`, `extra_mondays_set`, `openings_set`, `service_settings_set`, `site_text_set`, `photo_set`, `photo_reset`, `plan_prices_set`, `fulfillment_set`, `reviews`, `review_reply`, `review_hide`, `form_responses`, `client_profile`, `lessons`, `lesson_save`, `lesson_add`, `members`, `premium_gift`, `five_kit` (plus public `vapid`, `auth_mode`) |
| `studio-book` | `list`, `quote`, `checkout`, `fee`, `no_show`, `cancel`, `book`, `move`, `card_link`, `waitlist`, `waitlist_remove` |
| `gift-cards` | `redeem`, `list`, `issue` |
| `client-plans` | `list`, `save` |

### System

| Function | Trigger |
|---|---|
| `stripe-webhook` | Stripe → POST (signature-verified) |
| `client-reminders` | pg_cron hourly, `x-studio-key: CRON_KEY` → `{reminder, text_reminder, review, rebook, restock}` |
| `studio-digest` | pg_cron daily, same header |

Typical function skeleton (copy this for a new function): create `createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)`, read JSON, branch on `action`, authenticate (`db.auth.getUser(jwt)` or `studioGate`), rate-limit with `tooMany(db, req, "what", max, minutes)`, do the work, return JSON.

---

## 9. Frontend

**Pages.** One long page, `index.html`, with anchored sections in this order: hero → Shop (`#shop`) → Services (`#services`) → Book (`#book`) → Membership (`#membership`) → Glow Points (`#rewards`) → My Profile (`#my`) → Results (`#results`) → Reviews (`#reviews`) → Gift certificates (`#gift`) → Ask Lumevina (`#contact`) → About (`#about`) → Skin School teasers → FAQs & Policies (`#policies`) → footer. Dialogs live at the bottom of the file: cart drawer, booking modal (`.booking-modal`), checkout modal, account panel (`.account-modal`), pre-visit intake, request-a-time sheet, product details sheet. Feature sections are shown/hidden by `data-feature="…"` attributes + classes set from `js/site-config.js`.

**Studio:** `dashboard.html` + `js/studio-app.js` (hash router: `#/home`, `#/calendar`, `#/clients`, `#/features`, `#/tool/<id>`; the `TOOLS` array lists every tool) and `checkout.html`.

**Shared components (conventions, not a library).**
- Buttons: `.btn`, `.btn-solid` (black), `.btn-ghost`; `.linklike` for text links; `.inline-link`.
- Accordion: `details.policy > summary + .policy-body` (FAQs, membership FAQs).
- Cards: `.ask-card`, `.mem-plan`, `.rv-card`, `.gift-cert`; chips `.pay-ways span`.
- Modals: each feature builds its own overlay + dialog (`.booking-overlay/.booking-modal`, `.account-overlay/.account-modal`, `.vf-overlay/.vf-modal` for forms); focus is moved in and `Escape` closes.
- Swipe carousels: `js/reel.js` (`[data-reel]`).
- Reveal-on-scroll: attribute `data-reveal`.

**State management.** None (no store). Each module is an IIFE that keeps its own state, persists to **localStorage** (`lumevina_auth`, `lumevina_account`, `lumevina_cart`, `lumevina_bookings`, `lumevina_site_photos`, …) and **talks to other modules through DOM CustomEvents** and a few globals on `window`. Events: `lumevina:account-changed`, `:booked`, `:booking-changed`, `:membership-changed`, `:points-changed`, `:giftcards-changed`, `:availability`, `:profile-changed`, `:consult-changed`, … Globals: `window.LUMEVINA_CONFIG`, `LumevinaAccount`, `LumevinaBooking`, `LumevinaBookSection`, `LumevinaHours`, `LumevinaRewards`, `LumevinaMembership`, `LumevinaAsk`, `LumevinaPolicySheet`, `LumevinaRequestTime`, … `js/site-config.js` decides whether a feature runs "live" (Supabase connected) or as a localStorage demo.

**Design system** (`css/styles.css` `:root`):

```css
--linen:#F6F4EF  --porcelain:#FBFAF7  --khaki:#D8D4CD  --camel:#9A8E82  --cocoa:#6B625A  --espresso:#403D39
--ink:#171717  --ink-60:#403D39  --ink-35:#6B625A  --ink-15:rgba(64,61,57,.16)  --blush:#E7E4DE
--sage:#4E6A45 (success)  --danger:#A4432F
--font-display / --font-body: "Inter", system-ui   (variable woff2 in /fonts)
--space-2:.5rem  --space-3:1rem  --space-4:1.5rem  --space-5:2.5rem  --space-6:4rem  --space-7:7rem
--container:72rem
```
Look: cream/ivory background, near-black ink, **black solid buttons**, large Inter headings with a two-tone heading style (`<h2 class="display">Word <em>word.</em></h2>`; the `em` is the lighter taupe), 14–18 px rounded cards, thin taupe borders. Everything is mobile first; breakpoints at 620 px (phone), 760, 900 and 1000 px. A few older token names are misleading (`--linen` is the ivory, `--mauve` is now near-black); read the comment at the top of the file.

**Gotchas:** later CSS rules override earlier ones (the file is append-only history); phone layouts often rely on `@media (max-width: 620px)` blocks at the bottom of the file. After CSS changes, check 390 px and 1280 px.

---

## 10. Notifications

| Channel | Provider | Code | Sent when |
|---|---|---|---|
| Client email | Resend | `_shared/mail.ts` (`sendEmail`, `page`) | booking confirmation (after the webhook), reminders (3 days, ~24 h form reminder), moved/cancelled notices, waitlist openings, fee/refund notices, review request (day after), rebook nudge (4 weeks), restock (2 months), shop order receipt and "ready for pickup / shipped / delivered", gift certificate delivery, membership receipts, consult replies, owner replies to questions, GlossGenius-import invitation. "Stop these emails" link (`client-prefs`, HMAC token) covers the marketing ones; appointment emails always go out. |
| Client SMS | Twilio | `_shared/sms.ts` | day-before reminder and waitlist openings, **only** when `contacts.sms_ok`/`bookings.sms_ok`. Inactive until `TWILIO_*` secrets exist. |
| Auth email | Supabase Auth via Resend SMTP | configured in the Supabase project | magic sign-in links |
| Owner alert | feed row + Web Push + email | `_shared/notify.ts` (`studio_alerts`, `studio_push`, `web-push` with `VAPID_*`) | new order, booking, cancellation, member join, question, low stock, waitlist, gift |
| Owner digest | email + push | `functions/studio-digest` (daily) | ranked priorities for the day |
| iPhone push | (planned) | `push_tokens` table exists, no sender yet | n/a |

De-duplication: `sent_messages (kind, ref)` unique. Per-person email opt-out: `contacts.email_ok`.

---

## 11. Where a lifting-partner feature would plug in

### What to reuse (and where)

| Need | Reuse | Notes |
|---|---|---|
| Sign-up / login | **Supabase Auth magic link** (`js/account.js`, `clients` table, `db.auth.getUser(jwt)` in functions) | Identity is the verified email. `clients.id = auth.users.id`. Add a `lifter_profiles` table keyed by `client_id`. |
| Per-person data + privacy | The **RLS "own rows" pattern** (`auth.uid() = id`) and **service-role edge functions** | Anything shown to *other* members must be exposed through a `security definer` function or a view (like `day_availability` and `public_reviews`), never by opening tables. |
| Posting a session (date, time, place) | The **date + `start_min` + `dur_min`** convention, `laInstant()`, `fmtWhen()`, `hoursUntil()` in `_shared/bookings.ts`; the month-grid/day-grid UI in `js/book-section.js` + `js/booking.js` (copy and trim) | Timezone is hard-coded to `America/Los_Angeles`: add a `tz` column per session if the club is not LA-only. |
| Join / leave and waiting list | `waitlist` table + `offerWaitlist()` pattern; `manage_token` link pattern for leave/cancel without logging in | |
| Reminders | `client-reminders` hourly cron + `sent_messages` once-only ledger | Add a "your lift is tomorrow" message type. |
| Email/SMS/push | `sendEmail`, `page()`, `sendSms`, `notify.ts` | Add opt-in column(s) like `contacts.email_ok/sms_ok`. |
| Rate limiting / abuse | `guard.ts` `tooMany(db, req, key, max, minutes, email)` + `request_log` | Use on post/join/report endpoints. |
| Owner/moderator tooling | `js/studio-app.js` `TOOLS` array + `studio` function actions + `studio_alerts` | New "Lifting" tool in Studio for review/removal. |
| Rate/trust signals | Verified-client gate pattern in `reviews` (only people with a real history can post) | Possible model for "must have a completed profile to post". |
| Content from the owner | `site_settings` key/value + `js/site-text.js` | Club rules/copy can be owner-editable. |
| Styles | Tokens and components in section 9 | Reuse `.btn-solid`, cards, chips, accordions, modals. |
| Money (optional) | Stripe Checkout + webhook `metadata.kind` dispatch | Only if sessions or club membership are paid. Add `kind: "lift"`. |

### What's missing (must be built)

1. **Skill level.** Nothing like it exists. Add a Postgres enum (or `text check`) `lift_level ('beginner','intermediate','advanced','elite')` and store it on both the member profile and each posted session. Decide the matching rule up front (same level only, or ±1 level; recommend ±1 with an explicit filter).
2. **Multi-person capacity.** Bookings are one-at-a-time via `no_overlap`. A lift session needs `capacity` and a participant list. Do it with a `lift_session_members` table and a `security definer` RPC that locks the session row (`select … for update`) before inserting, the same idea as `take_stock()`. Do **not** reuse the exclusion constraint.
3. **Location.** There is no places/maps/geo support. Choose the minimum: a free-text gym name + city/area, or a `places` table later. Decide what is public vs shown only after joining.
4. **User-to-user visibility.** Today clients only ever see their own data. The feature needs **public/read-by-members** views (display name, level, session details) and strict control over what other members can see. Never expose email or phone to other members.
5. **Moderation and safety.** Report/block, remove a post, ban a user, minimum age/consent, and a rules page. Nothing exists. The owner-only `studio` function is the place for the admin side; the client system has **no roles**, so add an `is_moderator` flag or a small `roles` table.
6. **Messaging between partners.** None. Simplest: after joining, reveal an on-site thread or a relay email (`sendEmail` with `reply_to`), not raw contact details.
7. **Feed / discovery UI.** A list with filters (date, level, area) and a "post a session" form. Build as a new section/page; follow the `data-feature` + `js/<feature>.js` + DOM-event conventions.
8. **Privacy and legal copy.** `privacy.html` does not cover public names or locations. Ask the user before editing it.
9. **Branding/copy.** Everything user-facing is spa copy. Decide whether the club gets its own look.
10. **Timezones, recurring sessions, cancellations** have no equivalent beyond the single LA timezone and one-off bookings. Decide scope.

### Suggested shape (sketch, adapt as needed)

```sql
create type lift_level as enum ('beginner','intermediate','advanced','elite');

create table lifter_profiles (
  client_id uuid primary key references clients (id) on delete cascade,
  display_name text not null,
  level lift_level not null,
  home_area text,
  created_at timestamptz not null default now()
);

create table lift_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references clients (id) on delete cascade,
  date date not null,
  start_min int not null check (start_min between 0 and 1439),
  dur_min int not null check (dur_min > 0),
  place text not null,
  level lift_level not null,
  capacity int not null default 2 check (capacity between 2 and 12),
  focus text,                       -- push / pull / legs / full body…
  status text not null default 'open' check (status in ('open','full','cancelled','done')),
  created_at timestamptz not null default now()
);

create table lift_session_members (
  session_id uuid references lift_sessions (id) on delete cascade,
  client_id  uuid references clients (id) on delete cascade,
  status text not null default 'joined' check (status in ('joined','left','removed')),
  joined_at timestamptz not null default now(),
  primary key (session_id, client_id)
);
-- public read goes through a security-definer function / view (names + levels, no emails); writes go through an edge function `lifting`
```
Plug-in points: add `functions/lifting/index.ts` (actions `list`, `post`, `join`, `leave`, `cancel`, `report`, using the skeleton in section 8), `js/lifting.js` + a section in `index.html` (or a new page), an entry in `js/site-config.js` features (`"lifting"`), a Studio tool for moderation, and a reminder type in `client-reminders`.

---

## 12. Run it locally, known bugs, TODOs and quirks

### Run it locally
```bash
cd lumevina
python3 -m http.server 8765          # then open http://localhost:8765/   (no build step)
```
- With the shipped `js/site-config.js` the page talks to the **real** Supabase project (its public URL and publishable key are in that file). To run fully offline/demo, blank `SHOP.supabase` and `SHOP.key`; modules then fall back to localStorage demos.
- A `?preview=v3` / `?preview=v2` query switches the version for that browser only.
- **Server tests** (Node, no network): `node --import ./server/scripts/test-policy/register.mjs server/scripts/test-booking-policy.mjs` (also `test-membership-extras`, `test-openings`, `test-service-edits`, `test-shipping`, `test-confirmation-copy`, `test-facials-catalog`). Run them all after changing anything in `_shared/`.
- **Browser tests:** Playwright scripts in `scripts/app-tests/`; run with `NODE_PATH=$(npm root -g) node <script>`. Many are **stale** (they still expect the old v2/GlossGenius copy, the old "New Clients Start Here" name, flat $6 shipping text, etc.). Don't trust a failure there without checking.
- **Regenerate** after editing the menu: `node scripts/build-services.mjs` (rewrites the menu and gift sections of `index.html` and `server/functions/_shared/catalog.ts`). After editing FAQ/policy/knowledge copy: `node knowledge/scripts/build-bundle.mjs` (rewrites `_shared/knowledge.ts`).
- **Database:** paste `server/schema.sql` into the Supabase SQL editor (idempotency varies; later changes were applied as ad-hoc `alter table` statements and are only partly mirrored in the file, so **compare against the live DB** before assuming a column exists).
- **Deploy functions:** `npx supabase@latest functions deploy <fn> --project-ref <project-ref> --use-api --no-verify-jwt --yes` (needs a Supabase access token in `SUPABASE_ACCESS_TOKEN`). Set secrets with `supabase secrets set NAME=value`.
- **Site deploy:** just push the branch; Cloudflare builds and serves `lumevina/`.

### Secrets/config the backend expects (names only)
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_TAX` (on/off), `PAY_LATER` (on/off), `RESEND_API_KEY`, `FROM_EMAIL`, `OWNER_EMAIL`, `SITE_URL`, `SITE_VERSION`, `STUDIO_SIGNIN_EMAILS`, `STUDIO_KEY` (legacy), `STUDIO_MAX_FACTORS`, `STUDIO_FACTOR_CHECK`, `CRON_KEY`, `CALENDAR_TOKEN`, `PREFS_SECRET`, `STUDIO_ADDRESS`, `REVIEW_URL`, `AUTO_LATE_FEE`, `COUNT_STOCK`, `ANTHROPIC_API_KEY`, `SHIPPO_API_KEY`, `SHIP_FROM_ZIP`, `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM` / `TWILIO_MESSAGING_SID`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, plus the Google Calendar credentials read in `_shared/google.ts`.

### Known bugs, TODOs and quirks
- **Open TODO:** 10.25% sales tax on in-studio (Studio) product sales is not built yet.
- **`privacy.html`** still says "Woodland Hills" while the rest of the site now says **Woodland Hills, CA**. Waiting for the owner's OK (legal page).
- **Stripe is test mode.** Klarna/Afterpay/Affirm only appear after the owner switches them on in the Stripe Dashboard. The site's "Pay with" lines assume that.
- **Price consistency:** Glow Premium is `$240` member price vs `$310` regular (`js/membership.js`, `server/functions/_shared/membership.ts`, plus text in `js/ask.js`, `knowledge/`, `texting/knowledge.md`, `index.html`). If the owner changes it, change all of them or use Studio → Plan prices (display + billing for new members).
- **The client-side hours/policy logic is duplicated in the server** (`js/hours.js` ↔ `_shared/hours.ts`; `js/policy.js` ↔ `_shared/bookings.ts`). Keep both in step.
- **Generated files** (`_shared/catalog.ts`, `_shared/knowledge.ts`, the MENU/GIFT blocks in `index.html`, `js/ask-skin.js`) are overwritten by their generators. Edit the source, not the output.
- **`css/styles.css` is append-only history.** Rules at the bottom win; search for the selector before adding another.
- **Sandbox note:** when the app is loaded from the agent sandbox, Supabase REST reads (`/rest/v1/site_settings…`) returned 401, probably the sandbox proxy rewriting the Authorization header. On the real site settings load fine; confirm on a real browser before blaming the code.
- **Owner-only Studio** is the only admin surface. There are no client-side roles.
- **Single-provider assumption** is everywhere (one calendar, `no_overlap`, "Evelyn" in copy, `STUDIO_SIGNIN_EMAILS`).
- **Documentation drift:** `README.md` still describes the old ivory/mauve + Cormorant/Jost design and a demo-only checkout; trust `server/README.md`, `NEXT-STEPS.md`, `GO-LIVE.md`, `EVELYN-NOTES.md` (newest entries last) and the code. `scripts/preview/build-hub.sh` builds the single-file preview hub used for the shareable Claude artifact.
- **Public repo:** never commit an owner email, the studio address, the review link or any key. Those live in Supabase secrets.

---

## Start here: the 5 files to read first

1. `lumevina/server/README.md` : what each backend piece does and how v3 (booking, membership, points) is wired and deployed.
2. `lumevina/server/schema.sql` : every table, the `no_overlap` constraint, RLS policies, views and RPCs. Your new tables go here.
3. `lumevina/server/functions/book/index.ts` (with `_shared/bookings.ts`) : the best example of a full edge function: auth, rate limits, validation, DB write, Stripe, email and the cancel/move rules.
4. `lumevina/js/account.js` (with `js/site-config.js`) : how sign-in, sessions and live-vs-demo mode work in the browser.
5. `lumevina/js/book-section.js` + `lumevina/css/styles.css` (`:root` tokens and the bottom ~600 lines) : the on-page calendar UI to adapt for posting/joining sessions, and the design system to match.

Then skim `lumevina/EVELYN-NOTES.md` (newest entries at the bottom) for the owner's standing preferences before you write any copy.
