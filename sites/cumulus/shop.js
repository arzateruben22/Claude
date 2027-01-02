/* Cumulus: every fact on the site, once. A made-up car wash, so the prices, hours, address and phone are samples.
   Money is in cents, times of day are "HH:MM" in the shop's zone. An id never changes once something was booked with it.
   The shape is described in sites/core/API.md, section 4. The fields under `site` are read by this site only. */
window.SHOP = {
  id: "cumulus", name: "Cumulus", trade: "carcare",
  demo: true, preview: false,
  tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
  phone: "+17145550162", phoneLabel: "(714) 555-0162", email: "hello@cumulus.example",
  address: { line1: "418 Alder Lane", line2: "", city: "Costa Mesa", region: "CA", postal: "92627" },
  mapsUrl: null, privacyUrl: null, reviewUrl: null, texts: false,
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },

  hours: { 0: ["09:00", "17:00"], 1: null, 2: ["08:00", "18:00"], 3: ["08:00", "18:00"], 4: ["08:00", "18:00"], 5: ["08:00", "18:00"], 6: ["08:00", "18:00"] },
  closed: ["2026-12-25", "2027-01-01"],

  resources: [
    { id: "bay-1", kind: "bay", name: "Bay 1" },
    { id: "bay-2", kind: "bay", name: "Bay 2" },
    { id: "bay-3", kind: "bay", name: "Bay 3" }
  ],
  variants: [
    { id: "size", name: "Your car", choices: [
      { id: "coupe", name: "Coupe", addCents: 0, addMinutes: 0 },
      { id: "sedan", name: "Sedan", addCents: 0, addMinutes: 0 },
      { id: "suv", name: "SUV", addCents: 2000, addMinutes: 15 },
      { id: "truck", name: "Truck", addCents: 3000, addMinutes: 15 }
    ] }
  ],
  services: [
    { id: "outside", name: "Outside", minutes: 45, priceCents: 7000, resourceKind: "bay", variants: ["size"], vehicle: true,
      desc: "Foam, hands and two buckets. No brushes.",
      includes: ["Body washed by hand", "Wheels, tires and arches", "Door jambs and fuel flap", "Warm air, then a clean towel"] },
    { id: "inside-out", name: "Inside and out", minutes: 105, priceCents: 15000, resourceKind: "bay", variants: ["size"], vehicle: true,
      desc: "Everything outside, then every seat, mat and window inside.",
      includes: ["Everything in Outside", "Seats, carpet and trunk vacuumed", "Leather cleaned and fed", "Windows and screens"] },
    { id: "coat", name: "The coat", minutes: 180, priceCents: 32000, resourceKind: "bay", variants: ["size"], vehicle: true,
      desc: "Inside and out, then a ceramic coat wiped on by hand. Rain rolls off for about six months.",
      includes: ["Everything in Inside and out", "Paint cleaned with clay", "Ceramic coat on paint, glass and wheels", "An hour to dry under the lamps"] }
  ],
  options: [],
  tax: { percent: 0, on: [] },
  tips: { percents: [10, 15, 20] },
  booking: { slotMinutes: 30, leadMinutes: 60, horizonDays: 30, holdMinutes: 10, moves: 2, contact: "email" },
  policy: { type: "card", cancelHours: 12, lateFee: { cents: 3500 }, noShow: { cents: 3500 } },

  preferences: [{ id: "no-scent", label: "No scent inside" }],
  alerts: { email: null, on: ["booking", "cancel"] },
  seed: { busy: 0.55, clients: 40, waits: 1, words: ["Sand from the beach in the back, sorry.", "Same as last time, please.", "There is a child seat in the back.", "Bird on the hood, been there two days.", "I’ll wait inside with my laptop.", "Please leave the mirrors where they are."],
    notes: { visit: ["Two rounds on the wheels.", "Left the child seat where it was.", "Tar on the sills, took it off.", "Small chip on the hood, told them."], client: ["Likes the early bay.", "Keeps the keys in the cup holder."], tags: ["Mornings", "Black paint"], extra: null, reason: "Change of plans" } },
  console: { accent: "#15456f", ink: "#0c2033", ground: "#eef5fb", mark: null },
  demoPin: "2468",
  live: null,

  site: {
    /* Paint: what the drawing mixes (linear light), and what a button wears. */
    paints: [
      { id: "oxblood", name: "Oxblood", mix: [0.125, 0.0028, 0.0055], css: "#5c1018" },
      { id: "black", name: "Black", mix: [0.0035, 0.0036, 0.004], css: "#15181c" },
      { id: "silver", name: "Silver", mix: [0.34, 0.355, 0.37], css: "#59636d" },
      { id: "white", name: "White", mix: [0.80, 0.81, 0.81], css: "#3f5870" },
      { id: "blue", name: "Blue", mix: [0.004, 0.024, 0.145], css: "#12366f" },
      { id: "green", name: "Green", mix: [0.006, 0.062, 0.030], css: "#124332" },
      { id: "amber", name: "Amber", mix: [0.62, 0.150, 0.004], css: "#8a4406" }
    ]
  }
};
