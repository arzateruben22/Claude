# Taking Lumevina live

**Launching with booking on the website (Thursday, December 3, 2026)? Start with `LAUNCH-DAY.md`: the gates, tonight's order of work and the morning's switch.** This file is the long version of each step.

A plain checklist, in order. Steps marked **(Claude)** are code work to ask for in a session; everything else is an account to create or a button to press. Keys and passwords never go in chat or in the code: they're pasted into Supabase as "secrets" (step 3).

## The fast path: the shop live in one sitting (v2, booking stays on GlossGenius)

Everything in the code is built; what's left is accounts and settings, done with Evelyn at the keyboard. For the shop on its own you need only: the **domain**, **Stripe**, **Supabase**, **Netlify or Cloudflare Pages**, **Resend** and (optional, the chat falls back to keyword answers without it) **Anthropic**. Skip for now: Twilio (texts are v3), the Google calendar sync (booking stays on GlossGenius), Apple Developer and Google Play. Order: section 2 (accounts) → section 3 (connect) → section 4 (test mode, then one real $1 purchase and refund) → section 5 (launch) → section 8 (the first day's traffic). The things that can't be hurried: Stripe activating live payments, the domain's DNS, and her California seller's permit if she doesn't have one (STOREFRONT.md, Step 1).

**The shelf is counted.** `js/site-config.js → shop.countStock` is `true` (her Nov 28 spreadsheet: 131 units across 34 products in stock): a product at 0 reads "Out of stock" and 2 or fewer shows "Only … left". Don't set the `COUNT_STOCK` secret (it only exists to switch counting off). She keeps counts and costs right in Studio → Inventory, and still gets a "New order" notification for every order.

## 1. Finish the last build pieces (Claude)

- [x] **Shop checkout through Stripe** (built Oct 20): cards, Apple Pay, Google Pay, pay-over-time where switched on, sales tax by Stripe Tax, shipping or pickup, gift certificates. It turns on when `js/site-config.js → shop` is filled in.
- [x] **Shared stock** (built Oct 20): the products table; an online sale and a Sell in the dashboard take from the same count.
- [x] **Dashboard Inventory** on her real products (built Oct 20; recounted from her GlossGenius inventory on Nov 20, and counted again on Nov 28 from her inventory spreadsheet: 131 units across 34 products in stock; the shop shows 29 of them, and 5 more are held back until she OKs their names).
- [x] **Lumevina Studio** (built Oct 20): the dashboard on her phone, with notifications and a morning email.
- [x] **v3** (built Oct 20): booking on the website (deposits, a card on file, reminders by email and text, moving and cancelling online, a waitlist), Glow Membership and Glow Points for real, and her GlossGenius jobs in the dashboard (Appointments: checkout with tips, fees, booking for a client; the GlossGenius client import and invitation). Off until `version: "v3"` in `js/site-config.js`; try it any time with `?preview=v3`. Section 6 is the switch-over.
- [x] **Selling past the client list** (built Oct 21, STOREFRONT.md): the consult gate on the actives, the Personalized Skin Consultation ($75, online or in person; was the $35 online Skin Consult), Buy again in My Profile, structured data and share tags for search, the Skin School clips (twelve flat and solid explainers, each cut 9:16 for TikTok), and the course's own structured data and lesson links. Waiting on Evelyn: the three brand emails (step 0 there).

## 2. Create the accounts (about 30 minutes, in Evelyn's name)

| Account | What it's for | Cost |
|---|---|---|
| **Domain** (Cloudflare or Namecheap), e.g. lumevina.com | the web address | ~$15–20 a year |
| **Stripe** (stripe.com), with her bank account | card payments, deposits, Klarna / Affirm / Afterpay | ~3% per card payment, no monthly fee |
| **Supabase** (supabase.com) | the shared calendar, stock, orders and client questions | free to start |
| **Netlify** or **Cloudflare Pages**, connected to the GitHub repo, folder `lumevina` | hosting the website | free |
| **Resend** (resend.com) | booking and order emails | free to start |
| v3: **Twilio** (twilio.com), optional | the day-before text reminder (US texting needs its A2P registration, a few days) | ~$2 a month plus about a cent a text |
| **Google Cloud**, signed in with the Google account GlossGenius syncs to | keeping the two calendars in sync | free |
| **Anthropic** (console.anthropic.com) | Ask Lumevina's answers | a few dollars a month |
| Later: **Apple Developer** and **Google Play** | the app in the stores | $99 a year; $25 once |

## 3. Connect them (Claude can walk through this live)

