/* Every fact about the shop, once. The page, the prices and the bookings all read this file.
   Everything here is sample: the shop is made up. The fields are explained in ../core/API.md, section 4. */
window.SHOP = {
  id: "work-order", name: "Hilltop Detail Shop", trade: "carcare",
  demo: true, preview: false,
  tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
  phone: "+15625550142", phoneLabel: "(562) 555-0142", email: "hello@hilltopdetail.example",
  address: { line1: "2460 Gantry Street, Unit B", line2: "", city: "Signal Hill", region: "CA", postal: "90755" },
  mapsUrl: null, privacyUrl: null, reviewUrl: null,
  texts: false,
  links: { manage: "account.html", account: "account.html", order: "", gift: "account.html", pass: "", pay: "account.html" },

  hours: { 0: null, 1: ["08:00","18:00"], 2: ["08:00","18:00"], 3: ["08:00","18:00"], 4: ["08:00","18:00"], 5: ["08:00","18:00"], 6: ["08:00","18:00"] },
  closed: ["2026-12-25", "2027-01-01"],
  hoursOn: { "2026-12-24": ["08:00","13:00"] },

  // A bay's working day ends half an hour before the counter closes.
  resources: [
    { id: "bay-1", kind: "bay", name: "Bay 1", hours: { 0: null, 1: ["08:00","17:30"], 2: ["08:00","17:30"], 3: ["08:00","17:30"], 4: ["08:00","17:30"], 5: ["08:00","17:30"], 6: ["08:00","17:30"] } },
    { id: "bay-2", kind: "bay", name: "Bay 2", hours: { 0: null, 1: ["08:00","17:30"], 2: ["08:00","17:30"], 3: ["08:00","17:30"], 4: ["08:00","17:30"], 5: ["08:00","17:30"], 6: ["08:00","17:30"] } }
  ],

  variants: [
    { id: "size", name: "What do you drive?", choices: [
      { id: "car", name: "Car", desc: "sedan, coupe, hatch", addCents: 0, addMinutes: 0 },
      { id: "suv", name: "Small SUV", desc: "crossover, small truck", addCents: 3000, addMinutes: 30 },
      { id: "large", name: "Large", desc: "3-row, truck, minivan", addCents: 7000, addMinutes: 60 },
      { id: "oversize", name: "Oversize", desc: "lifted, dually, tall van", addCents: 11000, addMinutes: 90 }
    ] },
    { id: "inside", name: "What shape is the inside in?", choices: [
      { id: "kept", name: "Kept up", desc: "vacuumed now and then, no stains", addCents: 0, addMinutes: 0 },
      { id: "lived", name: "Lived in", desc: "crumbs, a few stains, a long commute", addCents: 3500, addMinutes: 30 },
      { id: "rough", name: "Rough", desc: "pet hair, sand, spills or smoke", addCents: 8500, addMinutes: 75 }
    ] }
  ],

  services: [
    { id: "wash-vac", name: "Wash & Vacuum", group: "Details", mode: "appointment", resourceKind: "bay",
      desc: "Hand wash, wheels, vacuum, windows.",
      includes: ["Hand wash with two buckets", "Wheels, tires and wheel wells", "Towel dry, door jambs wiped", "Vacuum of seats, carpet and trunk", "Windows inside and out"],
      minutes: 45, priceCents: 4500, buffer: { before: 0, after: 30 }, vehicle: true,
      variants: ["size"], variantAdds: { suv: { addCents: 1000, addMinutes: 5 }, large: { addCents: 2000, addMinutes: 15 }, oversize: { addCents: 3500, addMinutes: 30 } },
      options: ["engine", "headlights", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats cleaned", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }] },
    { id: "interior", name: "Interior Detail", group: "Details", mode: "appointment", resourceKind: "bay",
      desc: "Every surface, seats and carpet shampooed.",
      includes: ["Mats out and cleaned on their own", "Vacuum, including under the seats", "Carpet and cloth seats shampooed and extracted, or leather cleaned and conditioned", "Dash, console, vents and cup holders steamed and wiped", "Door panels and jambs", "Headliner spot-cleaned", "Glass inside"],
      minutes: 150, priceCents: 18500, buffer: { before: 0, after: 30 }, vehicle: true,
      variants: ["size", "inside"],
      options: ["engine", "headlights", "odor", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats cleaned", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }] },
    { id: "exterior", name: "Exterior Detail", group: "Details", mode: "appointment", resourceKind: "bay",
      desc: "Hand wash, clay bar, wax. Lasts three months.",
      includes: ["Hand wash", "Iron remover and clay bar until the paint feels smooth", "Wax applied by machine, lasts about three months", "Wheels cleaned as far into the barrel as we can reach", "Tires and plastic trim dressed", "Glass outside"],
      minutes: 120, priceCents: 16500, buffer: { before: 0, after: 30 }, vehicle: true,
      variants: ["size"],
      options: ["engine", "headlights", "ceramic-spray", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats cleaned", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }] },
    { id: "full", name: "Full Detail", group: "Details", mode: "appointment", resourceKind: "bay",
      desc: "Interior and Exterior, one visit. Saves $35 or more.",
      includes: ["Everything in Interior Detail", "Everything in Exterior Detail", "One visit, one day"],
      minutes: 270, priceCents: 31500, buffer: { before: 0, after: 30 }, vehicle: true,
      variants: ["size", "inside"], variantAdds: { suv: { addCents: 5000, addMinutes: 30 }, large: { addCents: 12000, addMinutes: 90 }, oversize: { addCents: 18000, addMinutes: 150 } },
      options: ["engine", "headlights", "odor", "ceramic-spray", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats cleaned", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }] },
    { id: "polish", name: "Polish & Seal", group: "Details", mode: "appointment", resourceKind: "bay",
      desc: "Wax hides light swirls for a while. This removes them.",
      includes: ["Everything in Exterior Detail except the wax", "One pass of machine polish on every painted panel", "Takes out light swirl marks and haze, not deep scratches", "Sealant that lasts about six months"],
      minutes: 300, priceCents: 39500, buffer: { before: 0, after: 30 }, vehicle: true, againDays: 182,
      variants: ["size"], variantAdds: { suv: { addCents: 6000, addMinutes: 60 }, large: { addCents: 13000, addMinutes: 120 }, oversize: { addCents: 20000, addMinutes: 180 } },
      options: ["engine", "headlights", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats cleaned", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }] }
  ],

  options: [
    { id: "engine", name: "Engine bay clean", priceCents: 5500, minutes: 30 },
    { id: "headlights", name: "Headlight restoration, pair", priceCents: 8500, minutes: 45 },
    { id: "odor", name: "Ozone odor treatment", priceCents: 6500, minutes: 60, desc: "Goes with an Interior or a Full Detail." },
    { id: "ceramic-spray", name: "Six-month ceramic spray", priceCents: 7500, minutes: 30, desc: "Goes over an Exterior or a Full Detail." },
    { id: "seat-1", name: "One child seat cleaned", priceCents: 2000, minutes: 15 },
    { id: "seat-2", name: "Two child seats cleaned", priceCents: 4000, minutes: 30 },
    { id: "seat-3", name: "Three child seats cleaned", priceCents: 6000, minutes: 45 }
  ],

  tax: { percent: 0, on: [] },
  tips: { percents: [10, 15, 20] },
  booking: { slotMinutes: 30, leadMinutes: 840, horizonDays: 42, holdMinutes: 10, moveHours: 24, moves: 2, contact: "email", maxUpcoming: 4 },

  policy: {
    type: "deposit", depositCents: 5000, cancelHours: 24, graceMinutes: 15, lateFee: "deposit", noShow: "deposit",
    under: { cents: 15000, type: "card", lateFee: { cents: 2500 }, noShow: { cents: 2500 } }
  },

  gift: { amountsCents: [5000, 10000, 15000, 31500], minCents: 2500, maxCents: 60000, services: [], designs: [{ id: "plain", name: "Plain" }], expiresDays: null },
  codes: [{ code: "FIRSTDETAIL", cents: 2000, on: "booking", minCents: 15000, until: null, once: true }],

  visitFields: [
    { id: "marks", label: "Marks on the car at drop-off", type: "long", toClient: true },
    { id: "inside-found", label: "Inside, as found", type: "text", toClient: true },
    { id: "used", label: "What we used", type: "text", toClient: false },
    { id: "next", label: "Worth doing next time", type: "text", toClient: true }
  ],
  alerts: { email: null, on: ["booking", "cancel"] },
  // The sample customers: what they type (words) and what the shop wrote on the work order (answers, by field and service). Only the demo reads it.
  seed: {
    words: ["Child seat stays in, please.", "I’ll wait next door, call when it’s done.", "Milk went over the back seat last week. Sorry.", "Selling it next week, so make it shine.", "The dog sheds. A lot.", "I need it back by four, school run.", "Please leave the mirror and the seat where they are.", "There’s sand from three beaches in there."],
    answers: {
      marks: ["Scuff on the rear bumper, left corner. Curb rash on the right front wheel.", "Door ding on the right rear door, no paint missing.", "Stone chips along the front edge of the hood.", "No marks, apart from the front plate holder being loose."],
      "inside-found": { exterior: [], polish: [], "wash-vac": ["Crumbs, a few receipts", "Kept up", "Sand in the front mats"], "*": ["Coffee on the driver’s seat, two spots", "Dog hair in the trunk and the back seat", "Dusty vents, crumbs between the seats", "Crayon on the left rear door"] },
      used: { "wash-vac": ["Neutral soap, two buckets"], interior: ["Steam on the vents, carpet shampoo", "Leather cleaner and conditioner"], exterior: ["Iron remover, clay, wax"], full: ["Clay, wax, carpet shampoo", "Clay, wax, leather conditioner"], polish: ["Clay, foam pad and finishing polish, sealant"] },
      next: { "wash-vac": ["Exterior Detail, the wax is gone", "Same again in a month"], interior: ["Only a vacuum for the next two months"], exterior: ["Polish & Seal, for the swirls on the hood", "New wax in three months"], full: ["Wash & Vacuum in a month"], polish: ["Wash by hand, no tunnels"] }
    }
  },
  console: { accent: "#18233D", ink: "#18233D", ground: "#FFFDF2", mark: null },
  demoPin: "2468",
  live: null,

  // Read by this page only, straight from window.SHOP.site. The core does not use it.
  site: {
    interiorServices: ["interior", "full"],
    marginMinutes: 30,
    dayMinutes: 570,
    photos: [],
    neighborhood: "Signal Hill"
  }
};
