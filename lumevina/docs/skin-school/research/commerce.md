All paths are under /home/user/claude/lumevina. Nothing was edited, built or run. Live Supabase/Stripe values were not checked; everything below is from the repo.

1. PRICE LIST
- Services: js/services.js:70-213 (server mirror: server/functions/_shared/catalog.ts).
  - Facials: First Visit Facial $250 / 70 min; Custom Facial $200 / 60; with dermaplaning from $230; Glow Premium Facial $300 / 90; After-Hours +$50. Deposit $50, none for members.
  - ProCell: Custom $350, with dermaplaning $380, Advanced $450; four-session packages $1,300 and $1,600, each with a $200 recovery kit. Deposit $100.
  - Peels: No Downtime $220 / $250; Medium (existing clients) $240 / $270.
  - Acne Program: Consultation + Treatment $250 / 80 min; Monthly from $200; Bi-Weekly $100.
  - Waxing: $10 to $95.
- Consultation: In-Person $75 / 35 min (services.js:170); Virtual $75 / 35 min, "Mondays only… reach out beforehand" (services.js:174). Paid in full at booking. Also a shop row `svc-online-consult`, $75 (server/seed-products.sql:60). Home card: index.html:168-176.
- Membership (js/membership.js:86-115; index.html:586-594):
  - Glow $175/mo: Custom Facial or Monthly Acne Treatment ($200 value), 15% off add-ons the same visit.
  - Glow Premium $250/mo: the $300 facial plus a welcome gift.
  - Both: 10% off the shelf, free shipping, no deposits, a seasonal home routine, her reply within 24 hours; bank up to 2 facials (giftable); 3-month minimum; ProCell and medium peels excluded.
  - Mismatch: server defaults are $240 / $310 (server/functions/_shared/membership.ts:15-18); Studio's `plan_prices` setting overrides both.
- Glow Points (js/rewards.js:1-50):
  - 1 point per $1 at full price; 100 points = $5.
  - Welcome: $10 off a first $75+ booking or skincare order, with a free profile.
  - Referral: give $15, get $15. Birthday treat.
  - "One reward or promo per transaction." Points cover up to half a booking deposit and cannot be spent on shop orders (js/cart.js:231-242).
- Gift certificates: three facials ($250 / $200 / $300) or a custom $25 to $1,000 (index.html:825-836; create-checkout/index.ts:51,55). They redeem only at booking or Studio checkout (server/functions/book/index.ts:205-209). The chat still quotes $50/$100/$200/$400 (js/ask.js:319).
- Welcome code: "WELCOME10 is dropped" (EVELYN-NOTES.md:1205).
- Shipping: flat $6 (server/functions/_shared/shipping.ts:17), members free, pickup free; unopened returns within 14 days.

2. HER TIME
- Hours, js/hours.js:28-34: "Tuesday 12 to 7, Wednesday and Thursday 11 to 7, Friday 10 to 5, Saturday 9:30 to 6; closed Sunday and Monday." That is 38.5 bookable hours.
- Friday is a working day until 5 PM. A daytime Friday class displaces facials; a Friday class from 5:30 PM does not.
- CLASSES.md:17-19: "Classes run only when the studio is closed (Sundays, and Monday evenings)… on a Sunday it only has to beat zero."
- CLASSES.md:65: "a 60-minute Custom Facial at $195 keeps about $173 after product and the card fee" (the menu is now $200, so about $178 an hour).
- Mondays are already spoken for: virtual consults, and optional "extra Mondays" for members (js/extra-days.js:1-12).
- Free slots: Sunday, Monday evening, Friday after 5, Tuesday before 12, Wednesday and Thursday before 11.
- My estimate of realistic live teaching: 2 to 3 hours a week. That is one 60-minute web class with prep, plus the planned in-person classes (six in 70 days, curriculum.js:558-559). "Course + Evelyn" at 6 a month adds about 6 hours a month.
- Standing reply promise: "I answer within two days, and members within 24 hours" (knowledge/visits.md:47).
- No video-call tooling exists in the repo; a web class means a link sent by hand.

3. WHAT THE SCHOOL SELLS TODAY (docs/school/curriculum.js:519-561, "proposals until Evelyn signs off")

