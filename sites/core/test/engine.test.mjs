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
  assert.equal(q.discounts.reduce((all, one) => all + one.cents, 0), q.discountCents);
  assert.ok(q.discounts.every((one) => one.cents > 0 && one.id && one.label));
  assert.ok(q.discounts.filter((one) => one.kind !== "bundle").length <= 1, "a code or a deal, never both");
  assert.equal(q.discountCode, (q.discounts.find((one) => one.kind === "code") || { id: null }).id);
  assert.equal(q.discountLabel === null, q.discounts.length === 0);
  assert.equal(q.creditUsed === null, q.creditUsed === null || q.creditUsed.count === 0);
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
  test("every day from 1990 to 2100 is counted as the calendar of the machine counts it", () => {
    const text = (ms) => new Date(ms).toISOString().slice(0, 10);
    let count = 0;
    for (let ms = Date.UTC(1990, 0, 1); ms <= Date.UTC(2100, 11, 31); ms += 24 * HOUR) {
      const date = text(ms);
      assert.equal(E.time.toMs(date, 0, "UTC"), ms, date);
      count += 1;
    }
    assert.equal(count, 40542);
  });
  test("a day that does not exist is not a date, in any month of those years", () => {
    const isDay = (date) => { try { E.time.toMs(date, 0, "UTC"); return true; } catch (err) { return false; } };
    for (let y = 1990; y <= 2100; y += 1) {
      for (let m = 1; m <= 12; m += 1) {
        const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const month = y + "-" + String(m).padStart(2, "0") + "-";
        assert.deepEqual([0, 28, 29, 30, 31, 32].map((d) => isDay(month + String(d).padStart(2, "0"))), [0, 28, 29, 30, 31, 32].map((d) => d > 0 && d <= last), month);
      }
    }
    for (const bad of ["2027-00-10", "2027-13-10", "2027-1-10", "2027-01-1", "2027/01/10", "2027-01-10 ", " 2027-01-10", "2027-01-10\n", "2027-0a-10", "\u0662027-01-10", "", "0050-01-01", null, undefined, 20270110, ["2027-01-10"]]) assert.equal(isDay(bad), false, String(bad));
    assert.deepEqual([isDay("0100-02-28"), isDay("1900-02-29"), isDay("2000-02-29"), isDay("9999-12-31")], [true, false, true, true]);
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
    assert.deepEqual(E.normalize(c), c);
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
    ["a pool and an item with one id", { items: [{ id: "rolls", name: "Rolls", priceCents: 1 }], pools: [{ id: "rolls", stock: 1 }] }, "pools[0].id is also the id of an item"],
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
    const secrets = ["HUSHHUSH", "864209", "private-api", "pk_test_stub", "owner-private", "abc123", "private-mark", "987123", "456789", "PRIVATE"];
    for (const secret of secrets) assert.ok(!json.includes(secret), secret + " is in the public shop");
    for (const key of ["codes", "console", "demoPin", "live", "visitFields", "alerts", "seed", "sample"]) assert.ok(!(key in out), key);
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

// ---------------------------------------------------------------------------

describe("quote: line prices", () => {
  test("one service", () => {
    const q = good(shop(), book());
    assert.equal(q.totalCents, 4500);
    assert.equal(q.minutes, 45);
    assert.deepEqual(q.lines[0], { id: "cut", name: "Haircut", qty: 1, unitCents: 4500, totalCents: 4500, minutes: 45, options: [], variants: [], note: null });
    addsUp(q);
  });
  test("options add to each, flat options are charged once", () => {
    // (4500 + 1000) x 2 = 11000, then the flat 500 once = 11500. Minutes: (45 + 10) x 2 + 5 = 115.
    const q = good(shop(), book({ lines: [{ id: "cut", qty: 2, options: ["beard", "wash"] }] }));
    assert.equal(q.lines[0].unitCents, 5500);
    assert.equal(q.totalCents, 11500);
    assert.equal(q.minutes, 115);
  });
  test("a variant's own price, and the service's price for it", () => {
    // polish: 10000 + the shared 2000. detail: 10000 + its own 3000, and 60 + 30 minutes.
    const polish = good(shop(), book({ lines: [{ id: "polish", variants: { size: "suv" } }] }));
    const detail = good(shop(), book({ lines: [{ id: "detail", variants: { size: "suv" } }] }));
    assert.deepEqual([polish.totalCents, polish.minutes], [12000, 80]);
    assert.deepEqual([detail.totalCents, detail.minutes], [13000, 90]);
    assert.deepEqual(detail.lines[0].variants, [{ id: "size", choice: "suv", name: "SUV", cents: 3000 }]);
  });
  test("quantity prices", () => {
    const c = shop({ services: [{ id: "feast", name: "Feast", mode: "day", priceCents: 2600, perDay: 1, qty: { min: 20, max: 300, step: 5, label: "guests" }, tiers: [[20, 2400], [50, 2200], [100, 2000]] }] });
    const total = (qty) => good(c, book({ lines: [{ id: "feast", qty }] })).totalCents;
    assert.equal(total(20), 48000); // 20 x 24
    assert.equal(total(45), 108000); // 45 x 24
    assert.equal(total(50), 110000); // 50 x 22
    assert.equal(total(100), 200000); // 100 x 20
  });
  test("a person's own price, only for that person", () => {
    const c = shop({ resources: [{ id: "ana", name: "Ana", priceCents: { cut: 5500 } }, { id: "ben", name: "Ben" }] });
    assert.equal(good(c, book({ slot: { start: THU, resourceId: "ana" } })).totalCents, 5500);
    assert.equal(good(c, book({ slot: { start: THU, resourceId: "ben" } })).totalCents, 4500);
    assert.equal(good(c, book({ slot: { start: THU, resourceId: "any" } })).totalCents, 4500);
  });
  test("a session time with its own price", () => {
    const c = shop({ services: [{ id: "sauna", name: "Sauna", mode: "session", minutes: 60, priceCents: 3500, capacity: 8,
      schedule: [{ days: [2], starts: ["11:00"], priceCents: 2500 }, { days: [2], starts: ["18:00"] }] }] });
    const total = (clock) => good(c, book({ lines: [{ id: "sauna", qty: 2 }], slot: { start: at("2027-01-05", clock) } })).totalCents;
    assert.equal(total("11:00"), 5000);
    assert.equal(total("18:00"), 7000);
  });
  test("two services in one visit add up", () => {
    const q = good(shop(), book({ lines: [{ id: "cut" }, { id: "shave" }] }));
    assert.deepEqual([q.totalCents, q.minutes], [7500, 75]);
  });
});

describe("quote: what is refused", () => {
  const c = shop({ gift: { amountsCents: [5000], services: ["cut"] }, packs: [{ id: "five", name: "Five cuts", priceCents: 20000, serviceId: "cut", count: 5 }], order: { minCents: 1000, maxCents: 10000, maxQty: 12 } });
  const line = (over) => book({ lines: [{ id: "cut", ...over }] });
  test("an id nobody knows", () => assert.equal(refused(c, line({ id: "zed" }), "bad_request").field, "lines[0].id"));
  test("an id that is a JavaScript word", () => refused(c, line({ id: "constructor" }), "bad_request"));
  test("a hidden service", () => refused(c, line({ id: "gone" }), "bad_request"));
  test("an item where a service belongs, and the other way round", () => {
    refused(c, line({ id: "taco" }), "bad_request");
    refused(c, { kind: "order", lines: [{ id: "cut" }] }, "bad_request");
  });
  test("no lines, too many lines", () => {
    refused(c, book({ lines: [] }), "bad_request");
    refused(c, { kind: "booking" }, "bad_request");
    refused(c, book({ lines: Array.from({ length: 41 }, () => ({ id: "cut" })) }), "bad_request");
  });
  test("quantities out of bounds", () => {
    for (const qty of [0, -1, 1.5, 11, "2", NaN, Infinity, 1e300]) refused(c, line({ qty }), "bad_request");
    assert.equal(refused(c, line({ qty: 11 }), "bad_request").field, "lines[0].qty");
  });
  test("quantities between the steps", () => {
    const f = shop({ services: [{ id: "feast", name: "Feast", mode: "day", priceCents: 100, perDay: 1, qty: { min: 20, max: 300, step: 5, label: "guests" } }] });
    assert.match(refused(f, book({ lines: [{ id: "feast", qty: 22 }] }), "bad_request").message, /steps of 5/);
    assert.match(refused(f, book({ lines: [{ id: "feast", qty: 10 }] }), "bad_request").message, /starts at 20 guests/);
  });
  test("options that do not go with the line", () => {
    assert.equal(refused(c, line({ options: ["salsa"] }), "bad_request").field, "lines[0].options");
    refused(c, line({ options: ["secret"] }), "bad_request"); // hidden
    refused(c, line({ options: ["beard", "beard"] }), "bad_request");
    refused(c, line({ options: "beard" }), "bad_request");
  });
  test("choice rules: at least and at most", () => {
    const plate = (options) => ({ kind: "order", lines: [{ id: "plate", options }] });
    assert.match(refused(c, plate([]), "bad_request").message, /Sauce: choose at least 1/);
    assert.equal(good(c, plate(["salsa", "lime"])).subtotalCents, 1325);
    const strict = shop({ items: [{ id: "plate", name: "Plate", priceCents: 1000, groups: [{ id: "s", name: "Sauce", max: 1, options: ["salsa", "lime"] }] }] });
    assert.match(refused(strict, plate(["salsa", "lime"]), "bad_request").message, /at most 1/);
  });
  test("variants: missing, unknown, not for this line", () => {
    const detail = (variants) => book({ lines: [{ id: "detail", variants }] });
    assert.equal(refused(c, detail(undefined), "bad_request").field, "lines[0].variants");
    refused(c, detail({ size: "tank" }), "bad_request");
    refused(c, detail({ size: "suv", paint: "red" }), "bad_request");
    refused(c, line({ variants: { size: "suv" } }), "bad_request");
  });
  test("things that can not be booked together", () => {
    const m = shop({ services: [...rawShop().services, { id: "feast", name: "Feast", mode: "day", priceCents: 100, perDay: 1 }] });
    refused(m, book({ lines: [{ id: "cut" }, { id: "feast" }] }), "mixed_lines");
    const k = shop({ services: [...rawShop().services, { id: "wash-bay", name: "Bay", minutes: 30, priceCents: 100, resourceKind: "bay" }] });
    refused(k, book({ lines: [{ id: "cut" }, { id: "wash-bay" }] }), "mixed_lines");
  });
  test("tips out of bounds", () => {
    refused(c, book({ tipCents: 4501 }), "bad_request"); // more than the subtotal of 4500
    refused(c, book({ tipCents: -1 }), "bad_request");
    refused(c, book({ tipCents: 1.5 }), "bad_request");
    refused(c, book({ tipPercent: 101 }), "bad_request");
    refused(c, book({ tipPercent: 20, tipCents: 100 }), "bad_request");
    assert.equal(good(c, book({ tipCents: 4500 })).tipCents, 4500);
  });
  test("an order that is too small, too big, or too many", () => {
    refused(c, { kind: "order", lines: [{ id: "taco", qty: 2 }] }, "min_order"); // 900 is under 1000
    good(c, { kind: "order", lines: [{ id: "plate", options: ["lime"] }] }); // 1250
    refused(c, { kind: "order", lines: [{ id: "plate", options: ["lime"], qty: 9 }] }, "max_order"); // 11250 is over 10000
    refused(c, { kind: "order", lines: [{ id: "taco", qty: 7 }, { id: "soda", qty: 6 }] }, "max_order"); // 13 pieces
    assert.equal(refused(c, { kind: "order", lines: [{ id: "taco", qty: 13 }] }, "max_order").field, "lines[0].qty");
  });
  test("gift amounts and services", () => {
    refused(c, { kind: "gift", amountCents: 2499 }, "bad_request");
    refused(c, { kind: "gift", amountCents: 50001 }, "bad_request");
    refused(c, { kind: "gift", amountCents: 5000.5 }, "bad_request");
    refused(c, { kind: "gift", lines: [{ id: "shave" }] }, "bad_request");
    refused(shop(), { kind: "gift", amountCents: 5000 }, "bad_request"); // no gift cards in this shop
  });
  test("a pack nobody sells, two packs at once", () => {
    refused(c, { kind: "pack", lines: [{ id: "six" }] }, "bad_request");
    refused(c, { kind: "pack", lines: [{ id: "five", qty: 2 }] }, "bad_request");
  });
  test("a kind that is not one, a person who is not there", () => {
    refused(c, { kind: "loan", lines: [{ id: "cut" }] }, "bad_request");
    refused(c, book({ slot: { start: THU, resourceId: "zed" } }), "bad_request");
    refused(c, book({ slot: { start: "tomorrow" } }), "bad_request");
    refused(c, null, "bad_request");
  });
  test("odd input never throws", () => {
    const odd = [undefined, null, 0, "x", [], {}, { lines: "x" }, { lines: [null] }, { lines: [{ id: {} }] }, { lines: [{ id: "cut", options: [{}] }] }, { lines: [{ id: "cut", variants: [] }] },
      { lines: [{ id: "cut", note: 5 }] }, { lines: [{ id: "cut" }], slot: 5 }, { lines: [{ id: "cut" }], partySize: "4" }, { lines: [{ id: "cut" }], code: {} }, { lines: [{ id: "cut" }], giftCode: 5 }, { kind: "__proto__" }];
    for (const request of odd) assert.equal(quote(c, request).ok, false, JSON.stringify(request));
  });
  test("the time is the caller's job: without it, it throws", () => assert.throws(() => E.quote(c, book(), {}), /nowMs/));
});

describe("quote: discounts, tax and tip", () => {
  const TAX = { percent: 7.75, on: ["items"] };
  const order = (lines, more) => ({ kind: "order", lines, ...more });
  test("tax on items, rounded once", () => {
    // 3 tacos = 1350. 7.75% = 104.625, so 105. Total 1455.
    const q = good(shop({ tax: TAX }), order([{ id: "taco", qty: 3 }]));
    assert.deepEqual([q.subtotalCents, q.taxCents, q.totalCents, q.dueNowCents], [1350, 105, 1455, 1455]);
    addsUp(q);
  });
  test("tax rounds half a cent up", () => {
    // 7.75% of 1000 = 77.5, so 78. 5% of 450 = 22.5, so 23.
    assert.equal(good(shop({ tax: TAX, items: [{ id: "a", name: "A", priceCents: 1000 }] }), order([{ id: "a" }])).taxCents, 78);
    assert.equal(good(shop({ tax: { percent: 5, on: ["items"] } }), order([{ id: "taco" }])).taxCents, 23);
  });
  test("tax is one rounding for the whole order, not one per line", () => {
    // Two lines of 450 at 5%: 900 x 5% = 45. By line it would be 23 + 23 = 46.
    assert.equal(good(shop({ tax: { percent: 5, on: ["items"] } }), order([{ id: "taco" }, { id: "taco", options: [] }])).taxCents, 45);
  });
  test("half a cent is found exactly where floating point would miss it", () => {
    // 8.875% of 400 = 35.5, so 36. 1.15% of 5000 = 57.5, so 58 (5000 * 1.15 / 100 is 57.49999... in floating point).
    assert.equal(good(shop({ tax: { percent: 8.875, on: ["items"] }, items: [{ id: "a", name: "A", priceCents: 400 }] }), order([{ id: "a" }])).taxCents, 36);
    assert.equal(good(shop({ tax: { percent: 1.15, on: ["items"] }, items: [{ id: "a", name: "A", priceCents: 5000 }] }), order([{ id: "a" }])).taxCents, 58);
  });
  test("things that are not taxable are left out", () => {
    // taco 450 taxed, soda 300 not: 5% of 450 = 22.5, so 23.
    assert.equal(good(shop({ tax: { percent: 5, on: ["items"] } }), order([{ id: "taco" }, { id: "soda" }])).taxCents, 23);
  });
  test("services are taxed only when the shop says so", () => {
    assert.equal(good(shop({ tax: TAX }), book()).taxCents, 0);
    assert.equal(good(shop({ tax: { percent: 10, on: ["services"] } }), book()).taxCents, 450);
  });
  test("a code: percent, whatever the capitals", () => {
    const c = shop({ codes: [{ code: "FIRST10", percent: 10 }] });
    const q = good(c, book({ code: " first10 " }));
    assert.deepEqual([q.discountCents, q.discountLabel, q.discountCode, q.totalCents], [450, "FIRST10", "FIRST10", 4050]);
  });
  test("a code: half a cent rounds up", () => {
    // 15% of 450 = 67.5, so 68.
    assert.equal(good(shop({ codes: [{ code: "AB", percent: 15 }] }), order([{ id: "taco" }], { code: "AB" })).discountCents, 68);
  });
  test("a code in cents never takes more than there is", () => {
    const c = shop({ codes: [{ code: "BIG", cents: 9900 }] });
    const q = good(c, book({ code: "BIG" }));
    assert.deepEqual([q.discountCents, q.totalCents, q.dueNowCents], [4500, 0, 0]);
  });
  test("tax is taken after the discount", () => {
    // 2 tacos = 900, less 10% = 810. 7.75% of 810 = 62.775, so 63. Total 873.
    const q = good(shop({ tax: TAX, codes: [{ code: "TEN", percent: 10 }] }), order([{ id: "taco", qty: 2 }], { code: "TEN" }));
    assert.deepEqual([q.discountCents, q.taxCents, q.totalCents], [90, 63, 873]);
  });
  test("a discount over taxed and untaxed things is shared fairly", () => {
    // taco 450 + soda 300 = 750, less 100. The taco's share of the 100 is 60, so 390 is taxed: 10% = 39.
    const q = good(shop({ tax: { percent: 10, on: ["items"] }, codes: [{ code: "ONE", cents: 100 }] }), order([{ id: "taco" }, { id: "soda" }], { code: "ONE" }));
    assert.deepEqual([q.taxCents, q.totalCents], [39, 689]);
  });
  test("a code that ended, starts too low, belongs elsewhere or was used", () => {
    const c = shop({ codes: [
      { code: "OLD", percent: 10, until: "2027-01-03" }, { code: "TODAY", percent: 10, until: "2027-01-04" }, { code: "MIN", percent: 10, minCents: 5000 },
      { code: "FOOD", percent: 10, on: "order" }, { code: "ONCE", percent: 10, once: true }] });
    refused(c, book({ code: "OLD" }), "code_invalid");
    good(c, book({ code: "TODAY" })); // the last day counts
    assert.match(refused(c, book({ code: "MIN" }), "code_invalid").message, /\$50/);
    refused(c, book({ code: "FOOD" }), "code_invalid");
    good(c, order([{ id: "taco" }], { code: "FOOD" }));
    good(c, book({ code: "ONCE" }));
    refused(c, book({ code: "ONCE" }), "code_invalid", { codeUsedBefore: true });
    refused(c, book({ code: "NOPE" }), "code_invalid");
  });
  test("the live definition of a code comes first", () => {
    const c = shop({ codes: [{ code: "TEN", percent: 10 }] });
    assert.equal(good(c, book({ code: "ten" }), { code: { code: "TEN", percent: 50, on: "any" } }).discountCents, 2250);
    refused(c, book({ code: "ten" }), "code_invalid", { code: { code: "TEN", percent: 50, until: NOW - 1 } });
    // A definition of some other code is not used for this one.
    refused(c, book({ code: "zed" }), "code_invalid", { code: { code: "TEN", percent: 50 } });
  });
  test("a deal applies by the time of purchase for orders", () => {
    const c = shop({ deals: [{ id: "early", name: "Early bird", percent: 20, on: "items", days: [1], from: "07:00", to: "09:30" }] });
    const q = (clock) => E.quote(c, order([{ id: "taco", qty: 2 }]), { nowMs: at("2027-01-04", clock) });
    assert.deepEqual([q("09:00").discountCents, q("09:00").discountLabel, q("09:00").discountCode], [180, "Early bird", null]); // 20% of 900
    assert.equal(q("09:30").discountCents, 0); // the end is not part of it
    assert.equal(q("06:59").discountCents, 0);
    assert.equal(E.quote(c, order([{ id: "taco" }]), { nowMs: at("2027-01-05", "08:00") }).discountCents, 0); // a Tuesday
  });
  test("a deal applies by the time of the visit for bookings", () => {
    const c = shop({ deals: [{ id: "tue", name: "Quiet Tuesday", cents: 500, on: "services", days: [2] }] });
    assert.equal(good(c, book({ slot: { start: TUE } })).discountCents, 500);
    assert.equal(good(c, book({ slot: { start: THU } })).discountCents, 0);
    assert.equal(good(c, book()).discountCents, 0); // no time chosen yet
  });
  test("a deal on items leaves services alone", () => {
    const c = shop({ deals: [{ id: "d", name: "Deal", percent: 10, on: "items" }] });
    // Prepaid codes: 3 tacos 1350 and a cut 4500. 10% of the tacos only = 135.
    const q = good(c, { kind: "code", lines: [{ id: "taco", qty: 3 }, { id: "cut" }] });
    assert.deepEqual([q.discountCents, q.totalCents], [135, 5715]);
  });
  test("a deal that runs past midnight belongs to the evening it starts on", () => {
    const c = shop({ deals: [{ id: "late", name: "Late", percent: 10, days: [5], from: "22:00", to: "26:00" }] });
    const off = (ms) => E.quote(c, order([{ id: "taco", qty: 2 }]), { nowMs: ms }).discountCents;
    assert.equal(off(at("2027-01-08", "23:00")), 90); // Friday night
    assert.equal(off(at("2027-01-09", "01:00")), 90); // Saturday, 1 AM
    assert.equal(off(at("2027-01-09", "23:00")), 0);
  });
  test("a code or a deal, whichever takes more, never both", () => {
    const c = shop({ codes: [{ code: "FIVE", cents: 500 }, { code: "NINE", cents: 900 }, { code: "TWENTY", percent: 20 }], deals: [{ id: "d", name: "Deal", cents: 900 }] });
    const of = (code) => { const q = good(c, book({ code, slot: { start: THU } })); return [q.discountCents, q.discountLabel, q.discountCode]; };
    assert.deepEqual(of("FIVE"), [900, "Deal", null]);
    assert.deepEqual(of("TWENTY"), [900, "Deal", null]); // 20% of 4500 = 900: a tie keeps the code for another day
    assert.deepEqual(good(c, book({ code: "TWENTY", lines: [{ id: "cut", qty: 2 }], slot: { start: THU } })).discountCents, 1800);
  });
  test("a tip is a percentage of the subtotal after the discount, before tax", () => {
    // 900 - 90 = 810. 18% = 145.8, so 146. Tax 10% of 810 = 81. Total 810 + 81 + 146 = 1037.
    const c = shop({ tax: { percent: 10, on: ["items"] }, codes: [{ code: "TEN", percent: 10 }] });
    const q = good(c, order([{ id: "taco", qty: 2 }], { code: "TEN", tipPercent: 18 }));
    assert.deepEqual([q.tipCents, q.taxCents, q.totalCents], [146, 81, 1037]);
  });
  test("gift cards are never taxed and take no code and no tip", () => {
    const c = shop({ tax: { percent: 10, on: ["items", "services"] }, gift: { services: ["cut"] }, codes: [{ code: "TEN", percent: 10 }] });
    assert.deepEqual([good(c, { kind: "gift", amountCents: 7500 }).totalCents, good(c, { kind: "gift", lines: [{ id: "cut" }] }).totalCents], [7500, 4500]);
    refused(c, { kind: "gift", amountCents: 7500, code: "TEN" }, "code_invalid");
    refused(c, { kind: "gift", amountCents: 7500, tipCents: 100 }, "bad_request");
  });
  test("packs, plans and prepaid codes", () => {
    const c = shop({ packs: [{ id: "five", name: "Five cuts", priceCents: 20000, serviceId: "cut", count: 5 }], passes: { selfRefund: true },
      plans: [{ id: "monthly", name: "Monthly", priceCents: 8900, serviceId: "cut" }], codes: [{ code: "TEN", percent: 10 }], tax: { percent: 10, on: ["items"] } });
    assert.equal(good(c, { kind: "pack", lines: [{ id: "five" }], code: "TEN" }).totalCents, 18000);
    const plan = good(c, { kind: "plan", lines: [{ id: "monthly" }] });
    assert.deepEqual([plan.totalCents, plan.dueNowCents, plan.policy.needsCard], [8900, 8900, true]);
    assert.equal(plan.policy.sentences.later, "$89 is charged every month until you stop the plan.");
    refused(c, { kind: "plan", lines: [{ id: "monthly" }], code: "TEN" }, "code_invalid");
    // 2 tacos 900 + 10% tax 90 = 990.
    const code = good(c, { kind: "code", lines: [{ id: "taco", qty: 2 }] });
    assert.deepEqual([code.totalCents, code.policy.type, code.policy.sentences.cancel], [990, "prepay", "You can cancel for a full refund until it is used."]);
  });
  test("many random orders always add up", () => {
    // A fixed little generator, so the same orders are tried every time.
    let seed = 7;
    const roll = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let i = 0; i < 400; i += 1) {
      const c = shop({ tax: { percent: [0, 7.75, 8.875, 10.25][roll(4)], on: ["items", "services"] }, codes: [{ code: "XY", ...(roll(2) ? { percent: roll(101) } : { cents: roll(3000) }) }],
        policy: [null, DEPOSIT, HOLD, CARD, PREPAY, { ...DEPOSIT, depositCents: 1234, depositPercent: null, balanceHours: 48 }][roll(6)] });
      const isOrder = roll(2) === 1;
      const request = isOrder
        ? { kind: "order", lines: [{ id: "taco", qty: 1 + roll(9) }, { id: "soda", qty: 1 + roll(9) }] }
        : { kind: "booking", lines: [{ id: "cut", qty: 1 + roll(3), options: roll(2) ? ["beard", "wash"] : [] }, { id: "shave" }], slot: { start: NOW + (1 + roll(20)) * DAY } };
      if (roll(2)) request.code = "XY";
      if (roll(2)) request.tipPercent = roll(30);
      const facts = {};
      if (roll(2)) { request.giftCode = "G"; facts.gift = { balanceCents: 1 + roll(12000), serviceId: null }; }
      if (!isOrder && roll(2)) { request.useCredit = true; facts.credits = [{ serviceId: "cut", left: 1 + roll(4) }]; }
      const q = quote(c, request, facts);
      if (!q.ok) { assert.equal(q.error.code, "min_order"); continue; } // an order that ends up under 50 cents
      addsUp(q);
    }
  });
});

describe("quote: what is due now", () => {
  const with_ = (policy, more) => shop({ policy, ...more });
  const at_ = (start, more) => book({ slot: { start }, ...more });

  test("deposit in percent, with the sentences", () => {
    // 50% of 4500 = 2250 now, 2250 at the visit.
    const q = good(with_(DEPOSIT), at_(at("2027-01-06", "14:30")));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.policy.depositCents, q.policy.needsCard], [2250, 2250, 2250, true]);
    assert.deepEqual([q.policy.lateFeeCents, q.policy.noShowFeeCents], [2250, 2250]);
    assert.equal(show(q.policy.cancelBy), "2027-01-05 14:30");
    assert.deepEqual(q.policy.sentences, {
      now: "A $22.50 deposit is charged now.",
      later: "The remaining $22.50 is due at your visit.",
      cancel: "Free to cancel until Tue, Jan 5 at 2:30 PM. After that the $22.50 deposit is kept."
    });
    addsUp(q);
  });
  test("deposit is on the price after the discount, tax and tip wait", () => {
    // 4500 - 450 = 4050. Half is 2025. Tax 10% = 405, tip 10% = 405. Total 4860, so 2835 later.
    const c = with_(DEPOSIT, { tax: { percent: 10, on: ["services"] }, codes: [{ code: "TEN", percent: 10 }] });
    const q = good(c, at_(THU, { code: "TEN", tipPercent: 10 }));
    assert.deepEqual([q.totalCents, q.dueNowCents, q.dueLaterCents], [4860, 2025, 2835]);
  });
  test("deposit: half a cent rounds up", () => {
    // 33% of 4550 = 1501.5, so 1502.
    const c = shop({ policy: { ...DEPOSIT, depositPercent: 33 }, services: [{ id: "cut", name: "Cut", minutes: 30, priceCents: 4550 }] });
    assert.equal(good(c, book()).dueNowCents, 1502);
  });
  test("a fixed deposit is never more than the total", () => {
    const c = with_({ type: "deposit", depositCents: 9900 });
    const q = good(c, book());
    assert.deepEqual([q.dueNowCents, q.dueLaterCents], [4500, 0]);
    assert.equal(q.policy.sentences.later, "");
  });
  test("a deposit under 50 cents becomes 50", () => {
    // 1% of 4500 = 45, and a card can not take that.
    const q = good(with_({ type: "deposit", depositPercent: 1 }), book());
    assert.deepEqual([q.dueNowCents, q.dueLaterCents], [50, 4450]);
  });
  test("no time chosen yet: the hours instead of a date", () => {
    const q = good(with_(DEPOSIT), book());
    assert.equal(q.policy.cancelBy, null);
    assert.equal(q.policy.sentences.cancel, "Free to cancel up to 24 hours before your visit. After that the $22.50 deposit is kept.");
  });
  test("booked inside the free time: no promise of a date that has passed", () => {
    const q = good(with_(DEPOSIT), at_(NOW + 5 * HOUR));
    assert.equal(q.policy.sentences.cancel, "Your visit is less than 24 hours away, so it is too late to cancel for free. If you cancel, the $22.50 deposit is kept.");
  });
  test("card: nothing now", () => {
    const q = good(with_(CARD), at_(THU));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.holdCents, q.policy.needsCard], [0, 4500, 0, true]);
    assert.deepEqual([q.policy.lateFeeCents, q.policy.noShowFeeCents], [1500, 4500]); // $15, and 100% of $45
    assert.equal(q.policy.sentences.now, "No charge now. Your card is kept on file.");
    assert.equal(q.policy.sentences.later, "$45 is due at your visit.");
    assert.equal(q.policy.sentences.cancel, "Free to cancel until Wed, Jan 6 at 2:30 PM. After that a $15 late fee is charged to your card. If you do not come, a $45 no-show fee is charged to your card.");
  });
  test("hold within 5 days is placed now", () => {
    const q = good(with_(HOLD), at_(NOW + 5 * DAY)); // exactly 5 days still counts
    assert.deepEqual([q.dueNowCents, q.holdCents, q.holdWhen, q.holdAt], [0, 5000, "now", null]);
    assert.equal(q.policy.sentences.now, "$50 is held on your card, not charged.");
    assert.match(q.policy.sentences.cancel, /After that the \$50 is charged\.$/);
  });
  test("hold further away is placed later", () => {
    // 5 days and a minute away. 72 hours before Jan 9, 9:01 AM is Jan 6, 9:01 AM.
    const q = good(with_(HOLD), at_(NOW + 5 * DAY + MIN));
    assert.deepEqual([q.holdWhen, show(q.holdAt)], ["later", "2027-01-06 09:01"]);
    assert.equal(q.policy.sentences.now, "Your card is saved now. On Wed, Jan 6, $50 is held on it, not charged.");
  });
  test("a hold is never placed more than 96 hours before", () => {
    const q = good(with_({ ...HOLD, holdLeadHours: 200 }), at_(NOW + 10 * DAY));
    assert.equal(q.holdAt, NOW + 10 * DAY - 96 * HOUR);
  });
  test("a hold per guest is multiplied by the party", () => {
    const c = shop({ policy: { type: "hold", holdPerGuestCents: 1000, noShow: "hold", lateFee: { perGuestCents: 500 } }, resources: [{ id: "t1", kind: "table", name: "T1", seats: { min: 1, max: 6 } }],
      services: [{ id: "dinner", name: "Dinner", mode: "table", priceCents: 0, minutesByParty: [[6, 90]], partyMax: 6 }] });
    const q = good(c, { lines: [{ id: "dinner" }], partySize: 4, slot: { start: THU } });
    assert.deepEqual([q.holdCents, q.policy.noShowFeeCents, q.policy.lateFeeCents], [4000, 4000, 2000]);
    assert.equal(q.policy.sentences.later, "");
    refused(c, { lines: [{ id: "dinner" }], partySize: 7 }, "bad_request");
    refused(c, { lines: [{ id: "dinner" }] }, "bad_request");
    refused(c, { lines: [{ id: "dinner" }], partySize: 0 }, "bad_request");
  });
  test("a small party size typed in can not shrink a fee for places that are taken", () => {
    const c = shop({ policy: { type: "card", noShow: { perGuestCents: 1000 } }, services: [{ id: "sauna", name: "Sauna", mode: "session", minutes: 60, priceCents: 3000, capacity: 8, schedule: [{ days: [4], starts: ["14:30"] }] }] });
    assert.equal(good(c, book({ lines: [{ id: "sauna", qty: 5 }], partySize: 1 })).policy.noShowFeeCents, 5000);
  });
  test("prepay: all of it now, and it stays paid after the free time", () => {
    const q = good(with_(PREPAY), at_(THU, { tipCents: 500 }));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.policy.lateFeeCents, q.policy.noShowFeeCents, q.policy.needsCard], [5000, 0, 5000, 5000, false]);
    assert.equal(q.policy.sentences.now, "The full $50 is charged now.");
    assert.match(q.policy.sentences.cancel, /After that what you paid is not refunded\.$/);
  });
  test("prepay with a smaller late fee of its own", () => {
    const q = good(with_({ ...PREPAY, lateFee: { percent: 20 } }), at_(THU));
    assert.equal(q.policy.lateFeeCents, 900); // 20% of 4500
    assert.match(q.policy.sentences.cancel, /After that \$9 of what you paid is kept\. If you do not come, what you paid is not refunded\.$/);
  });
  test("none: no payment step and no terms", () => {
    const q = good(shop(), at_(THU));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.policy.type, q.policy.needsCard, q.policy.lateFeeCents], [0, 4500, "none", false, 0]);
    assert.deepEqual(q.policy.sentences, { now: "No charge now.", later: "$45 is due at your visit.", cancel: "" });
  });
  test("the strictest policy of the lines wins", () => {
    const c = shop({ policy: { type: "card", noShow: { cents: 1000 } }, services: [
      { id: "a", name: "A", minutes: 30, priceCents: 4000 }, { id: "b", name: "B", minutes: 30, priceCents: 6000, policy: { type: "deposit", depositPercent: 20 } },
      { id: "c", name: "C", minutes: 30, priceCents: 1000, policy: { type: "hold", holdCents: 2500 } }, { id: "d", name: "D", minutes: 30, priceCents: 1000, policy: { type: "deposit", depositPercent: 50 } }] });
    const of = (...ids) => good(c, { lines: ids.map((id) => ({ id })) });
    assert.equal(of("a", "c").policy.type, "hold");
    assert.equal(of("c", "a", "b").policy.type, "deposit");
    assert.equal(of("a", "b").dueNowCents, 2000); // 20% of 10000
    assert.equal(of("b", "d").dueNowCents, 3500); // of two deposits the larger: 50% of 7000
  });
  test("under: another policy for small totals", () => {
    const c = with_({ ...DEPOSIT, under: { cents: 5000, type: "card", lateFee: null, noShow: { cents: 2500 } } });
    const small = good(c, at_(THU));
    assert.deepEqual([small.policy.type, small.dueNowCents, small.policy.lateFeeCents, small.policy.noShowFeeCents, small.policy.cancelHours], ["card", 0, 0, 2500, 24]);
    const large = good(c, at_(THU, { lines: [{ id: "cut", options: ["wash"] }] })); // exactly 5000 is not under
    assert.deepEqual([large.policy.type, large.dueNowCents], ["deposit", 2500]);
    assert.equal(small.policy.sentences.cancel, "Free to cancel until the visit starts. If you do not come, a $25 no-show fee is charged to your card.");
  });
  test("balanceHours: the rest goes to the saved card before the visit", () => {
    const q = good(with_({ ...DEPOSIT, balanceHours: 48 }), at_(THU));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, show(q.balanceAt)], [2250, 2250, "2027-01-05 14:30"]);
    assert.equal(q.policy.sentences.later, "The remaining $22.50 is charged to your card on Tue, Jan 5 at 2:30 PM.");
  });
  test("balanceHours: when that moment has passed, everything is due now", () => {
    const q = good(with_({ ...DEPOSIT, balanceHours: 48 }), at_(NOW + 48 * HOUR));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.balanceAt], [4500, 0, null]);
    assert.deepEqual([q.policy.depositCents, q.policy.lateFeeCents], [2250, 2250]); // the fee is still the deposit
    assert.equal(q.policy.sentences.now, "The full $45 is charged now.");
    assert.match(q.policy.sentences.cancel, /it is too late|After that the \$22\.50 deposit is kept/);
  });
  test("balanceHours: a rest too small for a card is taken with the deposit", () => {
    // 4500 with a deposit of 4460 leaves 40 cents, which no card can be charged later.
    const q = good(with_({ type: "deposit", depositCents: 4460, balanceHours: 48 }), at_(THU));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.balanceAt], [4500, 0, null]);
  });
  test("no time yet: no moment for the balance", () => assert.equal(good(with_({ ...DEPOSIT, balanceHours: 48 }), book()).balanceAt, null));
  test("a total of nothing needs no payment step", () => {
    const c = with_(DEPOSIT, { codes: [{ code: "FREE", percent: 100 }] });
    const q = good(c, at_(THU, { code: "FREE" }));
    assert.deepEqual([q.totalCents, q.dueNowCents, q.policy.needsCard, q.policy.lateFeeCents], [0, 0, false, 0]);
  });
  test("a starting price says so", () => {
    const c = shop({ services: [{ id: "cut", name: "Color", minutes: 60, priceCents: 9000, from: true }] });
    assert.equal(good(c, book()).policy.sentences.later, "$90 is due at your visit. That is the starting price. The final price is set at your visit.");
  });
  test("an order under 50 cents can not be paid by card", () => {
    const c = shop({ items: [{ id: "mint", name: "Mint", priceCents: 25 }] });
    refused(c, { kind: "order", lines: [{ id: "mint" }] }, "min_order");
    assert.equal(good(c, { kind: "order", lines: [{ id: "mint", qty: 2 }] }).dueNowCents, 50);
  });
});

