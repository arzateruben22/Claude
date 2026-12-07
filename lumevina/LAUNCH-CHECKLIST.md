# Lumevina launch checklist (Dec 7, 2026)

Evelyn books everything on lumevina.com now, so there's **no Google Calendar setup**.
Until launch, the site runs privately at **lumevina.arzateruben22.workers.dev** (locked with Cloudflare Access to Ruben and Evelyn); lumevina.com stays off.
Bookings live in the site's own database; Studio's Calendar shows them and the booking page blocks taken times.

Do the steps in order: each one needs the one before it.
**[you]** = needs an account or login only you have. **[me]** = code I write.
Keys and passwords go in Supabase / Stripe / Shippo / Resend settings, never in this repo or in a chat.

---

## Step 1. The database (Supabase) ✅ done Dec 7
- [x] Supabase → SQL Editor: paste all of `server/schema.sql` and run it.
      It creates bookings, orders, stock, skin plans, the private chart, progress photos and the private photo storage.
- [x] It should end with "Success. No rows returned". Running it again later is safe: it only adds what's new.

## Step 2. Payments (Stripe) [you] · about 30 min
Set it up in the Stripe **Sandbox** first (test card 4242 4242 4242 4242, no real money), test everything in Step 10, then switch to live in Step 11.
- [x] (Sandbox) Save the **live secret key** in Supabase → Edge Functions → Secrets as `STRIPE_SECRET_KEY`.
- [x] (Sandbox) Stripe → Developers → Webhooks: add the `stripe-webhook` function's URL; save its **signing secret** as `STRIPE_WEBHOOK_SECRET`.
- [x] Live account activated: payments and payouts active, payout bank on file (check it's her business account under Settings → Linked accounts and payouts).
- [x] Live payment methods on: Cards, Apple Pay, Google Pay, Klarna, Afterpay/Clearpay, Affirm (Dec 7).
- [x] Stripe Tax: off for now (10.25% covers studio sales); revisit if out-of-state shipping grows.

## Step 3. Email (Resend) ✅ done (lumevina.com verified)
- [x] Create the Resend account, add lumevina.com, add the DNS records it shows, wait for "Verified".
- [x] Secrets: `RESEND_API_KEY`, `FROM_EMAIL` (e.g. `Lumevina Aesthetics Spa <hello@lumevina.com>`), `OWNER_EMAIL` (where Evelyn's alerts go).

## Step 4. The assistant (Claude) ✅ done Dec 7 (non-expiring key; live chat answered a test question)
- [x] Secret: `ANTHROPIC_API_KEY`. Used by Ask Lumevina (the chat) and by **Draft it** in each client's chart.

## Step 5. Shipping (Shippo) [you] · 20 min
- [ ] Create the Shippo account; add a payment method and the studio's return address.
- [ ] Secrets: `SHIPPO_API_KEY` (test key first), `SHIP_FROM_ZIP`, optionally `SHIP_FROM_STREET`, `SHIP_FROM_CITY`, `SHIP_FROM_STATE`.
- [ ] Without it, checkout still works and charges a flat $6.

## Step 6. Evelyn's sign-in and her phone calendar [you] · 10 min
- [x] Secret: `STUDIO_SIGNIN_EMAILS` = the email(s) Evelyn signs in to Studio with.
- [x] Secret: `CALENDAR_TOKEN` is set.
- [ ] Evelyn signs in to Studio on her own phone and sets up her authenticator app.
- [ ] Optional: subscribe her iPhone calendar to the feed below.
      Then on her iPhone: Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar →
      `webcal://<project>.functions.supabase.co/calendar-feed?t=<that token>`.
      Her bookings then show up in her phone's calendar on their own. Keep that link private.

## Step 7. Deploy the server ✅ done Dec 7: all 19 redeployed from here and checked (I can redeploy any time)
- [x] `supabase functions deploy <name> --no-verify-jwt` for each:
      `book`, `availability`, `studio`, `studio-book`, `studio-digest`, `client-plans`, `client-prefs`, `client-reminders`, `profile`,
      `create-checkout`, `shipping-quote`, `stripe-webhook`, `rewards`, `gift-cards`, `membership`, `consult`, `reviews`, `ask`, `calendar-feed`
- [x] Each one says "Deployed". If one fails, send me the message.

## Step 8. Set up the shop [you or Evelyn] · about 1 hour
- [ ] Studio → Inventory: the real **stock count** for every product.
- [ ] Each product's **weight in ounces** (for accurate shipping prices).
- [x] Drop-shipped: every brand except Circadia and Mixi Skincare (saved Dec 7).
- [ ] **Low-stock levels**: Studio → Inventory → Alert at (default 3); alerts show on Home, by push and in the morning email.

## Step 9. Evelyn's words and final checks [Evelyn] · 30 min
- [x] Peel and ProCell prep written (FAQ, chat, confirmation emails) — Evelyn to read over.
- [x] Privacy page stays Woodland Hills (decided Dec 7).
- [ ] One last look at hours, prices and deposits in Studio.
- [x] Studio → Features → **Sales tax**: **10.25** saved Dec 7
- [x] Acne Treatment Consent Form saved and attached to the acne services (Dec 7). (confirmed on gis.cdtfa.ca.gov for the studio's address, Dec 7 2026; jurisdiction City of Los Angeles).
- [ ] Skin plans for her regulars (Studio → Clients → Chart → Edit skin plan), so they see one the first time they sign in.

## Step 9b. Forms (live Dec 7, as Drafts)
- [ ] Evelyn: Studio → Settings → Forms → Preview, edit if needed, then **Approve** the Acne Bootcamp Agreement, Acne Treatment Consent and Model Release.
- [ ] Then **Turn off** the older "Acne Treatment Consent Form", so acne clients sign one consent, not two.

## Step 10. Test everything on a real phone [you and Evelyn] · 45 min
Use a real card for small amounts, then refund in Stripe.
- [ ] Site loads; hours and prices show.
- [ ] **Book a facial**: deposit paid → confirmation email → shows in Studio's Calendar and on Evelyn's phone calendar.
- [ ] **Buy a product to ship**: shipping price shows → receipt email with the ship-by date → stock goes down → on Studio's Shipping card.
- [ ] **Buy a product for pickup**; mark it Ready, then Picked up, on the Orders card.
- [ ] **Studio checkout**: ring up a visit with a per-item discount.
- [ ] **My Profile**: sign in with the 6-digit code → answer the 3 welcome questions → Open my portal → My skin plan shows.
- [ ] **Acne Blueprint**: from a chart, publish one → the client gets the email → their Acne Blueprint tab shows it → they send a message with a photo → Evelyn replies from the chart.
- [ ] **The chart**: Chart → type a quick note → Draft it → save with the routine change ticked → the client's skin plan shows it, dated.
- [ ] **A progress photo**: upload one, tap "Client can see" → it appears in their portal.
- [ ] Studio Home shows the **real Stripe balance**.
- [ ] Cancel the test booking; refund the test payments.

## Step 11. Go live
- [ ] Cloudflare → Workers & Pages → lumevina → **Access**: remove the lock (or switch it to "Previews only"). With "All traffic" it would also block clients on lumevina.com.
- [ ] Cloudflare → lumevina → **Domains**: reconnect lumevina.com.
- [ ] Supabase → Secrets `SITE_URL` = `https://lumevina.com`, and Authentication → URL Configuration: Site URL `https://lumevina.com`, Redirect URLs include `https://lumevina.com/**`.
- [ ] Stripe: turn off Sandbox, add the same webhook (same URL, same 8 events) in live mode, and replace `STRIPE_SECRET_KEY` (sk_live_…) and `STRIPE_WEBHOOK_SECRET` (the live endpoint's whsec_…) in Supabase.
- [ ] Supabase: upgrade to Pro so the project never pauses and gets daily backups.
- [ ] Swap the Shippo test key for the live one (`shippo_live_…`) in Supabase secrets.
- [ ] Announce it: Instagram, the client email/text list, a sign at the studio.

## Code I still owe you [me]
- [x] Sales tax on products sold in the studio (built Dec 7; the rate is a Studio setting)
- [ ] Rewrite the old automated browser tests so a full check-up run can be trusted.
- [ ] Optional: buy and print shipping labels straight from Studio's Shipping card.

## Day one
- [ ] Stripe: the first payment came through; the webhook shows "delivered".
- [ ] Supabase → Edge Functions → Logs: no red errors.
- [ ] The first confirmation email arrived, and the first booking is on Evelyn's phone calendar.
