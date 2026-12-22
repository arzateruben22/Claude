/* Every fact of the shop, once: names, prices, minutes, hours, people, terms. The page, the booking and the owner's
   console all read from here. Prices are whole cents. Ids stay the same for good, even when a name changes.
   Layover Barbers is made up, and so is everything below. The page says so on every screen. */
window.SHOP = {
  id: "timetable", name: "Layover Barbers", trade: "barber",
  demo: true, preview: false, live: null, demoPin: "4040",
  tz: "America/Los_Angeles",
  phone: "+17145550142", phoneLabel: "(714) 555-0142", email: "hello@layoverbarbers.example",
  address: { line1: "118 Sample Street", city: "Fullerton", region: "CA", postal: "92832" },
  mapsUrl: null, texts: false,
  hours: { 0: ["10:00","15:00"], 1: null, 2: ["08:00","19:00"], 3: ["08:00","19:00"], 4: ["08:00","19:00"], 5: ["08:00","19:00"], 6: ["08:00","17:00"] },
  closed: ["2026-12-25", "2027-01-01"],
  hoursOn: { "2026-12-24": ["08:00","14:00"], "2026-12-31": ["08:00","14:00"] },
  // Every day is written out for every barber: a day that is left out counts as a day off.
  resources: [
    { id: "manny", kind: "staff", name: "Manny", color: "#09583F",
      hours: { 0: null, 1: null, 2: ["08:00","16:00"], 3: ["08:00","16:00"], 4: ["08:00","16:00"], 5: ["08:00","16:00"], 6: ["08:00","17:00"] },
      services: ["haircut","skin-fade","haircut-beard","buzz","kids","beard","lineup"] },
    { id: "dre", kind: "staff", name: "Dre", color: "#1F3F94",
      hours: { 0: null, 1: null, 2: ["11:00","19:00"], 3: ["11:00","19:00"], 4: ["11:00","19:00"], 5: ["11:00","19:00"], 6: ["08:00","17:00"] } },
    { id: "marisol", kind: "staff", name: "Marisol", color: "#7A2A6B",
      hours: { 0: ["10:00","15:00"], 1: null, 2: ["11:00","19:00"], 3: ["11:00","19:00"], 4: null, 5: ["11:00","19:00"], 6: ["08:00","17:00"] } },
    { id: "jun", kind: "staff", name: "Jun", color: "#96260F", note: "Apprentice",
      hours: { 0: ["10:00","15:00"], 1: null, 2: ["12:00","19:00"], 3: ["12:00","19:00"], 4: ["12:00","19:00"], 5: ["12:00","19:00"], 6: null },
      services: ["haircut","buzz","kids","beard","lineup"],
      priceCents: { haircut: 3000, buzz: 1800, kids: 2200, beard: 1600, lineup: 1400 } }
  ],
  // said and many are how the page says it: "too short for a skin fade", "no skin fades yet".
  services: [
    { id: "haircut", name: "Haircut", said: "a haircut", many: "haircuts", group: "Cuts", minutes: 40, priceCents: 3800, desc: "Clippers or scissors, neck shaved, styled.", options: ["wash","design","towel"] },
    { id: "skin-fade", name: "Skin fade", said: "a skin fade", many: "skin fades", group: "Cuts", minutes: 60, priceCents: 4800, desc: "Down to skin at the sides, blended up.", options: ["wash","design","towel"] },
    { id: "long-cut", name: "Long cut", said: "a long cut", many: "long cuts", group: "Cuts", minutes: 60, priceCents: 5200, desc: "Scissors only, washed first." },
    { id: "haircut-beard", name: "Haircut and beard", said: "a haircut and beard", many: "haircut and beards", group: "Cuts", minutes: 60, priceCents: 5500, desc: "The haircut, plus the beard shaped and lined.", options: ["wash"] },
    { id: "buzz", name: "Buzz cut", said: "a buzz cut", many: "buzz cuts", group: "Cuts", minutes: 20, priceCents: 2400, desc: "One guard all over, edges cleaned.", options: ["towel"] },
    { id: "kids", name: "Kids, 12 and under", said: "a kids cut", many: "kids cuts", group: "Cuts", minutes: 40, priceCents: 2800, desc: "Haircut for kids, clippers or scissors." },
    { id: "beard", name: "Beard trim", said: "a beard trim", many: "beard trims", group: "Beard and edges", minutes: 20, priceCents: 2200, desc: "Shaped, lined, hot towel." },
    { id: "lineup", name: "Line up", said: "a line up", many: "line ups", group: "Beard and edges", minutes: 20, priceCents: 1800, desc: "Hairline, temples, nape. No length off." }
  ],
  options: [
    { id: "wash", name: "Wash first", priceCents: 800, minutes: 20 },
    { id: "design", name: "Design", priceCents: 1500, minutes: 20 },
    { id: "towel", name: "Hot towel", priceCents: 500, minutes: 0 }
  ],
  booking: { slotMinutes: 20, leadMinutes: 10, horizonDays: 21, holdMinutes: 10, moveHours: 0, moves: 3, contact: "email", maxUpcoming: 3 },
  policy: { type: "card", cancelHours: 0, lateFee: null, noShow: { cents: 2000 }, withCredit: { noShow: { cents: 2000 } } },
  packs: [ { id: "five-cuts", name: "Five haircuts", priceCents: 17000, serviceId: "haircut", count: 5, expiresDays: null } ],
  gift: { amountsCents: [3800, 5000, 10000], minCents: 2000, maxCents: 20000, designs: [ { id: "plain", name: "Plain" } ], expiresDays: null },
  tips: { percents: [15, 20, 25] },
  visitFields: [
    { id: "sides", label: "Sides", type: "text", toClient: true },
    { id: "top", label: "Top", type: "text", toClient: true },
    { id: "neck", label: "Neckline", type: "choice", choices: ["Tapered","Rounded","Squared"], toClient: true },
    { id: "next", label: "Next time", type: "long", toClient: false }
  ],
  links: { manage: "account.html", account: "account.html", gift: "account.html", pay: "account.html" },
  // The sample clients: what they type (words) and what the barber wrote after a visit (answers, by field and cut). Only the demo reads it.
  seed: { busy: 0.45, clients: 40, gifts: 6, waits: 2,
    words: ["Same as last time.", "I have a train at ten past, so I can’t run over.", "Keep the length on top.", "My son is with me, he can wait.", "Job interview tomorrow.", "Bringing a photo.", "Not so short at the back this time."],
    answers: {
      sides: { haircut: ["2 up to 4", "3 up to scissors", "Scissors over comb"], "skin-fade": ["Skin up to 1.5", "Skin up to 2", "Skin up to 1"], "long-cut": ["Scissors, tucks behind the ear"], "haircut-beard": ["2 up to 4", "Scissors over comb", "1.5 up to 3"],
        buzz: ["2 all over", "3 all over"], kids: ["3 up to 4", "Scissors over comb"] },
      top: { haircut: ["Two inches, brushed forward", "An inch and a half, side part", "Point cut, left messy"], "skin-fade": ["An inch, textured", "Two inches, swept back", "Half an inch"], "long-cut": ["Down to the collar, one inch off"], "haircut-beard": ["Two inches, swept back", "Side part, left", "An inch, textured"],
        kids: ["Long enough to comb over", "Short in front, out of the eyes"] },
      neck: { beard: [], lineup: ["Squared", "Rounded"], "*": ["Tapered", "Rounded", "Tapered"] },
      next: { "skin-fade": ["Two weeks. The fade grows out fast.", "Go half a guard higher."], "long-cut": ["Only the ends, still growing it.", "Eight weeks."], buzz: ["Same again."], kids: ["Before school starts again.", "Scissors by the ears, not the clippers."],
        beard: ["Keep the length at the chin."], lineup: ["Same again."], "*": ["Same again in four weeks.", "A little shorter at the crown.", "Leave the top, only the sides."] }
    } },
  console: { ground: "#F7FBFF", ink: "#17202B", accent: "#8FB8DE", mark: "img/mark.svg" },

  // From here on: what only this page reads.
  find: {
    where: "Across from the station, two minutes on foot.",
    parking: "Street parking is free for two hours. The station structure is across the road.",
    walkIn: "Walking in? Whoever has the next open time can take you."
  },

  /* Photos. Nothing is drawn for one that is missing, and the Cuts section is not on the page until it has a photo.
     Taken with a phone in window light, no filters:
       people  each barber at their own chair, waist up, looking at the camera, the same distance and height for all
               of them. 3:4, for example  dre: { src: "img/dre.jpg", w: 900, h: 1200 }
       cuts    six finished cuts, one from the side and one from behind at the neckline for each barber. 4:5, for example
               { src: "img/fade-side.jpg", w: 1200, h: 1500, alt: "Skin fade from the side", service: "skin-fade", who: "dre" }
       front   the shop from across the street. 16:9, for example  { src: "img/front.jpg", w: 1600, h: 900, alt: "..." } */
  photos: { people: {}, cuts: [], front: null }
};
