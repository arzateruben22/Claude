/* Every fact about the studio, once. Halide Paint Studio is made up: the prices, hours, address and record below are samples.
   Prices are whole cents. An id never changes once it is used. The fields under `site` are read by app.js only. */
window.SHOP = {
  id: "paint-code", name: "Halide Paint Studio", trade: "carcare",
  demo: true, preview: false,
  tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
  phone: "+19495550118", phoneLabel: "(949) 555-0118", email: "studio@example.com",
  address: { line1: "1785 Tolliver Avenue", line2: "Unit 9", city: "Costa Mesa", region: "CA", postal: "92627" },
  mapsUrl: null, privacyUrl: null, reviewUrl: null,
  texts: false,
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },

  hours: { 0: null, 1: ["08:30","17:30"], 2: ["08:30","17:30"], 3: ["08:30","17:30"], 4: ["08:30","17:30"], 5: ["08:30","17:30"], 6: ["09:00","13:00"] },
  closed: ["2026-12-25", "2027-01-01"],

  resources: [
    { id: "bay-a", kind: "bay", name: "Bay A", hours: { 0: null, 1: ["08:30","17:30"], 2: ["08:30","17:30"], 3: ["08:30","17:30"], 4: ["08:30","17:30"], 5: ["08:30","17:30"], 6: null } },
    { id: "bay-b", kind: "bay", name: "Bay B", hours: { 0: null, 1: ["08:30","17:30"], 2: ["08:30","17:30"], 3: ["08:30","17:30"], 4: ["08:30","17:30"], 5: ["08:30","17:30"], 6: null } },
    { id: "front", kind: "staff", name: "Front of the studio", services: ["inspect", "maint-wash", "annual"] }
  ],

  variants: [
    { id: "size", name: "Size", choices: [
      { id: "car", name: "Car", desc: "coupe, sedan, hatchback", addCents: 0, addMinutes: 0 },
      { id: "suv", name: "SUV or truck", desc: "crossover, two-row SUV, small truck", addCents: 10000, addMinutes: 0 },
      { id: "large", name: "Large", desc: "3-row SUV, full-size truck, van", addCents: 20000, addMinutes: 0 }
    ] }
  ],

  services: [
    { id: "one-step", name: "One-step polish", group: "Correction", mode: "days", resourceKind: "bay",
      desc: "Wash, clay and one pass with a finishing polish. Clears light marks.",
      includes: ["Hand wash, iron remover, clay", "Every panel measured", "A test spot you see first", "One polishing pass", "Six-month sealant, unless you add a coating"],
      priceCents: 65000, from: true, days: 1, dropOff: "08:30", pickUp: "16:30", vehicle: true, againDays: 365,
      variants: ["size"],
      options: ["coat-3", "coat-7", "wheels", "glass", "trim", "inside"],
      groups: [{ id: "protect", name: "Then protect it", min: 0, max: 1, options: ["coat-3", "coat-7"] }] },
    { id: "two-step", name: "Two-step correction", group: "Correction", mode: "days", resourceKind: "bay",
      desc: "Wash, clay, a compound that takes out the marks, then a polish that clears the haze.",
      includes: ["Hand wash, iron remover, clay", "Every panel measured", "A test spot you see first", "Compound, then polish", "Six-month sealant, unless you add a coating"],
      priceCents: 110000, from: true, days: 2, dropOff: "08:30", pickUp: "16:30", vehicle: true, againDays: 365,
      variants: ["size"], variantAdds: { suv: { addCents: 15000 }, large: { addCents: 30000 } },
      options: ["coat-3", "coat-7", "wheels", "glass", "trim", "inside"],
      groups: [{ id: "protect", name: "Then protect it", min: 0, max: 1, options: ["coat-3", "coat-7"] }] },
    { id: "prep", name: "Prep polish for new paint", group: "Correction", mode: "days", resourceKind: "bay",
      desc: "A light polish before a coating. Only sold with one.",
      includes: ["Hand wash, iron remover, clay", "Every panel measured", "One light polishing pass"],
      priceCents: 30000, from: true, days: 1, dropOff: "08:30", pickUp: "16:30", vehicle: true, againDays: 365,
      variants: ["size"], variantAdds: { suv: { addCents: 5000 }, large: { addCents: 10000 } },
      options: ["coat-3", "coat-7", "wheels", "glass", "trim", "inside"],
      groups: [{ id: "protect", name: "Then protect it", min: 1, max: 1, options: ["coat-3", "coat-7"] }] },

    { id: "inspect", name: "Free inspection", group: "Visits", mode: "appointment", resourceKind: "staff",
      desc: "We measure the paint, look at it under the lamp and tell you what it needs. 20 minutes.",
      minutes: 20, priceCents: 0, vehicle: true, policy: { type: "none" } },
    { id: "maint-wash", name: "Maintenance wash", group: "Visits", mode: "appointment", resourceKind: "staff",
      desc: "A hand wash for coated cars, with a coating-safe soap and a clean mitt for every panel.",
      minutes: 90, priceCents: 9500, vehicle: true,
      variants: ["size"], variantAdds: { suv: { addCents: 2000 }, large: { addCents: 4000 } },
      only: { days: [1, 2, 3, 4, 5], from: "09:00", to: "17:00" },
      policy: { type: "card", cancelHours: 24, lateFee: { cents: 4000 }, noShow: { cents: 4000 } } },
    { id: "annual", name: "Annual check and top coat", group: "Visits", mode: "appointment", resourceKind: "staff",
      desc: "Wash, clay, every panel measured again, and a fresh top coat.",
      minutes: 120, priceCents: 19500, vehicle: true, againDays: 365,
      variants: ["size"], variantAdds: { suv: { addCents: 3000 }, large: { addCents: 6000 } },
      only: { days: [1, 2, 3, 4, 5], from: "09:00", to: "17:00" },
      policy: { type: "card", cancelHours: 24, lateFee: { cents: 4000 }, noShow: { cents: 4000 } } }
  ],

  // A coating is one price whatever the size. The size is already in the polish.
  options: [
    { id: "coat-3", name: "Ceramic coating, rated 3 years", priceCents: 70000, minutes: 0, addDays: 1, desc: "Rated by its maker." },
    { id: "coat-7", name: "Ceramic coating, rated 7 years", priceCents: 120000, minutes: 0, addDays: 1, desc: "Two layers. Rated by its maker." },
    { id: "wheels", name: "Wheel faces coated", priceCents: 15000, minutes: 0 },
    { id: "glass", name: "All glass coated", priceCents: 15000, minutes: 0 },
    { id: "trim", name: "Outside plastic trim coated", priceCents: 12000, minutes: 0 },
    { id: "inside", name: "Leather and fabric coated", priceCents: 25000, minutes: 0 }
  ],

  tax: { percent: 0, on: [] },
  tips: { percents: [] },
  booking: { slotMinutes: 30, leadMinutes: 840, horizonDays: 84, holdMinutes: 10, moveHours: 72, moves: 1, contact: "email", maxUpcoming: 3 },

  policy: { type: "hold", holdCents: 30000, holdLeadHours: 72, cancelHours: 72, graceMinutes: 15, lateFee: "hold", noShow: "hold" },

  visitFields: [
    { id: "um-hood", label: "Hood, µm", type: "number", toClient: true },
    { id: "um-roof", label: "Roof, µm", type: "number", toClient: true },
    { id: "um-trunk", label: "Trunk, µm", type: "number", toClient: true },
    { id: "um-fender-l", label: "Left front fender, µm", type: "number", toClient: true },
    { id: "um-fender-r", label: "Right front fender, µm", type: "number", toClient: true },
    { id: "um-door-fl", label: "Left front door, µm", type: "number", toClient: true },
    { id: "um-door-fr", label: "Right front door, µm", type: "number", toClient: true },
    { id: "um-door-rl", label: "Left rear door, µm", type: "number", toClient: true },
    { id: "um-door-rr", label: "Right rear door, µm", type: "number", toClient: true },
    { id: "um-quarter-l", label: "Left rear quarter, µm", type: "number", toClient: true },
    { id: "um-quarter-r", label: "Right rear quarter, µm", type: "number", toClient: true },
    { id: "found", label: "What we found", type: "long", toClient: true },
    { id: "advice", label: "What we’d do, and the price", type: "long", toClient: true },
    { id: "used", label: "Pads, polish and coating used", type: "long", toClient: true }
  ],
  alerts: { email: null, on: ["booking", "cancel"] },

  /* The sample customers: what they type (words) and what the studio wrote after a visit (answers, by field and service).
     The readings are six cars, one in each column, so a car reads the same every time. The fourth has a hood that was painted again,
     the sixth a rear quarter. Nothing is measured on a maintenance wash. Only the demo reads this. */
  seed: {
    notes: { extra: null },
    words: ["Black car, please don’t judge the swirls.", "It’s two weeks old. I want to keep it that way.", "There’s a scratch on the left door I’d like you to look at.", "Been through the tunnel wash too often.",
      "It was wrapped until last month.", "Can I drop it off the evening before?", "It sleeps outside, under a tree.", "The hood was painted again in 2023."],
    answers: {
      "um-hood": { "maint-wash": [], "*": [118, 104, 131, 212, 109, 126] }, "um-roof": { "maint-wash": [], "*": [121, 108, 128, 117, 112, 130] }, "um-trunk": { "maint-wash": [], "*": [115, 101, 133, 119, 107, 124] },
      "um-fender-l": { "maint-wash": [], "*": [112, 106, 127, 121, 110, 129] }, "um-fender-r": { "maint-wash": [], "*": [117, 103, 130, 116, 113, 125] },
      "um-door-fl": { "maint-wash": [], "*": [109, 99, 125, 114, 105, 122] }, "um-door-fr": { "maint-wash": [], "*": [114, 102, 129, 118, 108, 127] },
      "um-door-rl": { "maint-wash": [], "*": [111, 100, 126, 113, 106, 123] }, "um-door-rr": { "maint-wash": [], "*": [116, 105, 124, 115, 104, 128] },
      "um-quarter-l": { "maint-wash": [], "*": [124, 107, 134, 122, 114, 131] }, "um-quarter-r": { "maint-wash": [], "*": [119, 110, 132, 120, 111, 238] },
      found: {
        inspect: ["Wash marks on every panel, deepest on the hood.", "Water spots on the roof and the trunk. The clear coat is sound.", "Light swirls only, you see them under the lamp and in the sun.", "One scratch on the left door goes through the clear coat."],
        "one-step": ["Fine wash marks all over. One pass cleared nearly all of them.", "Old wax and water spots. Both came off."], "two-step": ["Heavy wash marks. Two scratches on the trunk are too deep to take out safely.", "Holograms from an old machine polish on both doors."],
        prep: ["New paint, a few marks from the dealer’s wash."], "maint-wash": ["The coating beads as it should.", "Tar behind the front wheels, came off with the soap."], annual: ["The coating is thinner on the hood, fine elsewhere.", "Beads on every panel. Two new marks on the rear bumper."]
      },
      advice: { inspect: ["One-step polish, from $650. A coating rated 3 years on top is $700.", "Two-step correction, from $1,100. It needs two days here.", "Nothing yet. Wash it with a clean mitt and come back in a year.", "The door needs a body shop first. We’d polish after that."] },
      used: {
        "one-step": ["Foam pad, finishing polish, six-month sealant."], "two-step": ["Wool pad and compound, then a foam pad and finishing polish."], prep: ["Soft foam pad, finishing polish."],
        "maint-wash": ["Coating-safe soap, eight clean mitts."], annual: ["Clay, coating-safe soap, one layer of top coat."]
      }
    }
  },
  console: { accent: "#141516", ink: "#141516", ground: "#F4F4F1", mark: null },
  demoPin: "2468",
  live: null,

  site: {
    openOn: "red",
    photos: [],
    colors: [
      { id: "white", name: "White", hex: "#F2F2EE", light: true, show: 0.22, flake: 0 },
      { id: "pearl", name: "Pearl white", hex: "#EDEBE3", light: true, show: 0.22, flake: 0.5 },
      { id: "silver", name: "Silver", hex: "#B9BDC1", light: true, show: 0.3, flake: 1 },
      { id: "gray", name: "Gray", hex: "#6E7378", light: true, show: 0.55, flake: 0.8 },
      { id: "black", name: "Black", hex: "#0B0C0E", light: false, show: 1, flake: 0 },
      { id: "blue", name: "Blue", hex: "#17335F", light: false, show: 0.85, flake: 0.7 },
      { id: "red", name: "Red", hex: "#8E1220", light: false, show: 0.9, flake: 0 },
      { id: "green", name: "Green", hex: "#1F3D2E", light: false, show: 0.8, flake: 0.6 }
    ],
    lines: [
      { id: "swirls", title: "Fine swirls, like cobwebs", dark: "two-step", light: "one-step", protect: null },
      { id: "spots", title: "Water spots that won’t wash off", dark: "one-step", light: "one-step", protect: null },
      { id: "dull", title: "Dull, no clear reflection", dark: "two-step", light: "two-step", protect: null },
      { id: "scratch", title: "A scratch my fingernail catches", dark: "inspect", light: "inspect", protect: null },
      { id: "new", title: "It’s new, keep it that way", dark: "prep", light: "prep", protect: "coat-3" }
    ],
    sampleRecord: {
      car: "2020 BMW 330i", color: "Black", paintCode: "475",
      readings: { hood: 118, roof: 121, trunk: 115, "fender-l": 112, "fender-r": 117, "door-fl": 109, "door-fr": 114, "door-rl": 111, "door-rr": 116, "quarter-l": 124, "quarter-r": 238 },
      work: "Two-step correction and a coating rated 3 years",
      // For the sample on the account page. Newest first; the first one with readings fills the map.
      visits: [
        { daysAgo: 41, service: "maint-wash", options: [], used: "Coating-safe soap, eight clean mitts." },
        { daysAgo: 320, service: "two-step", options: ["coat-3"], readings: true,
          found: "Wash marks on every panel, heaviest on the hood. The right rear quarter was repainted at some point, so we polished it gently.",
          used: "Wool pad and compound, foam pad and finishing polish, two coats of the 3-year coating." }
      ]
    },
    thickOver: 180          // a reading above this, in micrometers, is marked on the map: more paint than a factory puts on
  }
};