describe("quote: gift cards", () => {
  const order = { kind: "order", lines: [{ id: "taco", qty: 5 }], giftCode: "GIFT" }; // 2250
  const gift = (balanceCents) => ({ gift: { balanceCents, serviceId: null } });
  test("pays all of it", () => {
    const q = good(shop(), order, gift(5000));
    assert.deepEqual([q.giftCents, q.dueNowCents, q.totalCents], [2250, 0, 2250]);
    assert.equal(q.policy.sentences.now, "The full $22.50 is paid from your gift card. Nothing is charged now.");
  });
  test("pays a part", () => {
    const q = good(shop(), order, gift(1000));
    assert.deepEqual([q.giftCents, q.dueNowCents], [1000, 1250]);
    assert.equal(q.policy.sentences.now, "$10 is paid from your gift card and $12.50 is charged to your card now.");
  });
  test("never leaves a card 1 to 49 cents", () => {
    // 2250 with 2249 on the card would leave 1 cent: it pays 2200 and the card pays 50.
    for (const [balance, pays, card] of [[2249, 2200, 50], [2201, 2200, 50], [2200, 2200, 50], [2199, 2199, 51], [2250, 2250, 0]]) {
      const q = good(shop(), order, gift(balance));
      assert.deepEqual([q.giftCents, q.dueNowCents], [pays, card], "balance " + balance);
    }
  });
  test("first what is due now, then what is due later", () => {
    // Deposit 2250 now, 2250 later. 3000 pays the deposit and 750 of the rest.
    const c = shop({ policy: DEPOSIT });
    const q = good(c, book({ slot: { start: THU }, giftCode: "GIFT" }), gift(3000));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.giftCents], [0, 1500, 3000]);
    assert.equal(q.policy.sentences.now, "A $22.50 deposit is paid from your gift card. Nothing is charged now.");
    assert.equal(q.policy.sentences.later, "The remaining $15 is due at your visit.");
    addsUp(q);
  });
  test("part of a deposit", () => {
    const q = good(shop({ policy: DEPOSIT }), book({ slot: { start: THU }, giftCode: "GIFT" }), gift(1000));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.giftCents], [1250, 2250, 1000]);
    assert.equal(q.policy.sentences.now, "A $22.50 deposit is due now: $10 from your gift card and $12.50 charged to your card.");
  });
  test("what is held back from the deposit goes to the rest", () => {
    // Deposit 2250, gift 2230: 20 cents would be left. The gift pays 2200 now, the card 50, and the other 30 come off the rest.
    const q = good(shop({ policy: DEPOSIT }), book({ slot: { start: THU }, giftCode: "GIFT" }), gift(2230));
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.giftCents], [50, 2220, 2230]);
    addsUp(q);
  });
  test("a deposit fully paid by gift card needs no card, unless a balance will be charged", () => {
    const request = book({ slot: { start: THU }, giftCode: "GIFT" });
    assert.equal(good(shop({ policy: DEPOSIT }), request, gift(3000)).policy.needsCard, false);
    assert.equal(good(shop({ policy: { ...DEPOSIT, balanceHours: 24 } }), request, gift(3000)).policy.needsCard, true);
  });
  test("nothing on it, or not a card at all", () => {
    refused(shop(), order, "gift_empty", gift(0));
    refused(shop(), order, "gift_invalid");
  });
  test("one bought for a service covers one of that service at today's price", () => {
    const facts = { gift: { balanceCents: 4000, serviceId: "cut" } }; // bought when a cut was $40, now $45
    const q = good(shop(), book({ lines: [{ id: "cut", options: ["beard"] }], giftCode: "GIFT" }), facts);
    assert.deepEqual([q.giftCents, q.dueLaterCents], [4500, 1000]);
    assert.match(refused(shop(), book({ lines: [{ id: "shave" }], giftCode: "GIFT" }), "gift_invalid", facts).message, /Haircut/);
  });
  test("a gift card does not buy gift cards or plans", () => {
    const c = shop({ gift: {}, plans: [{ id: "m", name: "M", priceCents: 1000 }] });
    refused(c, { kind: "gift", amountCents: 5000, giftCode: "GIFT" }, "gift_invalid", gift(9000));
    refused(c, { kind: "plan", lines: [{ id: "m" }], giftCode: "GIFT" }, "gift_invalid", gift(9000));
  });
});

describe("quote: credits from packs and plans", () => {
  const c = shop({ policy: { ...DEPOSIT, withCredit: { lateFee: { cents: 1200 }, noShow: { cents: 1300 } } } });
  const request = (qty, more) => book({ lines: [{ id: "cut", qty }], slot: { start: THU }, useCredit: true, ...more });
  const credits = (left) => ({ credits: [{ serviceId: "cut", left }] });
  test("a covered line costs nothing", () => {
    const q = good(c, request(1), credits(3));
    assert.deepEqual(q.creditUsed, { serviceId: "cut", count: 1, source: "credits" });
    assert.deepEqual([q.totalCents, q.creditCents, q.dueNowCents, q.dueLaterCents, q.policy.needsCard], [4500, 4500, 0, 0, true]);
    addsUp(q);
  });
  test("paid with credit: the policy's withCredit fees", () => {
    const q = good(c, request(1), credits(3));
    assert.deepEqual([q.policy.lateFeeCents, q.policy.noShowFeeCents], [1200, 1300]);
    assert.equal(q.policy.sentences.now, "This visit is paid with your credit. No charge now. Your card is kept on file.");
    assert.match(q.policy.sentences.cancel, /After that a \$12 late fee is charged to your card and the credit is not returned\. If you do not come, a \$13 no-show fee/);
  });
  test("a fee for a visit on credit needs a card, whatever the usual policy", () => {
    const fees = { lateFee: { cents: 1200 }, noShow: { cents: 1300 } };
    for (const usual of [DEPOSIT, { type: "deposit", depositCents: 2000 }, CARD, HOLD, PREPAY, { type: "none" }, { ...DEPOSIT, under: { cents: 15000, type: "none" } }]) {
      const q = good(shop({ policy: { ...usual, withCredit: fees } }), request(1), credits(3));
      const label = JSON.stringify(usual);
      assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.policy.needsCard, q.policy.lateFeeCents, q.policy.noShowFeeCents], [0, 0, true, 1200, 1300], label);
      assert.notEqual(q.policy.type, "none", label); // there are terms, so the customer is asked to agree to them
      assert.match(q.policy.sentences.now, usual.type === "hold" ? /held on/ : /No charge now\. Your card is kept on file\.$/, label);
      assert.match(q.policy.sentences.cancel, /a \$12 late fee is charged to your card and the credit is not returned\. If you do not come, a \$13 no-show fee is charged to your card/, label);
      // One of the two is enough.
      assert.equal(good(shop({ policy: { ...usual, withCredit: { noShow: { cents: 1300 } } } }), request(1), credits(3)).policy.needsCard, true, label);
    }
    // Not for someone who pays with money at a shop that takes no card.
    const plain = good(shop({ policy: { type: "none", withCredit: fees } }), request(1, { useCredit: false }));
    assert.deepEqual([plain.policy.type, plain.policy.needsCard, plain.policy.noShowFeeCents, plain.policy.sentences.cancel], ["none", false, 0, ""]);
  });
  test("no fee for a visit on credit: nothing is asked for, and no card is talked about", () => {
    for (const withCredit of [undefined, null, { lateFee: null, noShow: null }, { lateFee: { cents: 0 } }]) {
      for (const usual of [DEPOSIT, PREPAY, { type: "none" }]) {
        const q = good(shop({ policy: { ...usual, withCredit } }), request(1), credits(3));
        assert.deepEqual([q.policy.type, q.policy.needsCard], [usual.type, false]);
        assert.ok(!/your card/.test(Object.values(q.policy.sentences).join(" ")), JSON.stringify(q.policy.sentences));
      }
    }
    // A fee of the shop's usual terms, and no card to take it from: it is still said, without the card.
    const q = good(shop({ policy: { ...DEPOSIT, lateFee: { cents: 2000 }, noShow: null } }), request(1), credits(3));
    assert.equal(q.policy.needsCard, false);
    assert.match(q.policy.sentences.cancel, /After that a \$20 late fee applies and the credit is not returned\.$/);
  });
  test("covers part of a line, the rest at the normal price", () => {
    // 3 places at 4500 = 13500, 2 covered, 4500 to pay: 2250 now and 2250 later, normal fees.
    const q = good(c, request(3), credits(2));
    assert.equal(q.creditUsed.count, 2);
    assert.deepEqual([q.creditCents, q.dueNowCents, q.dueLaterCents, q.policy.lateFeeCents], [9000, 2250, 2250, 2250]);
    assert.match(q.policy.sentences.now, /^A \$22\.50 deposit is charged now/);
  });
  test("a discount and tax are shared with the covered places", () => {
    // 3 x 4500 = 13500. 10% off = 1350, net 12150. Tax 10% = 1215. Total 13365.
    // One place left to pay: 4500 - 450 = 4050, tax 405, so 4455. Covered: 13365 - 4455 = 8910.
    const t = shop({ tax: { percent: 10, on: ["services"] }, codes: [{ code: "TEN", percent: 10 }] });
    const q = good(t, request(3, { code: "TEN" }), credits(2));
    assert.deepEqual([q.totalCents, q.creditCents, q.dueLaterCents], [13365, 8910, 4455]);
    addsUp(q);
  });
  test("extras are paid on top, and so is a flat one", () => {
    // 4500 + beard 1000 + wash 500 = 6000. The credit pays the 4500.
    const q = good(c, book({ lines: [{ id: "cut", options: ["beard", "wash"] }], slot: { start: THU }, useCredit: true }), credits(1));
    assert.deepEqual([q.totalCents, q.creditCents, q.dueNowCents, q.dueLaterCents], [6000, 4500, 750, 750]);
    // It is still a visit paid with a pack, so the fees agreed for that count.
    assert.deepEqual([q.policy.lateFeeCents, q.policy.noShowFeeCents, q.policy.needsCard], [1200, 1300, true]);
    assert.equal(q.policy.sentences.now, "A $7.50 deposit is charged now. Your credit pays for the service itself.");
    addsUp(q);
  });
  test("a flat option stays to pay when only part is covered", () => {
    // (4500 x 2) + 500 = 9500. One covered = 4500, 5000 to pay.
    const q = good(c, book({ lines: [{ id: "cut", qty: 2, options: ["wash"] }], useCredit: true }), credits(1));
    assert.deepEqual([q.creditCents, q.dueNowCents + q.dueLaterCents], [4500, 5000]);
  });
  test("the tip is still paid", () => {
    const q = good(c, request(1, { tipCents: 700 }), credits(1));
    assert.deepEqual([q.creditCents, q.dueNowCents, q.dueLaterCents], [4500, 0, 700]);
  });
  test("a plan: no limit, a limit, and used up", () => {
    const plan = (left) => ({ plan: { id: "m", serviceId: "cut", left } });
    assert.deepEqual(good(c, request(2), plan(null)).creditUsed, { serviceId: "cut", count: 2, source: "plan" });
    assert.equal(good(c, request(2), plan(1)).creditUsed.count, 1);
    refused(c, request(1), "no_credit", plan(0));
  });
  test("a plan that is used up leaves the pack", () => {
    const q = good(c, request(1), { plan: { id: "m", serviceId: "cut", left: 0 }, credits: [{ serviceId: "cut", left: 2 }] });
    assert.equal(q.creditUsed.source, "credits");
  });
  test("a plan goes before the pack when it covers as much", () => {
    const both = (plan, pack) => ({ plan: { id: "m", serviceId: "cut", left: plan }, credits: [{ serviceId: "cut", left: pack }] });
    const used = (qty, facts) => { const { source, count } = good(c, request(qty), facts).creditUsed; return [source, count]; };
    assert.deepEqual(used(1, both(1, 5)), ["plan", 1]); // a day on a plan is not worth a visit that was paid for
    assert.deepEqual(used(2, both(1, 5)), ["credits", 2]);
    assert.deepEqual(used(3, both(2, 1)), ["plan", 2]);
    assert.deepEqual(used(2, both(null, 5)), ["plan", 2]);
  });
  test("no credit, or credit for something else", () => {
    refused(c, request(1), "no_credit");
    refused(c, request(1), "no_credit", { credits: [{ serviceId: "shave", left: 4 }] });
    assert.equal(good(c, request(1, { useCredit: false }), credits(4)).creditUsed, null);
  });
  test("credit and gift card together", () => {
    // One of two covered, 4500 to pay. Deposit 2250 now. Gift 6000 pays all 4500.
    const q = good(c, request(2, { giftCode: "G" }), { ...credits(1), gift: { balanceCents: 6000 } });
    assert.deepEqual([q.giftCents, q.dueNowCents, q.dueLaterCents], [4500, 0, 0]);
    addsUp(q);
  });
  test("a gift of the same service is not spent on extras", () => {
    const facts = { ...credits(1), gift: { balanceCents: 4500, serviceId: "cut" } };
    const of = (qty) => good(c, book({ lines: [{ id: "cut", qty, options: ["beard"] }], useCredit: true, giftCode: "G" }), facts);
    assert.deepEqual([of(1).giftCents, of(1).dueNowCents + of(1).dueLaterCents], [0, 1000]);
    assert.deepEqual([of(2).giftCents, of(2).dueNowCents + of(2).dueLaterCents], [4500, 2000]); // the credit one place, the gift the other
  });
  test("paid whole with a credit: a code would take nothing off, so it is not used up", () => {
    const t = shop({ policy: DEPOSIT, codes: [{ code: "TEN", percent: 10, once: true }] });
    const q = good(t, request(1, { code: "TEN" }), credits(1));
    assert.deepEqual([q.creditCents, q.discountCents, q.discountCode, q.dueNowCents + q.dueLaterCents], [4500, 0, null, 0]);
    assert.equal(good(t, request(2, { code: "TEN" }), credits(1)).discountCode, "TEN");
    refused(t, request(1, { code: "TEN" }), "code_invalid", { ...credits(1), codeUsedBefore: true }); // one that is not valid still says so
    addsUp(q);
  });
});

