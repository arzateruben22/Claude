/* Lumevina — Evelyn's menu: every service she offers, in one place
 *
 * Copied from her GlossGenius booking page (GLOSSGENIUS-SERVICES.md, Oct
 * 19, 2026): names, her own descriptions, prices, times and deposits.
 * The website's menu, the booking calendar, the gift certificates and the
 * server's price list are all generated from this file:
 *
 *   node scripts/build-services.mjs        (from lumevina/)
 *
 * Fields:
 *   id        stays the same forever (bookings and gift codes point at it)
 *   name      as on GlossGenius
 *   price     dollars; from: true when GlossGenius shows "2 options · $N+"
 *   min       her time on GlossGenius; the calendar books it in 30-minute
 *             steps (rounded up)
 *   deposit   dollars due when booking online (her GlossGenius deposit);
 *             0 = nothing due until the visit
 *   desc      short line for the menu; about = her full description
 *   links     [{ text, book }]: the first mention of `text` in desc/about becomes a link that
 *             opens the booking for service id `book`
 *   ask       true = "message Evelyn first" instead of the calendar
 *   request   true (with ask) = the button is "Request a Time" (askLabel) and opens the short
 *             date / time / service form instead of the chat
 *   meta      replaces the line of facts under the title in the pop-up
 *   stack     true = the menu line gives its text the full width, with the price and button under it
 *   first     a number: a new client can book this service, and it is that place in the "Book your first visit" list
 *             (js/first-visit.js); firstName is the choice it is called there ("Custom facial", "Acne Program visit",
 *             "Skincare consultation"), firstNote the line under it, in Evelyn's words
 *   priceWhy  (not used since Dec 2 2026: Evelyn wants the first-visit price shown with no sentence explaining why) one plain line
 *             under a price; the menu, the pop-up, the first-visit list and the Book section's card show it when it is set
 *   lead      how many opening sentences of its description are never cut short on a phone (Glow Premium: 2)
 *   addon     true = only alongside another service
 *   note      a short tag shown beside the name
 *   options   GlossGenius's "2 options": each one books on its own, at its
 *             own price and time ({ id, name, short, line, price, min }); line is
 *             the option's line in the menu and the pop-up (short when there is
 *             no line); extra, a paragraph the service's pop-up adds when that
 *             option is picked
 *
 * Not offered any more (hidden, ids kept so old bookings still read):
 *   ageless-grace-facial / -dermaplaning / -peel (off the menu Dec 1 2026),
 *   couples-facial, back-facial-half/full,
 *   light/medium-chemical-peel, biorepeel-1/3, first-time-brazilian,
 *   extended-bikini-line, half/full-leg-wax, nose-wax, sideburn-wax,
 *   hairline-wax, full-face-wax, full-face-wax-cooling-mask,
 *   procell-package (the $1,100 first-10 offer; replaced Nov 20 by the Signature and Deluxe packages).
 */
