# Launch day: Thursday, December 3, 2026, with booking on Lumevina

The order of work from tonight (Wednesday, December 2) to the first live booking. `GO-LIVE.md` has the long version of each step; this is the path through it when booking is on the website from day 1 (`version: "v3"`). Keys and passwords never go in chat or in the code: they are pasted into Supabase's secrets page (or Stripe's own pages) by whoever owns the account. Nothing below has been run against a real Supabase, Stripe, Resend or Google account yet: the code is tested under Node with a fake database and in a phone-sized browser, so the **test-mode run (step 9) is the first time the whole thing meets the real services.**

## What launches

- The website at her own domain: booking on Lumevina (calendar, $50 facial deposits, a card on file, the 24-hour policy, one move), Glow Membership (Glow $175, Glow Premium $260 a month), Glow Points and the $10 welcome reward, gift certificates, the shop, the chat, and Studio on Evelyn's phone.
- GlossGenius stays only for appointments already booked there. Every Book button goes to Lumevina, and the two calendars see each other through her Google Calendar.
- Not tomorrow: text reminders (Twilio, "later"), Skin School (off the site), ads, the iPhone app (banner only), the Glow Routine, artists.

## The gates: nobody books until all of these are true

| # | Gate | How you know | If it isn't true |
|---|---|---|---|
| G1 | Stripe can take live payments | Her Stripe dashboard says payments are enabled (bank and ID verified) | **Stop.** There is no substitute for live payments; launch waits for Stripe. |
| G2 | The domain loads over HTTPS | `https://<domain>` opens the site and Studio opens at `<domain>/dashboard.html` | Wait for DNS, or launch on the host's own address first. |
| G3 | Emails are delivered | A confirmation and a sign-in email reach a real inbox (not spam) from the domain | Finish Resend's domain records; Supabase sign-in emails need the same Resend SMTP. |
| G4 | Test-mode run is green | Step 9's list, all ticked | Fix, rerun. Don't flip the switch on a red list. |
| G5 | The calendars see each other | A website booking appears in her Google Calendar and blocks GlossGenius; a GlossGenius test appointment greys the time out on the site | Turn GlossGenius online booking off at launch and put her existing GlossGenius appointments in as busy time in Google Calendar by hand. |
| G6 | One real payment works | A live $1 order, refunded; a live deposit booking, cancelled in Studio, refunded | Live webhook or live key is wrong; fix before announcing. |
| G7 | Evelyn is signed in to Studio on her phone | Her morning email and a test notification arrived | She can't see bookings: not ready. |

**Rollback:** set `version: "v2"` in `js/site-config.js` and publish. Every Book button goes back to GlossGenius; bookings already made stay in Studio's Calendar and her Google Calendar, so email those clients.

## Tonight

