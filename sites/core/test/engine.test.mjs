/* The rules engine (API.md sections 4 and 5).

   Run: node --test sites/core/test/engine.test.mjs

   Every clock is fixed and every amount is worked out by hand in a comment
   next to it, so a failing test says which rule moved. */

import test, { describe } from "node:test";
import { strict as assert } from "node:assert";
import "../engine.js";

const E = globalThis.CoreEngine;
const LA = "America/Los_Angeles";
const NY = "America/New_York";
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/* A moment from a date and a time of day in the shop's zone. */
function at(date, clock, tz = LA) {
  const [h, m] = clock.split(":").map(Number);
  return E.time.toMs(date, h * 60 + m, tz);
}

/* The other way round, for readable failures: "2027-01-05 14:30". */
function show(ms, tz = LA) {
  const p = E.time.parts(ms, tz);
  return p.date + " " + String(p.hh).padStart(2, "0") + ":" + String(p.mm).padStart(2, "0");
}

const EVERY_DAY = (range) => ({ 0: range, 1: range, 2: range, 3: range, 4: range, 5: range, 6: range });

/* A barber shop open every day from 10 to 7. 2027-01-05 is a Tuesday. */
function rawShop(over = {}) {
  return {
    id: "test-shop", name: "Test Shop", demo: true, tz: LA,
    hours: EVERY_DAY(["10:00", "19:00"]),
    resources: [{ id: "ana", name: "Ana" }, { id: "ben", name: "Ben" }],
    options: [
      { id: "beard", name: "Beard lineup", priceCents: 1000, minutes: 10 },
      { id: "wash", name: "Hair wash", priceCents: 500, minutes: 5, flat: true },
      { id: "secret", name: "Secret", priceCents: 100, hidden: true },
      { id: "salsa", name: "Salsa", priceCents: 75 },
      { id: "lime", name: "Lime", priceCents: 0 }
    ],
    variants: [{ id: "size", name: "Vehicle", choices: [
      { id: "sedan", name: "Sedan", addCents: 0, addMinutes: 0 }, { id: "suv", name: "SUV", addCents: 2000, addMinutes: 20 }] }],
    services: [
      { id: "cut", name: "Haircut", minutes: 45, priceCents: 4500, options: ["beard", "wash", "secret"] },
      { id: "shave", name: "Shave", minutes: 30, priceCents: 3000 },
      { id: "detail", name: "Detail", minutes: 60, priceCents: 10000, variants: ["size"], variantAdds: { suv: { addCents: 3000, addMinutes: 30 } } },
      { id: "polish", name: "Polish", minutes: 60, priceCents: 10000, variants: ["size"] },
      { id: "gone", name: "Gone", minutes: 30, priceCents: 1000, hidden: true }
    ],
    items: [
      { id: "taco", name: "Taco", priceCents: 450, options: ["salsa"], prepMinutes: 6 },
      { id: "soda", name: "Soda", priceCents: 300, taxable: false },
      { id: "plate", name: "Plate", priceCents: 1250, prepMinutes: 25,
        groups: [{ id: "sauce", name: "Sauce", min: 1, max: 2, options: ["salsa", "lime"] }] }
    ],
    ...over
  };
}

const shop = (over) => E.normalize(rawShop(over));

const NOW = at("2027-01-04", "09:00"); // a Monday
const TUE = at("2027-01-05", "14:30");
const THU = at("2027-01-07", "14:30");

const book = (over = {}) => ({ kind: "booking", lines: [{ id: "cut" }], ...over });
const quote = (config, request, facts = {}) => E.quote(config, request, { nowMs: NOW, ...facts });

function good(config, request, facts) {
  const q = quote(config, request, facts);
  assert.equal(q.ok, true, JSON.stringify(q.error));
  return q;
}

function refused(config, request, code, facts) {
  const q = quote(config, request, facts);
  assert.equal(q.ok, false, "expected " + code);
  assert.equal(q.error.code, code, q.error.message);
  assert.ok(q.error.message.length > 5);
  return q.error;
}

/* Whatever the path, the money has to add up. */
function addsUp(q) {
  assert.equal(q.totalCents, q.subtotalCents - q.discountCents + q.taxCents + q.tipCents);
  assert.equal(q.totalCents, q.dueNowCents + q.dueLaterCents + q.giftCents + q.creditCents);
  for (const key of ["subtotalCents", "discountCents", "taxCents", "tipCents", "totalCents", "giftCents", "creditCents", "dueNowCents", "dueLaterCents", "holdCents"]) {
    assert.ok(Number.isSafeInteger(q[key]) && q[key] >= 0, key + " " + q[key]);
  }
  assert.ok(q.dueNowCents === 0 || q.dueNowCents >= 50, "a card can not be charged " + q.dueNowCents);
}

const DEPOSIT = { type: "deposit", depositPercent: 50, cancelHours: 24, lateFee: "deposit", noShow: "deposit" };
const HOLD = { type: "hold", holdCents: 5000, holdLeadHours: 72, cancelHours: 24, lateFee: "hold", noShow: "hold" };
const CARD = { type: "card", cancelHours: 24, lateFee: { cents: 1500 }, noShow: { percent: 100 } };
const PREPAY = { type: "prepay", cancelHours: 12 };