/* The whole sum at once: a detail for $100, $120 with Ana. An SUV is $30 more, wax $20, clay $10.
   10% off with a code, 10% tax. Under $200 a card is kept in place of the deposit. */
describe("a pack visit with everything on it", () => {
  const over = {
    resources: [{ id: "ana", name: "Ana", priceCents: { full: 12000 } }, { id: "ben", name: "Ben" }],
    options: [{ id: "wax", name: "Wax", priceCents: 2000 }, { id: "clay", name: "Clay", priceCents: 1000 }],
    services: [{ id: "full", name: "Full detail", minutes: 60, priceCents: 10000, variants: ["size"], variantAdds: { suv: { addCents: 3000 } }, options: ["wax", "clay"] }],
    items: [], tax: { percent: 10, on: ["services"] }, codes: [{ code: "TEN", percent: 10 }],
    policy: { ...DEPOSIT, under: { cents: 20000, type: "card", lateFee: { cents: 1500 }, noShow: { percent: 100 } } }
  };
  const c = shop(over);
  const ask = (qty, more) => ({
    kind: "booking", lines: [{ id: "full", qty, options: ["wax", "clay"], variants: { size: "suv" } }], slot: { start: THU, resourceId: "ana" }, useCredit: true, code: "TEN", ...more
  });
  const have = { credits: [{ serviceId: "full", left: 1 }], gift: { balanceCents: 2500 } };

  test("one place", () => {
    // 12000 + 3000 + 2000 + 1000 = 18000, less 1800 = 16200, tax 1620, tip 1000: 18820, under 20000.
    // The credit pays Ana's 12000: less 1200 and with 1080 tax, 11880. To pay: 6000 - 600 + 540 + 1000 = 6940.
    // The gift card pays 2500 of it, 4440 is left. A no-show is 100% of the 5400 the visit still costs.
    const q = good(c, ask(1, { tipCents: 1000, giftCode: "G" }), have);
    assert.deepEqual([q.subtotalCents, q.discountCents, q.taxCents, q.totalCents], [18000, 1800, 1620, 18820]);
    assert.deepEqual([q.creditCents, q.giftCents, q.dueNowCents, q.dueLaterCents], [11880, 2500, 0, 4440]);
    assert.deepEqual([q.policy.type, q.policy.lateFeeCents, q.policy.noShowFeeCents], ["card", 1500, 5400]);
    assert.equal(q.policy.sentences.now, "Your credit pays for the service itself. $25 is paid from your gift card. No charge now. Your card is kept on file.");
    assert.equal(q.policy.sentences.later, "The remaining $44.40 is due at your visit.");
    addsUp(q);
  });
  test("two places, one of them covered", () => {
    // 36000 less 3600 = 32400, tax 3240: 35640, so the deposit. The credit pays 11880.
    // Left: 24000 less 2400 = 21600. Half of it now, 10800. Later 10800 + tax 2160 = 12960.
    const q = good(c, ask(2), have);
    assert.deepEqual([q.totalCents, q.creditCents, q.dueNowCents, q.dueLaterCents, q.creditUsed.count], [35640, 11880, 10800, 12960, 1]);
    assert.equal(q.policy.sentences.now, "A $108 deposit is charged now. 1 place is paid with your credit.");
    addsUp(q);
  });
  test("whoever does it, the same is left to pay", () => {
    const left = (resourceId) => { const q = good(c, ask(1, { slot: { start: THU, resourceId } }), have); return q.totalCents - q.creditCents; };
    assert.deepEqual([left("ana"), left("ben")], [5940, 5940]); // 5400 + 540
  });
  test("prepaid: the bigger size is charged now, and both come back or both stay", () => {
    const p = shop({ ...over, policy: PREPAY });
    const q = good(p, ask(1), have);
    assert.deepEqual([q.dueNowCents, q.dueLaterCents, q.policy.lateFeeCents], [5940, 0, 5940]);
    assert.equal(q.policy.sentences.now, "The $59.40 your credit does not cover is charged now.");
    assert.match(q.policy.sentences.cancel, /After that what you paid is not refunded and the credit is not returned\.$/);
    const b = booked(p, ask(1), have);
    const inTime = E.cancelOutcome(b, [paid("prepay", 5940)], THU - 12 * HOUR, p);
    assert.deepEqual([inTime.free, inTime.refundCents, inTime.returnCredit], [true, 5940, true]);
    assert.equal(inTime.sentence, "There is no fee: your $59.40 is refunded and your credit goes back.");
    const late = E.cancelOutcome(b, [paid("prepay", 5940)], THU - 12 * HOUR + 1, p);
    assert.deepEqual([late.free, late.feeCents, late.refundCents, late.returnCredit], [false, 5940, 0, false]);
    assert.equal(late.sentence, "A $59.40 late fee applies and is kept from what you paid, and the credit is not returned.");
    const byShop = E.cancelOutcome(b, [paid("prepay", 5940)], THU, p, "shop");
    assert.deepEqual([byShop.refundCents, byShop.returnCredit], [5940, true]);
  });
  test("the terms for a pack visit count when only extras are paid", () => {
    const p = shop({ ...over, policy: { ...DEPOSIT, withCredit: { lateFee: { cents: 1200 }, noShow: null } } });
    const b = booked(p, ask(1), have); // half of 5400 now
    assert.deepEqual([b.quote.dueNowCents, b.quote.policy.lateFeeCents, b.quote.policy.noShowFeeCents], [2700, 1200, 0]);
    const late = E.cancelOutcome(b, [paid("deposit", 2700)], THU, p);
    assert.deepEqual([late.feeCents, late.refundCents, late.returnCredit], [1200, 1500, false]);
    const missed = E.noShowOutcome(b, [paid("deposit", 2700)], p);
    assert.deepEqual([missed.feeCents, missed.refundCents, missed.returnCredit], [0, 2700, false]);
    assert.deepEqual(good(p, ask(2), have).policy.lateFeeCents, 10800); // a place without a credit: the usual terms
  });
  test("a fee above what was paid says its number", () => {
    const p = shop({ ...over, policy: { ...PREPAY, withCredit: { lateFee: { cents: 9900 } } } });
    assert.match(good(p, ask(1), have).policy.sentences.cancel, /After that a \$99 late fee applies and the credit is not returned/);
  });
  test("many random pack visits add up, and settle when they are cancelled", () => {
    let seed = 5;
    const roll = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const some = (list) => list.filter(() => roll(2));
    for (let i = 0; i < 600; i += 1) {
      const type = ["deposit", "card", "hold", "prepay", "none"][roll(5)];
      const fee = () => [null, "deposit", { percent: roll(101) }, { cents: roll(9000) }][roll(4)];
      const policy = type === "none" ? null : { type, depositPercent: 1 + roll(100), holdCents: 50 + roll(6000), cancelHours: 24, lateFee: fee(), noShow: fee(), balanceHours: roll(3) ? null : 48,
        withCredit: roll(2) ? { lateFee: fee(), noShow: fee() } : null, under: roll(2) ? { cents: 100 * roll(300), type: "card", lateFee: null, noShow: { cents: 2500 } } : null };
      const p = shop({ ...over, policy, tax: { percent: [0, 7.75, 8.875][roll(3)], on: ["services"] }, codes: [{ code: "TEN", ...(roll(2) ? { percent: roll(101) } : { cents: roll(7000) }) }],
        services: [...over.services, { id: "vac", name: "Vacuum", minutes: 20, priceCents: 1 + roll(3000) }], deals: roll(3) ? [] : [{ id: "thu", name: "Thursday", percent: 5, days: [4] }] });
      const line = (id) => (id === "vac" ? { id, qty: 1 + roll(2) } : { id, qty: 1 + roll(3), options: some(["wax", "clay"]), variants: { size: ["sedan", "suv"][roll(2)] } });
      const request = { kind: "booking", lines: ["full", ...some(["full", "vac"])].map(line), slot: { start: THU, resourceId: ["ana", "ben"][roll(2)] }, useCredit: true,
        code: roll(2) ? "TEN" : undefined, tipCents: roll(2) ? roll(900) : 0, giftCode: roll(2) ? "G" : undefined };
      const facts = { credits: [{ serviceId: roll(5) ? "full" : "vac", left: 1 + roll(4) }], gift: { balanceCents: 1 + roll(9000) } };
      const q = quote(p, request, facts);
      if (!q.ok) { assert.ok(["no_credit", "min_order"].includes(q.error.code), q.error.message); continue; }
      addsUp(q);
      const covered = q.creditUsed;
      const price = covered.serviceId === "vac" ? p.index.services.vac.priceCents : request.slot.resourceId === "ana" ? 12000 : 10000;
      if (!q.discountCents && !q.taxCents) assert.equal(q.creditCents, covered.count * price);
      assert.ok(q.creditCents <= Math.ceil(covered.count * price * 1.08875));
      for (const text of Object.values(q.policy.sentences)) assert.ok(text === "" || (/^[A-Z$0-9].*\.$/.test(text) && !/[!\u2014\u2013]|undefined|null|NaN/.test(text)), text);
      const rows = q.dueNowCents ? [paid("deposit", q.dueNowCents)] : [];
      const money = { paid: q.dueNowCents, gift: q.giftCents, held: 0 };
      const b = { quote: q, fee_done: false };
      const inTime = E.cancelOutcome(b, rows, THU - 24 * HOUR, p);
      assert.deepEqual([inTime.refundCents, inTime.returnGiftCents, inTime.returnCredit, inTime.feeCents], [q.dueNowCents, q.giftCents, true, 0]);
      const late = E.cancelOutcome(b, rows, THU, p);
      settles(late, money);
      if (type !== "none") assert.equal(late.returnCredit, false);
      settles(E.noShowOutcome(b, rows, p), money);
    }
  });
});

// ---------------------------------------------------------------------------

/* A reservation row as the store keeps it. */
function row(resource, date, from, to, more = {}) {
  return { resource_id: resource, start_at: at(date, from), end_at: at(date, to), units: 1, capacity: 1, ...more };
}

const times = (result, tz) => result.slots.map((slot) => show(slot.start, tz).slice(11));
const free = (config, query, reservations = [], nowMs = NOW) => E.slots(config, query, { reservations }, nowMs);

describe("need", () => {
  test("adds up the lines and finds who can do all of it", () => {
    const c = shop({ resources: [{ id: "ana", name: "Ana" }, { id: "ben", name: "Ben", services: ["shave"] }, { id: "cy", name: "Cy", services: ["cut", "shave"] }, { id: "b1", kind: "bay", name: "Bay" }] });
    const n = E.need(c, { lines: [{ id: "cut", options: ["beard"] }, { id: "shave" }] });
    assert.deepEqual(n, { ok: true, mode: "appointment", minutes: 85, before: 0, after: 0, resourceKind: "staff", resourceIds: ["ana", "cy"], units: 1, zone: null, days: 0 });
  });
  test("a service that names its people", () => {
    const c = shop({ services: [{ id: "cut", name: "Cut", minutes: 30, priceCents: 1, resources: ["ben"] }] });
    assert.deepEqual(E.need(c, { lines: [{ id: "cut" }] }).resourceIds, ["ben"]);
  });
  test("bad lines are an answer, not a crash", () => {
    assert.equal(E.need(shop(), { lines: [{ id: "zed" }] }).error.code, "bad_request");
    assert.equal(E.need(shop(), null).ok, false);
  });
});

describe("slots: appointments", () => {
  const cut = { lines: [{ id: "cut" }], date: "2027-01-05" };
  const one = (over) => shop({ resources: [{ id: "ana", name: "Ana" }], ...over });

  test("a whole day on the grid, done by closing", () => {
    // 10:00 to 19:00, 45 minutes: the last start is 18:15. (18:15 - 10:00) / 15 minutes + 1 = 34.
    const r = free(one(), cut);
    assert.equal(r.slots.length, 34);
    assert.deepEqual([times(r)[0], times(r)[1], times(r).at(-1)], ["10:00", "10:15", "18:15"]);
    assert.deepEqual(r.slots[0], { start: at("2027-01-05", "10:00"), end: at("2027-01-05", "10:45"), resourceId: "ana", left: 1, label: "10:00 AM" });
    assert.equal(r.reason, null);
  });
  test("the grid counts from opening, not from the hour", () => {
    const c = one({ hours: { 2: ["10:10", "12:00"] }, booking: { slotMinutes: 30 } });
    assert.deepEqual(times(free(c, cut)), ["10:10", "10:40", "11:10"]);
  });
  test("two ranges, each with its own grid", () => {
    const c = one({ hours: { 2: [["10:00", "11:30"], ["14:05", "15:20"]] }, booking: { slotMinutes: 30 } });
    assert.deepEqual(times(free(c, cut)), ["10:00", "10:30", "14:05", "14:35"]);
  });
  test("reservations in the way", () => {
    // Taken 12:00 to 13:00. 45 minutes: 11:15 ends at 12:00 and is fine, 13:00 is fine.
    const got = times(free(one(), cut, [row("ana", "2027-01-05", "12:00", "13:00")]));
    assert.ok(got.includes("11:15") && got.includes("13:00"));
    for (const t of ["11:30", "11:45", "12:00", "12:45"]) assert.ok(!got.includes(t), t);
  });
  test("someone else's reservation, or a row that is not active, is not in the way", () => {
    assert.equal(free(one(), cut, [row("zed", "2027-01-05", "10:00", "19:00"), row("ana", "2027-01-05", "10:00", "19:00", { active: false })]).slots.length, 34);
  });
  test("buffers keep a gap to the next booking", () => {
    const c = one({ services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 1, buffer: { before: 10, after: 5 } }] });
    const got = times(free(c, cut, [row("ana", "2027-01-05", "12:00", "13:00")]));
    assert.ok(got.includes("11:00")); // 10:50 to 11:50
    assert.ok(!got.includes("11:15")); // would need the chair until 12:05
    assert.ok(!got.includes("13:00")); // would need it from 12:50
    assert.ok(got.includes("13:15"));
  });
  test("buffers may run past closing and before opening", () => {
    const c = one({ services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 1, buffer: { before: 30, after: 30 } }] });
    const got = times(free(c, cut));
    assert.deepEqual([got[0], got.at(-1)], ["10:00", "18:15"]);
  });
  test("lead time: only later times today", () => {
    // 11:50 with 60 minutes of notice: 12:50, so the first is 13:00.
    const got = times(free(one(), cut, [], at("2027-01-05", "11:50")));
    assert.equal(got[0], "13:00");
    assert.equal(times(free(one(), cut, [], at("2027-01-05", "12:00")))[0], "13:00"); // exactly an hour is enough
  });
  test("why there is nothing: too soon, too far, closed, full", () => {
    assert.equal(free(one(), cut, [], at("2027-01-05", "18:00")).reason, "too_soon");
    assert.equal(free(one(), { ...cut, date: "2027-01-02" }).reason, "too_soon");
    assert.equal(free(one(), { ...cut, date: "2027-02-04" }).reason, "too_far"); // 31 days
    assert.equal(free(one(), { ...cut, date: "2027-02-03" }).reason, null); // 30 days
    assert.equal(free(one({ closed: ["2027-01-05"] }), cut).reason, "closed");
    assert.equal(free(one({ hours: { 3: ["10:00", "19:00"] } }), cut).reason, "closed");
    assert.equal(free(one({ hours: null }), cut).reason, "closed");
    assert.equal(free(one(), cut, [row("ana", "2027-01-05", "10:00", "19:00")]).reason, "full");
  });
  test("one-off hours replace the week", () => {
    const c = one({ hoursOn: { "2027-01-05": ["12:00", "13:00"] } });
    assert.deepEqual(times(free(c, cut)), ["12:00", "12:15"]);
  });
  test("a person's own hours and days off", () => {
    const c = shop({ resources: [{ id: "ana", name: "Ana", hours: { 2: ["12:00", "13:00"] } }, { id: "ben", name: "Ben", off: ["2027-01-05"] }] });
    assert.deepEqual(times(free(c, cut)), ["12:00", "12:15"]);
    assert.equal(free(c, { ...cut, date: "2027-01-06" }).slots[0].resourceId, "ben");
  });
  test("on a day with one-off hours nobody works outside them", () => {
    const c = one({ resources: [{ id: "ana", name: "Ana", hours: EVERY_DAY(["09:00", "13:00"]) }], hoursOn: { "2027-01-05": ["12:00", "18:00"] } });
    assert.deepEqual(times(free(c, cut)), ["12:00", "12:15"]);
  });
  test("a service that is only offered at certain times", () => {
    const c = one({ services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 1, only: { days: [2], from: "16:00", to: "17:00" } }] });
    assert.deepEqual(times(free(c, cut)), ["16:00", "16:15"]);
    assert.equal(free(c, { ...cut, date: "2027-01-06" }).reason, "closed");
  });
  test("work longer than the day", () => {
    const c = one({ hours: { 2: ["10:00", "10:30"] } });
    assert.deepEqual([free(c, cut).slots.length, free(c, cut).reason], [0, "short_day"]);
  });
  test("hours past midnight belong to the evening they start on", () => {
    const c = one({ hours: { 5: ["22:00", "26:00"] }, booking: { slotMinutes: 60 } });
    const r = free(c, { ...cut, date: "2027-01-08" });
    assert.deepEqual(r.slots.map((slot) => show(slot.start)), ["2027-01-08 22:00", "2027-01-08 23:00", "2027-01-09 00:00", "2027-01-09 01:00"]);
    // At 12:10 AM the 1 AM start is still on offer, on Friday's list.
    const late = E.slots(shop({ ...c, booking: { slotMinutes: 60, leadMinutes: 30 } }), { ...cut, date: "2027-01-08" }, {}, at("2027-01-09", "00:10"));
    assert.deepEqual(late.slots.map((slot) => show(slot.start)), ["2027-01-09 01:00"]);
  });
  test("first available: the union of everyone's times, with how many are free", () => {
    const r = free(shop(), cut, [row("ana", "2027-01-05", "10:00", "19:00")]);
    assert.equal(r.slots.length, 34);
    assert.ok(r.slots.every((slot) => slot.resourceId === "ben" && slot.left === 1));
    assert.equal(free(shop(), cut).slots[0].left, 2);
  });
  test("first available goes to whoever has the least booked that day", () => {
    const at4 = (reservations) => free(shop(), cut, reservations).slots.find((slot) => slot.label === "4:00 PM").resourceId;
    assert.equal(at4([]), "ana"); // a tie goes by the order in shop.js
    assert.equal(at4([row("ana", "2027-01-05", "10:00", "11:00")]), "ben");
    assert.equal(at4([row("ana", "2027-01-05", "10:00", "11:00"), row("ben", "2027-01-05", "10:00", "12:00")]), "ana");
    assert.equal(at4([row("ana", "2027-01-06", "10:00", "19:00")]), "ana"); // another day does not count
    assert.equal(at4([row("ana", "2027-01-05", "10:00", "11:00", { kind: "block" })]), "ana"); // time off is not work
  });
  test("one person asked for by name", () => {
    const r = free(shop(), { ...cut, resourceId: "ben" }, [row("ben", "2027-01-05", "10:00", "18:15")]);
    assert.deepEqual(r.slots.map((slot) => [slot.label, slot.resourceId, slot.left]), [["6:15 PM", "ben", 1]]);
    assert.equal(free(shop(), { ...cut, resourceId: "zed" }).error.code, "bad_request");
  });
  test("bad questions", () => {
    assert.equal(free(shop(), { ...cut, date: "2027-02-30" }).reason, "bad_request");
    assert.equal(free(shop(), { date: "2027-01-05", lines: [{ id: "zed" }] }).error.code, "bad_request");
    assert.throws(() => E.slots(shop(), cut, {}), /nowMs/);
  });
});

describe("slots: days the clocks change", () => {
  const night = (tz) => shop({ tz, resources: [{ id: "ana", name: "Ana" }], hours: { 0: ["00:00", "05:00"] }, booking: { slotMinutes: 60, horizonDays: 365 }, services: [{ id: "cut", name: "Cut", minutes: 60, priceCents: 1 }] });
  const ask = (tz, date) => E.slots(night(tz), { lines: [{ id: "cut" }], date }, {}, NOW);
  test("spring forward: the hour that is missing is not offered twice", () => {
    for (const tz of [LA, NY]) {
      const r = ask(tz, "2027-03-14");
      assert.deepEqual(times(r, tz), ["00:00", "01:00", "03:00", "04:00"]);
      assert.ok(r.slots.every((slot) => slot.end - slot.start === HOUR));
    }
  });
  test("fall back: the repeated hour is offered once, the first time", () => {
    for (const tz of [LA, NY]) {
      const r = ask(tz, "2027-11-07");
      assert.deepEqual(times(r, tz), ["00:00", "01:00", "02:00", "03:00", "04:00"]);
      assert.equal(r.slots[2].start - r.slots[1].start, 2 * HOUR);
    }
  });
  test("a normal opening day after the change starts at 10 on the wall clock", () => {
    const c = shop({ booking: { horizonDays: 365 } });
    const first = (date) => E.slots(c, { lines: [{ id: "cut" }], date }, {}, NOW).slots[0].start;
    assert.equal(first("2027-03-13"), Date.UTC(2027, 2, 13, 18, 0));
    assert.equal(first("2027-03-14"), Date.UTC(2027, 2, 14, 17, 0));
    assert.equal(first("2027-11-07"), Date.UTC(2027, 10, 7, 18, 0));
  });
  test("work across the change still takes its real length and ends by closing", () => {
    const c = shop({ hours: { 0: ["00:00", "04:00"] }, booking: { slotMinutes: 60, horizonDays: 365 }, services: [{ id: "cut", name: "Cut", minutes: 180, priceCents: 1 }] });
    // Midnight to 4 AM is only 3 real hours on 2027-03-14, so one start fits. On 2027-11-07 it is 5, so 0:00, 1:00 fit, and 2 AM does not.
    assert.deepEqual(times(E.slots(c, { lines: [{ id: "cut" }], date: "2027-03-14" }, {}, NOW)), ["00:00"]);
    assert.deepEqual(times(E.slots(c, { lines: [{ id: "cut" }], date: "2027-11-07" }, {}, NOW)), ["00:00", "01:00"]);
  });
  test("cancelBy is 24 real hours before, across the change", () => {
    const q = good(shop({ policy: DEPOSIT }), book({ slot: { start: at("2027-03-14", "14:00") } }));
    assert.equal(show(q.policy.cancelBy), "2027-03-13 13:00");
  });
});

describe("slots: vans and zones", () => {
  const c = shop({
    zones: [{ id: "north", name: "North", zips: ["905"] }, { id: "south", name: "South", zips: ["906"] }, { id: "far", name: "Far", zips: ["907"] }],
    resources: [{ id: "v1", kind: "van", name: "Van 1", zoneDays: { 2: ["north"], 3: ["south"] } }, { id: "v2", kind: "van", name: "Van 2", zoneDays: { 2: ["north", "south"] } }],
    services: [{ id: "wash", name: "Wash", minutes: 60, priceCents: 9000, resourceKind: "van", address: true, buffer: { before: 5, after: 10 } }],
    booking: { travelMinutes: 30, slotMinutes: 60 }
  });
  const ask = (postal, date, reservations, more) => free(c, { lines: [{ id: "wash" }], postal, date, ...more }, reservations);
  test("only vans that go there that day", () => {
    assert.deepEqual(ask("90501", "2027-01-05").slots[0].left, 2);
    assert.deepEqual([ask("90601", "2027-01-05").slots[0].left, ask("90601", "2027-01-05").slots[0].resourceId], [1, "v2"]);
    assert.equal(ask("90601", "2027-01-06").slots[0].resourceId, "v1");
  });
  test("out of area, and not that day", () => {
    assert.equal(ask("10001", "2027-01-05").reason, "out_of_area");
    assert.equal(ask("90701", "2027-01-05").reason, "out_of_area"); // a zone no van serves
    assert.equal(ask("90501", "2027-01-07").reason, "not_that_day");
  });
  test("travel is added before the job", () => {
    const n = E.need(c, { lines: [{ id: "wash" }], postal: "90501" });
    assert.deepEqual([n.before, n.after, n.zone, n.resourceIds], [35, 10, "north", ["v1", "v2"]]);
    // v2 is busy until 12:00. The next job needs 35 minutes before, so 12:00 is not possible and 13:00 is.
    const got = times(ask("90601", "2027-01-05", [row("v2", "2027-01-05", "10:00", "12:00")]));
    assert.equal(got[0], "13:00");
  });
  test("a zone typed in does not beat the ZIP", () => {
    assert.equal(ask("10001", "2027-01-05", [], { zone: "north" }).reason, "out_of_area");
    assert.ok(ask(undefined, "2027-01-05", [], { zone: "north" }).slots.length > 0);
    assert.equal(ask(undefined, "2027-01-05").error.field, "postal");
  });
  test("a price does not need the address yet", () => {
    assert.equal(good(c, { lines: [{ id: "wash" }] }).totalCents, 9000);
  });
  test("place reserves the travel and says the zone", () => {
    const start = at("2027-01-05", "13:00");
    const p = E.place(c, { lines: [{ id: "wash" }], postal: "90601", slot: { start } }, {}, NOW);
    assert.deepEqual([p.ok, p.resource_id, p.zone], [true, "v2", "south"]);
    assert.deepEqual([show(p.start_at), show(p.end_at)], ["2027-01-05 13:00", "2027-01-05 14:00"]);
    assert.deepEqual([show(p.reservations[0].start_at), show(p.reservations[0].end_at)], ["2027-01-05 12:25", "2027-01-05 14:10"]);
    assert.equal(E.place(c, { lines: [{ id: "wash" }], postal: "10001", slot: { start } }, {}, NOW).code, "out_of_area");
    const wrongDay = E.place(c, { lines: [{ id: "wash" }], postal: "90501", slot: { start: at("2027-01-07", "13:00") } }, {}, NOW);
    assert.deepEqual([wrongDay.code, wrongDay.reason], ["out_of_area", "not_that_day"]);
  });
});

