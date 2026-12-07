# Notes from Evelyn: website v2

Started Monday, October 19, 2026. Her words come first, then what it means for the site.

## What she's asked for so far (relayed by Ruben)

- **Keep it simple.** The site should be much more seamless.
- **Keep:** the order page (services and shop), the page about her, and a full FAQ / policies page.
- **Hold back for now:** the Glow page and the Glow section. These stay hidden, not deleted, so they can come back.
- **Journal:** remove it and turn it into a "reach out" section for any questions.
- **Booking:** full calendar availability. It should be very easy for new clients and easy for Evelyn to keep track of her availability.
- **GlossGenius:** she wants a link to her GlossGenius page. Ruben thinks booking could work directly on the site instead.

## What Evelyn says

### Checkout at the visit (her side)

- How she wants checkout to feel: **seamless**. Her flow is:
  1. Open the client's **profile**.
  2. The appointment shows the **service and a price breakdown**.
  3. She can **add products** to it and **save** it.
  4. She **charges right there**: tap to pay, or whatever method the client uses.
- Ruben's summary back to her: seamless for the customer, and **even more focus on making it seamless for Evelyn** on the handling side.

**What it means for the site:** the dashboard needs one "check out this visit" screen. It opens from the client or today's appointment. It shows the service, the deposit already paid and the balance. Products can be added from her shelf. One button charges: cash, card or tap to pay, Zelle. Today the dashboard splits this across "Settle visits", "Inventory" and "Clients".

### Her biggest concern

- **As little trial and error as possible** on her end. That covers the new website, the booking system and the analytics page.

**What it means for the site:**
- The dashboard opens on **Today**: who's coming, and one button to check each visit out.
- Each job she does often gets its own clearly named tab: Today, Calendar, Clients, Orders to ship, Money. Analytics ("Insights") goes last.
- Every button says exactly what it does. Nothing is hidden behind a gesture or a long scroll.
- A changed setting saves on its own, says "Saved", and can be undone.
- The website and the dashboard use the same words: a "day off" on her side is a closed day on the client's calendar.

### Product guide and shop-first (Ruben, Oct 19)

- Use **Evelyn's product guide** (43 entries from her GlossGenius inventory: Face Reality 30, GlyMed Plus 9, Mixi Skincare 3, Circadia 1).
- **Products become the face of the website.** Booking is the second theme.
- She's fine with booking on the website **but doesn't want to fully leave GlossGenius**. Can both calendars work together?

**What it means for the site:**
- The shop leads the homepage; Book a facial is the second section.
- The 10 entries the guide flags (cut-off names, unclear sizes) stay as drafts, hidden from clients, until Evelyn confirms them.
- Out-of-stock products say "Request it" so clients can still ask for them.
- Both calendars: see "Running both calendars" in the handoff.

**Still to confirm from the guide:** the $6.00 shipping fee in her inventory (the site charges $8, free over $75), the $83.20 Barrier Repair Cream price, whether older sunscreens are still sold, which products need a consultation first, and where stock is managed: the website, GlossGenius, or both.

## Quick questionnaire (about 5 minutes)

1. What worries you most about moving to a new website and booking system?
2. What takes up the most time in your week right now: booking, reminders, answering DMs, checkout, shipping, or something else?
3. What do clients ask you most often?
4. Should clients book on the new site, or stay on GlossGenius for now? What would you hate to lose from GlossGenius?
5. Are your hours the same every week, or do they change week to week? How far ahead can clients book?
6. What do you need from a new client before their visit: intake form, photos, deposit, anything else?
7. At checkout, how do clients usually pay: cash, card, tap to pay, Zelle? What do you want to see on that screen?
8. Will you mostly use the dashboard on your phone, an iPad, or a laptop?
9. What should you hear about right away: new bookings, cancellations, questions, orders to ship? By text or email?
10. If the site did only three things perfectly, which three would they be?
11. Is there anything on the current site you want gone or changed?

**Evelyn's answers (Oct 19, sent by Ruben):**

1. **Worries:** learning something new, clients getting confused, payments going wrong, how long setup takes. *"Checkout being easy for me. When I check out clients on GlossGenius I am able to add products and services and give them a total upfront. They can also pay with tap or card on file, all on my app."*
2. **Most time:** answering DMs, shipping orders. *"Answering clients' individual questions about skin concerns and products."*
3. **Clients ask most:** aftercare, skin concerns, product concerns.
4. **Booking:** stay on GlossGenius for now. *Would hate to lose:* "The convenience, and I just switched to GlossGenius."
5. **Hours:** the same every week. Clients can book **1 month** ahead.
6. **Before a first visit:** intake form, deposit, signed consent, their current products. *"I would like there to be an option to add photos of their skin."*
7. **How clients pay:** card, tap to pay, Zelle, Klarna or Afterpay. (Cash wasn't picked.)
8. **Dashboard:** on her **phone**.
9. **Tell her right away:** new bookings, cancellations, orders to ship, low stock, client questions. By **text and email**.
10. **Three things to get perfect:** (1) checkout being convenient and seamless, (2) a seamless online shop for clients, (3) automated responses for recurring questions.
11. **Change:** the colors and aesthetic. Keep it easy for clients and for her to navigate.

**What her answers mean for the site:**
- **Booking stays on GlossGenius.** Every Book button opens her GlossGenius page; the website's own calendar stays built but switched off (js/site-config.js). Needed: her GlossGenius booking link.
- **Visit checkout stays on GlossGenius** too: it already does what she wants (products and services, a total upfront, tap or card on file). The dashboard doesn't need its own checkout screen for now.
- **The website's job is the shop:** a seamless online shop and checkout for clients, and shipping that takes as little of her time as possible.
- **Automated answers:** the "Ask Lumevina" chat should answer aftercare and product questions on its own, from her catalog, and pass real skin concerns to her.
- **Colors and aesthetic:** to change. Her product guide suggests warm beige, white and classic black.
- **Dashboard:** built for her phone first. Alerts by text and email (needs the server).
- **Skin photos:** an option for new clients to add photos. GlossGenius holds her intake forms, so check whether its forms can take photos first.
- **Confirm:** the policies say "cash is preferred", but she didn't pick cash.

## Open questions for her

- Her GlossGenius booking link, if Book buttons should go there.
- If booking moves onto the site, GlossGenius booking would need to be turned off so nobody double-books.

## Done after her answers (Oct 19)

- **Booking goes to GlossGenius:** every Book button on the site is a link to https://lumevina.glossgenius.com/ (js/site-config.js). The website's own calendar stays built and switched off.
- **The look:** warm beige, white and classic black, from her product guide. Black buttons, white cards, a warm beige page.
- **The shop is in sections, like a routine:** cleansers, toners and mists, serums, acne and spot care, moisturizers, eye care, sun care, supplements, and more from the shelf. Type buttons jump to each section; on phones each section swipes sideways.
- **Product photos:** tapping a product opens it large, with its size, what the label says, price, stock and Add to cart. Photos also show in the cart and at checkout.
- **Names from the labels:** photographed products use the name printed on the product ("Brilliant Defense SPF 50", "11% L-Mandelic Serum"); her inventory title is kept beside it.
- **Two guide flags answered by the label photos:** Clear Skin Balance (60 softgels, a dietary supplement) and GlowTone Corrective Serum (1 fl oz / 30 ml) are now live. Eight flagged drafts remain.

### Photos

On the site now (files received): 5%, 11% and 15% L-Mandelic Serum; 2.5% and 5% Advanced Acne Med; Mineral Matte SPF 28; Moisture Balance Toner (6 fl oz and 2 fl oz); Omni Clear Mist; PowerMineral SPF 50; all nine GlyMed Plus products (Barrier Repair Cream, Cell Protection Balm, Eye Calm, Firming Eye Cream, Firming Serum with Phyto-Stem Cells, Glycolic Facial Cleanser, Revitalizing Essence with NAD+, Skin Recovery Mist, Vitamin C Cleanser); Circadia Vitamin Veil Cleansing Oil; plus the older Daily SPF 30 Plus shot.

Done Oct 19: every product has its photo (all 43). Sent again in batches of five and matched by the name on the label. Dew Drop's photo is small (280 px); a bigger one is welcome. For the record, the ones that had to be re-sent: 8% L-Mandelic Serum, Antioxidant Peptide Eye Gel, Barrier Balance Creamy Cleanser, Barrier Care Gel Cream, Brilliant Defense SPF 50, Clear Skin Balance, Cran-Peptide Cream, Daily SPF 30 Plus (new shot), Ultra Gentle Gel Cleanser, GlowTone Corrective Serum, HydraBalance Gel, HydraRemedy Gel Serum, HydraCalm Mask, invisiClear Spot Patches, L-Mandelic Face and Body Wash, Retinal B3 Serum, Retinol Peptide Serum, Soothing Radiance Toner, Sulfur Spot Treatment, Ultra Gentle Gel Cleanser (6 fl oz and 2 fl oz), and the three Mixi Skincare products (Mineral SPF 50, Hydroxi, Dew Drop).

**Guide flags answered by label photos:** [1] Clear Skin Balance, [3] GlowTone Corrective Serum, [4] HydraCalm Mask, [5] invisiClear patches (24), [6] L-Mandelic Face and Body Wash, [7] the $14 Moisture Balance Toner is the 2 fl oz bottle, [8] Retinal B3 Serum (Face Reality, 1 fl oz), and [2]: the $14 entry is the Ultra Gentle Gel Cleanser travel size, 2 fl oz (confirmed by Evelyn). [9] GlyMed Firming Serum with Phyto-Stem Cells, 1 oz / 30 ml. [10] Mixi Skincare Mineral SPF 50, 2 fl oz, no tint named on the tube. Every flagged product is now live.

**Same product, two sizes:** Moisture Balance Toner (6 fl oz $34, 2 fl oz $14) and Ultra Gentle Gel Cleanser (6 fl oz $33, 2 fl oz travel size $14). Each size stays its own listing with its own stock. No other photos repeat, apart from Daily SPF 30 Plus, which already had an older photo.

**To confirm:** the invisiClear $10 price (partly clipped) and the Retinal B3 Serum quantity.

## Round two questionnaire (Oct 19)

Sent at the same link: https://claude.ai/artifact/YChu6itk5K1NpWfrQdF5Ak. 21 questions in four parts: quick confirmations (invisiClear price, Retinal B3 count, the two remaining drafts, the "cash preferred" line, products that need a consult first), shipping and pickup (fee, where, how fast, pickup, returns), her shop (where stock lives, who writes product copy, photos, the site's voice, why buy from her), and ideas to try (routine bundles, refill reminders, a skin quiz, automatic answers, extras in orders, her About story).

**Round two answers:** _(add when they arrive)_

## Hours, after-hours and booking in both places (Oct 19, later)

- **Her hours (from Evelyn):** Tuesday 12–7, Wednesday 11–7, Thursday 11–7, Friday 10–5, Saturday 9:30–6, closed Sunday and Monday. Now the site's default week (js/hours.js); the calendar, the FAQ and the assistant read it. No lunch break is set; add one in the dashboard if she takes one.
- **After-hours facials:** outside her hours, or on a closed day, for the $32 After-Hours Add-On already on her menu. The site doesn't book those on its own: the Book section and the FAQ send the client to the Contact form with the request pre-written, and she confirms.
- **Booking in both places for now (Ruben):** new clients book on the website's calendar. Clients who already book with her on GlossGenius can still use it, with a note under the Book heading that all booking is moving here. Set in js/site-config.js (booking.mode "both").
- **The opening logo animation was removed (Oct 19)** at Ruben's request: the site opens straight to the homepage, and the hero plays its entrance right away.

## The Skin Playbook (Oct 19)

- The questionnaire the assistant learns from: https://claude.ai/artifact/R1pRrnH79BwaUoBZexefVQ. Six sections, 120 questions plus optional notes per product. It saves each section as she types, so she can leave and come back; for the saving to reach us, invite her email from the page's Share menu with Contributor access or higher and no public link. "Copy all my answers" is the backup.
- **Speaking her answers:** the mic key on her phone keyboard dictates into any box. The page can't open the microphone itself inside the preview viewer.
- **Voice memos:** each item has "Add a recording" for a voice memo from her phone's recorder (.m4a works). They stay with her answers for a later voice assistant in her own voice. That needs her consent, a voice provider, and the real website, where the microphone works.

## Her current menu (Oct 19, from her GlossGenius page)

Only what's on GlossGenius is offered now. The full list, with her descriptions, prices, times, deposits and the "2 options", is in `GLOSSGENIUS-SERVICES.md`; the site reads it from `js/services.js`.

- **New:** ProCell Microchanneling (from $350); the ProCell package, 4 for $1,100 (regularly $1,400), first 10 clients, payment plans; Refresh Peel and Corrective Peel ($230, or $270 with dermaplaning); dermaplaning options on New Clients Start Here ($260+), the Custom Facial ($230+) and Ageless Grace ($280); Brows + underarms ($45).
- **Gone (hidden, not deleted):** Couples Facial, Back Facials, BioRePeel, First Time Brazilian, Extended Bikini, leg waxing, nose, sideburn, hairline and full-face waxing.
- **Renamed:** the Acne Program is the Acne Bootcamp.
- **Deposits are hers, per service** (Ruben, Oct 19): $50 acne consultation, $49 consultations, $30 Brazilian / Wax Wednesday / Bikini / Mini Vajacial / Full Arm / Full Back / acne treatments, $20 Half Arm / Half Back / Full Butt; facials, peels and ProCell have none (facials: $50 for non-members since Dec 1 2026, see below).
- **After-hours visits: an extra $50** (was $32). Booked by message.
- **Virtual Consultation:** $50, Mondays only, message first.
- **Glow Membership repriced** (still held back; raised again in v3, below): Glow **$175** (Custom Facial or Monthly Acne, a $200 value), Ageless **$225** (Ageless Grace, a $240 value, plus dermaplaning every other visit, about $260 a month in all). Ruben, Oct 19: "increase membership prices" — the perks (shelf discount, free shipping, add-on discount) carry the rest of the value. Dermaplaning is no longer covered by Glow, since it's now a $30–$40 option.

**Still to confirm:** ProCell Microchanneling's two options; whether facials, peels and ProCell should take a deposit online; a ProCell photo. Calendar stays in 30-minute steps (Ruben, Oct 19).

## Booking on the website: on hold (Oct 19)

Evelyn wants to get used to the website before clients book on it. Every Book button opens her GlossGenius page, and the Book section says "Coming soon: booking right here on the website." The website's own calendar, deposits and calendar sync are built and waiting. When she's ready: `js/site-config.js` → `booking.mode: "both"` (both places), later `"site"`.

## Cleaning time between clients (Oct 19)

Evelyn needs 30 minutes after every appointment to clean and sanitize. The website's booking (when it's switched on) never starts an appointment within 30 minutes of another one ending, on either side; several treatments booked together count as one visit, with the 30 minutes after the whole visit. The database enforces the same gap, and the server's check against her Google Calendar includes it. **While booking runs on GlossGenius:** set a 30-minute buffer after each service in GlossGenius (its service settings have a buffer or "processing time" option; the exact name may differ in her app).

## Her logo on the homepage (Oct 19)

Her full logo (the circle, profile and roses, with LUMEVINA and AESTHETICS SPA) is sharp vector art: `img/logo-full.svg` on the homepage, centred above the headline and tinted in the earthy palette through a mask. The art is traced from her logo; the words are Cormorant Garamond turned into shapes, so nothing depends on a font loading, and her outlined EV has a soft fill so the whole word reads on a phone. The homepage logo fades in with the headline and drifts up gently as you scroll. If Evelyn has the original logo file (PDF, AI or SVG) from her designer, swap it in for an exact match.

## Pinch-zoom no longer jolts the page (Oct 19)

Pinch-zooming on a phone fires resize events, and the scroll animations used to re-measure on every one, so the page jumped as if it had reloaded. They now re-measure only when the page's real width changes (rotating the phone or resizing a window). The page also keeps a pull at the top from spilling into the browser's or the Claude app's pull-to-refresh, which reloads the whole page.

## FAQ & Policies, condensed (Oct 19)

The questions and the policies are now one short list of 8 (one open at a time, two columns on wide screens): New here, Hours, Deposits & payment, Cancelling & rescheduling, Late arrivals & refunds, Before & after your facial, Location & parking, and Products, virtual visits & gift cards. Duplicates were merged and every policy term kept (48 hours, the $43 same-day fee, 50% for no-shows, Saturdays can't be moved, the 10-minute grace period, the 24-hour window). The desktop card shelf and the phone tiles are gone. **Lash fills are removed**: Evelyn doesn't offer them. Ask Lumevina reads the same list (`node knowledge/scripts/build-bundle.mjs` after any edit).

## Her coffee-neutral palette (Oct 19)

Linen #F5F1EA (the page), Khaki #D7C9B8, Camel #B2967D (tints), Cocoa #7D5A44 ("chosen by Evelyn." and every headline accent, quiet notes), Espresso #4A342A (secondary text), with black kept for headings, buttons and outline buttons. Tokens at the top of `css/styles.css`.

## Menu button (Oct 19)

The two-line menu now opens the moment a finger lifts, not only on the click that follows: some in-app viewers can lose that click.

## Gifts (Oct 19)

One **E-Gift Certificate** card under the featured services: her vector logo in Khaki on black, and a choice of **$50, $100, $200, $400 or a custom amount** ($25 to $1,000, whole dollars), then "Add $X gift to cart". It's a dollar-value certificate toward any treatment, emailed with its own code, never expiring. (The per-treatment gift list and the fixed $110 certificate were removed to save space.) Generated by `node scripts/build-services.mjs`; the amount picker lives in `js/cart.js`. On wide screens the featured services now sit as one wide signature card (photo beside its words) over a row of three. The acne New Client Consultation + Treatment is $220 everywhere (the FAQ said $225).

## Cart and checkout on phones (Oct 19)

On phones the cart and checkout now rise from the bottom as sheets, with the page dimmed above them: tap the page, the ×, or **Keep shopping** to close. Before, the cart filled the whole screen and its × sat in the top-right corner, right under the Claude app's own ⋯ button, so there was no way out inside the app.

## The CanvasRebel photo in Meet Evelyn (Oct 19)

The Meet Evelyn box opens with Evelyn's photo from the CanvasRebel interview (`img/press/canvasrebel-evelyn.webp`, 1200 px wide, framed on her face with the logo in the photo whole), linked to the article with a "Featured in CanvasRebel" label.

## Gift certificates: balances that carry over (Oct 19)

A gift certificate is a dollar amount toward any treatment, used at the visit:
- **Worth more than the visit:** a $100 certificate on a $50 visit covers $50, and $50 stays on it for next time.
- **Worth less than the visit:** on a $120 visit it covers what's left on it, and the client pays only the difference.

**At the visit (bookings are on GlossGenius for now):** Evelyn opens her dashboard → Gift certificates → **Use a gift certificate**, types the code and the visit total, sees what it covers, what the client pays and what stays on it, and taps Use. Every use is recorded, and the table shows each certificate's balance and last use.

**Clients** can tap **Check a gift balance** under the certificate on the website. After buying, the confirmation explains how it works.

**Going live:** the balances live in the server's gift ledger (`gift_cards`, `gift_redemptions`, the `gift-cards` function), so a certificate bought on one phone works on Evelyn's dashboard and anywhere else. Set a `STUDIO_KEY` secret and type it once into the dashboard. Until then (the demo), certificates live in the browser they were bought in. Tested: the ledger in a real Postgres (the $50 and $120 cases, used-up and unknown codes refused) and the whole flow in the browser.

## The Skin Playbook, round two: client questions and screenshots (Oct 19)

The playbook now opens on **Questions clients ask**: 31 real texts clients send ("Do I need to stop my products before my facial?", "When can I wear makeup again?", "Should I shave before my wax?", "How often should I get a facial?"), in five cards: before a visit, right after, routines and products, results, booking. Each one she answers once is one the assistant can answer for her, in her words. New sections: **Treatments, explained** (11 cards: the steps, how it feels, how they'll look after, how often, results, who it's for, who has to wait, pairings), **Visits and the studio** (what to wear, makeup, guests, first visit, under-18s, payment, returns, how fast she replies) and **Your materials**. Skin concerns gained blackheads, hormonal breakouts and melasma, plus "common mistakes" and "everyday habits"; products gained "pairs with" and "how long it lasts". Nothing is pre-filled, and pregnancy, medications, reactions and conditions stay hand-offs to her.

**Screenshots:** every card has **Add screenshots** (several at once; images or PDFs; an iPhone photo is converted on her phone if needed). Old texts to clients, aftercare cards, product guides, Instagram posts: she doesn't have to retype anything. `knowledge/scripts/read-screenshots.mjs` transcribes them (her words exactly, clients' names and numbers left out), and the import puts them on the card she added them to. Same link as before; her saved answers are kept. Uploading needs Editor access on the link.

## Skin plans: the chat knows each client's routine (Oct 19)

In the dashboard, open any client under **Clients** → **Write a plan** (or **Write a skin plan** at the top, for a GlossGenius client who has never booked on the site: just their name and email). A plan is: skin type, what they're working on, their goal, where they are now, morning and night steps picked from her shelf (or typed), anything once or twice a week, what to avoid for now, the next step, a note to them, and dated visit notes. Nothing is pre-filled.

**The client** sees it under **My Lumevina → Your skin plan** once signed in with that email, with an **Ask about my routine** button. **Ask Lumevina** greets them knowing the plan and answers "what do I use at night?", "what's my routine?", "what should I avoid?", "what's next?" straight from it. Asking to change it ("can I add vitamin C?"), a reaction, pregnancy, medications or a condition still goes to Evelyn, and when the server is connected her drafted reply already knows their plan, pre-visit form, visits and what she told them before.

**Sign-in:** connected, "Send my sign-in link" emails a real one-tap link (Supabase Auth); the demo signs straight in. Tested: the plan from the dashboard to the account and the chat at phone and desktop sizes, and the live sign-in (link, session refresh, an expired link, sign-out) against a stand-in server.

## About Evelyn and service details (Oct 19)

**About Evelyn:** her CanvasRebel photo now sits above the swipe cards and is the one link to the interview ("Featured in CanvasRebel →"). The separate Press card, which linked to the same article and was mostly empty space, is gone; the cards are Meet Evelyn, Our approach and The room.

**Service details:** tap any service (a featured card, or a line in Services & Pricing) and its details open: her full description from GlossGenius, the time, the deposit (or "nothing due until your visit"), its options each with their own Book button, and Keep looking. On phones it rises from the bottom; on a computer it's a centered card. Book works exactly like the page's own Book buttons (her GlossGenius page for now).

## Talk it through: Claude interviews Evelyn (Oct 19)

The Skin Playbook now opens on **Talk it through**. Claude asks the playbook's questions one at a time (she can let it pick, starting with the questions clients text her, or choose a topic), asks a short follow-up when an answer is too vague for a client to act on ("for how many days?", "which cleanser?"), and saves her words, lightly cleaned, into the same answers as the other tabs. Each saved answer appears as a chip under Claude's message; tapping it opens that card so she can check or edit it. She can type, use the mic key on her keyboard, or the mic button where her browser allows; Claude's questions can be read aloud. **Skip this card**, **Change topic** and **Start the conversation over** (answers stay) are there too. Claude never suggests answers or gives advice. It runs on her own Claude account (Claude asks her to allow it the first time); the conversation is kept with the playbook. Same link as before.

