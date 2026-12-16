/* Lumevina — the product catalog
 *
 * Every product Evelyn sells, from her product guide (October 18, 2026),
 * transcribed from her GlossGenius inventory screenshots, and recounted from
 * her inventory on November 20, 2026 (nine screenshots: the new items on it were
 * added), and counted again on November 28, 2026 from her inventory spreadsheet
 * (Lumevina_Spa_Inventory.csv): every quantity below is from that latest count.
 * Prices and quantities are as shown there. One file, read by the
 * website's shop (js/inventory.js) and the owner dashboard.
 *
 *   draft: true   The guide flags this entry: the name was cut off or the
 *                 size is unclear. It keeps the name exactly as the
 *                 screenshot shows it, and clients don't see it until
 *                 Evelyn confirms it in the dashboard (Shop → Needs your OK).
 *   stock: null   The quantity wasn't visible in the screenshot.
 *   cost          What Evelyn pays for one, when she has told us (it feeds the books' margin).
 *   counted: true Evelyn gave this count herself, so it stands even while
 *                 the shelf isn't counted yet (countStock: false).
 *   checked       What she confirmed in the launch questions, and when.
 *   cat           Grouped by what the name says (a cleanser, a serum…);
 *                 anything the name doesn't make clear goes under "More" (until Evelyn places it: on Dec 2 2026 she put
 *                 the Fulvic Elixir under Serums and the Med Shield Epidermal Cream under Moisturizers).
 *   photo         The product shot, in img/products/, named after the
 *                 product (face-reality-11-mandelic-serum.webp). To add
 *                 one, drop the file there and add photo: "…" to its line.
 *   size, about   As printed on the product's own label in its photo.
 *   photos        More pictures of the same product (a list of paths, after the main photo). The product's
 *                 page shows them as small pictures to tap; the cards keep the main one.
 *   inv           The title in her GlossGenius inventory, when the label's
 *                 full name differs (the name clients see comes from the
 *                 label: "Brilliant Defense SPF 50", not "Brilliant Defense 50").
 *
 * Not in the list on purpose: "Shipping Fee - $6.00" (a checkout setting,
 * not a product: the website charges $6 an order, js/cart.js) and anything not in her inventory.
 *
 *   hsa: true     May be HSA/FSA eligible (Dec 16 2026: OTC acne drug or SPF 15+ broad-spectrum sunscreen;
 *                 to be confirmed by Evelyn). Set from the HSA list below, never by hand on a line; the
 *                 server keeps the same list (server/functions/_shared/hsa.ts, checked by a test). Treatments never get it.
 *   consult: true An active that needs Evelyn's yes first. None since Nov 16,
 *                 when every product went straight to the bag; to bring the
 *                 gate back for one, add consult: true to its line again
 *                 (it was on the benzoyl peroxide,
 *                 the stronger mandelic serums, retinoids, Hydroxi): the shop
 *                 shows "Needs a quick consult" until she approves that email
 *                 (js/consult.js; server: functions/consult). The list follows
 *                 what the brands answer (STOREFRONT.md, step 0).
 *   kind: "consult"  The Personalized Skin Consultation ($75, online or in
 *                 person): a service in the shop, not on the shelf. Paid like
 *                 a product; done = the actives unlock. No certificate comes
 *                 back since Nov 16: the $75 is the price.
 *
 * TODO (Evelyn): photos, a short description and directions for each
 * product; the consult list, once the brands answer.
 */
