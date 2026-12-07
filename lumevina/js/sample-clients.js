/* Lumevina — three sample clients for the preview (Dec 7 2026)
 *
 * Demo only (no live Supabase in js/site-config.js): puts three made-up clients into this browser so the
 * client portal and Studio → Clients show real-looking skin profiles, routines, treatments, products and
 * visit notes. Each has a different skin type and routine:
 *   Ana Reyes      Dry, fine lines        Glow Premium facials, a peel
 *   Jordan Lee     Oily, acne-prone       the Acne Program: bi-weekly acne treatments
 *   Lena Park      Sensitive, acne scars  a ProCell microneedling series
 * Written once per browser (key lumevina_samples_v1); never on the live site.
 * The portal's "Preview as" chips (js/portal.js) open each one without signing in as them. */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  if (/^https:\/\//.test(SHOP.supabase || "") && SHOP.key) return;   /* live: never */

  var iso = function (days) { var d = new Date(Date.now() + days * 864e5); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
  var at = function (days) { return new Date(Date.now() + days * 864e5).toISOString(); };

  var CLIENTS = [
    {
      name: "Ana Reyes", email: "ana.sample@lumevina.test",
      visits: [[-210, "glow-premium-facial"], [-180, "glow-premium-facial"], [-150, "custom-facial-dermaplaning"], [-120, "glow-premium-facial"],
               [-90, "refresh-peel"], [-60, "glow-premium-facial"], [-30, "custom-facial-dermaplaning"], [11, "glow-premium-facial"]],
      orders: [[-150, ["gm-mega-cream-cleanser", "gm-firming-serum"]], [-60, ["gm-barrier-repair-cream", "fr-powdermineral-spf-50"]], [-30, ["gm-firming-serum"]]],
      profile: { skinType: "Dry", concerns: ["Dryness", "Fine lines", "Dullness"], goal: "Plump, glowy skin that doesn’t feel tight by noon",
        morning: "Cream cleanser, a serum, moisturizer, SPF", night: "Cleanser, a rich cream", weekly: "A hydrating mask on Sundays",
        supplements: "Collagen powder in my coffee", treatments: "Monthly facials here since spring; one peel in September", sensitivities: "Strong fragrance makes me itchy" },
      plan: {
        skinType: "Dry", concerns: ["Dryness and dehydration", "Fine lines and firmness"], goal: "Plump, glowy skin that doesn’t feel tight",
        phase: "Maintenance: Glow Premium facial every month, firming serum twice a day.",
        morning: [{ id: "gm-mega-cream-cleanser", how: "Just water if your skin feels tight" }, { id: "gm-firming-serum", how: "2 pumps, press in" }, { id: "gm-barrier-repair-cream", how: "Pea-sized, on damp skin" }, { id: "fr-powdermineral-spf-50", how: "Every morning, reapply at lunch if outside" }],
        night: [{ id: "gm-mega-cream-cleanser", how: "Massage for a full minute" }, { id: "gm-firming-serum", how: "2 pumps" }, { id: "gm-cell-protection-balm", how: "A thin layer over everything on very dry nights" }],
        weekly: [{ id: "fr-hydrcalm-mask", how: "Sunday, 15 minutes, don’t rinse the residue" }],
        avoid: "Foaming cleansers and hot showers on your face.", next: "Glow Premium facial next month; we’ll talk about a peel in the spring.",
        note: "Your skin holds water so much better than when we started. Keep the balm on the coldest nights.",
        log: [[-30, "Facial with dermaplaning. Barrier strong, much less flaking around the nose."], [-60, "Glow Premium facial. Added the balm at night for winter."], [-90, "No Downtime Peel. Mild pinkness, gone by evening."]],
        goals: ["Plump, hydrated skin", "Softer fine lines", "Glow that lasts all day"],
        skinMap: [{ zone: "Forehead", note: "Fine lines, a little dehydration" }, { zone: "Around the nose", note: "Flaking in winter" }, { zone: "Cheeks", note: "Dry, even tone" }],
        treatments: [{ name: "Glow Premium Facial", every: "every 4 weeks" }, { name: "No Downtime Peel", every: "each spring and fall" }],
        care: ["Wear SPF every morning, even indoors; reapply every 2 hours in the sun.", "Lukewarm water only: hot water strips your barrier.", "Apply moisturizer while your skin is still damp.", "Introduce one new product at a time."],
        changes: [[-30, "Added the Cell Protection Balm on very dry nights for winter."], [-60, "Firming Serum now morning and night."]]
      },
      chart: [[-30, "Facial + dermaplaning", "Barrier strong; less flaking around the nose", "None", "Fine lines on the forehead after a month on the serum", 0],
              [-60, "Glow Premium Facial", "Dry patches on the cheeks from the cold", "Added Cell Protection Balm on dry nights", "Flaking around the nose", 0]],
      photos: []
    },
    {
      name: "Jordan Lee", email: "jordan.sample@lumevina.test",
      visits: [[-98, "new-client-consultation-acne"], [-84, "biweekly-acne-treatment"], [-70, "biweekly-acne-treatment"], [-56, "biweekly-acne-treatment"],
               [-42, "biweekly-acne-treatment"], [-28, "corrective-peel"], [-14, "biweekly-acne-treatment"], [4, "biweekly-acne-treatment"]],
      orders: [[-98, ["fr-ultra-gentle-cleanser", "fr-5pct-mandelic-serum", "fr-hydrabalance-gel", "fr-mineral-matte-spf-28"]], [-42, ["fr-8pct-mandelic-serum", "fr-sulfur-spot-treatment"]], [-14, ["fr-hydrabalance-gel"]]],
      profile: { skinType: "Oily", concerns: ["Breakouts", "Oiliness", "Dark spots"], goal: "Clear skin and fade the marks the breakouts left",
        morning: "Gel cleanser, moisturizer, SPF", night: "Cleanser, mandelic serum, gel moisturizer", weekly: "",
        supplements: "", treatments: "Acne Program here, every two weeks since September", sensitivities: "Coconut oil breaks me out" },
      plan: {
        skinType: "Acne-prone", concerns: ["Breakouts and acne", "Oily skin and large pores", "Dark spots and post-acne marks"], goal: "Clear skin, fewer marks",
        phase: "Acne Program, week 14: moved up to 8% mandelic. Breakouts down by about two thirds.",
        morning: [{ id: "fr-ultra-gentle-cleanser", how: "30 seconds, lukewarm water" }, { id: "fr-hydrabalance-gel", how: "A thin layer" }, { id: "fr-mineral-matte-spf-28", how: "Every day; it keeps the shine down too" }],
        night: [{ id: "fr-ultra-gentle-cleanser", how: "Twice if you worked out" }, { id: "fr-8pct-mandelic-serum", how: "Every night now, 3 drops" }, { id: "fr-2-5pct-adv-acne-med", how: "Every night, a thin layer over the breakout areas" }, { id: "fr-hydrabalance-gel", how: "After the serum dries" }],
        weekly: [{ id: "fr-sulfur-spot-treatment", how: "Only on a new spot, overnight" }],
        avoid: "Coconut oil, heavy hair products near the hairline, picking.", next: "Bi-weekly acne treatment, then a Medium Chemical Peel for the marks.",
        note: "Huge progress, Jordan. The marks fade slowly; the peel will help with those.",
        log: [[-14, "Bi-weekly acne treatment. Only 2 active spots, both on the jaw."], [-28, "Medium Chemical Peel. Peeled days 3 to 5 as expected."], [-42, "Moved up to 8% mandelic every night."]],
        goals: ["Clear skin", "Fade post-acne marks", "Less shine by midday"],
        skinMap: [{ zone: "Jawline", note: "Active breakouts, hormonal pattern" }, { zone: "Cheeks", note: "Post-acne marks (PIH)" }, { zone: "T-zone", note: "Excess oil, congestion" }],
        treatments: [{ name: "Bi-Weekly Acne Treatment", every: "every 2 weeks" }, { name: "Medium Chemical Peel", every: "every 6–8 weeks for the marks" }],
        care: ["Don’t pick or squeeze: it deepens the marks we’re fading.", "Change your pillowcase twice a week.", "Wash your face after workouts, then Acne Med as usual.", "Stop mandelic and Acne Med 3 days before your next peel."],
        changes: [[-14, "2.5% Advanced Acne Med every night on the breakout areas."], [-42, "Moved up to 8% mandelic every night."]]
      },
      chart: [[-14, "Bi-Weekly Acne Treatment", "2 active spots on the jaw; cheeks calm", "Started 2.5% Acne Med nightly on the jaw", "Any dryness from the Acne Med", 0],
              [-28, "Medium Chemical Peel", "Even frost; peeled days 3–5", "Paused mandelic 5 days around the peel", "How the marks look at 2 weeks", 0]],
      photos: [["img/samples/r5-before.jpg", -98, "Before the Acne Program", true], ["img/samples/r5-after.jpg", -14, "Week 12", true]]
    },
    {
      name: "Lena Park", email: "lena.sample@lumevina.test",
      visits: [[-140, "new-client-consultation"], [-110, "lumevina-custom-facial"], [-75, "procell-microchanneling"], [-45, "procell-microchanneling"],
               [-15, "procell-microchanneling"], [16, "procell-microchanneling"]],
      orders: [[-110, ["fr-barrier-cream-cleanser", "fr-barrier-gel-cream", "fr-brilliant-defense-50"]], [-45, ["fr-hydraremedy-gel-serum", "fr-cran-peptide-cream"]]],
      profile: { skinType: "Sensitive", concerns: ["Texture", "Redness", "Sensitivity"], goal: "Smooth out the acne scars on my cheeks",
        morning: "Gentle cleanser, moisturizer, SPF", night: "Gentle cleanser, peptide cream", weekly: "",
        supplements: "Vitamin D", treatments: "Laser two years ago (it was too much). ProCell here since October.", sensitivities: "Retinol, fragrance, anything with alcohol stings" },
      plan: {
        skinType: "Sensitive", concerns: ["Texture", "Redness and sensitivity"], goal: "Smoother cheeks without flaring",
        phase: "ProCell series: 3 of 4 done. Texture visibly smoother; redness settles within a day.",
        morning: [{ id: "fr-barrier-cream-cleanser", how: "Fingertips only, no cloths" }, { id: "fr-hydraremedy-gel-serum", how: "2 pumps" }, { id: "fr-barrier-gel-cream", how: "Pea-sized" }, { id: "fr-brilliant-defense-50", how: "Every day, especially after ProCell" }],
        night: [{ id: "fr-barrier-cream-cleanser", how: "Lukewarm water" }, { id: "fr-hydraremedy-gel-serum", how: "2 pumps" }, { id: "fr-cran-peptide-cream", how: "A little more than the morning" }],
        weekly: [],
        avoid: "Retinol, scrubs and exfoliating acids for 5 days after each ProCell. No sun without SPF for a week after.", next: "ProCell session 4, then we take after photos.",
        note: "Your skin is tolerating the series beautifully. Keep it simple between sessions.",
        log: [[-15, "ProCell 3. Least redness yet; texture on the left cheek much softer."], [-45, "ProCell 2. Mild redness for a day."], [-75, "ProCell 1. Started the series; baseline photos taken."]],
        goals: ["Smoother cheeks", "Calm, even skin", "A routine that never stings"],
        skinMap: [{ zone: "Cheek (client left)", note: "Rolling acne scars" }, { zone: "Cheek (client right)", note: "Boxcar scars, some redness" }, { zone: "Chin", note: "Sensitive, reacts to fragrance" }],
        treatments: [{ name: "Custom ProCell Microchanneling", every: "every 4 weeks, series of 4" }, { name: "Lumevina Custom Facial", every: "between series, as needed" }],
        care: ["After ProCell: no makeup for 24 hours, and no retinol, acids or scrubs for 5 days.", "SPF every day, especially the week after ProCell.", "Pat, don’t rub, when you dry your face.", "Anything stings? Message me before you push through."],
        changes: [[-15, "Added HydraRemedy Gel Serum morning and night to support healing between sessions."], [-45, "Switched your night moisturizer to Cran-Peptide Cream."]]
      },
      chart: [[-15, "ProCell microneedling, session 3", "Least redness yet; left cheek texture softer", "None", "Before/after photos at session 4", 0],
              [-45, "ProCell microneedling, session 2", "Mild redness for a day; no irritation", "Added HydraRemedy morning and night", "Healing time between sessions", 0]],
      photos: [["img/samples/r3-before.jpg", -75, "Before ProCell 1", true], ["img/samples/r3-after.jpg", -15, "After ProCell 3", true]]
    }
  ];

  /* Jordan is in Acne Bootcamp: a published Acne Blueprint and a Message Evelyn thread (js/blueprint.js) */
  (function () {
    try { if (localStorage.getItem("lumevina_samples_bp1")) return; } catch (e) { return; }
    var cat0 = (window.LUMEVINA_CATALOG && window.LUMEVINA_CATALOG.products) || [];
    var nm = function (id) { for (var i = 0; i < cat0.length; i++) if (cat0[i].id === id) return cat0[i].name; return id; };
    var J = CLIENTS[1], P = J.plan, steps = function (l) { return l.map(function (x) { return { id: x.id, name: nm(x.id), how: x.how }; }); };
    var GUIDE = function (id, title, body) { return { id: id, title: title, body: body, on: true }; };
    var bp = {
      intro: { on: true, text: "Jordan, this is your Acne Blueprint: everything we went over, in one place. Open it any night you’re not sure what to do, and message me any time." },
      goals: { on: true, items: P.goals },
      routine: { on: true, morning: steps(P.morning), night: steps(P.night), weekly: steps(P.weekly) },
      schedule: { on: true, title: "Your Acne Med, two weeks in", start: iso(-5), rows: [
        { from: 1, to: 3, what: "Acne Med on for 15 minutes, then wash it off" }, { from: 4, to: 7, what: "Acne Med on for 30 minutes, then wash it off" },
        { from: 8, to: 10, what: "Acne Med on for 1 hour, then wash it off" }, { from: 11, to: 13, what: "Acne Med on for 2 hours, then wash it off" },
        { from: 14, to: 0, what: "Leave Acne Med on overnight, if your skin isn’t dry or irritated." }] },
      checkin: { on: true, date: iso(4), note: "Bi-weekly acne treatment. We’ll look at the dryness around your mouth." },
      personal: { on: true, text: "Around the corners of your mouth, use the Acne Med every other night for now, with a thin layer of Vaseline there first. Everywhere else, keep going as written." },
      guides: [] };
    var lib = (window.LumevinaBlueprint && window.LumevinaBlueprint.GUIDES) || [];
    ["what-to-expect", "when-to-message", "acne-med", "ingredients"].forEach(function (id) { lib.forEach(function (g) { if (g.id === id) bp.guides.push(GUIDE(g.id, g.title, g.body)); }); });
    var store = {}; try { store = JSON.parse(localStorage.getItem("lumevina_blueprints")) || {}; } catch (e) { /* new */ }
    store[J.email] = { email: J.email, name: J.name, enrolled: true, draft: bp, draft_saved_at: at(-5), published: bp, published_at: at(-5), version: 2,
      changes: [{ at: iso(-5), version: 2, text: "Acne Med every other night around your mouth, with Vaseline first, because of the dryness there." },
                { at: iso(-14), version: 1, text: "Your first Blueprint." }] };
    var th = {}; try { th = JSON.parse(localStorage.getItem("lumevina_bp_messages")) || {}; } catch (e) { /* new */ }
    th[J.email] = [
      { id: "sj1", from: "client", text: "Hi Evelyn! The corners of my mouth are getting dry and a little flaky. Should I stop the Acne Med?", at: at(-6), photos: [] },
      { id: "sj1:r", from: "evelyn", text: "Thanks for telling me, Jordan. Don’t stop: around your mouth only, use it every other night with a thin layer of Vaseline first. I updated your Blueprint.", at: at(-5), photos: [] },
      { id: "sj2", from: "client", text: "Way better already. Is my makeup okay? It’s the Maybelline Fit Me matte one.", at: at(-0.2), photos: [], waiting: true,
        draft: "Glad it’s calmer, Jordan! Send me a photo of the ingredient list and I’ll check it for pore-cloggers. Until then, keep it to a thin layer and wash it off as soon as you’re home." }];
    try { localStorage.setItem("lumevina_blueprints", JSON.stringify(store)); localStorage.setItem("lumevina_bp_messages", JSON.stringify(th)); localStorage.setItem("lumevina_samples_bp1", "1"); } catch (e) { /* private mode */ }
  })();

  var SEED = "lumevina_samples_v2";
  try { if (localStorage.getItem(SEED)) { window.LumevinaSamples = CLIENTS; return; } } catch (e) { return; }
  var lget = function (k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  var lset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var cat = (window.LUMEVINA_CATALOG && window.LUMEVINA_CATALOG.products) || [];
  var prod = function (id) { for (var i = 0; i < cat.length; i++) if (cat[i].id === id) return cat[i]; return null; };

  var mine = function (x) { return !/\.sample@lumevina\.test$/.test(String(x && x.email || "")); };   /* the last version's samples go first */
  var bookings = lget("lumevina_bookings", []).filter(mine), orders = lget("lumevina_orders", []).filter(mine), plans = lget("lumevina_skin_plans", {}), profiles = lget("lumevina_profiles", {});
  var chartAll = lget("lumevina_chart", {}), photoAll = lget("lumevina_client_photos", {});
  CLIENTS.forEach(function (c) {
    c.visits.forEach(function (v, i) {
      bookings.push({ date: iso(v[0]), time: 600 + (i % 3) * 60, dur: 60, services: [v[1]], name: c.name, email: c.email, paid: v[0] < 0 ? 150 : 0, deposit: 0, total: 150, source: "web", sample: true });
    });
    c.orders.forEach(function (o, i) {
      var items = o[1].map(function (id) { var p = prod(id); return { id: "retail-" + id, name: p ? p.brand + " " + p.name : id, qty: 1, price: p ? p.price : 0, fulfill: "pickup" }; });
      orders.push({ id: "sample-" + c.email + "-" + i, at: at(o[0]), email: c.email, name: c.name, items: items, delivery: "pickup", status: "picked_up", total: items.reduce(function (a, x) { return a + x.price; }, 0), sample: true });
    });
    var pl = JSON.parse(JSON.stringify(c.plan));
    pl.log = pl.log.map(function (e) { return { at: iso(e[0]), text: e[1] }; });
    pl.changes = (pl.changes || []).map(function (e) { return { at: iso(e[0]), text: e[1] }; });
    chartAll[c.email] = (c.chart || []).map(function (e, i) { return { id: "s" + i + c.email.length, visit_date: iso(e[0]), did: e[1], response: e[2], changed: e[3], check_next: e[4], follow_up_on: null, follow_up_done: false }; });
    photoAll[c.email] = (c.photos || []).map(function (ph, i) { return { id: "p" + i + c.email.length, url: ph[0], taken_on: iso(ph[1]), caption: ph[2], shared: ph[3] }; });
    pl.name = c.name; pl.updatedAt = at(-2);
    plans[c.email] = pl;
    profiles[c.email] = { profile: c.profile, consent_at: at(-100), updated: at(-20) };
  });
  orders.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  lset("lumevina_bookings", bookings); lset("lumevina_orders", orders.slice(0, 60)); lset("lumevina_skin_plans", plans); lset("lumevina_profiles", profiles);
  lset("lumevina_chart", chartAll); lset("lumevina_client_photos", photoAll);
  /* Jordan: a check-in to do today, so Home shows how reminders work */
  chartAll["jordan.sample@lumevina.test"].unshift({ id: "sj-fu", visit_date: iso(-5), did: "Check-in (message)", response: "Jaw clearing; a little dryness at the corners of the mouth", changed: "Acne Med every other night around the mouth", check_next: "Dryness around the mouth", follow_up_on: iso(0), follow_up_done: false });
  lset("lumevina_chart", chartAll);
  lset(SEED, 1);
  window.LumevinaSamples = CLIENTS;
})();
