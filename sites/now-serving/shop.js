/* Ostuni Bros. Delicatessen, a made-up business. Every name, price, hour and address here is a sample.

   Photos: none are listed because none exist. Nothing on the site leaves room for one. To take when there is a shop:
     the counter at noon with the number sign in frame, from the door (4:5)
     The Italian cut in half on deli paper (5:3)
     the pickup shelf with bags on it (5:3)
     the people behind the counter, working (4:5)
     the storefront from across the street, in daylight (5:3) */
(function () {
  // Choice rules, written once. The core wants the whole group on every item that uses it.
  const BREAD = { id: "bread", name: "Bread", min: 0, max: 1, options: ["seeded", "no-bread"] };
  const PEPPERS = { id: "peppers", name: "Peppers", min: 0, max: 1, options: ["hot-peppers", "no-peppers"] };
  const LEAVE = { id: "leave-off", name: "Leave off", min: 0, max: 4, options: ["no-lettuce", "no-tomato", "no-onion", "no-oil"] };
  const COLD = { id: "extras", name: "Add", min: 0, max: 4, options: ["x-meat", "x-cheese", "x-avocado", "x-mozz"] };
  const HOT = { id: "extras", name: "Add", min: 0, max: 2, options: ["x-sauce", "x-provolone"] };
  const CUT = { id: "cut", name: "How should we slice it?", min: 0, max: 1, options: ["shaved", "thin", "sandwich-cut"] };
  const all = (groups) => groups.flatMap((g) => g.options);
  const sandwich = (id, group, name, desc, small, largeAdd, extra) => {
    const groups = group === "Cold sandwiches" ? [BREAD, PEPPERS, LEAVE, COLD] : [BREAD, PEPPERS, HOT];
    return Object.assign({ id, group, name, desc, priceCents: small, variants: ["size"], variantAdds: { large: { addCents: largeAdd } }, pool: "rolls",
      groups, options: all(groups), taxable: group === "Hot sandwiches", prepMinutes: group === "Hot sandwiches" ? 4 : 2 }, extra);
  };
  const cold = (...a) => sandwich(a[0], "Cold sandwiches", ...a.slice(1)), hot = (...a) => sandwich(a[0], "Hot sandwiches", ...a.slice(1));
  const tub = (id, name, cents, pint) => ({ id, group: "Sides", name, priceCents: cents, variants: ["tub"], variantAdds: { pint: { addCents: pint } }, taxable: false, prepMinutes: 1 });
  const pound = (id, name, cents, half, lb) => ({ id, group: "By the pound", name, priceCents: cents, variants: ["weight"], variantAdds: { half: { addCents: half }, pound: { addCents: lb } },
    groups: [CUT], options: CUT.options, taxable: false, prepMinutes: 1 });
  const one = (id, group, name, cents, taxable, extra) => Object.assign({ id, group, name, priceCents: cents, taxable, prepMinutes: 0 }, extra);
  const free = (id, name) => ({ id, name, priceCents: 0 });

  window.SHOP = {
    id: "now-serving", name: "Ostuni Bros. Delicatessen", trade: "restaurant", demo: true, tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+17145550146", phoneLabel: "(714) 555-0146", email: "counter@example.com", texts: false,
    address: { line1: "218 Palmetto Row", city: "Orange", region: "CA", postal: "92866" }, mapsUrl: null,
    links: { manage: "account.html", account: "account.html", order: "index.html", gift: "account.html", pay: "account.html" },
    hours: { 0: ["10:00", "15:00"], 1: null, 2: ["09:30", "18:00"], 3: ["09:30", "18:00"], 4: ["09:30", "18:00"], 5: ["09:30", "18:00"], 6: ["09:00", "17:00"] },
    closed: ["2026-12-25", "2027-01-01"], hoursOn: { "2026-12-24": ["09:00", "15:00"], "2026-12-31": ["09:00", "15:00"] },
    services: [],
    order: { leadMinutes: 10, slotMinutes: 5, perSlot: 2, baseMinutes: 6, perItemMinutes: 1, minCents: 0, maxCents: 40000, maxQty: 20, holdMinutes: 10, aheadDays: 2, firstNumber: 1,
             hours: { 0: ["10:00", "14:40"], 1: null, 2: ["09:30", "17:40"], 3: ["09:30", "17:40"], 4: ["09:30", "17:40"], 5: ["09:30", "17:40"], 6: ["09:00", "16:40"] } },
    pools: [{ id: "rolls", name: "rolls", stock: 100, showLeft: true }],
    variants: [
      { id: "size", name: "Size", choices: [{ id: "small", name: "Small", addCents: 0 }, { id: "large", name: "Large", addCents: 500 }] },
      { id: "tub", name: "Size", choices: [{ id: "half-pint", name: "Half pint", addCents: 0 }, { id: "pint", name: "Pint", addCents: 350 }] },
      { id: "weight", name: "Weight", choices: [{ id: "quarter", name: "¼ lb", addCents: 0 }, { id: "half", name: "½ lb", addCents: 400 }, { id: "pound", name: "1 lb", addCents: 1100 }] }
    ],
    options: [
      free("seeded", "Seeded roll"), free("no-bread", "No bread, over greens"), free("hot-peppers", "Hot peppers, not mild"), free("no-peppers", "No peppers"),
      free("no-lettuce", "No lettuce"), free("no-tomato", "No tomato"), free("no-onion", "No onion"), free("no-oil", "No oil and vinegar"),
      { id: "x-meat", name: "Extra meat", priceCents: 400 }, { id: "x-cheese", name: "Extra cheese", priceCents: 150 }, { id: "x-avocado", name: "Avocado", priceCents: 200 }, { id: "x-mozz", name: "Fresh mozzarella", priceCents: 250 },
      { id: "x-sauce", name: "Extra sauce on the side", priceCents: 75 }, { id: "x-provolone", name: "Provolone", priceCents: 150 },
      free("shaved", "Shaved"), free("thin", "Thin"), free("sandwich-cut", "Sandwich cut")
    ],
    items: [
      cold("cs-01", "The Italian", "Mortadella, capicola, Genoa salami, provolone, dressed", 1195, 500),
      cold("cs-02", "Turkey & Provolone", "Oven turkey sliced to order, provolone, dressed", 1095, 500),
      cold("cs-03", "Roast Beef & Cheddar", "Rare roast beef, sharp cheddar, horseradish mayo, dressed", 1250, 500),
      cold("cs-04", "Prosciutto & Mozzarella", "Prosciutto di Parma, fresh mozzarella, basil, olive oil", 1350, 545),
      cold("cs-05", "Caprese", "Fresh mozzarella, tomato, basil, balsamic. No meat", 1050, 445),
      cold("cs-06", "Tuna & Hot Peppers", "Olive-oil tuna, hot pepper spread, red onion", 1095, 455),
      hot("hs-07", "Meatball Parm", "Beef and pork meatballs, red sauce, provolone", 1250, 500),
      hot("hs-08", "Chicken Cutlet", "Breaded cutlet, broccoli rabe, sharp provolone", 1350, 500),
      hot("hs-09", "Sausage & Peppers", "Sweet sausage, roasted peppers and onions", 1250, 500),
      hot("hs-10", "Eggplant Parm", "Fried eggplant, red sauce, provolone. No meat", 1195, 500),
      hot("hs-11", "Friday Roast Pork", "Roast pork, sharp provolone, long hot peppers", 1395, 500, { days: [5], stock: 12, showLeft: true, pool: null }),
      tub("sd-01", "Macaroni salad", 450, 350), tub("sd-02", "Potato salad", 450, 350), tub("sd-03", "Marinated olives", 550, 400), tub("sd-04", "Giardiniera", 500, 400),
      one("sd-05", "Sides", "Bag of chips", 225, false),
      pound("lb-01", "Mortadella", 425, 370, 1070), pound("lb-02", "Genoa salami", 475, 420, 1220), pound("lb-03", "Hot capicola", 525, 470, 1370),
      pound("lb-04", "Prosciutto di Parma", 950, 845, 2450), pound("lb-05", "Oven turkey", 450, 400, 1145), pound("lb-06", "Sharp provolone", 375, 320, 920),
      one("dr-01", "Drinks and sweets", "San Pellegrino Aranciata, can", 275, true), one("dr-02", "Drinks and sweets", "Mexican Coke, bottle", 350, true),
      one("dr-03", "Drinks and sweets", "Bottled water", 200, false), one("dr-04", "Drinks and sweets", "House iced tea, 16 oz", 325, false),
      one("sw-01", "Drinks and sweets", "Cannoli, filled to order", 450, false, { stock: 9, showLeft: true, prepMinutes: 1 }),
      one("sw-02", "Drinks and sweets", "Rainbow cookie", 300, false), one("sw-03", "Drinks and sweets", "Pizzelle, bag of 6", 500, false)
    ],
    tax: { percent: 7.75, on: ["items"] }, tips: { percents: [10, 15, 20] },
    gift: { amountsCents: [2500, 5000, 10000], minCents: 2500, maxCents: 25000, designs: [{ id: "tile", name: "Tile" }], expiresDays: null },
    codes: [{ code: "TILE10", percent: 10, on: "any", minCents: 0, until: null, once: true }],
    // words: what sample customers type with an order.
    seed: { line: { serving: 46, waiting: 5 }, busy: 0.6, clients: 40, gifts: 6,
      words: ["Cut them in half, please.", "Extra napkins.", "Wrap them one by one and write the names on.", "Oil and vinegar on the side.", "My brother is picking up.", "Slice the salami thin.", "Put the hot peppers in a cup.", "No bag needed."] },
    // The site's own fields. quick: the changes people ask for most, shown first. tell: what the strip over the board counts, after the rolls.
    quick: ["hot-peppers", "no-onion", "x-avocado", "x-provolone", "x-sauce"],
    tell: ["hs-11", "sw-01"],
    alerts: { email: null, on: ["order", "cancel"] },
    console: { accent: "#15181A", ink: "#15181A", ground: "#F6F7F4", mark: null }, demoPin: "2468", live: null
  };
})();
