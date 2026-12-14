SKIN SCHOOL: HOW THE EXISTING BUILD WORKS (read-only audit, nothing changed)

Corrections to the brief first: there are 29 diagrams in /home/user/claude/lumevina/img/school/ (not 13), and all 40 lessons have a clip. Confirmed 3 levels (9 / 12 / 19 lessons), 14 modules, 40 lessons, 5 free.

1. PAGE MAP (/home/user/claude/lumevina/docs/school/page.html)
- L13-27 top bar: brand to index.html, #tiers, #live, and a "Free lessons / My course · N%" pill with a progress ring that opens the player.
- L30-61 hero: H1, two CTAs (data-open-lesson="8-2"), an autoplaying 24 s muted clip with timed captions, CC and pause (hero.js).
- L63-77 "Between visits": 29-day stat and a 30-cell month grid (__MONTH__).
- L79-88 #levels: three cards, each opening a clip-path overlay (L197-206) with an SVG animation (scenes.js), module list and "Start Level n".
- L90-99 #quiz: five questions giving skin type, first step and where to start; saved to st.quiz.
- L101-118 #inside: lesson 2-3 auto-cycling Watch / Learn / Try / Check.
- L120-131 #tiers: three tier cards, the $49 starter strip, a member note.
- L133-148 #live: Skin School Live, Glow Party, Pro Night.
- L150-159 #all: count-up totals and the full curriculum; every row opens the player.
- L161-179 FAQ (9 items). L181-193 close, with "A preview for Evelyn… use the test card" and two Demo buttons (L190-191).
- Overlays: checkout L209-257, player L260-274. Ten inline scripts L278-286.

2. PLAYER (/home/user/claude/lumevina/docs/school/app.js L897-1033)
- A full-screen modal on the sales page, not a page of its own. Left rail (300px; a drawer under 860px) lists level, module and lesson with done/locked marks; the top bar has Exit, Lessons and an "n of 40" ring.
- Lesson object (curriculum.js): {id "8-2", t, min, sum, learn[3], try, q{ask, opts[3], a, why}, free?, builder?}. Level: {n, id, name, tag, art, h, dim, blurb, outcome, modules[{name, art, lessons}]}.
- show() L916 renders, in order: kicker, title, sum; video (videoHtml L321, img/school/video/<id>.mp4/.webm/.jpg when the id is in videos.js); "Key points" and "Try this"; the routine builder on the one lesson with builder:true; the quick check; then a collapsed "Go deeper" (deeperHtml L354) holding the diagram (figHtml L349, when the id is in visuals.js) and notes.js {evelyn[], general[], shelf[{name, price, card}]}.
- Navigation: Back / Mark complete / Next over one flat order. Visitors without a tier follow the S.free chain (endNext L332), then "The other 35 lessons". Locked lessons show a card over blurred bullets.
- URL: only "#learn" is pushed on open (L985-990). Changing lesson never changes the URL; #learn-8-2 is read once on load (L1060); Back closes the whole player.
- Progress: st.done[id] = ISO time, set by Mark complete or by a correct quick-check answer (L953).
- Quiz: one question; a wrong option is disabled, the right one shows "why". No score.
- Routine builder L827-889: chips feed a hard-coded rules table (L838-859) of generic morning/night steps; "Copy my routine" goes to the clipboard. The tiers promise "a printable plan"; no print view exists.
- Finish: a level overlay (L954); at 40/40 a certificate (L961) with name, date and "Evelyn Romero, Licensed Esthetician", printed through style.css L594-598.

