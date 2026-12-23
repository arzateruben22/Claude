/* UPSCALE Members Barber Suite: every fact about the shop, once.

   The ten services are copied from the shop's own booking page: names, prices, times and what is included.
   Where that page cut a description off, only the part that could be read is here.

   null means the shop has not told us yet. The page leaves that piece out. Never fill a null with a guess.
   "sample" holds stand-ins so that booking can be tried before the shop has given its hours and terms. They are used
   only while preview is true, and the page says so wherever one of them shows. Fill in the real field and the
   stand-in is no longer used.

   Ids never change once they are in use. ../core/API.md, section 4, explains every field. */
window.SHOP = {
  id: "upscale",
  name: "UPSCALE",
  fullName: "UPSCALE Members Barber Suite",
  trade: "barber",
  tz: "America/Los_Angeles",
  demo: false,
  preview: true,
  live: null,
  demoPin: "2468",        // opens the owner's side while live is null
  texts: false,

  // Not given yet.
  address: null,          // { line1, line2, city, region, postal }
  mapsUrl: null,
  phone: null,
  phoneLabel: null,
  email: null,
  hours: null,
  policy: null,           // deposits, notice to cancel, missed visits
  resources: null,        // who cuts, or how many chairs
  parking: null,          // one sentence
  walkIns: null,          // one sentence
  instagram: null,        // the handle, without @

  sample: {
    hours: { 0: null, 1: null, 2: ["09:00", "18:00"], 3: ["09:00", "18:00"], 4: ["09:00", "18:00"], 5: ["09:00", "18:00"], 6: ["09:00", "18:00"] },
    closed: ["2026-12-25", "2027-01-01"],
    resources: [{ id: "chair", kind: "staff", name: "The chair" }],
    // Both ways to secure a visit: a saved card for a cut, a deposit from $150 up.
    policy: {
      type: "deposit", depositPercent: 20, cancelHours: 24, graceMinutes: 15, lateFee: "deposit", noShow: "deposit",
      under: { cents: 15000, type: "card", lateFee: null, noShow: { percent: 50 } }
    }
  },

  booking: { slotMinutes: 30, leadMinutes: 60, horizonDays: 30, holdMinutes: 10, moves: 2, contact: "email" },

  // short: for the places where the full name does not fit.
  services: [
    { id: "haircut", group: "Haircuts", name: "Haircut", priceCents: 6000, minutes: 30, includes: ["Any haircut of choice", "No enhancements"] },
    { id: "haircut-beard", group: "Haircuts", name: "Haircut/Beard", priceCents: 6500, minutes: 30, includes: ["Any haircut of choice", "Beard line up"] },
    { id: "full-service", group: "Haircuts", name: "Haircut Wash/Hot Towel Full Service", short: "Full Service", priceCents: 8000, minutes: 60, includes: ["Haircut of choice", "Beard line up (if necessary)"] },
    { id: "scissor", group: "Haircuts", name: "Scissor Haircut w/ Head Wash and Styled", short: "Scissor Haircut", priceCents: 7500, minutes: 60, includes: ["Scissor haircut", "Complimentary head wash"] },
    { id: "kids", group: "Haircuts", name: "Kids/Middle/Highschool Haircut", short: "Kids Haircut", priceCents: 5000, minutes: 30, includes: ["Any haircut of choice"] },
    { id: "line-up", group: "Line up", name: "Line Up", priceCents: 2500, minutes: 20, includes: ["Hairline & nape area"] },
    // Open at 6 on a Saturday although the shop opens later.
    { id: "early-bird", group: "Early and after hours", name: "Early Bird 6AM Cut (Saturdays Only)", short: "Early Bird 6AM Cut", priceCents: 10000, minutes: 30, includes: ["Before/after hour haircut or Sunday appointment"],
      only: { days: [6], from: "06:00", to: "06:30", outside: true } },
    { id: "unit-consult", group: "Hair unit systems", name: "Free Hair Unit System Consultation", short: "Free Consultation", priceCents: 0, minutes: 20, includes: [], policy: { type: "none" } },
    { id: "unit-install", group: "Hair unit systems", name: "Men’s Hair Unit Installation Service", short: "Unit Installation", priceCents: 45000, minutes: 120, includes: [] },
    { id: "unit-reapply", group: "Hair unit systems", name: "Hair Unit Reapplication Service", short: "Unit Reapplication", priceCents: 12500, minutes: 90, includes: ["Maintain a fresh, secure, and natural look"] }
  ],

  /* ---- Written from the photos and the menu. The barber has not checked any of it yet. ---- */

  groupNotes: { "Hair unit systems": "A hair unit is a non-surgical hair system, fitted and blended into your own hair." },

  /* The shop's own photos, from its Instagram, in their own color. The files are photos/<id>-480.jpg and -960.jpg.
     The first one opens the page. Take one out here and it is gone from the chart.
       sides     the name of the cut as it stands to the left and the right of the head
       cut       there is a copy with the room cut away: cut/<id>-240.webp, -720 and -1200. The four numbers say how far the head reaches
                 from its middle, in parts of the picture's height: left and right beside the name, left and right below it.
                 A photo without a cut stands on the line as a print, and everything else works the same
       finish    what to ask for
       options   the services that could make this cut, best fit first
       shopTile  the service the shop itself showed this photo with. It is the first option
       focus     the part of the photo to keep in view when it is cropped */
  photos: [
    { id: "waves-taper", look: "Waves + Taper", sides: ["Waves", "Taper"], cut: [0.42, 0.42, 0.35, 0.38], finish: "360 waves on top, taper at the temple and nape, sharp front line, full beard lined up.", tags: ["waves", "taper", "beard"], options: ["haircut-beard", "haircut"], focus: "55% 38%" },
    { id: "high-fade", look: "High Skin Fade", sides: ["High skin", "Fade"], cut: [0.43, 0.42, 0.33, 0.47], finish: "Skin fade high on the sides, short textured top, squared front line.", tags: ["fade"], options: ["haircut-beard", "haircut"], shopTile: "haircut-beard", focus: "50% 45%" },
    { id: "taper-lineup", look: "Low Taper", sides: ["Low", "Taper"], cut: [0.46, 0.43, 0.38, 0.47], finish: "Taper at the sideburn and nape, sponge texture on top, crisp line up.", tags: ["taper", "line-up"], options: ["full-service", "haircut"], shopTile: "full-service", focus: "45% 45%" },
    { id: "lineup-waves", look: "Line Up", sides: ["Line", "Up"], finish: "Hard corner at the temple and a crisp front hairline on a wave set.", tags: ["line-up", "waves"], options: ["line-up", "haircut"], focus: "50% 50%" },
    { id: "mullet-burst", look: "Burst Fade, Length Kept", sides: ["Burst", "Fade"], cut: [0.36, 0.37, 0.30, 0.43], finish: "Burst fade around the ear, curls left long on top and at the back.", tags: ["fade", "longer"], options: ["scissor", "haircut"], shopTile: "scissor", focus: "50% 40%" },
    { id: "braids-fade", look: "Fade Around Braids", sides: ["Fade around", "Braids"], cut: [0.44, 0.43, 0.33, 0.42], finish: "Fade and line up cut clean around braids.", tags: ["fade", "line-up"], options: ["haircut"], note: "The menu doesn’t list braiding. If you need the braids done too, say so in the note when you book.", focus: "45% 45%" },
    { id: "drop-fade", look: "Drop Fade", sides: ["Drop", "Fade"], cut: [0.43, 0.43, 0.40, 0.28], finish: "Fade that drops behind the ear, short even top, shape-up at the temple.", tags: ["fade", "line-up"], options: ["haircut", "kids"], focus: "55% 40%" },
    { id: "low-taper", look: "Taper + Beard", sides: ["Taper", "Beard"], cut: [0.35, 0.35, 0.31, 0.48], finish: "Soft taper, short even top, beard trimmed close to match.", tags: ["taper", "beard"], options: ["haircut-beard", "haircut"], focus: "50% 40%" }
  ],

  // What a tag is called above the sheet, in this order.
  tags: { fade: "Fades", taper: "Tapers", waves: "Waves", "line-up": "Line ups", beard: "Beards", longer: "Longer hair" },

  /* The one sentence that tells two services apart. The key is the two ids in alphabetical order, with a | between.
     A sentence with a price or a time in it is only true while those stay as they are, so "at" holds the numbers it
     was written for, [cents, minutes] of the first and the second. When one changes, the sentence is left out. */
  differences: {
    "haircut|haircut-beard": { text: "Haircut/Beard adds a beard line up for $5 more, in the same 30 minutes.", at: [[6000, 30], [6500, 30]] },
    "full-service|haircut": { text: "Full Service adds a wash and hot towel, and a beard line up if you need one. It takes an hour instead of 30 minutes.", at: [[8000, 60], [6000, 30]] },
    "haircut|scissor": { text: "Scissor Haircut is cut with scissors and includes a head wash and styling. It takes an hour.", at: [[6000, 30], [7500, 60]] },
    "haircut|kids": { text: "Any haircut of choice, for kids through high school. $10 less.", at: [[6000, 30], [5000, 30]] },
    "haircut|line-up": { text: "A Line Up only sharpens the hairline and nape. Choose Haircut if you want the length taken down." },
    "haircut-beard|line-up": { text: "A Line Up is just the hairline and nape. Haircut/Beard is a full cut with the beard lined up." },
    "full-service|haircut-beard": { text: "Full Service adds a wash and a hot towel and takes an hour. The beard line up is included if you need it.", at: [[8000, 60], [6500, 30]] },
    "early-bird|haircut": { text: "Any haircut of choice, at 6 AM on a Saturday. $40 more.", at: [[10000, 30], [6000, 30]] },
    "full-service|scissor": { text: "Both take an hour. Scissor Haircut is cut with scissors and styled; Full Service adds a hot towel and a beard line up if needed.", at: [[8000, 60], [7500, 60]] }
  },

  /* Not sure which one? Five plain answers, each with the service that fits and the one it is mixed up with.
     more: other services, each with the question that leads to it. */
  picker: [
    { id: "cut", label: "A haircut", services: ["haircut", "full-service"], more: [["kids", "Booking for a kid or student?"], ["scissor", "Want it cut with scissors only?"]] },
    { id: "cut-beard", label: "Haircut and beard", services: ["haircut-beard", "full-service"], more: [] },
    { id: "cleanup", label: "Just a cleanup", services: ["line-up", "haircut"], more: [] },
    { id: "early", label: "Early or after hours", services: ["early-bird", "haircut"], more: [] },
    { id: "unit", label: "A hair unit system", services: ["unit-consult"], more: [["unit-install", "Ready for the install?"], ["unit-reapply", "Already wearing one?"]] }
  ],

  /* ---- This site's own wiring ---- */

  // What the barber writes after a visit. toClient: the customer sees it under Your cuts.
  visitFields: [
    { id: "cut", label: "What we did", type: "long", toClient: true },
    { id: "next", label: "Next time", type: "long", toClient: true },
    { id: "chair", label: "Private note", type: "long", toClient: false }
  ],
  // How full the made-up calendar of the preview is. Half full leaves room for the two hours an installation takes.
  seed: { busy: 0.5 },
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },
  console: { ground: "#EDEFF0", ink: "#0B0B0C", accent: "#0B0B0C" }
};