describe("slots: tables", () => {
  const c = shop({
    hours: { 2: ["17:00", "23:00"], 5: ["17:00", "26:00"] },
    resources: [{ id: "t6", kind: "table", name: "Six", seats: { min: 4, max: 6 } }, { id: "t2a", kind: "table", name: "Two A", seats: { min: 1, max: 2 } },
      { id: "t2b", kind: "table", name: "Two B", seats: { min: 1, max: 2 } }, { id: "t4", kind: "table", name: "Four", seats: { min: 2, max: 4 } }],
    services: [{ id: "dinner", name: "Dinner", mode: "table", priceCents: 0, minutesByParty: [[2, 90], [4, 105], [6, 120]], partyMin: 1, partyMax: 6, lastStart: "24:30" }],
    booking: { slotMinutes: 30 }
  });
  const ask = (partySize, reservations, date = "2027-01-05") => free(c, { lines: [{ id: "dinner" }], partySize, date }, reservations);
  test("the smallest table that fits, and how many could", () => {
    assert.deepEqual([ask(2).slots[0].resourceId, ask(2).slots[0].left], ["t2a", 3]);
    assert.deepEqual([ask(3).slots[0].resourceId, ask(3).slots[0].left], ["t4", 1]);
    assert.deepEqual([ask(4).slots[0].resourceId, ask(4).slots[0].left], ["t4", 2]);
    assert.deepEqual([ask(5).slots[0].resourceId, ask(5).slots[0].left], ["t6", 1]);
  });
  test("a longer sitting for a bigger party", () => {
    const length = (n) => { const s = ask(n).slots[0]; return (s.end - s.start) / MIN; };
    assert.deepEqual([length(1), length(2), length(3), length(4), length(5)], [90, 90, 105, 105, 120]);
  });
  test("the next table up when the small ones are taken, then full", () => {
    const night = (id) => row(id, "2027-01-05", "17:00", "23:00");
    assert.equal(ask(2, [night("t2a")]).slots[0].resourceId, "t2b");
    assert.equal(ask(2, [night("t2a"), night("t2b")]).slots[0].resourceId, "t4");
    assert.equal(ask(2, [night("t2a"), night("t2b"), night("t4")]).reason, "full"); // the six is for four and up
  });
  test("a party no table seats", () => {
    const small = shop({ ...c, resources: [{ id: "t2", kind: "table", name: "Two", seats: { min: 1, max: 2 } }] });
    assert.equal(free(small, { lines: [{ id: "dinner" }], partySize: 5, date: "2027-01-05" }).reason, "full");
  });
  test("a sitting ends by closing", () => assert.equal(times(ask(2)).at(-1), "21:30"));
  test("a kitchen open past midnight, with a last start", () => {
    const got = ask(2, [], "2027-01-08").slots.map((slot) => show(slot.start));
    assert.equal(got.at(-1), "2027-01-09 00:30");
    const early = shop({ ...c, services: [{ ...c.services[0], lastStart: "21:00" }] });
    assert.equal(times(free(early, { lines: [{ id: "dinner" }], partySize: 2, date: "2027-01-08" })).at(-1), "21:00");
  });
  test("place after midnight finds the evening before", () => {
    const p = E.place(c, { lines: [{ id: "dinner" }], partySize: 2, slot: { start: at("2027-01-09", "00:30") } }, {}, NOW);
    assert.deepEqual([p.ok, p.date, p.resource_id], [true, "2027-01-08", "t2a"]);
  });
});

describe("slots: sessions", () => {
  const rawSauna = { id: "sauna", name: "Sauna", mode: "session", minutes: 60, priceCents: 3000, capacity: 8, schedule: [{ days: [2], starts: ["07:00"], label: "Quiet" }] };
  const c = shop({
    services: [{ id: "sauna", name: "Sauna", mode: "session", minutes: 60, priceCents: 3000, capacity: 8, buffer: { after: 15 },
      schedule: [{ days: [2], starts: ["07:00", "11:00", "12:00"], label: "Quiet" }, { days: [2, 3], starts: ["18:00"] }] },
    { id: "plunge", name: "Plunge", mode: "session", minutes: 30, priceCents: 1000, capacity: 3, schedule: [{ days: [2], starts: ["11:00"] }] }]
  });
  const ask = (qty, reservations, date = "2027-01-05") => free(c, { lines: [{ id: "sauna", qty }], date }, reservations);
  const seats = (from, to, units) => row("session:sauna", "2027-01-05", from, to, { units, capacity: 8 });
  test("one slot per scheduled start, even before the shop's opening hours", () => {
    const r = ask(1);
    assert.deepEqual(times(r), ["07:00", "11:00", "12:00", "18:00"]);
    assert.deepEqual([r.slots[0].left, r.slots[0].resourceId, r.slots[0].name], [8, "session:sauna", "Quiet"]);
    assert.deepEqual(times(ask(1, [], "2027-01-06")), ["18:00"]);
    assert.equal(ask(1, [], "2027-01-07").reason, "closed");
  });
  test("what kind of session it is and what a place costs", () => {
    const priced = shop({ ...c, services: [
      { ...rawSauna, schedule: [{ days: [2], starts: ["07:00"], label: "Quiet", priceCents: 2200 }, { days: [2], starts: ["18:00"] }] },
      { id: "plunge", name: "Plunge", mode: "session", minutes: 30, priceCents: 1000, capacity: 3, schedule: [{ days: [2], starts: ["18:00"] }] }] });
    const of = (config, lines, more) => free(config, { lines, date: "2027-01-05", ...more }, []).slots.map((slot) => [slot.kind, slot.priceCents]);
    assert.deepEqual(of(priced, [{ id: "sauna" }]), [["Quiet", 2200], [null, 3000]]);
    assert.deepEqual(of(priced, [{ id: "sauna", qty: 8 }], { all: true }), [["Quiet", 2200], [null, 3000]]); // for one place
    assert.deepEqual(of(priced, [{ id: "sauna" }, { id: "plunge" }]), [[null, 4000]]);
    assert.deepEqual(of(E.publicConfig(priced), [{ id: "sauna" }]), [["Quiet", 2200], [null, 3000]]);
    // What the slot says is what the quote charges.
    const start = at("2027-01-05", "07:00");
    assert.equal(good(priced, { kind: "booking", lines: [{ id: "sauna", qty: 2 }], slot: { start } }).totalCents, 4400);
    const unset = shop({ demo: false, services: [{ ...rawSauna, priceCents: null }] });
    assert.deepEqual(of(unset, [{ id: "sauna" }])[0], ["Quiet", null]);
    assert.ok(!("priceCents" in free(shop(), { lines: [{ id: "cut" }], date: "2027-01-05" }).slots[0]));
  });
  test("places left, and a party that does not fit", () => {
    const taken = [seats("11:00", "12:00", 3), seats("11:00", "12:00", 3)];
    assert.equal(ask(2, taken).slots[1].left, 2);
    assert.deepEqual(times(ask(3, taken)), ["07:00", "12:00", "18:00"]); // the next session is not touched
  });
  test("several lines of one session count together", () => {
    const query = { lines: [{ id: "sauna", qty: 5 }, { id: "sauna", qty: 4 }], date: "2027-01-05" };
    assert.equal(E.need(c, query).units, 9);
    assert.equal(free(c, query).reason, "full");
  });
  test("closed days and one-off hours cut the schedule", () => {
    const shut = shop({ ...c, closed: ["2027-01-05"] });
    assert.equal(free(shut, { lines: [{ id: "sauna" }], date: "2027-01-05" }).reason, "closed");
    const short = shop({ ...c, hoursOn: { "2027-01-05": ["10:00", "12:00"] } });
    assert.deepEqual(times(free(short, { lines: [{ id: "sauna" }], date: "2027-01-05" })), ["11:00"]);
  });
  test("place counts places, and the buffer does not eat into the next session", () => {
    const start = at("2027-01-05", "11:00");
    const p = E.place(c, { lines: [{ id: "sauna", qty: 3 }], slot: { start, resourceId: "session:sauna" } }, { reservations: [seats("11:00", "12:00", 5)] }, NOW);
    assert.deepEqual(p.reservations, [{ resource_id: "session:sauna", start_at: start, end_at: start + HOUR, units: 3, capacity: 8, kind: "booking" }]);
    assert.equal(E.place(c, { lines: [{ id: "sauna", qty: 4 }], slot: { start } }, { reservations: [seats("11:00", "12:00", 5)] }, NOW).code, "slot_taken");
  });
  test("two sessions at one start take a place in each", () => {
    const start = at("2027-01-05", "11:00");
    const query = { lines: [{ id: "sauna" }, { id: "plunge" }], date: "2027-01-05", slot: { start } };
    assert.deepEqual([times(free(c, query)), free(c, query).slots[0].left], [["11:00"], 3]);
    assert.deepEqual(E.place(c, query, {}, NOW).reservations.map((r) => [r.resource_id, r.units, r.capacity]), [["session:sauna", 1, 8], ["session:plunge", 1, 3]]);
  });
});

describe("slots: catering days", () => {
  const c = shop({ hours: { 1: null, 2: ["10:00", "19:00"], 3: ["10:00", "19:00"], 4: ["10:00", "19:00"], 5: ["10:00", "19:00"] },
    services: [{ id: "feast", name: "Feast", mode: "day", priceCents: 2400, perDay: 2, leadDays: 3, qty: { min: 20, max: 300, step: 5, label: "guests" } }] });
  const ask = (date, reservations) => free(c, { lines: [{ id: "feast", qty: 40 }], date }, reservations);
  const whole = (date) => ({ resource_id: "day:feast", start_at: at(date, "00:00"), end_at: E.time.toMs(date, 1440, LA), units: 1, capacity: 2 });
  test("a date, with places left that day", () => {
    const r = ask("2027-01-07", [whole("2027-01-07")]);
    assert.deepEqual(r.slots, [{ start: at("2027-01-07", "00:00"), end: at("2027-01-08", "00:00"), resourceId: "day:feast", left: 1, label: "Thu, Jan 7" }]);
  });
  test("full, too soon, closed", () => {
    assert.equal(ask("2027-01-07", [whole("2027-01-07"), whole("2027-01-07")]).reason, "full");
    assert.equal(ask("2027-01-08", [whole("2027-01-07"), whole("2027-01-07")]).reason, null); // the day before does not touch it
    assert.equal(ask("2027-01-06").reason, "too_soon"); // Monday + 2 days
    assert.equal(ask("2027-01-11").reason, "closed");
  });
  test("place takes one place for the whole local day, however many guests", () => {
    const p = E.place(c, { lines: [{ id: "feast", qty: 40 }], slot: { start: at("2027-01-07", "00:00") } }, {}, NOW);
    assert.deepEqual(p.reservations, [whole("2027-01-07")].map((r) => ({ ...r, kind: "booking" })));
  });
  test("a catering day on the day the clocks change is 23 hours", () => {
    const s = shop({ booking: { horizonDays: 100 }, services: [{ id: "feast", name: "Feast", mode: "day", priceCents: 1, perDay: 1 }] });
    const slot = E.slots(s, { lines: [{ id: "feast" }], date: "2027-03-14" }, {}, NOW).slots[0];
    assert.equal(slot.end - slot.start, 23 * HOUR);
  });
});

describe("slots: jobs over several days", () => {
  const c = shop({
    hours: { 1: ["08:00", "18:00"], 2: ["08:00", "18:00"], 3: ["08:00", "18:00"], 4: ["08:00", "18:00"], 5: ["08:00", "18:00"] }, closed: ["2027-01-07"], items: [],
    resources: [{ id: "b1", kind: "bay", name: "Bay 1" }, { id: "b2", kind: "bay", name: "Bay 2", off: ["2027-01-06"] }],
    options: [{ id: "coat", name: "Coating", priceCents: 30000, addDays: 1 }],
    variants: [{ id: "size", name: "Vehicle", choices: [{ id: "car", name: "Car" }, { id: "truck", name: "Truck", addDays: 1 }] }],
    services: [{ id: "paint", name: "Paint correction", mode: "days", resourceKind: "bay", priceCents: 90000, days: 2, dropOff: "08:30", pickUp: "17:00", options: ["coat"], variants: ["size"] }]
  });
  const line = (size, options = []) => ({ lines: [{ id: "paint", variants: { size }, options }] });
  const ask = (query, date, reservations) => free(c, { ...query, date }, reservations);
  const span = (slot) => [show(slot.start), show(slot.end), slot.resourceId, slot.left];
  test("from drop-off to pick-up on the last day", () => {
    assert.deepEqual(span(ask(line("car"), "2027-01-05").slots[0]), ["2027-01-05 08:30", "2027-01-06 17:00", "b1", 1]);
    assert.equal(ask(line("car"), "2027-01-05").slots[0].label, "Drop off Tue, Jan 5 at 8:30 AM, pick up Wed, Jan 6 at 5:00 PM");
  });
  test("closed days are skipped when counting", () => {
    // From Wednesday 6: Thursday 7 is closed, so day 2 is Friday 8. From Friday: over the weekend to Monday 11.
    assert.equal(show(ask(line("car"), "2027-01-06", []).slots[0].end), "2027-01-08 17:00");
    assert.equal(show(ask(line("car"), "2027-01-08").slots[0].end), "2027-01-11 17:00");
    assert.equal(ask(line("car"), "2027-01-07").reason, "closed");
  });
  test("options and variants add days", () => {
    assert.equal(show(ask(line("truck", ["coat"]), "2027-01-11").slots[0].end), "2027-01-14 17:00"); // 2 + 1 + 1 days
    assert.equal(good(c, line("truck", ["coat"])).days, 4);
  });
  test("each bay skips its own days off", () => {
    // Bay 2 is off on Wednesday 6, so its second day is Friday 8.
    const bay2 = ask({ ...line("car"), resourceId: "b2" }, "2027-01-05").slots[0];
    assert.equal(show(bay2.end), "2027-01-08 17:00");
  });
  test("a bay must be free the whole time, the closed days included", () => {
    const busy = [row("b1", "2027-01-09", "10:00", "11:00")]; // a Saturday in the middle
    const r = ask(line("car"), "2027-01-08", busy);
    assert.equal(r.slots[0].resourceId, "b2");
    assert.equal(ask(line("car"), "2027-01-08", [...busy, row("b2", "2027-01-11", "16:00", "17:30")]).reason, "full");
  });
  test("place", () => {
    const start = at("2027-01-06", "08:30");
    const p = E.place(c, { ...line("car"), slot: { start } }, {}, NOW);
    assert.deepEqual([p.ok, show(p.end_at), p.reservations[0].units, p.reservations[0].capacity], [true, "2027-01-08 17:00", 1, 1]);
  });
});

describe("days", () => {
  test("which days have something, and how much", () => {
    const c = shop({ resources: [{ id: "ana", name: "Ana" }], hours: { 2: ["10:00", "12:00"], 3: ["10:00", "12:00"] }, booking: { slotMinutes: 60 } });
    const rows = E.days(c, { lines: [{ id: "cut" }], from: "2027-01-04", count: 4 }, { reservations: [row("ana", "2027-01-06", "10:00", "12:00")] }, NOW);
    assert.deepEqual(rows, [
      { date: "2027-01-04", open: false, left: 0, reason: "closed" }, { date: "2027-01-05", open: true, left: 2, reason: null },
      { date: "2027-01-06", open: false, left: 0, reason: "full" }, { date: "2027-01-07", open: false, left: 0, reason: "closed" }]);
  });
  test("sessions count places", () => {
    const c = shop({ services: [{ id: "sauna", name: "Sauna", mode: "session", minutes: 60, priceCents: 1, capacity: 8, schedule: [{ days: [2], starts: ["11:00", "13:00"] }] }] });
    const rows = E.days(c, { lines: [{ id: "sauna" }], from: "2027-01-05", count: 1 }, { reservations: [row("session:sauna", "2027-01-05", "11:00", "12:00", { units: 3, capacity: 8 })] }, NOW);
    assert.equal(rows[0].left, 13); // 5 + 8
  });
  test("agrees with slots for every day", () => {
    const state = { reservations: [row("ana", "2027-01-05", "10:00", "19:00"), row("ben", "2027-01-05", "10:00", "19:00")] };
    for (const day of E.days(shop(), { lines: [{ id: "cut" }], from: "2027-01-02", count: 42 }, state, NOW)) {
      const r = E.slots(shop(), { lines: [{ id: "cut" }], date: day.date }, state, NOW);
      assert.deepEqual([day.open, day.reason], [r.slots.length > 0, r.reason], day.date);
    }
  });
  test("bad questions", () => {
    assert.equal(E.days(shop(), { lines: [{ id: "cut" }], from: "soon", count: 3 }, {}, NOW).ok, false);
    assert.equal(E.days(shop(), { lines: [{ id: "cut" }], from: "2027-01-04", count: 1e9 }, {}, NOW).ok, false);
  });
});

describe("place", () => {
  const ask = (slot, reservations = [], c = shop(), nowMs = NOW) => E.place(c, { lines: [{ id: "cut" }], slot }, { reservations }, nowMs);
  const noon = at("2027-01-05", "12:00");
  test("returns the visit and the rows to insert, buffers inside", () => {
    const c = shop({ services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 1, buffer: { before: 10, after: 5 } }] });
    const p = ask({ start: noon, resourceId: "ben" }, [], c);
    assert.deepEqual([p.ok, p.start_at, p.end_at, p.resource_id], [true, noon, noon + 45 * MIN, "ben"]);
    assert.deepEqual(p.reservations, [{ resource_id: "ben", start_at: noon - 10 * MIN, end_at: noon + 50 * MIN, units: 1, capacity: 1, kind: "booking" }]);
  });
  test("any person: the one slots() names", () => {
    const busy = [row("ana", "2027-01-05", "10:00", "11:00")];
    assert.equal(ask({ start: noon }, busy).resource_id, "ben");
    assert.equal(ask({ start: noon, resourceId: "any" }, busy).resource_id, "ben");
  });
  test("takes everything slots() offers and nothing else", () => {
    const busy = [row("ana", "2027-01-05", "11:00", "15:00"), row("ben", "2027-01-05", "12:00", "17:00")];
    const offered = new Set(E.slots(shop(), { lines: [{ id: "cut" }], date: "2027-01-05" }, { reservations: busy }, NOW).slots.map((slot) => slot.start));
    for (let ms = at("2027-01-05", "09:00"); ms <= at("2027-01-05", "20:00"); ms += 5 * MIN) {
      assert.equal(ask({ start: ms }, busy).ok, offered.has(ms), show(ms));
    }
  });
  test("a time that was taken, for this person or for everyone", () => {
    const busy = [row("ana", "2027-01-05", "12:00", "13:00")];
    assert.equal(ask({ start: noon, resourceId: "ana" }, busy).code, "slot_taken");
    assert.equal(ask({ start: noon }, busy).ok, true);
    assert.equal(ask({ start: noon }, [...busy, row("ben", "2027-01-05", "12:30", "13:00")]).code, "slot_taken");
  });
  test("why not", () => {
    assert.equal(ask({ start: at("2027-01-05", "12:07") }).code, "bad_request"); // off the grid
    assert.equal(ask({ start: at("2027-01-05", "08:00") }).code, "closed");
    assert.equal(ask({ start: at("2027-01-05", "18:30") }).code, "closed"); // would end after closing
    assert.equal(ask({ start: at("2027-03-05", "12:00") }).code, "too_far");
    assert.equal(ask({ start: at("2027-01-03", "12:00") }).code, "too_soon");
    assert.equal(ask({ start: noon }, [], shop(), noon - 59 * MIN).code, "too_soon");
    assert.equal(ask({ start: noon }, [], shop(), noon - 60 * MIN).ok, true);
    assert.equal(ask({ start: noon }, [], shop({ closed: ["2027-01-05"] })).code, "closed");
    assert.equal(ask({}).code, "bad_request");
    assert.equal(ask({ start: noon, resourceId: "zed" }).code, "bad_request");
    assert.equal(ask({ start: noon + 1 }).ok, false);
  });
  test("its rows put back as taken make the time full", () => {
    const first = ask({ start: noon, resourceId: "ana" });
    assert.equal(ask({ start: noon, resourceId: "ana" }, first.reservations).code, "slot_taken");
  });
});

// ---------------------------------------------------------------------------

describe("pickup", () => {
  // Order defaults: 10 minutes to start, 1 more for each piece, 15 at least, a time every 10 minutes, 6 orders each.
  const c = shop({ hours: { 0: null, 1: ["11:00", "20:00"], 2: ["11:00", "20:00"], 3: [["11:00", "14:00"], ["17:00", "20:00"]], 5: ["17:00", "26:00"] } });
  const open = at("2027-01-04", "12:03");
  const tacos = (qty = 1) => [{ id: "taco", qty }];
  const ask = (lines, more = {}, wanted = "asap", nowMs = open, config = c) => E.pickup(config, lines, more, nowMs, wanted);
  const clock = (r) => show(r.readyAt).slice(11);

  test("as soon as possible, rounded up to the grid", () => {
    assert.equal(clock(ask(tacos())), "12:20"); // 12:03 + 15 (the least) = 12:18
    assert.equal(clock(ask(tacos(12))), "12:30"); // 10 + 12 = 22 minutes: 12:25
    assert.equal(clock(ask([{ id: "plate", options: ["lime"] }])), "12:30"); // the plate alone takes 25: 12:28
    assert.equal(clock(ask(tacos(), {}, undefined)), "12:20");
    assert.equal(clock(ask(tacos(), {}, "asap", at("2027-01-04", "12:05"))), "12:20"); // exactly on the grid
  });
  test("a full time is skipped", () => {
    const at20 = Array.from({ length: 6 }, (_, i) => ({ pickup_at: at("2027-01-04", "12:20"), status: "received", number: i + 1 }));
    const r = ask(tacos(), { orders: at20 });
    assert.deepEqual([clock(r), show(r.earliest).slice(11)], ["12:30", "12:20"]);
    assert.ok(!r.slots.some((slot) => slot.start === at("2027-01-04", "12:20")));
    assert.equal(ask(tacos(), { orders: at20 }, at("2027-01-04", "12:20")).code, "slot_taken");
    assert.equal(clock(ask(tacos(), { orders: at20.slice(1) })), "12:20"); // five is not six
    assert.equal(clock(ask(tacos(), { orders: at20.map((o) => ({ ...o, status: "cancelled" })) })), "12:20");
  });
  test("a wanted time: fine, off the grid, too soon, too far, closed", () => {
    const want = (date, time) => ask(tacos(), {}, at(date, time));
    assert.equal(clock(want("2027-01-04", "18:40")), "18:40");
    assert.equal(want("2027-01-04", "18:45").code, "bad_request");
    assert.equal(want("2027-01-04", "12:10").code, "too_soon");
    assert.equal(want("2027-01-03", "12:00").code, "too_soon");
    assert.equal(show(want("2027-01-05", "11:00").readyAt), "2027-01-05 11:00"); // a day ahead is allowed
    assert.equal(want("2027-01-06", "11:00").code, "too_far");
    assert.equal(want("2027-01-04", "20:00").code, "closed"); // closing time is not a pickup time
    assert.equal(want("2027-01-04", "09:00").code, "closed");
    assert.equal(ask(tacos(), {}, "soon").code, "bad_request");
  });
  test("closed now: says when it opens", () => {
    const r = ask(tacos(), {}, "asap", at("2027-01-04", "08:00"));
    assert.deepEqual([r.ok, r.code, show(r.opensAt)], [false, "closed", "2027-01-04 11:00"]);
    assert.equal(r.message, "We are closed right now. We open at 11 AM.");
    assert.equal(show(ask(tacos(), {}, "asap", at("2027-01-06", "15:00")).opensAt), "2027-01-06 17:00"); // between lunch and dinner
    assert.equal(show(ask(tacos(), {}, "asap", at("2027-01-05", "21:00")).opensAt), "2027-01-06 11:00");
  });
  test("closed now, but a later time is wanted", () => {
    const early = at("2027-01-04", "08:00");
    assert.equal(show(ask(tacos(), {}, at("2027-01-04", "12:00"), early).readyAt), "2027-01-04 12:00");
    assert.equal(show(ask(tacos(), {}, at("2027-01-05", "12:00"), early).readyAt), "2027-01-05 12:00");
    const today = shop({ ...c, order: { aheadDays: 0 } });
    assert.equal(ask(tacos(), {}, at("2027-01-04", "12:00"), early, today).code, "closed");
  });
  test("too late for today", () => {
    const r = ask(tacos(), {}, "asap", at("2027-01-04", "19:50"));
    assert.deepEqual([r.code, r.message, show(r.opensAt)], ["closed", "It is too late to order for today.", "2027-01-05 11:00"]);
  });
  test("a kitchen open past midnight", () => {
    assert.equal(show(ask(tacos(), {}, "asap", at("2027-01-09", "00:30")).readyAt), "2027-01-09 00:50"); // Saturday, still Friday's evening
  });
  test("order hours of its own", () => {
    const k = shop({ ...c, order: { hours: { 1: ["15:00", "16:00"] } } });
    assert.equal(ask(tacos(), {}, "asap", open, k).code, "closed");
    assert.equal(clock(ask(tacos(), {}, "asap", at("2027-01-04", "15:00"), k)), "15:20");
  });
  test("sold out, and too few left", () => {
    const r = ask([{ id: "taco", qty: 3 }, { id: "taco", qty: 2 }], { stock: { taco: { left: 4, sold_out: false } } });
    assert.deepEqual([r.code, r.items], ["sold_out", [{ id: "taco", name: "Taco", left: 4 }]]); // 5 wanted over two lines
    assert.equal(r.message, "Only 4 left of Taco.");
    assert.equal(ask(tacos(), { stock: { taco: { left: 9, sold_out: true } } }).items[0].left, 0);
    assert.equal(ask(tacos(4), { stock: { taco: { left: 4 } } }).ok, true);
    assert.equal(ask(tacos(4), { stock: { taco: { left: null, sold_out: false } } }).ok, true); // not counted
  });
  test("a shared pool counts every item that uses it", () => {
    const p = shop({ ...c, items: [{ id: "a", name: "Ham", priceCents: 1, pool: "rolls" }, { id: "b", name: "Egg", priceCents: 1, pool: "rolls" }], pools: [{ id: "rolls", stock: 5 }] });
    const lines = [{ id: "a", qty: 3 }, { id: "b", qty: 3 }];
    assert.deepEqual(ask(lines, { stock: { rolls: { left: 5 } } }, "asap", open, p).items.map((i) => [i.id, i.left]), [["rolls", 5]]);
    assert.equal(ask(lines, { stock: { rolls: { left: 6 } } }, "asap", open, p).ok, true);
  });
  test("an item sold only on some weekdays", () => {
    const w = shop({ ...c, items: [{ id: "stew", name: "Stew", priceCents: 900, days: [2, 5] }] });
    const r = ask([{ id: "stew" }], {}, "asap", open, w);
    assert.deepEqual([r.ok, r.message], [false, "Stew: only on Tuesday and Friday."]);
    assert.equal(ask([{ id: "stew" }], {}, at("2027-01-05", "12:00"), open, w).ok, true);
  });
  test("paused", () => {
    const paused = (until) => ({ live_queue: { paused: true, until } });
    const r = ask(tacos(), paused(at("2027-01-04", "13:00")));
    assert.deepEqual([r.code, r.message], ["paused", "Online orders are paused until 1:00 PM."]);
    assert.equal(ask(tacos(), paused(null)).code, "paused");
    assert.equal(ask(tacos(), paused(open - 1)).ok, true); // the pause is over
    assert.equal(ask(tacos(), { live_queue: { paused: false } }).ok, true);
  });
  test("the list of times: from the earliest on, today and tomorrow, with room left", () => {
    const r = ask(tacos(), { orders: [{ pickup_at: at("2027-01-04", "12:30"), status: "making", number: 1 }] });
    assert.deepEqual(r.slots.slice(0, 2).map((slot) => [slot.label, slot.left]), [["12:20 PM", 6], ["12:30 PM", 5]]);
    assert.equal(r.slots.at(-1).label, "Tue, Jan 5 at 7:50 PM");
  });
  test("bad lines", () => {
    assert.equal(ask([{ id: "cut" }]).code, "bad_request");
    assert.equal(ask([]).code, "bad_request");
    assert.throws(() => E.pickup(c, tacos(), {}), /nowMs/);
  });
  test("on the day the clocks go forward", () => {
    const s = shop({ hours: EVERY_DAY(["00:00", "06:00"]), order: { slotMinutes: 30, leadMinutes: 0, baseMinutes: 0, perItemMinutes: 0 } });
    const r = E.pickup(s, [{ id: "soda" }], {}, at("2027-03-14", "01:40"), "asap");
    assert.deepEqual([show(r.readyAt), r.readyAt - at("2027-03-14", "01:40")], ["2027-03-14 03:00", 20 * MIN]);
  });
});