| Offer | Price | Includes | Costs her |
|---|---|---|---|
| Skin Basics | $49 | Level 1; "counts toward the full course" | nothing |
| The Course | $149 | 40 lessons, routine builder and printable plan, lifetime access, $25 off a first visit | nothing |
| Course + Kit | $229 | cleanser and SPF 30 ("$75 value"), ships free | $32 product + about $10 postage (docs/school/app.js:794) |
| Course + Evelyn | $449 | kit, 45-min video consult, written routine, 15-min check-in; "6 spots a month" | kit plus about 1 hour and the write-up |
| Skin School Live | $129 (members $109) | 2-hour class, take-home kit, Skin Basics | $22 a head |
| Glow Party | $690 | private group of up to 6 | $22 a head |
| Pro Night | $249 | 3 hours, business kit, planner, dinner | $28 a head |

- Members: Skin Basics free and 25% off any course (docs/school/page.html:129; app.js:555; index.html:222).
- Refund: 14 days if under a quarter of lessons are done (page.html:176, 253).

Promises resting on things that do not exist:
- **Her videos:** none recorded. curriculum.js:4 says lessons are "about 6 to 12 minutes" on camera; the FAQ says "about 2 minutes" (page.html:167); the clips are 20 to 24 second code-rendered explainers (EVELYN-NOTES.md:338).
- **Reviewed lessons:** knowledge/school/module-1..14.md all have `answered: ""`.
- **Kit:** there is no kit SKU. Glycolic Facial Cleanser ($41), Daily SPF 30 Plus ($36) and the travel cleanser ($14) all show stock 0 in js/catalog.js:83,84,108. No SPF mini is in the catalog, though the Live kit assumes one.
- **Routine builder:** exists only in the browser, with generic product types (app.js around 840).
- **Lifetime access:** there are no accounts; access is localStorage.
- **"$25 off your first visit" and "15% off a facial booked that night":** no such reward exists. The server's reward types are flash, referral, welcome, birthday and member (bookings.ts:96), and both would collide with the one-reward rule.
- **Six bookable 1-on-1 slots:** demo buttons only (app.js:803).
- **Seats, minimums and half-down deposits for classes:** browser only.
- **Stale copy:** index.html:213 says "33 short lessons · first one free"; app.js:11 gives a certificate at 33; curriculum.js:11 names Le Mieux, which is not on the shelf.
- **Pro Night's "Etsy bundle":** not found in the repo.

4. WHAT THE CHECKOUT CAN AND CANNOT DO (server/functions/create-checkout/index.ts)
- **One-time payments: yes.** Items must be rows in `products`, kind 'product' or 'consult' (schema.sql:579). 'consult' is an unshipped service, quantity 1, taxed as a service. A course needs a new kind, because 'consult' triggers the consultation email (orders.ts:131-132).
- **Pay over time:** Klarna, Afterpay and Affirm are already on for shop orders, so a one-time course gets instalments with no work.
- **Subscriptions:** only Glow memberships (server/functions/membership/index.ts:87-88). A course subscription or payment plan is new work.
- **Promotion codes:** allowed only on shop orders with no member rate and no reward (lines 303-314); never on bookings or memberships. The live site uses the inline payment box (`inlinePay: true`), and js/pay-inline.js has no code field, so a code probably cannot be typed today (not tested in a browser). Any discount cancels that order's points (orders.ts:187).
- **Member pricing:** the server recognises a signed-in member and applies the plan's shelf percentage to products (lines 118-135, 158). A course-specific member price or a free grant is new code.
- **Bundle with a shipped kit:** one order can mix shipped goods and an unshipped service (lines 176-178), and `shipments.source` already allows 'school' (schema.sql:444). "Ships free" for non-members needs a rule.
- **Upgrade credit ($49):** none. The single-use coupon pattern at lines 306-311 could be reused.
- **Refunds:** Studio's Refund button and Stripe's dashboard both sync, and points come back off (_shared/refunds.ts:1-10). Revoking course access is new.
- **Class seats, group deposits, paying for or gifting a course with a gift certificate:** all new server work.

