/* Rounds Bathhouse. The business is made up, and so is every fact below.

   Names, prices, times, hours and terms live here and nowhere else. index.html repeats them for people without
   JavaScript; node sites/core/tools/check-static.mjs sites/hot-cold fails when the two drift apart.
   What each field means: ../core/API.md, section 4. Prices are cents. */
window.SHOP = {
  id: "hot-cold",
  name: "Rounds Bathhouse",
  trade: "spa",
  demo: true,
  preview: false,
  tz: "America/Los_Angeles",
  currency: "USD",
  locale: "en-US",
  phone: "+15625550142",
  phoneLabel: "(562) 555-0142",
  email: null,
  address: { line1: "418 Alder Street", city: "Long Beach", region: "CA", postal: "90802" },
  mapsUrl: "https://www.google.com/maps/dir/?api=1&destination=418+Alder+Street+Long+Beach+CA+90802",
  texts: false,
  links: { manage: "account.html", account: "account.html", pay: "account.html" },

  // The doors open 15 minutes before the first session and close when the last one ends.
  hours: {
    0: ["07:15", "20:45"], 1: ["05:45", "22:15"], 2: ["05:45", "22:15"], 3: ["05:45", "22:15"],
    4: ["05:45", "22:15"], 5: ["05:45", "22:15"], 6: ["07:15", "20:45"]
  },
  closed: ["2026-12-25"],

  services: [ {
    id: "session",
    name: "One session",
    group: "Sessions",
    desc: "75 minutes of sauna and cold plunge.",
    mode: "session",
    minutes: 75,
    capacity: 12,
    priceCents: 4200,
    options: ["robe"],
    forms: ["house-rules"],
    qty: { min: 1, max: 4, step: 1, label: "places" },
    schedule: [
      { days: [1, 2, 3, 4, 5], starts: ["06:00", "12:00"], label: "Quiet", priceCents: 3400 },
      { days: [1, 2, 3, 4, 5], starts: ["07:30", "09:00", "10:30", "13:30", "15:00"], label: "Open", priceCents: 3400 },
      { days: [1, 2, 3, 4, 5], starts: ["16:30", "18:00", "19:30"], label: "Open", priceCents: 4200 },
      { days: [1, 2, 3, 4, 5], starts: ["21:00"], label: "Quiet", priceCents: 4200 },
      { days: [0, 6], starts: ["07:30"], label: "Quiet", priceCents: 4200 },
      { days: [0, 6], starts: ["09:00", "10:30", "12:00", "13:30", "15:00", "16:30", "18:00", "19:30"], label: "Open", priceCents: 4200 }
    ]
  } ],

  options: [ { id: "robe", name: "Robe", priceCents: 600, minutes: 0, desc: "One each.", flat: false } ],
  packs: [ { id: "five", name: "Five sessions", priceCents: 17500, serviceId: "session", count: 5, expiresDays: 365 } ],
  plans: [ { id: "monthly", name: "Monthly", priceCents: 14900, interval: "month", serviceId: "session", perPeriod: null, perDay: 1, includes: ["One session a day, any time"] } ],
  codes: [ { code: "LOCALS10", percent: 10, on: "booking", minCents: 0, until: null, once: true } ],

  booking: { slotMinutes: 15, leadMinutes: 0, horizonDays: 30, holdMinutes: 10, moveHours: 4, moves: 3, contact: "email", maxUpcoming: 6 },

  // Paid in full when booked. Free to cancel until 4 hours before, and always for 10 minutes after booking.
  policy: { type: "prepay", cancelHours: 4, graceMinutes: 10, lateFee: null, noShow: null, withCredit: { lateFee: null, noShow: null } },

  forms: [ {
    id: "house-rules", name: "Before your first session", version: 1, sign: true,
    fields: [
      { id: "adult", label: "I'm 18 or over, or 16 to 17 and coming with a parent on this booking.", type: "check", required: true },
      { id: "health", label: "If I'm pregnant or have a heart condition, I've asked my doctor.", type: "check", required: true }
    ]
  } ],

  // How full the sample week is. One share for each start of the day, from the first to the last.
  seed: {
    busy: 0.5, clients: 50, gifts: 0, waits: 2,
    // What sample clients type with a booking.
    words: ["First time in a sauna. Will somebody show me how it goes?", "We are two, we would like to sit together.", "Coming straight from a run.", "Is there a towel for me, or do I bring one?",
      "Getting over a cold, so no plunge for me this time.", "It’s his birthday. He doesn’t know yet.", "I might be ten minutes late, the train.", "Can I leave a bike inside?"],
    load: {
      session: {
        weekday: [0.10, 0.30, 0.35, 0.25, 0.55, 0.35, 0.45, 0.70, 1.00, 0.90, 0.35],
        weekend: [0.50, 0.75, 0.90, 0.80, 0.60, 0.55, 0.65, 0.70, 0.45]
      }
    }
  },

  console: { accent: "#0F222D", ink: "#0F222D", ground: "#F6FBFA", mark: null },
  demoPin: "2468",
  live: null,

  // Only this site reads what follows.
  round: { hot: 15, cold: 2, rest: 8, times: 3 },
  temps: { sauna: 190, plunge: 45 },
  arriveMinutes: 10,        // come this long before the start
  doorsCloseMinutes: 15,    // nobody is let in after this

  // Photos of the real rooms, once there are some: { src, width, height, alt, place: "rooms" or "find" }.
  // While the list is empty the page shows no photo and no gap. The shots to take are in README.md.
  photos: []
};