1. **Evelyn, 30 minutes.** Check Stripe says payments are enabled. Turn on GlossGenius's two-way Google Calendar sync (note which Google calendar it writes to). Choose the domain (first and second choice). Her Dec 2 answers settle the brands (go ahead, no outreach), a split order (the supplier ships all of it), the welcome offer ($10 profile reward only; WELCOME10 is dropped), terms (the pre-visit forms' terms and signature) and GlossGenius (online booking off). Shipping is the one open item: the shop charges a flat $6 against about $9 of real postage, and she wants live carrier rates, which are not built.
2. **Accounts, with Evelyn at the keyboard, about an hour.** Domain in her name. Supabase (Pro, $25 a month, has daily backups). Cloudflare Pages or Netlify, connected to the GitHub repo with the folder `lumevina`. Resend, with the domain verified (its DNS records can take a while: start this first). An Anthropic API key. A Google Cloud project with the Calendar API and a "Desktop app" OAuth client.
3. **Database, 15 minutes.** Supabase's SQL editor: paste `server/schema.sql`, then `server/seed-products.sql` (her 58 products; running it again never overwrites a count she typed). Authentication: email sign-in on; Site URL and Redirect URLs set to the domain; **custom SMTP with the Resend account** (Supabase's own sender allows only a couple of emails an hour, so client sign-in would stall within the first hour).
4. **Secrets, 30 minutes.** Pasted into Supabase (Project → Edge Functions → Secrets), values never typed anywhere else. Names:

   | Secret | What goes in it |
   |---|---|
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | **Test** keys tonight (`sk_test_…`, the test webhook's `whsec_…`); live ones tomorrow (step 11) |
   | `SITE_URL` | `https://<domain>` |
   | `STUDIO_SIGNIN_EMAILS` | her email, and Ruben's if he should get in; `OWNER_EMAIL` (singular) is where her alerts go |
   | `CRON_KEY` | a random string of 32+ characters; also stored in Supabase Vault as `cron_key` |
   | `RESEND_API_KEY`, `FROM_EMAIL` | `Lumevina Aesthetics Spa <hello@<domain>>` |
   | `ANTHROPIC_API_KEY` | the chat |
   | `OWNER_EMAIL`, `REVIEW_URL`, `STUDIO_ADDRESS` | from her launch page; kept out of this public repo. The FAQ promises the address is in the confirmation email, so `STUDIO_ADDRESS` must be set. |
   | `SITE_VERSION` | `v3` |
   | `PREFS_SECRET` | a random string (unsubscribe links) |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | once, with `npx web-push generate-vapid-keys` (phone notifications) |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | from `server/scripts/google-auth.mjs`, run once signed in with her Google account; add `GOOGLE_BUSY_CALENDARS=primary,<id>` if GlossGenius writes to a calendar other than her main one |
   | `STRIPE_TAX` | `on`, after Stripe Tax is set up (her business address and California registration) |
   | leave unset | `COUNT_STOCK` (the shelf is counted), `STUDIO_KEY` (the sign-in replaces it), `PAY_LATER`, `AUTO_LATE_FEE` |

5. **Deploy all 18 functions, 45 minutes.** The Supabase CLI looks for `supabase/functions/<name>`, and this repo keeps them in `server/functions`, so deploy from a throwaway copy outside the repo: `mkdir ~/lumevina-deploy && cd ~/lumevina-deploy && mkdir supabase && cp -R <repo>/lumevina/server/functions supabase/functions`, then `supabase login`, `supabase link --project-ref <ref>`, and `for f in $(ls supabase/functions | grep -v '^_'); do supabase functions deploy $f --no-verify-jwt; done` (add `--use-api` if it asks for Docker). *The README's own list of 14 leaves out `reviews`, `gift-cards`, `client-plans` and `calendar-feed`; the loop above takes all 18. Not run here: the CLI isn't installed in this environment.*
6. **Stripe, 30 minutes.** A webhook endpoint at the `stripe-webhook` function's URL with the eight events (`checkout.session.completed`, `.expired`, `.async_payment_succeeded`, `.async_payment_failed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`). The customer portal on, with "update payment method". Payment methods: Apple Pay, Google Pay, Klarna, Afterpay, Affirm. Stripe Tax.
7. **Cron, 10 minutes.** The two schedules in the SQL editor (`client-reminders` hourly, `studio-digest` daily): the SQL is in `server/README.md`.
8. **The site, 45 minutes.** In `js/site-config.js`: the Supabase URL and the public (anon) key under `shop` and `ask`, and `booking.availability`. Keep `version: "v2"` for now and test v3 on the real address with `?preview=v3` (only that browser sees it). Her sign-in, with Evelyn beside you: `GO-LIVE.md` → *Evelyn's sign-in*. Deploy the site; check https://securityheaders.com.
9. **The test-mode run, 1 to 1.5 hours** (Stripe test card 4242 4242 4242 4242, every item ticked):
   - [ ] A guest books a Brazilian wax: Stripe's page takes the $30 deposit, the confirmation email arrives with "Cancel or move it", and it is in Studio's Calendar and her Google Calendar.
   - [ ] A first visit ($220) and a returning visit ($200): $50 deposit each, the policies box ticked, the confirmation correct.
   - [ ] Join Glow ($175): book a facial with nothing due; My Profile shows it.
   - [ ] Move a booking once; cancel one more than 24 hours out (no charge); try a cancel inside 24 hours: the exact amount shows first.
   - [ ] Post a Last-Minute Opening in Studio, see it on the site, book it.
   - [ ] The calendar bridge, both ways (gate G5).
   - [ ] In Studio: check out a visit by card on file, by pay link, and cash.
   - [ ] Buy a product: stock drops, the order is on her Shipping list, her phone buzzes; mark it shipped with tracking.
   - [ ] Buy a $50 gift certificate: the code arrives; redeem it at a visit.
   - [ ] The chat answers a price question and passes a skin question to Evelyn.
   - [ ] A client's sign-in link arrives from the domain and works.
   - [ ] The reminder email goes out for a booking three days away.

## Thursday morning (she opens at 11)

10. **Stripe to live.** Replace `STRIPE_SECRET_KEY` with the live key; create a **live** webhook endpoint (same URL, same eight events) and put its secret in `STRIPE_WEBHOOK_SECRET`. A secret that doesn't take effect: redeploy that function.
11. **Two real payments.** A $1 shop order, refunded in Stripe (the order, stock, receipt and her notification all arrive). A real deposit booking for Evelyn herself, cancelled in Studio (the deposit refunds). That is gate G6.
12. **Flip the switch.** `version: "v3"` in `js/site-config.js`, commit, push; the host redeploys. Check the home page, the booking calendar and Studio on a phone.
13. **GlossGenius.** Evelyn turns its online booking off for new bookings (appointments already there stand).
14. **Announce.** A text and an email to existing clients (a free profile gets the $10 welcome reward), the Instagram post, the Google Business Profile link. Plan: day 1 is signing clients up.
15. **Import and invite, after the first live booking worked.** Studio → Clients → choose the GlossGenius CSV → Import → Invite. The invitation goes once to each client, so don't send it until a live booking has succeeded end to end.

## Not done, and decide tonight

`GO-LIVE.md`'s payments checklist asks for Studio on its own address (`studio.<domain>`), so her signed-in session never shares a browser origin with the public pages. Nothing here sets that up (it needs a second custom domain and a rule that keeps `/dashboard.html` off the public one). Without it, Studio sits at `<domain>/dashboard.html`, behind the emailed code, the authenticator step and the server's checks. Either do it before launch, or launch like that and move it in week 1.

## Day 1: what to watch

Studio's Today card and her phone for each booking and sign-up; Stripe's payments list; Supabase's function logs for errors; that confirmation emails reach inboxes; and her Google Calendar. If two people ever book the same time (one on each system, in the minute or two the calendars take to see each other), the second one is the one to move.

## Still open after her Dec 2 answers

Shipping: live carrier rates need a rate service (Shippo or EasyPost: an account and an API key), a weight for each product and about a day of building and testing; until then the shop's flat charge stands. Not named in her answers, so unchanged: the Acne Program visits' deposits ($50 first visit, $30 monthly and bi-weekly), and whether members' deposit waiver covers more than facials (today a member books without a deposit on everything except ProCell). The booking confirmation says "cash preferred, card with a fee": she hasn't confirmed that line.
