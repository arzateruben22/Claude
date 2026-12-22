/* Damson. A made-up dinner restaurant: every name, price, hour and address here is sample data.

   Change a fact here and nowhere else, then run  node sites/core/tools/check-static.mjs sites/the-room
   to see whether index.html still says the same.

   Photos to take for a real room, all for the space after the menu. Nothing is drawn while there are none:
     the room from the door at 6 PM with the lights as guests see them (3:2)
     table 2 set for dinner, from standing height (4:5)
     one dish as it lands on the table (4:5)
     the pass, with hands and plates (3:2)
     the front from across the street at dusk (3:2) */
(function () {
  "use strict";

  /* The floor plan is 360 wide and 500 deep, street wall at the top. A plan is a table's top left corner, its size,
     and the sides that have chairs: l, r, t and b, one letter for each chair. The rest sit on a bench. */
  function table(n, where, min, max, x, y, w, h, chairs) {
    return { id: "t" + n, kind: "table", name: "Table " + n, where: where, seats: { min: min, max: max },
      plan: { x: x, y: y, w: w, h: h, round: chairs === "lrtb", chairs: chairs } };
  }
  function dish(id, group, name, desc, dollars) {
    return { id: id, group: group, name: name, desc: desc, priceCents: dollars * 100, sell: false, stock: null, taxable: true };
  }

  window.SHOP = {
    id: "the-room", name: "Damson", trade: "restaurant", demo: true,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+17145550163", phoneLabel: "(714) 555-0163", email: "tables@example.com", texts: false,
    address: { line1: "241 S Alder Row", city: "Orange", region: "CA", postal: "92866" }, mapsUrl: null,
    links: { manage: "account.html", account: "account.html", gift: "account.html", pay: "account.html" },

    hours: {
      0: ["17:00", "21:30"], 1: null, 2: ["17:00", "22:30"], 3: ["17:00", "22:30"], 4: ["17:00", "22:30"],
      5: ["17:00", "23:30"], 6: ["17:00", "23:30"]
    },
    closed: ["2026-12-25", "2027-01-01"],
    hoursOn: { "2026-12-24": ["16:00", "20:00"], "2026-12-31": ["17:00", "24:00"] },

    // The room, in the units of the plan. The page draws it and lights it from these numbers.
    room: {
      w: 360, h: 500,
      walls: { x: 8, y: 8, w: 344, h: 484 },
      door: { x: 20, y: 8, w: 42, side: "top" },
      windows: [{ x: 78, w: 54 }, { x: 158, w: 54 }, { x: 238, w: 54 }],
      benches: [{ x: 12, y: 120, w: 14, h: 250 }, { x: 12, y: 398, w: 14, h: 82 }, { x: 30, y: 466, w: 114, h: 14 }],
      stools: [140, 184, 228, 272, 316, 360].map(function (y) { return { x: 274, y: y, r: 13 }; }),
      marks: [{ x: 300, y: 118, w: 42, h: 264, name: "Bar" }, { x: 196, y: 404, w: 156, h: 88, name: "Kitchen" }]
    },
    // Where the sun is read from, and which way the street wall faces, in degrees from north.
    light: { lat: 33.79, lon: -117.85, streetFaces: 270 },

    resources: [
      table(1, "by the door", 1, 2, 78, 30, 54, 50, "lr"),
      table(2, "by the window", 1, 2, 158, 30, 54, 50, "lr"),
      table(3, "by the window", 1, 2, 238, 30, 54, 50, "lr"),
      table(4, "on the banquette", 1, 2, 30, 124, 54, 52, "r"),
      table(5, "on the banquette", 1, 2, 30, 186, 54, 52, "r"),
      table(6, "on the banquette", 1, 2, 30, 248, 54, 52, "r"),
      table(7, "on the banquette", 1, 2, 30, 310, 54, 52, "r"),
      table(8, "in the middle", 3, 4, 137, 121, 54, 54, "lrtb"),
      table(9, "in the middle", 3, 4, 137, 213, 54, 54, "lrtb"),
      table(10, "in the middle", 3, 4, 137, 305, 54, 54, "lrtb"),
      table(11, "the corner booth", 4, 6, 36, 402, 104, 54, "ttr")
    ],

    services: [{
      id: "dinner", name: "Dinner", group: "Tables", mode: "table", resourceKind: "table",
      minutes: 90, priceCents: 0, partyMin: 1, partyMax: 6, minutesByParty: [[2, 90], [4, 105], [6, 120]],
      lastStart: { 0: "20:30", 2: "21:00", 3: "21:00", 4: "21:00", 5: "22:00", 6: "22:00" },
      questions: [{ id: "note", label: "Birthday, allergy, high chair?", type: "long", required: false }]
    }],
    booking: { slotMinutes: 15, leadMinutes: 30, horizonDays: 45, holdMinutes: 8, moveHours: 3, moves: 2, contact: "email", maxUpcoming: 2 },
    policy: {
      type: "hold", holdPerGuestCents: 2000, holdLeadHours: 72, cancelHours: 3, graceMinutes: 15,
      lateFee: { perGuestCents: 2000 }, noShow: { perGuestCents: 2000 }, releaseOn: "arrived"
    },

    // sell: false keeps a dish on the menu and out of any order.
    items: [
      dish("bread-butter", "To start", "Seeded bread, cultured butter", "baked here each afternoon", 9),
      dish("chicories", "To start", "Chicories, anchovy, lemon", "breadcrumbs, a soft egg", 15),
      dish("beets-citrus", "To start", "Roasted beets and citrus", "cara cara orange, pistachio, ricotta", 17),
      dish("halibut-crudo", "To start", "Halibut crudo", "grapefruit, serrano, olive oil", 21),
      dish("lamb-ribs", "To start", "Lamb ribs", "damson glaze, sesame", 22),
      dish("ricotta-gnudi", "Mains", "Ricotta gnudi", "brown butter, squash, sage", 28),
      dish("roast-chicken", "Mains", "Half roast chicken", "bread salad, currants, mustard greens", 34),
      dish("rockfish", "Mains", "Rockfish", "white beans, clams, leeks", 36),
      dish("pork-chop", "Mains", "Pork chop", "braised cabbage, prunes", 38),
      dish("ribeye-two", "Mains", "Ribeye for two", "potatoes, horseradish, watercress", 96),
      dish("greens", "Sides", "Garlicky greens", "lemon, chile", 11),
      dish("potatoes", "Sides", "Crisp potatoes", "aioli", 11),
      dish("damson-tart", "After", "Damson jam tart", "damsons put up in September", 14),
      dish("olive-oil-cake", "After", "Olive oil cake", "tangerine", 13)
    ],

    gift: { amountsCents: [7500, 15000, 25000], minCents: 5000, maxCents: 50000, designs: [{ id: "linen", name: "Linen" }], expiresDays: null },
    tips: { percents: [18, 20, 22] },
    tax: { percent: 7.75, on: ["items"] },

    // Sentences with a fact in them. The page prints them where it says data-word.
    sayings: {
      menu: "Prices in dollars. We print a new menu most Wednesdays.",
      corkage: "Corkage is $30 a bottle, two at most.",
      service: "A 20 percent service charge is added for parties of six.",
      bar: "Six stools for walk-ins. You can order the whole menu there. Come at 5 or after 9 for the best chance.",
      groups: "Seven to fourteen people take the back half of the room, Tuesday to Thursday.",
      gift: "Good for dinner, any night. It doesn't expire.",
      parking: "The lot behind us is free after 5."
    },

    // What staff keep after a visit. Guests do not see these.
    visitFields: [
      { id: "likes", label: "Likes", type: "text", toClient: false },
      { id: "allergy", label: "Allergy to remember", type: "text", toClient: false }
    ],
    preferences: [{ id: "window", label: "Prefers the window" }, { id: "quiet", label: "Prefers a quiet table" }],
    alerts: { email: null, on: ["booking", "cancel"] },

    // How full a sample evening is, by the clock.
    seed: {
      busy: 0.7,
      // What sample guests type, and what staff keep after a visit. Most people have no allergy.
      words: ["We have theater tickets for 8.", "One of us walks with a cane, please no high table.", "First time here.", "We may be ten minutes late, sitter.", "Could we sit where it’s quiet?", "Two of us don’t drink."],
      answers: {
        note: ["It’s my mother’s 70th. She doesn’t know.", "One high chair, please.", "One of us can’t have sesame.", "Ten years married today.", "One of us is allergic to walnuts.", "A birthday, but please don’t sing."],
        likes: ["The corner table", "Sits at the window if there is one", "Red, nothing sweet", "Eats early, out by eight", "Still water, no ice", "Shares everything, wants extra plates"],
        allergy: [null, null, "Shellfish", null, "Walnuts", null]
      },
      load: { dinner: {
        weekday: { "17:00": 0.2, "18:00": 0.45, "18:30": 0.85, "19:30": 1, "20:15": 0.8, "21:00": 0.4 },
        weekend: { "17:00": 0.35, "18:00": 0.6, "18:30": 0.95, "20:30": 1, "21:15": 0.75, "22:00": 0.45 }
      } }
    },
    console: { accent: "#6B1D2E", ink: "#2B0A12", ground: "#F5EFE4", mark: null },
    demoPin: "2468",
    live: null
  };
})();
