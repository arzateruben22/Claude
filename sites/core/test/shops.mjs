/* Four made-up shops for the tests, one per trade. Between them they use every
   feature shop.js has. Not shown to anyone: the sites have their own shop.js.

   Each call gives a fresh copy, so a test may change what it gets:

     import { barber, carcare, restaurant, spa, all } from "./shops.mjs";
     const shop = barber();
     shop.policy.cancelHours = 48;

   Prices are round on purpose, so that a test can say its arithmetic in a comment. */

const WEEK = { 0: null, 1: null, 2: ["10:00", "19:00"], 3: ["10:00", "19:00"], 4: ["10:00", "19:00"], 5: ["10:00", "19:00"], 6: ["08:00", "16:00"] };

/* A barbershop: two chairs, a half-price deposit, add-ons, a cut that comes in a pack. */
export function barber() {
  return {
    id: "test-barber", name: "Test Barbers", trade: "barber", demo: true,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+15550100100", phoneLabel: "(555) 010-0100", email: "desk@example.com",
    address: { line1: "1 Sample Street", city: "Torrance", region: "CA", postal: "90501" },
    links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },
    hours: { ...WEEK },
    closed: ["2027-01-01"],
    hoursOn: { "2026-12-24": ["10:00", "14:00"] },
    resources: [
      { id: "ana", kind: "staff", name: "Ana", services: ["cut", "fade", "shave", "kids"], priceCents: { fade: 5000 } },
      { id: "ben", kind: "staff", name: "Ben", services: ["cut", "fade", "kids"], hours: { 2: null, 3: ["12:00", "19:00"], 4: ["12:00", "19:00"], 5: ["12:00", "19:00"], 6: ["08:00", "16:00"] } }
    ],
    services: [
      { id: "cut", name: "Haircut", group: "Cuts", minutes: 30, priceCents: 4000, options: ["beard", "wash"], againDays: 28 },
      { id: "fade", name: "Skin fade", group: "Cuts", minutes: 45, priceCents: 4500, buffer: { before: 0, after: 5 }, options: ["beard"] },
      { id: "shave", name: "Hot towel shave", group: "Beard", minutes: 40, priceCents: 4000, resources: ["ana"], policy: { type: "card", lateFee: { percent: 50 }, noShow: { percent: 100 }, cancelHours: 24 } },
      { id: "kids", name: "Kids cut", group: "Cuts", minutes: 25, priceCents: 3000, policy: { type: "none" } },
      { id: "early", name: "Early cut", group: "Cuts", minutes: 30, priceCents: 5000, only: { days: [6], from: "08:00", to: "09:30" }, hidden: false }
    ],
    options: [
      { id: "beard", name: "Beard trim", priceCents: 1000, minutes: 10 },
      { id: "wash", name: "Wash", priceCents: 500, minutes: 5 }
    ],
    booking: { slotMinutes: 15, leadMinutes: 60, horizonDays: 30, holdMinutes: 10, moves: 2, contact: "either" },
    policy: { type: "deposit", depositPercent: 50, cancelHours: 24, lateFee: "deposit", noShow: "deposit" },
    tips: { percents: [15, 18, 20] },
    gift: { amountsCents: [2500, 5000, 10000], minCents: 1000, maxCents: 50000, services: ["cut"], designs: [{ id: "plain", name: "Plain" }], expiresDays: null },
    packs: [{ id: "five-cuts", name: "Five haircuts", priceCents: 18000, serviceId: "cut", count: 5, expiresDays: 365 }],
    codes: [
      { code: "FIRST10", percent: 10, on: "any", minCents: 0, until: null, once: true },
      { code: "FIVEOFF", cents: 500, on: "booking", minCents: 3000, until: "2027-12-31", once: false }
    ],
    visitFields: [{ id: "guard", label: "Guard used", type: "text", toClient: true }, { id: "private", label: "For next time", type: "long", toClient: false }],
    alerts: { email: "desk@example.com", on: ["booking", "cancel", "order"] },
    reviewUrl: "https://example.com/review",
    demoPin: "2468", live: null
  };
}

/* Car care: a van with zones and vehicle sizes, a paint job over several days, a
   wash sold ahead with a live line, a wash club with a pass. */
