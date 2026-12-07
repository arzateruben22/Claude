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
        log: [[-30, "Facial with dermaplaning. Barrier strong, much less flaking around the nose."], [-60, "Glow Premium facial. Added the balm at night for winter."], [-90, "No Downtime Peel. Mild pinkness, gone by evening."]]
      }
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
        night: [{ id: "fr-ultra-gentle-cleanser", how: "Twice if you worked out" }, { id: "fr-8pct-mandelic-serum", how: "Every night now, 3 drops" }, { id: "fr-hydrabalance-gel", how: "After the serum dries" }],
        weekly: [{ id: "fr-sulfur-spot-treatment", how: "Only on a new spot, overnight" }],
        avoid: "Coconut oil, heavy hair products near the hairline, picking.", next: "Bi-weekly acne treatment, then a Medium Chemical Peel for the marks.",
        note: "Huge progress, Jordan. The marks fade slowly; the peel will help with those.",
        log: [[-14, "Bi-weekly acne treatment. Only 2 active spots, both on the jaw."], [-28, "Medium Chemical Peel. Peeled days 3 to 5 as expected."], [-42, "Moved up to 8% mandelic every night."]]
      }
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
        log: [[-15, "ProCell 3. Least redness yet; texture on the left cheek much softer."], [-45, "ProCell 2. Mild redness for a day."], [-75, "ProCell 1. Started the series; baseline photos taken."]]
      }
    }
  ];

  var SEED = "lumevina_samples_v1";
  try { if (localStorage.getItem(SEED)) { window.LumevinaSamples = CLIENTS; return; } } catch (e) { return; }
  var lget = function (k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  var lset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var cat = (window.LUMEVINA_CATALOG && window.LUMEVINA_CATALOG.products) || [];
  var prod = function (id) { for (var i = 0; i < cat.length; i++) if (cat[i].id === id) return cat[i]; return null; };

  var bookings = lget("lumevina_bookings", []), orders = lget("lumevina_orders", []), plans = lget("lumevina_skin_plans", {}), profiles = lget("lumevina_profiles", {});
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
    pl.name = c.name; pl.updatedAt = at(-2);
    plans[c.email] = pl;
    profiles[c.email] = { profile: c.profile, consent_at: at(-100), updated: at(-20) };
  });
  orders.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  lset("lumevina_bookings", bookings); lset("lumevina_orders", orders.slice(0, 60)); lset("lumevina_skin_plans", plans); lset("lumevina_profiles", profiles);
  lset(SEED, 1);
  window.LumevinaSamples = CLIENTS;
})();