// ---------------------------------------------------------------------------

describe("time", () => {
  test("parts reads a moment in the shop's zone", () => {
    const p = E.time.parts(Date.UTC(2027, 0, 5, 22, 30), LA);
    assert.deepEqual(p, { date: "2027-01-05", minutes: 870, dow: 2, y: 2027, m: 1, d: 5, hh: 14, mm: 30 });
  });
  test("parts keeps to the shop's date, not the UTC date", () => {
    assert.equal(E.time.parts(Date.UTC(2027, 0, 6, 3, 0), LA).date, "2027-01-05");
    assert.equal(E.time.parts(Date.UTC(2027, 0, 6, 3, 0), NY).date, "2027-01-05");
    assert.equal(E.time.parts(Date.UTC(2027, 0, 6, 6, 0), NY).date, "2027-01-06");
  });
  test("toMs is standard time in winter and daylight time in summer", () => {
    assert.equal(E.time.toMs("2027-01-05", 600, LA), Date.UTC(2027, 0, 5, 18, 0)); // UTC-8
    assert.equal(E.time.toMs("2027-07-05", 600, LA), Date.UTC(2027, 6, 5, 17, 0)); // UTC-7
    assert.equal(E.time.toMs("2027-01-05", 600, NY), Date.UTC(2027, 0, 5, 15, 0)); // UTC-5
  });
  test("toMs: a time that does not exist moves forward (2027-03-14, 2:30 AM)", () => {
    assert.equal(show(E.time.toMs("2027-03-14", 150, LA)), "2027-03-14 03:30");
    assert.equal(E.time.toMs("2027-03-14", 119, LA), Date.UTC(2027, 2, 14, 9, 59));
    assert.equal(E.time.toMs("2027-03-14", 180, LA), Date.UTC(2027, 2, 14, 10, 0));
  });
  test("toMs: a time that happens twice is the first one (2027-11-07, 1:30 AM)", () => {
    assert.equal(E.time.toMs("2027-11-07", 90, LA), Date.UTC(2027, 10, 7, 8, 30)); // still UTC-7
    assert.equal(E.time.toMs("2027-11-07", 120, LA), Date.UTC(2027, 10, 7, 10, 0)); // 2 AM only happens once, UTC-8
  });
  test("toMs in New York on both change days", () => {
    assert.equal(E.time.toMs("2027-03-14", 600, NY), Date.UTC(2027, 2, 14, 14, 0));
    assert.equal(E.time.toMs("2027-11-07", 600, NY), Date.UTC(2027, 10, 7, 15, 0));
    assert.equal(show(E.time.toMs("2027-03-14", 150, NY), NY), "2027-03-14 03:30");
  });
  test("a change day is 23 or 25 hours long", () => {
    const length = (date) => (E.time.toMs(date, 1440, LA) - E.time.toMs(date, 0, LA)) / HOUR;
    assert.equal(length("2027-03-14"), 23);
    assert.equal(length("2027-11-07"), 25);
    assert.equal(length("2027-01-05"), 24);
  });
  test("toMs takes minutes past midnight", () => {
    assert.equal(show(E.time.toMs("2027-01-05", 26 * 60, LA)), "2027-01-06 02:00");
    assert.equal(show(E.time.toMs("2026-12-31", 1470, LA)), "2027-01-01 00:30");
  });
  test("every half hour of a year goes there and back", () => {
    for (let date = "2027-01-01"; date < "2028-01-01"; date = E.time.addDays(date, 1)) {
      for (let m = 0; m < 1440; m += 30) {
        const p = E.time.parts(E.time.toMs(date, m, LA), LA);
        const skipped = date === "2027-03-14" && m >= 120 && m < 180;
        assert.equal(p.date, date);
        assert.equal(p.minutes, skipped ? m + 60 : m);
      }
    }
  });
  test("a zone that is not on the hour", () => {
    assert.equal(E.time.toMs("2027-01-05", 600, "Asia/Kolkata"), Date.UTC(2027, 0, 5, 4, 30));
    assert.equal(E.time.parts(Date.UTC(2027, 0, 5, 4, 30), "Asia/Kolkata").minutes, 600);
  });
  test("addDays counts over months, years and leap days", () => {
    assert.equal(E.time.addDays("2027-12-31", 1), "2028-01-01");
    assert.equal(E.time.addDays("2028-02-28", 1), "2028-02-29");
    assert.equal(E.time.addDays("2027-03-01", -1), "2027-02-28");
    assert.equal(E.time.addDays("2027-03-13", 2), "2027-03-15");
  });
  test("today is the shop's day", () => {
    assert.equal(E.time.today(LA, Date.UTC(2027, 0, 1, 7, 59)), "2026-12-31");
    assert.equal(E.time.today(LA, Date.UTC(2027, 0, 1, 8, 0)), "2027-01-01");
  });
  test("label has four styles, with plain spaces", () => {
    assert.equal(E.time.label(TUE, LA, "en-US", "time"), "2:30 PM");
    assert.equal(E.time.label(TUE, LA, "en-US", "day"), "Tue, Jan 5");
    assert.equal(E.time.label(TUE, LA, "en-US", "date"), "January 5, 2027");
    assert.equal(E.time.label(TUE, LA, "en-US", "full"), "Tue, Jan 5 at 2:30 PM");
  });
  test("toMs refuses a date that does not exist", () => {
    assert.throws(() => E.time.toMs("2027-02-30", 0, LA), /real date/);
  });
});