(function () {
  "use strict";

  var FR = "Face Reality", GM = "GlyMed Plus", MX = "Mixi Skincare", CI = "Circadia",
      FF = "Factor Five", KX = "KRX", DM = "Dermathod", SV = "SIV";

  var P = function (brand, name, price, stock, cat, extra) {
    var p = { brand: brand, name: name, price: price, stock: stock, cat: cat };
    if (extra) Object.keys(extra).forEach(function (k) { p[k] = extra[k]; });
    var pre = { "Face Reality": "fr", "GlyMed Plus": "gm", "Mixi Skincare": "mx", "Circadia": "ci", "Factor Five": "ff", "KRX": "krx", "Dermathod": "dm", "SIV": "siv", "Lumevina": "svc" }[brand];
    p.id = pre + "-" + (extra && extra.slug || name).toLowerCase().replace(/%/g, "pct").replace(/\+/g, "plus")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (extra && extra.id) p.id = extra.id;
    return p;
  };

  var LIST = [
    /* ── Face Reality: 31 entries ── */
    P(FR, "11% L-Mandelic Serum", 46, 2, "Serums", { inv: "11% Mandelic Serum", slug: "11pct-mandelic-serum", photo: "img/products/face-reality-11-mandelic-serum.webp", size: "1 fl oz / 30 ml", about: "Exfoliates and brightens." }),
    P(FR, "15% L-Mandelic Serum", 48, 0, "Serums", { inv: "15% Mandelic Serum", slug: "15pct-mandelic-serum", photo: "img/products/face-reality-15-mandelic-serum.webp", size: "1 fl oz / 30 ml", about: "Exfoliates and brightens." }),
    P(FR, "2.5% Advanced Acne Med", 29, 5, "Acne & spot care", { inv: "2.5% ADV Acne Med", slug: "2-5pct-adv-acne-med", photo: "img/products/face-reality-2-5-adv-acne-med.webp", size: "1.5 fl oz / 44 ml", about: "Benzoyl peroxide acne medication." }),
    P(FR, "5% Advanced Acne Med", 30, 5, "Acne & spot care", { inv: "5% ADV Acne Med", slug: "5pct-adv-acne-med", photo: "img/products/face-reality-5-adv-acne-med.webp", size: "1.5 fl oz / 44 ml", about: "Benzoyl peroxide acne medication." }),
    P(FR, "5% L-Mandelic Serum", 42, 4, "Serums", { inv: "5% Mandelic Serum", slug: "5pct-mandelic-serum", photo: "img/products/face-reality-5-mandelic-serum.webp", size: "1 fl oz / 30 ml", about: "Exfoliates and brightens." }),
    P(FR, "8% L-Mandelic Serum", 44, 4, "Serums", { inv: "8% Mandelic Serum", slug: "8pct-mandelic-serum", photo: "img/products/face-reality-8-mandelic-serum.webp", size: "1 fl oz / 30 ml", about: "Exfoliates and brightens." }),
    P(FR, "Antioxidant Peptide Eye Gel", 48, 4, "Eye care", { inv: "Antioxidant Eye Gel", slug: "antioxidant-eye-gel", photo: "img/products/face-reality-antioxidant-peptide-eye-gel.webp", size: "0.4 fl oz / 12 ml", about: "Smooths and visibly depuffs." }),
    P(FR, "Barrier Balance Creamy Cleanser", 37, 4, "Cleansers", { inv: "Barrier Cream Cleanser", slug: "barrier-cream-cleanser", photo: "img/products/face-reality-barrier-balance-creamy-cleanser.webp", size: "6 fl oz / 180 ml", about: "A daily calming wash. Acne-safe." }),
    P(FR, "Barrier Care Gel Cream", 38, 5, "Moisturizers", { inv: "Barrier Gel Cream", slug: "barrier-gel-cream", photo: "img/products/face-reality-barrier-care-gel-cream.webp", size: "2 fl oz / 60 ml", about: "Repairs, moisturizes and comforts, with Multi-Restore Complex. Acne-safe." }),
    P(FR, "Brilliant Defense SPF 50", 42, 8, "Sun care", { inv: "Brilliant Defense 50", slug: "brilliant-defense-50", photo: "img/products/face-reality-brilliant-defense-spf-50.webp", size: "2 fl oz / 60 ml", about: "Broad-spectrum SPF 50 sunscreen, with BrightShield Complex. Acne-safe." }),
    P(FR, "Clear Skin Balance", 44, 1, "Supplements", { inv: "Clear Skin Balance - SUP…", slug: "clear-skin-balance", photo: "img/products/face-reality-clear-skin-balance.webp", size: "60 softgels", about: "Omega-3 + antioxidants: a multifunctional dietary supplement for breakout-prone skin.", resolved: "Flag [1] answered by the label photo: Clear Skin Balance, softgel dietary supplement, 60 softgels." }),
    P(FR, "Clear Skin Restore", 36, 0, "Supplements", { slug: "clear-skin-restore", photo: "img/products/face-reality-clear-skin-restore.webp", size: "60 capsules", about: "Zinc + probiotic: a microbiome supplement for breakout-prone skin." }),
    P(FR, "Cran-Peptide Cream", 33, 6, "Moisturizers", { photo: "img/products/face-reality-cran-peptide-cream.webp", size: "2 fl oz / 60 ml", about: "Rich and restorative. Acne-safe." }),
    P(FR, "Daily SPF 30 Plus", 36, 0, "Sun care", { inv: "Daily SPF 30", slug: "daily-spf-30", photo: "img/retail/daily-spf-30.webp", size: "2 fl oz / 60 ml", about: "Broad-spectrum SPF 30 sunscreen. Acne-safe." }),
    P(FR, "Ultra Gentle Gel Cleanser (travel size)", 14, 0, "Cleansers", { inv: "Gentle Gel Cleanser - TR…", slug: "gentle-gel-cleanser", photo: "img/products/face-reality-ultra-gentle-gel-cleanser-2oz.webp", size: "2 fl oz / 60 ml", about: "A daily antioxidant wash. Acne-safe.", resolved: "Flag [2] confirmed by Evelyn (Oct 19): the travel size of the Ultra Gentle Gel Cleanser, 2 fl oz / 60 ml." }),
    P(FR, "GlowTone Corrective Serum", 64, 2, "Serums", { inv: "Glowtone Corrective SE…", slug: "glowtone-corrective", photo: "img/products/face-reality-glowtone-corrective-serum.webp", size: "1 fl oz / 30 ml", about: "Targets discoloration, with Hexa-Bright Complex.", resolved: "Flag [3] answered by the label photo: GlowTone Corrective Serum, 1 fl oz / 30 ml." }),
    P(FR, "HydraBalance Gel", 34, 4, "Moisturizers", { inv: "Hydrabalance Gel", slug: "hydrabalance-gel", photo: "img/products/face-reality-hydrabalance-gel.webp", size: "1.7 fl oz / 50 ml", about: "Hydrates and balances oil. Acne-safe." }),
    P(FR, "HydraRemedy Gel Serum", 46, 4, "Serums", { photo: "img/products/face-reality-hydraremedy-gel-serum.webp", size: "1.7 fl oz / 50 ml", about: "Hydrates, repairs and soothes, with Tri-Recovery Complex. Acne-safe." }),
    P(FR, "HydraCalm Mask", 42, 0, "Masks", { inv: "Hydrcalm Mask", slug: "hydrcalm-mask", photo: "img/products/face-reality-hydracalm-mask.webp", size: "2.5 fl oz / 73 ml", about: "Soothes and boosts hydration.", resolved: "Flag [4] answered by the label photo: HydraCalm Mask, 2.5 fl oz / 73 ml." }),
    P(FR, "invisiClear Hydrocolloid Spot Patches", 10, 5, "Acne & spot care", { inv: "Invisiclear Hydrocoll…", slug: "invisiclear", photo: "img/products/face-reality-invisiclear-spot-patches.webp", size: "24 patches", about: "Professional-grade patches that visibly flatten and drain breakouts. They cover and protect, they're translucent, and they suit all skin types.", checked: "Price confirmed by Evelyn, Nov 11. Counted 5 on Nov 28.", resolved: "Flag [5] answered by the package photo: invisiClear hydrocolloid spot patches, 24 patches." }),
    P(FR, "L-Mandelic Face and Body Wash", 38, 0, "Cleansers", { inv: "Mandelic Face and Body…", slug: "mandelic-face-and-body", photo: "img/products/face-reality-l-mandelic-face-and-body-wash.webp", size: "6 fl oz / 180 ml", about: "Cleanses and brightens. Acne-safe.", resolved: "Flag [6] answered by the label photo: it's the L-Mandelic Face and Body Wash, 6 fl oz / 180 ml." }),
    P(FR, "Mineral Matte SPF 28", 36, 0, "Sun care", { photo: "img/products/face-reality-mineral-matte-spf-28.webp", size: "2 fl oz / 60 ml", about: "Broad-spectrum SPF 28 sunscreen. Acne-safe." }),
    P(FR, "Moisture Balance Toner", 34, 2, "Toners & mists", { photo: "img/products/face-reality-moisture-balance-toner-6oz.webp", size: "6 fl oz / 180 ml", about: "Hydrates and replenishes." }),
    P(FR, "Moisture Balance Toner (2 fl oz)", 14, 0, "Toners & mists", { inv: "Moisture Balance Toner…", slug: "moisture-balance-toner-14", photo: "img/products/face-reality-moisture-balance-toner-2oz.webp", size: "2 fl oz / 60 ml", about: "Hydrates and replenishes.", resolved: "Flag [7] answered by the label photo: the $14 entry is the 2 fl oz / 60 ml bottle." }),
    P(FR, "Omni Clear Mist", 40, 3, "Toners & mists", { photo: "img/products/face-reality-omni-clear-mist.webp", size: "3.4 fl oz / 100 ml", about: "Stabilized hypochlorous acid, with patented Microcyn technology. Professional grade, dermatologist tested." }),
    P(FR, "PowerMineral SPF 50", 42, 8, "Sun care", { inv: "PowderMineral SPF 50", slug: "powdermineral-spf-50", photo: "img/products/face-reality-powermineral-spf-50.webp", size: "2 fl oz / 60 ml", about: "Broad-spectrum SPF 50 sunscreen, with CalmShield Complex. Acne-safe." }),
    P(FR, "Retinal B3 Serum", 54, 3, "Serums", { counted: true, photo: "img/products/face-reality-retinal-b3-serum.webp", size: "1 fl oz / 30 ml", about: "Gently corrects and renews. Acne-safe.", checked: "Evelyn had 2 on Nov 11; her Nov 20 inventory shows 3.", resolved: "Flag [8] answered by the label photo: a Face Reality serum, 1 fl oz / 30 ml." }),
    P(FR, "Retinol Peptide Serum", 60, 3, "Serums", { photo: "img/products/face-reality-retinol-peptide-serum.webp", size: "1 fl oz / 30 ml", about: "Intensely corrects and renews." }),
    P(FR, "Soothing Radiance Toner", 32, 9, "Toners & mists", { photo: "img/products/face-reality-soothing-radiance-toner.webp", size: "6 fl oz / 180 ml", about: "Calms and nourishes." }),
    P(FR, "Sulfur Spot Treatment", 35, 2, "Acne & spot care", { photo: "img/products/face-reality-sulfur-spot-treatment.webp", size: "1.5 fl oz / 44 ml", about: "A 6% sulfur acne treatment." }),
    P(FR, "Ultra Gentle Gel Cleanser", 33, 6, "Cleansers", { inv: "Ultra Gentle Cleanser", slug: "ultra-gentle-cleanser", photo: "img/products/face-reality-ultra-gentle-gel-cleanser-6oz.webp", size: "6 fl oz / 180 ml", about: "A daily antioxidant wash. Acne-safe." }),

    /* ── GlyMed Plus: 12 entries ── */
    P(GM, "Barrier Repair Cream", 104, 0, "Moisturizers", { cost: 52, photo: "img/products/glymed-plus-barrier-repair-cream.webp", size: "4 fl oz / 118 ml", about: "With amino acids. Part of the GlyMed Plus Elite line; step 3 of its routine: balance.", checked: "Price set to $104 by Evelyn, Nov 11 (the guide showed $83.20); on Nov 28 she said $104 is the retail price and her cost is $52." }),
    P(GM, "Cell Protection Balm", 34, 0, "Moisturizers", { photo: "img/products/glymed-plus-cell-protection-balm.webp", size: "2 fl oz / 59 ml", about: "Step 3 of the GlyMed Plus routine: balance." }),
    P(GM, "Eye Calm", 48, 0, "Eye care", { photo: "img/products/glymed-plus-eye-calm.webp", size: "0.3 fl oz / 10 ml", about: "Step 3 of the GlyMed Plus routine: balance." }),
    P(GM, "Firming Eye Cream", 70, 1, "Eye care", { photo: "img/products/glymed-plus-firming-eye-cream.webp", size: "0.3 oz / 10 ml", about: "Part of the GlyMed Plus Elite line; step 3 of its routine: balance." }),
    P(GM, "Firming Serum with Phyto-Stem Cells", 142, 0, "Serums", { inv: "Firming Serum w/ Phyto…", slug: "firming-serum", photo: "img/products/glymed-plus-firming-serum.webp", size: "1 oz / 30 ml", about: "Part of the GlyMed Plus Elite line; step 2 of its routine: treat.", resolved: "Flag [9] answered by the label photo: Firming Serum with Phyto-Stem Cells, 1 oz / 30 ml." }),
    P(GM, "Glycolic Facial Cleanser", 41, 0, "Cleansers", { inv: "Glycolic Cleanser", slug: "glycolic-cleanser", photo: "img/products/glymed-plus-glycolic-facial-cleanser.webp", size: "8 fl oz / 236 ml", about: "With 10% glycolic acid. Step 1 of the GlyMed Plus routine: cleanse." }),
    P(GM, "Revitalizing Essence with NAD+", 50, 0, "Serums", { inv: "Revitalizing Essence NAD+", slug: "revitalizing-essence-nadplus", photo: "img/products/glymed-plus-revitalizing-essence-nad.webp", size: "1.35 oz / 40 ml", about: "Part of the GlyMed Plus Elite line; step 2 of its routine: treat." }),
    P(GM, "Skin Recovery Mist", 46, 0, "Toners & mists", { photo: "img/products/glymed-plus-skin-recovery-mist.webp", size: "4 fl oz / 118 ml", about: "Step 2 of the GlyMed Plus routine: treat." }),
    P(GM, "Vitamin C Cleanser", 47, 0, "Cleansers", { photo: "img/products/glymed-plus-vitamin-c-cleanser.webp", size: "6.75 fl oz / 200 ml", about: "Step 1 of the GlyMed Plus routine: cleanse." }),
    P(GM, "Fulvic Elixir", 69, 0, "Serums", { inv: "FULVIC ELIXIR", slug: "fulvic-elixir", photo: "img/products/glymed-plus-restoring-fulvic-elixir.webp" }),
    P(GM, "Hydrating Lip Balm", 17, 0, "More", { inv: "HYDRATING LIP BALM", slug: "hydrating-lip-balm", photo: "img/products/glymed-plus-hydrating-lip-balm.webp" }),
    P(GM, "Mega Cream Cleanser", 43, 0, "Cleansers", { inv: "MEGA CREAM CLEANSER", slug: "mega-cream-cleanser", photo: "img/products/glymed-plus-mega-cream-cleanser.webp", size: "6.75 fl oz / 200 ml", about: "Step 1 of the GlyMed Plus routine: cleanse." }),
    /* from her Nov 20 inventory: name, brand, price and count only (no photo, size or label facts yet) */

    /* ── Mixi Skincare: 3 entries ── */
    P(MX, "Dew Drop", 56, 0, "Serums", { inv: "Dew Drops", slug: "dew-drops", photo: "img/products/mixi-dew-drop.webp", size: "1 fl oz", about: "Silky smooth hydration with beta-glucan. Non-pore-clogging." }),
    P(MX, "Hydroxi", 40, 4, "Acne & spot care", { photo: "img/products/mixi-hydroxi.webp", size: "1.7 fl oz", about: "Hydrogen peroxide acne cream." }),
    P(MX, "Mineral SPF 50", 65, 3, "Sun care", { inv: "SPF 50 Mineral SPF", slug: "spf-50-mineral-spf", photo: "img/products/mixi-mineral-spf-50.webp", size: "2 fl oz", about: "UVA/UVB protection. Medical-grade sunscreen.", resolved: "Flag [10] answered by the label photo: Mixi Skincare mineral SPF 50, 2 fl oz. No tint named on the tube." }),

    /* ── Circadia: 1 entry ── */
    P(CI, "Vitamin Veil Cleansing Oil", 40, 1, "Cleansers", { inv: "Vitamin Veil Cleanser", slug: "vitamin-veil-cleanser", photo: "img/products/circadia-vitamin-veil-cleansing-oil.webp", size: "6.7 fl oz / 198 ml", about: "A cleansing oil." }),

    /* ── Brands new to the shelf on her Nov 20 inventory (name, brand, price and count only; no photo, size or
       label facts yet). Names the screenshots cut off stay as drafts ("…"): clients don't see them until she
       confirms the full name. ── */
    P(FF, "Eye/Lash Cream", 120, 5, "Eye care", { inv: "Eye/Lash Cream", slug: "eye-lash-cream", photo: "img/products/factor-five-eye-lash-cream.webp", photos: ["img/products/factor-five-eye-lash-cream-2.webp"], about: "Eye and lash cream with human stem cell factors." }),
    P(FF, "Lash/Brow Growth Serum", 79, 2, "Serums", { inv: "LASH/BROW GROWTH SERUM", slug: "lash-brow-growth-serum", photo: "img/products/factor-five-lash-brow-growth-serum.webp", photos: ["img/products/factor-five-lash-brow-growth-serum-2.webp"], about: "Growth serum with human stem cell factors." }),
    P(KX, "All Day Glow Vitamin Serum", 41, 0, "Serums", { inv: "ALL DAY GLOW VITAMIN SER…", slug: "all-day-glow-vitamin-ser", photo: "img/products/krx-all-day-glow-vitamin-serum-4.webp", size: "1.01 fl oz / 30 ml", about: "A thin, fast-absorbing serum that brightens, smooths and hydrates." }),
    P(KX, "KrX Cica Home Care Masks", 60, 4, "Masks", { inv: "CICA HOME CARE SHEET MA…", slug: "cica-home-care-sheet-ma", photo: "img/products/krx-cica-home-care-masks.webp", size: "30 sheets · 300 ml essence" }),
    P(DM, "Dermathod Med Shield Epidermal Cream", 64, 4, "Moisturizers", { inv: "DERMATHOD MED SHIELD E…", slug: "med-shield-e", photo: "img/products/dermathod-med-shield-epidermal-cream.webp" }),
    P(DM, "Dermathod Revive Triple Action Mask", 5, 4, "Masks", { inv: "DERMATHOD REVIVE TRIPLE ACTION MASK", slug: "revive-triple-action-mask", photo: "img/products/dermathod-revive-triple-action-mask.webp", photos: ["img/products/dermathod-revive-triple-action-mask-2.webp", "img/products/dermathod-revive-triple-action-mask-3.webp"], size: "Single mask" }),
    P(DM, "Dermathod Priming Peel Booster", 50, 3, "More", { inv: "DERMATHOD PRIMING PEEL…", slug: "priming-peel", photo: "img/products/dermathod-priming-peel-booster.webp", photos: ["img/products/dermathod-priming-peel-booster-2.webp", "img/products/dermathod-priming-peel-booster-3.webp"], size: "30 individual pads", about: "PHA & LHA peeling pads." }),
    P(SV, "Biome Balancing Serum", 79, 2, "Serums", { inv: "SIV BIOME BALANCING SER…", slug: "biome-balancing-ser", photo: "img/products/siv-biome-balancing-serum-4.webp", size: "0.5 fl oz / 15 ml" }),
    P(CI, "Lip Renewing Hydrator - Hibiscus", 16, 4, "More", { inv: "LIP RENEWING HYDRATOR - HIBISCUS", slug: "lip-renewing-hydrator-hibiscus", photo: "img/products/circadia-lip-renewing-hydrator-hibiscus.webp", photos: ["img/products/circadia-lip-renewing-hydrator-hibiscus-2.webp", "img/products/circadia-lip-renewing-hydrator-hibiscus-3.webp"], size: "0.4 fl oz / 12 ml", checked: "Evelyn gave the name (Hibiscus) and the count, Nov 28." }),
    P(CI, "Lip Renewing Hydrator - Naked", 16, 2, "More", { inv: "LIP RENEWING HYDRATOR - NAKED", slug: "lip-renewing-hydrator-naked", photo: "img/products/circadia-lip-renewing-hydrator-naked.webp", photos: ["img/products/circadia-lip-renewing-hydrator-naked-2.webp", "img/products/circadia-lip-renewing-hydrator-naked-3.webp"], size: "0.4 fl oz / 12 ml", checked: "Evelyn gave the name (Naked) and the count, Nov 28." }),

    /* ── Lumevina's own line (Dec 7 2026): hidden until the first order arrives. When it does, Evelyn enters the
       count in Studio → Shop and turns the product on (hidden off); add photo: "img/products/lumevina-….webp" here.
       Her cost is kept private (products.cost_cents, Studio → Shop), not in this public file. ── */
    P("Lumevina", "Clear Patches", 16, 0, "Acne & spot care", { id: "lv-clear-patches", hidden: true, size: "36 hydrocolloid patches", about: "Hydrocolloid patches that cover and protect blemishes overnight, so you don't pick." }),
    P("Lumevina", "Spa Headband & Wrist Bands", 22, 0, "Tools & accessories", { id: "lv-headband-wrist-set", hidden: true, size: "1 headband · 2 wrist bands", about: "Keeps hair off your face and water off your arms while you cleanse." }),
    P("Lumevina", "Claw Clip", 14, 0, "Tools & accessories", { id: "lv-claw-clip", hidden: true, size: "One clip", about: "A matte claw clip to hold your hair back for your routine." }),
    P("Lumevina", "Clean Face Towels", 18, 0, "Tools & accessories", { id: "lv-face-towels", hidden: true, size: "50 disposable towels", about: "A fresh, soft towel every time you wash, so nothing gets rubbed back into your skin." }),
    P("Lumevina", "Compressed Face Towels", 12, 0, "Tools & accessories", { id: "lv-compressed-towels", hidden: true, size: "20 bamboo towel coins · pouch", about: "Bamboo towel coins that open into a fresh face towel with a splash of water. Made for travel and the gym bag." }),
    P("Lumevina", "Silicone Face Scrubber", 14, 0, "Tools & accessories", { id: "lv-face-scrubber", hidden: true, size: "One scrubber", about: "Soft silicone bristles that work your cleanser in gently, and rinse clean and dry fast." }),
    P("Lumevina", "Reusable Cleansing Rounds", 16, 0, "Tools & accessories", { id: "lv-cleansing-rounds", hidden: true, size: "16 bamboo rounds · wash bag", about: "Soft bamboo rounds for toner and makeup removal. Toss them in the wash bag and reuse." }),

    /* ── Lumevina: the Personalized Skin Consultation, online or in person, $75 (a service; the shop shows it as a card after the first group of products, not as a product) ── */
    P("Lumevina", "Personalized Skin Consultation", 75, null, "Consults", { slug: "online-consult", kind: "consult", size: "Online or in person", about: "Meet with Evelyn to discuss your skin concerns and current routine, and get personalized guidance on products and next steps." }),
  ];

  /* may be HSA/FSA eligible (see hsa above): OTC acne drugs and broad-spectrum sunscreens, SPF 15+ */
  var HSA = ["fr-2-5pct-adv-acne-med", "fr-5pct-adv-acne-med", "fr-sulfur-spot-treatment", "fr-brilliant-defense-50",
    "fr-daily-spf-30", "fr-mineral-matte-spf-28", "fr-powdermineral-spf-50", "mx-spf-50-mineral-spf"];
  LIST.forEach(function (p) { if (HSA.indexOf(p.id) !== -1) p.hsa = true; });

  window.LUMEVINA_CATALOG = {
    asOf: "2026-11-28",
    /* the moment this count was entered: a count a browser saved before it is the previous recount and gives way to this
       one; one typed after it stands (js/inventory.js). Set it to now whenever the counts here change. */
    countedAt: "2026-11-30T04:18:58Z",
    brands: [FR, GM, MX, CI, FF, KX, DM, SV, "Lumevina"],
    /* in routine order: cleanse, tone, treat, moisturize, protect */
    categories: ["Cleansers", "Toners & mists", "Serums", "Acne & spot care", "Moisturizers", "Eye care", "Sun care", "Masks", "Supplements", "Tools & accessories", "More"],
    products: LIST,
    hsa: HSA
  };
})();