describe("the live line", () => {
  const c = shop();
  const order = (number, status, more) => ({ number, status, pickup_at: at("2027-01-04", "12:30"), ...more });
  const noon = at("2027-01-04", "12:03");
  test("a kitchen: serving, next, ahead, ready", () => {
    // An order now is ready at 12:20. The one for 12:10 and the one for 12:20 go first, the one for 12:30 does not.
    const due = (clock) => ({ pickup_at: at("2027-01-04", clock) });
    const orders = [order(41, "ready"), order(42, "making", due("12:10")), order(43, "received", due("12:20")), order(44, "received"), order(45, "pending", due("12:10"))];
    assert.deepEqual(E.line(c, { orders }, noon), { serving: 42, next: 46, ahead: 2, readyAt: at("2027-01-04", "12:20"), paused: false });
  });
  test("an empty kitchen", () => {
    assert.deepEqual(E.line(shop({ order: { firstNumber: 100 } }), {}, noon), { serving: null, next: 100, ahead: 0, readyAt: at("2027-01-04", "12:20"), paused: false });
    assert.equal(E.line(c, {}, noon).next, 1);
  });
  test("yesterday's and tomorrow's numbers are not today's", () => {
    const orders = [order(90, "ready", { pickup_at: at("2027-01-03", "12:00") }), order(7, "making", { pickup_at: noon }), order(95, "received", { pickup_at: at("2027-01-05", "12:00") })];
    const l = E.line(c, { orders }, noon);
    assert.deepEqual([l.serving, l.next, l.ahead], [7, 8, 1]);
  });
  test("paused and closed", () => {
    const l = E.line(c, { live_queue: { paused: true, until: noon + HOUR } }, noon);
    assert.deepEqual([l.paused, l.readyAt], [true, null]);
    assert.equal(E.line(c, {}, at("2027-01-04", "05:00")).readyAt, null);
  });
  test("lanes: cars and minutes, no labels and no notes", () => {
    const w = shop({ queue: { lanes: [{ id: "paid", name: "Paid ahead" }, { id: "walk", name: "Walk up" }], perItemMinutes: 6 } });
    const entries = [["paid", "in_line"], ["paid", "working"], ["paid", "ready"], ["walk", "in_line"]].map(([lane, status], i) => ({ id: "e" + i, lane, status, label: "7ABC123", note: "regular" }));
    const l = E.line(w, { live_queue: { entries } }, noon);
    assert.deepEqual(l, { lanes: [{ id: "paid", name: "Paid ahead", cars: 2, waitMinutes: 12 }, { id: "walk", name: "Walk up", cars: 1, waitMinutes: 6 }], paused: false });
  });
});

// ---------------------------------------------------------------------------

/* A booking as it is stored, from a real quote. */
function booked(config, request, facts, more = {}) {
  const q = good(config, request, facts);
  return { start_at: request.slot.start, quote: q, extras: [], card_id: "cd_x", fee_done: false, ...more };
}

const paid = (kind, amount, more = {}) => ({ kind, mode: "pay", status: "succeeded", amount_cents: amount, captured_cents: amount, tip_cents: 0, refunded_cents: 0, waived: false, ...more });
const held = (amount) => paid("hold", amount, { mode: "hold", status: "authorized", captured_cents: 0 });

/* Whatever the outcome, no money is made or lost. */
function settles(o, have) {
  assert.equal(o.feeCents, o.fromDepositCents + o.fromGiftCents + o.fromHoldCents + o.chargeCents);
  assert.equal(o.refundCents + o.fromDepositCents, have.paid || 0);
  assert.equal(o.returnGiftCents + o.fromGiftCents, have.gift || 0);
  assert.ok(o.fromHoldCents <= (have.held || 0));
  assert.ok(o.chargeCents === 0 || o.chargeCents >= 50);
  assert.ok(o.sentence.endsWith(".") && !/[!\u2014\u2013]|undefined|null|NaN/.test(o.sentence), o.sentence);
}

describe("cancelling", () => {
  const request = book({ slot: { start: THU } });
  const early = THU - 24 * HOUR; // the last free moment
  const late = early + 1;
  const cancel = (c, b, rows, ms, by) => E.cancelOutcome(b, rows, ms, c, by);

  test("deposit, in time: all of it back", () => {
    const c = shop({ policy: DEPOSIT });
    const o = cancel(c, booked(c, request), [paid("deposit", 2250)], early);
    assert.deepEqual([o.free, o.feeCents, o.refundCents, o.releaseHold, o.returnCredit], [true, 0, 2250, false, false]);
    assert.equal(o.sentence, "There is no fee: your $22.50 is refunded.");
    settles(o, { paid: 2250 });
  });
  test("deposit, too late: the deposit is kept", () => {
    const c = shop({ policy: DEPOSIT });
    const o = cancel(c, booked(c, request), [paid("deposit", 2250)], late);
    assert.deepEqual([o.free, o.feeCents, o.fromDepositCents, o.chargeCents, o.refundCents], [false, 2250, 2250, 0, 0]);
    assert.equal(o.sentence, "A $22.50 late fee applies and is kept from what you paid.");
    settles(o, { paid: 2250 });
  });
  test("a fee smaller than the deposit: the rest is refunded", () => {
    const c = shop({ policy: { ...DEPOSIT, lateFee: { cents: 1000 } } });
    const o = cancel(c, booked(c, request), [paid("deposit", 2250)], late);
    assert.deepEqual([o.feeCents, o.fromDepositCents, o.refundCents], [1000, 1000, 1250]);
    assert.equal(o.sentence, "A $10 late fee applies and is kept from what you paid, and the other $12.50 is refunded.");
  });
  test("a fee larger than the deposit: the rest goes to the card", () => {
    const c = shop({ policy: { ...DEPOSIT, lateFee: { percent: 100 } } });
    const o = cancel(c, booked(c, request), [paid("deposit", 2250)], late);
    assert.deepEqual([o.feeCents, o.fromDepositCents, o.chargeCents], [4500, 2250, 2250]);
    assert.equal(o.sentence, "A $45 late fee applies: $22.50 kept from what you paid and $22.50 charged to your card.");
    settles(o, { paid: 2250 });
  });
  test("a rest under 50 cents is let go, because a card can not take it", () => {
    const c = shop({ policy: { ...DEPOSIT, lateFee: { cents: 2290 } } });
    const o = cancel(c, booked(c, request), [paid("deposit", 2250)], late);
    assert.deepEqual([o.feeCents, o.fromDepositCents, o.chargeCents], [2250, 2250, 0]);
    settles(o, { paid: 2250 });
  });
  test("a balance that was charged already comes back too, less the fee", () => {
    const c = shop({ policy: { ...DEPOSIT, balanceHours: 72 } });
    const rows = [paid("deposit", 2250), paid("balance", 2250, { mode: "saved" })];
    assert.equal(cancel(c, booked(c, request), rows, early).refundCents, 4500);
    assert.deepEqual([cancel(c, booked(c, request), rows, late).fromDepositCents, cancel(c, booked(c, request), rows, late).refundCents], [2250, 2250]);
  });
  test("hold, in time: released", () => {
    const c = shop({ policy: HOLD });
    const o = cancel(c, booked(c, request), [held(5000)], early);
    assert.deepEqual([o.feeCents, o.releaseHold, o.fromHoldCents], [0, true, 0]);
    assert.equal(o.sentence, "There is no fee: the $50 hold on your card is released.");
    settles(o, { held: 5000 });
  });
  test("hold, too late: taken, and nothing left to release", () => {
    const c = shop({ policy: HOLD });
    const o = cancel(c, booked(c, request), [held(5000)], late);
    assert.deepEqual([o.feeCents, o.fromHoldCents, o.chargeCents, o.releaseHold], [5000, 5000, 0, false]);
    assert.equal(o.sentence, "A $50 late fee applies and is taken from the hold on your card.");
  });
  test("hold smaller than the fee: the rest goes to the card", () => {
    const c = shop({ policy: { ...HOLD, lateFee: { cents: 7500 } } });
    const o = cancel(c, booked(c, request), [held(5000)], late);
    assert.deepEqual([o.feeCents, o.fromHoldCents, o.chargeCents], [7500, 5000, 2500]);
    settles(o, { held: 5000 });
  });
  test("hold that was never placed: the fee goes to the saved card", () => {
    const c = shop({ policy: HOLD });
    const o = cancel(c, booked(c, request), [paid("card_setup", 0, { mode: "setup" })], late);
    assert.deepEqual([o.fromHoldCents, o.chargeCents, o.releaseHold], [0, 5000, false]);
  });
  test("a saved card only", () => {
    const c = shop({ policy: CARD });
    const free_ = cancel(c, booked(c, request), [], early);
    assert.deepEqual([free_.feeCents, free_.sentence], [0, "There is no fee and nothing to refund."]);
    const o = cancel(c, booked(c, request), [], late);
    assert.deepEqual([o.feeCents, o.chargeCents, o.refundCents], [1500, 1500, 0]);
    assert.equal(o.sentence, "A $15 late fee applies and is charged to your card.");
  });
  test("gift card money: back in time, kept for the fee after", () => {
    const c = shop({ policy: DEPOSIT });
    const b = booked(c, { ...request, giftCode: "G" }, { gift: { balanceCents: 3000 } }); // pays the 2250 deposit and 750 more
    const inTime = cancel(c, b, [], early);
    assert.deepEqual([inTime.returnGiftCents, inTime.feeCents], [3000, 0]);
    assert.equal(inTime.sentence, "There is no fee: $30 goes back on the gift card.");
    const o = cancel(c, b, [], late);
    assert.deepEqual([o.feeCents, o.fromGiftCents, o.chargeCents, o.returnGiftCents], [2250, 2250, 0, 750]);
    assert.equal(o.sentence, "A $22.50 late fee applies and is kept from the gift card, and $7.50 goes back on the gift card.");
    settles(o, { gift: 3000 });
  });
  test("card and gift card together: the card money first", () => {
    const c = shop({ policy: DEPOSIT });
    const b = booked(c, { ...request, giftCode: "G" }, { gift: { balanceCents: 1000 } }); // 1000 gift, 1250 card
    const o = cancel(c, b, [paid("deposit", 1250)], late);
    assert.deepEqual([o.fromDepositCents, o.fromGiftCents, o.chargeCents], [1250, 1000, 0]);
    settles(o, { paid: 1250, gift: 1000 });
  });
  test("credit: back in time, gone after, with the withCredit fee", () => {
    const c = shop({ policy: { ...CARD, withCredit: { lateFee: { cents: 1200 } } } });
    const b = booked(c, { ...request, useCredit: true }, { credits: [{ serviceId: "cut", left: 1 }] });
    const inTime = cancel(c, b, [], early);
    assert.deepEqual([inTime.returnCredit, inTime.sentence], [true, "There is no fee: your credit goes back."]);
    const o = cancel(c, b, [], late);
    assert.deepEqual([o.returnCredit, o.chargeCents], [false, 1200]);
    assert.equal(o.sentence, "A $12 late fee applies and is charged to your card, and the credit is not returned.");
  });
  test("prepaid: all back in time, nothing after", () => {
    const c = shop({ policy: PREPAY });
    const b = booked(c, request);
    assert.equal(cancel(c, b, [paid("prepay", 4500)], THU - 12 * HOUR).refundCents, 4500);
    const o = cancel(c, b, [paid("prepay", 4500)], THU - 12 * HOUR + 1);
    assert.deepEqual([o.feeCents, o.refundCents, o.chargeCents], [4500, 0, 0]);
  });
  test("the shop cancels: everything back whenever it is", () => {
    const c = shop({ policy: DEPOSIT });
    const o = cancel(c, booked(c, request), [paid("deposit", 2250)], late, "shop");
    assert.deepEqual([o.free, o.feeCents, o.refundCents], [true, 0, 2250]);
  });
  test("no policy: always free", () => {
    const o = cancel(shop(), booked(shop(), request), [], THU + HOUR);
    assert.deepEqual([o.free, o.feeCents], [true, 0]);
  });
  test("the numbers agreed when booking count, not the shop's terms today", () => {
    const b = booked(shop({ policy: DEPOSIT }), request);
    const stricter = shop({ policy: { ...DEPOSIT, depositPercent: 100, cancelHours: 72 } });
    assert.equal(cancel(stricter, b, [paid("deposit", 2250)], early).free, true);
    assert.equal(cancel(stricter, b, [paid("deposit", 2250)], late).feeCents, 2250);
  });
  test("a booking moved to a later day after its deadline still owes the fee", () => {
    const c = shop({ policy: DEPOSIT });
    const moved = { ...booked(c, request), start_at: THU + 14 * DAY, moves: 1 };
    const o = cancel(c, moved, [paid("deposit", 2250)], late);
    assert.deepEqual([o.free, o.feeCents], [false, 2250]);
  });
  test("one fee per booking: asked again after it was taken, nothing moves", () => {
    const c = shop({ policy: { ...DEPOSIT, lateFee: { percent: 100 } } });
    const b = { ...booked(c, request), fee_done: true };
    const o = cancel(c, b, [paid("deposit", 2250), paid("fee_late_cancel", 2250, { mode: "saved" })], late);
    assert.deepEqual([o.feeCents, o.chargeCents, o.refundCents], [0, 0, 0]);
    assert.equal(o.sentence, "There is no further fee.");
    // The fee was 1000 of a 2250 deposit and 1250 went back.
    const small = shop({ policy: { ...DEPOSIT, lateFee: { cents: 1000 }, noShow: { cents: 1000 } } });
    const again = cancel(small, { ...booked(small, request), fee_done: true }, [paid("deposit", 2250, { refunded_cents: 1250 })], late);
    assert.deepEqual([again.feeCents, again.refundCents], [0, 0]);
  });
  test("a fee the owner waived is not charged again and nothing is kept for it", () => {
    const c = shop({ policy: DEPOSIT });
    const waived = paid("fee_no_show", 2250, { mode: "saved", status: "canceled", captured_cents: 0, waived: true });
    const o = cancel(c, { ...booked(c, request), fee_done: true }, [paid("deposit", 2250), waived], late);
    assert.deepEqual([o.feeCents, o.chargeCents, o.refundCents], [0, 0, 2250]);
  });
  test("money already refunded is not refunded twice, and failed payments never counted", () => {
    const c = shop({ policy: DEPOSIT });
    const b = booked(c, request);
    assert.equal(cancel(c, b, [paid("deposit", 2250, { refunded_cents: 2250 })], early).refundCents, 0);
    assert.equal(cancel(c, b, [paid("deposit", 2250, { refunded_cents: 250 })], early).refundCents, 2000);
    assert.equal(cancel(c, b, [paid("deposit", 2250, { status: "failed" }), paid("deposit", 2250, { status: "open" }), paid("deposit", 2250)], early).refundCents, 2250);
  });
  test("a tip paid ahead comes back with the rest", () => {
    const c = shop({ policy: PREPAY });
    const b = booked(c, { ...request, tipCents: 500 });
    assert.equal(cancel(c, b, [paid("prepay", 5000)], THU - DAY).refundCents, 5000);
    assert.equal(cancel(c, b, [paid("prepay", 4500, { tip_cents: 500, captured_cents: 5000 })], THU - DAY).refundCents, 5000);
    assert.equal(cancel(c, b, [paid("prepay", 5000, { tip_cents: 500 })], THU - DAY).refundCents, 5000);
  });
  test("many random cancellations always settle", () => {
    let seed = 11;
    const roll = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let i = 0; i < 500; i += 1) {
      const fee = () => [null, "deposit", "hold", { percent: roll(101) }, { cents: roll(9000) }][roll(5)];
      const c = shop({ policy: { type: ["deposit", "card", "hold", "prepay"][roll(4)], depositCents: 50 + roll(4000), holdCents: 50 + roll(6000), cancelHours: 24, lateFee: fee(), noShow: fee() } });
      const facts = roll(2) ? { gift: { balanceCents: 1 + roll(6000) } } : {};
      const b = booked(c, { ...request, giftCode: facts.gift ? "G" : undefined }, facts);
      const rows = [];
      if (b.quote.dueNowCents) rows.push(paid("deposit", b.quote.dueNowCents));
      if (b.quote.holdCents && roll(3)) rows.push(held(b.quote.holdCents));
      const have = { paid: b.quote.dueNowCents, gift: b.quote.giftCents, held: rows.some((r) => r.mode === "hold") ? b.quote.holdCents : 0 };
      const o = cancel(c, b, rows, roll(2) ? early : late);
      settles(o, have);
      assert.ok(o.feeCents <= b.quote.policy.lateFeeCents);
      const n = E.noShowOutcome(b, rows, c);
      settles(n, have);
      assert.ok(n.feeCents <= b.quote.policy.noShowFeeCents);
    }
  });
});

describe("no-shows", () => {
  const request = book({ slot: { start: THU } });
  test("deposit kept", () => {
    const c = shop({ policy: DEPOSIT });
    const o = E.noShowOutcome(booked(c, request), [paid("deposit", 2250)], c);
    assert.deepEqual([o.feeCents, o.fromDepositCents, o.fromHoldCents, o.chargeCents, o.refundCents], [2250, 2250, 0, 0, 0]);
    assert.equal(o.sentence, "A $22.50 no-show fee applies and is kept from what you paid.");
  });
  test("hold taken", () => {
    const c = shop({ policy: HOLD });
    assert.equal(E.noShowOutcome(booked(c, request), [held(5000)], c).fromHoldCents, 5000);
  });
  test("a fee smaller than the hold: the capture lets the rest go", () => {
    const c = shop({ policy: { ...HOLD, noShow: { cents: 2000 } } });
    const o = E.noShowOutcome(booked(c, request), [held(5000)], c);
    assert.deepEqual([o.fromHoldCents, o.releaseHold], [2000, false]);
  });
  test("saved card charged", () => {
    const c = shop({ policy: CARD });
    const o = E.noShowOutcome(booked(c, request), [], c);
    assert.deepEqual([o.chargeCents, o.sentence], [4500, "A $45 no-show fee applies and is charged to your card."]);
  });
  test("no fee agreed: what was paid goes back", () => {
    const c = shop({ policy: { ...DEPOSIT, noShow: null } });
    const o = E.noShowOutcome(booked(c, request), [paid("deposit", 2250)], c);
    assert.deepEqual([o.feeCents, o.refundCents, o.sentence], [0, 2250, "No no-show fee applies: your $22.50 is refunded."]);
  });
  test("pressed twice", () => {
    const c = shop({ policy: CARD });
    assert.equal(E.noShowOutcome({ ...booked(c, request), fee_done: true }, [paid("fee_no_show", 4500, { mode: "saved" })], c).chargeCents, 0);
  });
});

describe("due", () => {
  const c = shop({ policy: DEPOSIT });
  const b = booked(c, book({ slot: { start: THU } }));
  test("total, extras, paid", () => {
    // 4500 + 2 x 600 = 5700, less 2250 paid = 3450.
    const d = E.due({ ...b, extras: [{ id: "x", name: "Wax", cents: 600, qty: 2 }] }, [paid("deposit", 2250)]);
    assert.deepEqual(d, { totalCents: 5700, extrasCents: 1200, paidCents: 2250, heldCents: 0, refundedCents: 0, giftCents: 0, creditCents: 0, dueCents: 3450 });
  });
  test("a hold is not money yet; captured, it is", () => {
    assert.deepEqual([E.due(b, [held(5000)]).heldCents, E.due(b, [held(5000)]).dueCents], [5000, 4500]);
    const captured = { ...held(5000), status: "succeeded", captured_cents: 4000 };
    assert.deepEqual([E.due(b, [captured]).paidCents, E.due(b, [captured]).dueCents], [4000, 500]);
  });
  test("fees and tips do not pay for the visit", () => {
    const rows = [paid("deposit", 2250), paid("fee_late_cancel", 1500, { mode: "saved" }), paid("tip", 700, { mode: "cash" })];
    assert.equal(E.due(b, rows).dueCents, 2250);
  });
  test("a tip taken with the rest, counted on top or inside the amount", () => {
    const onTop = paid("balance", 2250, { mode: "saved", tip_cents: 500, captured_cents: 2750 });
    const inside = paid("balance", 2750, { mode: "saved", tip_cents: 500, captured_cents: 2750 });
    const cash = paid("balance", 2250, { mode: "cash", tip_cents: 500, captured_cents: 0 });
    for (const last of [onTop, inside, cash]) {
      const d = E.due(b, [paid("deposit", 2250), last]);
      assert.deepEqual([d.paidCents, d.dueCents], [4500, 0]);
    }
  });
  test("a tip agreed in the quote is part of the total", () => {
    const q = good(shop(), { kind: "order", lines: [{ id: "taco", qty: 2 }], tipCents: 200 });
    assert.equal(E.due({ quote: q }, [paid("order", 1100)]).dueCents, 0);
    assert.equal(E.due({ quote: q }, [paid("order", 900, { tip_cents: 200, captured_cents: 1100 })]).dueCents, 0);
    assert.equal(E.due({ quote: q }, [paid("order", 1100, { tip_cents: 200 })]).dueCents, 0);
    assert.equal(E.due({ quote: q }, [paid("order", 1100, { tip_cents: 200, refunded_cents: 1100 })]).paidCents, 0);
  });
  test("refunds, gift cards and credits", () => {
    const d = E.due(b, [paid("deposit", 2250, { refunded_cents: 1000 })]);
    assert.deepEqual([d.paidCents, d.refundedCents, d.dueCents], [1250, 1000, 3250]);
    const gifted = booked(c, book({ slot: { start: THU }, giftCode: "G" }), { gift: { balanceCents: 3000 } });
    assert.deepEqual([E.due(gifted, []).giftCents, E.due(gifted, []).dueCents], [3000, 1500]);
    // A second gift card at the counter is a row; one that repeats the quote's is not counted twice.
    assert.equal(E.due(gifted, [paid("balance", 1500, { mode: "gift" })]).dueCents, 0);
    assert.equal(E.due(gifted, [paid("deposit", 2250, { mode: "gift" })]).dueCents, 1500);
    const credited = booked(c, book({ slot: { start: THU }, useCredit: true }), { credits: [{ serviceId: "cut", left: 1 }] });
    assert.equal(E.due(credited, []).dueCents, 0);
  });
  test("never below zero, and money on its way does not count", () => {
    assert.equal(E.due(b, [paid("deposit", 9000)]).dueCents, 0);
    assert.equal(E.due(b, [paid("deposit", 2250, { status: "processing" })]).dueCents, 4500);
    assert.equal(E.due({}, undefined).dueCents, 0);
  });
  test("money given back after the visit is not owed again; what went back before it still is", () => {
    const after = (cents, more) => paid("balance", 4500, { refunded_cents: cents, goodwill_cents: cents, ...more });
    assert.deepEqual([E.due(b, [after(4500)]).dueCents, E.due(b, [after(1000)]).dueCents], [0, 0]); // in full, in part
    assert.deepEqual([E.due(b, [after(1000)]).paidCents, E.due(b, [after(1000)]).refundedCents], [3500, 1000]); // what the shop has is still what it has
    // 1000 back before the visit, then 500 after it: the first is owed, the second is not.
    assert.equal(E.due(b, [paid("balance", 4500, { refunded_cents: 1500, goodwill_cents: 500 })]).dueCents, 1000);
    // Half was paid, and that half goes back afterwards: the other half was never paid.
    assert.equal(E.due(b, [paid("deposit", 2250, { refunded_cents: 2250, goodwill_cents: 2250 })]).dueCents, 2250);
    assert.equal(E.due(b, [paid("deposit", 2250), paid("balance", 2250, { mode: "cash", refunded_cents: 700, goodwill_cents: 700 })]).dueCents, 0);
    // Something was added after that: only that is to pay.
    assert.equal(E.due({ ...b, extras: [{ id: "x", name: "Wax", cents: 600, qty: 1 }] }, [after(4500)]).dueCents, 600);
  });
  test("the same with a tip, a hold and a gift card", () => {
    const tipped = (refunded, goodwill) => E.due(b, [paid("balance", 5000, { tip_cents: 500, refunded_cents: refunded, goodwill_cents: goodwill })]).dueCents;
    assert.deepEqual([tipped(5000, 5000), tipped(5000, 0), tipped(5000, 4600)], [0, 4500, 400]);
    const captured = (goodwill) => E.due(b, [{ ...held(5000), status: "succeeded", captured_cents: 4500, refunded_cents: 4500, goodwill_cents: goodwill }]).dueCents;
    assert.deepEqual([captured(4500), captured(0)], [0, 4500]);
    const order = { quote: good(shop(), { kind: "order", lines: [{ id: "taco", qty: 2 }], tipCents: 200 }) };
    const whole = (goodwill) => E.due(order, [paid("order", 1100, { tip_cents: 200, refunded_cents: 1100, goodwill_cents: goodwill })]).dueCents;
    assert.deepEqual([whole(1100), whole(0)], [0, 1100]);
    // 3000 from the gift card when booking, the last 1500 with another card at the counter, given back afterwards.
    const gifted = booked(c, book({ slot: { start: THU }, giftCode: "G" }), { gift: { balanceCents: 3000 } });
    const second = (goodwill) => E.due(gifted, [paid("balance", 1500, { mode: "gift", refunded_cents: 1500, goodwill_cents: goodwill })]).dueCents;
    assert.deepEqual([second(1500), second(0)], [0, 1500]);
    const first = (goodwill) => E.due(gifted, [paid("deposit", 2250, { mode: "gift", refunded_cents: 2250, goodwill_cents: goodwill }), paid("balance", 1500)]).dueCents;
    assert.deepEqual([first(2250), first(0)], [0, 2250]);
  });
  test("goodwill is not money that can go back a second time", () => {
    const back = [paid("balance", 4500, { refunded_cents: 4500, goodwill_cents: 4500 })];
    assert.equal(E.cancelOutcome(b, back, THU - 48 * HOUR, c).refundCents, 0);
    assert.deepEqual([E.noShowOutcome(b, back, c).fromDepositCents, E.noShowOutcome(b, back, c).refundCents], [0, 0]);
    // A row can not say that more was a gift than went back.
    assert.equal(E.due(b, [paid("balance", 4000, { refunded_cents: 100, goodwill_cents: 900 })]).dueCents, 500);
  });
});