3. STATE AND ACCESS
- Everything is in the browser. localStorage "lumevina_school" (L54) = {tier, done, last, name, email, at, order, quiz, plan, kit, consult, live[]}. "lumevina_course_sales" is the sales log. "lumevina_school_cc" is the caption switch. It reads "lumevina_memberships" and "lumevina_account", and writes "lumevina_retail_sales" plus the shipping list.
- Paid access is enforced nowhere but owns() (L58). Anyone can unlock without paying:
  - click "Demo: unlock everything" (page.html L191, app.js L1051);
  - set localStorage by hand;
  - enter any Luhn-valid card number: pay.process (/home/user/claude/lumevina/js/payments.js L116) is a 650 ms timer that always succeeds;
  - type a member's email (isMember L545 reads this browser only);
  - view source: all 40 lessons, notes and quiz answers are in the HTML, and clips and diagrams sit at guessable public paths.
- The server knows nothing about a school purchase. create-checkout has no school path. stripe-webhook (L139-203) handles booking, card, visit, membership and shop orders only. schema.sql mentions school twice: shipments.source allows 'school' (L444) and a page-path comment (L1081). The course_access and course_progress tables in server/README.md L689-710 were never created.
- Evelyn would not hear of a sale: the log stays in the buyer's browser.
- The "school" switch (js/site-config.js L44, L99-103) only hides home-page blocks (css/styles.css L6229). school.html does not load site-config.js and has no noindex, and the same 345,974-byte file is in the live branch origin/claude/landing-page-redesign-payments-mqp9sd. So the page, with its fake card form and Demo buttons, is probably reachable at /school.html; I did not fetch the live site.

4. CHECKOUT (app.js L539-824; form page.html L209-257)
- Stripe is not involved: no session, no mode, no promotion codes, no coupons. The card fields are the demo form.
- Tiers ($149 / $229 / $449, curriculum.js L521-531) and starter ($49, L532): priceNow L552 gives members 25% off and Skin Basics free, and credits $49 on an upgrade.
- Kit: asks skin type, ship or pickup, and address. finish() L774 adds a shipment (source "school", item "school-kit") and a hard-coded cost of 32 (+10 shipped, +1 bagged).
- 1-on-1: four hard-coded slot buttons (L804) saved to st.consult. No calendar; "6 spots a month" is not enforced.
- Classes (L487-770; curriculum.js L538-560): $129 ($109 member), Glow Party $690 with 50% deposit, +$95 a guest over six, +$75 at home, Pro Night $249. Dates are computed from today plus offsets (L558), so they move every day. Seats left are counted from this browser's log (L495). Booking a class gifts Skin Basics (L734).
- The real pattern to copy: /home/user/claude/lumevina/server/functions/create-checkout/index.ts (allow_promotion_codes L313, turned off when a member discount or reward applies, L305-311).

5. STRENGTHS TO KEEP, AND WEAKNESSES
Keep:
- curriculum.js as the single source: counts, hours and structured data (seo.js) derive from it.
- knowledge/scripts/build-course-notes.mjs, which produces notes.js: 38 of 40 lessons carry Evelyn's answers, 7 carry shelf cards.
- docs/school/motion/ render pipeline: 40 clips plus the hero, each with a poster.
- hero.js: captions, pause, reduced motion, plays only on screen.
- The free-lesson chain; the quiz pre-filling kit skin type and builder; the phone layout (drawer rail, Next first); the certificate print rule; class margin math in docs/school/CLASSES.md.