describe("money", () => {
  const c = shop();
  test("whole amounts have no cents", () => {
    assert.equal(E.money(4500, c), "$45");
    assert.equal(E.money(0, c), "$0");
    assert.equal(E.money(123400, c), "$1,234");
  });
  test("other amounts have two", () => {
    assert.equal(E.money(4550, c), "$45.50");
    assert.equal(E.money(5, c), "$0.05");
  });
  test("moneyExact always shows cents", () => assert.equal(E.moneyExact(4500, c), "$45.00"));
  test("currency and locale come from the shop", () => {
    assert.equal(E.money(4550, shop({ currency: "EUR", locale: "de-DE" })), "45,50 €");
    assert.equal(E.money(4500, shop({ currency: "GBP", locale: "en-GB" })), "£45");
  });
  test("nothing in, nothing out", () => assert.equal(E.money(null, c), ""));
});

// ---------------------------------------------------------------------------

describe("normalize", () => {
  test("fills the defaults", () => {
    const c = E.normalize({ id: "a", name: "A", demo: true, tz: LA });
    assert.equal(c.currency, "USD");
    assert.equal(c.locale, "en-US");
    assert.deepEqual(c.policy, { type: "none" });
    assert.equal(c.booking.slotMinutes, 15);
    assert.equal(c.booking.leadMinutes, 60);
    assert.equal(c.booking.horizonDays, 30);
    assert.equal(c.booking.maxUpcoming, 4);
    assert.equal(c.booking.contact, "email");
    assert.equal(c.order.perSlot, 6);
    assert.equal(c.order.maxCents, 50000);
    assert.equal(c.order.aheadDays, 1);
    assert.deepEqual(c.tax, { percent: 0, on: [] });
    assert.equal(c.gift, null);
    assert.equal(c.live, null);
    assert.equal(c.hours, null);
    for (const list of ["services", "items", "options", "resources", "variants", "zones", "plans", "packs", "forms", "pools", "codes", "deals", "closed", "visitFields", "preferences"]) {
      assert.deepEqual(c[list], [], list);
    }
  });
  test("fills a service", () => {
    const s = shop().index.services.shave;
    assert.equal(s.mode, "appointment");
    assert.equal(s.resourceKind, "staff");
    assert.deepEqual(s.buffer, { before: 0, after: 0 });
    assert.deepEqual(s.qty, { min: 1, max: 10, step: 1, label: "" });
    assert.equal(s.resources, null);
    assert.equal(s.policy, null);
    assert.equal(s.from, false);
  });
  test("a session's quantity goes up to its capacity", () => {
    const c = shop({ services: [{ id: "sauna", name: "Sauna", mode: "session", minutes: 60, priceCents: 3000, capacity: 8, schedule: [{ days: [2], starts: ["10:00"] }] }] });
    assert.deepEqual(c.services[0].qty, { min: 1, max: 8, step: 1, label: "" });
  });
  test("turns hours into minute ranges", () => {
    const c = shop({ hours: { 0: null, 1: [], 2: ["10:00", "19:00"], 5: [["11:00", "14:30"], ["17:00", "26:00"]] }, hoursOn: { "2026-12-24": ["10:00", "14:00"], "2026-12-26": null },
      resources: [{ id: "ana", name: "Ana", hours: { 2: ["12:00", "18:00"] } }], order: { hours: { 2: ["11:00", "15:00"] } } });
    assert.deepEqual(c.hours, { 0: [], 1: [], 2: [[600, 1140]], 3: [], 4: [], 5: [[660, 870], [1020, 1560]], 6: [] });
    assert.deepEqual(c.hoursOn, { "2026-12-24": [[600, 840]], "2026-12-26": [] });
    assert.deepEqual(c.resources[0].hours[2], [[720, 1080]]);
    assert.deepEqual(c.resources[0].hours[3], []);
    assert.deepEqual(c.order.hours[2], [[660, 900]]);
  });
  test("makes the index, by id, pointing at the same things", () => {
    const c = shop();
    assert.equal(c.index.services.cut, c.services[0]);
    assert.equal(c.index.options.beard, c.options[0]);
    assert.equal(c.index.services.constructor, undefined);
  });
  test("does not change its input", () => {
    const raw = fullShop();
    const before = JSON.stringify(raw);
    E.normalize(raw);
    assert.equal(JSON.stringify(raw), before);
  });
  test("its own output comes out the same", () => {
    const once = E.normalize(fullShop());
    const twice = E.normalize(once);
    assert.deepEqual(twice, once);
    assert.notEqual(twice.services[0], once.services[0]);
    assert.equal(twice.index.services.cut, twice.services[0]);
    // And after a trip through the database.
    assert.deepEqual(E.normalize(JSON.parse(JSON.stringify(once))), once);
  });
  test("keeps fields it does not know", () => {
    const c = shop({ guard: { one: 1 }, services: [{ id: "x", name: "X", minutes: 10, priceCents: 1, clipper: 3 }] });
    assert.deepEqual(c.guard, { one: 1 });
    assert.equal(c.services[0].clipper, 3);
  });
  test("a policy with a type stands alone, one without is laid over the shop's", () => {
    const c = shop({ policy: DEPOSIT, services: [
      { id: "a", name: "A", minutes: 30, priceCents: 4000, policy: { type: "card", noShow: { cents: 1000 } } },
      { id: "b", name: "B", minutes: 30, priceCents: 4000, policy: { depositCents: 1000 } },
      { id: "c", name: "C", minutes: 30, priceCents: 4000 }] });
    const terms = (id) => good(c, { lines: [{ id }], slot: { start: THU } }).policy;
    assert.equal(terms("a").type, "card");
    assert.equal(terms("a").lateFeeCents, 0); // the shop's late fee is not taken along
    assert.equal(terms("b").type, "deposit");
    assert.equal(terms("b").depositCents, 1000); // cents replace the shop's percent
    assert.equal(terms("b").lateFeeCents, 1000);
    assert.equal(terms("c").depositCents, 2000);
  });
  test("a real shop may leave facts out", () => {
    const c = E.normalize({ id: "real", name: "Real", preview: true, tz: LA, phone: null, address: null, hours: null, policy: null,
      services: [{ id: "cut", name: "Cut", minutes: 30, priceCents: null }] });
    assert.equal(c.services[0].priceCents, null);
    assert.equal(quote(c, book()).error.code, "not_ready");
  });
});

