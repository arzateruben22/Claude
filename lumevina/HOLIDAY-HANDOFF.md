# Holiday sale: hand-off (Dec 18 2026)

Branch `claude/holiday-sale` (GitHub arzateruben22/claude), built on the LIVE branch `claude/landing-page-redesign-payments-mqp9sd`
at e351323, so it can go live by itself without the Skin School / HSA / promo work on `claude/keen-wright-54a14d`.
Evelyn's FINAL spec is the second pasted document ("updated and final breakdown"); the first one is out of date.

## State
NOT LIVE. Nothing deployed, live branch untouched. NOT READY: the code was just changed to the final spec and the tests were not yet updated.

Done (final spec): one rules file server/functions/_shared/holiday.ts + js/holiday.js (kept equal by server/scripts/test-holiday.mjs, California time).
Skincare sale (cart, shop cards, product pages, create-checkout, receipt, dashboard), facial specials (booking.js window to Jan 31, price lock in
bookings.consent.holiday, dashboard chips, Glow Premium gift flag), gift bonus ($25 single-use code emailed to the buyer, enforced at booking and in
gift-cards), home banner + section (index.html, css/holiday.css, js/holiday-home.js). Final-spec changes applied this session: facials book Dec 18-31
for visits Dec 18-Jan 31; banner words follow what is still running; one-promotion message; section wording and button names.

## Still to do (in this order)
1. Mixed cart: skincare sale + a $200+ gift certificate in one order = ONE promotion. Decision made: the skincare sale applies, the gift bonus is NOT issued.
   Server: in _shared/orders.ts fulfillOrder pass `skincareSale: !!holidayOf(order)` to issueHolidayBonus (_shared/holiday-gift.ts) and return null when true.
   Cart: in js/cart.js renderHolidayBar add a line: "Only one promotion or reward may be applied per booking or order. Check out your gift certificate separately to receive the $25 bonus."
2. Update the tests to the final dates and run them all (from lumevina/): `node --import ./server/scripts/test-policy/register.mjs server/scripts/<file>.mjs`
   for test-holiday, test-holiday-book, test-holiday-gift, test-holiday-shop, test-booking-policy, test-openings, test-payments, test-shipping, test-tap-to-pay,
   test-confirmation-copy, test-form-reminders, test-membership-extras. test-holiday/test-holiday-book assert the OLD windows (book Dec 18-24, visits Jan 1-31): change to book
   Dec 18-31, visits Dec 18-Jan 31 (a Dec 30 visit now qualifies; Jan 1 booking does not). test-booking-policy has 2 failures that only come from today being Friday
   (run with the clock set back a day to confirm). test-service-edits and test-facials-catalog each had 1 failure before this work: leave them.
3. Add stacking tests (guest, new client, returning client, member): holiday facial + referral/welcome/birthday/points/member/flash/gift bonus code must be refused
   with "Only one promotion or reward may be applied per booking or order."; skincare 20% and 25% never combine; member gets the sale % instead of 10%; no promo-code box on sale orders.
4. Browser check with Playwright, page.clock.install at Dec 19, Dec 22, Dec 25, Jan 1 (America/Los_Angeles): banner words per date, three cards hide on their own dates,
   no sideways scroll at 390px. Then `node scripts/build-product-pages.mjs --site https://lumevina.com` and `node scripts/check-product-pages.mjs`; bump ?v= on changed scripts.
5. GO LIVE only when Evelyn's owner says so (CLAUDE.md): (a) deploy these 11 functions with --no-verify-jwt: book client-reminders create-checkout gift-cards membership pay rewards
   stripe-webhook studio-book studio-digest studio. The Supabase key in the original session expired; the environment "Lumevina deploys" (env_0148Y9H77Krf2BSAhw1p7NYT) has a working
   one: start a session there, request_credential for api.supabase.com, copy lumevina/server/functions into a scratch supabase/functions and run
   `SUPABASE_ACCESS_TOKEN=proxy-injected npx supabase functions deploy <fn> --project-ref jvyfpinskbcuojpbvrhu --use-api --no-verify-jwt --yes`
   (the proxy injects the real key; never paste a key). (b) push `claude/holiday-sale` to `claude/landing-page-redesign-payments-mqp9sd` (fast-forward). (c) watch the Cloudflare
   check-runs (two of three pass; one duplicate build always fails, ignore). (d) place one small real order and one real booking to confirm prices and emails.

## Things to tell Evelyn before she advertises
Brand reps may forbid advertising their products below retail; check stock; a promo booking can only be moved within Dec 18-Jan 31; anyone who cancels a December/January
appointment from Dec 18 on gets no promo price online; appointments imported from GlossGenius cannot be checked automatically (the dashboard flags promo bookings).
Not tested with real Stripe or real email, only mocks.
