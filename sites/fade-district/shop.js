/* ============================================================
   Fade District: every fact the page shows lives here.
   DEMO: these prices, hours and the address are SAMPLE DATA for a
   portfolio piece. The page says so. Replace all of it (and set
   demo: false) before this is used for a real shop.
   ============================================================ */
window.FD = {
  demo: true,
  name: "Fade District",
  line: "Fades, tapers and lineups. Cut to the guard.",
  phone: null,        // "+1XXXXXXXXXX"
  phoneLabel: null,   // "(XXX) XXX-XXXX"
  instagram: null,    // "handle" without @
  bookingUrl: null,   // Booksy / Square / Vagaro link. Null = demo note.

  address: { street: "1200 District Ave", city: "Your City, ST 00000" },
  mapsQuery: null,    // set to the real address to enable "Open in Maps"

  // Services. `guard` places each cut on the 0–4 fade scale (null = no clipper).
  services: [
    { name: "Skin Fade",        guard: 0,    price: 45, mins: 45, note: "Down to the skin, blended up" },
    { name: "Low / Mid / High Fade", guard: 1, price: 40, mins: 40, note: "Pick where the fade starts" },
    { name: "Taper",            guard: 2,    price: 38, mins: 35, note: "Clean at the temples and neckline" },
    { name: "Fade + Beard",     guard: 1,    price: 55, mins: 60, note: "Any fade, beard shaped and lined" },
    { name: "Scissor Cut",      guard: null, price: 45, mins: 45, note: "All scissors, no clippers" },
    { name: "Beard Trim & Lineup", guard: 3, price: 25, mins: 20, note: "Shape, edge, hot towel finish" },
    { name: "Lineup",           guard: 4,    price: 15, mins: 15, note: "Front, temples and neck" },
    { name: "Kids Cut",         guard: 2,    price: 30, mins: 30, note: "12 and under" },
    { name: "Hot Towel Shave",  guard: null, price: 40, mins: 40, note: "Straight razor, two towels" }
  ],

  // Hours by weekday, 0 = Sunday. null = closed. 24-hour "HH:MM".
  hours: {
    0: null,
    1: null,
    2: ["10:00", "19:00"],
    3: ["10:00", "19:00"],
    4: ["10:00", "19:00"],
    5: ["10:00", "20:00"],
    6: ["09:00", "17:00"]
  },

  // Gallery frames. Add `src` (and `alt`) as the shop's photos come in.
  gallery: [
    { label: "Skin fade" }, { label: "Taper" }, { label: "Beard lineup" },
    { label: "High fade" }, { label: "The shop" }, { label: "The chair" }
  ]
};