/* A shop with every private and public field set. The private values are words that appear nowhere else. */
function fullShop() {
  return rawShop({
    trade: "carcare", phone: "555 0100", email: "hello@example.com", address: { line1: "1 Main St", city: "Torrance", region: "CA", postal: "90501" },
    mapsUrl: "https://maps.example.com/x", privacyUrl: "https://example.com/privacy", reviewUrl: "https://example.com/review",
    closed: ["2026-12-25"], hoursOn: { "2026-12-24": ["10:00", "14:00"] },
    resources: [{ id: "ana", name: "Ana", services: ["cut"], hours: { 2: ["11:00", "18:00"] }, off: ["2029-09-09"], priceCents: { cut: 5000 }, color: "#0a5a5a", payRate: "PRIVATE-PAY" },
      { id: "van", kind: "van", name: "Van", zoneDays: { 1: ["north"] } }, { id: "t1", kind: "table", name: "Table 1", seats: { min: 1, max: 4 } }],
    zones: [{ id: "north", name: "North", zips: ["90501"], margin: "PRIVATE-ZONE" }],
    services: [
      { id: "cut", name: "Haircut", minutes: 45, priceCents: 4500, options: ["beard"], againDays: 28, costCents: "PRIVATE-COST", forms: ["intake"], only: { days: [2], from: "11:00", to: "17:00", why: "PRIVATE-ONLY" },
        questions: [{ id: "plate", label: "Plate", staffHint: "PRIVATE-HINT" }], policy: { depositCents: 2000, memo: "PRIVATE-POLICY" } },
      { id: "dinner", name: "Dinner", mode: "table", priceCents: 0, minutesByParty: [[2, 90], [4, 120]], partyMin: 1, partyMax: 4, lastStart: "17:30" },
      { id: "sauna", name: "Sauna", mode: "session", minutes: 60, priceCents: 3000, capacity: 6, schedule: [{ days: [1, 2], starts: ["11:00"], label: "Quiet", priceCents: 2500, host: "PRIVATE-HOST" }] },
      { id: "party", name: "Party", mode: "day", priceCents: 2400, perDay: 2, leadDays: 3, qty: { min: 20, max: 300, step: 5, label: "guests" }, tiers: [[20, 2400], [50, 2200]] },
      { id: "paint", name: "Paint", mode: "days", priceCents: 90000, days: 3, dropOff: "10:00", pickUp: "17:00" }],
    items: [{ id: "taco", name: "Taco", priceCents: 450, stock: 987123, pool: "rolls", bakes: ["07:00"], supplier: "PRIVATE-SUPPLIER" }],
    pools: [{ id: "rolls", name: "rolls", stock: 456789, showLeft: true }],
    policy: { ...DEPOSIT, under: { cents: 15000, type: "card", noShow: { cents: 2500 }, memo: "PRIVATE-UNDER" }, withCredit: { lateFee: { cents: 1200, memo: "PRIVATE-FEE" } }, memo: "PRIVATE-TERMS" },
    tax: { percent: 7.75, on: ["items"], account: "PRIVATE-TAX" }, tips: { percents: [15, 18, 20], split: "PRIVATE-TIPS" },
    gift: { amountsCents: [5000], services: ["cut"], designs: [{ id: "plain", name: "Plain", file: "PRIVATE-DESIGN" }], owed: "PRIVATE-GIFT" },
    packs: [{ id: "five", name: "Five", priceCents: 12000, serviceId: "sauna", count: 5, margin: "PRIVATE-PACK" }],
    plans: [{ id: "monthly", name: "Monthly", priceCents: 8900, serviceId: "sauna", perPeriod: 8, stripePrice: "PRIVATE-PLAN" }],
    codes: [{ code: "HUSHHUSH", percent: 10 }], deals: [{ id: "early", name: "Early bird", percent: 20, on: "items", days: [1], from: "07:00", to: "09:00", budget: "PRIVATE-DEAL" }],
    passes: { selfRefund: true, prefix: "SKY", secret: "PRIVATE-PASS" }, queue: { lanes: [{ id: "paid", name: "Paid ahead", camera: "PRIVATE-LANE" }], sample: true, login: "PRIVATE-QUEUE" },
    visitFields: [{ id: "found", label: "PRIVATE-VISIT", type: "long" }],
    forms: [{ id: "intake", name: "Health form", sign: true, reviewer: "PRIVATE-FORM", fields: [{ id: "allergies", label: "Any allergies?", type: "long", required: true, flag: "PRIVATE-FLAG" }] }],
    preferences: [{ id: "no-scent", label: "No scent", staffNote: "PRIVATE-PREF" }],
    alerts: { email: "owner-private@example.com" }, console: { accent: "#abc123", ink: "#111", ground: "#fff", mark: "img/private-mark.svg" },
    demoPin: "864209", live: { api: "https://private-api.example.com/api", stripeKey: "pk_test_stub" },
    order: { leadMinutes: 20, printer: "PRIVATE-PRINTER" }, booking: { leadMinutes: 90, calendar: "PRIVATE-CALENDAR" },
    links: { order: "order.html", admin: "PRIVATE-LINK" }, futureSecret: "PRIVATE-FUTURE", staffRota: { x: "PRIVATE-ROTA" }
  });
}