// ---------------------------------------------------------------------------

describe("messages", () => {
  const c = shop({ address: { line1: "1 Main St", city: "Torrance", region: "CA", postal: "90501" }, phone: "555 0100", reviewUrl: "https://example.com/review" });
  const links = { manage: "https://s.test/a#m=T", account: "https://s.test/a#in=T", order: "https://s.test/o#o=T", gift: "https://s.test/g#g=T", pass: "https://s.test/p#g=T", pay: "https://s.test/a#p=T", site: "https://s.test/" };
  const SERVICE = "Deep fade special";
  const full = {
    firstName: "Rosa", ref: "A1B2", links, when: TUE, who: "Ana", where: "1 Main St, Torrance", lines: [{ name: SERVICE, qty: 2, options: [{ name: "Beard lineup" }] }],
    money: [{ label: "Paid", cents: 2250 }, { label: "Due at your visit", cents: 2250 }], policy: { type: "deposit", sentences: { now: "NOW.", later: "LATER.", cancel: "CANCEL." } },
    forms: [{ id: "f", name: "Health form" }], bring: "a photo", outcome: "There is no fee: your $22.50 is refunded.", by: "client", minutes: 20, cents: 2250, reason: "card_declined",
    card: { brand: "visa", last4: "4242" }, number: 47, readyAt: TUE, from: "Sam", to: "Rosa", message: "Happy birthday", shown: "ABCD-EFGH-JKLM-NPQR", service: SERVICE, expiresAt: TUE, code: "123456", what: "booking"
  };
  const names = ["booking_confirmed", "booking_moved", "booking_reminder", "booking_cancelled", "booking_on_the_way", "booking_late", "booking_ready", "hold_placed", "hold_failed", "balance_failed",
    "plan_failed", "payment_link", "receipt", "fee_charged", "refund", "order_received", "order_ready", "order_cancelled", "gift_delivery", "gift_sent", "code_ready", "sign_in", "staff_code", "email_changed",
    "wait_open", "come_back", "thanks", "owner_alert", "order_late", "stock_back"];

  test("every template in the contract is there", () => assert.deepEqual([...E.templates].sort(), [...names].sort()));
  for (const name of names) {
    test(name, () => {
      for (const data of [full, { links }, {}, null]) {
        const m = E.message(name, data, c);
        for (const text of [m.subject, m.text, m.sms]) {
          assert.equal(typeof text, "string");
          assert.ok(text.length > 5);
          assert.ok(!/undefined|null|NaN|\[object|!|\u2014|\u2013/.test(text), name + ": " + text);
          assert.ok(!/ {2,}[^ ]/.test(text.replace(/\n {2}/g, "\n")), "double space in " + text);
          assert.ok(!/\.\.|\s[.,]|:\s*$|: \./.test(text), "a gap in " + name + ": " + text);
        }
        assert.ok(!m.subject.includes("\n"));
        assert.ok(!m.subject.includes(SERVICE), "a subject never names a service");
        assert.ok(m.text.includes("Test Shop"));
        assert.ok(m.sms.startsWith("Test Shop: "));
        assert.ok((m.sms.match(/https:/g) || []).length <= 1, "one link in a text message");
      }
    });
  }
  test("a confirmation says everything", () => {
    const m = E.message("booking_confirmed", full, c);
    assert.equal(m.subject, "You are booked at Test Shop: Tue, Jan 5 at 2:30 PM");
    for (const part of ["Hi Rosa,", "When: Tue, Jan 5 at 2:30 PM", "With: Ana", "Where: 1 Main St, Torrance", "Reference: A1B2", "2 x " + SERVICE + " (Beard lineup)", "Paid: $22.50", "LATER. CANCEL.",
      "Please bring: a photo.", "Health form", links.manage, "555 0100"]) assert.ok(m.text.includes(part), part);
    assert.ok(!m.text.includes("NOW.")); // what is charged now is over by then
    assert.equal(m.sms, "Test Shop: You are booked for Tue, Jan 5 at 2:30 PM. Still to fill in before your visit: Health form. Fill in, change or cancel: " + links.manage);
  });
  test("money and time that moved since booking", () => {
    const sentences = { now: "Your card is saved now. On Sat, Jan 2, $50 is held on it, not charged.", later: "The remaining $22.50 is due at your visit.", cancel: "Free to cancel until Mon, Jan 4 at 2:30 PM. After that the $50 is charged." };
    const policy = { type: "hold", cancelBy: TUE - 24 * HOUR, sentences };
    const text = (sums, now, more) => E.message("booking_reminder", { policy, sums, now, ...more }, c).text;
    const sums = { paidCents: 0, leftCents: 2250, laterCents: 2250, heldCents: 0, holdAt: TUE - 72 * HOUR };
    assert.ok(text(sums, TUE - 96 * HOUR).includes([sentences.now, sentences.later, sentences.cancel].join(" ")));
    assert.ok(text({ ...sums, heldCents: 5000 }, TUE - 23 * HOUR).includes("$50 is held on your card, not charged. " + sentences.later + " The free time to cancel ended Mon, Jan 4 at 2:30 PM. If you cancel now, the $50 is charged."));
    const known = E.message("booking_reminder", { policy: { ...policy, lateFeeCents: 5000 }, sums: { ...sums, heldCents: 5000 }, now: TUE - 23 * HOUR, payCard: { brand: "visa", last4: "4242" } }, c).text;
    assert.ok(known.includes("The free time to cancel ended Mon, Jan 4 at 2:30 PM. Canceling now costs $50, taken from the hold on Visa ending 4242."), known);
    assert.ok(!text(sums, TUE - 48 * HOUR).includes("is held on it"), "the day of the hold is over and nothing is held");
    assert.ok(!text({ ...sums, leftCents: 0 }, TUE - 96 * HOUR).includes("$22.50"));
    assert.ok(text({ ...sums, leftCents: 3000 }, TUE - 96 * HOUR).includes("The remaining $30 is due at your visit."));
    const sms = E.message("booking_confirmed", { policy, sums, now: TUE - 96 * HOUR, when: TUE }, c).sms;
    assert.ok(sms.includes("On Sat, Jan 2, $50 is held on it, not charged."), "a text says it too: " + sms);
  });
  test("a deposit that was given back leaves nothing remaining, and the deposit has its amount", () => {
    const sentences = { later: "The remaining $20 is due at your visit.", cancel: "Free to cancel until Mon, Jan 4 at 2:30 PM. After that the $20 deposit is kept. If you do not come, a $40 no-show fee applies." };
    const text = (sums, away) => E.message("booking_reminder", { policy: { type: "deposit", depositCents: 2000, sentences }, sums, away, now: TUE - 96 * HOUR }, c).text;
    const back = text({ paidCents: 0, leftCents: 4000, laterCents: 2000, totalCents: 4000 });
    assert.ok(back.includes("$40 is due at your visit.") && !back.includes("remaining"), back);
    assert.ok(back.includes("After that the $20 deposit is kept."));
    assert.ok(back.includes("A reminder of your visit to Test Shop."));
    const away = text({ paidCents: 2000, leftCents: 2000, laterCents: 2000, totalCents: 4000 }, true);
    assert.ok(away.includes("A reminder of your booking with Test Shop.") && away.includes("If you are not there, a $40"), away);
  });
  test("another word for a visit is read everywhere, and only a plain word is taken", () => {
    const own = shop({ words: { visit: "drop-off" }, policy: DEPOSIT });
    assert.equal(E.publicConfig(own).words.visit, "drop-off");
    assert.equal(E.publicConfig(c).words.visit, "visit");
    const said = good(own, book()).policy.sentences;
    assert.equal(said.later, "The remaining $22.50 is due at your drop-off.");
    assert.equal(said.cancel, "Free to cancel up to 24 hours before your drop-off. After that the $22.50 deposit is kept.");
    for (const name of names.filter((one) => !["thanks", "come_back", "owner_alert"].includes(one))) {
      const m = E.message(name, { ...full, money: [] }, own);
      assert.ok(!/\bvisit\b/i.test(m.subject + m.text + m.sms), name + ": " + m.subject + m.text + m.sms);
    }
    assert.ok(E.message("booking_moved", full, own).subject.startsWith("Your drop-off at Test Shop has moved"));
    for (const words of [{ visit: "Drop-off" }, { visit: "" }, { visit: "<b>" }, { visit: "x".repeat(40) }, { visits: "a" }, "drop-off"]) assert.throws(() => shop({ words }), /words/, JSON.stringify(words));
  });
  test("a text message says what is paid, left and held", () => {
    const m = E.message("booking_confirmed", { when: TUE, sums: { paidCents: 2250, leftCents: 2250, heldCents: 0 }, forms: [{ id: "f", name: "Health form" }], links }, c);
    assert.equal(m.sms, "Test Shop: You are booked for Tue, Jan 5 at 2:30 PM. Paid: $22.50. Left to pay: $22.50. Still to fill in before your visit: Health form. Fill in, change or cancel: " + links.manage);
  });
  test("a text message has only plain signs, however a shop writes its names", () => {
    const m = E.message("booking_reminder", { when: TUE, services: ["Men\u2019s cut \u2014 long\u2026"], service: "Men\u2019s cut \u2014 long\u2026", reason: "\u201cAway\u201d", links }, shop({ name: "Rosa\u2019s" }));
    assert.ok(m.sms.startsWith("Rosa's: "), m.sms);
    assert.doesNotMatch(m.sms, /[\u2010-\u2026]/, m.sms);
    assert.match(m.text, /Rosa\u2019s/, "an email keeps them");
  });
  test("an opening: the link to their place on the list, else the site", () => {
    const place = "https://s.test/a#w=T";
    const m = E.message("wait_open", { when: TUE, links: { ...links, wait: place } }, c);
    assert.ok(m.text.includes("Book it: " + place) && m.text.includes("Stop telling me: " + place) && m.sms.endsWith("Book it: " + place));
    assert.ok(E.message("wait_open", { when: TUE, links: { site: links.site } }, c).sms.endsWith("Book it: " + links.site));
  });
  test("what a payment is for is a sentence", () => {
    const text = (reason, more) => E.message("receipt", { cents: 2250, reason, when: TUE, ...more }, c).text;
    assert.ok(text("deposit").includes("It is the deposit for your visit on Tue, Jan 5 at 2:30 PM."));
    assert.ok(text("order", { about: "order", number: 47 }).includes("It is for your order 47."));
    assert.ok(text("pack", { about: "purchase", service: "Five haircuts" }).includes("It is for Five haircuts."));
    assert.ok(text("fee_no_show").includes("It is the fee for missing your visit on Tue"));
    assert.ok(!text("refund").includes("Refund."), "a code that says nothing is left out");
  });
  test("a refund by hand does not wait for a bank", () => {
    const m = E.message("refund", { cents: 500, about: "order", number: 47, byHand: true }, c);
    assert.ok(m.text.includes("refunded $5 for your order 47.") && m.text.includes("gives it back to you directly") && !m.text.includes("Banks"));
  });
  test("a sign-in link that is gone says so", () => assert.ok(E.message("sign_in", {}, c).text.includes("Please ask for a new one.")));
  test("a hold still to come is told", () => {
    const m = E.message("booking_confirmed", { ...full, policy: { type: "hold", sentences: { now: "On Sat, Jan 2, $50 is held on it, not charged.", later: "", cancel: "CANCEL." } } }, c);
    assert.ok(m.text.includes("On Sat, Jan 2, $50 is held on it, not charged. CANCEL."));
  });
  test("cancelled: the outcome in one sentence", () => {
    const m = E.message("booking_cancelled", full, c);
    assert.ok(m.text.includes(full.outcome) && m.sms.includes(full.outcome));
    assert.ok(E.message("booking_cancelled", { ...full, by: "shop" }, c).text.includes("Test Shop had to cancel your visit"));
  });
  test("a gift: the code goes to the person who gets it, never to the buyer's receipt", () => {
    assert.ok(E.message("gift_delivery", full, c).text.includes(full.shown));
    const sent = E.message("gift_sent", full, c);
    assert.ok(!sent.text.includes(full.shown) && !sent.sms.includes(full.shown));
  });
  test("a gift: the buyer reads the last four characters, whatever is handed in", () => {
    assert.ok(E.message("gift_sent", full, c).text.includes("Its code ends in NPQR."));
    const known = E.message("gift_sent", { links, hint: "wxyz" }, c);
    assert.ok(known.text.includes("Its code ends in WXYZ."));
    assert.ok(!E.message("gift_sent", { links }, c).text.includes("ends in"));
  });
  test("a gift: the person who gets it has a link with the code after the #", () => {
    const url = "https://s.test/gift.html#c=ABCDEFGHJKLMNPQR";
    const m = E.message("gift_delivery", { ...full, links: { gift: url, site: links.site } }, c);
    assert.ok(m.text.includes("See your gift card: " + url));
    assert.ok(m.sms.endsWith("Open it: " + url));
  });
  test("sign-in: the link, once", () => {
    const m = E.message("sign_in", { firstName: "Rosa", links: { account: links.account } }, c);
    assert.ok(m.text.includes(links.account) && /15 minutes/.test(m.text));
    assert.ok(E.message("staff_code", { code: "123456" }, c).text.includes("123456"));
  });
  test("a reason: codes become words, sentences stay, unknown codes are left out", () => {
    const text = (reason) => E.message("balance_failed", { cents: 2250, reason, links }, c).text;
    assert.ok(text("card_declined").includes("The card was declined."));
    assert.ok(text("Your bank said no").includes("Your bank said no."));
    assert.ok(!text("some_new_code").includes("some_new_code"));
  });
  test("a name with a line break can not add a header", () => {
    const m = E.message("gift_delivery", { ...full, from: "Sam\r\nBcc: all@example.com" }, c);
    assert.ok(!/[\r\n]/.test(m.subject));
  });
  test("thanks: the review link, or none", () => {
    assert.ok(E.message("thanks", {}, c).text.includes("https://example.com/review"));
    assert.ok(!E.message("thanks", {}, shop()).text.includes("review"));
  });
  test("a template nobody wrote is a mistake in the code", () => {
    assert.throws(() => E.message("hello", {}, c), /no template/);
    assert.throws(() => E.message("toString", {}, c), /no template/);
  });
});

describe("words", () => {
  test("no refusal shouts or uses a long dash", () => {
    const c = shop({ order: { minCents: 5000 }, codes: [{ code: "AB", percent: 5, minCents: 99999 }] });
    const all = [
      quote(c, book({ lines: [] })), quote(c, book({ lines: [{ id: "zed" }] })), quote(c, book({ lines: [{ id: "cut", qty: 99 }] })), quote(c, book({ code: "AB" })), quote(c, book({ code: "ZZ" })),
      quote(c, { kind: "order", lines: [{ id: "taco" }] }), quote(c, { kind: "gift", amountCents: 1 }), quote(c, book({ giftCode: "x" })), quote(c, book({ useCredit: true }))
    ].map((q) => q.error.message);
    all.push(E.place(c, { lines: [{ id: "cut" }], slot: { start: NOW } }, {}, NOW).message, E.pickup(c, [{ id: "taco" }], {}, at("2027-01-04", "03:00"), "asap").message);
    for (const text of all) assert.ok(/^[A-Z$].*\.$/.test(text) && !/[!\u2014\u2013]|undefined|null/.test(text), text);
  });
  test("policy sentences for every type are whole sentences", () => {
    for (const policy of [null, DEPOSIT, HOLD, CARD, PREPAY]) {
      for (const slot of [undefined, { start: THU }, { start: NOW + HOUR }, { start: NOW + 20 * DAY }]) {
        const s = good(shop({ policy }), book({ slot })).policy.sentences;
        for (const text of Object.values(s)) assert.ok(text === "" || (/^[A-Z$].*\.$/.test(text) && !/[!\u2014\u2013]|undefined|null|NaN/.test(text)), text);
        assert.ok(s.now);
      }
    }
  });
});

test("a month of openings for a busy shop is quick", () => {
  const c = shop({ resources: Array.from({ length: 6 }, (_, i) => ({ id: "p" + i, name: "P" + i })) });
  const reservations = [];
  for (let d = 0; d < 30; d += 1) {
    for (let p = 0; p < 6; p += 1) for (let h = 10; h < 18; h += 1) reservations.push(row("p" + p, E.time.addDays("2027-01-04", d), h + ":00", h + ":45"));
  }
  const rows = E.days(c, { lines: [{ id: "cut" }], from: "2027-01-04", count: 31 }, { reservations }, NOW);
  assert.equal(rows.length, 31);
  assert.equal(rows[1].open, true);
});

// ---------------------------------------------------------------------------
// What the thirteen designs needed (API.md section 15)

const says = (over, words) => assert.throws(() => shop(over), (error) => error.message.includes(words) || assert.fail(error.message));

describe("no online orders", () => {
  const c = shop({ order: null });
  test("null stays null, left out means the usual settings", () => {
    assert.equal(c.order, null);
    assert.deepEqual(E.normalize(c), c);
    assert.equal(E.publicConfig(c).order, null);
    assert.equal(shop().order.perSlot, 6);
  });
  test("quote and pickup say so, bookings and prepaid codes go on", () => {
    refused(c, { kind: "order", lines: [{ id: "taco" }] }, "not_ready");
    assert.equal(E.pickup(c, [{ id: "taco" }], {}, NOW, "asap").code, "not_ready");
    good(c, book());
    assert.equal(good(c, { kind: "code", lines: [{ id: "taco", qty: 2 }] }).totalCents, 900);
  });
  test("the line is empty", () => assert.deepEqual(E.line(c, {}, NOW), { serving: null, next: null, ahead: 0, readyAt: null, paused: false }));
});

describe("on the menu, not sold online", () => {
  const c = shop({ items: [{ id: "beer", name: "Beer", priceCents: 700, sell: false }, { id: "taco", name: "Taco", priceCents: 450 }] });
  test("refused in a quote and for pickup", () => {
    assert.equal(c.items[1].sell, true);
    assert.equal(E.publicConfig(c).items[0].sell, false);
    assert.equal(refused(c, { kind: "order", lines: [{ id: "beer" }] }, "bad_request").message, "Beer is not sold online. Please ask the shop.");
    refused(c, { kind: "code", lines: [{ id: "beer" }] }, "bad_request");
    assert.equal(E.pickup(c, [{ id: "beer" }], {}, at("2027-01-04", "12:00"), "asap").code, "bad_request");
  });
  test("the counter may sell it", () => assert.equal(good({ ...c, counter: true }, { kind: "order", lines: [{ id: "beer" }] }).totalCents, 700));
  test("must be true or false", () => says({ items: [{ id: "beer", name: "Beer", priceCents: 700, sell: "no" }] }, "items[0].sell must be true or false"));
});

describe("sold for a few days only", () => {
  const dates = { from: "2027-01-06", until: "2027-01-08" };
  const c = shop({ items: [{ id: "rosca", name: "Rosca", priceCents: 3000, dates }, { id: "soda", name: "Soda", priceCents: 300 }], services: [{ id: "mask", name: "Winter facial", minutes: 60, priceCents: 9000, dates }] });
  const order = { kind: "order", lines: [{ id: "rosca" }] };
  test("a visit: only on those days, first and last included", () => {
    assert.deepEqual(E.days(c, { lines: [{ id: "mask" }], from: "2027-01-05", count: 5 }, {}, NOW).map((d) => [d.date.slice(8), d.open, d.reason]),
      [["05", false, "closed"], ["06", true, null], ["07", true, null], ["08", true, null], ["09", false, "closed"]]);
    assert.equal(E.place(c, { lines: [{ id: "mask" }], slot: { start: at("2027-01-05", "12:00") } }, {}, NOW).code, "closed");
  });
  test("an order: refused while no pickup day is among them", () => {
    assert.equal(refused(c, order, "sold_out", { nowMs: at("2027-01-04", "12:00") }).message, "Rosca: only from Wed, Jan 6 to Fri, Jan 8.");
    good(c, order, { nowMs: at("2027-01-05", "12:00") }); // tomorrow is one of them
    good(c, order, { nowMs: at("2027-01-08", "12:00") });
    refused(c, order, "sold_out", { nowMs: at("2027-01-09", "12:00") });
    refused(c, { ...order, kind: "code" }, "sold_out", { nowMs: at("2027-01-05", "12:00") }); // a code is bought today
  });
  test("pickup: the day decides", () => {
    const tuesday = at("2027-01-05", "12:00");
    const asap = E.pickup(c, order.lines, {}, tuesday, "asap");
    assert.deepEqual([asap.code, asap.message, asap.dates, Array.isArray(asap.days)], ["sold_out", "Rosca: only from Wed, Jan 6 to Fri, Jan 8.", dates, true]);
    assert.equal(show(asap.slots[0].start), "2027-01-06 10:00");
    assert.equal(E.pickup(c, order.lines, {}, tuesday, at("2027-01-06", "10:00")).ok, true);
    assert.equal(E.pickup(c, order.lines, {}, at("2027-01-08", "12:00"), at("2027-01-09", "10:00")).code, "sold_out");
  });
  test("one end may be open", () => {
    const until = shop({ items: [{ id: "a", name: "Tamales", priceCents: 100, dates: { until: "2027-01-02" } }] });
    assert.equal(refused(until, { kind: "order", lines: [{ id: "a" }] }, "sold_out").message, "Tamales: only until Sat, Jan 2.");
    const from = shop({ items: [{ id: "a", name: "Tamales", priceCents: 100, dates: { from: "2027-01-20" } }] });
    assert.equal(refused(from, { kind: "order", lines: [{ id: "a" }] }, "sold_out").message, "Tamales: only from Wed, Jan 20.");
  });
  test("mistakes in shop.js", () => {
    const item = (over) => ({ items: [{ id: "a", name: "A", priceCents: 1, dates: over }] });
    says(item({ from: "2027-02-30" }), "items[0].dates.from must be a real date");
    says(item({ from: "2027-01-06", until: "2027-01-02" }), "items[0].dates.until must not be before");
    says(item({}), "items[0].dates must have from, until or both");
  });
});

describe("a window outside opening hours", () => {
  // Closed on Sunday and Monday. The early cuts are on Sunday from 6 to 8.
  const week = { 2: ["10:00", "19:00"], 3: ["10:00", "19:00"], 6: ["10:00", "19:00"] };
  const early = (over = {}) => ({ id: "early", name: "Early cut", minutes: 45, priceCents: 6000, only: { days: [0, 2], from: "06:00", to: "08:00", outside: true }, ...over });
  const c = shop({ hours: week, services: [early(), { id: "cut", name: "Cut", minutes: 45, priceCents: 4500 }], hoursOn: { "2027-01-17": null }, closed: ["2027-01-24"] });
  const on = (date, config = c, lines = [{ id: "early" }]) => times(free(config, { lines, date }));
  test("open when the shop is not, and only inside the window", () => {
    assert.deepEqual(on("2027-01-10"), ["06:00", "06:15", "06:30", "06:45", "07:00", "07:15"]); // Sunday
    assert.equal(on("2027-01-12").length, 6); // Tuesday before opening
    assert.deepEqual(on("2027-01-13"), []); // not one of its days
  });
  test("a day closed by hand stays closed", () => {
    assert.deepEqual(on("2027-01-17"), []);
    assert.deepEqual(on("2027-01-24"), []);
  });
  test("a service without the window does not open the shop", () => {
    assert.deepEqual(on("2027-01-10", c, [{ id: "cut" }]), []);
    assert.deepEqual(on("2027-01-10", c, [{ id: "early" }, { id: "cut" }]), []);
  });
  test("false, the usual: the window is cut by the opening hours", () => {
    const inside = shop({ hours: week, services: [early({ only: { days: [0, 2], from: "06:00", to: "11:00" } })] });
    assert.deepEqual(on("2027-01-10", inside), []);
    assert.deepEqual(on("2027-01-12", inside), ["10:00", "10:15"]);
  });
  test("someone who is off that weekday stays off", () => {
    const own = shop({ hours: week, services: [early()], resources: [{ id: "ana", name: "Ana", hours: { 2: ["12:00", "19:00"] } }, { id: "ben", name: "Ben", off: ["2027-01-12"] }] });
    assert.deepEqual(free(own, { lines: [{ id: "early" }], date: "2027-01-10" }).slots.map((slot) => slot.resourceId).filter((id) => id !== "ben"), []);
    assert.deepEqual([...new Set(free(own, { lines: [{ id: "early" }], date: "2027-01-12" }).slots.map((slot) => slot.resourceId))], ["ana"]);
  });
  test("place takes it", () => assert.equal(E.place(c, { lines: [{ id: "early" }], slot: { start: at("2027-01-10", "06:30") } }, {}, NOW).ok, true));
  test("needs both ends", () => says({ services: [early({ only: { from: "06:00", outside: true } })] }, "services[0].only needs from and to when outside is true"));
});

describe("the last seating", () => {
  const dinner = (over) => shop({
    hours: { 0: ["17:00", "22:00"], 1: [["11:00", "14:30"], ["17:00", "22:00"]], 5: ["17:00", "23:30"] }, items: [], booking: { slotMinutes: 30 },
    resources: [{ id: "t1", kind: "table", name: "One", seats: { min: 1, max: 4 } }],
    services: [{ id: "dinner", name: "Dinner", mode: "table", priceCents: 0, minutesByParty: [[4, 120]], ...over }]
  });
  const on = (c, date) => times(free(c, { lines: [{ id: "dinner" }], partySize: 2, date }));
  test("without one the visit ends by closing", () => assert.equal(on(dinner({}), "2027-01-10").at(-1), "20:00"));
  test("with one the table may be kept past closing", () => {
    const c = dinner({ lastStart: "21:00" });
    assert.equal(on(c, "2027-01-10").at(-1), "21:00");
    const taken = E.place(c, { lines: [{ id: "dinner" }], partySize: 2, slot: { start: at("2027-01-10", "21:00") } }, {}, NOW);
    assert.equal(show(taken.end_at), "2027-01-10 23:00");
  });
  test("by weekday", () => {
    const c = dinner({ lastStart: { 0: "20:30", 5: "22:30" } });
    assert.equal(on(c, "2027-01-10").at(-1), "20:30");
    assert.equal(on(c, "2027-01-08").at(-1), "22:30");
    assert.equal(on(c, "2027-01-11").at(-1), "20:00"); // Monday has none
  });
  test("lunch still ends by the end of lunch", () => {
    const monday = on(dinner({ lastStart: "21:00" }), "2027-01-11");
    assert.deepEqual(monday.filter((time) => time < "15:00"), ["11:00", "11:30", "12:00", "12:30"]);
    assert.equal(monday.at(-1), "21:00");
  });
  test("mistakes in shop.js", () => {
    assert.throws(() => dinner({ lastStart: { 0: "late" } }), /services\[0\]\.lastStart\[0\] must be a time/);
    assert.throws(() => dinner({ lastStart: { sunday: "20:30" } }), /services\[0\]\.lastStart\.sunday is not a weekday/);
  });
});

describe("catering that shares its places, with hours to choose from", () => {
  const day = (id, over) => ({ id, name: id, mode: "day", priceCents: 2000, perDay: 2, leadDays: 2, qty: { min: 10, max: 200 }, ...over });
  const c = shop({ items: [], services: [day("tacos", { dayPool: "kitchen", times: ["11:30", "11:00", "18:00"], minutes: 120 }), day("trays", { dayPool: "kitchen", times: ["11:00"] }), day("whole", { dayPool: "kitchen" }), day("cart")] });
  const ask = (id, more) => ({ lines: [{ id, qty: 40 }], ...more });
  const whole = (units = 1) => ({ resource_id: "day:kitchen", start_at: at("2027-01-07", "00:00"), end_at: at("2027-01-08", "00:00"), units, capacity: 2 });
  test("the hours, in order", () => {
    const r = free(c, ask("tacos", { date: "2027-01-07" }));
    assert.deepEqual(r.slots.map((slot) => [show(slot.start).slice(11), slot.label, slot.left, slot.resourceId]),
      [["11:00", "11:00 AM", 2, "day:kitchen"], ["11:30", "11:30 AM", 2, "day:kitchen"], ["18:00", "6:00 PM", 2, "day:kitchen"]]);
    assert.equal(r.slots[0].end - r.slots[0].start, 2 * HOUR);
  });
  test("whatever the hour, one place of the whole day", () => {
    const p = E.place(c, ask("tacos", { slot: { start: at("2027-01-07", "18:00") } }), {}, NOW);
    assert.equal(show(p.start_at), "2027-01-07 18:00");
    assert.deepEqual(p.reservations, [{ ...whole(), kind: "booking" }]);
  });
  test("the pool is shared, others are not touched", () => {
    const left = (id, units) => E.days(c, ask(id, { from: "2027-01-07", count: 1 }), { reservations: [whole(units)] }, NOW)[0].left;
    assert.deepEqual([left("tacos", 1), left("trays", 1), left("whole", 1), left("cart", 1)], [1, 1, 1, 2]);
    assert.equal(free(c, ask("trays", { date: "2027-01-07" }), [whole(2)]).reason, "full");
    assert.equal(E.place(c, ask("whole", { slot: { start: at("2027-01-07", "00:00") } }), { reservations: [whole(2)] }, NOW).code, "slot_taken");
  });
  test("two of a pool together take one place, at an hour both have", () => {
    const both = { lines: [{ id: "tacos", qty: 40 }, { id: "trays", qty: 10 }] };
    assert.deepEqual(times(free(c, { ...both, date: "2027-01-07" })), ["11:00"]);
    assert.equal(E.place(c, { ...both, slot: { start: at("2027-01-07", "11:00") } }, {}, NOW).reservations.length, 1);
  });
  test("an hour that is not offered, and a day too soon", () => {
    assert.equal(E.place(c, ask("tacos", { slot: { start: at("2027-01-07", "12:00") } }), {}, NOW).code, "bad_request");
    assert.equal(free(c, ask("tacos", { date: "2027-01-05" })).reason, "too_soon");
  });
  test("on the same day an hour that has passed is gone", () => {
    const today = shop({ items: [], services: [day("tacos", { leadDays: 0, times: ["09:30", "18:00"] })] });
    assert.deepEqual(times(free(today, ask("tacos", { date: "2027-01-04" }))), ["18:00"]); // it is 9:00 and an hour's notice is needed
  });
  test("mistakes in shop.js", () => {
    says({ services: [day("a", { dayPool: "k" }), day("b", { dayPool: "k", perDay: 3 })] }, "services[1].perDay must be 2, like the other services in the pool k");
    says({ services: [day("a", { dayPool: "b" }), day("b")] }, "services[0].dayPool is the id of a service outside the pool");
    says({ services: [day("a", { times: ["noon"] })] }, "services[0].times[0] must be a time");
  });
});

describe("a kitchen that is busy", () => {
  const c = shop({ order: { perAheadMinutes: 3 } });
  const noon = at("2027-01-04", "12:00");
  const orders = (count, status, day = "2027-01-04", clock = "12:10") => Array.from({ length: count }, (_, i) => ({ number: i + 1, status, pickup_at: at(day, clock) }));
  const ready = (state, config = c) => show(E.pickup(config, [{ id: "taco" }], state, noon, "asap").readyAt).slice(11);
  test("each order still to be made adds its minutes", () => {
    assert.equal(ready({}), "12:20"); // 15 minutes, on the grid
    assert.equal(ready({ orders: orders(5, "received") }), "12:30"); // 15 + 5 x 3 = 30
    assert.equal(ready({ orders: orders(6, "making") }), "12:40"); // 33
  });
  test("a lunch does not wait for tonight's dinners", () => {
    assert.equal(ready({ orders: orders(9, "received", "2027-01-04", "19:00") }), "12:20");
    assert.equal(ready({ orders: [...orders(9, "received", "2027-01-04", "19:00"), ...orders(5, "received")] }), "12:30");
  });
  test("each one that counts moves the time on, and so may let the next one in", () => {
    // Alone 12:15, so 12:20. The three for 12:20 make it 12:24, so 12:30, and the one for 12:30 makes it 12:27: still 12:30.
    // The one for 12:40 stays behind.
    const some = [...orders(3, "received", "2027-01-04", "12:20"), ...orders(1, "making", "2027-01-04", "12:30"), ...orders(1, "received", "2027-01-04", "12:40")];
    assert.equal(ready({ orders: some }), "12:30");
    assert.equal(ready({ orders: some.slice().reverse() }), "12:30"); // whatever order they are handed in
    const line = E.line(c, { orders: some }, noon);
    assert.deepEqual([line.ahead, show(line.readyAt).slice(11)], [4, "12:30"]);
    // Ten minutes each: 12:20, 12:35 (12:40), 12:45 (12:50), 12:55 (1 PM), 1:05 (1:10): all five go first.
    const slow = shop({ order: { perAheadMinutes: 10 } });
    assert.equal(E.line(slow, { orders: some }, noon).ahead, 5);
    assert.equal(ready({ orders: some }, slow), "13:10");
  });
  test("orders placed one after the other line up", () => {
    const state = { orders: [] };
    const seen = [];
    for (let i = 0; i < 5; i += 1) {
      const next = E.pickup(c, [{ id: "taco" }], state, noon, "asap").readyAt;
      seen.push(show(next).slice(11));
      state.orders.push({ number: i + 1, status: "received", pickup_at: next });
    }
    assert.deepEqual(seen, ["12:20", "12:20", "12:30", "12:30", "12:30"]); // ready at 12:15, 12:18, 12:21, 12:24, 12:27
  });
  test("after midnight the evening's orders are still ahead", () => {
    const late = shop({ hours: { 5: ["17:00", "26:00"] }, order: { perAheadMinutes: 10 } });
    const now = at("2027-01-09", "00:05"); // the Friday night
    const last = [{ number: 80, day: "2027-01-08", status: "making", pickup_at: at("2027-01-08", "23:50") }, { number: 12, status: "received", pickup_at: at("2027-01-08", "12:00") }];
    assert.equal(show(E.pickup(late, [{ id: "taco" }], { orders: last }, now, "asap").readyAt).slice(11), "00:30"); // 0:05 + 15 + 10
    assert.equal(E.line(late, { orders: last }, now).ahead, 1); // one forgotten since noon is not
  });
  test("ready, unpaid and tomorrow's orders do not", () => {
    assert.equal(ready({ orders: [...orders(6, "ready"), ...orders(6, "pending"), ...orders(6, "received", "2027-01-05")] }), "12:20");
  });
  test("a busy hour: every new order takes this much longer", () => {
    assert.equal(ready({ live_queue: { paused: false, addMinutes: 20 } }), "12:40"); // 35
    assert.equal(ready({ live_queue: { paused: false, addMinutes: null } }), "12:20");
    assert.equal(show(E.line(c, { live_queue: { addMinutes: 20 } }, noon).readyAt).slice(11), "12:40");
  });
  test("must be whole minutes", () => says({ order: { perAheadMinutes: -1 } }, "order.perAheadMinutes must be a whole number"));
});

describe("a choice that has run out", () => {
  const c = shop();
  const noon = at("2027-01-04", "12:00");
  const ask = (stock, lines = [{ id: "taco", qty: 3, options: ["salsa"] }]) => E.pickup(c, lines, { stock }, noon, "asap");
  test("sold out", () => {
    const r = ask({ "option:salsa": { left: null, sold_out: true } });
    assert.deepEqual([r.code, r.message, r.items], ["sold_out", "Salsa is sold out.", [{ id: "option:salsa", name: "Salsa", left: 0 }]]);
    assert.equal(ask({ "option:salsa": { sold_out: true } }, [{ id: "taco" }]).ok, true);
  });
  test("counted for each piece", () => {
    assert.equal(ask({ "option:salsa": { left: 3 } }).ok, true);
    assert.equal(ask({ "option:salsa": { left: 2 } }).message, "Only 2 left of Salsa.");
  });
});

describe("bundles", () => {
  const items = [["concha", 250], ["oreja", 300], ["cuerno", 200]].map(([id, priceCents]) => ({ id, name: id, group: "Pan dulce", priceCents, options: ["salsa"] }));
  const make = (deals, more = {}) => shop({ items: [...items, { id: "coffee", name: "Coffee", group: "Drinks", priceCents: 400 }], deals, order: { maxQty: 60 }, ...more });
  const dozen = { id: "dozen", name: "A dozen", bundle: { group: "Pan dulce", count: 12, cents: 2700 } };
  const c = make([dozen]);
  const buy = (lines, config = c, more = {}) => good(config, { kind: "order", lines: Object.entries(lines).map(([id, qty]) => ({ id, qty })), ...more });
  test("twelve for the price", () => {
    const q = buy({ concha: 12 }); // 3000 - 2700
    assert.deepEqual([q.subtotalCents, q.discountCents, q.discountLabel, q.totalCents], [3000, 300, "A dozen", 2700]);
  });
  test("mixed, the dearest first", () => {
    // 5 x 300 + 7 x 250 = 3250 for 2700. The other 3 conchas and the coffee are at their own price.
    const q = buy({ concha: 10, oreja: 5, coffee: 1 });
    assert.deepEqual([q.subtotalCents, q.discountCents, q.totalCents], [4400, 550, 3850]);
  });
  test("as often as it fits", () => {
    assert.equal(buy({ concha: 24 }).discountCents, 600);
    assert.equal(buy({ concha: 35 }).discountCents, 600);
    assert.equal(buy({ concha: 11 }).discountCents, 0);
  });
  test("never dearer than one by one", () => {
    assert.equal(buy({ cuerno: 12 }).discountCents, 0); // 2400 is less than 2700
    assert.equal(buy({ oreja: 12, cuerno: 12 }).discountCents, 900); // only the first dozen
  });
  test("extras stay paid", () => {
    const q = good(c, { kind: "order", lines: [{ id: "concha", qty: 12, options: ["salsa"] }] });
    assert.deepEqual([q.subtotalCents, q.totalCents], [3900, 3600]); // 2700 and 12 x 75
  });
  const codes = [{ code: "TEN", percent: 10 }, { code: "FIVE", cents: 500 }];
  const pair = { id: "pair", name: "Two drinks", bundle: { items: ["coffee"], count: 2, cents: 700 } };
  const took = (q) => q.discounts.map((one) => [one.kind, one.id, one.label, one.cents]);
  test("a code takes nothing off what is in a bundle, and is kept for another day", () => {
    const q = buy({ concha: 12 }, make([dozen], { codes }), { code: "TEN" });
    assert.deepEqual([took(q), q.discountLabel, q.discountCode], [[["bundle", "dozen", "A dozen", 300]], "A dozen", null]);
    addsUp(q);
  });
  test("different bundles in one order all count, and a code on the rest", () => {
    // 12 conchas 3000 for 2700. 2 coffees 800 for 700, the third is 400. 10% of that 400 = 40.
    const q = buy({ concha: 12, coffee: 3 }, make([dozen, pair], { codes }), { code: "TEN" });
    assert.deepEqual(took(q), [["bundle", "dozen", "A dozen", 300], ["bundle", "pair", "Two drinks", 100], ["code", "TEN", "TEN", 40]]);
    assert.deepEqual([q.subtotalCents, q.discountCents, q.totalCents, q.discountCode, q.discountLabel], [4200, 440, 3760, "TEN", "A dozen, Two drinks and TEN"]);
    addsUp(q);
  });
  test("pieces over: the cheapest stay out, with their extras", () => {
    // 5 orejas at 300 and 9 conchas at 250, each with salsa 75. The dozen is 5 orejas and 7 conchas: 3250 for 2700.
    // 2 conchas are over: 2 x 325 = 650, and 10% of it is 65. The salsa on the dozen is paid in full.
    const q = good(make([dozen], { codes }), { kind: "order", code: "TEN", lines: [{ id: "concha", qty: 9, options: ["salsa"] }, { id: "oreja", qty: 5, options: ["salsa"] }] });
    assert.deepEqual([q.subtotalCents, took(q).map((one) => one[3]), q.totalCents], [4800, [550, 65], 4185]);
    addsUp(q);
  });
  test("an extra that is charged once goes with the pieces that are over", () => {
    const box = make([dozen], { codes, items: [{ id: "concha", name: "Concha", group: "Pan dulce", priceCents: 250, options: ["wash"] }] });
    const off = (qty) => good(box, { kind: "order", code: "TEN", lines: [{ id: "concha", qty, options: ["wash"] }] }).discounts.map((one) => one.cents);
    assert.deepEqual(off(12), [300]);
    assert.deepEqual(off(13), [300, 75]); // 10% of 250 + 500
  });
  test("a code in cents never takes more than what is in no bundle", () => {
    const q = buy({ concha: 12, coffee: 1 }, make([dozen], { codes }), { code: "FIVE" });
    assert.deepEqual([took(q).map((one) => one[3]), q.totalCents], [[300, 400], 2700]);
  });
  test("a bundle, and the better of a code and one other deal", () => {
    const early = { id: "early", name: "Early price", percent: 20, on: "items" };
    const q = buy({ concha: 12, coffee: 1 }, make([early, dozen], { codes }), { code: "TEN" }); // 20% of 400 beats 10%
    assert.deepEqual([took(q), q.discountCode], [[["bundle", "dozen", "A dozen", 300], ["deal", "early", "Early price", 80]], null]);
  });
  test("tax: taxed and untaxed things in one bundle share what it takes off", () => {
    // 450 taxed and 300 not, together 600 instead of 750. The taxed one's share of the 150 is 90: 10% of 360 = 36.
    const deals = [{ id: "lunch", name: "Lunch", bundle: { items: ["taco", "soda"], count: 2, cents: 600 } }];
    const tax = { percent: 10, on: ["items"] };
    const lunch = shop({ deals, tax, codes });
    const q = buy({ taco: 1, soda: 1 }, lunch);
    assert.deepEqual([q.discountCents, q.taxCents, q.totalCents], [150, 36, 636]);
    // With a taco more and 10% off it: 360 + 405 = 765 is taxed, 76.5 so 77.
    const more = buy({ taco: 2, soda: 1 }, lunch, { code: "TEN" });
    // The dearest first: both tacos make the lunch (900 for 600), and the soda is over: 30 off.
    assert.deepEqual([took(more).map((one) => one[3]), more.taxCents, more.totalCents], [[300, 30], 60, 930]);
    addsUp(more);
  });
  test("a piece is in one bundle at most, and the better way to share them is found", () => {
    // Three conchas for 600 saves 150. Any two of the bread for 420 saves 80, or 130 with two orejas.
    const three = { id: "three", name: "Three", bundle: { items: ["concha"], count: 3, cents: 600 } };
    const two = { id: "two", name: "Two", bundle: { group: "Pan dulce", count: 2, cents: 420 } };
    const both = make([three, two]);
    assert.deepEqual(took(buy({ concha: 3 }, both)).map((one) => one[3]), [150]);
    assert.deepEqual(took(buy({ concha: 5 }, both)).map((one) => one[3]), [150, 80]);
    assert.deepEqual(took(buy({ concha: 4 }, both)).map((one) => one[3]), [160]); // two and two, not three and one over
    assert.deepEqual(took(buy({ concha: 4 }, make([two, three]))).map((one) => one[3]), [160]);
  });
  test("a second bundle on the menu never makes an order dearer, and all of it adds up", () => {
    let seed = 23;
    const roll = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const names = ["concha", "oreja", "cuerno", "coffee", "soda"];
    for (let i = 0; i < 400; i += 1) {
      const bundle = (id) => ({ id, name: id, bundle: { ...(roll(2) ? { group: "Pan dulce" } : { items: names.filter(() => roll(2)).concat("concha").filter((one, at, all) => all.indexOf(one) === at) }), count: 2 + roll(5), cents: 300 + roll(1200) } });
      const goods = [...items, { id: "coffee", name: "Coffee", group: "Drinks", priceCents: 400, options: ["wash"] }, { id: "soda", name: "Soda", group: "Drinks", priceCents: 310, taxable: false }];
      const base = { items: goods, codes: [{ code: "XY", ...(roll(2) ? { percent: roll(101) } : { cents: roll(900) }) }], tax: { percent: [0, 7.75, 10.25][roll(3)], on: ["items"] } };
      const [one, two] = [bundle("one"), bundle("two")];
      const rate = { id: "rate", name: "Rate", percent: 5 + roll(20), on: "items" };
      const lines = names.filter(() => roll(4)).map((id) => ({ id, qty: 1 + roll(9), options: id === "soda" ? [] : id === "coffee" ? ["wash"].slice(roll(2)) : ["salsa"].slice(roll(2)) }));
      if (!lines.length) continue;
      const request = { kind: "order", lines, code: roll(2) ? "XY" : undefined, tipPercent: roll(25), giftCode: roll(2) ? "G" : undefined };
      const of = (deals, asked = request) => { const q = good(make(deals, base), asked, { gift: { balanceCents: 1 + roll(4000) } }); addsUp(q); return q; };
      const q = of(roll(2) ? [one, two] : [one, rate, two]);
      const bundles = (quoted) => quoted.discounts.filter((cut) => cut.kind === "bundle").reduce((all, cut) => all + cut.cents, 0);
      const alone = Math.max(bundles(of([one])), bundles(of([two])));
      assert.ok(bundles(q) >= alone, bundles(q) + " is less than " + alone);
      assert.ok(q.taxCents <= Math.ceil((q.subtotalCents - q.discountCents) * 0.1025));
    }
  });
  test("by a list of items, on its days, and taxed on what is paid", () => {
    const d = make([{ id: "d", name: "Three", days: [1], bundle: { items: ["concha"], count: 3, cents: 600 } }], { tax: { percent: 10, on: ["items"] } });
    const q = buy({ concha: 3, oreja: 3 }, d); // 750 + 900 - 150 = 1500, tax 150
    assert.deepEqual([q.discountCents, q.taxCents, q.totalCents], [150, 150, 1650]);
    assert.equal(good(d, { kind: "order", lines: [{ id: "concha", qty: 3 }] }, { nowMs: at("2027-01-05", "12:00") }).discountCents, 0);
  });
  test("the page can work it out too", () => {
    const open = E.publicConfig(c);
    assert.deepEqual(open.deals[0].bundle, dozen.bundle);
    assert.equal(buy({ concha: 12 }, open).discountCents, 300);
  });
  test("mistakes in shop.js", () => {
    const bad = (bundle, more) => () => make([{ id: "d", name: "D", bundle, ...more }]);
    assert.throws(bad({ group: "Pan", count: 12, cents: 1 }), /deals\[0\]\.bundle\.group names a group that none of the items has/);
    assert.throws(bad({ items: ["bolillo"], count: 12, cents: 1 }), /deals\[0\]\.bundle\.items\[0\] names an item/);
    assert.throws(bad({ group: "Pan dulce", items: ["concha"], count: 12, cents: 1 }), /must have group or items/);
    assert.throws(bad({ group: "Pan dulce", count: 1, cents: 1 }), /count must be a whole number, 2 or more/);
    assert.throws(bad({ group: "Pan dulce", count: 2, cents: 1 }, { percent: 10 }), /only one of them/);
  });
});

describe("a little time to think again", () => {
  const grace = { ...DEPOSIT, graceMinutes: 30 };
  const by = (policy, start, facts) => good(shop({ policy }), book({ slot: { start } }), facts).policy;
  test("a visit soon: free for that long after booking", () => {
    const start = NOW + 3 * HOUR;
    assert.equal(by(grace, start).cancelBy, NOW + 30 * MIN);
    assert.equal(by(DEPOSIT, start).cancelBy, start - 24 * HOUR);
    assert.match(by(grace, start).sentences.cancel, /^Free to cancel until Mon, Jan 4 at 9:30 AM\. After that the \$22\.50 deposit is kept\.$/);
  });
  test("a visit later: the shop's hours are later, so they count", () => assert.equal(by(grace, THU).cancelBy, THU - 24 * HOUR));
  test("never after the visit starts", () => assert.equal(by(grace, NOW + 10 * MIN).cancelBy, NOW + 10 * MIN));
  test("counted from when it was booked, when that is known", () => {
    assert.equal(by(grace, NOW + 3 * HOUR, { bookedAt: NOW - HOUR }).cancelBy, NOW - 30 * MIN);
    assert.match(by(grace, NOW + 3 * HOUR, { bookedAt: NOW - HOUR }).sentences.cancel, /too late to cancel for free/);
  });
  test("no time chosen yet: the number is still in the sentence", () => {
    assert.match(by(grace, undefined).sentences.cancel, /up to 24 hours before your visit, and always for 30 minutes after booking\./);
  });
  test("cancelling inside it is free, and after it is not", () => {
    const c = shop({ policy: grace });
    const b = booked(c, book({ slot: { start: NOW + 3 * HOUR } }));
    assert.equal(E.cancelOutcome(b, [paid("deposit", 2250)], NOW + 30 * MIN, c).refundCents, 2250);
    assert.equal(E.cancelOutcome(b, [paid("deposit", 2250)], NOW + 31 * MIN, c).feeCents, 2250);
  });
  test("0 hours: free until it starts", () => assert.equal(by({ ...DEPOSIT, cancelHours: 0 }, THU).cancelBy, THU));
  test("whole minutes only", () => says({ policy: { ...grace, graceMinutes: 1.5 } }, "policy.graceMinutes must be a whole number"));
});

describe("when a hold is let go", () => {
  test("the booking keeps what was agreed, and the customer is told", () => {
    const q = good(shop({ policy: { ...HOLD, releaseOn: "arrived" } }), book({ slot: { start: THU } }));
    assert.equal(q.policy.releaseOn, "arrived");
    assert.equal(q.policy.sentences.now, "$50 is held on your card, not charged. It is let go when you arrive.");
    assert.equal(good(shop({ policy: HOLD }), book({ slot: { start: THU } })).policy.releaseOn, "checkout");
    assert.equal(good(shop({ policy: DEPOSIT }), book()).policy.releaseOn, null);
    assert.equal(E.publicConfig(shop({ policy: { ...HOLD, releaseOn: "arrived" } })).policy.releaseOn, "arrived");
  });
  test("one of two words", () => says({ policy: { ...HOLD, releaseOn: "paid" } }, "policy.releaseOn must be one of checkout, arrived"));
});

describe("a picture to mark", () => {
  const map = { id: "where", label: "Where does it hurt?", type: "map", parts: [{ id: "neck", name: "Neck", secret: "PRIVATE" }], marks: [{ id: "sore", name: "Sore" }] };
  const withQuestion = (over) => ({ services: [{ id: "massage", name: "Massage", minutes: 60, priceCents: 1, questions: [{ ...map, ...over }] }] });
  test("parts and marks reach the page, nothing else does", () => {
    const c = shop({ ...withQuestion(), forms: [{ id: "intake", name: "Health form", fields: [map] }] });
    const out = E.publicConfig(c);
    for (const field of [out.services[0].questions[0], out.forms[0].fields[0]]) {
      assert.deepEqual([field.parts, field.marks], [[{ id: "neck", name: "Neck" }], [{ id: "sore", name: "Sore" }]]);
    }
  });
  test("mistakes in shop.js", () => {
    says(withQuestion({ parts: undefined }), "services[0].questions[0].parts must list the places on the picture");
    shop(withQuestion({ parts: undefined, marks: undefined })); // the site draws its own
    says(withQuestion({ marks: [] }), "services[0].questions[0].marks must list what can be marked there");
    says(withQuestion({ parts: [{ id: "neck" }] }), "services[0].questions[0].parts[0].name must be filled in");
  });
});

describe("a day that is open but too short for the work", () => {
  const TUE = "2027-01-05";
  const services = [{ id: "long", name: "Full detail", minutes: 180, priceCents: 1 }, { id: "wash", name: "Wash", minutes: 30, priceCents: 1 }];
  const one = (over) => shop({ hours: { 1: ["10:00", "18:00"], 2: ["10:00", "18:00"], 3: ["10:00", "18:00"] }, services, resources: [{ id: "ana", name: "Ana" }], booking: { slotMinutes: 15, leadMinutes: 0 }, ...over });
  const long = { lines: [{ id: "long" }], date: TUE };
  const wash = { lines: [{ id: "wash" }], date: TUE };
  const says_ = (r) => [r.slots.length, r.reason, r.message];

  test("three hours of work at 4 PM, with closing at 6", () => {
    const four = at(TUE, "16:00");
    assert.deepEqual(says_(free(one(), long, [], four)), [0, "short_day", "That takes three hours, and we close at 6 PM that day."]);
    assert.ok(free(one(), wash, [], four).slots.length > 0); // something short still fits
    assert.equal(free(one(), long, [], at(TUE, "15:00")).slots.length, 1); // from 3 to 6 is just enough
    // Once nothing at all can start any more it is too late, whatever the length.
    assert.equal(free(one(), long, [], at(TUE, "17:50")).reason, "too_soon");
    assert.equal(free(one({ booking: { leadMinutes: 120 } }), long, [], four).reason, "too_soon");
  });
  test("a holiday with short hours", () => {
    const c = one({ hoursOn: { [TUE]: ["10:00", "12:00"] } });
    assert.deepEqual(says_(free(c, long)), [0, "short_day", "That takes three hours, and we close at 12 PM that day."]);
    assert.ok(free(c, wash).slots.length > 0);
    assert.equal(free(c, long, [], at(TUE, "13:00")).reason, "too_soon"); // over, not closed
    assert.equal(free(c, { ...long, date: "2027-01-04" }, [], at(TUE, "10:00")).reason, "too_soon"); // yesterday
  });
  test("at the counter it is the same", () => {
    const c = { ...one(), counter: true };
    assert.deepEqual(says_(free(c, long, [], at(TUE, "16:00"))), [0, "short_day", "That takes three hours, and we close at 6 PM that day."]);
    assert.equal(free(c, long, [], at(TUE, "15:02")).slots.length, 1); // the five minutes that have just begun
  });
  test("full is still full, for short work and for long", () => {
    const busy = [row("ana", TUE, "10:00", "18:00")];
    const c = one({ hoursOn: { [TUE]: ["10:00", "12:00"] } });
    assert.deepEqual(says_(free(c, wash, busy)), [0, "full", undefined]);
    assert.equal(free(c, long, busy).reason, "short_day"); // nobody has to wait for something that can not open up
    assert.equal(free(one(), long, busy).reason, "full");
    assert.equal(free(one(), long, [row("ana", TUE, "12:00", "16:00")]).reason, "full"); // the bookings are in the way, not the hours
    assert.equal(free(one(), long, [row("ana", TUE, "15:00", "15:30")], at(TUE, "15:00")).reason, "full");
  });
  test("a day with openings never says it, and a closed one is closed", () => {
    for (let minute = 0; minute < 1440; minute += 7) {
      for (const query of [long, wash]) {
        for (const c of [one(), { ...one(), counter: true }]) {
          const r = free(c, query, [row("ana", TUE, "11:00", "12:00")], at(TUE, "00:00") + minute * MIN);
          if (r.slots.length) assert.deepEqual([r.reason, "message" in r], [null, false]);
          else assert.ok(["short_day", "too_soon", "full"].includes(r.reason));
          if (query === wash && minute < 1050) assert.notEqual(r.reason, "short_day"); // half an hour fits until 5:30
        }
      }
    }
    assert.equal(free(one({ closed: [TUE] }), long).reason, "closed");
    assert.equal(free(one(), { ...long, date: "2027-01-08" }).reason, "closed");
  });
  test("the sentence says only what is so", () => {
    const words = (over, more, now) => free(one(over), { ...long, ...more }, [], now).message;
    assert.equal(words({ hours: { 2: [["10:00", "12:00"], ["17:00", "19:30"]] } }), "That takes three hours, and we are open 10 AM to 12 PM and 5 PM to 7:30 PM that day.");
    assert.equal(words({ hours: { 2: [["10:00", "12:00"], ["17:00", "19:30"]] } }, {}, at(TUE, "13:00")), "That takes three hours, and we close at 7:30 PM that day.");
    assert.equal(words({ hours: { 2: ["23:30", "26:00"] } }), "That takes three hours, and we close at 2 AM that night.");
    // The shop is open long enough, but the person who does it is not there that long.
    const short = { id: "ana", name: "Ana", hours: { 2: ["15:00", "17:00"] } };
    assert.equal(words({ resources: [short] }, { resourceId: "ana" }), "That takes three hours, and Ana is here from 3 PM to 5 PM that day.");
    assert.equal(words({ resources: [short, { id: "ben", name: "Ben", hours: { 2: ["10:00", "12:00"] } }] }), "That takes three hours, and there is not that much time that day.");
    assert.equal(words({ resources: [short, { id: "ben", name: "Ben" }] }, {}, at(TUE, "16:00")), "That takes three hours, and we close at 6 PM that day.");
    const split = { hours: { 2: [["10:00", "12:00"], ["17:00", "21:00"]] }, resources: [{ id: "ana", name: "Ana", hours: { 2: ["10:00", "12:00"] } }] };
    assert.equal(words(split), "That takes three hours, and there is not that much time that day."); // the shop does not close at noon
    const only = [{ ...services[0], only: { from: "10:00", to: "12:00" } }];
    assert.equal(words({ services: only }), "That takes three hours, and there is not that much time that day.");
    for (const [minutes, takes] of [[60, "one hour"], [90, "90 minutes"], [120, "two hours"], [150, "2 hours and 30 minutes"], [1200, "20 hours"]]) {
      const hours = { 2: ["10:00", "10:30"] };
      assert.equal(words({ hours, services: [{ ...services[0], minutes }] }), "That takes " + takes + ", and we close at 10:30 AM that day.");
    }
  });
  test("a party at a table, and a session cut by one-off hours", () => {
    const tables = one({
      resources: [{ id: "t1", kind: "table", name: "Table 1", seats: { min: 1, max: 8 } }],
      services: [{ id: "dinner", name: "Dinner", mode: "table", resourceKind: "table", priceCents: 0, minutes: 90, minutesByParty: [[2, 90], [8, 180]], partyMin: 1, partyMax: 8 }],
      hoursOn: { [TUE]: ["10:00", "12:00"] }
    });
    const eat = (partySize) => free(tables, { lines: [{ id: "dinner" }], partySize, date: TUE });
    assert.ok(eat(2).slots.length > 0);
    assert.equal(eat(8).reason, "short_day");
    const sauna = { id: "sauna", name: "Sauna", mode: "session", minutes: 60, capacity: 2, priceCents: 1, schedule: [{ days: [2], starts: ["11:00", "15:00"] }] };
    const cut_ = (hours) => free(one({ services: [sauna], hoursOn: { [TUE]: hours } }), { lines: [{ id: "sauna" }], date: TUE });
    assert.deepEqual(says_(cut_(["10:00", "11:30"])), [0, "short_day", "That takes one hour, and we close at 11:30 AM that day."]);
    assert.equal(cut_(["12:00", "14:00"]).reason, "closed"); // no session starts in those hours at all
  });
  test("days says it for each day, and a time on such a day is refused with the same words", () => {
    const c = one({ hoursOn: { [TUE]: ["10:00", "12:00"] } });
    assert.deepEqual(E.days(c, { lines: [{ id: "long" }], from: TUE, count: 2 }, {}, NOW), [
      { date: TUE, open: false, left: 0, reason: "short_day", message: "That takes three hours, and we close at 12 PM that day." },
      { date: "2027-01-06", open: true, left: 21, reason: null }]);
    const refusal = E.place(c, { lines: [{ id: "long" }], slot: { start: at(TUE, "10:00") } }, {}, NOW);
    assert.deepEqual([refusal.code, refusal.reason, refusal.message], ["closed", "short_day", "That takes three hours, and we close at 12 PM that day."]);
  });
});

describe("every person, and what is taken", () => {
  const c = shop({ booking: { slotMinutes: 60 } });
  const busy = [row("ana", "2027-01-05", "10:00", "12:00"), row("ben", "2027-01-05", "10:00", "11:00")];
  const list = (more, reservations = busy) => free(c, { lines: [{ id: "cut" }], date: "2027-01-05", ...more }, reservations).slots.slice(0, 5).map((slot) => [show(slot.start).slice(11), slot.resourceId, slot.left]);
  test("each: one for every start and every person free then", () => {
    assert.deepEqual(list({ each: true }), [["11:00", "ben", 1], ["12:00", "ana", 1], ["12:00", "ben", 1], ["13:00", "ana", 1], ["13:00", "ben", 1]]);
  });
  test("all: the taken ones too, with nothing left", () => {
    assert.deepEqual(list({ all: true }).slice(0, 3), [["10:00", null, 0], ["11:00", "ben", 1], ["12:00", "ben", 2]]); // Ben has less booked that day
  });
  test("both", () => {
    assert.deepEqual(list({ each: true, all: true }).slice(0, 4), [["10:00", "ana", 0], ["10:00", "ben", 0], ["11:00", "ana", 0], ["11:00", "ben", 1]]);
  });
  test("a full day still says full, and past or too soon is never listed", () => {
    const full = ["ana", "ben"].map((id) => row(id, "2027-01-05", "10:00", "19:00"));
    const r = free(c, { lines: [{ id: "cut" }], date: "2027-01-05", all: true }, full);
    assert.deepEqual([r.reason, r.slots.length, r.slots.every((slot) => slot.left === 0)], ["full", 9, true]);
    assert.equal(times(free(c, { lines: [{ id: "cut" }], date: "2027-01-04", all: true }, [], at("2027-01-04", "12:30")))[0], "14:00");
  });
  test("a session that is full", () => {
    const s = shop({ services: [{ id: "sauna", name: "Sauna", mode: "session", minutes: 60, capacity: 2, priceCents: 1, schedule: [{ days: [2], starts: ["10:00", "12:00"] }] }] });
    const taken = [{ resource_id: "session:sauna", start_at: at("2027-01-05", "10:00"), end_at: at("2027-01-05", "11:00"), units: 2, capacity: 2 }];
    assert.deepEqual(free(s, { lines: [{ id: "sauna" }], date: "2027-01-05", all: true, each: true }, taken).slots.map((slot) => [slot.resourceId, slot.left]), [["session:sauna", 0], ["session:sauna", 2]]);
  });
  test("days counts only what is free, whatever else is asked", () => {
    const ask = (more) => E.days(c, { lines: [{ id: "cut" }], from: "2027-01-05", count: 1, ...more }, { reservations: busy }, NOW);
    assert.deepEqual(ask({ all: true, each: true }), ask({}));
  });
});

describe("at the counter", () => {
  // The console's operations set config.counter for one call.
  const c = shop({ services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 4500, only: { days: [6], from: "10:00", to: "12:00" } }] });
  const counter = { ...c, counter: true };
  const now = at("2027-01-04", "12:03");
  const take = (config, start, reservations = []) => E.place(config, { lines: [{ id: "cut" }], slot: { start, resourceId: "ana" } }, { reservations }, now);
  test("no lead time, no window, any five minutes, a year ahead", () => {
    assert.equal(take(c, at("2027-01-04", "12:05")).ok, false);
    assert.equal(take(counter, at("2027-01-04", "12:05")).ok, true);
    assert.equal(take(counter, at("2027-01-04", "12:00")).ok, true); // it has just begun
    assert.equal(take(counter, at("2027-01-04", "11:55")).code, "too_soon");
    const lastMoment = E.place(counter, { lines: [{ id: "cut" }], slot: { start: at("2027-01-04", "12:00") } }, {}, at("2027-01-04", "12:05") - 1);
    assert.equal(lastMoment.ok, true);
    assert.equal(take(counter, at("2027-10-04", "12:00")).ok, true);
    assert.equal(take(counter, at("2028-02-04", "12:00")).code, "too_far");
  });
  test("closed is closed and taken is taken", () => {
    assert.equal(take(counter, at("2027-01-04", "21:00")).code, "closed");
    assert.equal(take(counter, at("2027-01-04", "13:00"), [row("ana", "2027-01-04", "13:30", "14:00")]).code, "slot_taken");
  });
  test("a shop file can not switch it on, and the page never sees it", () => {
    assert.ok(!("counter" in shop({ counter: true })));
    assert.ok(!("counter" in E.publicConfig(counter)));
  });
});

