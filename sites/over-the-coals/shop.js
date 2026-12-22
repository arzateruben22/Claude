/* Pinquito Barbecue Co. Sample data for a made-up business. */
(function () {
  const TIMES = ["11:30", "12:00", "12:30", "13:00", "16:00", "17:00", "17:30", "18:00"];
  const TERMS = { type: "deposit", depositPercent: 25, balanceHours: 168, cancelHours: 240, lateFee: "deposit", noShow: "deposit" };
  const EXTRAS = ["linguica", "extra-tritip", "mac", "strawberries", "lemonade", "plates"];
  const ask = (note) => [
    { id: "no-meat", label: "How many don’t eat meat?", type: "number", required: false },
    { id: "note", label: note, type: "long", required: false }
  ];
  // The four price steps for food alone. A way of serving adds the same amount to every step.
  const STEPS = [[20, 2600], [40, 2400], [75, 2200], [150, 2000]];
  const plus = (add, from) => STEPS.filter((s) => s[0] >= from).map(([n, c]) => [n, c + add]);
  // said: how the price line ends. title: how it reads in a sentence about the job. was: the same, last time.
  const way = (id, name, said, title, was, desc, add, min, address, note) => ({
    id, name, said, title, was, desc, group: "Catering", mode: "day", perDay: 2, dayPool: "jobs", leadDays: 12, minutes: 60, times: TIMES,
    priceCents: plus(add, min)[0][1], qty: { min, max: 300, step: 5, label: "people" }, tiers: plus(add, min),
    address, options: EXTRAS, questions: ask(note), policy: TERMS,
    // What the kitchen gets out for each person: the console adds a day’s jobs up from this. The same pounds as perHead below.
    prep: [{ id: "tri-tip", name: "tri-tip", unit: "lb", each: 0.45, round: 1 }, { id: "chicken", name: "chicken", unit: "pieces", each: 1, round: 1 }]
  });
  window.SHOP = {
    id: "over-the-coals", name: "Pinquito Barbecue Co.", trade: "restaurant", demo: true, tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+17145550127", phoneLabel: "(714) 555-0127", email: "catering@example.com", texts: false,
    address: { line1: "608 E Tanbark Ave", city: "Fullerton", region: "CA", postal: "92831" }, mapsUrl: null,
    links: { manage: "account.html", account: "account.html", order: "account.html", gift: "account.html", pay: "account.html" },
    hours: { 0: ["11:00", "18:00"], 1: null, 2: ["09:00", "18:30"], 3: ["09:00", "18:30"], 4: ["09:00", "18:30"], 5: ["11:00", "20:00"], 6: ["11:00", "20:00"] },
    closed: ["2026-12-25", "2027-01-01"],
    services: [
      way("pickup", "Picked up", "picked up hot in Fullerton", "picked up", "you picked it up", "Hot, in foil pans, from our door in Fullerton.", 0, 20, false, "Anything we should know?"),
      way("delivered", "We bring it", "brought to you", "brought to you", "we brought it", "We bring it hot, set out the table and leave. Within 15 miles.", 400, 20, true, "Gate code, stairs, where to park?"),
      way("cook-there", "We cook there", "cooked where you are", "cooked where you are", "we cooked there", "The pit comes to you with two of us. We need 20 by 10 feet outdoors and three hours. 40 people or more.", 1400, 40, true, "Gate code, stairs, where to park the pit?")
    ],
    // What one person gets, raw weight. The first screen, the price table and the roasts on the grate all read it.
    // roastLb: one roast on the grate stands for this many pounds. A client signs these numbers off before the site goes live.
    perHead: { tritipLb: 0.45, extraTritipLb: 0.25, chicken: 1, cookedYield: 0.7, roastLb: 2.25 },
    options: [
      { id: "linguica", name: "Linguiça", desc: "Two pieces each", priceCents: 350 },
      { id: "extra-tritip", name: "More tri-tip", desc: "Another quarter pound each", priceCents: 450 },
      { id: "mac", name: "Macaroni salad", priceCents: 200 },
      { id: "strawberries", name: "Strawberries and cream", priceCents: 375 },
      { id: "lemonade", name: "Lemonade", desc: "In a dispenser, with ice", priceCents: 225 },
      { id: "plates", name: "Plates, forks, napkins", priceCents: 95 }
    ],
    items: [
      { id: "tritip-sandwich", group: "Counter", name: "Tri-tip sandwich", desc: "On garlic bread, salsa on the side", priceCents: 1550, taxable: true, days: [0, 5, 6], stock: 60, prepMinutes: 1 },
      { id: "tritip-plate", group: "Counter", name: "Tri-tip plate", desc: "Beans, salad, garlic bread", priceCents: 2100, taxable: true, days: [0, 5, 6], stock: 60, prepMinutes: 1 },
      { id: "family-tray", group: "Counter", name: "Tray for six", desc: "3 lb of tri-tip, beans, salad, bread, salsa", priceCents: 9600, taxable: true, days: [0, 5, 6], stock: 12, prepMinutes: 4 },
      { id: "tritip-lb", group: "Counter", name: "Tri-tip by the pound", desc: "Sliced or whole", priceCents: 2700, taxable: true, days: [0, 5, 6], stock: 25, prepMinutes: 1 },
      { id: "beans-quart", group: "Counter", name: "Pinquito beans, a quart", priceCents: 1200, taxable: true, days: [0, 5, 6], stock: 20, prepMinutes: 0 }
    ],
    zones: [{ id: "near", name: "Within 15 miles", zips: ["926", "927", "928", "906", "907"] }],
    booking: { leadMinutes: 0, horizonDays: 365, holdMinutes: 15, moveHours: 240, moves: 1, contact: "email", maxUpcoming: 6 },
    order: { leadMinutes: 30, slotMinutes: 15, perSlot: 6, baseMinutes: 15, perItemMinutes: 1, maxCents: 60000, maxQty: 12, holdMinutes: 8, aheadDays: 2, firstNumber: 1,
             hours: { 0: ["11:00", "17:00"], 1: null, 2: null, 3: null, 4: null, 5: ["11:00", "19:00"], 6: ["11:00", "19:00"] } },
    tax: { percent: 7.75, on: ["items", "services"] }, tips: { percents: [] },
    gift: { amountsCents: [5000, 10000, 20000], minCents: 2500, maxCents: 50000, designs: [{ id: "coals", name: "Coals" }], expiresDays: null },
    codes: [{ code: "SCHOOL5", percent: 5, on: "booking", minCents: 100000, until: null, once: false }],
    visitFields: [{ id: "leftover", label: "What was left over", type: "choice", choices: ["Nothing", "One pan", "Two pans"], toClient: true }],
    alerts: { email: null, on: ["booking", "cancel", "order"] },
    // The sample customers: what they type with a catering booking and with an order, and what we wrote after the job. Only the demo reads it.
    seed: {
      words: {
        orders: ["Sauce on the side, please.", "Extra napkins. It’s the kids.", "Slice the tri-tip thin.", "We’ll eat at the picnic tables.", "My husband picks up, his name is on the order.", "End cuts if you have them."],
        "*": ["It’s for my dad’s 70th.", "Two of the guests can’t have dairy.", "We’ll have our own plates.", "It’s a school event, we need a receipt.", "Lunch is at noon sharp.", "Can we add ten people a week before?", "Last year’s was great. The same again."]
      },
      answers: {
        "no-meat": [2, 4, 0, 6, 3],
        note: {
          pickup: ["Coming with a pickup truck, two of us can carry.", "Please label the beans, one pan has no bacon."],
          delivered: ["Gate code is 0000. Park by the garage.", "Second floor, there is an elevator on the left.", "Ring at the side door, the front one sticks."],
          "cook-there": ["The driveway is flat and 30 feet long. Park the pit there.", "Side gate is 10 feet wide. Hose and power are by the patio.", "Park on the street until 10, then the lot is ours."]
        },
        leftover: ["Nothing", "One pan", "Nothing", "Nothing", "Two pans"]
      }
    },
    console: { accent: "#A3160F", ink: "#17120D", ground: "#FFF6E0", mark: null }, demoPin: "2468", live: null,
    // How to find the place, in words: one line for catering, one for the counter.
    directions: ["Catering pickups use the red door on the alley side.", "The counter window faces Tanbark Ave."],
    // Photos of a real shop go here as { src, w, h, alt }. A photo that is not set is not drawn, and its space is not kept.
    //   grate   the grate full of tri-tip from the side, flame visible, 3:2. Above "How a job goes".
    //   wheel   hands on the wheel, 4:5. Beside the drawing of the pit.
    //   plate   one plate as served, from above, 1:1. Beside the counter.
    //   event   the pit set up at an event before the guests arrive, 3:2.
    //   crew    the crew working, 3:2.
    photos: { grate: null, wheel: null, plate: null, event: null, crew: null }
  };
})();