describe("normalize says what is wrong", () => {
  const says = (over, words) => {
    assert.throws(() => shop(over), (error) => {
      assert.ok(error instanceof Error);
      assert.ok(error.message.startsWith("shop.js: "), error.message);
      assert.ok(error.message.includes(words), error.message + "\n  expected: " + words);
      return true;
    });
  };
  const service = (over) => ({ services: [{ id: "a", name: "A", minutes: 30, priceCents: 100, ...over }] });
  const item = (over) => ({ items: [{ id: "a", name: "A", priceCents: 100, ...over }] });
  const cases = [
    ["cents that are not whole, with the place in the list", { services: [...rawShop().services.slice(0, 2), { id: "x", name: "X", minutes: 1, priceCents: 45.5 }] }, "services[2].priceCents must be whole cents (got 45.5)"],
    ["a negative price", service({ priceCents: -1 }), "services[0].priceCents can not be negative (got -1)"],
    ["a price typed as text", service({ priceCents: "45" }), "services[0].priceCents must be whole cents (got \"45\")"],
    ["a missing price in a demo", service({ priceCents: undefined }), "services[0].priceCents must be whole cents (got nothing)"],
    ["minutes that are zero", service({ minutes: 0 }), "services[0].minutes must be whole minutes, 1 or more (got 0)"],
    ["minutes that are not whole", service({ minutes: 7.5 }), "services[0].minutes must be whole minutes"],
    ["a missing name", service({ name: "" }), "services[0].name must be filled in"],
    ["an id with capitals", service({ id: "Fade" }), "services[0].id must be small letters, numbers and dashes"],
    ["an id used twice", { options: [{ id: "a", name: "A", priceCents: 1 }, { id: "a", name: "B", priceCents: 1 }] }, "options[1].id is used twice in options (got \"a\")"],
    ["a time zone that does not exist", { tz: "America/Torrance" }, "tz must be a real time zone"],
    ["no time zone", { tz: undefined }, "tz must be filled in"],
    ["a currency in small letters", { currency: "usd" }, "currency must be three capital letters"],
    ["a locale that is not one", { locale: "not a locale" }, "locale must be a language and region"],
    ["hours that close before they open", { hours: { 1: ["19:00", "10:00"] } }, "hours[1] must close after it opens"],
    ["hours out of order", { hours: { 5: [["17:00", "22:00"], ["11:00", "14:00"]] } }, "hours[5][1] must start after the range before it ends"],
    ["hours that overlap", { hours: { 5: [["10:00", "15:00"], ["14:00", "18:00"]] } }, "hours[5][1] must start after"],
    ["a time that is not a time", { hours: { 5: ["10:00", "7pm"] } }, "hours[5][1] must be a time as HH:MM (got \"7pm\")"],
    ["a weekday that is not one", { hours: { 7: ["10:00", "11:00"] } }, "hours.7 is not a weekday"],
    ["a closed day that does not exist", { closed: ["2026-02-30"] }, "closed[0] must be a real date as YYYY-MM-DD (got \"2026-02-30\")"],
    ["one-off hours on a date that does not exist", { hoursOn: { "2026-13-01": null } }, "hoursOn must use real dates"],
    ["a day off that is not a date", { resources: [{ id: "ana", name: "Ana", off: ["Monday"] }] }, "resources[0].off[0] must be a real date"],
    ["an option that is not there", service({ options: ["nope"] }), "services[0].options[0] names an option that is not in shop.js (got \"nope\")"],
    ["a group option that is not there", service({ groups: [{ id: "g", name: "G", options: ["nope"] }] }), "services[0].groups[0].options[0] names an option"],
    ["a group whose max is under its min", service({ groups: [{ id: "g", name: "G", min: 2, max: 1, options: ["beard", "wash"] }] }), "services[0].groups[0].max must be at least"],
    ["a variant that is not there", service({ variants: ["nope"] }), "services[0].variants[0] names a variant"],
    ["a variantAdd for a choice that is not there", service({ variants: ["size"], variantAdds: { truck: { addCents: 1 } } }), "services[0].variantAdds.truck names a choice"],
    ["a resource that is not there", service({ resources: ["zed"] }), "services[0].resources[0] names a resource"],
    ["a form that is not there", service({ forms: ["zed"] }), "services[0].forms[0] names a form"],
    ["a person who does a service that is not there", { resources: [{ id: "ana", name: "Ana", services: ["zed"] }] }, "resources[0].services[0] names a service"],
    ["a price for a service that is not there", { resources: [{ id: "ana", name: "Ana", priceCents: { zed: 1 } }] }, "resources[0].priceCents.zed names a service"],
    ["a zone that is not there", { resources: [{ id: "v", kind: "van", name: "V", zoneDays: { 1: ["zed"] } }] }, "resources[0].zoneDays[1][0] names a zone"],
    ["a pool that is not there", item({ pool: "zed" }), "items[0].pool names a pool"],
    ["a pack for a service that is not there", { packs: [{ id: "p", name: "P", priceCents: 1, serviceId: "zed", count: 5 }] }, "packs[0].serviceId names a service"],
    ["a plan for a service that is not there", { plans: [{ id: "p", name: "P", priceCents: 1, serviceId: "zed" }] }, "plans[0].serviceId names a service"],
    ["a gift for a service that is not there", { gift: { services: ["zed"] } }, "gift.services[0] names a service"],
    ["a gift amount out of bounds", { gift: { amountsCents: [1000] } }, "gift.amountsCents[0] must be between gift.minCents and gift.maxCents (got 1000)"],
    ["a mode that is not one", service({ mode: "event" }), "services[0].mode must be one of appointment, table, session, day, days (got \"event\")"],
    ["a table without lengths", service({ mode: "table" }), "services[0].minutesByParty must list [party size, minutes]"],
    ["a table whose lengths stop too early", service({ mode: "table", minutesByParty: [[2, 90]], partyMax: 6 }), "services[0].minutesByParty must go up to partyMax, 6"],
    ["a table that does not say how many it seats", { ...service({ mode: "table", minutesByParty: [[2, 90]] }), resources: [{ id: "t", kind: "table", name: "T" }] }, "resources[0].seats must say how many it seats"],
    ["a session without capacity", service({ mode: "session", schedule: [{ days: [1], starts: ["10:00"] }] }), "services[0].capacity must be a whole number, 1 or more"],
    ["a session without a schedule", service({ mode: "session", capacity: 4 }), "services[0].schedule must list the days and start times"],
    ["a session with a wrong start", service({ mode: "session", capacity: 4, schedule: [{ days: [1], starts: ["25:99"] }] }), "services[0].schedule[0].starts[0] must be a time"],
    ["a day without perDay", service({ mode: "day" }), "services[0].perDay must be a whole number"],
    ["days without a count", service({ mode: "days", dropOff: "08:00", pickUp: "17:00" }), "services[0].days must be a whole number"],
    ["days without a drop-off", service({ mode: "days", days: 2, pickUp: "17:00" }), "services[0].dropOff must be a time as HH:MM"],
    ["tiers out of order", service({ tiers: [[50, 100], [20, 200]] }), "services[0].tiers[1][0] must be more than the quantity before it"],
    ["a quantity rule upside down", service({ qty: { min: 5, max: 2 } }), "services[0].qty.max must be at least services[0].qty.min"],
    ["an only window upside down", service({ only: { from: "10:00", to: "08:00" } }), "services[0].only.to must be after"],
    ["a deposit over 100 percent", { policy: { type: "deposit", depositPercent: 150 } }, "policy.depositPercent must be a percentage from 0 to 100 (got 150)"],
    ["a deposit with no amount", { policy: { type: "deposit" } }, "policy needs depositPercent or depositCents"],
    ["a hold with no amount", { policy: { type: "hold" } }, "policy needs holdCents or holdPerGuestCents"],
    ["a policy type that is not one", { policy: { type: "strict" } }, "policy.type must be one of none, card, hold, deposit, prepay"],
    ["a fee that is not one", { policy: { type: "card", lateFee: "half" } }, "policy.lateFee must be"],
    ["a fee with two amounts", { policy: { type: "card", noShow: { cents: 100, percent: 5 } } }, "policy.noShow must be"],
    ["an under rule without a type", { policy: { ...DEPOSIT, under: { cents: 100 } } }, "policy.under.type must be one of"],
    ["a service policy that ends up without a hold amount", { ...service({ policy: { type: "hold" } }) }, "services[0].policy needs holdCents"],
    ["a tax over 100", { tax: { percent: 775, on: ["items"] } }, "tax.percent must be a percentage"],
    ["a tax on something else", { tax: { percent: 7, on: ["tips"] } }, "tax.on[0] must be one of items, services"],
    ["a tip that is not a percentage", { tips: { percents: ["15%"] } }, "tips.percents[0] must be a percentage"],
    ["a code with percent and cents", { codes: [{ code: "AB", percent: 5, cents: 5 }] }, "codes[0] must have percent or cents, one of the two"],
    ["two codes that only differ in capitals", { codes: [{ code: "ab", percent: 5 }, { code: "AB", percent: 5 }] }, "codes[1].code is used twice"],
    ["a code that ends on no date", { codes: [{ code: "AB", percent: 5, until: "soon" }] }, "codes[0].until must be a real date"],
    ["a deal without a price", { deals: [{ id: "d", name: "D" }] }, "deals[0] must have percent or cents"],
    ["a map link that is not https", { mapsUrl: "http://maps.example.com" }, "mapsUrl must be an https address"],
    ["a review link that is a script", { reviewUrl: "javascript:alert(1)" }, "reviewUrl must be an https address"],
    ["a privacy link that is not one", { privacyUrl: "privacy" }, "privacyUrl must be an https address"],
    ["a console colour by name", { console: { accent: "red" } }, "console.accent must be a colour like #3355ff (got \"red\")"],
    ["a console mark from somewhere else", { console: { mark: "https://evil.example.com/x.svg" } }, "console.mark must be a path inside the site"],
    ["a console mark that climbs out", { console: { mark: "../../x.svg" } }, "console.mark must be a path inside the site"],
    ["a link to another site", { links: { manage: "//evil.example.com" } }, "links.manage must be a path inside the site"],
    ["live without a privacy page", { live: { api: "https://api.example.com" } }, "privacyUrl is required when live is set"],
    ["a live address that is not https", { live: { api: "http://api.example.com" }, privacyUrl: "https://x.example.com" }, "live.api must be an https address"],
    ["a list that is not a list", { services: {} }, "services must be a list"],
    ["true and false typed as text", { demo: "yes" }, "demo must be true or false"]
  ];
  for (const [name, over, words] of cases) test(name, () => says(over, words));

  test("a secret key in shop.js is refused and never repeated", () => {
    assert.throws(() => shop({ live: { api: "https://api.example.com", stripeKey: "sk_test_stub" }, privacyUrl: "https://x.example.com" }), (error) => {
      assert.match(error.message, /live\.stripeKey must be the publishable key/);
      assert.ok(!error.message.includes("sk_test_stub"));
      return true;
    });
  });
  test("something that is not a shop at all", () => assert.throws(() => E.normalize(null), /shop\.js/));
});