1. **Supabase:** create the project, then run `server/schema.sql` in its SQL editor, then `server/seed-products.sql` (her 55 products (7 held back as drafts until she OKs their names) and the Personalized Skin Consultation, from `node scripts/seed-products.mjs`; with `countStock: false` they go in with no count, and running it again later never overwrites a count she typed; `products.consult` marks the actives that need her yes first, `server/README.md` → The consult gate).
2. **Secrets:** paste the keys into Supabase (Project → Edge Functions → Secrets): Stripe, Anthropic, Resend, the three Google ones from `server/scripts/google-auth.mjs`, and two for her dashboard: **`STUDIO_SIGNIN_EMAILS`** (the emails that may sign in as the owner; setting it is what turns the real sign-in on, see *Evelyn's sign-in* at the end of this file) and **`CRON_KEY`** (a random 32+ character string for the scheduled jobs, the morning email and the reminders; no person ever types it). Also: **`SITE_URL`** (the website's address), **`OWNER_EMAIL`** (where her order alerts and morning email go), and **`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`** for phone notifications (make the pair once with `npx web-push generate-vapid-keys`).
3. **Deploy** the server functions: `supabase functions deploy` (the list is in `server/README.md`).
4. **Stripe webhook:** in Stripe → Developers → Webhooks, point it at the `stripe-webhook` function's address, with the events in `server/README.md` → Turning on v3 → Stripe (the checkout.session.* ones for the shop; v3 adds invoice.paid and customer.subscription.*).
4b. **Stripe for the shop:** she already has a Stripe account (her answer, Nov 11): sign in to it rather than opening a new one. Settings → Payment methods: turn on Apple Pay, Google Pay, and Klarna, Afterpay and Affirm (she said yes to pay later; the checkout page already says so). **Sales tax:** set up Stripe Tax (her business address and California registration), then add the secret `STRIPE_TAX=on`. Selling products in California needs a seller's permit: she has one (Nov 11). Her City of LA business tax certificate covers retail, and her liability insurance covers product sales (both checked, Nov 11). The launch session: a Sunday or Monday afternoon, her choice.
5. **GlossGenius:** turn on Google Calendar sync, both ways.
5b. **Client sign-in:** in Supabase → Authentication → URL Configuration, set the Site URL to the website's address and add it to Redirect URLs (the emailed sign-in link comes back there).
6. **The website's settings** (`js/site-config.js`): fill in the Supabase address and public key for the shop, the calendar sync and Ask Lumevina.
6b. **Morning email:** schedule `studio-digest` once with Supabase cron (`server/README.md` → Lumevina Studio).
6c. **Evelyn's phone:** open `<her site>/dashboard.html` in Safari → Share → Add to Home Screen → open **Studio** → sign in (the emailed code, then the authenticator code) → Turn on notifications → Send a test. Studio opens as an app: a bar at the bottom (Home, Checkout, Calendar, Clients, Features), a screen for each tool, her checkout page on the same bar (`js/studio-app.js`, `css/studio-app.css`; `?app=0` / `?app=1` switch it off / on, which helps if she ever wants the long page). The Account screen (Features → Account) is where the notification buttons and sign-out are.
7. **Domain:** she doesn't own one yet and is OK buying one in her name (Nov 11): buy it during the launch session (lumevina.com if it's free), then point it at Netlify or Cloudflare (they show the two records to add).

## 4. Test before real money

- [ ] Book a waxing (deposit), a facial (nothing due) and the acne consultation, with Stripe in **test mode**.
- [ ] Check each one shows in her Google Calendar and blocks the time in GlossGenius.
- [ ] Buy a product with Stripe's test card (4242 4242 4242 4242): Stripe's page opens, the receipt email arrives, stock drops by one on the website and in the dashboard, the order shows on her Shipping list, and her phone gets a "New order" notification.
- [ ] Buy a $50 gift certificate for someone else: they get the code by email; one dated for tomorrow goes out with the next morning email.
- [ ] Ask Lumevina a price question and a skin question (the skin one should go to Evelyn).
- [ ] After the test product order: ask the chat "where's my order?" signed in (it finds it), then signed out with the order number from the receipt email (LUM-…) and the same email. Mark it shipped on the dashboard with a tracking number and ask again: a Track my package button appears. Type a gift code into the chat: it says what's left.
- [ ] Send a skin question with a photo: it shows on the dashboard's Client questions with the photo and a line on what it shows; Send reply emails the test address, and (signed in) the reply appears in the chat.
- [ ] Skin plan: write one in the dashboard for a test email, sign in on the website with that email (the link arrives by email), see it under My Profile, then ask the chat "what do I use at night?" (answered from the plan) and "can I add vitamin C?" (goes to Evelyn).
- [ ] Gift certificate: buy a $100 one, then on the dashboard use it on a $50 visit ($50 should stay on it) and on a $120 visit (it covers the last $50; the client pays $70). "Check a gift balance" on the site should show each step, from another phone too.
- [ ] A sale at the studio: Clients → Check out on a test client, one product, paid cash. Stock drops, the receipt arrives, their Glow Points go up, the product shows under Buy again when they sign in, and the row's Purchases lists it. Then one with a pay link, paid with the test card.
- [ ] Switch Stripe to **live** keys, then the payment checklist below.

### Payments: the security checklist (read once, tick before the first real charge)

How it's built, so nothing here is a surprise: **no card number ever touches the website or the server.** Every payment (a product, a deposit, a membership, a pay link) opens Stripe's own page, and the card on file is kept by Stripe; the server stores only a card label like "Visa •••• 4242" and Stripe's ids. That keeps Evelyn in PCI's simplest tier (SAQ A, the questionnaire Stripe fills with her). Every price is worked out by the server from her own product and service tables, never from the browser. Stripe tells the server what was paid through a signed webhook (the signature is checked, old events are rejected, and a paid order is only ever finished once). Every table has row-level security: a signed-in client can read their own orders, bookings and plan and nothing else; the dashboard's changes go through functions that need her studio key. Scripts that hammer checkout, booking or the chat get a "slow down" after a handful of calls.

