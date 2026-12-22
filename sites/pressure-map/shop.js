/* Rhomboid: every business fact, once. The business is made up and so is everything here.

   Where to change things
     prices, lengths     services        add-ons          options
     hours, days off     hours, closed   who works when   resources
     fees and terms      policy          marks to minutes map
     the drawing         FIGURE          (the site and the owner's console draw from the same paths)

   Photos. None are set, so none are shown. Good ones to take, and the field that shows them:
     the studio's own paper chart on a clipboard, from above, 1:1                photos.chart
     each therapist at the table, hands in frame, plain wall, 4:5                 resources[].photo
     a treatment room with the table made up, 3:2                                photos.room
     the front door from the street, 3:2                                         photos.door
   A photo is { src, width, height, alt }. Leave a field out and its place is not there. */
(function () {
  "use strict";

  /* ---------- the figure ----------
     One lay figure in a 390 by 500 box, the same for every customer. Only the left half of a pair is written down;
     the right half is its mirror at x = 390 - x. */

  const HEAD = "M195 13Q214.5 13 214.5 36Q214.5 51 206 60.5Q195 69 184 60.5Q175.5 51 175.5 36Q175.5 13 195 13Z";
  const NECK = "M184.5 60.9Q195 69 205.5 60.9Q206 75 212 81L178 81Q184 75 184.5 60.9Z";
  const SHOULDER = "M177 84L193.5 84L193.5 117L139 117Q131 108 135 100Q139 94 148 91.5Q166 89 177 84Z";
  const CHEST = "M139 120L251 120Q249 146 245 167L145 167Q141 146 139 120Z";
  const RIBS = "M145.5 170L244.5 170Q243 194 241 213L149 213Q147 194 145.5 170Z";
  const WAIST = "M149 216L241 216Q240 232 245 249L145 249Q150 232 149 216Z";
  const HIP = "M144.5 252L193.5 252L193.5 306L147 303Q138 280 144.5 252Z";
  const THIGH = "M147 306L193 309Q192.5 352 187 392L154 392Q146 350 147 306Z";
  const SHIN = "M154 395L187 395Q190 428 181 457L162 457Q149 428 154 395Z";
  const FOOT = "M163 460L180.5 460Q184 468 181 475Q172 478 160 482Q148 484 147.5 478Q148 473 156 468Q161 465 163 460Z";
  const ARM = "M119.5 131Q122 121 131 121Q140 122 139.5 133L129.5 205Q128 211 121 210Q113 209 113 202Z" +
              "M112.5 215Q113 212 121 213Q129 214 128.5 219L118 286Q117 290 111.5 289Q106 288 106 284Z";
  const HAND = "M105.5 293Q111 291 117 293.5Q119 303 116.5 313Q113 323 107.5 322Q101 320 101.5 309Q102 300 105.5 293Z";

  /* The same path on the other side. Works because every number in these paths is an x followed by its y. */
  function mirror(d) {
    let isX = false;
    return d.replace(/[\d.]+/g, function (number) {
      isX = !isX;
      return isX ? String(Math.round((390 - Number(number)) * 10) / 10) : number;
    });
  }

  /* at: where the mark goes. give: how far the pressing spreads. label: where the name sits, side and height, and where its line ends. */
  function one(id, name, d, x, y, give, label) {
    return { id: id, name: name, d: d, at: [[x, y]], give: give, label: label };
  }
  function pair(id, name, d, x, y, give, label) {
    return { id: id, name: name, d: d + mirror(d), at: [[x, y], [390 - x, y]], give: give, label: label };
  }

  const ARMS = pair("arms", "Arms", ARM, 126, 166, 9, ["right", 152, 273, 158]);
  const HANDS = pair("hands", "Hands", HAND, 110, 307, 6, ["right", 320, 290, 312]);
  const FEET = pair("feet", "Feet", FOOT, 166, 471, 6, ["left", 470, 146, 475]);

  let spine = "";
  for (let y = 86; y < 247; y += 6) spine += "M195 " + y + "v2";
  const FRONT_LINES = "M188 92Q170 96 154 94M202 92Q220 96 236 94" +                        // collarbones
                      "M193.4 232a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0" +               // navel
                      "M162 386q8 -5 16 0M212 386q8 -5 16 0";                               // kneecaps

  const FIGURE = {
    views: [
      { id: "back", name: "Back", viewBox: "0 0 390 500", outline: spine, parts: [
        one("head", "Head", HEAD, 195, 38, 11, ["right", 36, 217, 38]),
        one("neck", "Neck", NECK, 195, 72.5, 7, ["left", 76, 180, 74]),
        pair("shoulders", "Shoulders", SHOULDER, 165, 103, 13, ["right", 98, 257, 102]),
        one("upper-back", "Upper back", CHEST, 195, 143, 13, ["left", 140, 141, 143]),
        ARMS,
        one("mid-back", "Mid back", RIBS, 195, 191, 13, ["right", 202, 244, 194]),
        one("low-back", "Low back", WAIST, 195, 232, 13, ["left", 232, 147, 232]),
        pair("hips", "Hips", HIP, 169, 278, 13, ["right", 276, 248, 278]),
        HANDS,
        pair("hamstrings", "Hamstrings", THIGH, 170, 350, 13, ["left", 350, 147, 350]),
        pair("calves", "Calves", SHIN, 171, 424, 13, ["right", 428, 240, 426]),
        FEET
      ] },
      { id: "front", name: "Front", viewBox: "0 0 390 500", outline: FRONT_LINES, parts: [
        one("jaw", "Jaw", HEAD, 195, 50, 8, ["right", 36, 214, 47]),
        one("front-neck", "Neck", NECK, 195, 72.5, 7, ["left", 76, 180, 74]),
        pair("front-shoulders", "Shoulders", SHOULDER, 165, 104, 13, ["right", 98, 257, 102]),
        one("chest", "Chest", CHEST, 195, 143, 13, ["left", 140, 141, 143]),
        ARMS,
        one("ribs", "Ribs", RIBS, 195, 191, 13, ["right", 202, 244, 194]),
        one("stomach", "Stomach", WAIST, 195, 232, 13, ["left", 232, 147, 232]),
        pair("hip-flexors", "Hip flexors", HIP, 169, 278, 13, ["right", 276, 248, 278]),
        HANDS,
        pair("quads", "Quads", THIGH, 170, 350, 13, ["left", 350, 147, 350]),
        pair("shins", "Shins", SHIN, 171, 424, 13, ["right", 428, 240, 426]),
        FEET
      ] }
    ],
    // The four marks of the key. push: how far the lines give, in units of the drawing.
    marks: [
      { id: "light", name: "Light", fill: "#FBE8A2", rings: [4.5], push: 5, minutes: 15, says: "Light: gliding and easy. Nothing sore tomorrow." },
      { id: "firm", name: "Firm", fill: "#F6D568", rings: [2.8, 6], push: 10, minutes: 15, says: "Firm: slow and steady. You feel it working." },
      { id: "deep", name: "Deep", fill: "#F2C12E", rings: [5.2, 8], dot: 2.4, push: 16, minutes: 20, says: "Deep: slow, into the knot. Maybe sore tomorrow." },
      { id: "avoid", name: "Avoid", fill: null, rings: [], cross: true, push: 0, minutes: 0, says: "Avoid: we stay off it. Injury or ticklish." }
    ]
  };

  /* In a list there is no picture beside a name, so the two that are on both sides say which. */
  const IN_A_LIST = { "front-neck": "Front of neck", "front-shoulders": "Front of shoulders" };
  const PARTS = [];
  FIGURE.views.forEach(function (view) {
    view.parts.forEach(function (part) {
      if (PARTS.some(function (known) { return known.id === part.id; })) return;
      PARTS.push({ id: part.id, name: IN_A_LIST[part.id] || part.name });
    });
  });

  const MAP = {
    id: "map", label: "Where, and how firm", type: "map", required: false, parts: PARTS,
    marks: FIGURE.marks.map(function (mark) { return { id: mark.id, name: mark.name }; }),
    figure: FIGURE
  };
  const NOTE = { id: "note", label: "One side only, an injury, a surgery?", type: "long", required: false };

  /* ---------- what is sold ---------- */

  const BREAK = { before: 0, after: 15 };

  function massage(minutes, cents) {
    return { id: "massage-" + minutes, name: "Massage, " + minutes + " minutes", group: "Massage", minutes: minutes, priceCents: cents,
             mode: "appointment", buffer: BREAK, options: ["cupping", "stones", "scalp"], questions: [MAP, NOTE] };
  }

  const WEEKDAY = ["09:00", "20:00"];
  const WEEKEND = ["09:00", "18:00"];

  window.SHOP = {
    id: "pressure-map", name: "Rhomboid", trade: "spa", demo: true, preview: false,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+13105550164", phoneLabel: "(310) 555-0164", email: null,
    address: { line1: "3327 Orrin Street", city: "Culver City", region: "CA", postal: "90232" },
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=3327%20Orrin%20Street%2C%20Culver%20City%2C%20CA%2090232",
    texts: false,
    // ?visits makes "My visits" an address of its own. Without it, someone who has one booking open could not get there from it.
    links: { manage: "account.html", account: "account.html?visits", pay: "account.html" },

    hours: { 0: WEEKEND, 1: WEEKDAY, 2: WEEKDAY, 3: WEEKDAY, 4: WEEKDAY, 5: WEEKDAY, 6: WEEKEND },
    closed: ["2026-12-25"],

    // Each person's hours list every day they work. A day that is null is a day off.
    // about: the line under the name. camtc: the certificate number, which California has a therapist show in advertising.
    resources: [
      { id: "dana", kind: "staff", name: "Dana", about: "Deep work on necks and shoulders.", camtc: null,
        hours: { 0: null, 1: null, 2: WEEKDAY, 3: WEEKDAY, 4: WEEKDAY, 5: WEEKDAY, 6: WEEKEND } },
      { id: "luis", kind: "staff", name: "Luis", about: "Runners, lifters and stretching.", camtc: null,
        hours: { 0: null, 1: WEEKDAY, 2: WEEKDAY, 3: WEEKDAY, 4: WEEKDAY, 5: WEEKDAY, 6: null } },
      { id: "kris", kind: "staff", name: "Kris", about: "Prenatal and lighter pressure.", camtc: null,
        hours: { 0: WEEKEND, 1: null, 2: null, 3: WEEKDAY, 4: WEEKDAY, 5: WEEKDAY, 6: WEEKEND } }
    ],

    services: [
      massage(30, 7500),
      massage(60, 13000),
      massage(90, 18500),
      massage(120, 24000),
      { id: "prenatal-60", name: "Prenatal massage", group: "Other sessions", desc: "Side-lying, from the second trimester.", minutes: 60, priceCents: 14000,
        mode: "appointment", buffer: BREAK, resources: ["kris", "dana"], questions: [NOTE] },
      { id: "stretch-30", name: "Table stretch", group: "Other sessions", desc: "Clothed, no oil.", minutes: 30, priceCents: 7000,
        mode: "appointment", buffer: BREAK, resources: ["luis", "dana"], questions: [NOTE] }
    ],
    // These happen inside the session, so they add no minutes.
    options: [
      { id: "cupping", name: "Cupping", priceCents: 2000, minutes: 0 },
      { id: "stones", name: "Hot stones", priceCents: 2500, minutes: 0 },
      { id: "scalp", name: "Scalp oil", priceCents: 1500, minutes: 0 }
    ],
    tips: { percents: [18, 20, 22] },

    booking: { slotMinutes: 30, leadMinutes: 60, horizonDays: 45, holdMinutes: 10, moveHours: 24, moves: 3, contact: "email" },
    policy: { type: "card", cancelHours: 24, graceMinutes: 15, lateFee: { percent: 50 }, noShow: { percent: 100 } },

    // How marks turn into a length. Each marked part needs the minutes its pressure has in FIGURE.marks, a pair counts once.
    // fits: up to this many minutes of close work goes in this session; null is everything above.
    map: { fits: [[30, "massage-60"], [60, "massage-90"], [null, "massage-120"]], none: "massage-60", keepDays: 30 },

    // What a therapist writes down after a visit. For staff only.
    visitFields: [
      { id: "said", label: "What they said", type: "long", toClient: false },
      { id: "found", label: "What I found", type: "long", toClient: false },
      { id: "did", label: "What I did", type: "long", toClient: false },
      { id: "next", label: "Next time", type: "long", toClient: false }
    ],
    // The sample clients: what they type (words), what they mark and what the therapist wrote. All the lists for a massage read across: the first of each is one visit. Only the demo reads it.
    seed: { busy: 0.45, clients: 40, gifts: 0, waits: 1,
      words: ["I sit at a desk all day.", "Training for a half marathon, so mostly legs.", "Please keep the talking short.", "I’m ticklish on the feet.", "I may be five minutes late, parking.", "Back from a long flight.", "Same as last time, that helped."],
      answers: {
        map: [{ shoulders: "firm", neck: "firm" }, { "low-back": "deep", hips: "firm", stomach: "avoid" }, { calves: "firm", hamstrings: "firm", feet: "light" }, { head: "light", neck: "light", shoulders: "firm" }],
        note: { "prenatal-60": ["Twenty-two weeks. Left hip hurts at night."], "stretch-30": ["Tight hamstrings, nothing injured."],
          "*": ["Mostly the right side.", "More on the left. No injury.", "Knee surgery two years ago, all healed.", "No injuries, only headaches."] },
        said: { "prenatal-60": ["Hips ache by the evening. Sleeps on the left."], "stretch-30": ["Stiff after sitting. No pain."],
          "*": ["Stiff neck since Monday, worse on the right.", "Low back aches after driving.", "Calves cramp after long runs.", "Headaches in the afternoon, two this week."] },
        found: { "prenatal-60": ["Left hip tighter than the right."], "stretch-30": ["Hamstrings short on both sides."],
          "*": ["Right shoulder sits higher. Tight between the blades.", "Both hips tight, the left one more.", "Knots in both calves, low on the outside.", "Tight at the base of the skull."] },
        did: { "prenatal-60": ["Side-lying, both sides. Light on the legs."], "stretch-30": ["Hamstrings, hips and chest, three rounds each."],
          "*": ["Slow work on the right shoulder and neck. No oil on the scalp.", "Low back and hips, firm. Eased off on the left.", "Calves and hamstrings, then feet, light.", "Neck and base of the skull, light. Shoulders firm."] },
        next: { "prenatal-60": ["Same position. An extra pillow under the knee."], "stretch-30": ["Start with the hips."],
          "*": ["Start with the right shoulder.", "More time on the left hip.", "Ask how the race went.", "Ask about the headaches first."] }
      } },
    console: { accent: "#1B1D1F", ink: "#1B1D1F", ground: "#FBFCFD", mark: "img/mark.svg" },
    demoPin: "2468",
    live: null
  };
})();