describe("more small things", () => {
  test("hints for sample activity are checked and stay private", () => {
    assert.deepEqual(shop({ seed: { busy: 0.65, clients: 50 } }).seed, { busy: 0.65, clients: 50 });
    assert.deepEqual(shop().seed, {});
    says({ seed: { busy: 65 } }, "seed.busy must be a share from 0 to 1");
    says({ seed: { waits: -1 } }, "seed.waits must be a whole number");
  });
  test("days off reach the page, so that it shows the same free times as the server", () => {
    const c = shop({ resources: [{ id: "ana", name: "Ana", off: ["2027-01-05"] }] });
    const query = { lines: [{ id: "cut" }], date: "2027-01-05" };
    assert.deepEqual(free(E.publicConfig(c), query), free(c, query));
    assert.equal(free(c, query).reason, "closed");
  });
  test("the public shop gives the same answers with everything switched on", () => {
    const c = shop({
      policy: { ...HOLD, graceMinutes: 20, releaseOn: "arrived" }, order: { perAheadMinutes: 2 }, hours: { 2: ["10:00", "19:00"] },
      services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 4500, dates: { until: "2027-01-20" }, only: { days: [0, 2], from: "06:00", to: "09:00", outside: true } }]
    });
    const page = E.publicConfig(c);
    const query = { lines: [{ id: "cut" }], from: "2027-01-04", count: 21 };
    assert.deepEqual(E.days(page, query, {}, NOW), E.days(c, query, {}, NOW));
    assert.equal(E.days(c, query, {}, NOW).filter((d) => d.open).length, 5);
    assert.deepEqual(quote(page, book({ slot: { start: THU } })), quote(c, book({ slot: { start: THU } })));
    assert.deepEqual(E.normalize(c), c);
    assert.deepEqual(E.publicConfig(E.normalize(page)), page);
  });
  test("every alert code the payments use has words", () => {
    const c = shop();
    for (const what of ["overpaid", "refund_failed", "link_stopped", "hold_lapsed", "hold_stuck", "charge_unknown", "fee_undecided", "give_back_cash", "dispute", "plan_failed", "hold_failed", "balance_failed", "order", "order_cancel"]) {
      const m = E.message("owner_alert", { what, cents: 500 }, c);
      assert.ok(!m.text.includes("_") && !m.subject.includes("Something needs a look"), m.subject);
    }
    assert.equal(E.message("owner_alert", { what: "some_new_code" }, c).subject, "Test Shop: Something needs a look");
    assert.equal(E.message("owner_alert", { what: "constructor" }, c).subject, "Test Shop: Something needs a look");
  });
});