(function (root) {
  "use strict";

  /* what dermaplaning adds, in Evelyn's words (her Skin Playbook:
     knowledge/treatments/explained/explain-dermaplaning.md), shown when
     "With dermaplaning" is picked in a service's pop-up */
  var DERMAPLANING = "With dermaplaning: on clean, dry skin, a sterile blade glides over the face at an angle, lifting dead surface cells and the fine vellus hair. " +
    "It’s painless, a light scraping like a soft brush. Instantly smoother, brighter skin and makeup that sits better, and products and peels absorb better afterwards. " +
    "The hair grows back exactly as it was, not thicker or darker. Not for active breakouts, open skin, very reactive skin or cold sores.";

  var MENU = [
    { group: "Facials", key: "facials", items: [
      /* Dec 1 2026: Evelyn's new Facials copy and options. `line` is what the menu and the pop-up show for an option
         (`short` stays the short form the Book section turns into "Add dermaplaning"); `links` makes the first
         mention of a phrase in desc/about a booking link. The Ageless Grace Facial and its two dermaplaning options
         came off the menu (their ids are on the retired list in scripts/build-services.mjs); the tightening mask is
         now one of the enhancements Evelyn can include in a Glow Premium Facial.
         Deposits (Dec 1 2026): every facial takes a $50 deposit, mandatory for non-members; a member books with none (their card
         on file holds it: js/booking.js depositDue, _shared/bookings.ts priceVisit). Her dashboard can change any amount.
         Dec 2 2026 (Evelyn): facials $50 (none for members); ProCell $100 on every ProCell service (members too); peels $50;
         waxing $30 when the service is over $30 and none at $30 or less; consultations are paid in full when they are booked
         (the deposit is the price). The Acne Program visits keep $50 / $30 / $30: she didn't name them. */
      { id: "new-client-menu", name: "New Clients Start Here", price: 250, min: 70, deposit: 50, note: "New clients",
        first: 1, firstName: "Custom facial", firstNote: "A skin consultation and a custom facial, with dermaplaning if it suits your skin.",
        options: [
          { id: "new-client-consultation", name: "First Visit Facial", short: "Skin consultation + custom facial", line: "Skin Consultation + Custom Facial", price: 250, min: 70 }
        ],
        desc: "Take the guesswork out of skincare. We’ll talk through your skin concerns, review the products you’re already using, and go over what I’d recommend for your skin.",
        about: "Take the guesswork out of skincare. We’ll talk through your skin concerns, review the products you’re already using, and go over what I’d recommend for your skin.\nYour custom facial includes a double cleanse, enzyme exfoliation, extractions as needed, a targeted mask, massage, Celluma LED therapy, and cooling cryo globes. Dermaplaning is included if it’s a good fit for your skin, and you’re welcome to skip it.\nSkincare products are sold separately.\nAfter your visit, I’ll send you a personalized skincare routine so you know exactly what to use and when." },
      { id: "custom-facial-menu", name: "Lumevina Custom Facial", price: 200, from: true, min: 60, deposit: 50, note: "Returning clients",
        options: [
          { id: "lumevina-custom-facial", name: "Lumevina Custom Facial", short: "Custom facial", line: "Custom Facial", price: 200, min: 60 },
          { id: "custom-facial-dermaplaning", name: "Lumevina Custom Facial + Dermaplaning", short: "With dermaplaning", line: "Custom Facial with Dermaplaning", price: 230, from: true, min: 65, extra: DERMAPLANING }
        ],
        desc: "A personalized facial for returning clients, tailored to what your skin needs that day. Includes a double cleanse, enzyme or gentle acid exfoliation, extractions as needed, a targeted mask, intentional massage, Celluma LED therapy, and cooling cryo globes.",
        about: "A personalized facial for returning clients, tailored to what your skin needs that day. Includes a double cleanse, enzyme or gentle acid exfoliation, extractions as needed, a targeted mask, intentional massage, Celluma LED therapy, and cooling cryo globes." },
      /* the Glow Premium membership's facial (Nov 30 2026); bookable on its own ($300 since Evelyn's Studio change, Dec 2026) */
      { id: "glow-premium-menu", name: "Glow Premium Facial", price: 300, min: 90, deposit: 50, note: "Included with Glow Premium", lead: 2,
        options: [
          { id: "glow-premium-facial", name: "Glow Premium Facial", short: "Glow Premium Facial", line: "Glow Premium Facial", price: 300, min: 90 }
        ],
        desc: "Our most comprehensive facial includes up to three enhancements at no extra charge. I choose what best suits your skin that day, so you can book without selecting add-ons. Options include a tightening peptide mask, dermaplaning, a customized light peel, a hydro-facial, a CO₂ mask, or an Exosome Lux sheet mask. Included once a month with the Glow Premium membership.",
        about: "Our most comprehensive facial includes up to three enhancements at no extra charge. I choose what best suits your skin that day, so you can book without selecting add-ons.\nOptions include a tightening peptide mask, dermaplaning, a customized light peel, a hydro-facial, a CO₂ mask, or an Exosome Lux sheet mask.\nIncluded once a month with the Glow Premium membership." },
      /* the id stays "after-hours-facial" (it is what Evelyn adds at checkout); it was "After-Hours Add-On" with an Ask button */
      { id: "after-hours-facial", name: "After-Hours Appointment", price: 50, min: 0, deposit: 0, ask: true, addon: true,
        request: true, askLabel: "Request a Time",   /* the button opens the short Request a Time form (js/request-time.js) */
        stack: true,                                  /* a long line of text: it gets the row's full width, the price and button go under it */
        meta: "+$50 on top of your service.",
        desc: "Request an appointment outside regular hours or on a day the studio is closed. Share your preferred date, time, and service. I’ll confirm availability before you book." }
    ] },
    { group: "ProCell Microchanneling", key: "procell", items: [
      /* Dec 8 2026 (Evelyn): Custom Procell like the Custom Facial: one heading, two options right under it, Custom Procell
         ($350) and Custom Procell with Dermaplaning ($380). It replaced a separate "Dermaplaning Add On" row the same night.
         The id "procell-microchanneling" stays the plain option (bookings, forms and packages point at it). Her wording from
         Studio (name, description, details, 60 minutes) is the default here too. */
      { id: "procell-custom-menu", name: "Custom Procell", price: 350, from: true, min: 60, deposit: 100,
        options: [
          { id: "procell-microchanneling", name: "Custom Procell", short: "Custom Procell", line: "Custom Procell", price: 350, min: 60 },
          { id: "procell-microchanneling-dermaplaning", name: "Custom Procell with Dermaplaning", short: "With dermaplaning", line: "Custom Procell with Dermaplaning", price: 380, min: 60, extra: DERMAPLANING }
        ],
        desc: "A customized collagen-stimulating treatment to improve skin texture, soften acne scars and fine lines, and promote overall skin rejuvenation.",
        about: "A customized treatment that pairs collagen stimulation with a growth factor serum to soften the appearance of acne scars, fine lines, and enlarged pores while improving uneven skin texture and overall skin quality.\n\n" +
          "Your session includes numbing, extractions as needed, a deeply hydrating mask, LED light therapy, and personalized aftercare instructions.\n\n" +
          "Dermaplaning is not included but can be added to your treatment.\n\n" +
          "For optimal results, I recommend starting with a series of 4 sessions. Depending on your skin and goals, additional sessions may be recommended. We’ll discuss your personalized treatment plan and available package options during your consultation." },
      /* One treatment, $450. It had two options; the second ($550, with take-home masks and a recovery kit)
         came off on Dec 1 2026, and its id is on the retired list in scripts/build-services.mjs. This id keeps the
         "-1" so anything saved against it (deposit, forms, bookings) still lines up. */
      { id: "procell-acne-scars-1", name: "Advanced Procell", price: 450, min: 80, deposit: 100, note: "New",
        desc: "Microchanneling, then a customized booster peel and an in-studio exosome mask, for acne scars, dark spots, uneven texture and fine lines.",
        about: "A targeted treatment for the appearance of acne scars, dark spots, uneven texture, and fine lines. After microchanneling, I apply a customized booster peel and finish with an in-studio exosome mask.\n" +
          "Your treatment includes numbing, extractions as needed, a deeply hydrating mask, and LED light therapy.\n" +
          "I recommend starting with 4 sessions. Depending on your skin and goals, we may plan up to 6. We’ll go over your treatment plan and package options at your first appointment." },
      { id: "procell-package-menu", name: "ProCell Microchanneling Packages", price: 1300, from: true, min: 60, deposit: 100, note: "Save $400",
        options: [
          /* Dec 8 2026: each package has its own description, in Evelyn's words (her latest saved wording for each). They
             shared the heading's one description before, so editing one in Studio changed both. The old `extra` lines
             ("Everything in Signature… $1,700, a $300 saving") are gone: her descriptions cover them. The names, the Advanced
             price ($1,600) and its 90 minutes are the ones she set in Studio, so the page opens with them. */
          { id: "procell-package-signature", name: "Custom Procell Package + Recovery Kit", short: "Custom Procell Package + Recovery Kit", price: 1300, min: 60,
            desc: "Four customized Procell treatments paired with a complimentary $200 at-home recovery kit to support skin rejuvenation, collagen production, firmness, and continued skin improvement between treatments.",
            about: "A series of 4 customized collagen-stimulating Procell treatments designed to soften the appearance of acne scars and fine lines, improve uneven texture and tone, and promote overall skin rejuvenation.\n\nEach treatment includes:\nNumbing\nExtractions as needed\nDeeply hydrating sheet mask\nLED light therapy\nComplimentary dermaplaning when appropriate for your skin\nPersonalized aftercare instructions\n\nComplimentary at-home recovery kit ($200 value):\n30 hydrating sheet masks\nFull-size Face Lift Intensive Firming Serum\nFull-size barrier-supporting cream with exosomes\n\nYour at-home regimen is designed to support skin recovery, strengthen the skin barrier, replenish hydration, and support collagen production, firmness, and elasticity beyond the treatment room.\n\n$1,300 | Up to $400 in savings\n\nBook your full series and save. Payment plans are available.\n\nResults vary based on individual skin concerns, treatment consistency, and adherence to recommended home care. Additional sessions may be recommended." },
          { id: "procell-package-deluxe", name: "Advanced Procell Package + Recovery Kit", short: "Advanced Procell Package + Recovery Kit", price: 1600, min: 80,
            desc: "Four enhanced Procell treatments combining customized booster peels, exosome masks, and a complimentary recovery kit for clients seeking amplified skin rejuvenation and improvement in targeted skin concerns.",
            about: "A series of 4 enhanced Procell treatments designed for clients seeking a more intensive approach to improving the appearance of stubborn acne scars, dark spots, uneven texture, fine lines, and overall skin rejuvenation. Each session combines collagen stimulation with a customized booster peel and exosome recovery mask to complement your results.\n\nEach treatment includes:\nNumbing\nExtractions as needed\nCustomized booster peel\nHydrating exosome sheet mask\nLED light therapy\nComplimentary dermaplaning when appropriate for your skin\nPersonalized aftercare instructions\n\nComplimentary at-home recovery kit ($200+ value):\n30 hydrating sheet masks\nFull-size Face Lift Intensive Firming Serum\nFull-size barrier-supporting cream with exosomes\n\nYour at-home regimen is designed to support skin recovery, strengthen the skin barrier, replenish hydration, and support collagen production, firmness, and elasticity beyond the treatment room.\n\n$1,600 | $400+ in savings\n\nBook your full series and save. Payment plans are available.\n\nResults vary based on individual skin concerns, treatment consistency, and adherence to recommended home care. Additional sessions may be recommended." },
          { id: "procell-package-rebook", name: "Procell Package (book if you paid in full)", short: "Procell Package (book if you paid in full)", price: 0, min: 60, deposit: 0,
            about: "Already purchased a Procell package? Book your next session here. It's covered by your package." }
        ],
        desc: "A series of four Procell treatments with a complimentary at-home recovery kit. Payment plans are available.",
        about: "Each package includes 4 collagen-stimulating ProCell treatments designed to soften the look of acne scars and fine lines and improve uneven texture and tone.\n" +
          "Both packages include numbing, extractions as needed, a hydrating sheet mask, and LED light therapy at each visit.\n" +
          "Book your full series to save. Ask me about payment plans!" }
    ] },
    { group: "Peels", key: "peels", items: [
      { id: "refresh-peel-menu", name: "Refresh Peel", price: 220, from: true, min: 60, deposit: 50,
        options: [
          { id: "refresh-peel", name: "No Downtime Peel", short: "No-downtime peel", price: 220, min: 60 },
          { id: "refresh-peel-dermaplaning", name: "No Downtime Peel + Dermaplaning", short: "With dermaplaning", price: 250, min: 70, extra: DERMAPLANING }
        ],
        desc: "Gentle renewal with minimal downtime; maybe 2–3 days of light flaking. A great first peel. Aftercare products required for a series.",
        about: "Perfect for new and existing clients, this peel gently exfoliates to renew and brighten the skin with minimal downtime. Some clients may experience 2–3 days of light flaking, while others may not visibly peel, and both are completely normal. Ideal as your first peel or for deeper exfoliation during the summer months. A series is recommended for optimal results. Required aftercare products must be purchased before beginning a peel series." },
      { id: "corrective-peel-menu", name: "Corrective Peel", price: 240, from: true, min: 60, deposit: 50, note: "Existing clients",
        options: [
          { id: "corrective-peel", name: "Medium Chemical Peel", short: "Medium chemical peel", price: 240, min: 60 },
          { id: "corrective-peel-dermaplaning", name: "Medium Chemical Peel + Dermaplaning", short: "With dermaplaning", price: 270, min: 70, extra: DERMAPLANING }
        ],
        desc: "Medium depth, for sun damage, fine lines, wrinkles and acne scars. Peeling up to a week. Prep and a homecare routine come first.",
        about: "This is a medium-depth peel for existing clients only. Peeling may last up to one week; results and visible peeling may vary. This treatment helps improve sun damage, fine lines, wrinkles, and acne scars by deeply exfoliating and renewing the skin. A series is recommended for best results. Prep and a specific homecare routine are required before booking this service." }
    ] },
    { group: "Acne Program", key: "acne", items: [
      { id: "new-client-consultation-acne", name: "Acne Program Consultation + Treatment", price: 250, min: 80, deposit: 50, note: "Start here for acne",
        first: 2, firstName: "Acne Program visit", firstNote: "If acne is your main concern, start here.",
        desc: "Struggling with acne and feel like nothing works? You’re not alone, and you’re not out of options. A customized acne facial, a take-home Acne Care Guide, and your personalized routine afterward.",
        about: "Struggling with acne and feel like nothing works? You’re not alone, and you’re not out of options.\nWe’ll talk through your breakout history, what you’ve tried, and possible triggers like skincare, makeup, hormones, stress, diet, medications, and daily habits.\nYou’ll receive a customized acne facial with extractions as needed and a take-home Acne Care Guide. We’ll discuss which Face Reality products I recommend during your visit, and I’ll send your personalized routine afterward so you know what to use and when.\nFace Reality products are sold separately.\nFollow-ups are typically every two weeks, with monthly visits available." },
      { id: "monthly-acne-treatment", name: "Monthly Acne Treatment", price: 200, from: true, min: 70, deposit: 50, note: "Acne Program clients",
        desc: "Double cleanse, enzyme or chemical exfoliation, extractions, high frequency, custom mask, LED and finishing products.",
        about: "This service is for clients already enrolled in the Acne Program. First-time clients must book the Consultation + Treatment. Includes double cleanse, enzyme/chemical exfoliation, extractions, high frequency, custom mask, LED therapy, and finishing products. If a peel is added, extra time will be needed." },
      { id: "biweekly-acne-treatment", name: "Bi-Weekly Acne Treatment", price: 100, min: 40, deposit: 50, note: "By my recommendation",
        desc: "Extra support in the first months or while purging. Customized each visit: a peel, hydration-focused care or other corrective care.",
        about: "Recommended for clients who need additional support during their acne journey, especially during the first few months or while purging. Bi-weekly treatments can help accelerate progress, minimize setbacks, and keep your skin on track. This service is by recommendation only and is not appropriate for everyone; I will determine if bi-weekly visits are beneficial based on your skin’s condition and severity. Treatments are customized at each visit and may include a peel, hydration-focused care, or other corrective treatments. First-time clients: please book Consultation + Treatment." }
    ] },
    { group: "Consultations", key: "consult", items: [
      { id: "in-person-consultation", name: "In-Person Consultation", price: 75, min: 35, deposit: 75,
        first: 3, firstName: "Skincare consultation", firstNote: "Great if you'd like to begin with products first and start treatments later, when you're ready.",
        desc: "A deep dive into your skin type, concerns and goals, with a plan and at-home product picks. Start with products, treatments later.",
        about: "Have questions about your skin or not sure where to start? We’ll take a deep dive into your skin type, concerns, and goals. I’ll assess your skin in person and create a customized plan with at-home product recommendations. While starting with the New Client Consultation + Treatment is ideal, this option is great if you’d like to begin with products first and start treatments later when you’re ready." },
      { id: "virtual-consultation", name: "Virtual Consultations", price: 75, min: 35, deposit: 75, ask: true, note: "Mondays only",
        desc: "Your skin, concerns and long-term goals by video, with a treatment plan and at-home picks. Mondays only; message me first.",
        about: "Have more questions about your skin or not sure where to start? During this consultation, we’ll take a deep dive into your skin type, concerns, and long-term goals. I’ll assess your skin and create a customized treatment plan, including at-home product recommendations to support real, lasting results. Please note: this service is available on Mondays only. Be sure to reach out beforehand before booking." }
    ] },
    { group: "Waxing", key: "waxing", subs: [
      { group: "Brazilian & Bikini", items: [
        { id: "brazilian-wax", name: "Brazilian Wax", price: 70, min: 30, deposit: 30,
          desc: "Everything from the front, sides, labia and between the cheeks, completely smooth, or leave a small strip.",
          about: "Removes all the hair from the front, including the sides, labia, and in between the cheeks—everything gone, completely smooth. You can also choose to leave a small strip- if you prefer." },
        { id: "wax-wednesday", name: "Wax Wednesday", price: 65, min: 40, deposit: 30, note: "Wednesdays only",
          desc: "$10 off a Brazilian on any Wednesday. Please book it on a Wednesday only.",
          about: "Enjoy $10 off when you book a Brazilian on any Wednesdays. Please avoid booking this service if it is not on a Wednesday." },
        { id: "brazilian-wax-mini-vajacial", name: "Brazilian Wax + Mini Vajacial", price: 95, min: 40, deposit: 30,
          desc: "A full Brazilian, extractions if needed, ingrown hair removal and a cooling, hydrating mask to soothe and prevent ingrowns.",
          about: "Take your Brazilian wax to the next level with this post-wax skin treatment designed to soothe, clarify, and prevent ingrown hairs. This service includes a full Brazilian wax, extractions (if needed), ingrown hair removal, and a cooling, hydrating mask to calm the skin and leave the area smooth, refreshed, and glowing." },
        { id: "bikini-line-wax", name: "Bikini Line", price: 40, min: 30, deposit: 30,
          desc: "Just outside the underwear line, about four fingers out. Doesn’t include the butt strip.",
          about: "Removes hair just outside the underwear line—about four fingers out. It keeps things clean so no hair shows when you’re wearing a bikini or underwear. Does not include butt strip." },
        { id: "inner-thigh-add-on", name: "Inner Thigh Add On", price: 25, min: 15, deposit: 0, addon: true,
          desc: "All hair on the inner thigh, past the four fingers a Brazilian already covers.",
          about: "Includes all hair on the inner thigh.\nA small portion of the inner thigh is already waxed during a Brazilian, it extends four fingers from the bikini line. This is a good add on service if hair extends past four fingers from the bikini line." }
      ] },
      { group: "Body", items: [
        { id: "underarm-wax", name: "Underarm Wax", price: 20, min: 20, deposit: 0 },
        { id: "full-arm-wax", name: "Full Arm", price: 60, min: 40, deposit: 30, desc: "All hair on the arm.", about: "Includes all hair on the arm." },
        { id: "half-arm-wax", name: "Half Arm", price: 30, min: 30, deposit: 15, desc: "Half of the arms; your choice of which half.", about: "Includes hair on half of the arms (your choice on which half)." },
        { id: "full-back-wax", name: "Full Back", price: 60, min: 45, deposit: 30 },
        { id: "half-back-wax", name: "Half Back", price: 30, min: 25, deposit: 15 },
        { id: "full-stomach-wax", name: "Full Stomach Wax", price: 35, min: 40, deposit: 30, desc: "All the hair on the abdomen and between the breasts.", about: "Includes all the hair on the abdomen and between the breast." },
        { id: "stomach-strip-wax", name: "Stomach Strip Add On", price: 10, min: 10, deposit: 0, addon: true, desc: "The line of hair under the belly button, toward the bikini.", about: "Line of hair underneath the belly button towards the bikini." },
        { id: "full-butt-wax", name: "Full Butt", price: 40, min: 45, deposit: 30, desc: "The entire area, including the cheeks and between them.", about: "A complete hair removal service that includes the entire butt area, including the cheeks and between the cheeks." }
      ] },
      { group: "Face", items: [
        { id: "brow-menu", name: "Brow Wax + Tweeze", price: 25, from: true, min: 30, deposit: 0,
          options: [
            { id: "brow-wax-tweeze", name: "Brow Wax + Tweeze", short: "Brow wax + tweeze", price: 25, min: 30 },
            { id: "brow-underarm-wax", name: "Brow Wax + Underarm Wax", short: "Brows + underarms", price: 45, min: 45, deposit: 15 }
          ] },
        { id: "upper-lip-wax", name: "Upper Lip", price: 10, min: 10, deposit: 0 },
        { id: "nostril-wax", name: "Nostril Wax", price: 10, min: 15, deposit: 0, desc: "Hair removal from inside the nose.", about: "Removal of hair from the inside of the nose." }
      ] }
    ] }
  ];

  /* flat list of what can be booked (each option on its own), with the
     calendar's 30-minute block for each */
  /* Dec 11 2026: her real minutes (65 stays 65). Rounding up to half hours hid real openings: a 10:00 facial of 65 minutes
     with 45 of clean-up looked busy until 12:15 instead of 11:50. */
  var block = function (min) { return min > 0 ? Math.round(min) : 0; };
  var all = [];
  MENU.forEach(function (g) {
    (g.subs || [{ group: g.group, items: g.items }]).forEach(function (sg) {
      sg.items.forEach(function (s) {
        s.sector = g.key; s.sectorName = g.group; s.sub = g.subs ? sg.group : null;
        s.block = block(s.min);
        if (!s.options) { all.push(s); return; }
        s.options.forEach(function (o) {
          o.parent = s.id; o.deposit = o.deposit != null ? o.deposit : s.deposit;
          /* ONE name per option, shown the same everywhere: the menu, the pop-up, the booking page, the cart and the receipt
             (Dec 8 2026: the menu and pop-up showed a short line, "Custom Facial", while booking showed "Lumevina Custom
             Facial"). The old short lines are kept only as `menuShort` for reference. */
          o.menuShort = o.short || ""; o.short = o.line = o.name;
          /* an option's own short and full description (Dec 8 2026: the two ProCell packages shared one, so whichever
             Evelyn saved last showed on both); without its own, it shows its heading's */
          o.ownDesc = o.desc || ""; o.ownAbout = o.about || "";
          o.desc = o.desc || s.desc; o.about = o.about || s.about; o.priceWhy = s.priceWhy;
          o.sector = s.sector; o.sectorName = s.sectorName; o.sub = s.sub; o.block = block(o.min);
          if (s.ask) o.ask = true;
          all.push(o);
        });
      });
    });
  });

  /* each service's photo: one set, in one style (img/services/), so a
     service's pop-up, the booking picker and the featured cards agree. Close
     services share one: every peel, every acne visit, the waxes by area. */
  var PHOTOS = {
    newClients: "img/services/consultation.webp",   /* Nov 16: the dish of three textures (the cream swirl read as pudding) */
    custom: "img/services/custom-facial.webp",
    procell: "img/services/procell.webp",
    peels: "img/services/peels.webp",
    acne: "img/services/acne-bootcamp.webp",
    consult: "img/services/consultation.webp",
    brazilian: "img/services/brazilian-wax.webp",
    bodyWax: "img/services/body-wax.webp",
    faceWax: "img/services/face-wax.webp"
  };
  var byId = function (id) {
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    var hit = null;   /* a service with options (its options are what's booked) */
    MENU.forEach(function (g) { (g.subs || [{ items: g.items }]).forEach(function (sg) { sg.items.forEach(function (x) { if (x.id === id) hit = x; }); }); });
    return hit;
  };
  var photo = function (id) {
    var s = byId(id);
    if (!s) return null;
    var key = s.parent || s.id;
    switch (s.sector) {
      case "facials": return PHOTOS[/^new-client/.test(key) ? "newClients" : "custom"];
      case "procell": return PHOTOS.procell;
      case "peels": return PHOTOS.peels;
      case "acne": return PHOTOS.acne;
      case "consult": return PHOTOS.consult;
      case "waxing": return PHOTOS[/brazilian|bikini|inner-thigh|wax-wednesday|vajacial/.test(key) ? "brazilian" : /brow|lip|nostril/.test(key) ? "faceWax" : "bodyWax"];
    }
    return null;
  };

  root.LUMEVINA_SERVICES = {
    asOf: "2026-10-19",
    menu: MENU,
    all: all,
    get: function (id) { for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; },
    photo: photo,
    /* Evelyn's own photo for a group (Studio → Photos, js/site-photos.js); New Clients' also shows for consultations */
    setPhoto: function (key, url) { if (Object.prototype.hasOwnProperty.call(PHOTOS, key)) PHOTOS[key] = url; if (key === "newClients") PHOTOS.consult = url; }
  };
})(typeof window !== "undefined" ? window : globalThis);