Her saved answers so far (Skin concerns → breakouts) are untouched; a treatment she ticked under its old name ("Acne Program …") now shows under the current name ("Acne Bootcamp …").

## Texting assistant: drafts by texting herself (Oct 19)

From the ChatGPT idea (Anthropic's iMessage plugin for Claude Code), the safe version: Evelyn texts herself a client's question from her iPhone, and Claude on her Mac texts back a draft reply from her Skin Playbook, FAQ and shelf for her to copy and send. Only her own self-chat reaches it (clients are never added), SMS stays off, and the `texting/` folder blocks Claude from opening files, running commands or browsing. Personal and medical questions come back marked "this one's yours to answer". Setup: `texting/SETUP.md` (about 15 minutes on her Mac; needs a Claude Pro or Max plan). It reads `texting/knowledge.md`, rebuilt with the rest of the knowledge. Automatic drafts for client texts, approved by her before anything is sent, is a separate build, not started.

## The menu drops down (Oct 19)

On phones and tablets the two-line button now opens a dropdown card under the header instead of a full-screen page: the six sections, "New here? Start here", Book now, and Cart and My Lumevina. The page stays where it was behind a light shade; tapping outside, a link or Escape closes it. On a computer the links stay in the header as before.

## The menu button inside the Claude app (Oct 19)

In the Claude app on a phone, the app's own × and ⋯ float over the top strip of the site and take every tap there, so the two-line menu (and Cart) never got the tap. When the site is opened inside an app's frame on a phone, the header now sits just below that strip. On its own (a normal browser, or once it's on her domain) the header is unchanged.

## Products first: real checkout, one stock count, Lumevina Studio (Oct 20)

Booking stays on GlossGenius; the website starts with products. `GLOSSGENIUS-PARITY.md` lists everything GlossGenius does next to what the site has, and the order to close the gaps (products and her app now; client care next; booking-only features only if booking ever moves).

**Checkout (live once the server is connected):** the cart hands off to Stripe's own payment page: card, Apple Pay, Google Pay, and pay-over-time where she switches it on, with California sales tax by Stripe Tax. Shipping is $8, free over $75; pickup at a visit is free. Gift certificates go through the same checkout and are emailed to the recipient (or saved for a chosen date). After paying, the site says thank you and the receipt comes by email. Until then, the demo checkout works as before.

**One stock count:** the website and the dashboard read the same shelf. An online order takes stock off by itself; in the dashboard's Inventory (now her real 43 products), Sell takes one off for an in-person sale and − / + fix a recount.

**Lumevina Studio:** the dashboard on her iPhone's home screen. New orders, gift certificate sales, client questions from Ask Lumevina and low stock arrive as notifications and in a Recent feed, orders and questions also by email, and each morning a short email lists new orders, what's waiting to ship, questions waiting for her and what's running low. Setup is in GO-LIVE.md (6c).

## Ask Lumevina looks things up, and takes photos (Oct 20)

**Looking things up:** clients can ask the chat where their order is. Signed in, it finds their own orders; otherwise it asks for the order number (now at the top of every receipt email, LUM- and 8 characters) and the email they ordered with. It says whether it's being packed, shipped (with a Track my package button) or waiting for pickup, and never shows an address. Typing a gift certificate code tells them what's left on it. When the chat names products from her shelf that are in stock, Add to bag buttons appear under the answer, and a signed-in client with a skin plan can add their whole routine in one tap ("I'm running low, can I reorder?").

**Photos with questions:** when a question goes to Evelyn, the client can add up to three photos before tapping Send. Only she sees them. Live, the assistant looks at them to write her draft and adds a plain line on what they show (where, colour, size, whether the photo is clear enough), never a diagnosis; if a photo is too dark or blurry, the draft asks for a better one. They show on the dashboard's Client questions; tap one to see it full size.

**Replying:** live, Send reply on the dashboard emails the client (their reply comes back to her inbox), and a signed-in client also sees it in the chat. Nothing reaches her until the client taps Send to Evelyn.

**Fixed along the way:** the chat's typo fixer read "running" as "burning", so "I'm running late" went to Evelyn as a skin reaction. It no longer swaps the first letter of a word unless it's a one-letter typo.

## v3: no reason to go back to GlossGenius (Oct 20)

Ruben, Oct 20: give clients and Evelyn no reason to keep booking through GlossGenius; bring in Glow Points and the membership as the reason to book here, behind an on/off switch, without crowding the site; raise the membership prices to cover running the site instead of GlossGenius.

**The switch.** `js/site-config.js → version`: `"v2"` is today's site (booking on GlossGenius, membership and points held back); `"v3"` moves everything home. Anyone can try v3 first with `?preview=v3` at the end of the address (only that browser, with a small "Previewing v3 · leave" note). The dashboard follows the same switch. GO-LIVE.md section 6 is the switch-over, step by step.

**What v3 adds, calmly.** No new header button and no pop-ups: Glow Points is one quiet band with three facts, and the points count appears in the header only once there are some. The membership section shows the founding rate and how many founding spots are left. The book section carries one line for GlossGenius clients ("that visit stands; your first booking here comes with 100 Glow Points"). The magic mirror and emoji cards are gone.

**Prices.** Glow **$185**, Ageless **$235** a month. The first 25 members keep the founding rate, **$175** and **$225**, for as long as they stay. Running the site instead of GlossGenius costs less (about $45–85 a month against GlossGenius's $24–168), so the increase is for what the membership now includes (no deposits, a card on file, member pricing on the shelf with free shipping), not to cover costs.

**For clients:** booking with a deposit or just a card on file (members: neither); a confirmation and a reminder by email, a text the day before if they want one; move or cancel from the link in every email (her 48-hour and Saturday rules hold); a waitlist on full days; Glow Points (1 per $1, 100 on the first booking here, referrals, birthdays); the membership for real (bank, gift, pause, cancel online, change the billing card); members' shelf discount and free shipping in the shop.

**Finding it (Oct 26):** Everything Lumevina puts the dashboard on its top row beside the website, with three ways in: **Check out a client** (opens `dashboard.html#checkout`: the client list, a one-line hint and the search ready for a name), **Your clients** and **The whole dashboard**. The dashboard wears the website's own frame (Oct 27): the same header (Lumevina, Owner Studio, her sections as the link row, a solid Check out where the site has Book now, Your website), the same phone menu (01 Today, 02 Clients, 03 Client questions, 04 Shelf & shipping, 05 Books, 06 Members & gifts, 07 Settings, then Check out a client, New sale and Your website), the site's numbered section heads and footer. The client list sits right under Today instead of at the bottom, and a client's **Check out** opens the sale right under their name. On a phone the client list moved from about 25 screens down to the second screen.

**For Evelyn (dashboard → Appointments):** today and what's coming; **Check out** a visit the way she described it above: the service and the deposit already paid, add products from her shelf, a discount, Glow Points, a tip (15/20/25% or her own), then charge the card on file, record cash or "Other" (Zelle), or send a pay link the client opens on their phone (Apple Pay, Google Pay, pay over time). No card reader: tap to pay on her phone isn't part of this. **No-show** and **late-cancel fees** in one tap: $43 for a late cancellation, and for a no-show 50% of the service as her policy says, with the deposit already kept counting toward it (to confirm with her). **Book for a client** (phone or in person, any time) with an email asking for a card. The **waitlist**. **Clients → import the GlossGenius client list** (its CSV export), then **Invite** them once. **Members** with their facials and billing. **Extra Mondays** are off until she turns them on; members book them first.

**Automatic messages** (hourly): the reminder email, the day-before text, a review request the day after a visit (needs her Google review link), "time for your next facial" four weeks after a visit with nothing booked (not members), and "running low?" about two months after a shop order.

**To ask her:** the no-show fee (50% of the service, with the deposit counting toward it, or on top of it?); her Google review link; whether she wants text reminders (Twilio, about $2 a month plus a cent a text, after a few days' registration); the studio address for confirmations.

## The chat learns: her 10 minutes, client profiles, and Teach the chat (Oct 20)

Ruben, Oct 20: an interview where Claude asks Evelyn everything the chat needs, nonstop, in 5 to 10 minutes; a profile for every client (the products, supplements and services they use and have had) that the chat remembers and gets better from.

**Her 10 minutes.** The Skin Playbook link now opens Talk it through on the **10-minute version**: the 26 questions clients ask most, one after another (before a visit, right after, routines, results, which facial, facial aftercare, the order of a routine, what not to mix, a first visit, and her hard lines). A line under the question says where she is ("12 of 26 · about 5 minutes left") with a thin progress bar; after each answer the box is ready for the next one, so she can keep talking (the keyboard's mic, or the questions read aloud). At the end Claude thanks her and stops. Everything else in the playbook can wait ("Claude picks", or a topic). A conversation she already started gets a "Switch to the 10-minute version" link. Same link as before; her saved answers are untouched.

**Every client's skin profile.** In My Lumevina, signed in: **Build my skin profile**, nine short questions in about two minutes, one at a time (tap for skin type and concerns, a line for the rest): what they use morning and night (any brand), anything weekly, supplements, treatments they've had here or elsewhere and roughly when, what their skin reacts to, and their goal. Then they look it over and tick a box to save it. They can edit or delete it any time. Medicines and health conditions aren't asked for here: those stay on the pre-visit form, for Evelyn.

**The chat remembers.** When a signed-in client tells the chat something lasting ("I take collagen every morning", "fragrance breaks me out"), it keeps a one-line note, shows "Noted in your skin profile" under its answer, and knows it next time. Clients see every note in My Lumevina and can forget one or all. It never keeps medicines, prescriptions, pregnancy or conditions, and it never advises on supplements (those questions go to Evelyn). With a profile, the chat answers from her playbook made specific to the client (for example, naming which of their products to stop before a facial); anything that changes their routine still goes to her.

**Evelyn sees it all.** Each client's card in the dashboard's Clients now shows their skin profile and what they've told the chat.

**Teach the chat.** When she answers an everyday skin question in Client questions (with "Teach the chat" ticked, the default for those), Claude writes a general version of her answer: no names, nothing about that client, in her words, nothing added. It waits in the new **Teach the chat** card; she checks it, edits it, and taps Approve, and from then on the chat answers that question for every client. She can add her own answers there too, and remove any. Questions about reactions, pregnancy, medication, conditions and emergencies are never suggested.

**How it "gets better", honestly:** Claude isn't retrained on anyone's data. It gets better three ways, all visible and all hers to control: her playbook (the 10 minutes, then the rest), the answers she approves in Teach the chat, and each client's own profile and notes, which only that client and Evelyn ever see.

## Her first answers reach the chat (Oct 20)

- **What she has answered so far:** one card, Skin concerns → Breakouts and acne: what she asks a client first, her morning products, what to avoid, how long results take ("3 to 6 months"; "give it 90 days"), and which facial to book. It's in the chat's knowledge now (`knowledge/concerns/breakouts-and-acne.md`), along with every treatment on her menu in her own GlossGenius words.
- **Her routines by skin type** (dry/normal and oily/combo) were typed in the Night box but say "for morning routine", so they were moved to the Morning box word for word. The Night question is open again, so the chat hands night-routine questions to her until she answers it.
- **Still open on that card:** her night routine, the most common mistakes, everyday habits, and when it must come to her. Everything else in the playbook is unanswered; the 10-minute version (Talk it through) covers the 26 questions clients ask most.
- **Answered questions fold away** in the questionnaire ("5 questions answered already", tap to check or change), so she only sees what's left.
- **The preview's chat answers with Claude** from all of it (on the viewer's own Claude account), streaming like a normal chat, with the same hand-off rules first. The live website's chat uses the server once `supabase functions deploy ask` has run with the new bundle.

## The chat knows esthetics, and the questionnaire got easier (Oct 21)

- **A general skincare layer** (`knowledge/general/`): how skin works, ingredients, routine order and what not to mix, what each kind of treatment is, standard aftercare, waxing rules, common concerns, red flags and the esthetician's scope. The chat uses it to explain and to fill gaps, saying "generally" when it's not hers; Evelyn's own words win wherever they exist, and nothing in it is used to diagnose, to call something normal, to change a client's routine or to decide a contraindication. Those still go to her.
- **Hand-offs explain themselves.** When the chat passes a question to Evelyn, it can add one or two general sentences the client reads while they wait (for example, that waxing usually waits six to twelve months after Accutane, which is why it's her call). Nothing about the client's own skin, never "that's normal". The plain-code hand-offs (pregnancy, medications, reactions, named conditions) stay instant and carry no note.
- **Signed-in clients:** the chat may point out a general rule against what they listed (two exfoliants on the same night, a retinoid before a wax) and send the decision to Evelyn; it never changes a routine itself.
- **Quick confirm** in her playbook: 147 common answers drafted from standard practice and her own GlossGenius descriptions, one at a time: Yes, Fix it, or Not this one. About 30 minutes in all, in any number of sittings. Only what she confirms reaches the chat, as her words. Talk it through offers the same drafts.
- **The model:** the chat asks for the model Ruben chose in both the server and the preview; in the preview, a viewer whose plan can't run it gets the quick tier instead.

## The chat reads texting, and sounds like a person (Oct 21)

- **Shorthand and typos:** wdym, idk, ty, thx, pls, u, ur, b4, tmrw, appt, rn, lmk, nvm, w/, "heyyy", "facail", "brazillian", "pregnent" all read as what the client meant, on the website and on the server, before the safety rules run. The chat never points a typo out. "wdym?" after an answer gets the same thing again, shorter.
- **How it sounds:** a real person at the front desk: warm, quick, plain, a little playful when the client is, calm when they're worried; matches their length and energy; no "Great question!", no exclamation-mark pile-ups. Emoji only when the client used one first or the moment is clearly light, never on anything medical or a hand-off. Evelyn's own voice notes, once she writes them, win over all of it.

## Her priorities, ranked, and on her phone (Oct 21)

- **Today**, the first card after Lumevina Studio: what needs her, in order. Right now (urgent or medical questions, questions past the promised reply time, a failed membership payment, an order overdue to ship, today's clients without a pre-visit form), Today (appointments, orders to ship, pickups, questions due, sold-out products), This week (running low, members cancelling, the waitlist, chat answers to approve, regulars overdue to rebook), Housekeeping (the shelf count, her Skin Playbook). Each line opens the card that handles it. PRIORITIES.md is the list in plain words.
- **Her phone:** everything in Right now arrives the moment it happens; "Still waiting: Maya" once when a question passes its reply time; and every morning "Today at Lumevina" with the top three, even if that's daily. Nothing waiting, nothing sent.
- **Restocking** is on the list as sold out (today) and running low (this week); what to order and how many stays her call.

## Getting customers without the conversation (Oct 21)

- **Not Etsy.** Etsy only allows handmade and vintage, and the brands she carries (Face Reality, GlyMed Plus) generally forbid third-party marketplaces and advertising under their set prices; check her reseller agreements. Her website is the store; Google Shopping's free listings and the Instagram shop are the "marketplaces" that point to it.
- **Not a loss.** Professional skincare retails at about double wholesale (she should confirm), so she earns at the shelf price. First orders get a perk instead: free pickup, 100 Glow Points on a first booking, and WELCOME10 at checkout, never in an ad.
- **Local first:** 20 miles around Woodland Hills, then LA County, then OC. A local client is a facial and a membership, not a $8 shipment.
- **Built:** MARKETING.md, the campaigns and local listings, the welcome offer, a 30-day Instagram calendar in her voice, 12 ad creatives, the product feeds, a free-pickup line in the shop, and a Monday task that drafts the week. Ads still need her ad accounts, her card and her yes.

## Skin School, bulked from her answers and the general layer (Oct 21)

- **Forty lessons now** (three new modules in Level 3: before and after a treatment, waxing done well, your first visit at Lumevina), drafted from the general esthetics layer and her own menu descriptions.
- **Under every lesson:** "Evelyn says" in her own words wherever she has answered that question in her playbook (grows as she answers; nothing invented), "The general picture" from the general layer, hedged, and "On Evelyn's shelf" with the products that belong to that lesson and their label lines. Rebuilt from the same files the chat uses, so one import feeds both.
- **Thirteen diagrams drawn in code**, in the course's own style: skin layers, type vs. condition, the barrier, SPF amount, the exfoliant ladder, the retinoid ramp, the order of steps, what not to mix, purging vs. a reaction, the 90-day acne calendar, aftercare timeline, what's normal, the waxing ruler, red flags. No borrowed photos, no invented anatomy. The style can change to match a reference once Ruben sends it.
- Skin School stays held back on the live site (`site-config.js` → school) until she has reviewed the lessons.

## The motion studio: lesson explainers rendered from code (Oct 21)

- **Eight short clips, 20 to 24 seconds each**, one per key lesson: the three skin layers and why results take weeks, the barrier as bricks and mortar, how much sunscreen and how often, the eight-week retinoid ramp, the order of steps morning and night, what isn't combined (six pairs that collide), purging vs. a breakout, and the 90-day acne calendar that opens on her own sentence from the playbook.
- **How they're made** (`docs/school/motion/`): each scene is a shot list plus a `seek(t)` function that sets everything on screen from time alone; the engine captures every frame in Chromium and pipes it into ffmpeg. No timers, no randomness, no CSS animation: the same scene renders the same bytes every time, and the log keeps a hash of every frame as proof. Before anyone watches, the engine warns about text that runs past the frame or sits on other text, and about stretches where nothing moves.
- **Where they show:** the lesson's video box plays the explainer (poster, tap to play) until Evelyn records her own lesson video; the 9:16 cut of each clip sits in `marketing/ads/out/video/` for Reels and TikTok, a soft original music bed under each, and captions carrying every line, so it works with the sound off too.
- **What's not in them:** stock footage, music, a fake voice. Her voiceover can be laid over any clip when she records.
- **Reference:** the "code-rendered motion studio" idea (brief → shot list → frame engine → review → deliver) that Ruben sent; this is that pipeline, with the lesson notes as the brief.

## Solid scenes and the storefront plan (Oct 21, later)

- **Two clips in three dimensions**, after the reference Ruben sent (a toy set under studio light, blocks and dominoes with real shadows): *Inside a pore* (lesson 8-2: a voxel block of skin, the pore clogs with dead cells and oil, oxidizes dark, inflames red, then mandelic acid and benzoyl peroxide clear it, day counter to 90) and *Ninety nights* (lesson 3-3: ninety dominoes, one per night, four skipped, the chain picks up again, lands on Day 90). Same engine, three.js vendored, every frame still a pure function of time.
- **Every explainer now has a WebM copy** beside the mp4 so it plays in browsers without H.264; the lesson box plays the clip on tap and the placeholder stays where there's none.
- **STOREFRONT.md** is the step-by-step for selling to people who aren't her clients yet: ask the four brands first (email drafted), the paperwork, a consult gate on the actives, an online consult that credits toward the first order, the channels in order, and the TikTok Shop / Shopify call. The one thing only she can do this week: send the three brand emails.

## The consult gate and the online Skin Consult (Oct 21, later)

- **On the shelf:** the actives (Acne Med 2.5% and 5%, the 11% and 15% mandelic serums, Retinal B3, Retinol Peptide, Hydroxi) now say *Needs a quick consult*. A tap opens a short sheet: name, email, a few lines about their skin, or the full pre-visit form. She gets a notification; the client gets a "got it" email.
- **Her side:** a Consults card on the dashboard, under Today. Approve (that product, or every active), decline, with a line she writes that goes in the email. Approval is by email address, so the client buys with the same address and it goes straight through; the server checks it at checkout too, so the chat or a crafted request can't skip it.
- **The online Skin Consult:** a card above the shelf, $35, checks out like a product with no shipping. On payment: a "what happens next" email to the client (she messages within two business days to set a 15-minute video or phone call), a notification to her, a row under Consults. *Done* sends the $35 back as a certificate code and unlocks every active for that email.
- **The list of gated products follows the brands' answers** (STOREFRONT.md, step 0): one flag per product in the catalog.
- Tested: the server harness (120 checks), the type check, and the browser at 390 and 1280 (the ask, the sheet, the dashboard decision, the unlocked button, a consult-only bag with no shipping).
- **A third solid clip** (lesson 10-1, *What actually ages skin*): UV rays from a sun reach the dermis of the voxel block and leave dark spots and tired collagen; the SPF shield goes on and the rays bounce; two hours later it thins and a ray slips through, then it's reapplied. Week 11 in the TikTok pack.
- **Follow-through on the gate:** a request a day old nudges her phone once ("Still waiting to buy: Maya"); the chat's Add to bag on a gated active ends with "Ask Evelyn to unlock it", which opens the sheet; her approval email's links carry the client's email, so a new phone knows who was approved, and the checkout prefills that email (a mismatch says which email her yes is for).
- **A fourth solid clip** (lesson 11-1, *Sensitive and rosacea-prone skin*): the top row of the voxel block as bricks on a glowing sheet of mortar; a scrub, hot water and one active too many wear it, water leaks out, irritants fall in and the bricks go red; then the cream goes on, the gaps close and a day counter runs to 14, with the rosacea line at the end. Week 12 in the TikTok pack. The home page now has a *Skin science* strip with all four solid clips, two by two.
- **Buy again** (STOREFRONT.md step 2.6): a signed-in client's My Lumevina lists what they bought before, newest first, each one a tap back into the bag, with *Add all* when there is more than one. Sold out says so; an active she hasn't unlocked for them says *Needs a quick consult* and opens the sheet. Live, it reads their own orders from the server (the orders table lets a signed-in client read only their own rows); in the demo, this browser's orders.

## Found by search, Buy again, and two more clips (Oct 21, later still)

- **Search and shares:** the home page now carries structured data for the studio (hours, Woodland Hills, Instagram) and every product on the shelf (price, in stock or not, photo, its own link), share tags for iMessage and DMs (the pore clip's poster), and a robots file that keeps the dashboard out of Google. Skin School carries the course as structured data too (levels, hours, prices, the two free lessons), and `school.html#learn-1-1` opens the free lesson straight away: that is the link for the TikTok bio.
- **Under the clips:** one line pointing at Skin School, the free lessons and the $149. The chat knows the course and its prices now.
- **Two more solid clips:** *Why a dark spot takes months, not weeks* (lesson 9-3: pigment cells hand melanin up, the surface sheds a month at a time, the shield and the brighteners finish it) and *Every moisturizer is three kinds of ingredients* (lesson 2-2: humectants pull water up, emollients fill the seams, the occlusive film on top). Weeks 13 and 14 in the TikTok pack.
- **It keeps going on its own:** a scheduled task ("Lumevina: keep rendering and improving", hourly) continues this work in the same session: finishes renders, commits, pushes, republishes the previews, picks the next improvement. Ruben stops it by saying stop (or from the scheduled tasks list). The "Code-rendered motion film" link Ruben sent is a separate running session, not a branch; nothing from it has been pushed yet, so nothing of it is folded in here.
- **A seventh solid clip** (lesson 2-1, *Cleansing, done right*): the day lands on the surface as a sunscreen-and-makeup film, oil beads and grit; a balm drop spreads and melts the film, a lukewarm rinse carries it off; foam circles for a sixty-second clock, rinses, and the barrier is still there, with the "tight and squeaky means too strong" line. Week 15 in the TikTok pack. The home strip now shows six clips, three rows of two; the rest live in Skin School.
- **An eighth solid clip** (lesson 4-2, *How often, and how much*): dead-cell plates on top of the block; one acid drop sheds the loosest fifth with Tuesday and Friday lit on a week of chips; a drop every night sheds them all into a plastic shine with sting sparks and a red top; then the cream, the plates growing back over fourteen days of rest, and the note about the week around a professional peel. Week 16 in the TikTok pack.
- **The product sheet names its lesson:** while the course is switched on, every product sheet carries one line, *From Skin School: Cleansing, done right* (or the lesson that fits: moisturizers, sunscreens, toners, eye care, masks and supplements by category; serums and spot care by the active in their name), linking straight to that lesson. The lesson is general; the label stays the label.
- **Two more in the queue** (rendering one after another): *How to read a label* (lesson 3-1, flat: the bottle's four claims struck through, the flip to the list, the first five, the 1% line, the star after the fragrance) and *Vitamin C in the morning* (lesson 5-1, solid: free radicals chipping at collagen, most bounced by the sunscreen, the rest fizzling at the amber glow, and a vial going from straw to brown over twelve weeks). Weeks 17 and 18 in the TikTok pack.
- **And a tenth, flat:** *Three kinds of dark spots* (lesson 9-1): three faces, scattered sun spots, the marks where breakouts were, the mirrored patches of melasma with its triggers, and the red marks that are vessels, not pigment. Week 19 in the TikTok pack. The product sheets, the home strip and Skin School all pick these up as they render; the hourly task reviews each contact sheet before the full render.
- **Six more lesson diagrams** (twenty now): the first routine (3-2), the anti-aging short list (10-2), the seasons (7-3), the supporting cast (5-3), the brighteners (9-2) and the pregnancy pause-or-keep lists (11-2), drawn in code from the lessons' own lines, in the lesson player above the notes.
- **Every lesson has a visual now** (29 diagrams, 14 clips, more rendering): the last nine diagrams cover scrubs and dermaplaning (4-3), the Sunday ritual (7-1), massage direction (7-2), how acne forms (8-1), who does what in California (10-3), prep before a visit (12-1), after a wax (13-2), which treatment to book (14-1) and a routine from her shelf (14-2).
- **Eighteen clips rendered** (nine flat, nine solid), each in its lesson and cut 9:16 for TikTok; `marketing/ads/out/video/README.md` lists them by week with the hook and the length (regenerated by `node scripts/clip-index.mjs`). The nineteenth, *Three kinds of dark spots*, landed too: nineteen clips, every one in its lesson and in the TikTok folder.
- **A twentieth clip:** *The anti-aging short list* (lesson 10-2, flat): the morning and night tiles, then a two-lane race over eight weeks, a gentle retinoid every night against a strong one once a week with its peeling. Week 20 in the TikTok pack. Twenty clips rendered, every one in its lesson and in the TikTok folder with its 9:16 cut.
- **A twenty-first clip:** *The week before your facial* (lesson 12-1, flat): a nine-day calendar with the pauses marked day by day (the prescription retinoid, retinol and acids, sun, waxing or shaving, the trip after), then "breaking out? come in" and the one thing that waits. Week 21 in the TikTok pack. Twenty-one clips, all in their lessons and in the TikTok folder.
- **A twenty-second clip:** *Before a wax: a quarter inch* (lesson 13-1, flat): a ruler where the hair grows to a quarter inch with a grain-of-rice badge riding its tip and the grip zone lit, two timing cards with their bars (two to three weeks after shaving, four to six after a wax), then the three rules (no shaving between, exfoliate gently, that morning). Week 22 in the TikTok pack, for Wax Wednesday.
- **A twenty-third:** *Find your real skin type* (lesson 1-2, flat): four faces with their oil (flakes, shine all over, a T-zone, nothing), the bare-face test as four steps and a one-hour clock with the readout landing under each face, then the conditions on top, the oily face turning "oily + dehydrated", and the line to check again every few months. Week 23. A twenty-fourth, *After your facial: the first day, then the week* (lesson 12-2), is rendered too: the four things kept off for 24 hours and the three allowed, then the week strip with the actives-off days (two to three after a facial, five to seven after a peel), the flaking days and the no-new-products week marked. Week 24.
- **Twenty-five and twenty-six:** *Facial massage: slip, direction, a light hand* (lesson 7-2: a drop of oil spreads into slip on the cheek, the strokes draw from the center outward and down the neck to the lymph nodes, the pressure knob settles at light, the skip zones ring red) and *After a wax: bumps, ingrowns, how often* (lesson 13-2: the two days of calm with the four things kept off, two skin patches where normal bumps fade and the other kind turns to pus and spreads, then the week's exfoliation and moisturizer marks and a dial filling to the next wax). Weeks 25 and 26 in the TikTok pack; twenty-six clips in all, every one in its lesson and cut 9:16.
- **Twenty-seven and twenty-eight:** *AHAs, BHAs and PHAs* (lesson 4-1: a skin block with a pore; the AHA drop lifts the loose surface cells and leaves a glow, the BHA drop sinks down the pore and the oil plug clears, the PHA drop spreads a soft tint, then the sunscreen row) and *After a treatment: what's normal, what isn't* (lesson 12-3: a four-rung ladder from normal to 911 that opens one rung at a time, each rung's signs as chips). Weeks 27 and 28.
- **Twenty-nine and thirty** (rendering as this is written): *Build your first routine* (lesson 3-2: morning and night as three numbered steps each, a fourteen-day strip where one product goes in on day one and the next on day fifteen, and a patch square on the jaw with the day counter running to ten) and *How acne really forms* (lesson 8-1: four rings filling for the four causes, three skin patches for clogged, inflamed and cystic, and a twelve-week line beside a big "2 to 3 months"). Weeks 29 and 30. Ten lessons still have a diagram but no clip: 4-3, 5-3, 7-1, 7-3, 9-2, 10-3, 11-2, 11-3, 14-1 and 14-2; they're next.
- **Every lesson has a clip now, in a new studio look** (rendering as this is written). The motion studio was redone to match the reference frames: rounder blocks, a warm floor that fades into the dark, a slow drifting camera, soft light and dust in the room, and gentler entrances. All 40 lessons are being rendered (or re-rendered) in it, one at a time; each replaces its older version in the lesson and in the TikTok folder as it finishes. The ten that were missing: *The supporting cast* (5-3), *Brighteners that work* (9-2), *Pregnancy and breastfeeding* (11-2), *The Sunday ritual* (7-1), *Skin through the seasons* (7-3), and five new scenes: *Scrubs, brushes and dermaplaning* (4-3: a strip of skin meets scrub grit that leaves tiny tears, a soft washcloth and an enzyme mask, then a dermaplaning blade; ends on the at-home rules), *Professional treatments, explained* (10-3: the skin's surface lights for her room, the deeper layers for the medical treatments, the injectables question, and the before-and-after that does most of the work), *Your skin plan for life* (11-3: the plan writes itself and turns over each season, the dermatologist list, a skin check with her), *Which treatment to book* (14-1: new or returning, acne or not, four answers and what to bring) and *Her shelf* (14-2: the base and one addition, mandelic strengths, gel or cream with a toner under either, a pick hopping into the pickup bag). Weeks 31 to 40 in the TikTok pack.

## Ask Lumevina: thinking out loud, and a calmer look (Nov 11)

- **While it works out an answer:** instead of three dots, a quiet "Thinking it through" with the seconds counting and the steps it's actually taking (reading the message, the client's file when they're signed in, Evelyn's notes, putting the answer together). The answer then carries a small "Thought it through · 3s" that opens to the same steps. While it thinks, the send button becomes Stop.
- **The look, to match:** answers sit as plain text on the panel, the client's own messages in soft linen bubbles, the main button flat black and the rest thin outlines. The box at the bottom is a rounded card that grows as you type (Enter sends, Shift+Enter starts a new line) with a square send button; a sent message travels up from the box into the conversation.
- **The shop stays as it was** (the product cards and their pop-up), after a look at products on floating shelves.

## Service photos, one set (Nov 11)

Ten new texture photos (made with ChatGPT in the site's palette, no people, no text) cover all 36 services: each service's pop-up shows its own, and the four featured cards use Ageless Grace, ProCell, Custom Facial and the Brazilian. Close services share one: New Clients; Custom Facial and After-Hours; Ageless Grace; ProCell and its package; both peels; all three Acne Bootcamp visits; both consultations; Brazilian, bikini and inner thigh; body waxing; brows, lip and nostril. The choice lives in one place (`js/services.js` → photo). The menu list itself stays text only. The older texture photos are still used by the ad creatives and the app sample.

## Questions before launch, as a page she fills in (Nov 11)

`docs/launch-questions.html` is the pre-launch checklist as a page Evelyn can fill in on her phone, published at https://claude.ai/artifact/XfuMJKhS4Fm8fdYF5fgYwk. It has 24 questions, quickest first: yes or no, quick facts, short tasks (with the brand email ready to copy) and the launch session times. Most answers are one tap, and notes are optional. Answers save as she goes, one document per question in the page's `answers` collection, so they reach the owner's copy live. On a link that can't save online, answers stay on her phone, and **Copy all my answers** gives her the text to send. To change a question, edit the file and republish the same path.

## Her launch answers (Nov 11)

From her launch questions page (https://claude.ai/artifact/XfuMJKhS4Fm8fdYF5fgYwk), as she answered them, and what changed:

| Question | Her answer | What changed |
|---|---|---|
| Shipping, $8 and free over $75? | "No free shipping, unless they have membership perks." | $8 an order, no free-shipping minimum; Glow members (v3) still ship free; pickup free. Cart, checkout function, page copy, chat, reminder email, ad and shipping kit. |
| Barrier Repair Cream $83.20? | Different price: $104 | $104 on the site, the server seed and the product feeds. |
| invisiClear $10? | That's right | Nothing to change. |
| How many Retinal B3 Serums? | 2 | Counted at 2 (`counted: true` in js/catalog.js keeps her own count while the rest of the shelf isn't counted). |
| Older sunscreens still sold? | Yes, keep them | They stay on the shelf. |
| Seller's permit? | Yes | GO-LIVE step 4b. |
| LA business tax certificate covers retail? | Not sure, then checked: it covers it | Nothing to do. |
| Own a domain? | No, OK to buy one in her name | Bought in the launch session (GO-LIVE step 7). |
| Stripe account? | Yes | Use hers in the launch session. |
| Booking? | Keep GlossGenius for now | Already so (`booking.mode: "glossgenius"`). |
| Deposits for facials, peels, ProCell online? | Yes, "but clients aren't booking through this website yet" | Nothing yet (booking stays on GlossGenius); the amount is a follow-up on her page, set in js/services.js when website booking turns on. |
| WELCOME10? | Yes | Set up the code in Stripe at launch (GO-LIVE). |
| Pay later? | Yes | Checkout says Klarna, Afterpay or Affirm; switch them on in Stripe at launch. |
| Text reminders? | Later | Twilio stays off. |
| Order alerts email | Given | Kept out of this public repo: it goes in the `OWNER_EMAIL` server secret at launch. |
| ProCell: $350 single, 4 for $1,100 (first 10 clients)? | Both right | Nothing to change. |
| Google review link | Given | The `REVIEW_URL` server secret at launch (the "how was your visit" email). |
| Studio address for confirmations | Given | The `STUDIO_ADDRESS` server secret at launch. Kept out of this public repo; the site keeps saying Woodland Hills. |
| A bigger Dew Drop photo | She'll send one | Swap `img/products/` when it arrives. |
| Liability insurance covers product sales? | Covered | Nothing to do. |
| Brand emails sent? | Not yet ("no") | The one real blocker before the shop goes public (STOREFRONT.md step 0). |
| 10 minutes in the Skin Playbook | Not yet | Not blocking; the chat already has her earlier answers. |
| Launch session times | Sunday or Monday, afternoons | Pick the date with her. |
| Ad accounts on Meta and Google | Not yet | Later, before any paid ads. |
| Anything else? | No | |

Still waiting on: the deposit amount (the one question left on her page), the brand emails, the Skin Playbook and the Dew Drop photo.

## The moving hero (Nov 14)

The top of the page is now a moving picture: her logo sculpted in cream, rising from water, with sunbeams, drifting dust and rippling light. It replaced the rose-gold liquid animation and the drawn logo above the headline.

- **How it was made:** a still from ChatGPT (the logo in cream, no lettering, tall 9:16), animated in Higgsfield. The prompt that worked asked for clearly visible motion in the water, light and dust, and only kept the sculpture's shape. The first try, which asked for "gentle" motion and a "completely still" sculpture, came out almost frozen. The original clip is in `marketing/source/hero-phone-higgsfield.mp4`.
- **The files:** `img/hero/hero-phone.mp4` is a 9-second seamless loop (the last second blends into the first), 0.7 MB, with no sound. `img/hero/hero-poster.jpg` is its first frame, shown while it loads and whenever it doesn't play.
- **Where it shows:** on phones and tablets it fills the first screen, with the sculpture at the top and the words over the calm water. On desktop it's a tall panel on the right, feathered into the same cream, with the words and the product row on the left.
- **It stays still** (its first frame) for anyone with reduced motion or data saver on, in iPhone Low Power Mode, and while it's scrolled out of view.
- **Previews:** the clip plays from each preview's asset store (`hero-phone` in `scripts/preview/v2-videos.json` and `v4-videos.json`), like the lesson clips.
- **Still to do:** a wide (16:9) version for desktop, made the same way. With it, desktop gets the full-width picture behind the words, like the Los Güeros site.

Also fixed on the way: the hidden icon set at the top of the page (the EV mark) was taking up 150 px, which showed as a blank strip above the top section in the previews.

## The water, down the page (Nov 15)

The hero's water now runs through the rest of the page, in the same cream and light:

- **Book:** two koi circling in the water, seen from above (`img/water/koi.webp`, from ChatGPT, Nov 16; it replaced the rose). On desktop they swim just right of the booking card; on phones they're a band across the top of the section. A clip of them swimming can replace the still later, the same way as the hero's.
- **FAQ and Contact:** one stretch of open water (`img/water/open.webp`), with the sunbeams over the FAQ and the ripples under Contact.
- **Shop, Services and Skin science:** a soft band of water and light behind each heading, fading out before the content. About keeps its own light.
- **Moving light** (`js/water.js`): light drifts slowly across the water, drawn in code, so there's nothing to download. A ring spreads wherever someone taps open background, including on the hero, but never on a button, link, field or text. It only runs while that part of the page is on screen, and stands still with reduced motion on.
- Both pictures were made in ChatGPT in the hero's style. The originals are in `marketing/source/water-rose.png` and `water-open.png`.

## The stone fountain front page (Nov 16)

- **The front page** is now her logo carved in stone, standing in a pool (`img/hero/hero-stone.webp`, from ChatGPT; original in `marketing/source/hero-stone.png`). It replaced the cream clip, whose original stays in `marketing/source/hero-phone-higgsfield.mp4`. There's no video: `js/water.js` keeps the pool moving. Rings spread from the statue's base every few seconds, as if water were falling in. A drop lands somewhere else in the pool now and then, light plays on the water, and a tap on the water sends a ring. A Higgsfield clip of the stone fountain can replace this later.
- **The light on the water** (front page, Book, FAQ, Contact and the bands) was redone to look like water rather than a net. A few slow waves bend the light into soft, wavy lines that thicken, thin and drift, worked out on a coarse grid and smoothed. It runs at about 25 frames a second, only while on screen.
- **Colours:** the front page is stone beige (`#CCB397`, lit softly from the top left); the pictures further down are still the peach water.

## Her logo in pencil, on the front page (Nov 16, later)

- **The front page** now shows Evelyn's own logo as a pencil sketch, above the headline in the centred column, on warm paper with soft light from the top left. It replaced the stone fountain; that original is in `marketing/source/hero-stone.png`.
  - `js/sketch-logo.js` reads her real logo (`img/logo-full.svg`: the lines traced from her drawing) and draws it in warm graphite with a paper grain, a slight hand wobble, and a second, lighter sketch line.
  - When the page opens, the lines draw themselves in: the circle, then her profile and the roses, with the lettering shaded in last, about three seconds in all.
  - It stays still with reduced motion. If the file can't be read, the plain logo shows.
- **No more droplets:** the automatic rings and drops in the pool are gone. The front page has only the water's light at its foot, under the product row, and tapping there leaves no ring. Tap rings still work on the water sections further down.

## The koi swim, and the pencil gets a hint of chalk (Nov 16, later)

- **Book:** the koi now swim (`img/water/koi.mp4`, 10 s, 0.86 MB, from the clip "Locked overhead camera, exactly two koi"; original in `marketing/source/koi-two.mp4`). It's exactly two fish throughout. The clip doesn't end where it starts, so the loop joins with a dip: the fish fade down into the water over 0.75 s, leaving a soft swirl, and surface again where the clip begins, so there's never a third fish or a ghost. The still is the poster and the section's background. The clip loads and plays only while Book is on screen, and stays still for reduced motion or data saver. The previews play it from their asset store (`water/koi` in `scripts/preview/v2-videos.json` and `v4-videos.json`).
  - An earlier Higgsfield clip was turned down because a third koi grew out of the cream one for about five seconds.
- **The pencil logo:** deeper graphite, finer grain, a soft shadow under the lines, and a very slight hint of dusty-pink chalk rubbed into the roses after they're drawn.

## No more "Consult first" (Nov 16)

Every product now goes straight to the bag. The seven actives that needed Evelyn's yes first were the 2.5% and 5% Acne Med, the 11% and 15% mandelic serums, Retinal B3, Retinol Peptide and Hydroxi. They lost their `consult: true` in `js/catalog.js`, so the shop, the cart, Buy again, the chat and the server's checkout (through `server/seed-products.sql`, where `consult` is now false) all sell them like everything else. The wording about unlocking actives is gone from the shop card, the FAQ and the chat. The online Skin Consult ($35, credited to the first order) stays as a service. To bring the gate back for a product, add `consult: true` to its line again and re-run `node scripts/seed-products.mjs`.

Worth knowing: the gate was there because professional lines usually want their strongest actives sold on a professional's recommendation, and the brand emails (STOREFRONT.md, step 0) haven't gone out yet.

## Skin School off the website (Nov 16)

Skin School is off every version of the website:
- The "Skin science" section (the three lesson clips) now shows only when Skin School is switched on.
- `js/site-config.js` no longer switches it on in any version; v4 dropped "school".
- So the course row in the shop, the "From Skin School" line on products and the chat's course answers are all off too. The chat says classes aren't open yet.
- The site's share description no longer mentions it.
- The share picture is now the koi still (`img/share.jpg`), not a lesson frame.

The course itself (`school.html` and `docs/school/`) is untouched, and so is its card on Everything Lumevina. To bring Skin School back, add "school" to the features in `js/site-config.js`.

## The warm neutral palette (Nov 16)

The website moved off the rosy beige and grey to a warm neutral palette, like the spa, with stronger contrast and no pink or mauve:

| Colour | Hex | Used for |
|---|---|---|
| Warm ivory | #F6F4EF | the main background (`--linen`) |
| Soft white | #FBFAF7 | product cards and lighter sections (`--porcelain`, `--field`) |
| Stone greige | #D8D4CD | secondary sections, borders, dividers (`--khaki`, `--linen-2`) |
| Mushroom taupe | #9A8E82 | subtle accents (`--camel`, `--sand`) |
| Near-black | #171717 | headings, buttons, the logo (`--ink`) |
| Warm charcoal | #403D39 | body text (`--ink-60`, `--espresso`) |

- **Small text accents** (eyebrows, notes, the headline's second line) use a deeper taupe, #6B625A. Mushroom taupe itself is too light to read at small sizes on ivory, while #6B625A reads at 5:1.
- **The other hard-coded shades:** about 90 peach, rose and cocoa shades in `css/styles.css` became the warm neutral of the same lightness (converted by a one-off script: each shade's tint was capped and turned toward the taupe's warm grey). The red for errors and the green for "In stock" stay.
- **The logo:** LUMEVINA is all near-black. The header's "ev" and the drawn logo's EV no longer fade to grey. AESTHETICS SPA is warm charcoal, kept distinct by its small size and wide letter spacing. The pink chalk on the drawn roses is off.
- **The water pictures** (the koi, still and clip, and the open water) and the share picture were re-tinted from peach to warm stone (saturation down to 28%). The koi are now pearl white. The originals are unchanged in `marketing/source/`. The water band behind the headings is stone greige.
- **Unchanged:** the service and product photos keep their natural colours.

## The full name everywhere (Nov 16)

Wherever the website, a receipt, an email, a text or a calendar invite names the business, it now says **Lumevina Aesthetics Spa**:

- **The website:** the footer reads "Lumevina Aesthetics Spa" with "Where glow begins." under it. Also the About text ("the licensed esthetician behind Lumevina Aesthetics Spa", "Lumevina Aesthetics Spa begins with a conversation"), the shop note, the app section, the consent lines on the booking form, the "Back to" buttons, the referral question and the social and email buttons.
- **The chat:** its greeting ("Hello, and welcome to Lumevina Aesthetics Spa") and its built-in answers.
- **What clients receive:** email subjects (receipts, orders, gift certificates, cancellations, an opened time), texts (confirmations, reminders, the waitlist), calendar invites, the card statement line and Stripe's order description. The email sender name defaults to "Lumevina Aesthetics Spa <hello@…>".
- **The other pages:** the privacy page, the shipping kit, the sample receipt, the owner dashboard's title and its calendar feed name.
- **On a phone's home screen** the app is called "Lumevina Spa", because the full name is cut off under the icon. Its full name, "Lumevina Aesthetics Spa", shows everywhere else.

**Kept as they are:** the names of features and treatments (Ask Lumevina, My Lumevina, the Lumevina Custom Facial, Lumevina Studio), the email address, the Instagram handle, and the `ref=Lumevina` code in the brand links, which the brands use to credit her.

**At launch:** set the email sender name to "Lumevina Aesthetics Spa" too (the FROM_EMAIL setting).

**Texts are longer now.** The full name adds 15 characters, so a confirmation with its link may count as two texts, which roughly doubles its cost. To keep texts short, they can start with "Lumevina Spa:" instead; the rest of the site keeps the full name.

## The iPhone app sample, brought up to date (Nov 16)

The app sample on Everything Lumevina (`docs/app-sample`, the hub's app.html) now matches the website:

- **Colours:** the warm neutral palette (ivory, soft white, stone, taupe, charcoal, near-black), with no pink or mauve. The Glow card is black with ivory type, and the tab bar is near-black with an ivory selected tab.
- **The lock screen** shows the koi from the website, seen from above, as the wallpaper.
- **The name:** Lumevina Aesthetics Spa, in the page title, the intro, the Glow card and the share text.
- **Prices and times, from the website's menu:**
  - Lumevina Custom Facial $200, 60 min
  - Custom Facial + Dermaplaning $230, 60 min
  - Ageless Grace Facial $240, 75 min
  - New Clients Start Here $220, 60 min
  - Monthly Acne Treatment $200, 70 min
  - New Client Consultation + Treatment $220, 80 min
  - Brazilian Wax $75, 40 min
  - Brazilian Wax + Mini Vajacial $95, 50 min
  - Underarm Wax $20, 20 min
- **Membership:** Glow $175 and Ageless $225 (the founding rates). Glow covers the Custom Facial or the Monthly Acne Treatment. Ageless covers any of the facials, up to the Ageless Grace.
- **Booking:** members book with no deposit, as the website's Glow perks say ("your card on file holds each booking"); there's no more 50% deposit. Points come after the visit, on what she pays.
- **Hours:** the times offered follow her real hours (Tuesday 12 to 7, Wednesday and Thursday 11 to 7, Friday 10 to 5, Saturday 9:30 to 6).
- **The shelf:** Le Mieux is no longer carried, so "Picked for your skin" shows the GlyMed+ Revitalizing Essence with NAD+ ($50, $45 for members). The Daily SPF 30 Plus is $36 ($32.40 for members).
- **Rewards:** 1 point per $1 paid online or at the studio, and double points on Wednesdays.
- **The app icon** (also the website's home-screen icon and favicon) had mauve line art. Its lines are now warm ivory on black.

**Everything Lumevina itself** moved to the same palette. The card for the full website no longer mentions Skin School, and the card pictures were retaken from the pages as they are now.

## New Clients Start Here: a new photo (Nov 16)

The cream swirl on linen read as pudding, so New Clients Start Here now uses the consultation photo: a small dish with three textures side by side (the same picture as the consultations). It shows in the booking picker, the treatment's pop-up and the menu cards. The swirl (`img/services/new-clients.webp`) is removed.

**Later the same day:** the app's Book list now uses the website's treatment photos, the same ones as the menu and the booking picker:
- Custom Facial and Custom + Dermaplaning share the custom facial photo.
- The Ageless Grace has its own photo.
- New Clients Start Here uses the consultation dish.
- Both acne visits use the acne photo.
- The Brazilians use the Brazilian wax photo, and the underarm uses the body wax photo.

The cleanser in "Picked for your skin" uses the shop's own photo. The "Included with Ageless" tag is outlined, so it reads on the light list.

## The app's chat: the website's full knowledge (Nov 16)

- **The topic buttons** under the app's chat were dark on a near-black bar and hard to see. The bar is now soft white, and the buttons are outlined in charcoal.
- **The same knowledge as the website's chat.** The app now carries everything Ask Lumevina knows: her instructions, the studio's facts and policies (prices, deposits, the 48-hour rule, the $43 same-day fee, Saturdays, hours, parking, shipping), her Skin Playbook, her hard lines and the whole shelf. It's rebuilt from `knowledge/eval/bundle.json` each time the app is built.
- **It knows Sofia:** her Glow membership, her banked facial, her next visit, her points and her welcome kit.
- **Hand-offs:** the website's own rules decide what goes to Evelyn: reactions, pregnancy, medication, conditions, photos to read, and anyone who asks for her. Those show "Sent to Evelyn · reply within 24 hours", then a sample reply from her, sped up for the demo.
- **When Claude answers in the preview,** answers stream in with follow-up buttons, and with "Add" buttons when it names a product.
- **Without Claude** (where the viewer's account can't answer), the built-in answers reply instead. These were also brought up to date: hours, shipping, the change and cancel rules, running late, and Saturdays.
- **A fix on the website too:** the full version (with booking and membership) was giving its chat the "book on GlossGenius" facts. Now it gets the "book right here" facts, on the website and on the server.

## The app: the EV surprise is off (Nov 16)

The "Your EV" section on the app's Rewards tab (tap the EV for a surprise) is removed, with its "Try this" button beside the phone. The notification switch for it now reads "Glow Points and rewards". The Rewards tab goes straight from the points bar to Ways to earn. The website never had it.

## The line under the products (Nov 16)

The line under the hero's products, "As featured in CanvasRebel · Medical-grade skincare", now reads **"The products I use and recommend · Shop medical-grade skincare"**. "Shop medical-grade skincare" links to the shop, and on a phone it stays together on its own line. The CanvasRebel interview is still linked from her photo in Meet Evelyn ("Featured in CanvasRebel →").

## The shop's heading (Nov 16)

- **Heading:** "Professional skincare *for your at-home routine.*" (was "The skincare Evelyn uses, for home.")
- **Paragraph,** in Evelyn's voice: "Browse by brand or skin concern to find the products I stock and recommend for my clients. If something is out of stock, you can request it and I'll order it for you." The shop's search already understands skin concerns (acne, dark spots, sensitive, oily, wrinkles and more), and the brands sit right under it.
- **Pickup:** "📍 Local pickup is free at the Woodland Hills studio—during your appointment or on an open day. Shipping is $8 per order." The dash stays with "studio" on a phone.

## The consultation: online or in person, $75 (Nov 16)

The card above the shop now reads:

> NOT SURE WHAT YOUR SKIN NEEDS?
> **Personalized Skin Consultation · Online or In Person**
> Meet with Evelyn to discuss your skin concerns and current routine, and get personalized guidance on products and next steps. $75
> [Book a Consultation · $75]

- **No code.** The old $35 Skin Consult gave the $35 back as a certificate code on the client's first order. That's gone: $75 is the price. When Evelyn taps Done in her dashboard (Consults), the actives unlock for that client as before, but no certificate goes out. The button reads "Done", not "Done, send the $35".
- **Booking:** the button puts the consultation in the bag. The client pays $75, and Evelyn messages them within two business days to set the time, by video or at the studio. The emails, her dashboard and her daily priorities all say so.
- **The menu matches:** In-Person Consultation and Virtual Consultation are now $75 (were $50), so the page never shows two prices for the same thing. Their $49 deposit is unchanged.
- **Everywhere else:**
  - the shipping policy line ("Not local? The Personalized Skin Consultation ($75) can be online…")
  - the services note under the menu
  - the share description
  - the chat (its built-in answer and its instructions)
  - the server's product list (`server/seed-products.sql`)
  - the privacy page and the TikTok caption
- **To do on GlossGenius:** her In-Person and Virtual Consultations there should be $75 too, since the simpler version of the site books on GlossGenius.

## The GlossGenius booking card: no deposit line (Nov 16)

"Some treatments take a deposit ($20 to $50) when you book…" is removed from the booking card, where booking runs on GlossGenius. The card keeps "New here?" and "Been before?" and the "See openings and book" button. The deposits themselves are unchanged: GlossGenius still takes them, and each one still shows on the menu, in the policies and in the chat.

**Later the same day:** "Book a Consultation · $75" now opens her GlossGenius page (lumevina.glossgenius.com) in a new tab, in both versions of the site, instead of adding the consultation to the bag. The link follows the GlossGenius address in `js/site-config.js`. The chat says to book it on GlossGenius too. On GlossGenius, the In-Person and Virtual Consultations should be $75 so the two match.

## The booking section's wording (Nov 16)

While booking runs on GlossGenius, the Book section reads:

> 02 · Book a facial
> **Book your *next appointment.***
> [ONLINE BOOKING COMING SOON] For now, book through GlossGenius using the button below.
> **New clients:** Choose "New Clients Start Here." For acne, choose "Acne Bootcamp's New Client Consultation + Treatment."
> **Returning clients:** Choose your service and preferred time.
> [Book through GlossGenius]

The deposit wording is gone from the section: "same calendar, same deposits" and "Evelyn's calendar, deposits and reminders are on GlossGenius". In the version that books on the website, "(some treatments take a small deposit)" is gone too. Each deposit still shows beside its treatment on the menu and in the policies. "Opens lumevina.glossgenius.com" stays under the button.

**Simplified the same day:** the heading is now "Book your next appointment." The tag reads "Online booking coming soon", followed by one line: "For now, book through GlossGenius using the button below." Nothing repeats where the calendar is or how deposits work, and nothing suggests booking on the website is already open.

## The gift certificate's wording, and no expiry promise (Nov 16)

The card in Services now reads:

> E-GIFT CERTIFICATE
> **The gift of glow**
> Redeemable toward any treatment at Lumevina Aesthetics Spa. Delivered by email with a unique code.
> *(amounts and Add to cart)*
> Use the balance toward your treatment. Any remaining amount stays on the gift certificate, and you can pay the difference if your treatment costs more.

**"It never expires" is gone from everywhere a client could read it**, and no expiration was added. Evelyn is confirming with a legal source whether a six-month expiration is allowed (California generally doesn't allow expiration dates on gift certificates, with a few exceptions, so it's worth checking before adding one). Removed from:
- the card, the note under the services menu and the FAQ
- the chat: its answers, the balance look-up, and its instructions, which now tell it never to say whether a certificate expires and to offer to ask Evelyn
- the gift email and the server's balance look-up
- the gift ad (the square and story images were redrawn without "No expiry.") and the Instagram and campaign drafts

`node marketing/ads/build-ads.mjs gift` now redraws just one ad concept.

## No koi anywhere (Nov 16)

The koi are gone from everything:
- **Book** sits on the same open water as FAQ and Contact (`img/water/open.webp`), with the moving water light over it and no clip. On phones the heading starts at the top again, without the band left for the fish.
- **The app's lock screen** is the open water too.
- **The link-preview picture** (`img/share.jpg`, what shows when the site is shared in a text or on social media) is now the open water with her logo in near-black. `node scripts/build-share-image.cjs` remakes it.
- **The koi files** are deleted from the site and from `marketing/source/`: `img/water/koi.webp`, `koi.mp4`, `water-koi.png`, `koi-two.mp4`. They're still in the repository's history if they're ever wanted back. The previews no longer use the koi clip.
- **Everything Lumevina's** card pictures are retaken.

## Services: the paragraph under "Your glow, on your schedule" (Nov 16)

Now: "Explore treatments and pricing below. Tap 'Book' to view availability and book through GlossGenius. Any required deposit will be listed with the service. Gift certificates are available in any amount." ("Gift certificates" links to the gift card.) "Through GlossGenius" shows only while the Book buttons open GlossGenius. Once booking moves to the website, the sentence just says "book".

## Shop: no product count (Nov 16)

The "43 products · 43 on the shelf now" line under the shop's search and brands is removed. A hidden copy stays for screen readers, so someone who can't see the page still hears how many products match a search. The search's own "5 products for 'spf'" in its results list is unchanged.

## Shop search on a phone: the keyboard stays up (Nov 16)

Typing in the shop's search on an iPhone showed the results list partly behind the keyboard. Scrolling to reach those results moved the whole page, and in the Claude app (and some others) that closes the keyboard. Now:
- **The search bar moves up under the header** when the keyboard opens, so the results get the room between it and the keyboard.
- **The list ends just above the keyboard** and scrolls inside itself, so every result can be reached.
- **Scrolling the list never moves the page,** even past its end, so the keyboard stays up and the search keeps its text.

## New treatment photos (Nov 16)

Three new photos, in the same warm stone-and-linen style, each on its treatment:
- **Lumevina Custom Facial** (and Custom Facial + Dermaplaning): serum, cream, cryo globes and a brush on a stone tray (`img/services/custom-facial.webp`)
- **ProCell Microchanneling** (and the 4-treatment package): the microchanneling device with serum vials (`img/services/procell.webp`)
- **Ageless Grace Facial:** a bowl of mask with a brush (`img/services/ageless-grace.webp`)

They show on the featured cards in Services, in each treatment's pop-up, in the booking picker and in the app's Book list. The full-size originals are in `marketing/source/service-*.png`. New Clients Start Here keeps the consultation dish for now.

## One move per booking, and the late fee charged by itself (Nov 17)

You asked whether the website can limit rescheduling to once and charge a fee automatically when someone cancels late, since GlossGenius can't. It can, and it's built and tested. **It takes effect when clients book on the website**, because that's where these rules can be enforced. While booking is still on GlossGenius, the website's policy shows the GlossGenius wording and nothing changes.

**The rules, on the website's own booking:**
- **One move.** A client can move an appointment online once, up to 48 hours before (never a Saturday). After that, "Move it" is gone and the page says to reply to the confirmation email, so Evelyn decides. Moving it herself never counts against them. Two quick taps at once can't sneak a second move through.
- **The late fee.** Cancelling inside 48 hours, or cancelling a Saturday appointment, keeps the deposit and charges the **$43 late-cancellation fee to the card on file, by itself**, the moment they confirm. It's the same $43 as before; it was a button Evelyn pressed, now it's automatic.
- **Cancelling 48+ hours ahead** is still free, and the deposit still carries to a new date that month.
- **Once the appointment time has passed,** a client can't cancel online: that's a no-show, which Evelyn charges herself (50% of the service).

**Where clients are told:** a "Cancellation policy" box on the sign-off step (the consent checkbox now names the $43 fee), the payment page (Stripe), the FAQ's "Cancelling & rescheduling", the confirmation and reminder emails, the manage window, and the chat.

**Evelyn's controls:**
- **Refund the fee:** in Appointments, a cancelled booking with a fee has "Refund the $43 fee". It refunds the card, emails the client, and the fee can't be charged again for that booking.
- **If the card can't be charged** (declined, or no card): the cancellation still goes through, Evelyn gets an alert saying so, the client is told she'll be in touch, and her "Charge the $43 fee" button tries again (or she can send a pay link).
- **A switch:** the secret `AUTO_LATE_FEE=off` puts the fee back to her button, with nothing charged automatically.

**To turn it on for real** (not done yet, it needs the server): run the three new lines at the end of `server/schema.sql` in Supabase, then redeploy the `book` and `studio-book` functions. `server/scripts/test-booking-policy.mjs` runs the rules against the real server code (23 checks).

**Things to decide or confirm with Evelyn:**
- A client can still cancel 48+ hours ahead for free and book again, so "one move" limits the Move button, not rebooking. Ending that would mean a fee on every cancellation.
- Charging a card automatically needs the client to have clearly agreed. The box at sign-off, the Stripe payment page and every email now say so. Worth a quick check that a $43 late fee fits California's rules on cancellation fees (they need to be reasonable and disclosed).
- GlossGenius's own policy still can't do either of these, so while clients book there, Evelyn enforces them by hand.

**Also fixed on the way:** Evelyn's Appointments card only turned on for "v3" and skipped "v4" (the full preview); the booking window opened behind its own "too close to move" notice and stayed open after it; Everything Lumevina has a new "Appointments and late fees" link that opens the dashboard in website-booking mode.

## "View all products →" under the shelf (Nov 20)

"On the shelf now" stays. The two lines under its carousel ("The products I use and recommend · Shop medical-grade skincare") are replaced by one link, **View all products →**, which goes down to the shop.

## A simpler Shop section (Nov 20)

The shop now opens with just **Shop all products** and one line, **Free pickup in Woodland Hills · $8 shipping per order**, and the search bar and brand filters sit right underneath.

- **Dropped:** the "01 Shop" label, the intro paragraph, and the 📍 pin.
- **Sold-out items** now say **Request this product** (it still fills in the Contact form with that product, so Evelyn can order it in). The note a client sees when something sells out of their cart uses the same words.
- **On a phone,** the space around the divider between the carousel and the shop is trimmed, so "View all products →" flows straight into the shop. The pickup line is sized to stay on one line on a phone.
- **Section numbers:** with Shop unnumbered, the labels now run **01 to 05** (Book a facial 01, Services & Gift Cards 02, About Evelyn 03, FAQ & Policies 04, Contact 05).

## The consultation card moves down the shop (Nov 20)

The consultation card used to sit between the shop's category tabs and the first product, so the first thing after the search was a booking card. It now sits **below the first group of products** (right after Cleansers), so people meet the products first. It stays in place while someone searches or filters, and the "consultation" link in the top section still jumps to it.

The card is shorter too:

> **Skin consultation**
> Meet with Evelyn online or in person for help building a routine around your skin concerns.
> **Book a consultation · $75**

The "Not sure what your skin needs?" label and the "Personalized Skin Consultation" title are gone from the card (the service itself is still called that on GlossGenius, the menu and the FAQ). The button still opens her GlossGenius page. The chat now says "the consultation card in the shop" rather than "above the shelf".

## It's the cancellation / rescheduling fee, not a "late fee" (Nov 20)

The $43 is now called the **cancellation / rescheduling fee** everywhere it's shown: the website's "Cancelling & rescheduling" policy, the box clients sign at booking, the manage window, My Lumevina, the Stripe payment page, the confirmation and refund emails, the Stripe line on the card statement, the chat and the app sample, and Evelyn's Appointments card and the hub.

The rule reads the same way too: **cancelling or rescheduling within 48 hours** keeps the deposit and charges the $43 (a Saturday appointment can't be moved, so cancelling one is what charges it). Rebooking takes a new deposit.

**How it works today:** inside 48 hours a client can't move an appointment online, so on the website a late change is a cancellation, which charges the fee by itself, and then a new booking with a new deposit. If a client emails Evelyn to move one instead, she handles it by hand: the "Charge the $43 fee" button in Appointments only shows on bookings the client cancelled late, so for a late reschedule she'd charge it from Stripe, or tell me and I'll add a button for it.

The fee's internal names (`late_cancel`, `AUTO_LATE_FEE`) are unchanged so nothing already saved or set up breaks; clients and Evelyn never see them.

## "Ask Evelyn" closes the shop, and Book becomes "Book a facial" (Nov 20)

- **End of the shop:** the two lines under the product grid (shipping and pickup, which already sit at the top of the shop, plus "Not sure what's right for your skin?") are one line: **Need help choosing products? Ask Evelyn →**. It goes to the Contact form.
- **Less air before booking:** the gap between that line and the booking heading is about half what it was (96px instead of 192px on a phone, 132px instead of 240px on a desktop).
- **One heading for booking:** "01 Book a facial" and "Book your next appointment." are replaced by **Book a facial**, with **Appointments at Lumevina in Woodland Hills.** under it.
- **The button comes first** (**View availability & book →**, with "Booking through GlossGenius" under it), then the two instructions: **First visit?** Select "New Clients Start Here." If you're coming in for acne, select "Acne Bootcamp's New Client Consultation + Treatment." **Returning client?** Choose your service and preferred time.
- **"Online booking coming soon" is gone** from the page, since clients can already book online through GlossGenius. When booking moves onto the website, that version keeps a plain "Book a facial" label above "Every opening, at a glance."
- **Section numbers:** Book no longer carries one, so the numbered labels now run **01 Services & Gift Cards, 02 About Evelyn, 03 FAQ & Policies, 04 Contact**.

## Booking is one button on the water, no box (Nov 20)

The big white box is gone. The Book section (while booking runs on GlossGenius) is now just:

> Lumevina Aesthetics Spa
> **Book a facial**
> **[ View services & book → ]**
> First visit? Look for 'New Clients Start Here' or 'Acne Bootcamp' when booking.

"Appointments at Lumevina in Woodland Hills" is replaced by the full name above the heading, and "Booking through GlossGenius" and the returning-client line are dropped. The small first-visit line is there in case new clients pick the wrong service; it's one line to delete if they don't. The section is also a little shorter underneath, since there's less in it. The button still opens her GlossGenius page.

## The four featured treatments are now a scrolling deck, no photos (Nov 20)

The four cards at the top of Services (Ageless Grace Facial, ProCell Microchanneling, Lumevina Custom Facial, Brazilian Wax + Mini Vajacial) no longer have pictures. Each is a text card in its own colour (black, taupe, ivory, stone) showing the name, one line about it, the length and, in a cut-away corner, the price and the **Book** button. As you scroll, the cards are dealt one on top of the next: each rises from below, then settles flat, and the ones underneath lean back and dim. Tapping a card (or its name) still opens the full details with the photo; the photos live there now.

It follows a design from 21st.dev (the "Project Deck" component by Aakash Mehra), redone in plain code because the site doesn't use React; the credit is in the code comments. With "reduce motion" switched on in a phone's settings, or if scripts don't load, the cards simply appear as a plain list, two across on a computer and one on a phone. To change a card's words, price or order, edit `js/services.js` and `scripts/build-services.mjs`, then run `node scripts/build-services.mjs`.

The section's soft background tint now stays behind the heading only (the deck's cut-away corners are the page colour, so the page colour below the heading is flat).

## Pay over time for products and treatments (Nov 20)

She asked for buy now, pay later on products and services. Where it stands:

- **Products and gift certificates:** Stripe's payment page already offers Klarna, Afterpay and Affirm next to card, Apple Pay and Google Pay, once Evelyn switches them on in her Stripe Dashboard (GO-LIVE.md has the step). The cart now says so in one line.
- **Treatments:** in the version where booking stays on GlossGenius, GlossGenius already shows pay-over-time on the services it applies to. In the version where booking is on the website, the visit's pay link (the one Evelyn sends to the client's phone at the end of a visit) now offers it, when the client's card is already on file. Each treatment's details also say "Pay over time with Klarna, Afterpay or Affirm, where your total qualifies."
- **A new FAQ question, "Can I pay over time?"** answers for both versions (and so does the chat, since it reads the FAQ).
- **Where it can't apply, on purpose:** the booking deposit (the website keeps that card on file for the cancellation / rescheduling fee, and these methods can't keep a card) and Glow Membership (a monthly subscription).
- **What to know:** Klarna, Afterpay and Affirm approve the buyer, not us; each has its own smallest and largest order, so small orders may only show card; they typically cost her more per sale than a card does (check Stripe's current pricing). Nothing is live yet: Stripe is in test mode and the server isn't deployed.
- **Switches:** `payLater` in `js/site-config.js` turns the site's lines off; `PAY_LATER=off` on the server hides the methods on Stripe's page. Tests: `scripts/test-booking-policy.mjs` ("Pay over time").

## The shop counts her real inventory (Nov 20)

She sent nine screenshots of her GlossGenius inventory. What changed:

- **Counts:** every quantity on the 42 products already on the site now matches her inventory (25 of them changed). The shop is counting for real (`countStock: true` in `js/site-config.js`): a product at 0 reads "Out of stock" with "Request this product", and one down to a few reads "Only N left". Right now 19 of the 48 shown are at 0, 10 are "Only N left", the rest "In stock". Before launch, keep the dashboard's Inventory in step with GlossGenius (see below).
- **Prices:** every price on her screens already matched the site, except the Barrier Repair Cream: her screen still says $83.20 and the site says $104, the price she set on Nov 11 (kept). The Retinol Peptide Serum's price wasn't visible; the site keeps $60.
- **New on the shop (name, brand, price and count only: no photo, size or label facts yet, so they show as label cards):** Factor Five Eye/Lash Cream $120 (6) and Lash/Brow Growth Serum $79 (3); GlyMed Plus Fulvic Elixir $69 (0), Hydrating Lip Balm $17 (0) and Mega Cream Cleanser $43 (0). Factor Five is a new brand chip.
- **New, held back until she confirms the names (the screenshots cut them off):** KRX All Day Glow Vitamin Ser… $41 (0) and CICA Home Care Sheet Ma… $60 (4); Dermathod Med Shield E… $64 (5) and Priming Peel… $50 (4); SIV Biome Balancing Ser… $79 (3); and two Circadia "Lip Renewing Hydrator -…" at $16 (4 and 3: two lines with the same cut-off name). Clients don't see these.
- **To check with her:** one count was half-hidden behind the + button (Retinol Peptide Serum, read as 4); and the screens may skip a row or two between scrolls (every product already on the site was seen, so nothing from the site is missing).
- **Stock is not shared with GlossGenius.** The site's count and GlossGenius's are separate: if she also sells from GlossGenius, or in person, the site's number has to be corrected in the dashboard (Inventory), or a client can buy something that has just sold. Online orders take stock off the site's count by themselves.

## ProCell: her new menu wording, three treatments (Nov 20)

Evelyn sent new wording and prices for ProCell. In her words, the menu now has:

- **Custom ProCell Microchanneling, $350 per session.** The single session (same id as before), with her new description. She recommends starting with 4 sessions and may plan up to 7.
- **Custom ProCell for Acne Scars (new).** Option 1, $450: one treatment with a customized booster peel and exosome mask. Option 2, $550: the same, plus take-home exosome sheet masks and a recovery kit for all 4 sessions. She recommends starting with 4 and may plan up to 6.
- **ProCell Microchanneling Packages (4 treatments each, both save $300).** Signature + Aftercare, $1,300 (take-home exosome sheet masks and a recovery kit for all 4 sessions) and Deluxe, $1,700 (everything in Signature, plus a customized booster peel and an in-studio recovery treatment at every visit). "Book your full series to save. Ask me about payment plans!" The "next session (package already paid)" option stays for people who have paid.

The old first-10-clients package ($1,100, regularly $1,400) is retired: its id stays in the server's price list so old bookings still read. "Promo pricing is available for a limited time" is gone from the single session, and the first-10-clients line from the chat's ProCell answer and the Instagram post.

**Still to confirm with her:** the times. She gave none, so the new acne-scars treatment is 70 minutes (the same as the single session) and the two packages keep the 60 minutes the old package had. The times only show on the menu and in the calendar once booking runs on the website. Also, her text had a card emoji before "Book your full series"; the site leaves it out.

The menu, the server's price list, the chat's knowledge and the iPhone app sample were regenerated from it (`node scripts/build-services.mjs`).

## Booking on the website now goes in GlossGenius's order (Nov 20)

Evelyn wants clients to move through our booking the way they do on her GlossGenius page. She sent screenshots of it (the service list, "Your service", the day calendar). The on-site booking (the version where booking is here, not on GlossGenius) is now three steps, with the same stepper (services, a day, your details) and the same captions:

1. **Select a service.** A "View All" category menu (Facials, ProCell Microchanneling, Peels, Acne Bootcamp, Consultations, Waxing) and a card for each service: the name in small spaced capitals, "$50.00 deposit required" where there is one, her description, "2 options", "$220+ | 60+ min", the Affirm / Klarna / Afterpay line, and **Select**. (The pay-over-time line follows the `payLater` switch; it gives no "as low as $20 a month" figure, because that number comes from the lenders.)
2. **Your service.** Pick one option ("Select service option · Required"), with the price and time on each, a running **Total** bar at the bottom (the arrow shows what is in the session), and **Select**. Remove is there for a service already chosen.
3. **Select a day.** The calendar, then the times, then **Next**, then "or **Join waitlist**" (it asks for a name and an email right there; a full day shows the same form), then **Details**: the services in the session, with "+ Add another service" (several still book back to back). **Your details** is next: name, email, mobile, then the same sign-off and deposit as before.

A **Book** button on the menu skips to the day with that service chosen; picking a time on the homepage calendar opens at your details with the time held. Moving a booking (the "Reschedule it instead" link, or the link in a client's email) shows just the day and time with no steps, as before. Memberships, flash openings, Glow Points, gift certificates, deposits and the card on file work exactly as they did: only the layout changed.

**What I did not copy:** GlossGenius's dark photo background and rose-gold buttons (the site keeps its own look), and the shopping-bag icon (the "Details" list does that job). **Still to do, if she wants it:** her own screen for editing services (names, options, prices, deposits, hiding one) like GlossGenius's setup, and a client page for managing their booking in the same style. Today the menu lives in `js/services.js` and changes go through the build (`node scripts/build-services.mjs`).

Nothing here has launched: booking on the website is still in the preview, with demo payments.

## Her GlossGenius changes, matched on the menu (Nov 20, 1 pm)

From her screens of the booking page (Ageless Grace Facial, Refresh Peel, Corrective Peel, In-Person and Virtual Consultations), compared line by line with the menu:

- **Corrective Peel is $240 now** (was $230). Its options are named as she has them: Medium Chemical Peel $240 · 60 min, and Medium Chemical Peel + Dermaplaning $270 · 60 min (unchanged).
- **Ageless Grace Facial has a third option:** Ageless Grace Facial + Dermaplaning + Custom Chemical Peel, $310 · 95 min. The other two are as before ($240 · 75 min and $280 · 85 min).
- **Refresh Peel's options use her names:** No Downtime Peel $230 · 10 min, and No Downtime Peel + Dermaplaning $270 · 15 min. Same prices.
- **Both consultations now take a $30 deposit** (was $49): In-Person Consultation, and "Virtual Consultations" (her name). The price is $75 and 45 min, as the site already had. Her description for the virtual one says Mondays only and to reach out first, so it stays "message Evelyn first" on the website.
- **Not changed:** the New Clients Start Here and Custom Facial prices and options (already the same), and the Glow Membership: it covers the Custom Facial ($200) and the Ageless Grace Facial ($240), whose prices did not move. The new Ageless option with a peel is not covered by a membership facial (like the dermaplaning option, it is paid at full price).
- **The chat** follows: the deposit answer says $30 for a consultation, and the peel answers use the live prices ($230 and $240).

If she changed anything else on her page, send its screen and I'll match it.

## Her waxing page, matched; the Services deck runs smoother (Nov 23)

**Waxing, from her GlossGenius screens.** Every price, time and deposit already matched (Brazilian $75, Wax Wednesday $65, Bikini Line $40, Brazilian + Mini Vajacial $95, Underarm $20, Full Stomach $35, Full Butt $40 with a $20 deposit, Nostril $10, Upper Lip $10, Full Arm and Full Back $60, Half Arm and Half Back $30). What changed:
- **Her own descriptions** for 12 services (the menu had a short paraphrase). They show in each service's details and on the booking cards; the menu list keeps the short line.
- **Her names:** "Inner Thigh Add On" and "Stomach Strip Add On" (no hyphen), and the brow card is "Brow Wax + Tweeze", as on her page.
- **The "+" on options, as on GlossGenius:** any service with options shows "$25+ | 30+ min", even when the options take the same time (her Custom Facial shows "60+ min" with two 60-minute options).
- **Pay over time shows from $50 up**, as on her page (the $40 Bikini Line and Full Butt don't carry it; the Brazilian, Wax Wednesday, Mini Vajacial, Full Arm and Full Back do). It was on every priced service before.
- **Booking order for waxing is hers:** one list, in her order, without the menu's sub-headings. The two add-ons still appear only once another service is chosen.
- **Not changed:** the ProCell menu stays as Evelyn wrote it; none of these screens touch it. **To check:** her Brow Wax + Tweeze card says "30+ min", which on her page just means "has options"; I kept both options at 30 minutes, as the earlier screens had them.

**The deck, smoother (phone and desktop).** What I changed: nothing is measured while you scroll (the page is measured once, and again when it changes size or a scroll starts), and a frame writes only what changed; the cards at rest carry no blur at all (the edges of the stacked cards are sharp now) and the arriving card blurs less on a phone; the shadow is a plain shadow instead of a filter that was redrawn every frame; the dim is its own layer; and on a phone the cards follow your finger exactly (no extra smoothing), while a mouse or trackpad gets a snappier spring. **Honest note:** I could not time this on a real phone from here; in a throttled test browser (no graphics chip) the slow frames dropped from about 8 to about 4 in a 75-frame scroll, but that test is noisy.

## iPhone: the Services cards no longer lag (Nov 23)

"Still laggy on iPhone." Three causes, all fixed:
1. **Scrolling the cards with a script.** A phone scrolls on its own thread; a script that moves the cards in step with it always trails the finger. On a phone (any touch screen, or a narrow window) the four cards are now a plain **sticky stack**: each card sticks a little lower than the one before and the next slides over it, done entirely by the browser, with no script, no blur and no 3D. A mouse or trackpad on a computer keeps the dealt, tilting version.
2. **Blur behind the header and the chat button.** The glass blur on the header and the Ask Lumevina button was redrawn on every frame the cards moved under them. On a touch screen they are plain, nearly solid now (same colour, less see-through).
3. **A hidden animation running all the time.** The glowing borders on six buttons were being recalculated 60 times a second, even for buttons far off screen. They now animate only while on screen (and at 30 frames a second on a phone), and stop completely when none is visible.

I can't test on a real iPhone from here, so this is based on what is known to be slow in iPhone's Safari; if it still stutters somewhere, tell me where (which section, scrolling up or down) and I'll go after that exact spot.

## Shop: steadier when you scroll down fast on a phone (Nov 23)

The shop's category bar (Cleansers, Toners & mists…) was flipping between hidden and shown on every little jolt of a fast scroll, repainting a huge full-width shadow each frame, and reading the page layout on every frame; the cards below were all drawn even when far off screen. Now: it hides only after a real stretch of scrolling down and returns after a real stretch back up, its full-width band is a plain layer, it no longer reads layout per frame, and cards off screen aren't drawn until you near them.

## The First 90 Days now starts tomorrow, launch day (Nov 23)

The plan is dated: **day 1 is launch day, Tuesday, November 24, 2026; day 90 is Sunday, February 21, 2027.** The setup weeks are gone (that work is done), so launch is week 1: the site, live payments, booking on Lumevina and the Glow Membership open together, with a text and email to every client, an Instagram post, and the Founding Five. The first Saturday scoreboard is November 28. Every stretch carries its dates (week 2: Dec 1–7, the Founding Five fills; weeks 3–6: Dec 8 – Jan 4, with holiday gift certificates; weeks 7–9: Jan 5–25; weeks 10–13: Jan 26 – Feb 21, win-back, referrals and Valentine's), and so do the talent search, the scoreboard targets and the chart.

The member curve keeps the same weekly pace as before, only three weeks sooner (selling starts on day 1 instead of week 4): 15 members, where Lumevina pays for itself, around week 7 (Jan 11), and the day-90 goal of 20 reached with room. These are the plan's estimates, not results.

## Nov 23, 2026: booking and sign-in get the soft-gradient look
- Signing in now asks one thing at a time (email, then name) on a soft taupe-and-blush background, with a round arrow to continue. Still a one-tap email link, no passwords.
- Booking uses the same look: a serif headline for each step, glass cards and option rows, dark pill buttons with an arrow, and each step fading in as you move between services, the day and your details. How booking works hasn't changed.

## Nov 24, 2026: product names on the homepage shelf
The "On the shelf now" cards on the homepage showed only a photo, price and Add: the name and size were hidden, and the cards had a blank gap. Each card now says what it is (name, two lines at most, and its size).

## Nov 28, 2026: the Checkout screen
A new screen for closing out a guest, `checkout.html` (the dashboard's Check out button opens it once booking runs on the website). Today's guests are listed with what they still owe after their deposit. Tap a guest and everything is already filled in: the services they booked, their deposit taken off, a tip (she'll find her usual one already chosen), and the card on file. Products come from the shelf, counted against the inventory: only what's in stock, never more than is on the shelf, and the stock comes down when the guest is charged. A note appears when something is running low. A tab bar (Dashboard, Checkout, Calendar, Clients, More) keeps the rest of the studio one tap away. Normal checkout is two taps: the guest, then Charge. Gift-certificate redemption at checkout isn't in this screen yet.

## Nov 28, 2026: the Checkout screen gets a cart, promos and a payment screen
- **Cart details with "Add more":** the services and products are one list. Tap a line to change how many, give a discount on each (dollars or percent), or take it off. A visit always keeps at least one service; use a discount if it's on the house.
- **Promos, gift cards & discounts:** a discount on the whole cart, a gift certificate code (it comes off the amount due and the certificate's balance goes down), and Glow Points.
- **Select payment method:** a screen with the amount big at the top: card on file, tap to pay, pay link, cash, other.
- **Tap to pay:** the guest pays on their own phone with Apple Pay or Google Pay. A web page can't read a card tapped on Evelyn's phone (that takes Stripe Terminal's iPhone app); this is the web version: a code or link to share, and the screen closes the visit by itself when the payment arrives. Share, text and copy work now; the scannable QR code needs one small open-source library added (js/qrcode.js), which is waiting on approval.
- Not here yet: sales tax (needs the rate from her accountant; the online shop uses Stripe Tax), splitting a payment between two methods, selling gift cards or memberships at checkout, barcode scanning, custom charges.

## Nov 28, 2026: inventory counted again from her spreadsheet
Her inventory spreadsheet (Lumevina_Spa_Inventory.csv) is now the count: 131 units across 34 products in stock, 21 sold out. 19 counts changed since Nov 20 (for example the 15% L-Mandelic Serum is now out, the Barrier Balance Creamy Cleanser is down to 4, and the Cran-Peptide Cream reads 6; it had been entered as 78). Prices all matched except one. The shop, the dashboard Inventory, the chat assistant's shelf and the checkout screen all read the new counts.
- To confirm with Evelyn: the GlyMed Plus Barrier Repair Cream is $83.20 on her spreadsheet and $104 in the shop. Is $83.20 a sale price, or the new price? The shop still shows $104 until she says.
- To confirm with Evelyn: the second Circadia "Lip Renewing Hydrator" row is 2. The two rows are matched by the order on her list; which variant is which still needs her OK.
- The InvisiClear spot patches had no price on the spreadsheet ($10 in the shop); they're sold out either way.

Later on Nov 28, she answered the open questions from the inventory:
- The two Circadia lip hydrators are named: **Lip Renewing Hydrator - Hibiscus** (4) and **Lip Renewing Hydrator - Naked** (2). They are on the shop now.
- **InvisiClear Hydrocolloid Spot Patches:** 5 on the shelf, at the $10 she confirmed on Nov 11. She also said "my cost $10": if $10 is her cost and not the price, tell Claude the retail price.
- **GlyMed Plus Barrier Repair Cream:** $104 is the retail price (the $83.20 was the old guide price) and her cost is $52. The price stays $104; $52 is saved as her cost for the books' margin.

Nov 28: Evelyn saw the old counts. The cause was in the shop's code, not her list: after any sale or edit a browser saved every product's count, and those saved counts then covered the catalog's newer count. Fixed: a new count now always wins over an older saved one, and a count she types in the dashboard after it still sticks. If a page still shows old numbers, close it and open it again.

## Nov 29, 2026: five product photos
New photos for the GlyMed Mega Cream Cleanser, the Factor Five Eye/Lash Cream, and the Mixi Dew Drop, Hydroxi and Mineral SPF 50 (the Hydroxi photo replaces one with a lavender background). All sit on the same background as the other products. The Mega Cream Cleanser's size and the Eye/Lash Cream's wording are as printed on their labels. A product can now show more than one photo on its page (small pictures to tap); add the extra files and list them under `photos` in js/catalog.js.

## Nov 29, 2026: the services section
The four big featured treatment cards that were dealt one after another as you scroll are gone. "Explore Every Service" took their look: each group (Facials, ProCell Microchanneling, Peels, Acne Bootcamp, Consultations, Waxing) is now a card in the same black, taupe, linen and stone, with the edges of three cards peeking out behind it, a tag, the name, and the corner cut away for "from $" and an Open button. Tap one and its menu unfolds below as before; the button says Close while it's open.

Nov 29: the Factor Five products looked blank. Both are on the shop (Eye/Lash Cream with its photo, Lash/Brow Growth Serum with no photo yet), but the brands added Nov 20 had no label colour, so a product with no photo showed an empty box. Factor Five, KRX, Dermathod and SIV now each have a soft tint. The Lash/Brow Growth Serum still needs a photo from Evelyn.

Nov 29: the Circadia Lip Renewing Hydrator - Hibiscus now shows three photos on its page: the tube, the benefits and the ingredients, as small pictures to tap. They're the brand's own images, so they carry the brand's wording about the product (for example "supporting collagen production"); Evelyn should be happy with that wording before launch. The Naked one has its three photos too (tube, benefits, ingredients). To do the same for any product, add the files to img/products and list them under `photos` in js/catalog.js.

Nov 30: the Factor Five Eye/Lash Cream has a second photo, the ingredients picture, on its page. It is Factor Five's own image, so it carries their wording (for example "supports the appearance of stronger, thicker lashes" and "hypoallergenic, dermatologist tested"); Evelyn should be happy with that wording before launch. The small pictures now sit under the photo, so they never cover its text.

- 2026-11-30: Factor Five Lash/Brow Growth Serum now has its product photo plus the ingredients infographic as a second photo. The infographic carries Factor Five's own wording (e.g. "supports the appearance of stronger, thicker lashes", "prostaglandin-free · hypoallergenic · dermatologist tested"), so Evelyn should approve it before launch.

- 2026-11-30: Added product photos for GlyMed Plus Restoring Fulvic Elixir and Hydrating Lip Balm (both still out of stock).

- 2026-11-30: Booking section trimmed: removed the intro paragraphs, the GlossGenius/new-client notice box and the "New here? Start with" chips. The heading, treatment picker, calendar and times are unchanged.

- 2026-11-30: Home page order is now Shop, Services, Flash openings, Book. New "Flash openings" section for slow weeks: in the dashboard (Settings → Flash openings) Evelyn picks a day, time, treatment and a free add-on; it shows on the website until the time is booked, and the booking sheet and saved booking carry "free <add-on>" so she can give it at the visit. No money comes off the price. Until she saves her own, the site shows two clearly marked samples. For the live site the offers must be saved on the server (see GO-LIVE.md); right now they live in the browser she saves them in. Please confirm the add-ons she wants to offer.

- 2026-11-30: On a product page with several photos you can now swipe the big photo left or right (or use the arrow keys) as well as tap the small pictures.

- 2026-11-30: Gift certificates moved to their own section right after About. The choices are now her three facials (New Clients Start Here $220, Lumevina Custom Facial $200, Ageless Grace Facial $240, each a certificate for that treatment) and one Custom amount button ($25 to $1,000, toward any treatment). The fixed $50/$100/$200/$400 buttons are gone. Flash openings are now just 10% off for the time she picks, with no free add-on.

- 2026-11-30: Dermathod Priming Peel Booster ($50, 3 in stock) is now live with three swipeable photos. The product name on the page is "Dermathod Priming Peel Booster"; the "30 individual pads" and "PHA & LHA peeling pads" lines come from the box and sachet in the photos.

- 2026-11-30: KrX Cica Home Care Masks ($60, 4 in stock) is now live with its photo. "30 sheets · 300 ml essence" is read off the tub label.

- 2026-11-30: Dermathod Med Shield Epidermal Cream ($64, 4 in stock) is now live with its photo. The tube says "Hydration, Skin Defend, Skin Repair, Nutrition"; I did not add any of that wording to the page, so tell me if you want a description line.

- 2026-11-30: New product: Dermathod Revive Triple Action Mask, single mask ($5, 4 in stock), with three swipeable photos (the sachet, the flat mask and a treatment photo). I added no description; the sachet says "Soothing · Skin protective barrier · Brightening" if Evelyn wants to use it.

- 2026-11-30: Product pages now have room for "When to use it" (AM / PM icons), "Skin types + concerns" and expandable "How to use it" and "Ingredients". They fill in only from your own answers to the product cards in your Skin Playbook (Who is it for? / When do they use it? / How to use it), so nothing shows yet because none are answered. Nothing was copied from another store's website. If you want a full ingredient list on a product, send it from the label.

- 2026-11-30: KrX Cica Home Care Masks and Dermathod Revive Triple Action Mask moved to the Masks group on the shelf.

- 2026-11-30: Removed the numbers: the "01 / 02 / 03" before each section heading (website and dashboard) and the numbers in the phone menu.

- 2026-11-30: App sample: the Glow Rewards list now starts with the 100 points for a first booking on the website (it was missing), and the flash opening note says Evelyn holds those times for slower days (100ff).

- 2026-11-30: New "My Lumevina" section on the home page, right after Glow Points: signed out it asks for a name and email and sends the sign-in link (the same one the account button uses); signed in it shows Glow Points, next visit, gift credit and the referral code, with buttons for the full account, booking and sign out. Checked signed in: booking and checkout fill in the name and email, a first booking adds 100 points, the next visit and points update on the page, and the session stays after a reload. On the live site the link is sent by email, so it only works once Supabase sign-in is set up.

- 2026-11-30: App sample, Book tab now matches the website: no photos, the same six service groups as "Explore Every Service" (Facials, ProCell, Peels, Acne Bootcamp, Consultations, Waxing) as tone cards, then each group's treatments as plain rows with her real names, times, deposits and descriptions from the menu. The treatment page has a plain colour band instead of a photo. The build script (build.py) was not rerun here (its image library is broken in this environment), so the same edits were made in both the template and the built page.

- 2026-11-30: Fixed a console error from the animated border on the booking buttons (it tried to measure a button that had just been hidden). No visible change.

- 2026-11-30: Glow Points updated to Evelyn's new summary, everywhere (website, booking, shop checkout, studio checkout, server, app sample, the chat assistant):
  - Profile signup: signed-out visitors see "Create my free profile" with the welcome offer above it; signed-in clients see "See my points".
  - Welcome reward: $10 toward the first $75+ booking or skincare order on the website, once, for new and existing clients with a profile. (Replaces the 100 points for a first booking.)
  - Points: 1 per $1 on full-price treatments and skincare, online or at the studio. 100 points = $5 off. Points earned before today keep their original value (100 = $10) and are spent first. No points on a visit or order that used a reward or promo, or on gift certificates.
  - Referrals: Give $15, get $15. A friend who signs up through the link gets $15 off their first full-price facial booked online; the client gets $15 in points (300) after that visit.
  - Birthday: with a birthday month on the profile, one treat that month: dermaplaning on us with a full-price Custom Returning Facial (the Custom Facial + Dermaplaning at the Custom Facial's $200), or $10 off an online skincare order over $40 before tax and shipping. (Replaces +50 points.)
  - Checkout: one reward or promo per booking or order. A flash opening's 10% off counts as that visit's promo. Clients pick which reward to use; Glow Points on a deposit count as the reward too.
  - Add to Home Screen: shows right after creating a profile or booking (not on return visits any more), and on a phone it sits above the chat button so "Not now" is never covered.
  - Removed because they weren't in the new summary: double points on Wednesdays / Wax Wednesday, and the +25 for rebooking within 5 weeks. Tell me if either should stay.
  - Assumptions to confirm: the member 10% skincare discount and member pricing don't count as a "promo" (members still earn points and can use rewards); the welcome reward counts toward the visit total, not just the deposit.

- 2026-11-30: Removed "How to use it" from the product pages (and its question from the shelf questionnaire). Product pages keep "When to use it", "Skin types + concerns" and, when there is one, the ingredient list.

- 2026-11-30: Evelyn answered 5 products in the Shelf Questions page (the 5%, 11% and 15% L-Mandelic Serums and both Advanced Acne Meds). Their product pages now show "When to use it" (AM / PM) and "Skin types + concerns" (her chips, plus "Pregnancy safe") in her words. Her "how to use" answers are kept in the questionnaire but not shown, since that section was removed. Check: the 5% L-Mandelic Serum answer reads like the acne med one (night only, "not a spot treatment"); worth confirming with her.

- 2026-11-30: 21 of 54 products now answered in Shelf Questions (all of Face Reality through Mineral Matte SPF 28), and on their product pages: when to use it, skin types, and her pro tips. She revised the first five (no more "Pregnancy safe"; pro tips instead). To check with her: the 11% L-Mandelic Serum has no "when" picked, and the HydraCalm Mask says morning and night but her tip says weekly.

- 2026-11-30: FAQ & Policies condensed: one card with thin dividers and shorter rows instead of ten separate boxes (about a third shorter on a phone). Same questions and answers.

- 2026-11-30: FAQ & Policies condensed further: the questions are now short chips a few to a line (What to book, Hours, Deposits, Pay over time, Shipping & returns, Cancelling, Late & refunds, Before & after, Location, Products & gifts). Tap one and its answer opens in a card below; tap again to close. About 166 px tall on a phone when closed, down from about 1,450. Same answers.

- 2026-11-30: Shelf Questions complete: all 54 products answered, and every product page now shows her "When to use it", skin types and pro tip. I fixed four small typos in her notes (Cell Protection Balm, Med Shield, Hydroxi, Firming Eye Cream). The Cell Protection Balm note was cut off at 200 characters by the form (now 500), so it ends at "microchanneling."; she may want to finish it. Still to check: the 11% L-Mandelic Serum has no "when", and the HydraCalm Mask says morning and night while her tip says weekly.

- 2026-11-30: Evelyn's answers on the rewards questions:
  - Double points on Wednesdays and the +25 rebooking bonus: neither (already removed).
  - Members earn points and can use rewards, but nothing combines at checkout. The member discounts (15% off the rest of a visit, 10% off skincare) now count as that checkout's one discount: members pick either the member discount or a reward (or Glow Points), never both. A banked membership facial is still just covered (it's paid for through the dues), and members' free shipping stays.
  - Welcome reward: she asked "What welcome reward?" It's the $10 toward a first $75+ booking or skincare order with a free profile, from the rewards summary she sent. Waiting on whether she wants to keep it.

- 2026-11-30: Every product page now has a "Description" (a short paragraph and 3-4 points), in the style of the example shop page Ruben sent. They are written only from each product's own label and packaging, its name and size, and Evelyn's Shelf Questions answers; nothing was copied from another shop and no claims were added beyond the labels. They live in knowledge/product-descriptions.json. Please have Evelyn read them before launch.
- 2026-11-30: 17 Face Reality products now use Face Reality's own descriptions from facerealityskincare.com, shortened but kept accurate (both cleansers and the travel size, Barrier Care Gel Cream, Brilliant Defense SPF 50, Clear Skin Balance (with the FDA supplement note), GlowTone, HydraRemedy, both Moisture Balance Toners, PowerMineral SPF 50, Daily SPF 30, HydraCalm Mask, Sulfur Spot Treatment, Cran-Peptide Cream, Omni Clear Mist, invisiClear). The other 13 (the four L-Mandelic Serums, both Advanced Acne Meds, Antioxidant Peptide Eye Gel, HydraBalance Gel, Mineral Matte SPF 28, L-Mandelic Face and Body Wash, Retinal B3, Retinol Peptide, Soothing Radiance Toner) were done the same way afterwards, so all 30 Face Reality products now use the official text.
- 2026-11-30: New captions from Ruben for the two masks: KrX Cica Home Care Masks ("Cica Hydrating Sheet Masks · 30 single-use masks") and Dermathod Revive Triple Action Mask ("Revive Triple Action Mask · Face & Neck"), each with the same pro tip about using one between facials when on actives. The first line shows in bold above the description; the points under it were rewritten to match.
- 2026-11-30: New product: Face Reality Clear Skin Restore (zinc + probiotic, 60 capsules), $36, 0 in stock (shows as sold out until a count comes in), with its photo and Ruben's caption, pro tip and the FDA supplement line. Clear Skin Balance got the same style of caption ("Clear Skin Balance · Omega-3 + Antioxidant Supplement"), pro tip and FDA line. The FDA line now shows in small type under each supplement's description.

## Nov 30 2026: deposits, forms and the 24-hour policy (from Ruben)
- **Deposits per service** (dashboard → Settings → Deposits): every service, grouped like the menu. Tick "Deposit" and type the amount; untick for none. It saves as you go and the website charges the new amount from then on. "Menu amount" puts back the deposit from her GlossGenius menu.
- **Forms** (dashboard → Settings → Forms): start intake questions, a waiver or a consent form; write the wording, add questions (short answer, paragraph, yes/no, one choice, several choices, tick to agree, date; each can be required), choose "Ask for a signature" (typed name and a drawn signature), and tick the services it goes with. After booking one of those services, the client sees "Fill in your forms" on the confirmation screen (and in the Cancel or move window from their email until it's done). What they filled in and signed shows under "Filled in by clients". The long pre-visit intake form is still there as before.
- **24-hour policy**: cancelling or rescheduling less than 24 hours before the appointment charges 50% of the service price to the card on file, automatically. A deposit already paid is kept and counts toward the 50% (so a $200 facial with a $40 deposit charges $60 more). Before a client confirms a late cancel or move, a warning shows the exact dollar amount. Rescheduling inside 24 hours is now possible online (once), with that charge; before, it wasn't allowed online. The $43 fee is gone everywhere: the policies, the sign-off box, Stripe's page, the emails, the chat and the dashboard.
- **Kept as before (please confirm):** Saturday appointments still can't be moved online, and cancelling one still counts as late. A no-show stays 50% of the service. Up to 24 hours ahead, the deposit still carries over to a new date that month.

## Nov 30 2026: drop shipping, pickup or shipping, and online orders (from Ruben)
- **No more "Out of stock" for drop-ship brands.** Face Reality, GlyMed Plus and Kin Aesthetics are on drop shipping: when the shelf is empty, the product still sells and shows "Ships to you"; the supplier ships it. Clients never see a count ("Only 2 left" is gone). Only a product that's off the shelf *and* not drop shipped still shows "Request this product". (Kin Aesthetics isn't in the shop's catalog yet; its switch is ready for when it is.)
- **Dashboard → Inventory:** update counts with − / + as before. New: a "Drop shipping by brand" row of switches, and a Drop ship column per product (Brand / On / Off). Sales from the shelf (online pickup or ship-from-spa, and Sell) come off the count automatically; drop-shipped orders don't touch it. **Stock alerts** (low at 3, and sold out) show at the top of Inventory, for her only; live, they also arrive as a notification.
- **What clients choose:** on the shelf → both "Free pickup at Lumevina Aesthetics Spa" and "Direct shipping to your doorstep — $6". Not on the shelf but drop shipped → shipping only (pickup is greyed out with the reason). Shipping is now **$6** (was $8), still free for members. The full mailing address is collected for shipping; signed-in clients can tick "Save this address to my profile" (live, Stripe keeps it and fills it in next time).
- **Dashboard → Online orders** (Shelf & shipping): every order sorted into **In-spa pickup**, **Ship from the spa** and **Drop ship** (an order with both shows in both, each line marked, with the supplier's brand). Move each along: Ready for pickup → Picked up; Packed → Shipped (tracking) → Delivered; Ordered from supplier → Shipped (the supplier's tracking) → Delivered. The client is emailed at Ready, Shipped (with the tracking link) and Delivered, and Ask Lumevina tells them where their order is.
- **To decide:** a product partly on the shelf (say 1 here, 2 ordered) ships entirely from the supplier, so Evelyn orders it once; tell me if she'd rather split it.

## Nov 30 2026: booking refinements (from Ruben)
- **"Book an appointment"** replaces "Book a facial" everywhere (menu, hero, footer, booking heading).
- **The booking area, in order:** a short welcome with two shortcuts (**Returning clients — Book now** goes straight to the calendar; **New clients — Start here** picks New Clients Start Here), "Explore all treatments" (the full menu with descriptions and prices), **This Week's Openings** (only while switched on and an opening is free), then the calendar ("Reserve your appointment").
- **This Week's Openings** (dashboard → Settings): a switch for the section, a switch for a small homepage banner ("A few appointments are available this week. View exclusive openings →"), and each opening with a day, a time, the treatments it's for, an incentive (percent off, dollars off, a complimentary add-on in her words, a special price, or none) and who it's for (new, returning or both). Booking that time, from its card or the calendar, applies the incentive by itself; an opening disappears once booked or past; existing appointments can't be moved into one. The old automatic "⚡ starred time, 10% off" on every day is gone: openings are only the ones she adds.
- **The calendar:** New client / Returning client first, then the treatment and **Enhance your treatment** (the dermaplaning upgrade where a treatment has one, and the waxing add-ons), before the days and times show, so availability covers the whole appointment plus her cleaning time. Hours, breaks, days off, holidays and blocked times are still set in Your calendar; the waitlist is still offered on a full day.
- **Checkout:** the summary lists the treatment, add-ons, appointment length, any opening's perk, total, deposit and balance; her **forms for that treatment are filled in at the sign-off step**, before the deposit (and saved with the booking); the cancellation policy box and consent stay there. Returning clients who pick "Returning client" and aren't signed in see "Sign in to My Lumevina" so their details fill in.
- An appointment is only confirmed once every step and the deposit (or card on file) are done, as before.

## Nov 30 2026: reviews with a thank-you (from Ruben)
- **Google:** asked for, never rewarded. Google's rules don't allow a discount for a review (reviews can be removed and the profile penalised), and the site can't tell who wrote a Google review. The after-visit email still links to her Google page ("Review us on Google"), with no reward.
- **Website reviews** (a new "In our clients' words" section, and the after-visit email's "write one here" link): only verified clients (a past visit or a paid order under that email; live, proven by their sign-in or their booking's link). Every honest review, **any rating**, gets a one-time **10% off their next visit or skincare order**, and the review shows "Received 10% off a future visit or order for leaving a review". The 10% is picked at checkout ("Review thank-you") and is that purchase's one reward, like the others.
- **Dashboard → Clients → Reviews:** every review with its rating and what it was for. Reply (shown under it), or hide one only for spam, abuse or private details. A fair low review can't be hidden for its rating: with a reward attached, that would break the rules on incentivised reviews and the trust the section is for.
- No third incentive, as Ruben chose.
- Fixed on the way: the "time for your next facial" email still promised 25 extra Glow Points for rebooking within a week, which Evelyn retired. That line is gone.

## Nov 30 2026: Glow and Glow Premium (from Ruben)
- **Two plans:** Glow, $175/month (save $25 a visit on the $200 facial): the Lumevina Custom Facial or the Monthly Acne Treatment, plus 15% off eligible add-ons and other services the same visit (ProCell excluded). **Glow Premium**, $240/month (save $50 on $290), replaces Ageless: a fully customized 90-minute facial, sheet mask and LED included, with the upgrades Evelyn chooses (dermaplaning, a tightening or CO₂ oxygen mask, a hydro facial or a custom peel) at no extra cost, and a **welcome gift**: one skincare product she hand-picks, given at the first Premium facial.
- **Shared perks** (shown once under both cards): 10% off the shelf with free shipping on skincare orders, no booking deposits for eligible appointments, a seasonal home routine, and her personal reply within 24 hours. Under it, the ProCell note exactly as written.
- **The "Founding rate" line is gone:** each card now shows "Save $X per visit · $Y when booked individually". The founding rate itself and the Founding Five kit are retired (no new ones; members who had them keep them).
- **New service: Glow Premium Facial** (90 min, $290, no deposit) in the Facials menu, since the plan's facial needs to be bookable and Ruben's copy prices it "when booked individually". Premium members' monthly facial covers it (or a Custom Facial / Monthly Acne Treatment if they prefer). **Please confirm Evelyn wants it on the public menu at $290.**
- **ProCell, everywhere:** never covered by a facial credit (monthly, banked or gifted), no member discount on it, and members pay its usual deposit even when it's booked with their member facial. The server applies the same rules.
- **Welcome gift:** set up when someone joins Glow Premium; in the dashboard's Members list it shows "Welcome gift to give · mark given" until she hands it over (she can note which product).
- **To check:** Glow Premium's card doesn't list the 15% off add-ons (its upgrades are included), so the 15% now applies to Glow members only, as the copy reads. Say if Premium should keep it too. Premium's shelf discount is 10% (Ageless had 15%), as in the shared perks.
- The plan's internal id stays "ageless" so existing members, Stripe subscriptions and the database keep working; clients only ever see "Glow Premium".

- Correction (Ruben): the Glow Premium Facial is normally **$310**, not $290, so Glow Premium saves **$70** a visit. Updated on the card, the menu, the gift certificates, the chat and the server. (The Glow Premium Facial is also now giftable as a certificate, like the other facials on the gift list.)

## Nov 30 2026: membership perks, tiered (Ruben asked for my best judgment)
- **Skincare:** Glow 10% off, Glow Premium **15% off** (back to the old Ageless rate). Free shipping on skincare orders for both.
- **15% off add-ons and other services** booked the same visit now applies to **both** plans again (ProCell excluded). It moved into the shared perks.
- **(Removed Dec 1, see the next section.) Early access (new):** a new opening in This Week's Openings goes to members only for its first **24 hours** ("Members first" box in the dashboard, on by default; untick it for an opening that should go out to everyone at once). Extra days stay members-only until the Friday before, as before. The server applies the same rule.
- **Kept for both:** no booking deposits, the seasonal home routine, and her personal reply within 24 hours.
- Glow Premium's extras on top: the 90-minute facial with its upgrades included, the welcome gift and the higher skincare discount.

## Dec 1 2026: security pass (Ruben asked how safe the site is)
- **Sign-off wording:** every place a client reads the cancellation rule now says the same thing: 24 hours, 50% of the service, the deposit counts toward it, Saturdays charged the same. The deposit step still said "a cancellation / rescheduling fee (see policies)" with a typo; it now says what the charge is. Each booking also saves which policy the client agreed to.
- **Your dashboard's door:** it has a real sign-in now (next section) in place of the shared key.
- **Wrong keys are now stopped:** after 10 wrong keys from one connection, that connection waits 15 minutes.
- **Client names are shown safely:** a client who types code into their name or a form answer now sees it as plain text on your dashboard. (Before, it could run.) This was found by testing with poisoned names, not by chance.
- **The calendar link** must be 24+ characters or it stays shut, and a client's name can no longer add lines to the feed.
- **Two forgotten database tables** that anyone with the site's public key could have read are now closed.
- **Not covered yet:** an outside security test. This pass was a careful read of the code plus tests I wrote; a hired tester, run before launch, would find what we can't.

## Dec 1 2026: the pandemic checkbox is gone (Ruben decided)
- The booking sign-off no longer asks clients to confirm "no COVID-19 symptoms… consent to service during the pandemic… won't hold Lumevina liable". It is just the treatment and policies agreement plus the typed signature.
- The same liability waiver was repeated in the pre-visit form; it is gone there too.
- **Still there, on purpose:** the pre-visit form's health-screening tick ("no symptoms, not diagnosed in the last 30 days, no known contact"). That one is a health question, not a waiver, and Ruben didn't ask for it to go. Say the word and it can be removed or reworded as a general "if you're unwell, please reschedule" note.
- Old forms that already hold the answers keep them; the dashboard just doesn't list those two ticks.

## Dec 1 2026: Evelyn's sign-in (Ruben said yes)
- **What it is:** the dashboard (and the checkout screen) now has a real sign-in instead of the shared key. She types her email, gets a 6-digit code by email, then types the 6-digit code from an authenticator app on her phone (the iPhone's Passwords app works). The first time only, she sets up the authenticator by scanning a square, or by pasting a setup key if she is setting it up on the same phone.
- **Why two codes:** someone who gets into her email still can't open Studio without her phone. And a phone that is lost or stolen can be cut off: Settings → Lumevina Studio → **Sign out my other devices**.
- **Her phone stays signed in**, so it isn't a chore every morning. It asks again on a new phone, after she signs out, or when she ends that session from another device.
- **Only the studio's own emails get in.** A client who signs in on the website is a different thing and gets nothing from Studio. Ruben keeps the list in Supabase.
- **Save the setup key** that shows during setup in a password manager. It is how she gets back in after losing her phone (the fix if it's lost is in GO-LIVE.md).
- **Why not Face ID passkeys on their own:** they resist fake login pages better, but Supabase still calls its passkeys beta ("the API may change"), so this uses the steady authenticator-code route. Face ID still unlocks her phone, and the Passwords app can fill the code in for her. Passkeys can be added once they leave beta.
- **A hole I checked for:** Supabase's documentation doesn't say whether someone who has only got past the email code (say, because they reached her inbox) can add an authenticator of their own and so pass the second step. I didn't rely on it. The server counts the account's verified authenticators and, if there is ever more than one, Studio shuts for everyone until Ruben removes the extra (her screen says "Studio is locked"). It can't be tested without the real Supabase, so it's on the go-live checklist.
- **Not built:** a list of her signed-in devices (there is only "sign out my other devices"), and a time limit on how long a phone stays signed in (Supabase's Pro plan can do that).
- **The morning email and reminders** run on a secret of their own, since nobody can sign in for them.
- **Tested** against a pretend Supabase in a real browser (wrong codes, first-time setup, the daily two codes, expired and ended sessions, signing out, the preview and the old key mode) and against the server's rules (owners only, second step required, the old key refused). It has **not** run against the real Supabase yet, so the first sign-in is done together at go-live (GO-LIVE.md).

## Dec 1 2026: membership copy, Glow Premium $260, no early access (from Ruben)
- **The membership page now reads exactly as Ruben wrote it.** Glow stays **$175/month** (save $25 a visit, regularly $200); Glow Premium is now **$260/month** (save $50 a visit, regularly $310). The price changes everywhere it appears: the card, the join window, the "Save $X per visit · Regularly $Y" line, Stripe's checkout for new members, the chat's answers, the dashboard's sample members.
- **Each card lists only what is its own.** Glow: 10% off skincare + free shipping. Glow Premium: 15% off skincare + free shipping, and the surprise skincare gift she hand-picks for the first Premium facial.
- **What both include is written once, under the two cards** ("Both memberships include"): 15% off eligible add-ons and additional services booked the same visit; deposit-free booking for eligible appointments with a card on file; the seasonal home routine; priority support with her own reply within 24 hours. Easier to read on a phone than the same list twice.
- **Excluded from both: ProCell Microchanneling and medium-depth peels** (the Corrective Peel and its dermaplaning option). In practice: no facial credit, no member discount, no deposit waiver; they are booked at the regular price with their usual deposit, even in the same visit as a member facial. The server and the website apply the same rule.
- **Early access is gone from both plans.** This Week's Openings are visible and bookable by everyone the moment she posts them; the "Members first" box in Settings → This week's openings is gone.
- **Extra Mondays are a different thing and I left them alone:** they are days opened to clear members' banked facials, members first until the Friday before. It isn't listed as a plan perk. **Question for Ruben:** should those open to everyone too?
- **Fixed on the way:** the chat's built-in knowledge still described the old $185 / $235 plans and a founding offer (the fallback answers were already right, the server's knowledge text wasn't). It now matches the page.

## Dec 1 2026: add-on discount for Glow only, Premium wording, My Profile, the chat for questions, one ProCell option (from Ruben)
- **The 15% off eligible add-ons and additional services booked the same visit is for Glow only.** It moved off the shared box onto the **Glow card**, as that line was written (it includes "and additional services"; Ruben's message quoted it without those words, so say if it should be add-ons only). The shared box now has three lines, and the exclusions line stays under both plans.
- **Correction to the Nov 30 note above:** it said the 15% already applied to Glow members only. It didn't: the plan data gave Glow Premium 15% too, so a Premium member's checkout would have taken 15% off the rest of the visit. Now `extras` is 0.15 for Glow and 0 for Glow Premium in both `js/membership.js` and `server/functions/_shared/membership.ts`, the booking sheet only says "everything else this visit is 15% off" to members who get it, and a test (`server/scripts/test-membership-extras.mjs`) prices a Glow visit and a Premium visit against the real server code. **Redeploy** `book`, `studio-book` and `membership` for the server half.
- **Glow Premium's description is now:** "One 90-minute custom facial every month with LED therapy, a hydrating sheet mask, and up to 3 upgrades included. Evelyn selects the upgrades at each visit based on what your skin needs and can tolerate that day. Options include dermaplaning, a tightening or CO₂ mask, a hydro facial, or a customized peel." The Glow Premium Facial on the booking menu, the chat's answers, the sample app and the chat's knowledge say the same, including that Glow Premium has no add-on discount (its upgrades are in the facial). **Evelyn to confirm "up to 3"** is how she wants it counted.
- **"My Lumevina" is now "My Profile"** everywhere clients see it: the menu, the page section, the window, the sign-in links, the chat, the emails and error messages, and the dashboard's notes about it. Older entries in this file still say "My Lumevina". The Skin School routine that clients copy still starts "My Lumevina routine": that is the routine's title, not the account.
- **Questions go to the chat.** The Contact section's form is gone. It has a card for the chat instead (a button and four starter questions). The product "Ask Evelyn" button, "Request it" on a sold-out product, the menu's "Ask" buttons (Virtual Consultation, after-hours) and the FAQ's "ask first" all open the chat now. The chat passes anything for Evelyn to her with the client's name and email, and it lands in Client questions as before. A finished Virtual Consultation or after-hours request always goes to Evelyn. The chat's knowledge no longer sends people to "the contact form"; that includes her own reply-time answer, where only those words changed (`knowledge/visits.md`).
- **Custom ProCell for Acne Scars: the $550 option is off** (the one with take-home masks and a recovery kit). The $450 treatment is now one service with its own row instead of a heading with a single option. Its internal id keeps the "-1" so anything saved against it still lines up; the old second id is on the retired list so older bookings still show their name. The take-home masks and recovery kit still come with the 4-treatment Signature package.
- **`scripts/build-services.mjs` re-run no longer piles up copies** of the gift-card end marker or blank lines in `index.html`; it changes nothing when nothing changed.
- **Known, not new:** `server/scripts/test-booking-policy.mjs` still tests the old $43 fee and 48-hour rule and fails 7 checks (the same on the last commit). The live code follows the 24-hour / 50% policy; the test needs rewriting to match.
- **No tips at her checkout (Ruben asked).** The Tip section is gone from the Check out page (the pills, the custom amount and the Tip line in the summary), and the same from the dashboard's Appointments checkout and the New sale panel. Amount due is the total, and the button says exactly that. The server still accepts a tip if one is ever sent, and a tip already recorded on an old visit still counts in what that visit shows as paid, so nothing in the books changes.
- **The chat is the only way in on the page (Ruben asked).** The Contact section's email, Instagram and studio lines are gone, and so are the footer's email icon and the "email" and "DM" instructions elsewhere: the shop and booking fallbacks shown while they load, the FAQ's damaged-order line ("send a photo in the chat") and "change it again, ask the chat", and the two booking messages that said "DM us". The chat's own contact answer says the same. **Kept on purpose:** the footer's Instagram and Facebook profile icons, the privacy page's contact email (a privacy policy needs one), and the emails the server sends clients. If the site's scripts ever fail to load, a visitor has no route to Evelyn on the page, so keep an eye on that after launch.

## Dec 1 2026: Studio is an app on her phone (Ruben asked for a GlossGenius-style layout, made smoother)
- **What she sees on her phone** (or when Studio is opened from her Home Screen, or with `?app=1` on any screen): a bar at the bottom with **Home, Checkout, Calendar, Clients, Features**, and one screen for each job instead of one long page. Home is her priorities for the day, in order, with four quick actions (Check out, New sale, Book a client, Questions). Calendar is the appointments. Clients is every client, with search, check out and a new sale. **Checkout** opens her checkout page, which has the same bar at its bottom, so it feels like one app.
- **Features** is a grid of every other tool, in coloured groups (Clients & chat, Shelf & orders, Money, Grow, Studio), the way her GlossGenius Features screen is laid out. It has a search box (it knows the words she'd use: "ship" finds Shipping, "profit" finds Bookkeeping), a count on a tool when something is waiting (questions to answer, orders to pack), and a **pencil** to pin the ones she uses most to the top (kept on that phone). A tool opens as a screen of its own with a back arrow; the browser's Back and the phone's swipe-back both work, and each screen remembers how far she had scrolled.
- **Nothing was rebuilt.** The cards and their scripts are the ones she already had; `js/studio-app.js` only decides which card shows on which screen and draws the bar, the top bar and the grid, and `css/studio-app.css` is the look (cream, the same fonts as the site). To go back to the long page for good, remove the stylesheet and script lines for those two files, and the small script at the top of the `<head>`, from `dashboard.html`.
- **Computers are unchanged.** The long page stays on a wide screen. `?app=0` gives a phone the long page; `?app=1` gives the app on a wide screen (handy for showing it on a laptop).
- **Old links still work.** Her notification taps, morning email links and the Today card's links use `#today`, `#questions`, `#shelf`, `#books` and so on; each opens the right screen (the new addresses are `#/home`, `#/calendar`, `#/clients`, `#/features`, `#/tool/<name>`).
- **Home Screen icon:** a cream tile with the Lumevina mark, named **Studio** (`img/studio-icon-*.png`, `studio.webmanifest`; `PLAYWRIGHT_DIR=/opt/node22/lib node scripts/build-studio-icons.mjs` redraws them). The manifest is cream too (so the phone's top bar and the launch screen match the app instead of flashing black), the notifications show the same icon, and on Android a long-press on the icon offers Check out, Calendar and Clients (iPhone ignores those). Pages, styles and scripts load network-first in `sw.js`, so a change to the app shows the next time she opens it; nothing to clear.
- **Fixed on the way:** seven of the dashboard's pills had dark text on a dark background (the member tag, "Send reply" and similar). They're white now.
- **Tested** in a phone-sized browser: `node scripts/app-tests/studio-app.js` (54 checks: the five tabs, every tool's screen, search, pins, back and forward, old links, the computer layout and both switches, and the Checkout page's bar) and the sign-in test, which now opens the Account screen first (32 checks). **Not tested on a real iPhone or as an installed Home Screen app**, only in a browser pretending to be a phone, and the sign-in has only run against a pretend Supabase. Have Evelyn open it once on her own phone before it matters.

## Dec 1 2026: the Facials section, as Evelyn wrote it; Ageless Grace is gone; Request a Time (from Ruben)
- **The Facials menu now reads as Evelyn's copy.** *New Clients Start Here*: Consultation + Custom Facial **$220, 60 min**; Consultation + Custom Facial with Dermaplaning **from $250, 70 min** (it was $260 and 80 minutes). *Lumevina Custom Facial*: Custom Facial **$200, 60 min**; Custom Facial with Dermaplaning **from $230, 60 min**. *Glow Premium Facial*: **$310, 90 min**, with her three paragraphs (up to three enhancements at no extra charge; the options list, now including a tightening peptide mask and an Exosome Lux sheet mask; "Included once a month with the Glow Premium membership"). The menu shows her wording in each line and in the pop-up. Prices read "from $250" like every other menu price, not "From".
- **Two small fixes to her copy, so say if you want them back:** "Celluma LED therapy. and cooling cryo globes" is "…therapy, and cooling…" (the period was a typo), and "Celluma LED Therapy" in the Custom Facial is "therapy" in lower case like the other two.
- **The Glow Premium Facial is laid out like the other two:** its name and her text, then one bookable line ($310, 90 min, Book). Its tag is "Included with Glow Premium". Its id is unchanged, so the membership, booking and the server price list point at it as before.
- **The Ageless Grace Facial is off, all three options** (the facial, with dermaplaning, with dermaplaning and a peel). It's off the menu, the booking list, the gift certificate choices (a gift can now be New Clients Start Here, the Custom Facial or the Glow Premium Facial), the chat (asked about it, the chat says it's off her menu and points at the Glow Premium Facial's tightening peptide mask and her Custom Facial), the Skin Playbook (no questions about it any more), two Skin School lesson notes, the sample guests, gift certificates and question in Studio, and the client-app sample. Its three ids are on the retired list in `scripts/build-services.mjs` ($240, $280, $310), so a booking or certificate made earlier still shows its name and price. Her answered playbook page for it (`knowledge/treatments/explained/explain-ageless-grace.md`) and its photo are deleted; both are still in git history. One line in her acne answer ("Ageless grace", the last in her list of what to book) went with it.
- **"Acne Bootcamp" in New Clients Start Here is a link** to the first-visit booking: *New Client Consultation + Treatment* ($220, 80 min, $50 deposit). It works in the menu line and in the pop-up. While booking runs on GlossGenius it opens her GlossGenius page, which can't be sent to one service.
- **After-Hours Appointment, +$50, with a Request a Time button** (it was the After-Hours Add-On with an Ask button that opened the chat). The button opens a short form: **preferred date, preferred time, service** (every treatment on the menu, plus "Not sure yet"). A client who isn't signed in also gives a name and an email, because she can't answer without one; a signed-in client isn't asked. The same form opens from the pop-up, the FAQ's hours answer ("request a time"), the line under the Book calendar (with the treatment picked there already chosen) and the chat's hours answer (a "Request a time" button).
- **Where a request goes:** it is saved like a question from the chat, so it shows in Studio → Questions as a request, with a drafted reply for her to edit, and she gets the usual alert ("After-hours request from Dana"). Her answer goes back by email (within two days; a member's within one, as for any question). The client sees "Request sent. Nothing is booked or charged yet." Evelyn then books or declines; the +$50 is still added by her at checkout.
- **Question for Ruben:** the membership card still lists the enhancements as "dermaplaning, a tightening or CO₂ mask, a hydro facial, or a customized peel", which is not quite her new list (peptide mask, light peel, hydro-facial, CO₂ mask, Exosome Lux sheet mask). Want the card to say the same as the Facials section?
- **Fixed on the way:** the chat's built-in booking facts still said after-hours requests go "through the Contact form" (the form went on Dec 1); they now describe Request a Time. The Skin School page said "Glow and Ageless members" (the plan has been Glow Premium since Nov 30): fixed in its page and its two lines.
- **Tested:** the server's price list with `node --import ./server/scripts/test-policy/register.mjs server/scripts/test-facials-catalog.mjs` (9 checks: the new lines, the three retired ids, the referral and gift lists), and in a phone-sized browser `node scripts/app-tests/facials.js` (53 checks: the menu rows, her copy, no Ageless Grace anywhere, the Acne Bootcamp link in the menu and pop-up, the form's every message, a request saved and then seen in Studio, the FAQ, Book and chat entry points). Not run against the live server: the request's alert title is a one-line change in the `ask` function that has only been checked for syntax.

## Dec 1 2026: shipping is "calculated at checkout" in everything a client reads (from Ruben)
- **No flat price in the copy any more.** The product pop-up now says "Free pickup at Lumevina Aesthetics Spa, or direct shipping to your doorstep. Shipping is calculated at checkout." (a product the supplier ships: "Direct shipping to your doorstep, sent straight from the supplier. Shipping is calculated at checkout."). The same wording is in the line under "Shop all products" (two short lines on a phone, one on a computer), the Shipping FAQ, the "Order from the shelf anytime" line, the chat's shelf answer and what the chat knows, the restock email ("Put them back in my bag"), the client-app sample, the shipping kit's first line, the pickup ad (both sizes, regenerated) and the campaign notes. Several of those still said $8, the old fee, while the cart charged $6.
- **Not changed, on purpose: the cart and checkout still charge a flat $6, free for Glow members** (`SHIP_FEE` in `js/cart.js`, `SHIP_CENTS = 600` in `create-checkout`), and they show it ("$6 · free for members"). So the new wording is true today (it is worked out at checkout, as a flat rate) and stays true when the rate differs by order or address. **What isn't built is a rate that really depends on the items or the address.** Her own `SHIPPING.md` has the postage: $6.93 to $8.40 for a mailer, up to $14.36 across the country for a small box, and the cart's books use $9 a box; so a flat $6 is below cost on most orders. Ways to build it: tiers by order size, zones by ZIP (LA area, the rest of California, the rest of the US), or live USPS rates through a shipping service. It needs her numbers and a choice from her; say the word and I'll build it.
- **The machine-readable copy lost its shipping price too.** The page's structured data (for Google) and the Google product feed (`feed/google.xml`) said "$8, free from $75", which was never the rule. Both now carry no shipping price. Merchant Center will want shipping set in its own settings (Shipping and returns) to match the website. The feed file was only stripped of those lines, not regenerated (a rebuild would have pulled in 12 newer products and different stock counts).
- **Left alone:** `SHIPPING.md` and the shipping kit's cost tables (what postage costs, and "the $8 fee about breaks even": her cost analysis; the fee is $6 now, so that sentence needs her call), `docs/launch-questions.html` (the old questionnaire) and the older notes in this file.
- **Tested:** `node scripts/app-tests/shipping-copy.js` (22 checks: every product's pop-up, the shop line, the FAQ, the chat, the structured data, and that the cart and server still say $6).

## Dec 1 2026: every facial takes a $50 deposit from non-members (from Ruben)
- **The amount: $50 on every facial** (New Clients Start Here and its dermaplaning option, the Custom Facial and its dermaplaning option, the Glow Premium Facial). It was the one question left on her Nov 11 launch page ("deposits for facials, peels, ProCell online? Yes, amount to follow"); Ruben picked $50, the same as her acne first-visit deposit. **Peels, ProCell and the After-Hours fee have none.**
- **Mandatory for non-members, none for members.** A client who isn't a Glow member (or hasn't signed in) pays the $50 by card on Stripe's page to book; it holds the time, goes toward the total, and with 24 hours' notice moves to a new date in the same month (the rules she already has; a late cancellation keeps it and counts it toward the 50%). A signed-in member books with no deposit, and the card on file holds the time. That rule was already built (`js/booking.js`, `_shared/bookings.ts`); the facials just had a $0 deposit before.
- **Where clients see it:** "$50 deposit" under each facial on the menu, "$50 deposit when you book" in the pop-up, "$50.00 deposit required" in the booking window, the Deposits FAQ ("every facial takes a $50 deposit", and, on the website that books here, "Glow members book facials with no deposit"), the chat's deposit answer and what the chat knows, and the client-app sample.
- **Still hers to change:** Studio → Features → Deposits can set any facial to another amount (say $30 for returning clients) or $0; it overrides the menu's $50.
- **Needs Evelyn: GlossGenius.** Clients still book on GlossGenius today, and the site can't set a deposit there. **She has to add the same $50 deposit to those facials in GlossGenius**, or the menu will say $50 while GlossGenius asks for nothing. The site's own booking (when it turns on) charges it by itself.
- **Tested:** `server/scripts/test-facials-catalog.mjs` (18 checks, 9 of them new: a guest and a signed-in non-member owe $50 on every facial, a Glow and a Glow Premium member owe none, a $0 visit asks nothing, her dashboard amount overrides, a facial plus an acne treatment adds $50 and $30) and `scripts/app-tests/facials.js` (63 checks, 10 new: the menu lines, the FAQ with and without the member line, the booking window's cards, the pop-up, the chat).

## Dec 1 2026: the phone booking page is simpler: the two buttons first, Services & Pricing as rows (from Ruben)
- **The top of the booking area** now reads: **Book an appointment**, then her line *Custom Facials, Advanced Facials, Acne Program & Waxing*, then two buttons of the same width (one under the other on a phone, side by side on a computer): **Book your next visit** (filled, for quick rebooking) and **Book your first visit** (outlined), then a link, **View services & pricing ↓**. The small heading above it, the old tagline ("Your glow, on your schedule"), the sentence about booking through GlossGenius and the old button labels are gone, and the space above the buttons is tighter: on a 390-pixel phone (and a 360 × 640 one) both buttons and the link are on the first screen of the section. The hero's *Book an appointment* button, and "Not sure what's right for you? Book an appointment", land here, on the buttons.
- **Book your next visit** goes straight to her GlossGenius page while booking runs there (one tap, no stop in between). When booking runs on the website it goes to the calendar with *Returning client* already chosen (and the nudge to sign in to My Profile so the details fill themselves).
- **Book your first visit opens a short list of what a new client can book,** each line with its time, deposit and price and its own Book button: **New Clients Start Here** (Consultation + Custom Facial $220, 60 min; with Dermaplaning from $250, 70 min; $50 deposit), **Acne Bootcamp** (New Client Consultation + Treatment $220, 80 min, $50 deposit; "If acne is your main concern, start here.") and the **In-Person Consultation** ($75, 45 min, $30 deposit; "Great if you'd like to begin with products first and start treatments later, when you're ready."). These are the three services made for a first visit (her tags "New clients" and "Start here for acne", and the consultation for anyone not sure where to start). **While booking runs on GlossGenius** the list says "Booking opens on GlossGenius. Choose the service with the same name." because GlossGenius can't be sent to one service, and every Book opens her page. **On the website** a Book opens that service's booking window. The menu's *New here? Start here* opens the same list. To change which services are in it or their order, set `first: 1`, `2`, `3` in `js/services.js` (and `firstNote`, or `firstName` for the heading, for the line under it).
- **"Explore Every Service" is now Services & Pricing** (the page, the iPhone app sample, these notes). On a phone the six groups are plain full-width rows (name, how many services, "from $…", a chevron) instead of stacked cards. Tapping a row opens its services right under it, one group open at a time, and the row comes up just under the header so the services are on screen. A computer is unchanged: the cards, with the menu opening below them.
- **Every service shows its price, its time and what's due upfront beside it**, for example *Custom Facial · 60 min · $50 deposit … $200 [Book]*. The deposit now sits on each bookable line, not on the heading above it (a facial with two options shows its $50 on both); services with no deposit (peels, ProCell) show only the time. On a phone the dotted line between a name and its price is gone so names have room, and a long description shows two lines (the whole text is a tap away in the pop-up); the sentence with the Acne Bootcamp link is never cut off.
- **Distractions cleared.** The line "Need help choosing products? Ask Lumevina →" at the end of the shop is gone (the chat icon, bottom corner, stays and is the way to ask). **The floating "← Everything Lumevina" tab is not part of her site:** it is the preview hub's way back, and on a phone it sat over the service rows. In the hub's copy of the site, at phone width, it is now the last line of the menu ("← Everything Lumevina"); on a computer, and on the hub's other pages (dashboard, checkout, school and so on), the tab is where it was.
- **A small "Last-minute openings" link** sits under the two buttons **only while she has an opening to promote**: one she posted in Studio → This Week's Openings that can still be booked, with the section switched on (the same switch as the section: turn it off and the link goes too). It goes to the openings. The rest of the time it isn't there. **While booking runs on GlossGenius it isn't shown at all**, because openings are booked on the website.
- **Fixed on the way: links to a section stopped short of it.** The shop's product cards are measured only as they scroll into view, so the page above the booking area got a few hundred pixels shorter while a link's smooth scroll was on its way and the scroll ended past it. The hero's *Book an appointment* button landed *below* the two buttons it points at, and the menu's Services, Book, About, FAQ and Contact links each stopped 250 to 370 pixels past their section on a phone (measured). A small script (`js/anchor-land.js`) now looks at where the section is when the scroll stops and moves the last bit, never while the visitor is scrolling themselves. *View services & pricing ↓* has its scroll margin too, so the Services & Pricing heading isn't under the header.
- **Not changed:** the look (colors, type, photos), the computer layout of the menu, the website-booking page's own "Reserve your appointment" heading and New/Returning client chips, and the `#book-new` link for her Instagram bio.
- **Tested:** `node scripts/app-tests/booking-head.js` (101 checks, in a phone-sized browser: the exact words and that the old ones are gone; both buttons the same width and height, filled and outlined, close together, on the first screen of a 390 and a 360 × 640 phone, side by side on a computer; the first-visit list's three services and four lines with their time, deposit and price; a Book there goes to GlossGenius or opens the right booking window; the next visit goes to GlossGenius or to the calendar as Returning; the menu's *New here?*; six full-width rows that open in place, one at a time, the services directly under the row; every one of the 35 bookable lines' price, time and deposit checked against the booking's own data; the two-line description and the whole link sentence; phone ⇄ computer resizing; the hero, the menu and the View services links land on their target; the Last-minute link hidden with no openings, shown with one under the buttons, following the section's switch; the hub's tab and menu line) plus the earlier suites (`facials.js` 66, `shipping-copy.js` 22, `studio-app.js` 56, `signin-browser.js` 32; the server price lists 18 + 5; the server's 49 files pass the syntax check). **Not tested:** a real iPhone or Android phone (only a phone-sized browser), and GlossGenius's own page (the buttons open it; I can't see inside).
- **Questions for Ruben:** (1) Should waxing, ProCell or the refresh peel appear in the first-visit list? Anyone can book them, but they have no first-visit version, so I left them out. (2) The membership card still lists the Glow Premium enhancements differently from her new Facials copy (asked above); want it to match?

## Dec 1 2026: the Studio's Calendar shows what's booked on the website (from Ruben, with a screenshot of an empty Calendar)
- **Why it was empty:** the hub opened her dashboard in its GlossGenius mode (v2) unless she came in by the "Appointments" door. In that mode nothing is booked on the website, so the Appointments card is hidden on purpose (her appointments are in GlossGenius, and *Settle visits* does the after-visit job), and the app's Calendar tab had nothing else to show.
- **What Ruben chose: the website's bookings.** The hub's dashboard is now the website-booking version (v4), the same as the *With booking and membership* website beside it. Both are served from the same place, so they share this browser's bookings: a facial booked on the website (test card, deposit paid) is in the Studio's **Calendar** with the guest, treatment, day, time and deposit, under **Clients**, and, when it's today, in **Checkout**. It works the other way too: *Cancel* in the Studio and the time is free on the website again (and it is no longer the guest's next appointment); *Book for a client* in the Studio and the time is taken on the website. An open Studio or Checkout page picks up a new booking without a reload, and refreshes when you come back to it.
- **The GlossGenius version is one door away.** A fifth door on the hub's dashboard card, **While clients book on GlossGenius** (`dashboard-simple.html`), is the dashboard as it was (v2). Its Calendar is no longer a blank screen: *Your appointments are in GlossGenius. While clients book there, their appointments are in the GlossGenius app. Once booking runs on your website, they show here, with checkout, deposits and the waitlist.* The same note shows on her real Studio while the website is in GlossGenius mode, and goes away when booking moves to the website.
- **Fixed on the way.** (1) The hub's *Check out a guest* and *Appointments* doors carried `?preview=v4`, which the browser tab remembers, so after using one the simpler website copy opened as the full one too (checked: it showed "Previewing v4"). The doors don't carry it any more: the dashboard and checkout are v4 by themselves. (2) In the preview, a booking cancelled in the Studio still blocked its time on the website, stayed the guest's "next appointment", and stayed in My Profile's upcoming list and the review check; the website now ignores cancelled bookings. (3) The *Try this first* step now points to her appointments (Calendar on a phone).
- **Not built, and what it would take: a sync with GlossGenius's own calendar.** GlossGenius has no public API; its calendar-sync link (the one Google or Apple Calendar subscribe to) is the only way out, and I haven't seen what it carries. To get her GlossGenius appointments into the Studio before booking moves to the website: she pastes that link in the Studio, a function reads it when the Calendar opens, and the day's appointments show (view only). It needs her link to test against, so I haven't started it; say the word.
- **Tested:** `node scripts/app-tests/studio-sync.js` (35 checks, on a freshly built hub served from a temp folder, in a phone-sized browser): every link on the hub's first page leads to a file; the five dashboard doors and no `?preview=`; a guest books on the website copy and pays the deposit; the Studio is v4; its Calendar lists the booking (guest, treatment, day, time, deposit); Clients has the guest; the Checkout tab goes to Checkout; Cancel in the Studio frees the time on the website; Book for a client takes it; Calendar and Checkout pages that are already open update without a reload; Checkout lists today's guest with the deposit they paid; the GlossGenius version's Calendar has the note, and none of it shows on a computer; the way back to the hub sits above the tab bar on both; the simpler website stays simple after the other doors. The earlier suites still pass (`booking-head.js` 101, `studio-app.js` 56, `facials.js` 66, `shipping-copy.js` 22, `signin-browser.js` 32). **Not tested:** the Claude app on a phone (only a phone-sized browser), and a real booking against the live server (the preview keeps bookings in this browser).

## Dec 1 2026: Services & Pricing, simpler; "Acne Program" everywhere; the certificate note moves (from Ruben)
- **The menu is as plain as it gets.** The line under the *Services & Pricing* heading ("Tap a group to open it…") is gone, and so are the counts ("3 treatments", "2 options"). A group is its name, what it starts at and an arrow: *Facials · from $200 ⌄*. That holds on a computer too: the cards lose their small count tag and keep the name and the corner with "from $" and Open.
- **Inside a service, one line has everything a client needs to choose and book:** the price, the time and any deposit, with Book at the end of it, for example *$220 · 80 min · $50 deposit [Book]*, *from $250 · 70 min · $50 deposit*, *$350 · 70 min* (no deposit, none shown). It sits under the service's name and note, and the description now has the full width (two lines on a phone; the whole text is a tap away in the pop-up, and the sentence with a link is never cut). A thin line separates one service from the next; the options of a service (Facials, the ProCell packages) stay together under its name. A computer keeps its old line: price at the right, time and deposit under the name.
- **"Acne Program", not "Acne Bootcamp", wherever a client reads it:** the menu's group, the New Clients Start Here sentence and its link ("If acne is your main concern, start with Acne Program."), the Monthly Acne Treatment's tag ("Acne Program clients") and its description, the first-visit list, the FAQ, the line that tells a new client what to look for on GlossGenius, the chat's answers and what the chat knows (Evelyn's playbook pages that feed it), the Studio's example and the iPhone app sample. Someone who types "bootcamp" in the chat still gets the answer, and it says Acne Program.
- **The certificate note moved to the gift card section:** *Certificates can be applied to any treatment.* is the first sentence of the gift card's small print. The line under the menu, *Prefer a date on the books right away? Book with Evelyn.*, is gone (the *Book* buttons and the two big buttons at the top do that job). Nothing follows the menu now.
- **Still says "Acne Bootcamp", on purpose:** Skin School's lesson 14-1 (the page and its video, which has the name in its pictures; changing it means re-rendering and re-uploading the video), the marketing files (the ads, the campaign plan, the TikTok and Instagram captions), the dated notes in this file, and her GlossGenius page. The playbook's questions and the treatment page that feeds the chat are renamed in their sources (`knowledge/scripts/playbook-spec.mjs`, the drafts, `build-playbook.mjs`), so a rebuild keeps it, and a pick she saved under the old name follows to the new one. The published playbook page still shows the old name until it is published again; the file and id behind the treatment page (`explain-acne-bootcamp`) are unchanged.
- **Needs Evelyn: GlossGenius.** While clients book there, the site tells a new client to look for *New Clients Start Here* or *Acne Program* on her GlossGenius page, and the menu calls the group Acne Program. Her GlossGenius category and service text still say Acne Bootcamp (Program). Rename them there too, or the two will sound like different things again.
- **Tested:** `scripts/app-tests/booking-head.js` (112 checks, new ones: nothing under the heading, no counts, a row is only name · from $ · arrow, every one of the 37 service lines' one-line facts equal the booking's own price, time and deposit and sit on Book's line, the computer layout unchanged, the certificate note in the gift section and nothing after the menu, the name everywhere and the chat's answers), `facials.js` 66, `shipping-copy.js` 22, `studio-app.js` 56, `studio-sync.js` 35, `signin-browser.js` 32, the server price lists 18 and 5, and the syntax check of the server's 49 files. **Not tested:** a real phone (only a phone-sized browser).

## Dec 2 2026: what happens after each booking button; why $200 and $220 (from Ruben)
- **First visit: three clear choices.** *Book your first visit* now lists **Custom facial**, **Acne Program visit** and **Skincare consultation**, each with Evelyn's own line under it (the first also says which service to look for on GlossGenius, *New Clients Start Here*, and why it is $220). **Book** on any of them closes the list and takes the client straight to the calendar on the page with **New client** and that visit already chosen, for example the acne visit (*New Client Consultation + Treatment*, 80 min, $220, its deposit), with no pop-up in between. While clients book on GlossGenius, Book still opens her GlossGenius page, as before.
- **Next visit** opens the calendar with **Returning client** already chosen, as it did. On a phone the block now reads in the order they choose: client type, treatment (with its price line), the extras they can add, then the calendar and the times. (The extras used to sit above the treatment.)
- **Why $220 and why $200.** One plain line under *New Clients Start Here* ("A first visit is $220 because it includes your skin consultation and a review of your skincare routine. Returning clients book the Custom Facial at $200.") and under the *Lumevina Custom Facial* ("Returning clients pay $200. A first visit is $220 because it includes the skin consultation."). The same line is in each one's pop-up, in the first-visit list and under the treatment card in the Book section. **Needs Evelyn:** the wording is mine, built from her first-visit sentence; if she'd put it differently it is `priceWhy` in `js/services.js` (one place, then rebuild the menu with `node scripts/build-services.mjs`).
- **Glow Premium.** Its first two sentences ("Our most comprehensive facial includes up to three enhancements at no extra charge. Evelyn chooses what best suits your skin that day, so you can book without selecting add-ons.") are never cut short on a phone.
- **Off the menu.** The Ageless Grace Facial is off (its three ids stay known so an older booking or certificate still reads its name and price), and there is no separate Dermaplaning + Peel service. The peels' own *+ Dermaplaning* options stay inside each peel. **Question for Evelyn:** should those go too?
- **Tested:** `scripts/app-tests/booking-head.js` (116 checks, the first-visit list, Book on the acne visit, the next visit's order), `price-why.js` (14).

## Dec 2 2026: Last-Minute Openings: an exact time and a flash price (from Ruben)
- **Her side (Studio → Last-minute openings).** She picks **one treatment** (each shows its regular price), a **day**, an **exact time** on any five minutes (1:15 PM), an optional **flash price**, and **who it's for**: new clients, returning clients or both. A percent off, dollars off or a free add-on is still there, tucked under *Another kind of offer*. The form says what's wrong in plain words: a flash price that isn't lower than the regular price, a time off the five minutes, a day she's closed, a time outside her hours or one she blocked, less than two hours from now (online booking needs two), or the same opening twice. Her list shows each one with its flash price ("$185 (regularly $200)"), who it's for, and *Booked*, *Passed* or *Less than 2 hours away* once that's so. Studio's Features tile is *Last-minute openings*.
- **What clients see** (homepage, under *Last-minute availability*, called a **Last-Minute Opening**): *Thursday at 1:15 PM · Lumevina Custom Facial* / *$185 · Regularly $200* / *For returning clients booking a new appointment. Please keep any existing appointment as scheduled.* / **Book this opening**. Today and tomorrow are named; the rest of the week by its day; later by its date. The small banner (if she turns it on) says *Last-minute openings are available.*
- **Tap it and it's all chosen:** the booking opens on the details with the treatment, the time (1:15 PM) and the flash price already applied (*Last-minute opening, Flash price $185, −$15*, total $185, the treatment's own deposit). The exact time also joins that day's times in the calendar for the clients it's for, marked ✦.
- **It goes by itself** when the time is booked, when it's less than two hours away (the server won't book closer than that online), or when it has passed. Nothing for her to clean up; old ones are dropped from her list after two weeks.
- **"For new bookings only."** It is a *new booking*: a returning client who claims it keeps every appointment they already have, exactly as scheduled (the test checks that the existing one is untouched), and an existing appointment can't be moved onto an opening. The server checks the opening's whole length plus the 30 minutes of cleaning after it, not just its start.
- **A flash price is for that treatment.** An add-on in the same visit stays at its regular price, and a treatment a membership already covers has nothing left to discount.
- **Who counts as returning:** a past visit on the website, or visits carried over from GlossGenius (`contacts.visits`). **Needs Evelyn:** a longtime client who has only ever booked on GlossGenius counts as returning only once her GlossGenius client list is in Studio (Clients, import); otherwise a returning-only opening tells them it's for returning clients and to use the email they've booked with before. The same goes for reviews.
- **Refusals say why:** the booking page tells the client when an opening was just booked, was taken down, is for another treatment, or is for the other kind of client, instead of quietly booking the regular price after showing the flash price.
- **Tested:** `scripts/app-tests/openings.js` (62: her form's checks, the card word for word, tap and book at 1:15, the card and the time going away, who it's for, two hours, nobody moved onto it) and `server/scripts/test-openings.mjs` (25, the real server code with a fake database).

## Dec 2 2026: the policy before any cancellation or move; deposits and forms for each service (from Ruben)
- **Before a client confirms a cancellation or a reschedule they see the policy.** Cancel and Move now open a short window first, for every appointment: *Cancel or move an appointment up to 24 hours before it at no charge; your deposit comes with you to a new date in the same month. Less than 24 hours before, or cancelling a Saturday appointment: 50% of the service price is charged to your card on file, and a deposit you paid counts toward it. No-shows are charged 50%. An appointment can be moved once online.* Under it, what that means for *this* appointment: more than 24 hours away, **no charge** (and the deposit carries over); inside 24 hours, the exact amount (for a $200 facial with a $50 deposit: *You'll be charged $50 to your card on file: 50% of the $200 service price ($100), less your $50 deposit*), and the button says what it costs (*Cancel and pay $50*). **Keep my appointment** (or Escape) leaves everything as it was. It's the same window in My Profile, in the cancel-or-move link from the confirmation email, and when moving an appointment made on this device. The move's own window repeats it where the new time is confirmed.
- My Profile's old two-tap text said the deposit was non-refundable; it carries over to a new date in the same month (what the policy and the FAQ say), so that text is gone.
- **Each service pulls in its own deposit and forms** whichever way the client gets there: the first-visit list, the Book section, a Last-Minute Opening. (Tested with a $75 deposit and a form assigned to the acne visit: the card shows $75, the sign-off step asks for that form by name and won't go on without it, the deposit step asks $75; an opening for the Custom Facial books at that facial's own $40.)
- **The server tests are up to date:** the seven in `test-booking-policy.mjs` that still described the old $43 flat fee inside 48 hours now describe the real policy (50% of the service inside 24 hours, less the deposit); all 28 pass.
- **Tested:** `scripts/app-tests/policy-confirm.js` (34).

## Dec 2 2026: reviews, shorter, with nothing given for one (from Ruben)
- **The section:** *In our clients' words* / *Visited Lumevina or shopped with us? We'd love to hear about your experience.* / **Write a review**. The small *Reviews* label, *No reviews yet* and the second *Had a visit or an order?* line are gone, and there is much less space above and below. Until there are reviews, the heading, the line and the button are the whole section.
- **Two or three reviews under the heading:** the newest three sit right under the heading with *Write a review* below them; *Show all* opens the rest; an average shows from five reviews on. Nothing here is written for her: the reviews are real clients' own words, so the section stays empty until someone writes one. To get the first ones, ask a few longtime clients to open the site, sign in to **My Profile** with the email she has for them, and tap **Write a review** (the form needs their email to be one of her clients: a visit on the website, visits imported from GlossGenius, or a paid order). She can reply to any review and hide one only for spam, abuse or private details, never for its rating (Studio → Reviews), as before.
- **The 10% review discount is gone**: from the section, the review form and its thank-you message, the booking and cart reward choices, the server's pricing (`priceVisit`, `create-checkout`), `rewards` and the after-visit email (which now just links to *write a review here*). A review that earned it before keeps its small note. The columns in the database stay as they are; nothing sets them.
- **Tested:** `scripts/app-tests/reviews-order-policies.js` (43).

## Dec 2 2026: the page's order, and the app as a slim banner (from Ruben)
- **Order, after the two booking buttons at the top:** Products, Booking (Services & Pricing, Last-Minute Openings when there are any, then the calendar), Glow Membership, Glow Points, My Profile, Reviews, Gift Certificates, Contact & Questions, About Evelyn, FAQs & Policies, then the iPhone banner above the footer. (Glow Membership stays right after Booking: it wasn't in the list; say if it should go somewhere else. Skin School is still off.)
- **The iPhone section is now a slim banner** under FAQs & Policies: *Coming soon to iPhone.* with one line and the App Store badge, a fraction of the old section's height. The header's *App* link is gone (it would only jump to the bottom). The menus and the footer follow the page's order and use the names *Contact & Questions* and *FAQs & Policies*; the footer says *Gift Certificates*.
- **Question:** "booking to come first": I kept Booking right after Products, as in the list, with the two booking buttons at the very top. If you meant Booking above Products, it is one move.
- **Tested:** `reviews-order-policies.js` (the order in both modes, the banner's place and size, the menus).

## Dec 2 2026: a policies reminder and a box to tick before a booking is confirmed (from Ruben)
- **Right above the button that confirms the booking, for new and returning clients alike:** *Please review our FAQs and Booking Policies before confirming your appointment.* with both links, and below it **☐ I've read and agree to the booking policies.** The links open the FAQs or the booking policies (deposits, cancelling and rescheduling with the 50% charge, late arrivals and refunds, before and after a facial) **over the booking**, so the treatment and the time they chose stay exactly where they were; closing it, or Escape, goes back to the same step. Without the box ticked the button doesn't book: it says what to do and marks the box. Each booking is agreed to on its own (the box starts unticked every time).
- **The server won't hold a time without it:** `book` → `create` needs `consent.policies: true` (reason `policies`) and keeps it on the booking (`consent.policiesAck`). Anyone with an old copy of the page open has to reload it to book. The sheet reads the FAQs & Policies section on the page, so there is one copy of the words.
- **Tested:** `reviews-order-policies.js`; `studio-sync.js` now ticks the box.

## Dec 2 2026: inventory she can edit (from Ruben)
- **Studio → Inventory:** the shelf table takes a typed **supply**, her **cost**, the **retail price** and **Alert at** (the count she's told it's running low at, 3 unless she changes it) for every product, plus **On site** to show or hide a product on the website; − / + and Sell are still there. A blank supply means *not counted*; a retail price can't be left blank. It saves as she goes ("Saved.") and Tab moves through the fields without losing her place. A new tile, *Value at your cost*, shows once she has entered costs.
- **Her costs are only hers:** `products.cost_cents` is a private column (the public `shelf` view lists its own columns and never shows it), and the dashboard reads costs and alert points with her studio key (`studio` → `shelf_private`). Nothing is filled in for her: a cost is empty until she types it.
- **Tested:** `scripts/app-tests/inventory.js` (32).

## Dec 2 2026: two products out of More, and Location & Parking in her words (from Ruben)
- **The shop:** *Dermathod Med Shield Epidermal Cream* is now under **Moisturizers** and *GlyMed Plus Fulvic Elixir* under **Serums**; **More from the shelf** keeps its other four products. Only the category changed: her counts, prices, costs and the *On site* setting stay as they are, and her inventory table groups them the same way. To move them on the live shelf, run `server/seed-products.sql` again (it updates names, brands and categories and leaves her counts, prices and costs alone).
- **Location & Parking (FAQs & Policies):** the question is now *Location & Parking* and says what she wrote, in three short paragraphs: Woodland Hills, CA, with the exact address in the appointment confirmation email; free street parking in front of or along either side of the building, and not in the building's lot; press Call on the intercom, check in at the front desk, then wait in the downstairs lobby with coffee, tea or water. Its quick-link chip still reads *Location*. No street address is on the site (the repo is public): the address comes from the studio's own `STUDIO_ADDRESS` setting.
- **The same directions everywhere a client is told how to get in.** The old ones (a free lot; wait in your car and text before coming up) were also in the booking confirmation and reminder emails, the reminder text, the chat's answer about parking, what the chat and the texting bot are built from, and the iPhone app sample. All of them now say what she wrote (the reminder text is the short version: *press Call on the intercom and check in at the front desk*).
- **One thing to settle before booking moves to the website:** the FAQ now promises the address is in the confirmation email, and that email gets it from `STUDIO_ADDRESS`. Without it the email's *Where* line says only "Lumevina Aesthetics Spa, Woodland Hills" and points to "your booking text from Evelyn", which would not match. Set it at launch (GO-LIVE.md). While clients book on GlossGenius, its own confirmation text should carry the same directions so the two agree.
- **Tested:** `scripts/app-tests/location-and-shelf.js` (23): the FAQ's exact words and spacing, no address or digits in it, the chip, the old directions gone from every file a client's words come from, and the two products' groups in the shop, the inventory table and the seed.

## Dec 2 2026: launching with booking on Lumevina; the growth plans re-dated and repriced; the rose comes off (from Ruben)
- **Launch day is Thursday, December 3, with booking on Lumevina (`version: "v3"`), not GlossGenius.** `LAUNCH-DAY.md` is the order of work: seven gates (nobody books until all hold), tonight's steps, Thursday morning's switch, what to watch on day 1, and the rollback (set `version: "v2"`). It lists every secret by name (values never in chat or the repo) and takes all 18 functions where the README's loop had 14. Not done in it: Studio on its own address (`studio.<domain>`); it stays at `<domain>/dashboard.html` behind the sign-in unless that is set up first. The invitation email already said "$10 toward your first $75+ booking"; the Invite panel in Studio, `server/README.md` and `GO-LIVE.md` still said "100 Glow Points", and now match it.
- **The Appointment confirmed card has no rose** (the title comes first). The same rose still shows on the Glow-membership-done card and the policy pop-up; the shop-order and gift cards use other icons. Tested: `booking-head`, `studio-sync`, `reviews-order-policies`, `policy-confirm`.
- **The First 90 Days (plan.html):** day 1 is Thursday, December 3 and day 90 is Tuesday, March 2, 2027; the first Saturday scoreboard is December 5. Dues use today's prices (Glow $175, Glow Premium $260, 85% / 15%), so Lumevina pays for itself at **13 members, around week 6** (it was 15, week 7); the day-90 goal stays 20. One-time costs are about $545 now (no Founding Five kits) and are paid back by week 10 (Feb 10). A referral is 300 Glow Points ($15), a regular visit is $200, and the offer script says "$175 a month instead of $200 a visit".
- **The Growth Blueprint:** membership $175 / $260 against single visits of $200 / $310 (saves $300 and $600 a year, was $432 each); the one-person ceiling is $312k at $200 a visit (was $288.6k at $185); 50 members bill about $9,400 a month (was $8,300); the chair's added revenue by month 9 is about $6,870 (was $5,800); the likely three-year figure is about +$112k a year (was +$102k; low +$40k, high +$204k). Only the two membership rows moved: they scale by how much more a member adds over what a regular spent before (dues less about $124, against dues less $121). Add-ons, last-minute openings, retail and referrals, and Steps 2 and 3 (the artists, the Collective) are carried over unchanged. The Founding Five, Ageless Grace and Acuity (she uses GlossGenius) are gone; membership opens on launch day, not week 4; "the next 90 days" is dated. These are estimates, not results. The "But guess what" card's build-cost figures were left as they were.
- **What Evelyn can change herself, right away, from Studio** (the app on her phone or `dashboard.html`): a product's count, retail price, her cost, low-stock alert and show/hide (the public shop picks it up within about a minute); her hours and extra Mondays; the deposit for each service and the forms clients sign; Last-Minute Openings; drop shipping; order status and tracking; replies to client questions and reviews; the chat's answers. **She can't change, without a code change and a publish:** any wording (headlines, FAQ, policies, About), service names, descriptions, prices, times and add-ons, membership prices, the points rules, product names, descriptions and photos, and layout. A product she adds in Studio works at her own checkout but does not show in the public shop until it is in the catalog. There is no click-to-edit on the public pages.

## Dec 2 2026: Evelyn's answers (relayed by Ruben)
- **Settled, no code:** the four brands (Face Reality, GlyMed Plus, Mixi, Circadia) go in the online shop with no outreach; a client who orders two when she has one: the supplier ships the whole order, so she orders once (how it already works); the brand wording on product photos stays; the health-screening tick stays; the terms and signature in the pre-visit forms are the terms (no separate terms of service); all new bookings move to the website and online booking on GlossGenius goes off.
- **Deposits by service** (`js/services.js`, `server/functions/_shared/catalog.ts`): facials $50 (none for members); ProCell $100 on every ProCell service (members too; the $0 package rebook stays $0 because a deposit never exceeds the visit); peels $50; waxing $30 on a service over $30 and none at $30 or less (half arm, half back, underarm, brow, lip, nostril, inner thigh and the two add-ons: none; full stomach, full butt and brow + underarm: $30); consultations are paid in full when booked (the deposit is the price: $75). Not named in her answers, so unchanged: the Acne Program visits ($50 first visit, $30 monthly and bi-weekly). Her Studio deposit settings still override any of these. A deposit option can now sit on a single option inside a menu row.
- **A first visit shows $220, with no sentence explaining why** (the `priceWhy` lines are gone from the menu, the pop-up, the first-visit list and the Book section's card). Her own description of what the first visit includes stays.
- **Two products out of draft:** KRX *All Day Glow Vitamin Serum* ($41, none in stock) and SIV *Biome Balancing Serum* ($79, 2 in stock), both under Serums. Re-run `server/seed-products.sql` to show them on the live shelf; they have no photo yet, so they show the brand's label card.
- **WELCOME10 is dropped.** The $10 welcome reward for creating a profile stays. Nothing to set up in Stripe for it; `marketing/welcome-offer.md`, `MARKETING.md`, `GO-LIVE.md` and `LAUNCH-DAY.md` say so. (They also still said "100 Glow Points on a first booking": fixed.)
- **Not built yet:** live carrier rates at checkout (needs a Shippo or EasyPost account and key, a weight for every product and about a day; the shop's flat charge stands until then) and 10.25% sales tax on in-studio product sales. Both are planned for the week after launch. The 24-hour pre-visit form reminder and the "pause your actives" line are built (next section).

## Dec 2 2026: the 24-hour form reminder, the actives line, and "paid in full" (built from Evelyn's answers)
- **Every facial confirmation tells the client to pause their actives** (retinol, acids and similar) at least 3 days before the visit, or longer if Evelyn has instructed them to. It is in the confirmation email (`server/functions/_shared/bookings.ts`) and on the Appointment confirmed card (`index.html`, `js/booking.js`), and only when a facial is in the booking; a wax or a consultation alone doesn't carry it.
- **About 24 hours before every visit, the client is asked to complete the pre-visit form, or update their answers if anything has changed** (`form_reminder` in `client-reminders`, which runs hourly; each reminder is claimed in `sent_messages` so it can't go twice, and it is skipped when the three-day reminder only just went out). The button says *Complete* or *Update* depending on whether they have a form on file, and a facial's reminder repeats the actives line. The health-screening checkbox stays.
- **A consultation is paid in full when it is booked**, so the menu, the first-visit list, the service pop-up and the Book card say *paid in full* instead of *$75 deposit*, and the confirmation card says *Paid in full: $75* with no balance line. That is my reading of "full price, no deposit"; tell me if she meant something else.
- **Deposits as built:** facials $50 (none for members); peels $50; ProCell $100 (members too); a wax $30 when it is over $30 and none at $30 or less; consultations paid in full. Two things she didn't say and I left alone: the Acne Program's deposits are as before, and a member's waiver covers every service except ProCell (she named facials only). Both are worth a yes from her.
- **Tested:** `server/scripts/test-confirmation-copy.mjs` (6) for the actives line and the 24-hour message; `booking-head.js`, `price-why.js`, `facials.js` and `test-facials-catalog.mjs` now describe the new deposits and the missing price line.

## Dec 3 2026: the website update list

Done from Evelyn's list: Woodland Hills, CA everywhere the studio's location is named (the page, the emails and the calendar entries, the chat's knowledge, the product feeds), except `privacy.html`, which is waiting for her OK because it is a legal page. I, we and you in the copy, with her name kept for the About section and the legal consent lines.

- **Results and reviews:** no line under the heading, "Book your visit", Client reviews (one short review, Read all reviews →), or "How was your experience?" until there is one.
- **Shop and checkout:** the shop landing, the cart and the membership section carry no pickup or shipping copy. Checkout shows pickup, the shipping rate (free for members), and the ways to pay with installments. The product details keep one short note above Add to cart.
- **Booking:** the new heading, the waitlist and Request a time lines, the intake reminder above Confirm.
- **FAQs & Policies:** her new list. **No-shows are now 100% of the service** (a deposit kept counts toward it): the page, the booking sheet, the confirmation email, the card-on-file text, the chat's knowledge and the Studio's fee button. Late cancellations and moves stay at 50%.
- **Glow Memberships:** Glow $175, Glow Premium **$240** (regularly $290, saves $50), 10% off skincare for both; the Bank it / Gift it details are now Membership FAQs.
- **Glow Points, My Profile, Gift certificates, Ask Lumevina, footer:** as listed. The birthday treat is now **a complimentary upgrade to the Glow Premium Facial** (the Custom Facial's price), not for members.
- The footer's "Demo storefront" notice goes away when `paymentsLive` is switched to `true` in `js/site-config.js` (the day Stripe takes real payments).
