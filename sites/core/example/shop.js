/* The example shop. Everything in it is made up.

   All the facts of the shop live here and nowhere else. API.md section 4 explains every field.
   index.html repeats the names, prices and hours for people without JavaScript;
   node sites/core/tools/check-static.mjs sites/core/example fails when they drift apart. */
window.SHOP = {
  id: "example-shop",
  name: "Example Shop",
  trade: "barber",
  demo: true,
  tz: "America/Los_Angeles",
  currency: "USD",
  locale: "en-US",
  phone: "+15550100199",
  phoneLabel: "(555) 010-0199",
  email: "hello@example.com",
  address: { line1: "1 Example Street", city: "Torrance", region: "CA", postal: "90501" },

  // Which page opens each emailed link. account.html takes four of them: see app.js.
  links: { manage: "account.html", account: "account.html", order: "order.html", gift: "gift.html", pass: "gift.html", pay: "account.html" },

  hours: {
    0: ["10:00", "18:00"], 1: null, 2: ["09:00", "21:00"], 3: ["09:00", "21:00"], 4: ["09:00", "21:00"], 5: ["09:00", "21:00"], 6: ["09:00", "21:00"]
  },

  resources: [
    { id: "ana", kind: "staff", name: "Ana", services: ["cut", "beard"] },
    { id: "ben", kind: "staff", name: "Ben", services: ["cut", "beard"], hours: { 2: ["12:00", "20:00"], 3: ["12:00", "20:00"], 5: ["12:00", "20:00"], 6: ["09:00", "16:00"] } },
    { id: "table-1", kind: "table", name: "Table 1", seats: { min: 1, max: 2 } },
    { id: "table-2", kind: "table", name: "Table 2", seats: { min: 2, max: 6 } }
  ],

  services: [
    // Half is paid when booking.
    { id: "cut", name: "Haircut", minutes: 45, priceCents: 4500, policy: { type: "deposit", depositPercent: 50, cancelHours: 24, lateFee: "deposit", noShow: "deposit" } },
    // Nothing is paid when booking, but a card is kept. A form is filled in before the visit.
    { id: "beard", name: "Beard trim", minutes: 30, priceCents: 3000, forms: ["skin"], policy: { type: "card", cancelHours: 24, lateFee: { cents: 1500 }, noShow: { percent: 100 } },
      questions: [{ id: "length", label: "How short?", type: "choice", choices: ["Short", "Medium", "Long"], required: true }] },
    // A table. $50 is held on the card and let go after dinner.
    { id: "dinner", name: "Table for dinner", mode: "table", resourceKind: "table", minutesByParty: [[2, 90], [6, 120]], priceCents: 0, partyMin: 1, partyMax: 6, only: { days: [2, 3, 4, 5, 6], from: "17:00", to: "20:00" },
      policy: { type: "hold", holdCents: 5000, holdLeadHours: 72, cancelHours: 24, lateFee: { cents: 2500 }, noShow: "hold" } }
  ],

  items: [
    { id: "coffee", name: "Coffee", priceCents: 400, prepMinutes: 3 },
    { id: "cake", name: "Slice of cake", priceCents: 650, stock: 12, prepMinutes: 1 }
  ],
  order: { leadMinutes: 10, slotMinutes: 10, perSlot: 6, baseMinutes: 5, perItemMinutes: 1, aheadDays: 1, firstNumber: 1 },

  packs: [{ id: "five-cuts", name: "Five haircuts", priceCents: 20000, serviceId: "cut", count: 5, expiresDays: 365 }],
  gift: { amountsCents: [2500, 5000, 10000], minCents: 1000, maxCents: 50000 },
  tips: { percents: [15, 18, 20] },

  forms: [{ id: "skin", name: "Skin questions", version: 1, sign: true, fields: [
    { id: "allergies", label: "Any allergies?", type: "long", required: true },
    { id: "first", label: "This is my first shave here", type: "check", required: false }
  ] }],

  booking: { slotMinutes: 30, leadMinutes: 60, horizonDays: 30, holdMinutes: 10, moves: 2, contact: "email" },
  policy: { type: "none" },
  alerts: { email: "hello@example.com", on: ["booking", "cancel", "order"] },
  demoPin: "2468",
  live: null
};