test("a length of time reads in hours up to 47 and in days from 48 on", () => {
  const words = [[1, "1 hour"], [24, "24 hours"], [47, "47 hours"], [48, "2 days"], [60, "2 days and 12 hours"], [73, "3 days and 1 hour"], [336, "14 days"]];
  for (const [cancelHours, text] of words) {
    const c = shop({ policy: { ...DEPOSIT, cancelHours } });
    assert.ok(good(c, book()).policy.sentences.cancel.startsWith("Free to cancel up to " + text + " before your visit."), text);
    const late = good(c, book({ slot: { start: NOW + 30 * MIN } })).policy.sentences.cancel;
    assert.ok(late.startsWith("Your visit is less than " + text + " away, so it is too late"), late);
  }
});

test("eighty, eleven and eighteen dollars take an", () => {
  const words = [[800, "an $8"], [1100, "an $11"], [1800, "an $18"], [8000, "an $80"], [8550, "an $85.50"], [80000, "an $800"], [1000, "a $10"], [11000, "a $110"], [180000, "a $1,800"], [1100000, "an $11,000"]];
  for (const [cents, text] of words) {
    const c = shop({ policy: { ...CARD, lateFee: { cents }, noShow: { cents } }, services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 2000000 }] });
    const q = good(c, book());
    assert.ok(q.policy.sentences.cancel.includes("After that " + text + " late fee"), q.policy.sentences.cancel);
  }
});

test("the article follows the number wherever an amount is named", () => {
  const wrong = /\ba \$(8|1[18](?![\d]))|\ban \$(?!8|1[18](?!\d))/i;
  assert.ok(wrong.test("A $85 late fee") && wrong.test("a $11,000 hold") && wrong.test("an $180 fee") && !wrong.test("An $8,000 fee") && !wrong.test("a $118 fee"));
  const amounts = [800, 899, 1000, 1100, 1150, 1700, 1800, 1900, 7900, 8000, 8900, 9000, 10800, 11000, 18000, 79900, 80000, 89900, 90000, 180000, 800000, 1100000, 1800000, 8000000];
  const said = [];
  for (const cents of amounts) {
    const many = { services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: cents * 2 }] };
    const fees = { lateFee: { cents }, noShow: { cents } };
    for (const policy of [DEPOSIT, { ...CARD, ...fees }, { ...PREPAY, ...fees }, { ...HOLD, holdCents: cents }, { ...DEPOSIT, lateFee: { cents: cents * 2 }, noShow: { cents: cents * 2 } }]) {
      const c = shop({ ...many, policy });
      const b = booked(c, book({ slot: { start: THU } }));
      const rows = policy.type === "deposit" ? [paid("deposit", cents)] : policy.type === "prepay" ? [paid("prepay", cents * 2)] : policy.type === "hold" ? [held(cents)] : [];
      said.push(...Object.values(b.quote.policy.sentences), E.cancelOutcome(b, rows, THU, c).sentence, E.noShowOutcome(b, rows, c).sentence);
      for (const name of E.templates) {
        const m = E.message(name, { cents, when: THU, reason: "fee_no_show", about: "visit", outcome: E.cancelOutcome(b, rows, THU, c).sentence, policy: b.quote.policy, money: [{ label: "Paid", cents }], from: "Sam", to: "Rosa", what: "cancel" }, c);
        said.push(m.subject, m.text, m.sms);
      }
    }
  }
  assert.ok(said.some((text) => /\bAn \$85?/.test(text)) && said.some((text) => /\bA \$10 /.test(text)));
  for (const text of said) assert.ok(!wrong.test(text), text);
});

test("minutes read as hours and days when there are many", () => {
  const words = [[1, "1 minute"], [90, "90 minutes"], [119, "119 minutes"], [120, "2 hours"], [150, "2 hours and 30 minutes"], [1440, "24 hours"], [2880, "2 days"]];
  for (const [graceMinutes, text] of words) {
    assert.ok(good(shop({ policy: { ...DEPOSIT, graceMinutes } }), book()).policy.sentences.cancel.includes("always for " + text + " after booking"), text);
    assert.ok(E.message("booking_late", { minutes: graceMinutes }, shop()).text.includes("about " + text + " late"), text);
  }
});

test("a question can not have a name the server refuses", () => {
  const cut = (question) => ({ services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 4500, questions: [question] }] });
  for (const id of ["card", "number", "cvc", "cvv", "exp", "expiry", "cardnumber"]) {
    says(cut({ id, label: "Which one?" }), "services[0].questions[0].id can not be card, number");
    says({ forms: [{ id: "f", name: "F", fields: [{ id, label: "Which one?" }] }] }, "forms[0].fields[0].id can not be");
    says({ visitFields: [{ id: "ok", label: "Fine" }, { id, label: "Which one?" }] }, "visitFields[1].id can not be");
    says(cut({ id: "map", label: "Where?", type: "map", parts: [{ id, name: "Here" }], marks: [{ id: "x", name: "X" }] }), "questions[0].parts[0].id can not be");
  }
  says(cut({ id: "card-number", label: "Which one?" }), "services[0].questions[0].id can not be"); // the server reads it as cardnumber
  const drawn = (part, mark) => cut({ id: "where", label: "Where?", type: "map", figure: { views: [{ id: "front", name: "Front", parts: [{ id: part, name: "Neck", d: "M0 0" }] }], marks: [{ id: mark, name: "Sore" }] } });
  shop(drawn("neck", "sore"));
  says(drawn("cvc", "sore"), "services[0].questions[0].figure.views[0].parts[0].id can not be");
  says(drawn("neck", "exp"), "services[0].questions[0].figure.marks[0].id can not be");
  shop(cut({ id: "plate-number", label: "Plate" }));
});

test("the drawing of a map question reaches the page, a note next to it does not", () => {
  const figure = { views: [{ id: "front", name: "Front", viewBox: "0 0 10 10", outline: "M0 0", parts: [{ id: "neck", name: "Neck", d: "M1 1", note: "x" }], note: "x" }], marks: [{ id: "sore", name: "Sore", fill: "#f00", rings: 2 }], note: "x" };
  const c = shop({ services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 4500, questions: [{ id: "where", label: "Where?", type: "map", parts: [{ id: "neck", name: "Neck" }], marks: [{ id: "sore", name: "Sore" }], figure }] }] });
  assert.deepEqual(c.services[0].questions[0].figure, figure);
  const open = E.publicConfig(c);
  assert.deepEqual(open.services[0].questions[0].figure, { views: [{ id: "front", name: "Front", viewBox: "0 0 10 10", outline: "M0 0", parts: [{ id: "neck", name: "Neck", d: "M1 1" }] }], marks: [{ id: "sore", name: "Sore", fill: "#f00", rings: 2 }] });
  assert.deepEqual(E.publicConfig(E.normalize(open)), open);
});

test("a shop that has not said yes to its prices stays a preview", () => {
  assert.deepEqual(shop().confirm, {});
  const real = (over) => ({ demo: false, preview: true, confirm: { prices: false, hours: true }, ...over });
  assert.deepEqual(shop(real()).confirm, { prices: false, hours: true });
  says(real({ preview: false }), "confirm.prices must be true before preview can be false");
  assert.equal(shop(real({ preview: false, confirm: { prices: true, hours: true } })).preview, false);
  says(real({ confirm: { prices: "no" } }), "confirm.prices must be true or false");
  assert.ok(!("confirm" in E.publicConfig(shop(real()))));
});