export function carcare() {
  return {
    id: "test-carcare", name: "Test Detailing", trade: "carcare", demo: true,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+15550100200", phoneLabel: "(555) 010-0200", email: "desk@example.com",
    address: { line1: "2 Sample Avenue", city: "Gardena", region: "CA", postal: "90247" },
    links: { manage: "account.html", account: "account.html", pass: "pass.html", pay: "account.html" },
    hours: { 0: null, 1: ["08:00", "18:00"], 2: ["08:00", "18:00"], 3: ["08:00", "18:00"], 4: ["08:00", "18:00"], 5: ["08:00", "18:00"], 6: ["08:00", "14:00"] },
    resources: [
      { id: "van-1", kind: "van", name: "Van 1", zoneDays: { 1: ["north"], 2: ["south"], 3: ["north"], 4: ["south"], 5: ["north", "south"] } },
      { id: "bay-1", kind: "bay", name: "Bay 1" },
      { id: "bay-2", kind: "bay", name: "Bay 2", services: ["paint"] }
    ],
    zones: [{ id: "north", name: "Torrance", zips: ["90501", "9050"] }, { id: "south", name: "Long Beach", zips: ["908"] }],
    variants: [{ id: "size", name: "Vehicle", choices: [{ id: "sedan", name: "Sedan or coupe", addCents: 0, addMinutes: 0 }, { id: "suv", name: "SUV", addCents: 3000, addMinutes: 30 }, { id: "truck", name: "Truck", addCents: 4000, addMinutes: 45 }] }],
    services: [
      { id: "full", name: "Full detail", group: "At your place", minutes: 180, priceCents: 22000, resourceKind: "van", variants: ["size"], options: ["pet-hair"], vehicle: true, address: true,
        questions: [{ id: "water", label: "Is there a tap we can use?", type: "check", required: false }, { id: "marks", label: "Mark the damage", type: "map", required: false }] },
      { id: "inside", name: "Inside only", group: "At your place", minutes: 90, priceCents: 12000, resourceKind: "van", variants: ["size"], variantAdds: { suv: { addCents: 2000, addMinutes: 20 } }, vehicle: true, address: true },
      { id: "paint", name: "Paint correction", group: "At the shop", mode: "days", days: 2, dropOff: "08:00", pickUp: "17:00", minutes: 960, priceCents: 90000, from: true, resourceKind: "bay", resources: ["bay-1", "bay-2"], options: ["coating"], vehicle: true, policy: { depositPercent: 25 } }
    ],
    options: [{ id: "pet-hair", name: "Pet hair", priceCents: 4000, minutes: 30 }, { id: "coating", name: "Ceramic coating", priceCents: 60000, minutes: 0, addDays: 1 }],
    items: [
      { id: "wash-basic", name: "Basic wash", group: "Washes", priceCents: 1500, taxable: false },
      { id: "wash-best", name: "Best wash", group: "Washes", priceCents: 2800, taxable: false },
      { id: "book-ten", name: "Vacuum tokens", group: "Extras", priceCents: 100, tiers: [[10, 80]], qty: { min: 1, max: 50, step: 1, label: "tokens" }, taxable: false }
    ],
    plans: [
      { id: "club", name: "Wash club", priceCents: 3900, interval: "month", serviceId: null, perPeriod: null, perDay: 1, asCode: true, includes: ["Best wash once a day"] },
      { id: "club-basic", name: "Basic club", priceCents: 2400, interval: "month", serviceId: null, perPeriod: null, perDay: 1, asCode: true, includes: ["Basic wash once a day"] }
    ],
    passes: { selfRefund: true, prefix: "TST" },
    queue: { lanes: [{ id: "paid", name: "Paid ahead" }, { id: "walk", name: "Drive up" }], perItemMinutes: 6, sample: false },
    booking: { slotMinutes: 30, leadMinutes: 120, horizonDays: 45, holdMinutes: 10, moves: 2, travelMinutes: 30, contact: "either" },
    policy: { type: "card", cancelHours: 24, lateFee: { cents: 5000 }, noShow: { percent: 50 } },
    tips: { percents: [10, 15, 20] },
    preferences: [{ id: "no-scent", label: "No air freshener" }],
    visitFields: [{ id: "found", label: "What I found", type: "long", toClient: true }],
    alerts: { email: "desk@example.com", on: ["booking", "cancel"] },
    demoPin: "2468", live: null
  };
}