5. HOW A COURSE BUYER IS RECORDED AND UNLOCKED
- Today it is entirely a demo:
  - `localStorage.lumevina_school` holds the tier and progress (app.js:55-61).
  - Payment is the test-card form (page.html:190, 246-250).
  - The sale goes to `lumevina_course_sales`, which the dashboard reads (dashboard.html:2277, 2830).
  - A "Demo: unlock everything" button exists (app.js:1051; page.html:191).
  - There are no course tables in server/schema.sql.
  - All 40 lessons ship inside school.html (curriculum inline at line 897), so the paywall is cosmetic.
- Sign-in exists: a Supabase magic link (js/account.js:6-13). Functions read the email from the token (server/functions/profile/index.ts:33-37).
- Minimum for real paid access (plan in server/README.md:689-710):
  1. A 'course' product kind, accepted by create-checkout.
  2. A `course_access` table (email, tier, order), written in `fulfillOrder` (_shared/orders.ts) and cleared in refunds.ts.
  3. A `course` function that serves paid lesson bodies only to a signed-in email with access; lesson text comes out of the static page.
  4. `course_progress` on the server.
  5. Videos on a signed-URL host.
  6. school.html loading site-config and account.
  7. "school" added to features (js/site-config.js:44 or 103).

6. CONSTRAINTS FOR OFFERS
- knowledge/hard-lines.md:13-30:
  - Never promise results, "guaranteed" or "cures".
  - Never call a reaction "normal".
  - No other brand or store.
  - "Never quote a price or policy that isn't on the website."
  - "Discounts or price exceptions" always go to Evelyn.
  - Pregnancy, prescriptions, reactions, conditions, supplements and under-18s are hers to answer. The course currently has a pregnancy lesson and a "what's normal" diagram (EVELYN-NOTES.md:333).
- CLAUDE.md:25-27: her voice, matched to knowledge/, Woodland Hills.
- MARKETING.md:42-49: only label claims or her own; no before/after; no "you + condition"; prices at or above shelf; codes never in an ad.
- Brand rules: pro lines are not advertised below retail (MARKETING.md:9; STOREFRONT.md:44). A kit should be "included", not discounted product. Circadia is not sold through an online cart.
- Scope: education from a licensed esthetician, no diagnosing, medical questions to a dermatologist (page.html:175). Benzoyl peroxide is an OTC drug, so course copy stays cosmetic ("appearance of").
- Under-18 policy is unanswered (knowledge/visits.md:35).
- Evelyn on discounts:
  - "No free shipping, unless they have membership perks." (EVELYN-NOTES.md:405)
  - WELCOME10 dropped (1205); the review discount removed (1167); double points and the rebook bonus refused (966).
  - "Nothing combines at checkout" (968).
  - "Promo pricing… for a limited time" removed (803).
  - She asked "What welcome reward?" (970).
  - Her largest standing member discount is 10% to 15%; the school's 25% was never hers.

7. OPPORTUNITIES
- **$75 Personalized Skin Consultation:** already sold, online or in person, 35 minutes, and it lands in her dashboard. It is the natural top-tier inclusion, or a "$75 credited" add-on, instead of an invented 45-minute call.
- **Membership:** make the course a member inclusion. It costs her nothing and supports the "seasonal home routine" perk; drop the 25%.
- **Glow Points:** a course sold through the shop checkout earns 1 point per $1 automatically ($149 is about $7.45 back) with no new offer.
- **Free profile and $10 welcome:** a buyer must sign in anyway, so they get $10 toward a first $75+ visit or order. This replaces "$25 off your first visit" with a reward that exists.
- **The shelf:** "On Evelyn's shelf" under lessons (js/shop-lessons.js) links to full-price products, which is brand-safe.
- **Gift certificates:** a "course + First Visit Facial" bundle can issue the existing facial certificate (create-checkout:51), bringing local buyers into the room.
- **Referral, give $15 / get $15:** a ready-made "bring a friend" for graduates.
- **Friday group class:** hold it at 5:30 PM, after close, or on Monday evening. Daytime Friday costs about $178 an hour in facials.
- **First Visit Facial, $250:** it already includes the consultation, so it is the honest next step for a local graduate.