- [ ] **Live keys, live webhook.** `STRIPE_SECRET_KEY=sk_live_…` and a *new* webhook endpoint in live mode with its own `STRIPE_WEBHOOK_SECRET` (test and live secrets differ; a test event on the live deployment is ignored and logged).
- [ ] **`SITE_URL` is set** to her real https address, so Stripe only sends people back to her site.
- [ ] **Evelyn's sign-in:** `STUDIO_SIGNIN_EMAILS` set, her authenticator set up on her phone with its setup key saved in a password manager, `STUDIO_KEY` removed from Supabase's secrets, `CRON_KEY` 32+ random characters (see *Evelyn's sign-in* at the end). Nothing of it in a text or email.
- [ ] **The dashboard lives on its own address** (for example `studio.her-domain`, or the Supabase-hosted page behind her sign-in), not next to the public pages: her signed-in session sits in that page's browser storage, and a separate origin keeps the public site's scripts away from it.
- [ ] **HTTPS only, with the headers** in `_headers` (Netlify or Cloudflare Pages pick the file up; on Vercel copy them into `vercel.json`). Check with https://securityheaders.com after the first deploy.
- [ ] **Stripe Radar** is on (it is by default); turn on "block if CVC fails" and "block if postal code fails" in Stripe → Radar → Rules. 3-D Secure runs on Stripe's page when a bank asks for it, nothing to set.
- [ ] **Apple Pay** on her domain: Stripe → Settings → Payment methods → Apple Pay → add the domain (the verification file goes at `/.well-known/`).
- [ ] **Receipts and refunds:** Stripe → Settings → Emails, turn on successful-payment and refund emails as a second receipt. Refunds happen in Stripe's dashboard (the order's payment is linked from Shipping) or from the dashboard's checkout for a visit.
- [ ] **Pay over time** (Klarna, Afterpay, Affirm): switched on in Stripe → Settings → Payment methods (the site and the chat already say clients can). Check what each shows on a test order: they have their own smallest and largest amounts, typically cost her more per sale than a card does (check Stripe's current pricing), and only the ones that fit the order appear. They can't keep a card for later, so the booking deposit and memberships stay card-only on purpose, and the visit link offers them only when the client's card is already on file. If she'd rather not offer them: set `payLater: false` in `js/site-config.js` (the site's lines) and `PAY_LATER=off` (Stripe's pages).
- [ ] **Stripe Tax** on, with the studio's address, then `STRIPE_TAX=on`; check one test order shows California sales tax.
- [ ] **One real $1 test**: buy the cheapest item with a real card, see the order, stock, receipt and her notification, then refund it in Stripe and check the refund email arrives.
- [ ] **Two-step sign-in** on Stripe, Supabase, the domain registrar and Google (her calendar), with the recovery codes in her password manager.
- [ ] **Who gets alerts:** `OWNER_EMAIL` is the alerts address she gave in her launch questions (read it from that page; it's kept out of this public repo), and Stripe → Settings → Team has only her (and Ruben if she wants, as Developer, not Administrator).

## 5. Launch

- [ ] Instagram bio and Google Business profile link to the new site.
- [ ] Booking stays on GlossGenius at launch (Evelyn's choice): the site says "booking right here is coming soon". When she's ready, section 6.

**Not charging clients extra for the app.** Running costs are small (a few dollars to ~$50 a month to start, plus card fees). In-person services and physical products sold in the app aren't subject to Apple's in-app purchase cut; only digital products, like a future online course, would be.

## 6. Switching to v3 (booking, membership and points here)

One switch, when Evelyn is ready: everything below is built and tested; it needs the accounts above and these steps (`server/README.md` → Turning on v3 has the commands).

1. **Preview it first.** Open the site with `?preview=v3` at the end of the address (and `dashboard.html?preview=v3`). Only that browser sees it; "Previewing v3 · leave" in the corner ends it.
2. **Server:** run the current `server/schema.sql` (on a database that already exists, at least the three `alter table bookings add column` lines at its end: the one-move count and the cancellation-fee refund), add the v3 secrets (`SITE_VERSION=v3`; `REVIEW_URL` and `STUDIO_ADDRESS` from her launch questions page; Twilio later, as she chose), deploy the v3 functions, add the webhook events, turn on Stripe's customer portal, and schedule `client-reminders` hourly.
3. **Her dashboard:** check her hours; Clients → choose the GlossGenius client export (a CSV) → Import. Nothing is sent yet.
4. **Test mode run** (Stripe test keys, card 4242 4242 4242 4242):
   - [ ] A guest books a Brazilian: Stripe's page takes the $30 deposit; the confirmation email has "Cancel or move it"; it's in her Google Calendar and Appointments.
   - [ ] A facial with no deposit: Stripe's page only saves the card.
   - [ ] From the email link: move it (48+ hours ahead), then cancel it; book again the same month and the deposit comes off.
   - [ ] A full day offers the waitlist; cancelling a booking that day emails the person waiting.
   - [ ] Join Glow: Stripe's page at $175 (founding); My Profile shows 1 facial; book it with no deposit; pause, cancel, keep.
   - [ ] In Appointments: check out a visit with a product by the card on file; a pay link (open it on a phone); cash. Mark a no-show and charge the fee.
   - [ ] Book for a client from the dashboard with "email a card link"; the client adds a card from the email.
   - [ ] The hourly run: a reminder email for a booking 3 days out; the text the day before (if Twilio is set up).
   - [ ] Glow Points: the first booking shows 100 + the deposit's points in My Profile.
   - [ ] Skin profile: sign in, My Profile → Build my skin profile, save it; ask the chat a prep question that mentions a product you use ("I use a vitamin C serum…"): the answer fits, and "Noted in your skin profile" appears; forget the note in My Profile.
   - [ ] Teach the chat: answer an everyday skin question in Client questions with "Teach the chat" ticked; a general version appears in Teach the chat; approve it; ask the chat the same question from another browser and it answers in her words.
5. **Switch:** set `version: "v3"` in `js/site-config.js` and publish. Then Clients → **Invite**: one email to each imported client (a free profile gets them the $10 welcome reward toward a first $75+ booking or skincare order; anything already booked on GlossGenius stands).
6. **The weeks after:** GlossGenius appointments already booked stay on her calendar (the two calendars keep seeing each other through Google). Once none are left, GlossGenius can be cancelled.

Prices in v3: Glow **$185**, Ageless **$235** a month; the first 25 members keep the founding rate, **$175** and **$225**, for as long as they stay.

## 7. Making the chat know Evelyn (any time, v2 or v3)

- [ ] **Her 10 minutes:** the Skin Playbook link → Talk it through → **Start the 10 minutes**. Claude asks the 26 questions clients ask most, one after another; she talks or types. Her answers save as she goes; then they're exported, imported and bundled for the chat (`knowledge/README.md`, steps 3 and 4), and `ask` is redeployed.
- [ ] The rest of the playbook whenever she likes (Claude picks, or a topic).
- [ ] After that it grows by itself, with her approval: every everyday question she answers becomes a suggested answer in **Teach the chat**, and each signed-in client's skin profile and notes make answers specific to them.

## 8. Getting found: feeds, listings, ads (MARKETING.md), and selling past the client list (STOREFRONT.md)

**Day one, free (the fastest traffic is the people who already know her):**
- [ ] Text or email her existing clients the shop link (a free profile gets the $10 welcome reward).
- [ ] The shop link in the Instagram and TikTok bios, a story and a post, and the Skin School clips (`marketing/ads/out/video/`, 9:16) on TikTok, Reels and Shorts.
- [ ] Google Business Profile, Apple Maps, Yelp and Nextdoor (copy in `marketing/local-listings.md`).
- [ ] A QR code to the shop at the studio: counter, bags, receipts.
- [ ] Every link carries its UTM tag (`marketing/local-listings.md`), so the first week shows which one brought people.

**Days 1 to 7:** the feeds into Google Merchant Center and Meta Commerce (item 2 below; both review before listing, a few days), the sitemap into Search Console, then the $10 a day ads (item 4), once the Meta pixel and Google tag are on the site: **neither is installed yet**, and without them the ads can't measure or learn. Send Claude the two public ids (the pixel id and the Google tag id) and it adds them, behind the privacy page's wording.

1. **Google Business Profile, Nextdoor, Yelp, Apple Maps:** claim them with the copy in `marketing/local-listings.md`; the booking link with its UTM tag.
2. **Product feeds:** `node scripts/build-feed.mjs --site https://<her domain>` → `feed/google.xml` (Google Merchant Center: free Shopping listings and Maps) and `feed/meta.csv` (Meta Commerce Manager: Instagram and Facebook Shop, checkout on the website). Publish the `feed/` folder with the site and point each platform's scheduled fetch at it. Add barcodes to `scripts/gtins.json` as she reads them off the boxes.
3. **The welcome offer** (Dec 2 2026): the $10 reward for creating a profile stays; she dropped the WELCOME10 code, so there is nothing to set up in Stripe. Checkout still accepts any promotion code she makes later.
4. **Ads, when she's ready:** a Meta ad account and a Google Ads account in her name, her card; the Meta pixel and Google conversion tags on the site (Ruben); then the campaigns in `marketing/campaigns.md`, starting at $10/day each, 20 miles around Woodland Hills. Creatives: `node marketing/ads/build-ads.mjs` → `marketing/ads/out/`.
5. **Every Monday** Claude drafts the week's posts and ad variants into `marketing/weekly/`; she posts what she likes.
6. **Search and shares, already on the page:** `robots.txt` keeps the dashboard and the working folders out of search; `js/seo.js` writes the studio (hours, Woodland Hills, Instagram) and the whole shelf (price, stock, photo, the product's own link) as structured data for Google; the share tags in `index.html` give iMessage, Instagram DMs and the TikTok bio a title and the pore clip's poster. Once the domain exists: make the `og:image` address absolute (`https://<her domain>/img/school/video/8-2.jpg`), add `Sitemap: https://<her domain>/sitemap.xml` to `robots.txt` with a three-line sitemap (the home page, `docs/school/school.html`, `privacy.html`), and submit it in Google Search Console.

## Pre-launch check, Nov 24, 2026

Done in the repo: privacy policy (with a line on browser storage), 404 page, page descriptions on every public page, `noindex` on the receipt and shipping-kit pages, favicons on every page, alt text on every image, Content-Security-Policy and the other security headers (`_headers`; tested against the home page, booking, account, chat and each other page with no blocked requests), rate limits on booking, checkout, the assistant, the calendar feed and the gift-certificate balance check, the Mixi label colour (contrast), and no keys or secrets in the code.

Needs the live address: `sitemap.xml`, the full web address on the sharing-preview tags (`og:image`, `og:url`, canonical), confirming HTTPS and the headers on the host, a PageSpeed run.

Needs a decision: terms of service (not drafted yet: it would come from the FAQ's deposit, cancellation, membership auto-renewal and returns rules, for Evelyn, and ideally a lawyer, to approve), which analytics (a cookieless one keeps the site free of a cookie banner), error monitoring, and whether the database plan includes backups (check in the Supabase dashboard).

When an outside service is added (analytics, say), add its address to the Content-Security-Policy in `_headers`, or the browser will block it.

## Flash openings (slow-week offers): superseded Dec 2 2026

These are now **Last-Minute Openings**, saved on the server (`site_settings.openings`, written by Studio → Last-minute openings through `studio` → `openings_set`), so every device sees them and the server prices them. See *Reviews, the page's order, the policies box, Last-Minute Openings, inventory costs (Dec 2 2026)* below. What stood here (offers kept in the browser, a `flash_slots` table to fill) no longer applies.

## Gift certificates for one facial

The gift section (after About) offers the three facials plus a custom amount. A facial certificate is sent to `functions/create-checkout` as `serviceId`; the server takes the price and name from its own catalog (only `new-client-consultation`, `lumevina-custom-facial`, `ageless-grace-facial` are accepted) and `functions/_shared/orders.ts` issues it as a one-treatment certificate. Redeploy `create-checkout` and the order webhook with this change.

## Glow Points update (Nov 30 2026)

Run the new block at the end of `server/schema.sql` (it adds `contacts.legacy_points`, `contacts.welcome_used_at`, and `reward` / `reward_cents` on bookings and orders). Run its `update contacts ... legacy_points` line once, on the day the update goes live, so every client's balance that day keeps its old value (100 = $10). Then redeploy `book`, `studio-book`, `create-checkout`, `rewards`, `studio` and the Stripe webhook (they all use `_shared/points.ts`). Shop rewards are applied as a one-time Stripe coupon; when one applies, Stripe's promotion-code box is turned off for that order (one reward or promo per transaction).

## Deposits, forms and the 24-hour policy (Nov 30 2026)
- Run the new block at the end of `server/schema.sql` (the `form_responses` table).
- Deploy `book`, `studio`, `studio-book` and `client-reminders` again (they share `_shared/bookings.ts` and the new `_shared/service-settings.ts`).
- Evelyn sets her deposits and forms in the dashboard (Settings → Deposits, Settings → Forms) with her studio key; until she does, the menu's deposits stand and no forms are asked for.
- The late charge is now 50% of the service (less the deposit kept), charged automatically when a client cancels or moves less than 24 hours ahead. Stripe's page and the sign-off box say so. If she still books through GlossGenius, set the same policy there.

## Drop shipping and order tracking (Nov 30 2026)
- Run the new block at the end of `server/schema.sql` (order columns, `contacts.ship_address`, the `shelf` view with brand).
- Deploy `create-checkout`, `stripe-webhook`, `studio` and `ask` again (they share `_shared/orders.ts`, `_shared/lookups.ts` and the new `_shared/fulfillment.ts`).
- Shipping is $6 now (create-checkout and js/cart.js); the site's copy says "calculated at checkout" (see *Shipping wording* at the end). Evelyn's drop-ship brands are saved from the dashboard's Inventory with her studio key; until then Face Reality, GlyMed Plus and Kin Aesthetics drop ship.

## This Week's Openings and forms at booking (Nov 30 2026)
- Run the new block at the end of `server/schema.sql` (bookings.offer_id, offer_label, offer_cents).
- Deploy `book`, `studio`, `studio-book` and `stripe-webhook` again (`_shared/bookings.ts`, `_shared/visits.ts` and the new `_shared/openings.ts`).
- Evelyn's openings save to site_settings "openings" from the dashboard with her studio key; `flash_slots` is no longer used.

## Website reviews (Nov 30 2026)
- Run the new block at the end of `server/schema.sql` (reviews table, public_reviews view, contacts.review_reward_at / review_used_at, 'review' in the reward checks).
- Deploy the new `reviews` function (`supabase functions deploy reviews --no-verify-jwt`), and `book`, `create-checkout`, `rewards`, `studio`, `client-reminders` again.

## Glow and Glow Premium (Nov 30 2026)
- Run the new block at the end of `server/schema.sql` (memberships.gift, gift_note, gift_at).
- Deploy `membership`, `book`, `studio`, `studio-book` and `stripe-webhook` again (`_shared/membership.ts`, `_shared/bookings.ts`, `_shared/visits.ts`, catalog.ts with the Glow Premium Facial).
- New joins are priced from the plans ($175 / $260 from Dec 1; $240 for Premium before that); existing subscriptions keep the price they joined at until changed in Stripe.

## Security pass (Dec 1 2026)
- Run the new block at the end of `server/schema.sql` (row level security on `flash_slots` and `notifications`, the two tables that had it off).
- Deploy again: `studio`, `studio-book`, `studio-digest`, `client-reminders`, `gift-cards`, `client-plans`, `calendar-feed` and `book` (they share `_shared/studio.ts`, `_shared/guard.ts` and `_shared/contacts.ts`).
- Secrets, set in Supabase (never in the repo or in chat): `CALENDAR_TOKEN` 24+ random characters (shorter and the feed stays shut); `PREFS_SECRET` 20+ random characters (it signs the unsubscribe links; with none set, links simply don't work rather than being forgeable).
- Ten wrong keys (the old shared key, the cron key, or calendar tokens) from one connection in a quarter hour turns that connection away for the rest of it, even with the right key. Evelyn sees "Too many wrong keys from this connection. Wait 15 minutes." The sign-in below makes the shared key unnecessary.
- Prove the database is closed before launch, with the **anon** key from the project's API settings (kept in a shell variable, never pasted anywhere): `curl -s "$SUPABASE_URL/rest/v1/clients?select=*" -H "apikey: $ANON_KEY"` and the same for `bookings`, `orders`, `contacts`, `intake_forms`, `reviews`, `flash_slots`, `notifications`. Every one should answer `[]` (or a permission error), never rows. Then open Supabase's Security Advisor and clear what it lists.
- Turn on two-step sign-in for the accounts that can reach everything: Supabase, Stripe, GitHub, the domain host and the email provider.
- The bookings' `consent` record now also stores the policy it was given under (`policy: { cancelHours, lateRate }`).

## Evelyn's sign-in (Dec 1 2026)
Replaces the shared studio key with an emailed code plus an authenticator-app code (Supabase Auth, `js/studio-auth.js`). The server lets a request into the dashboard's functions only when Supabase vouches for the session and it is still alive, its email is in `STUDIO_SIGNIN_EMAILS`, and the session has passed the authenticator step (`aal2`). Passkeys are stronger against fake login pages, but Supabase still labels its passkeys beta ("the API may change"), so this uses the stable authenticator route; passkeys can be added once they leave beta.

1. **Supabase → Authentication:**
   - Email sign-in on (it is by default), with **custom SMTP** (the Resend account): Supabase's built-in sender allows only a couple of emails an hour.
   - **Email Templates → Magic Link:** under the link, add the line `Or enter this code: {{ .Token }}`. The site's client sign-in keeps using the link; the studio sign-in uses the code. Set the email **OTP expiry** to 10 minutes.
   - **Multi-factor:** authenticator app (TOTP) enrolment and verification on (the default).
   - Add her user: Users → Add user → Create new user, her email, a long random password nobody will ever use, **Auto Confirm User** ticked. Add Ruben's the same way if he should get in too.
2. **Secrets** (never in the repo or in chat): `supabase secrets set STUDIO_SIGNIN_EMAILS="evelyn@…,ruben@…" CRON_KEY=<random 32+ characters>`. (`OWNER_EMAIL`, singular, is where her alerts go; it is a different thing.)
3. **The two cron jobs** (morning email, reminders) now send the cron key: store it in Vault as `cron_key` and point both `cron.schedule` calls at it (`server/README.md` shows the SQL).
4. **Deploy again:** `studio`, `studio-book`, `studio-digest`, `client-reminders`, `gift-cards`, `client-plans`.
5. **First sign-in, with Evelyn beside you:** open `dashboard.html` → her email → the emailed code → set up the authenticator (on a computer, scan the square with her phone; on the phone itself, tap Copy and paste the setup key into the Passwords app) → type its code. **Save the setup key in a password manager right then**: it is how she gets back in after losing the phone. Do this straight after creating her user: until she has set up the authenticator, whoever reaches her inbox could set up their own.
6. **Then** `supabase secrets unset STUDIO_KEY`. The dashboard's door is already closed to it the moment `STUDIO_SIGNIN_EMAILS` is set, but nothing needs it, so delete it.
7. **Prove it** (with `$SUPABASE_URL` in a shell variable): `curl -s -X POST "$SUPABASE_URL/functions/v1/studio" -H "Content-Type: application/json" -d '{"action":"alerts"}'` must answer `{"reason":"studio_key","why":"sign_in"}`; the same call with the old key in `x-studio-key` must answer that too; a client account's session must answer 403 (`not_owner`); a session that has done only the email step must answer 401 with `"why":"second_step"`. **The one that matters most:** from a session that has done only the email step on an account that already has its authenticator, try to add a second authenticator (enrol, then verify it with a second app). Supabase's docs don't say whether it lets you; either way the studio functions must then answer 403 `"why":"extra_factor"` for every session on that account, until you remove the extra one (`select id, status, created_at from auth.mfa_factors where user_id = (select id from auth.users where email = 'evelyn@…');` then delete the row that isn't hers). Then, from her phone, Settings → Lumevina Studio → **Sign out my other devices**, and check the other device is sent back to the sign-in.
- **Lost phone:** sign in on another device (the emailed code, then a code from the setup key saved in the password manager), then Settings → Lumevina Studio → **Sign out my other devices**. The old phone's session is refused straight away.
- **"Studio is locked" on her screen** means the account has a second verified authenticator the server doesn't expect: someone added one (so check her email account's security, change its password, and remove the extra factor as above), or you added a deliberate backup (then set `STUDIO_MAX_FACTORS=2`). `STUDIO_FACTOR_CHECK=off` switches the check off if Supabase turns out not to return the list of authenticators; leave it on otherwise.
- **Lost the authenticator altogether:** in Supabase's SQL editor run `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'evelyn@…');`, then she signs in and sets up a new one. Until then nobody can get in as her, including her.
- **Locked out and she needs in now:** `supabase secrets unset STUDIO_SIGNIN_EMAILS` and set `STUDIO_KEY` again (20+ characters). The dashboard goes back to the old key box until the sign-in is switched on again.
- Re-run `scripts/security-tests/` (its README says how) after any change to the sign-in or the studio functions, and once more before launch.
- Not built: a list of her signed-in devices (only "sign out my other devices"), and a time limit on how long a phone stays signed in (Supabase's Pro plan has session time-boxing and inactivity timeouts, Authentication → Sessions; turn them on if she wants her phone to ask again after, say, 30 days).

## Membership copy, Glow Premium $260, no early access (Dec 1 2026)
- Deploy `membership`, `book`, `studio`, `studio-book`, `stripe-webhook` and `ask` again (`_shared/membership.ts` has the $260 price and the peel exclusion, `_shared/openings.ts` no longer holds anything back for members, `_shared/knowledge.ts` was regenerated with the new plan text).
- Nothing to change in Stripe: each subscription is created with its own `price_data`, so there is no product or price to edit. New Glow Premium joins pay $260 on Stripe's page; anyone who joined at $240 stays on $240 until their subscription is changed in Stripe.
- No schema change.

## The Facials menu, Ageless Grace gone, Request a Time (Dec 1 2026)
- Deploy `ask` (the "After-hours request from …" alert title and the regenerated `_shared/knowledge.ts`) and `create-checkout` (the gift certificate list is three facials now), and again the functions that share the price list (`_shared/catalog.ts` has the new New Clients Start Here and Glow Premium lines and the retired Ageless Grace ids): `book`, `studio`, `studio-book`, `stripe-webhook`, `client-reminders`, `client-plans`, `calendar-feed`, `gift-cards` and `membership`.
- No schema change and nothing to set in Stripe. The Request a Time form posts to `ask` as a question of kind `request` (no new table); Evelyn sees it under Studio → Questions.
- Check once live: send a test request from the menu's Request a Time, see it in Questions with the push, answer it, and confirm the client gets the email.
- **Facial deposit ($50, non-members):** `_shared/catalog.ts` now carries it, so the redeploy list above covers it. While clients still book on GlossGenius, **set the same $50 deposit on the facials there** (Evelyn does this in GlossGenius; the website can't). The menu shows "$50 deposit" in both versions.

## Shipping wording (Dec 1 2026)
- Deploy `client-reminders` again (the restock email says "calculated at checkout" now) and `ask` (it has the regenerated `_shared/knowledge.ts`; skip it if you deploy `ask` for the Facials change above anyway).
- The cart and `create-checkout` still charge the flat $6 (members free). Nothing in the copy states it; when rates that depend on the items or the address are built, change `js/cart.js` and `create-checkout` together and the wording needs no change.
- **Merchant Center / Meta:** the Google feed no longer has a shipping price per item; in Merchant Center set Shipping and returns to match what checkout charges. `feed/meta.csv` never had one.

## The phone booking page (Dec 1 2026)
- Static files only: **nothing to deploy on the server** (no function or schema change; `_shared/catalog.ts` and the knowledge bundle regenerate to the same text) and nothing to set in Stripe. Publish the site files: `index.html`, `css/styles.css`, `js/services.js`, `js/sectors.js`, `js/flash.js`, `js/book-section.js`, `js/service-sheet.js` and the two new scripts `js/first-visit.js` (the first-visit list) and `js/anchor-land.js` (links land on their section). Keep their `<script>` tags in `index.html` (`first-visit.js` after `service-sheet.js`; `anchor-land.js` after `main.js`) if the page is ever rebuilt.
- **GlossGenius:** "Book your next visit" and every Book in the first-visit list open her GlossGenius page, which can't be sent to one service, and the list tells new clients to "choose the service with the same name". Check that her public GlossGenius page lists those services under the same names (New Clients Start Here and its dermaplaning option, New Client Consultation + Treatment, In-Person Consultation) and has the $50 facial deposit set (see the facial deposit note above).
- **Last-minute openings link:** it follows the openings section exactly (Studio → This Week's Openings: at least one bookable opening, section switched on). It only exists while booking runs on the website; nothing to configure.
- **Preview hub:** `scripts/preview/build-hub.sh` puts "← Everything Lumevina" in the menu of the hub's two copies of the site and hides the floating tab on them at phone width; republish the hub after any site change as before.

## The Studio's Calendar and the preview hub (Dec 1 2026)
- Static files only: **nothing to deploy on the server**. Publish `js/studio-app.js`, `css/studio-app.css`, `js/studio-appointments.js`, `js/studio-checkout.js`, `js/studio-priorities.js` (the Studio), `js/booking.js`, `js/account.js` and `js/reviews.js` (the website now ignores a preview booking cancelled in the Studio) with the rest of the site files.
- **Her real Studio:** while the site is in GlossGenius mode (v2) the Calendar tab says her appointments are in GlossGenius (it used to be empty); once `version` is `v3` or `v4` in `js/site-config.js` the Appointments card takes its place, and the Studio and Checkout tabs read the real bookings as before. Nothing to set.
- **Preview hub:** `scripts/preview/build-hub.sh` builds her dashboard twice: `dashboard.html` as v4 (beside `site.html`, so a booking made there shows in its Calendar and Checkout) and `dashboard-simple.html` as v2 (beside `site-simple.html`). The hub's links no longer carry `?preview=v4`. Republish the hub after any change as before.
- **GlossGenius calendar:** GlossGenius has no public API, so her appointments there can't be pulled into the Studio without its calendar-sync link; not built (see EVELYN-NOTES.md).

## Services & Pricing, simpler, and "Acne Program" (Dec 1 2026)
- Deploy `ask` again: its context and the regenerated `_shared/knowledge.ts` say Acne Program now (two lines in `ask/index.ts`). The texting bot's `texting/knowledge.md` is regenerated the same way; copy it wherever that bot reads it. Nothing else on the server changes (`_shared/catalog.ts` is the same).
- Site files to publish: `index.html`, `css/styles.css`, `js/services.js`, `js/ask.js`, `js/service-sheet.js`, `js/first-visit.js`, `js/start-here.js`, `dashboard.html`.
- **GlossGenius:** rename the Acne Bootcamp category and the Monthly Acne Treatment text there to **Acne Program**. While clients book on GlossGenius the site's "First visit? Look for New Clients Start Here or Acne Program" line has to match what they see.
- Left as they were, on purpose: Skin School lesson 14-1 and its video, the marketing files, `GLOSSGENIUS-SERVICES.md` (GlossGenius's own text), and the published Skin Playbook page (publish it again to show the new name; its sources are updated).

## Reviews, the page's order, the policies box, Last-Minute Openings, inventory costs (Dec 2 2026)
- **Database, once:** run `server/schema.sql` again (it is safe to repeat). The new line is `alter table products add column if not exists cost_cents ...`: her private cost for each product. The public `shelf` view is unchanged, so costs never reach the website.
- **Deploy these functions again** (they share the changed `_shared/openings.ts`, `bookings.ts`, `points.ts` and `visits.ts`): `book`, `studio`, `studio-book`, `studio-digest`, `stripe-webhook`, `create-checkout`, `client-reminders`, `membership`, `rewards`, `reviews`. Nothing changes in `ask` (the chat's knowledge is the same).
- **Site files to publish:** `index.html`, `dashboard.html`, `css/styles.css`, and `js/`: `anchor-land.js`, `book-section.js`, `booking.js`, `cart.js`, `first-visit.js`, `flash.js`, `inventory.js`, `policy.js`, `policy-sheet.js` (new), `reviews.js`, `rewards.js`, `service-sheet.js`, `services.js`, `studio-app.js`, `studio-reviews.js`, `account.js`, `manage.js`. `dashboard.html` now also loads `js/hours.js` (so her form can check her hours).
- **`book` needs the policies tick:** `create` refuses a booking without `consent.policies: true` (reason `policies`). Pages published before this change can't book until the visitor reloads. Deploy the site files and `book` together.
- **Last-Minute Openings:** nothing to set. A booking at an opening's own exact time (1:15 PM) is allowed only with that opening; everything else stays on the half hour. The database's overlap rule already works on any minute (`int4range(start_min, start_min + dur_min + 30)`), so a booking at 1:15 PM blocks the right stretch. Her existing openings keep working (a percent, dollar or add-on offer is unchanged; a "special price" is now a flash price for that treatment). To try it before launch: post an opening for next week in Studio → Last-minute openings, open the site with `?preview=v4` as a returning client, tap **Book this opening**, and check that the booking shows 1:15 PM in Studio's Calendar and in Google Calendar.
- **Returning clients:** `checkOffer` treats a client as returning when the email has a held, done or missed booking, or `contacts.visits > 0` (GlossGenius history counts on import). Import her GlossGenius client list (Studio → Clients) before promoting a returning-clients opening, or longtime clients who only booked there will be told it's for returning clients.
- **Reviews:** the 10% thank-you is gone everywhere (site, `priceVisit`, `create-checkout`, `rewards`, the after-visit email). The review columns stay in the database but nothing sets them. Longtime clients with GlossGenius history (`contacts.visits`) can review after signing in to My Profile.
- **Inventory:** after the schema change, her costs and alert points save through `studio` (`shelf_set`) and come back to her through `shelf_private` with her studio key, so every device agrees. Until the function is deployed, costs are kept in that browser only.
- **Not tested for real:** none of this has run against the real Supabase or on a real phone (only the server code under Node with a fake database, and a phone-sized browser).

## Two products moved, Location & Parking (Dec 2 2026)
- **Database, once:** run `server/seed-products.sql` again (safe to repeat). `gm-fulvic-elixir` moves to Serums and `dm-med-shield-e` to Moisturizers; stock, prices, costs and *On site* stay as she set them.
- **Deploy these functions again** (they share the changed `_shared/bookings.ts`, whose confirmation and reminder emails carry the new directions): `book`, `studio`, `studio-book`, `stripe-webhook`, `client-reminders` (its reminder text changed too), `membership`, `rewards`. Deploy `ask` too: the chat's knowledge (`_shared/knowledge.ts`) is regenerated with the new FAQ. Copy the regenerated `texting/knowledge.md` to wherever the texting bot reads it.
- **Set `STUDIO_ADDRESS`** (`supabase secrets set STUDIO_ADDRESS="<her address>"`, typed at launch, never in the repo) before booking moves onto the website: the FAQ says the exact address is in the appointment confirmation email. Without it the email's *Where* row says only "Lumevina Aesthetics Spa, Woodland Hills" and sends the client to "your booking text from Evelyn".
- **Site files to publish:** `index.html`, `css/styles.css`, `js/catalog.js`, `js/faq-chips.js`, `js/ask.js`, `js/ask-skin.js`.
- **GlossGenius:** while clients still book there, its confirmation text should say the same (street parking, not the lot; press Call on the intercom; the downstairs lobby), or the two will disagree.
- **Not tested for real:** the email and text wording is checked in the source only (no test renders or sends them here); send yourself a confirmation and a reminder once `book` and `client-reminders` are deployed, and read the *Where* row and the arrival paragraphs. Nothing has run against the real Supabase, an inbox or a phone.

## How the live site publishes (Cloudflare, checked Jan 2 2027)

Cloudflare account that owns lumevina.com → Workers & Pages → lumevina → Settings → Build:
repository `Claude`, production branch `claude/landing-page-redesign-payments-mqp9sd` (never `main`: that is another project),
no build command, deploy command `npx wrangler deploy`, root `/`, builds for other branches off.
If a push to that branch starts no build, the repository has come disconnected (it had on Jan 2): connect it again, and the
next push publishes everything since.
