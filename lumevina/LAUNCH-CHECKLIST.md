# Lumevina launch checklist (Dec 6, 2026)

Everything marked **[you]** needs an account or a decision only the owner can make. **[me]** is code I can write.
Nothing here is a secret: put keys in Supabase / Stripe / Shippo, never in this repo.

## 1. Payments (Stripe) [you]
- [ ] Switch Stripe to live mode; save the live secret key in Supabase secrets
- [ ] Create the live webhook (`stripe-webhook`), save its signing secret
- [ ] Turn on Klarna, Afterpay and Tap to Pay in the Stripe Dashboard (the "ways to pay" display depends on these)
- [ ] Add Evelyn's bank account in Stripe so payouts work
- [ ] Decide on Stripe Tax (`STRIPE_TAX=on`) for online orders

## 2. Deploy the server [you run, I can give the commands]
- [ ] Run `server/schema.sql` in Supabase (creates `take_stock`, orders, shipments, and the new `client_chart`, `client_photos` tables and the private `client-photos` bucket)
- [ ] Redeploy: `studio`, `studio-book`, `book`, `client-plans`, `create-checkout`, `stripe-webhook`, `availability`, `calendar-feed`
  (changed since launch: no-show 100%, $240 Glow Premium, birthday add-on, Stripe balance card, ship dates in the order email, client portal history in `book`)
- [ ] Set `STUDIO_KEY`-style sign-in for Evelyn and confirm she can open Studio

## 2b. The assistant (Claude) [you]
- [ ] Set `ANTHROPIC_API_KEY` in Supabase secrets (Ask Lumevina and the chart's "Draft it" both use it)
- [ ] In Studio, open a client's chart, type a quick note, tap Draft it, and check the drafts make sense

## 3. Email (Resend) [you]
- [ ] Create the Resend account and verify Evelyn's sending domain
- [ ] Set `RESEND_API_KEY`, `FROM_EMAIL`, `OWNER_EMAIL`
- [ ] Place a test booking and a test order: confirm both emails arrive

## 4. Calendar [you]
- [ ] Google Cloud: enable the Calendar API, create the OAuth client
- [ ] Run `server/scripts/google-auth.mjs` signed in as Evelyn
- [ ] Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` (and `GOOGLE_BUSY_CALENDARS` if GlossGenius uses another calendar)
- [ ] If GlossGenius is still in use: turn on its two-way Google Calendar sync
- [ ] Set `CALENDAR_TOKEN` (24+ random characters) and subscribe to the private calendar link

## 5. Shipping (Shippo) [you]
- [ ] Create a Shippo account; add a payment method and the studio return address
- [ ] Set `SHIPPO_API_KEY` (test key first), `SHIP_FROM_ZIP`, optional street/city/state
- [ ] Redeploy `create-checkout`; place a test order and check the rate looks right
- [ ] Enter each product's weight (oz) in Studio Inventory
- [ ] Confirm the estimate wording with Evelyn: ships by 2 business days, arrives 4 to 7 business days

## 6. Inventory [you]
- [ ] Enter the real starting stock count for every product in Studio Inventory
- [ ] Check which brands/products are drop-ship and set that in Inventory
- [ ] Set low-stock levels so alerts mean something

## 7. Content from Evelyn [you]
- [ ] Her own "Before your visit" instructions for Peels and Procell (they currently repeat the facial list)
- [ ] OK to change `privacy.html` from Woodland Hills to Canoga Park
- [ ] Confirm hours, prices and deposits one last time in Studio (they load from site settings)

## 8. Test on a real phone [you, ~30 min]
- [ ] Site loads, hours and prices show (sandbox showed 401s on settings; confirm they load live)
- [ ] Book a facial end to end (deposit, confirmation email, shows in Google Calendar)
- [ ] Buy a product with shipping (receipt email, stock goes down, shows on the Shipping card)
- [ ] Buy a product for pickup; mark it ready and picked up from the Orders card
- [ ] Ring up a sale in Studio checkout with a per-item discount
- [ ] Sign in to My Profile with a magic link; sign out
- [ ] Studio Home shows the real Stripe balance

## 9. Code still to build [me]
- [ ] 10.25% sales tax on in-studio product sales
- [ ] Buy and print shipping labels from the Studio Shipping card (optional)
- [ ] Rewrite the old browser tests in `scripts/app-tests` so a full regression run can be trusted
- [ ] Set a thumbnail for the preview page (Share menu), optional

## 10. Day-one watch list
- [ ] Check Stripe for the first real payment and the webhook "delivered" status
- [ ] Check Supabase function logs for errors
- [ ] Confirm the first confirmation email and calendar event