/* A restaurant: a menu with choices, shared stock and tax, tables with a hold per
   guest, catering paid in two parts, an early price. */
export function restaurant() {
  return {
    id: "test-kitchen", name: "Test Kitchen", trade: "restaurant", demo: true,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+15550100300", phoneLabel: "(555) 010-0300", email: "desk@example.com",
    address: { line1: "3 Sample Road", city: "Anaheim", region: "CA", postal: "92805" },
    links: { manage: "account.html", account: "account.html", order: "order.html", pay: "account.html" },
    hours: { 0: ["09:00", "21:00"], 1: null, 2: ["11:00", "22:00"], 3: ["11:00", "22:00"], 4: ["11:00", "22:00"], 5: [["11:00", "14:30"], ["17:00", "26:00"]], 6: ["09:00", "26:00"] },
    resources: [
      { id: "t1", kind: "table", name: "Table 1", seats: { min: 1, max: 2 } },
      { id: "t2", kind: "table", name: "Table 2", seats: { min: 2, max: 4 } },
      { id: "t3", kind: "table", name: "Table 3", seats: { min: 4, max: 8 } }
    ],
    services: [
      { id: "dinner", name: "Dinner", mode: "table", resourceKind: "table", minutes: 90, priceCents: 0, minutesByParty: [[2, 90], [4, 105], [8, 120]], partyMin: 1, partyMax: 8, lastStart: "21:00",
        policy: { type: "hold", holdPerGuestCents: 2000, holdLeadHours: 72, cancelHours: 24, lateFee: { perGuestCents: 1000 }, noShow: "hold" } },
      { id: "catering", name: "Catering", mode: "day", minutes: 0, perDay: 2, leadDays: 3, priceCents: 2400, qty: { min: 20, max: 300, step: 5, label: "guests" }, tiers: [[20, 2400], [50, 2200], [100, 2000]], options: ["chafing"], address: true,
        policy: { type: "deposit", depositPercent: 25, cancelHours: 72, lateFee: "deposit", noShow: "deposit", balanceHours: 48 } }
    ],
    options: [
      { id: "chafing", name: "Warming trays", priceCents: 4500, minutes: 0, flat: true },
      { id: "cheese", name: "Cheese", priceCents: 100, minutes: 0 },
      { id: "no-onion", name: "No onion", priceCents: 0, minutes: 0 },
      { id: "red", name: "Red salsa", priceCents: 0, minutes: 0 },
      { id: "green", name: "Green salsa", priceCents: 0, minutes: 0 }
    ],
    items: [
      { id: "taco", name: "Taco", group: "Tacos", priceCents: 450, options: ["cheese", "no-onion"], groups: [{ id: "salsa", name: "Salsa", min: 1, max: 1, options: ["red", "green"] }], prepMinutes: 4 },
      { id: "torta", name: "Torta", group: "Tortas", priceCents: 1300, pool: "rolls", options: ["cheese"], prepMinutes: 8 },
      { id: "concha", name: "Concha", group: "Bread", priceCents: 350, stock: 12, showLeft: true, bakes: ["09:00", "15:00"], prepMinutes: 0 },
      { id: "menudo", name: "Menudo", group: "Weekend", priceCents: 1400, days: [6, 0], prepMinutes: 5 }
    ],
    pools: [{ id: "rolls", name: "rolls", stock: 6, showLeft: false }],
    order: { leadMinutes: 15, slotMinutes: 10, perSlot: 3, baseMinutes: 10, perItemMinutes: 1, minCents: 0, maxCents: 50000, maxQty: 20, holdMinutes: 5, aheadDays: 1, firstNumber: 41 },
    tax: { percent: 7.75, on: ["items"] },
    tips: { percents: [10, 15, 20] },
    deals: [{ id: "early", name: "Early price", percent: 20, on: "items", days: [2, 3, 4], from: "11:00", to: "12:00" }],
    booking: { slotMinutes: 15, leadMinutes: 60, horizonDays: 60, holdMinutes: 10, moves: 2, contact: "either" },
    policy: { type: "none" },
    codes: [{ code: "WELCOME", percent: 10, on: "order", minCents: 1000, until: null, once: true }],
    gift: { amountsCents: [2500, 5000], minCents: 1000, maxCents: 30000, services: [], designs: [], expiresDays: null },
    alerts: { email: "desk@example.com", on: ["booking", "cancel", "order"] },
    demoPin: "2468", live: null
  };
}

