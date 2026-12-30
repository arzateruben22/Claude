/* Skylark Hand Car Wash: every fact on the site, once.

   A made-up business. The prices, hours, address and phone number are samples.
   Money is in cents, times of day are "HH:MM" in the shop's zone, and an id never changes
   once a code has been sold with it. The shape is described in sites/core/API.md, section 4.
   The fields under `site` are read by this site only. */
window.SHOP = {
  id: "lane-board", name: "Skylark Hand Car Wash", trade: "carcare",
  demo: true, preview: false,
  tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
  phone: "+18185550137", phoneLabel: "(818) 555-0137", email: "skylark@example.com",
  address: { line1: "6210 Larkin Boulevard", line2: "", city: "Van Nuys", region: "CA", postal: "91411" },
  mapsUrl: null, privacyUrl: null, reviewUrl: null,
  texts: false,
  links: { manage: "", account: "account.html", order: "", gift: "pass.html", pass: "pass.html", pay: "account.html" },

  hours: { 0: ["08:00","17:00"], 1: ["08:00","18:00"], 2: ["08:00","18:00"], 3: ["08:00","18:00"], 4: ["08:00","18:00"], 5: ["08:00","18:00"], 6: ["08:00","18:00"] },
  closed: ["2026-12-25", "2027-01-01"],

  resources: [],
  variants: [
    { id: "size", name: "Your car", choices: [
      { id: "car", name: "Car", addCents: 0 },
      { id: "suv", name: "SUV or truck", addCents: 400 },
      { id: "oversize", name: "Oversize", desc: "3-row SUV, lifted truck, van", addCents: 800 }
    ] }
  ],
  services: [],
  items: [
    { id: "w1", name: "Express", group: "Washes", desc: "Hand wash, wheels, towel dry", priceCents: 1900, prepMinutes: 10,
      variants: ["size"], options: ["wax", "mats", "leather", "bug"], taxable: false },
    { id: "w2", name: "Wash & Vacuum", group: "Washes", desc: "No. 1, plus vacuum, windows, dash", priceCents: 2900, prepMinutes: 18,
      variants: ["size"], options: ["wax", "mats", "leather", "bug"], taxable: false },
    { id: "w3", name: "Full Service", group: "Washes", desc: "No. 2, plus foam, tire shine, door jambs", priceCents: 3900, prepMinutes: 25,
      variants: ["size"], options: ["wax", "mats", "leather", "bug"], taxable: false },
    { id: "w4", name: "The Works", group: "Washes", desc: "No. 3, plus hand wax and shampooed mats", priceCents: 5900, prepMinutes: 45,
      variants: ["size"], options: ["leather", "bug"], taxable: false }
  ],
  options: [
    { id: "wax", name: "Hand wax", priceCents: 2000, minutes: 15 },
    { id: "mats", name: "Mat shampoo", priceCents: 1000, minutes: 8 },
    { id: "leather", name: "Leather conditioner", priceCents: 1500, minutes: 8 },
    { id: "bug", name: "Bug and tar removal", priceCents: 1200, minutes: 6 }
  ],

  tax: { percent: 0, on: [] },
  tips: { percents: [10, 15, 20] },
  policy: { type: "none" },

  // Five washes for the price of four. One code with five uses.
  packs: [
    { id: "book-1-car", name: "Five No. 1 washes, car", priceCents: 7600, serviceId: "w1", count: 5, expiresDays: null, asCode: true },
    { id: "book-1-suv", name: "Five No. 1 washes, SUV or truck", priceCents: 9200, serviceId: "w1", count: 5, expiresDays: null, asCode: true },
    { id: "book-1-oversize", name: "Five No. 1 washes, oversize", priceCents: 10800, serviceId: "w1", count: 5, expiresDays: null, asCode: true },
    { id: "book-2-car", name: "Five No. 2 washes, car", priceCents: 11600, serviceId: "w2", count: 5, expiresDays: null, asCode: true },
    { id: "book-2-suv", name: "Five No. 2 washes, SUV or truck", priceCents: 13200, serviceId: "w2", count: 5, expiresDays: null, asCode: true },
    { id: "book-2-oversize", name: "Five No. 2 washes, oversize", priceCents: 14800, serviceId: "w2", count: 5, expiresDays: null, asCode: true },
    { id: "book-3-car", name: "Five No. 3 washes, car", priceCents: 15600, serviceId: "w3", count: 5, expiresDays: null, asCode: true },
    { id: "book-3-suv", name: "Five No. 3 washes, SUV or truck", priceCents: 17200, serviceId: "w3", count: 5, expiresDays: null, asCode: true },
    { id: "book-3-oversize", name: "Five No. 3 washes, oversize", priceCents: 18800, serviceId: "w3", count: 5, expiresDays: null, asCode: true },
    { id: "book-4-car", name: "Five No. 4 washes, car", priceCents: 23600, serviceId: "w4", count: 5, expiresDays: null, asCode: true },
    { id: "book-4-suv", name: "Five No. 4 washes, SUV or truck", priceCents: 25200, serviceId: "w4", count: 5, expiresDays: null, asCode: true },
    { id: "book-4-oversize", name: "Five No. 4 washes, oversize", priceCents: 26800, serviceId: "w4", count: 5, expiresDays: null, asCode: true }
  ],
  // One car, one wash a day.
  plans: [
    { id: "month-1-car", name: "No. 1 all month, car", priceCents: 3900, interval: "month", serviceId: "w1", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-1-suv", name: "No. 1 all month, SUV or truck", priceCents: 4400, interval: "month", serviceId: "w1", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-1-oversize", name: "No. 1 all month, oversize", priceCents: 4900, interval: "month", serviceId: "w1", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-2-car", name: "No. 2 all month, car", priceCents: 5500, interval: "month", serviceId: "w2", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-2-suv", name: "No. 2 all month, SUV or truck", priceCents: 6000, interval: "month", serviceId: "w2", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-2-oversize", name: "No. 2 all month, oversize", priceCents: 6500, interval: "month", serviceId: "w2", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-3-car", name: "No. 3 all month, car", priceCents: 6900, interval: "month", serviceId: "w3", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-3-suv", name: "No. 3 all month, SUV or truck", priceCents: 7400, interval: "month", serviceId: "w3", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-3-oversize", name: "No. 3 all month, oversize", priceCents: 7900, interval: "month", serviceId: "w3", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-4-car", name: "No. 4 all month, car", priceCents: 9900, interval: "month", serviceId: "w4", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-4-suv", name: "No. 4 all month, SUV or truck", priceCents: 10400, interval: "month", serviceId: "w4", perPeriod: null, perDay: 1, asCode: true },
    { id: "month-4-oversize", name: "No. 4 all month, oversize", priceCents: 10900, interval: "month", serviceId: "w4", perPeriod: null, perDay: 1, asCode: true }
  ],

  gift: { amountsCents: [2500, 3900, 5900, 10000], minCents: 1000, maxCents: 30000, services: [], designs: [{ id: "plain", name: "Plain" }], expiresDays: null },
  codes: [{ code: "NEIGHBOR", cents: 500, on: "code", minCents: 0, until: null, once: true }],
  deals: [{ id: "early", name: "Early bird", cents: 400, on: "items", days: [2, 3, 4], from: "08:00", to: "09:00" }],
  passes: { selfRefund: true, prefix: "SKY" },
  queue: { lanes: [{ id: "paid", name: "Paid ahead" }, { id: "a", name: "Pay here" }, { id: "b", name: "Pay here" }], perItemMinutes: 3, sample: true },

  preferences: [
    { id: "no-scent", label: "No air freshener" },
    { id: "no-shine", label: "No tire shine" }
  ],
  alerts: { email: null, on: ["order"] },
  console: { accent: "#14254F", ink: "#14254F", ground: "#FFF6E0", mark: null },
  demoPin: "2468",
  live: null,

  site: {
    numbers: { w1: 1, w2: 2, w3: 3, w4: 4 },
    get: {
      w1: ["Hand wash", "Wheels and rims", "Towel dry"],
      w2: ["Everything in No. 1", "Vacuum of seats, carpet and trunk", "Windows inside and out", "Dash wiped"],
      w3: ["Everything in No. 2", "Pink foam conditioner", "Tire shine", "Door jambs"],
      w4: ["Everything in No. 3", "Wax put on by hand", "Mats shampooed", "Leather or vinyl wiped down"]
    },
    // One sentence on what each number adds over the one before.
    over: {
      w1: "The outside only. Good between proper washes.",
      w2: "Over a No. 1 you get the vacuum, the windows inside and a wiped dash.",
      w3: "Over a No. 2 you get the pink foam conditioner, tire shine and clean door jambs. Same vacuum.",
      w4: "Over a No. 3 you get a coat of wax put on by hand and your mats shampooed. Allow 45 minutes."
    },
    // Extras a wash already includes. Picking that wash takes them off the bill and says so.
    included: { w4: ["wax", "mats"] },
    tipChoices: [200, 300, 500],
    lastCarMinutes: 15,
    lastWorksMinutes: 60,
    quiet: "Quietest on weekdays, 8 to 10 AM.",
    // The section "On the lot" appears when there is at least one: { src, alt, w, h, wash: "w3" }
    photos: []
  }
};
