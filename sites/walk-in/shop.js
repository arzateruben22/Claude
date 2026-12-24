/* Basalt: every fact the site shows lives here and nowhere else.

   A made-up shop. The prices, hours, names and phone number are samples, and every page says so.
   index.html repeats the names, prices and hours for people without JavaScript. After a change here, run
   node sites/core/tools/check-static.mjs sites/walk-in : it names every line that no longer matches.

   Prices are in cents. An id never changes once it has been used: bookings refer to it. */
window.SHOP = {
  id: "basalt",
  name: "Basalt",
  trade: "barber",
  demo: true,
  preview: false,
  live: null,
  demoPin: "2468",
  tz: "America/Los_Angeles",
  texts: false,

  phone: null,                       // null: the number below is shown as words and can not be called
  phoneLabel: "(562) 555-0139",
  email: null,
  address: null,
  addressNote: "Long Beach, California (sample shop, no street address)",
  parking: "Street parking is free after 6.",
  mapsUrl: null,
  reviewUrl: null,
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },

  hours: {
    0: ["10:00", "16:00"],
    1: null,
    2: ["09:00", "19:00"],
    3: ["09:00", "19:00"],
    4: ["09:00", "20:00"],
    5: ["09:00", "20:00"],
    6: ["09:00", "18:00"]
  },

  resources: [
    { id: "teo", kind: "staff", name: "Teo", hours: { 0: null, 1: null, 2: ["09:00", "17:00"], 3: ["09:00", "17:00"], 4: ["09:00", "17:00"], 5: ["09:00", "17:00"], 6: ["09:00", "18:00"] } },
    { id: "ines", kind: "staff", name: "Inés", hours: { 0: ["10:00", "16:00"], 1: null, 2: null, 3: ["11:00", "19:00"], 4: ["11:00", "20:00"], 5: ["11:00", "20:00"], 6: ["09:00", "18:00"] } },
    { id: "cole", kind: "staff", name: "Cole", hours: { 0: ["10:00", "16:00"], 1: null, 2: ["10:00", "19:00"], 3: ["10:00", "19:00"], 4: null, 5: ["12:00", "20:00"], 6: ["09:00", "18:00"] } },
    { id: "andre", kind: "staff", name: "Andre", hours: { 0: null, 1: null, 2: ["11:00", "19:00"], 3: null, 4: ["12:00", "20:00"], 5: ["09:00", "17:00"], 6: ["09:00", "18:00"] } }
  ],

  // The first one is what "the next open chair" is counted for.
  services: [
    { id: "haircut", name: "Haircut", minutes: 45, priceCents: 4500, againDays: 21, options: ["towel", "lineup", "wash"], desc: "Clippers, scissors or both." },
    { id: "skin-fade", name: "Skin fade", minutes: 45, priceCents: 5000, againDays: 14, options: ["towel", "lineup", "wash"], desc: "Down to the skin, blended up." },
    { id: "scissor-cut", name: "Scissor cut", minutes: 60, priceCents: 5500, againDays: 28, options: ["towel", "lineup", "wash"], desc: "No clippers at all." },
    { id: "cut-beard", name: "Cut + beard", minutes: 75, priceCents: 7000, againDays: 21, options: ["towel", "wash"], desc: "Any cut, beard shaped and lined." },
    { id: "beard", name: "Beard", minutes: 30, priceCents: 3000, againDays: 14, options: ["towel"], desc: "Shaped, lined and oiled." },
    { id: "shave", name: "Shave", minutes: 45, priceCents: 4500, againDays: 14, options: [], desc: "Straight razor, hot towels." },
    { id: "kids", name: "Kids", minutes: 30, priceCents: 3500, againDays: 28, options: ["wash"], desc: "12 and under." }
  ],
  options: [
    { id: "towel", name: "Hot towel", priceCents: 800, minutes: 5 },
    { id: "lineup", name: "Beard lineup", priceCents: 1500, minutes: 10 },
    { id: "wash", name: "Wash", priceCents: 1000, minutes: 10 }
  ],

  booking: { slotMinutes: 15, leadMinutes: 30, horizonDays: 21, holdMinutes: 10, moves: 2, contact: "email" },

  // Fifteen dollars down, taken off the price.
  policy: { type: "deposit", depositCents: 1500, cancelHours: 24, graceMinutes: 10, lateFee: "deposit", noShow: "deposit" },

  // What the barber writes down after the cut. The client sees the first one.
  visitFields: [
    { id: "cut", label: "What was done", type: "text", toClient: true },
    { id: "note", label: "Private note", type: "long", toClient: false }
  ],

  // The demo only: what the sample clients type and the barbers write.
  seed: {
    busy: 0.66, clients: 48, gifts: 0, waits: 2,
    words: ["Same as last time.", "Bringing my son, he is next after me.", "Growing the top out, so only the sides.", "Got a wedding on Saturday.", "Running straight from work, might be five late.", "First time here. I have a photo."],
    answers: {
      cut: { haircut: ["2 on the sides, scissors on top", "3 on the sides, finger length on top"], "skin-fade": ["Mid fade from skin, textured top", "Low fade from skin, side part"], "scissor-cut": ["Scissors all over, off the ears"],
        "cut-beard": ["Low fade, beard to a 4", "2 on the sides, beard squared"], beard: ["Down to a 5, cheeks high"], shave: ["Two passes, cold towel"], kids: ["3 all over, tidy front"] },
      note: { haircut: ["Cowlick on the left. Leave that side longer.", "Two crowns. Do not go short on top."], "skin-fade": ["Scar over the right ear. Leave a little there."], "scissor-cut": ["Thick. Point cut the top."],
        "cut-beard": ["Grows thin on the left cheek. Keep the line low."], beard: ["Leave the mustache alone."], shave: ["Skin gets red. Cold towel at the end."], kids: ["Hates the clippers by the ears."] }
    }
  },
  console: { ground: "#F1F0EC", ink: "#141210", accent: "#B5261C" }
};