Weaknesses:
- Source drift, the first thing a builder must fix. Committed school.html is not what build.py produces. A rebuild gives 442,589 bytes, brings back inlined Inter (97 KB base64) and the older brown palette (style.css L1-9), and drops the Dec 9 Jost/Cormorant restyle, the favicon links, the js/visits.js tag and three "Lumevina Aesthetics Spa" strings. Port those into docs/school first.
- Thin lessons: every lesson is min:2 with exactly three bullets and one question. Total stated time is 82 minutes; actual video is 909 seconds (15 minutes), silent, 20 to 30.5 s each.
- Copy contradicts itself: page.html L110 "on camera, in about ten minutes"; app.js L115 "hours of video" (renders "1+"); app.js L799 "nine lessons, about an hour and a half"; index.html L214 "33 short lessons · first one free"; seo.js header "two free lessons".
- The best material (diagram, Evelyn's notes) is collapsed below the quiz, and the "evelyn" notes are raw question-and-answer dumps.
- Modal player: no per-lesson address, no focus trap despite aria-modal, no cross-device resume.
- routine() L838-859 and the quiz copy L266-285 are hard-coded in app.js, outside knowledge/ review, and name generic actives rather than her shelf.
- Diagrams have alt="" and open as a bare JPG in a new tab.
- The player lists mp4 before webm (L325), so most phones take the larger file.
- Dashboard panels read localStorage only (dashboard.html L2278, L2830).
- FAQ promises (14-day refund, lifetime access) have no mechanism behind them.

6. REBUILD OPTIONS
Yes, it can become real pages. scripts/build-product-pages.mjs already does this: it reuses index.html's head, header and footer with <base href="/"> (frameHead L62-80), writes JSON-LD into the HTML and writes the sitemap. curriculum.js, notes.js, videos.js and visuals.js load in Node through globalThis.window (see scripts/clip-index.mjs L10).

What would break:
- Deep links to school.html#learn, #learn-<id>, #tiers and #live: index.html L226-227 and L955; js/ask.js L256 and L317; js/shop-lessons.js L36; js/shop.js L160; marketing/tiktok.md; seo.js.
- sitemap.xml is rewritten whole by build-product-pages.mjs L411-412, so school addresses must be added inside that script.
- The app bundle: app/copy-site.js L15-16 copies school.html by name and no folders (shop/ and journal/ are not in the app either).
- The visit counter whitelists paths: js/visits.js L25, js/studio-visits.js L25 and server/functions/track/index.ts L18 (an edge-function deploy).
- Tests and previews: scripts/app-tests/booking-head.js L415, location-and-shelf.js L69 (expects "Parking is free" in school.html), scripts/preview/fold-school.py L15 and L23, build-hub.sh L26.
- _headers L27 gives /school.html an inline-script allowance; new folders get no CSP rule at all today.
- Dashboard panels (dashboard.html L1542-1555, L2277-2278, L2442, L2827 on, L3944; js/studio-app.js L106) keep working only if the "lumevina_course_sales" key and record shape stay.

Recommended, least risky:
- Keep the docs/school data files and media as the source; add a Node builder beside build-product-pages.mjs.
- Emit /skin-school/ (sales page, content in the HTML, external CSS and JS), /skin-school/learn/ (syllabus and resume) and /skin-school/learn/<id>/ per lesson.
- Keep the "lumevina_school" key so progress carries over, and the "school" switch.
- Leave school.html untouched until the owner approves, then make it a small stub that forwards each hash to the new address.
- Real paid access needs server work the owner must approve: a school branch in create-checkout and stripe-webhook, an access table, and paid lesson bodies and clips served only to a signed-in buyer. Until then anything in static files is public.

7. NUMBERS
- school.html: 345,974 bytes raw, 93,867 gzip -9.
- Inlined: 94% of the file. Scripts 273,753 (notes 106,572; app 75,779; curriculum 38,911; shipping 19,981; scenes 17,838; payments 4,718; hero 4,658; seo 2,778; videos 2,184; visuals 334); CSS 50,616; markup 21,605. Notes alone are 31% of the page and are used only inside the player.
- External on first load: four fonts 62,776 bytes, hero poster 307,196, js/visits.js, then the autoplaying hero clip (7,970,420 webm / 11,036,454 mp4).
- Phone cost, estimated not measured: about 0.46 MB before video, then up to 8 MB for the hero, with 274 KB of script parsed up front.
- Per lesson: clips mostly 0.9 to 1.9 MB; the five free ones are 2.3 to 11.3 MB (8-2 is 11,311,663 mp4). Posters 88 to 220 KB, diagrams 84 to 128 KB.
- img/school totals 183 MB: mp4 107 MB, webm 76 MB, posters 5.2 MB, diagrams 2.9 MB.