describe("publicConfig", () => {
  const config = E.normalize(fullShop());
  const out = E.publicConfig(config);
  const json = JSON.stringify(out);

  test("leaks nothing private", () => {
    const secrets = ["HUSHHUSH", "864209", "private-api", "pk_test_stub", "owner-private", "abc123", "private-mark", "987123", "456789", "2029-09-09", "PRIVATE"];
    for (const secret of secrets) assert.ok(!json.includes(secret), secret + " is in the public shop");
    for (const key of ["codes", "console", "demoPin", "live", "visitFields", "alerts"]) assert.ok(!(key in out), key);
  });
  test("a field added tomorrow is private", () => {
    const more = E.publicConfig({ ...config, wholesale: "tomorrow" });
    assert.ok(!JSON.stringify(more).includes("tomorrow"));
  });
  test("keeps what a visitor needs", () => {
    assert.equal(out.name, "Test Shop");
    assert.equal(out.services[0].priceCents, 4500);
    assert.deepEqual(out.hours, config.hours);
    assert.equal(out.items[0].bakes[0], "07:00");
    assert.deepEqual(out.gift.services, ["cut"]);
    assert.equal(out.policy.under.cents, 15000);
    assert.equal(out.services[0].policy.depositCents, 2000);
  });
  test("is a copy", () => {
    const again = E.publicConfig(config);
    again.services[0].priceCents = 1;
    again.hours[2][0][0] = 0;
    assert.equal(config.services[0].priceCents, 4500);
    assert.equal(config.hours[2][0][0], 600);
  });
  test("prices the same as the whole shop, with or without normalize", () => {
    const request = { kind: "order", lines: [{ id: "taco", qty: 3 }] };
    const whole = quote(config, request);
    assert.equal(whole.ok, true);
    assert.deepEqual(quote(out, request), whole);
    assert.deepEqual(quote(E.normalize(out), request), whole);
  });
});