/* A spa: massages with a health form, sauna sessions with places, a pack, a
   monthly plan, gift cards for a service. */
export function spa() {
  return {
    id: "test-spa", name: "Test Spa", trade: "spa", demo: true,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+15550100400", phoneLabel: "(555) 010-0400", email: "desk@example.com",
    address: { line1: "4 Sample Lane", city: "Pasadena", region: "CA", postal: "91101" },
    links: { manage: "account.html", account: "account.html", gift: "gift.html", pay: "account.html" },
    hours: { 0: ["09:00", "20:00"], 1: ["09:00", "20:00"], 2: ["09:00", "20:00"], 3: ["09:00", "20:00"], 4: ["09:00", "20:00"], 5: ["09:00", "20:00"], 6: ["09:00", "20:00"] },
    resources: [
      { id: "mia", kind: "staff", name: "Mia", services: ["massage"] },
      { id: "noa", kind: "staff", name: "Noa", services: ["massage"], off: ["2027-01-06"] }
    ],
    services: [
      { id: "massage", name: "Massage", group: "Bodywork", minutes: 60, priceCents: 12000, variants: ["length"], buffer: { before: 0, after: 15 }, forms: ["health"], againDays: 30,
        questions: [{ id: "pressure", label: "How firm?", type: "choice", choices: ["Light", "Medium", "Firm"], required: true }, { id: "where", label: "Where should we work?", type: "map", required: false }] },
      { id: "session", name: "Sauna and plunge", group: "Heat", mode: "session", minutes: 75, priceCents: 3500, capacity: 8,
        schedule: [{ days: [1, 2, 3, 4, 5], starts: ["10:00", "11:30", "18:00"], label: "Open" }, { days: [6, 0], starts: ["10:00", "11:30"], label: "Weekend", priceCents: 4500 }],
        policy: { type: "prepay", cancelHours: 12, lateFee: { percent: 100 }, noShow: { percent: 100 }, withCredit: { lateFee: null, noShow: null } } }
    ],
    variants: [{ id: "length", name: "Length", choices: [{ id: "60", name: "60 minutes", addCents: 0, addMinutes: 0 }, { id: "90", name: "90 minutes", addCents: 5000, addMinutes: 30 }] }],
    packs: [
      { id: "five", name: "Five sessions", priceCents: 15000, serviceId: "session", count: 5, expiresDays: 180 },
      { id: "book", name: "Five tickets", priceCents: 16000, serviceId: "session", count: 5, expiresDays: 180, asCode: true }
    ],
    plans: [
      { id: "monthly", name: "Monthly", priceCents: 8900, interval: "month", serviceId: "session", perPeriod: 8, perDay: 1, includes: [] },
      { id: "unlimited", name: "Every day", priceCents: 14900, interval: "month", serviceId: "session", perPeriod: null, perDay: 1, includes: [] }
    ],
    booking: { slotMinutes: 15, leadMinutes: 120, horizonDays: 60, holdMinutes: 10, moves: 2, contact: "email" },
    policy: { type: "card", cancelHours: 24, lateFee: { percent: 50 }, noShow: { percent: 100 }, under: { cents: 5000, type: "card", lateFee: null, noShow: { cents: 2500 } } },
    tips: { percents: [18, 20, 25] },
    gift: { amountsCents: [5000, 12000], minCents: 2500, maxCents: 60000, services: ["massage"], designs: [{ id: "plain", name: "Plain" }, { id: "leaf", name: "Leaf" }], expiresDays: null },
    forms: [{ id: "health", name: "Health form", version: 2, sign: true, fields: [{ id: "allergies", label: "Any allergies?", type: "long", required: true }, { id: "pregnant", label: "Are you pregnant?", type: "check", required: false }] }],
    preferences: [{ id: "quiet", label: "I would rather not talk" }],
    visitFields: [{ id: "worked", label: "What we worked on", type: "map", toClient: true }, { id: "notes", label: "For next time", type: "long", toClient: false }],
    alerts: { email: "desk@example.com", on: ["booking", "cancel"] },
    demoPin: "2468", live: null
  };
}

export const all = { barber, carcare, restaurant, spa };
