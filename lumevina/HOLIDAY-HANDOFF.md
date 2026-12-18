# Holiday sale: hand-off (Dec 18 2026)

Branch `claude/holiday-sale` (GitHub arzateruben22/claude), built on the LIVE branch `claude/landing-page-redesign-payments-mqp9sd`
at e351323, so it can go live by itself without the Skin School / HSA / promo work on `claude/keen-wright-54a14d`.
Evelyn's FINAL spec is the second pasted document ("updated and final breakdown"); the first one is out of date.

## State
NOT LIVE. Nothing deployed, live branch untouched. Code and tests match the final spec (Dec 18 2026, second session); ready for the owner's review.

Done (final spec): one rules file server/functions/_shared/holiday.ts + js/holiday.js (kept equal by server/scripts/test-holiday.mjs, California time).
Skincare sale (cart, shop cards, product pages, create-checkout, receipt, dashboard), facial specials (book Dec 18-31 for visits Dec 18-Jan 31, price
lock in bookings.consent.holiday, dashboard chips, Glow Premium gift flag), gift bonus ($25 single-use code emailed to the buyer), home banner + section.

Second session (this commit):
- Specials are exactly the FOUR services the spec lists. Custom Facial + Dermaplaning was removed (spec: "all other services not listed" are excluded).
- Mixed cart / one promotion per order: the $25 gift bonus is only issued for an order with NO other promotion or reward in it (skincare sale, member
  10%, welcome/birthday reward, a Stripe promotion code). create-checkout turns the promo-code box off on an order that earns the bonus;
  orders.ts fulfillOrder re-checks when paid. Cart + checkout summary show "Only one promotion or reward may be applied per booking or order.
  Check out your gift certificate separately to receive the $25 bonus." or "This order earns your $25 holiday bonus...".
- Members on a skincare-sale order: the sale only, no 10% on any line of that order (was: 10% kept on supplements). Free shipping kept.
- Glow Points: a holiday-special booking, or one paid with the $25 bonus, no longer earns full-price points (bookings.ts confirmBooking).
- Studio visit checkout (visits.ts): a $25 bonus code typed at the visit gets the same rules as online (Jan 1-Mar 31, full-price facial, nothing
  else on the visit); refused with a message in Studio; closed after use (single use).
- Booking page: the Glow Premium gift is shown as the visit's one offer (reward "holiday_gift"), picked first; choosing welcome/birthday/points
  instead means no gift; the server refuses a promised gift that can't apply instead of dropping it quietly.
- Banner also shows on product pages and guides (links to /#holiday); body is padded below the banner. Product pages rebuilt; ?v= bumped.
- Tests: final dates; stacking matrix for guest / new / returning / member; mixed cart; bonus at the visit; points. All holiday tests pass
  (9, 39, 28, 23). test-booking-policy: 2 failures only on a Friday (37/37 with the clock a day back). test-service-edits and
  test-facials-catalog each have the same 1 failure they had before this work. scripts/server-tests/one-discount.test.mjs needs a
  visits.mjs next to it (export * from "../../server/functions/_shared/visits.ts"); with that it passes 6/6.
- Browser (Playwright, America/Los_Angeles, clock at Dec 19, Dec 22, Dec 25, Dec 31 11:59 PM, Jan 1; 390px and 1280px): banner words and the three
  cards follow the dates; no sideways scroll; cart shows 20%/25% and the "add $X more" line, the mixed-cart message, the bonus line.
  NOT browser-tested: the booking page's Glow Premium gift choice (server side is tested), Studio's visit message.

## Still to do
1. GO LIVE only when Evelyn's owner says so (CLAUDE.md): (a) deploy these 11 functions with --no-verify-jwt: book client-reminders create-checkout gift-cards membership pay rewards
   stripe-webhook studio-book studio-digest studio. The Supabase key in the original session expired; the environment "Lumevina deploys" (env_0148Y9H77Krf2BSAhw1p7NYT) has a working
   one: start a session there, request_credential for api.supabase.com, copy lumevina/server/functions into a scratch supabase/functions and run
   `SUPABASE_ACCESS_TOKEN=proxy-injected npx supabase functions deploy <fn> --project-ref jvyfpinskbcuojpbvrhu --use-api --no-verify-jwt --yes`
   (the proxy injects the real key; never paste a key). (b) push `claude/holiday-sale` to `claude/landing-page-redesign-payments-mqp9sd` (fast-forward). (c) watch the Cloudflare
   check-runs (two of three pass; one duplicate build always fails, ignore). (d) place one small real order and one real booking to confirm prices and emails.

## Things to tell Evelyn before she advertises
Brand reps may forbid advertising their products below retail; check stock; a promo booking can only be moved within Dec 18-Jan 31; anyone who cancels a December/January
appointment from Dec 18 on gets no promo price online; appointments imported from GlossGenius cannot be checked automatically (the dashboard flags promo bookings).
Not tested with real Stripe or real email, only mocks.