// ---------------------------------------------------------------------------

describe("hours", () => {
  const c = shop({
    hours: { 1: null, 2: ["10:00", "19:00"], 3: ["10:30", "19:00"], 4: ["10:00", "19:00"], 5: [["11:00", "14:30"], ["17:00", "26:00"]], 6: ["09:00", "12:00"] },
    closed: ["2027-01-07"], hoursOn: { "2027-01-12": ["12:00", "15:00"], "2027-01-11": ["10:00", "11:00"], "2027-01-07": ["10:00", "11:00"] }
  });
  test("weekly, one-off and closed days", () => {
    assert.deepEqual(E.hoursOn(c, "2027-01-05"), [[600, 1140]]);
    assert.deepEqual(E.hoursOn(c, "2027-01-04"), []);
    assert.deepEqual(E.hoursOn(c, "2027-01-12"), [[720, 900]]);
    assert.deepEqual(E.hoursOn(c, "2027-01-11"), [[600, 660]]);
    assert.deepEqual(E.hoursOn(c, "2027-01-07"), []); // closed wins over one-off hours
  });
  test("open now", () => {
    const o = E.open(c, TUE);
    assert.equal(o.open, true);
    assert.equal(show(o.until), "2027-01-05 19:00");
    assert.equal(o.label, "Open until 7 PM");
    assert.equal(show(o.next), "2027-01-06 10:30");
  });
  test("closed, opens today", () => {
    const o = E.open(c, at("2027-01-05", "08:00"));
    assert.deepEqual([o.open, o.label, show(o.next)], [false, "Closed. Opens at 10 AM", "2027-01-05 10:00"]);
  });
  test("closed, opens another day", () => {
    assert.equal(E.open(c, at("2027-01-04", "12:00")).label, "Closed. Opens Tuesday at 10 AM");
    assert.equal(E.open(c, at("2027-01-05", "20:00")).label, "Closed. Opens Wednesday at 10:30 AM");
  });
  test("skips a closed day", () => assert.equal(E.open(c, at("2027-01-06", "19:00")).label, "Closed. Opens Friday at 11 AM"));
  test("open after midnight counts as last night", () => {
    const o = E.open(c, at("2027-01-09", "01:15"));
    assert.deepEqual([o.open, o.label], [true, "Open until 2 AM"]);
  });
  test("between lunch and dinner", () => assert.equal(E.open(c, at("2027-01-08", "15:00")).label, "Closed. Opens at 5 PM"));
  test("closing time is closed, opening time is open", () => {
    assert.equal(E.open(c, at("2027-01-05", "19:00")).open, false);
    assert.equal(E.open(c, at("2027-01-05", "10:00")).open, true);
  });
  test("nothing opens within 14 days", () => {
    const shut = shop({ hours: { 1: null } });
    assert.deepEqual(E.open(shut, NOW), { open: false, until: null, next: null, label: "Closed today" });
  });
  test("more than six days away gets a date", () => {
    const monthly = shop({ hours: { 1: null }, hoursOn: { "2027-01-14": ["10:00", "12:00"] } });
    assert.equal(E.open(monthly, NOW).label, "Closed. Opens Thu, Jan 14 at 10 AM");
  });
  test("no hours known", () => {
    const o = E.open(shop({ hours: null }), NOW);
    assert.equal(o.open, null);
    assert.equal(o.label, "");
  });
  test("open all day and all night", () => {
    const o = E.open(shop({ hours: EVERY_DAY(["00:00", "24:00"]) }), NOW);
    assert.deepEqual([o.open, o.until, o.label], [true, null, "Open 24 hours"]);
  });
  test("until is right on the day the clocks change", () => {
    const o = E.open(shop(), at("2027-03-14", "12:00"));
    assert.equal(o.until, Date.UTC(2027, 2, 15, 2, 0)); // 7 PM at UTC-7
  });
  test("week in words", () => {
    const rows = E.week(c);
    assert.equal(rows.length, 7);
    assert.deepEqual([rows[1].name, rows[1].text], ["Monday", "Closed"]);
    assert.equal(rows[2].text, "10 AM to 7 PM");
    assert.equal(rows[3].text, "10:30 AM to 7 PM");
    assert.equal(rows[5].text, "11 AM to 2:30 PM and 5 PM to 2 AM");
    assert.deepEqual(rows[5].ranges, [[660, 870], [1020, 1560]]);
  });
  test("week with no hours known is empty, and all day has words of its own", () => {
    assert.deepEqual(E.week(shop({ hours: null })), []);
    assert.equal(E.week(shop({ hours: { 0: ["00:00", "24:00"] } }))[0].text, "Open 24 hours");
  });
  test("a 24-hour locale never shows a bare hour", () => {
    assert.equal(E.week(shop({ locale: "en-GB" }))[0].text, "10:00 to 19:00");
  });
  test("zones: the longest match wins", () => {
    const z = shop({ zones: [{ id: "south", name: "South", zips: ["905"] }, { id: "north", name: "North", zips: ["90501", "9050"] }] });
    assert.equal(E.zoneFor(z, "90501"), "north");
    assert.equal(E.zoneFor(z, "90501-1234"), "north");
    assert.equal(E.zoneFor(z, "90509"), "north");
    assert.equal(E.zoneFor(z, "90510"), "south");
    assert.equal(E.zoneFor(z, "10001"), null);
    assert.equal(E.zoneFor(z, null), null);
  });
});
