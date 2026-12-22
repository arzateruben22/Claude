/* Every fact about the business, once. The page, the booking core and the owner console all read this file.
   Prices are whole cents, times are 24 hour in the shop's own zone, and an id never changes once a booking has used it.
   Everything here is sample: Marea Mobile Detail is made up. */
window.SHOP = {
  id: "route", name: "Marea Mobile Detail", trade: "carcare",
  demo: true, preview: false,
  tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
  phone: "+13105550164", phoneLabel: "(310) 555-0164", email: "marea@example.com",
  address: null, mapsUrl: null, privacyUrl: null, reviewUrl: null,
  texts: false,
  links: { manage: "account.html", account: "account.html", order: "", gift: "account.html", pass: "", pay: "account.html" },

  // Winter hours: every job is booked to end by 16:00, which is 16:30 at the latest once the half-hour arrival window is counted.
  // The owner sets the weekday end to 17:00 in March, in the console.
  hours: { 0: null, 1: ["08:00","16:00"], 2: ["08:00","16:00"], 3: ["08:00","16:00"], 4: ["08:00","16:00"], 5: ["08:00","16:00"], 6: ["08:00","14:00"] },
  closed: ["2026-12-25", "2027-01-01"],

  resources: [
    { id: "van-1", kind: "van", name: "The van",
      zoneDays: {
        1: ["el-segundo"], 2: ["hermosa"], 3: ["torrance"], 4: ["palos-verdes"], 5: ["san-pedro"],
        6: ["el-segundo", "hermosa", "torrance", "palos-verdes", "san-pedro", "near"]
      } }
  ],
  zones: [
    { id: "el-segundo", name: "El Segundo, Manhattan Beach", zips: ["90245", "90266"] },
    { id: "hermosa", name: "Hermosa and Redondo Beach", zips: ["90254", "90277", "90278"] },
    { id: "torrance", name: "Torrance, Lomita", zips: ["90501", "90502", "90503", "90504", "90505", "90717"] },
    { id: "palos-verdes", name: "Palos Verdes", zips: ["90274", "90275"] },
    { id: "san-pedro", name: "San Pedro", zips: ["90731", "90732"] },
    { id: "near", name: "Hawthorne, Lawndale, Gardena, Harbor City, Wilmington", zips: ["90250", "90260", "90247", "90248", "90249", "90710", "90744"] }
  ],

  variants: [
    { id: "size", name: "Your car", choices: [
      { id: "car", name: "Car", desc: "coupe, sedan, hatchback", addCents: 0, addMinutes: 0 },
      { id: "suv", name: "SUV", desc: "crossover, small SUV, small truck", addCents: 1500, addMinutes: 15 },
      { id: "xl", name: "XL", desc: "3-row SUV, full-size truck, minivan", addCents: 3000, addMinutes: 30 }
    ] }
  ],

  services: [
    { id: "driveway-wash", name: "Driveway Wash", group: "Visits", mode: "appointment", resourceKind: "van",
      desc: "Hand wash with a spot-free rinse, wheels and tires, towel dry, quick vacuum, windows.",
      includes: ["Hand wash", "Spot-free rinse", "Wheels and tires", "Towel dry", "Quick vacuum", "Windows inside and out"],
      minutes: 60, priceCents: 6500, vehicle: true, address: true, againDays: 28,
      variants: ["size"],
      options: ["pet-hair", "headlights", "engine", "clay-seal", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }],
      questions: [{ id: "parking", label: "Where is it parked?", type: "choice", required: true, choices: ["Driveway", "Garage or carport", "On the street", "Apartment or work lot"] }] },
    { id: "inside-out", name: "Inside & Out", group: "Visits", mode: "appointment", resourceKind: "van",
      desc: "The Driveway Wash, plus every surface inside wiped down, a proper vacuum, door jambs, and a spray wax that lasts about a month.",
      includes: ["Everything in the Driveway Wash", "Every surface inside wiped down", "A proper vacuum, under the seats too", "Door jambs", "Spray wax, lasts about a month"],
      minutes: 120, priceCents: 14500, vehicle: true, address: true,
      variants: ["size"], variantAdds: { suv: { addCents: 2500, addMinutes: 30 }, xl: { addCents: 5000, addMinutes: 60 } },
      options: ["pet-hair", "headlights", "engine", "clay-seal", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }],
      questions: [{ id: "parking", label: "Where is it parked?", type: "choice", required: true, choices: ["Driveway", "Garage or carport", "On the street", "Apartment or work lot"] }] },
    { id: "deep-interior", name: "Deep Interior", group: "Visits", mode: "appointment", resourceKind: "van",
      desc: "Seats and carpet shampooed, or leather cleaned and conditioned, vents, cup holders, headliner spots. The outside isn't included.",
      includes: ["Seats and carpet shampooed, or leather cleaned and conditioned", "Mats out and cleaned on their own", "Vents and cup holders", "Headliner spots", "Glass inside"],
      minutes: 180, priceCents: 19500, vehicle: true, address: true,
      variants: ["size"], variantAdds: { suv: { addCents: 3500, addMinutes: 30 }, xl: { addCents: 7000, addMinutes: 60 } },
      options: ["pet-hair", "headlights", "engine", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }],
      questions: [{ id: "parking", label: "Where is it parked?", type: "choice", required: true, choices: ["Driveway", "Garage or carport", "On the street", "Apartment or work lot"] }] },
    { id: "full-detail", name: "Full Detail", group: "Visits", mode: "appointment", resourceKind: "van",
      desc: "Deep Interior and Inside & Out together, plus a clay bar and a six-month sealant.",
      includes: ["Everything in Deep Interior", "Everything in Inside & Out", "Clay bar", "Six-month sealant"],
      minutes: 270, priceCents: 32500, vehicle: true, address: true, againDays: 182,
      variants: ["size"], variantAdds: { suv: { addCents: 5000, addMinutes: 30 }, xl: { addCents: 10000, addMinutes: 90 } },
      options: ["pet-hair", "headlights", "engine", "seat-1", "seat-2", "seat-3"],
      groups: [{ id: "seats", name: "Child seats", min: 0, max: 1, options: ["seat-1", "seat-2", "seat-3"] }],
      questions: [{ id: "parking", label: "Where is it parked?", type: "choice", required: true, choices: ["Driveway", "Garage or carport", "On the street", "Apartment or work lot"] }] },

    // The Regulars wash, one per size, so that a plan for a car can only pay for a car. Not listed on the page.
    { id: "reg-wash-car", name: "Regulars wash, car", group: "Regulars", mode: "appointment", resourceKind: "van", minutes: 60, priceCents: 6500, vehicle: true, address: true,
      questions: [{ id: "parking", label: "Where is it parked?", type: "choice", required: true, choices: ["Driveway", "Garage or carport", "On the street", "Apartment or work lot"] }] },
    { id: "reg-wash-suv", name: "Regulars wash, SUV", group: "Regulars", mode: "appointment", resourceKind: "van", minutes: 75, priceCents: 8000, vehicle: true, address: true,
      questions: [{ id: "parking", label: "Where is it parked?", type: "choice", required: true, choices: ["Driveway", "Garage or carport", "On the street", "Apartment or work lot"] }] },
    { id: "reg-wash-xl", name: "Regulars wash, XL", group: "Regulars", mode: "appointment", resourceKind: "van", minutes: 90, priceCents: 9500, vehicle: true, address: true,
      questions: [{ id: "parking", label: "Where is it parked?", type: "choice", required: true, choices: ["Driveway", "Garage or carport", "On the street", "Apartment or work lot"] }] }
  ],

  options: [
    { id: "pet-hair", name: "Pet hair", priceCents: 4000, minutes: 30 },
    { id: "headlights", name: "Headlights, pair", priceCents: 8000, minutes: 45 },
    { id: "engine", name: "Engine bay", priceCents: 5000, minutes: 30 },
    { id: "clay-seal", name: "Clay bar and six-month sealant", priceCents: 9000, minutes: 60 },
    { id: "seat-1", name: "One child seat", priceCents: 2000, minutes: 15 },
    { id: "seat-2", name: "Two child seats", priceCents: 4000, minutes: 30 },
    { id: "seat-3", name: "Three child seats", priceCents: 6000, minutes: 45 }
  ],

  tax: { percent: 0, on: [] },
  tips: { percents: [15, 20, 25] },
  booking: { slotMinutes: 30, leadMinutes: 840, horizonDays: 56, holdMinutes: 10, moveHours: 24, moves: 2, travelMinutes: 20, contact: "email", maxUpcoming: 4 },

  policy: {
    type: "deposit", depositCents: 4000, cancelHours: 24, graceMinutes: 15, lateFee: "deposit", noShow: "deposit",
    withCredit: { lateFee: null, noShow: null }
  },

  plans: [
    { id: "once-car", name: "Once a month, car", priceCents: 5500, interval: "month", serviceId: "reg-wash-car", perPeriod: 1 },
    { id: "once-suv", name: "Once a month, SUV", priceCents: 7000, interval: "month", serviceId: "reg-wash-suv", perPeriod: 1 },
    { id: "once-xl", name: "Once a month, XL", priceCents: 8500, interval: "month", serviceId: "reg-wash-xl", perPeriod: 1 },
    { id: "twice-car", name: "Twice a month, car", priceCents: 10500, interval: "month", serviceId: "reg-wash-car", perPeriod: 2 },
    { id: "twice-suv", name: "Twice a month, SUV", priceCents: 13500, interval: "month", serviceId: "reg-wash-suv", perPeriod: 2 },
    { id: "twice-xl", name: "Twice a month, XL", priceCents: 16500, interval: "month", serviceId: "reg-wash-xl", perPeriod: 2 }
  ],

  gift: { amountsCents: [6500, 14500, 19500, 32500], minCents: 2500, maxCents: 50000, services: [], designs: [{ id: "plain", name: "Plain" }], expiresDays: null },

  visitFields: [
    { id: "found", label: "What we found", type: "long", toClient: true },
    { id: "spot", label: "Parking and gate, for next time", type: "text", toClient: false },
    { id: "next", label: "Worth doing next time", type: "text", toClient: true }
  ],
  alerts: { email: null, on: ["booking", "cancel"] },
  console: { accent: "#0C5A3C", ink: "#1C1D1A", ground: "#FBFDF8", mark: null },
  // The sample clients: how full their weeks are, what they type (words) and what we wrote after a visit (answers, by field and service). Only the demo reads it.
  seed: { busy: 0.8, clients: 60,
    words: ["The car is on the street, the spot moves. Call me when you’re close.", "There’s a dog in the yard. He’s loud, not mean.", "Child seat can stay in.", "Please don’t use tire shine.", "Sand everywhere, we were at the beach.",
      "Keys are with the neighbor in number 4.", "I’ll be on a call, just start.", "Bird lime on the roof, it’s been there a week."],
    answers: {
      parking: ["Driveway", "On the street", "Driveway", "Garage or carport", "Driveway"],
      found: {
        "inside-out": ["Sand under the mats and in the door pockets.", "A coffee ring in the cup holder, came out."], "deep-interior": ["Juice on the back seat. Lighter now, not gone.", "Dog hair in the trunk carpet."],
        "full-detail": ["Water spots on the hood, most came off with the clay.", "Tar behind the front wheels. Paint is in good shape."], "*": ["Salt on the glass from the ocean side.", "Brake dust on all four wheels.", "A new chip on the hood, the size of a pinhead."]
      },
      spot: ["Driveway, room for the van behind the car.", "Street, left side. No parking on Tuesdays before 10.", "Gate opens by itself from inside. Ring twice.", "Carport, low roof. The van stays outside.", "Water tap by the garage door."],
      next: { "driveway-wash": ["Inside & Out, the mats have a lot of sand.", "Same again in two weeks."], "inside-out": ["Deep Interior before summer.", "Same again in a month."], "deep-interior": ["Only a wash for the next two months."],
        "full-detail": ["The sealant lasts six months. A wash until then."], "*": ["Same again."] }
    } },
  demoPin: "2468",
  live: null,

  // Read by this page only, straight from window.SHOP.site. The core does not use it.
  site: {
    week: [
      { day: 1, zone: "el-segundo", short: "El Segundo and Manhattan Beach" },
      { day: 2, zone: "hermosa", short: "Hermosa and Redondo" },
      { day: 3, zone: "torrance", short: "Torrance and Lomita" },
      { day: 4, zone: "palos-verdes", short: "Palos Verdes" },
      { day: 5, zone: "san-pedro", short: "San Pedro" }
    ],
    cityOf: {
      "90245": "El Segundo", "90266": "Manhattan Beach", "90254": "Hermosa Beach", "90277": "Redondo Beach", "90278": "Redondo Beach",
      "90501": "Torrance", "90502": "Torrance", "90503": "Torrance", "90504": "Torrance", "90505": "Torrance", "90717": "Lomita",
      "90274": "Palos Verdes", "90275": "Rancho Palos Verdes", "90731": "San Pedro", "90732": "San Pedro",
      "90250": "Hawthorne", "90260": "Lawndale", "90247": "Gardena", "90248": "Gardena", "90249": "Gardena", "90710": "Harbor City", "90744": "Wilmington"
    },
    probe: { id: "driveway-wash", size: "car" },
    windowMinutes: 30,
    // Real ones only: { src: "img/rinse.jpg", w: 1200, h: 1500, alt: "what is in it", says: "A caption", service: "inside-out" }
    photos: []
  }
};
