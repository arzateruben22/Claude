/* Low Guard Barbers: every fact the site shows lives here and nowhere else.

   A made-up shop. The prices, hours, names and phone number are samples, and every page says so.
   index.html repeats the names, prices and hours for people without JavaScript. After a change here, run
   node sites/core/tools/check-static.mjs sites/fade-district : it names every line that no longer matches.

   Prices are in cents. An id never changes once it has been used: bookings refer to it.

   Photos: a service can carry one, `photo: { src: "img/guard-0.jpg", alt: "..." }`. It shows inside the open band and
   nowhere else, and until it is set nothing is drawn in its place. The five to take: one head from the side for each
   guard, 0 to 4. Same chair, same light, same distance, hair filling the frame. */
window.SHOP = {
  id: "low-guard",
  name: "Low Guard Barbers",
  trade: "barber",
  demo: true,
  preview: false,
  live: null,
  demoPin: "2468",
  tz: "America/Los_Angeles",
  texts: false,

  phone: null,                       // null: the number below is shown as words and can not be called
  phoneLabel: "(714) 555-0148",
  email: null,
  address: null,                     // nowhere to send anyone: with an address the links to a map show by themselves
  addressNote: "Orange, California (sample shop, no street address)",
  parking: "Two spaces behind the shop.",
  mapsUrl: null,
  reviewUrl: null,
  links: { manage: "account.html", account: "account.html", order: "", gift: "account.html", pass: "", pay: "account.html" },

  hours: {
    0: null,
    1: null,
    2: ["10:00", "19:00"],
    3: ["10:00", "19:00"],
    4: ["10:00", "19:00"],
    5: ["10:00", "20:00"],
    6: ["09:00", "17:00"]
  },

  // The bands of the page, in order. `leaves` is the standard length of that clipper guard.
  guards: [
    { guard: 0, leaves: "Skin", spoken: "Guard 0, down to the skin" },
    { guard: 1, leaves: "1/8 inch", spoken: "Guard 1, leaves an eighth of an inch" },
    { guard: 2, leaves: "1/4 inch", spoken: "Guard 2, leaves a quarter inch" },
    { guard: 3, leaves: "3/8 inch", spoken: "Guard 3, leaves three eighths of an inch" },
    { guard: 4, leaves: "1/2 inch", spoken: "Guard 4, leaves half an inch" }
  ],

  resources: [
    { id: "theo", kind: "staff", name: "Theo",
      hours: { 0: null, 1: null, 2: null, 3: ["10:00", "19:00"], 4: ["10:00", "19:00"], 5: ["10:00", "20:00"], 6: ["09:00", "17:00"] } },
    { id: "ray", kind: "staff", name: "Ray",
      hours: { 0: null, 1: null, 2: ["10:00", "19:00"], 3: ["10:00", "19:00"], 4: ["10:00", "19:00"], 5: ["10:00", "20:00"], 6: null },
      services: ["skin-fade", "fade", "fade-beard", "taper", "kids", "guard-3", "scissors-top", "scissor", "lineup", "beard"] }
  ],

  // `guard` puts a cut in its band. null: no clipper guard is used, so it stands under "No guard".
  services: [
    { id: "skin-fade", name: "Skin fade", group: "Guard 0", guard: 0, minutes: 45, priceCents: 4500, againDays: 14, photo: null,
      desc: "Down to the skin, blended up." },
    { id: "fade", name: "Low, mid or high fade", group: "Guard 1", guard: 1, minutes: 40, priceCents: 4000, againDays: 21, photo: null,
      desc: "You pick where it starts." },
    { id: "fade-beard", name: "Fade and beard", group: "Guard 1", guard: 1, minutes: 60, priceCents: 5500, againDays: 21, photo: null,
      desc: "Any fade, beard shaped and lined." },
    { id: "taper", name: "Taper", group: "Guard 2", guard: 2, minutes: 35, priceCents: 3800, againDays: 21, photo: null,
      desc: "Clean at the temples and neckline." },
    { id: "kids", name: "Kids cut", group: "Guard 2", guard: 2, minutes: 30, priceCents: 3000, againDays: 28, photo: null,
      desc: "12 and under." },
    { id: "guard-3", name: "Guard 3 all over", group: "Guard 3", guard: 3, minutes: 25, priceCents: 2800, againDays: 28, photo: null,
      desc: "Same length everywhere, no blend." },
    { id: "scissors-top", name: "Scissors on top", group: "Guard 4", guard: 4, minutes: 45, priceCents: 4200, againDays: 28, photo: null,
      desc: "Guard on the sides, scissors above." },
    { id: "scissor", name: "Scissor cut", group: "No guard", guard: null, minutes: 45, priceCents: 4500, againDays: 28, photo: null,
      desc: "No clippers." },
    { id: "lineup", name: "Lineup", group: "No guard", guard: null, minutes: 15, priceCents: 1500, againDays: 28, photo: null,
      desc: "Front, temples and neck." },
    { id: "beard", name: "Beard trim and lineup", group: "No guard", guard: null, minutes: 20, priceCents: 2500, againDays: 28, photo: null,
      desc: "Shaped and edged." },
    { id: "shave", name: "Hot towel shave", group: "No guard", guard: null, minutes: 40, priceCents: 4000, againDays: 28, photo: null,
      desc: "Straight razor, two towels.", resources: ["theo"] }
  ],

  booking: { slotMinutes: 15, leadMinutes: 30, horizonDays: 21, holdMinutes: 10, moves: 2, contact: "email" },

  // Ten dollars down, taken off the price.
  policy: { type: "deposit", depositCents: 1000, cancelHours: 12, graceMinutes: 15, lateFee: "deposit", noShow: "deposit" },

  gift: { amountsCents: [2500, 4500, 9000], minCents: 1500, maxCents: 30000 },
  codes: [{ code: "FIRSTCUT", cents: 500, on: "booking", once: true }],

  // What the barber writes down after the cut. The first two are what a regular can never remember: one press each in
  // the console, and "Your visits" makes a sentence of them (visits.js). Clients see the ids, so they are plain words.
  visitFields: [
    { id: "guard", label: "Guard on the sides", type: "choice", toClient: true,
      choices: [{ id: "skin", name: "Skin" }, { id: "1", name: "1" }, { id: "2", name: "2" }, { id: "3", name: "3" }, { id: "4", name: "4" }, { id: "scissors", name: "Scissors" }] },
    { id: "top", label: "On top", type: "choice", toClient: true,
      choices: [{ id: "scissors", name: "Scissors" }, { id: "clippers", name: "Clippers" }] },
    { id: "note", label: "Private note", type: "long", toClient: false }
  ],

  // The demo only: a made-up regular whose page anyone may open, to see what it looks like after a few visits.
  sampleRegular: "oscar.castillo@example.com",
  // The sample clients: what they type (words) and what the barber wrote after a visit (answers, by field and cut). Only the demo reads it.
  seed: {
    busy: 0.64, clients: 46, gifts: 6, waits: 2,
    words: ["Same as last time.", "Bringing my son, he is next after me.", "Growing the top out, so only the sides.", "Got a wedding on Saturday.", "Can you fix the line on the left? I did it myself.",
      "Running straight from work, might be five late.", "Not too high, please.", "First time here. I have a photo."],
    answers: {
      guard: { "skin-fade": ["skin"], fade: ["1", "2", "1"], "fade-beard": ["1", "2", "skin"], taper: ["2", "3"], kids: ["2", "3"], "guard-3": ["3"], "scissors-top": ["4", "3"], scissor: ["scissors"] },
      top: { "skin-fade": ["scissors", "clippers", "scissors"], fade: ["scissors"], "fade-beard": ["scissors"], taper: ["scissors"], kids: ["scissors", "clippers"], "guard-3": ["clippers"], "scissors-top": ["scissors"], scissor: ["scissors"] },
      note: {
        "skin-fade": ["Bump at the back of the head, go around it.", "Grows out fast. Comes every two weeks.", "Scar over the right ear. Leave a little there."],
        fade: ["Cowlick on the left. Leave that side longer.", "Took it up a bit from last time. Keep it there.", "Two crowns. Do not go short on top."],
        "fade-beard": ["Beard grows thin on the left cheek. Keep the line low.", "Leave the mustache alone."], taper: ["Wants the neck round, not square.", "Growing it out. Only the edges."],
        kids: ["Sits still with the tablet.", "Hates the clippers by the ears. Scissors there."], "guard-3": ["In and out in twenty minutes."],
        "scissors-top": ["Point cut the top, it is thick.", "Part on the right."], scissor: ["Likes it over the ears.", "Dry cut the front."],
        lineup: ["Keep the hairline where it is."], beard: ["Shorter on the sides, full at the chin."], shave: ["Skin gets red. Cold towel at the end."]
      }
    }
  },
  console: { ground: "#F8FAFB", ink: "#0A1020", accent: "#1F4FD8" }
};
