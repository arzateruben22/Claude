/* Every fact about the studio, once. The page, the booking, the emails and the owner's console all read it here.
   Slow Magnet is a made-up business: names, prices, hours, people and address are samples.

   How a set is put together:
     one line for the set    gel on her own nails, builder gel, extensions by length, or a fill
       finish                an option, for all ten nails. Solid and sheer cost nothing and have no option
       what comes off first  an option, one at most
     one line for each kind of art, with the number of nails as the quantity
   The color, the shape and which nail has which art are answers. They change no price: the art lines do.

   Photos to take for a real studio. None are listed, so none are missed on the page:
     the rack of swatches on the table, from above (3:2)
     a cat eye line being pulled, magnet and hand in the picture (4:5)
     each technician at the table, tools down (4:5)
     the front door from the parking lot (3:2) */
window.SHOP = (function () {
  "use strict";

  const day = ["10:00", "19:00"];

  /* The rack, in its order. The name is what is kept with a visit, so a name never changes once it is used.
     gel: the color itself. light: the metal in it. A sheer has cover, 0 clear to 1 solid. */
  function rack(family, rows) {
    return rows.map(function (row) {
      const color = { name: row[0], family: family, gel: row[1] };
      if (typeof row[2] === "string") color.light = row[2];
      if (typeof row[2] === "number") color.cover = row[2];
      return color;
    });
  }
  const solids = rack("solid", [
    ["Paper", "#f4f1ea"], ["Milk", "#efe3d3"], ["Oatmeal", "#d9c2a6"], ["Biscuit", "#c79d78"], ["Caramel", "#a9683a"], ["Cinnamon", "#87401f"],
    ["Cocoa", "#4d2618"], ["Espresso", "#24120d"], ["Black", "#0b0a0b"], ["Graphite", "#33353a"], ["Rain", "#8b929a"], ["Ballet", "#edc4bd"],
    ["Shell", "#e8a497"], ["Coral", "#ef6a4f"], ["Tomato", "#d92a14"], ["Signal red", "#b80d12"], ["Cherry", "#850610"], ["Wine cellar", "#4a0713"],
    ["Raspberry", "#b01048"], ["Hot pink", "#ee2a7c"], ["Mallow", "#e78fb4"], ["Lilac", "#bfa3da"], ["Grape", "#59277f"], ["Navy", "#0e1a4a"],
    ["Cobalt", "#1238c0"], ["Cornflower", "#6f97e6"], ["Sky", "#a9d0ec"], ["Lagoon", "#0a7f8c"], ["Jade", "#0b7a53"], ["Forest", "#0d3a24"],
    ["Pistachio", "#b3cf8a"], ["Pickle", "#76842a"], ["Butter", "#f4df8e"], ["Marigold", "#f0a30f"], ["Tangerine", "#ee6a0c"], ["Rust", "#a33a10"]
  ]);
  const colors = solids.concat(
    rack("cat-eye", [
      ["Pitch", "#0c0b0e", "#cfd3dc"], ["Slate", "#1b2027", "#a9c0d6"], ["Midnight", "#0d1748", "#6f9cff"], ["Harbor", "#082c52", "#58c0f0"],
      ["Peacock", "#033c46", "#35d8c8"], ["Bottle", "#06382a", "#6fe0a0"], ["Moss", "#1a2409", "#c3d968"], ["Olive", "#262008", "#e6cf6a"],
      ["Tobacco", "#2a1507", "#f0b061"], ["Ember", "#350d05", "#ff8a4a"], ["Oxblood", "#48060e", "#ff6b62"], ["Garnet", "#3a0416", "#ff5f8e"],
      ["Beet", "#33052c", "#f36bd2"], ["Fig", "#200a33", "#b98bff"], ["Iris", "#141040", "#8f94ff"], ["Smoke", "#3a3436", "#f0ddd6"],
      ["Rosewater", "#8a4f4c", "#ffe4dc"], ["Oat", "#86664a", "#fff0d2"], ["Pearl gray", "#7f7f86", "#ffffff"], ["Seafoam", "#3f7468", "#dcfff0"]
    ]),
    rack("chrome", [
      ["Mirror", "#e9ecf0", "#ffffff"], ["Pewter", "#8d9299", "#c9cdd3"], ["Gunmetal", "#4b5058", "#8f97a3"], ["Gold", "#d99a35", "#ffe2a0"],
      ["Champagne", "#d9b58c", "#fff0dc"], ["Copper", "#b8592c", "#ffb890"], ["Rose", "#d5777a", "#ffd6d0"], ["Claret", "#7d1a30", "#e27a92"],
      ["Violet", "#6a4bb0", "#d3b8ff"], ["Ice", "#7fb0d8", "#eaf7ff"], ["Teal", "#1f7f86", "#a5efe8"], ["Clover", "#2f7d45", "#bff0b8"]
    ]),
    rack("sheer", [
      ["Bare", "#f0c9b8", 0.28], ["Blush", "#e8a197", 0.42], ["Jelly red", "#c5141c", 0.66], ["Syrup", "#a8481a", 0.62], ["Tea", "#c08a58", 0.55],
      ["Plum jam", "#5a1536", 0.68], ["Grapefruit", "#ea8f97", 0.55], ["Peach", "#f3a679", 0.5], ["Fog", "#d6d3d4", 0.5],
      ["Lavender water", "#c6b2dd", 0.5], ["Sea glass", "#8fc9b6", 0.52], ["Milk bath", "#f6ece2", 0.62]
    ])
  );
  const nameOf = function (color) { return color.name; };

  const fingers = [["pinky", "little finger"], ["ring", "ring finger"], ["middle", "middle finger"], ["index", "index finger"], ["thumb", "thumb"]];
  const nails = fingers.map(function (f) { return { id: "l-" + f[0], name: "Left " + f[1] }; })
    .concat(fingers.slice().reverse().map(function (f) { return { id: "r-" + f[0], name: "Right " + f[1] }; }));

  const color = { id: "color", label: "Color", type: "choice", choices: colors.map(nameOf) };
  const shape = { id: "shape", label: "Shape", type: "choice", choices: [
    { id: "almond", name: "Almond" }, { id: "oval", name: "Oval" }, { id: "square", name: "Square" }, { id: "coffin", name: "Coffin" }] };
  const art = { id: "nails", label: "Art, nail by nail", type: "map", parts: nails,
    marks: [{ id: "french", name: "French edge" }, { id: "line", name: "Fine line" }, { id: "pearls", name: "Pearls" }] };
  const length = { id: "length", label: "Length you have on", type: "choice", choices: [
    { id: "own", name: "My own" }, { id: "short", name: "Short" }, { id: "medium", name: "Medium" }, { id: "long", name: "Long" }] };
  const reaction = { id: "reaction", label: "I’ve had a reaction to gel, acrylic or lash glue", type: "check" };

  const finish = { id: "finish", name: "Finish", max: 1, options: ["cat-eye", "chrome"] };
  const off = { id: "off", name: "What comes off first", max: 1, options: ["off-gel", "off-ext", "off-ours"] };

  return {
    id: "cat-eye", name: "Slow Magnet", trade: "spa", demo: true, preview: false,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+17145550171", phoneLabel: "(714) 555-0171", email: "studio@example.com",
    address: { line1: "210 Sample Street", city: "Tustin", region: "CA", postal: "92780" },
    texts: false,
    links: { manage: "account.html", account: "account.html", gift: "account.html", pay: "account.html" },

    hours: { 0: null, 1: null, 2: day, 3: day, 4: day, 5: day, 6: day },
    closed: ["2026-12-25", "2027-01-01", "2027-02-06"],
    hoursOn: { "2026-12-24": ["10:00", "15:00"], "2026-12-31": ["10:00", "16:00"] },

    // Every day each person works. `does` is what clients ask them for.
    resources: [
      { id: "linh", kind: "staff", name: "Linh", does: "Cat eye. She mixes two when one isn’t enough.",
        hours: { 0: null, 1: null, 2: day, 3: day, 4: day, 5: day, 6: day } },
      { id: "an", kind: "staff", name: "An", does: "French edges and fine lines.",
        hours: { 0: null, 1: null, 2: day, 3: null, 4: day, 5: day, 6: day } },
      { id: "paz", kind: "staff", name: "Paz", does: "Short nails and builder gel.",
        hours: { 0: null, 1: null, 2: null, 3: day, 4: day, 5: day, 6: ["10:00", "16:00"] } },
      { id: "colette", kind: "staff", name: "Colette", does: "Long sets, and pedicures.",
        hours: { 0: null, 1: null, 2: ["13:00", "19:00"], 3: day, 4: null, 5: day, 6: day } }
    ],

    // Price tables. mm: how far the nail reaches past the fingertip.
    variants: [
      { id: "length", name: "Length", choices: [
        { id: "short", name: "Short", addCents: 0, addMinutes: 0, mm: 6, inches: "1/4" },
        { id: "medium", name: "Medium", addCents: 1000, addMinutes: 15, mm: 13, inches: "1/2" },
        { id: "long", name: "Long", addCents: 2200, addMinutes: 30, mm: 19, inches: "3/4" }] },
      { id: "art", name: "Art", choices: [
        { id: "french", name: "French edge", addCents: 0, addMinutes: 0 },
        { id: "line", name: "Fine line", addCents: 100, addMinutes: 2 },
        { id: "pearls", name: "Pearls", addCents: 200, addMinutes: 2 }] },
      { id: "comes-off", name: "What comes off", choices: [
        { id: "gel", name: "Gel polish", addCents: 0, addMinutes: 0 },
        { id: "extensions", name: "Extensions or builder gel", addCents: 1500, addMinutes: 20 }] }
    ],

    services: [
      { id: "soft-gel", group: "Sets", name: "Soft gel extensions", desc: "Full tips in soft gel, sized to each nail.", minutes: 90, priceCents: 7000,
        mode: "appointment", variants: ["length"], groups: [finish, off], questions: [color, shape, art, reaction], forms: ["new-set"], againDays: 21 },
      { id: "fill", group: "Sets", name: "Fill a set of ours", desc: "New gel at the base and a new color on all ten. Any length, once a set, up to four weeks old.", minutes: 75, priceCents: 6200,
        mode: "appointment", groups: [finish], questions: [length, color, shape, art, reaction], againDays: 21 },
      { id: "own-gel", group: "Sets", name: "Gel on your own nails", desc: "Shape, cuticles, two coats and a top coat.", minutes: 60, priceCents: 4800,
        mode: "appointment", groups: [finish, off], questions: [color, shape, art, reaction], againDays: 21 },
      { id: "own-builder", group: "Sets", name: "Builder gel on your own nails", desc: "A harder layer under the color, for nails that split.", minutes: 75, priceCents: 6500,
        mode: "appointment", groups: [finish, off], questions: [color, shape, art, reaction], forms: ["new-set"], againDays: 21 },
      { id: "pedicure", group: "Feet", name: "Gel pedicure", desc: "Soak, heels, cuticles, gel in any solid color.", minutes: 50, priceCents: 5800,
        mode: "appointment", options: ["off-toes"], againDays: 28, questions: [
          { id: "toes", label: "Toe color", type: "choice", choices: solids.map(nameOf) },
          { id: "feet", label: "I have diabetes, or poor circulation in my feet", type: "check" }] },
      { id: "repair", group: "Repairs", name: "Fix a broken nail", desc: "Ours or anyone’s. Any length, matched as closely as we can.", minutes: 10, priceCents: 800,
        mode: "appointment", qty: { min: 1, max: 5, label: "nails" }, questions: [color] },
      { id: "first-week", group: "Repairs", name: "Fix one that broke in its first week", desc: "Free, when we did the set in the last seven days.", minutes: 10, priceCents: 0,
        mode: "appointment", qty: { min: 1, max: 5, label: "nails" }, policy: { type: "none" } },
      { id: "take-off", group: "Repairs", name: "Take it off, nothing new", desc: "Soaked and filed off, then shape, cuticles and oil.", minutes: 20, priceCents: 2000,
        mode: "appointment", variants: ["comes-off"] },
      { id: "art", group: "Sets", name: "Art by the nail", desc: "Added to a set. The price is for one nail.", minutes: 3, priceCents: 400,
        mode: "appointment", variants: ["art"], qty: { min: 1, max: 10, label: "nails" }, questions: [art] }
    ],
    options: [
      { id: "cat-eye", name: "Cat eye", priceCents: 1500, minutes: 10 },
      { id: "chrome", name: "Chrome", priceCents: 2000, minutes: 15 },
      { id: "off-gel", name: "Take off gel polish", priceCents: 1500, minutes: 15 },
      { id: "off-ext", name: "Take off extensions or builder gel", priceCents: 2500, minutes: 30 },
      { id: "off-ours", name: "Take off ours", priceCents: 0, minutes: 20 },
      { id: "off-toes", name: "Take off old gel, toes", priceCents: 1000, minutes: 10 }
    ],

    // ---- What the page draws and says. The prices are not in here: they are above.

    colors: colors,
    // The four families of the rack. option: what goes on the line for it, null when it costs nothing. start: the color the rack goes to.
    finishes: [
      { id: "solid", name: "Solid", option: null, start: "Cherry" },
      { id: "cat-eye", name: "Cat eye", option: "cat-eye", start: "Peacock" },
      { id: "chrome", name: "Chrome", option: "chrome", start: "Gold" },
      { id: "sheer", name: "Sheer", option: null, start: "Bare" }
    ],
    // The four lengths, shortest first. What is chosen here decides the service. mm is on the length table; her own nails are as long as they are.
    lengths: [
      { id: "own", name: "My own", service: "own-gel", choice: null, shape: "oval" },
      { id: "short", name: "Short", service: "soft-gel", choice: "short", shape: "almond" },
      { id: "medium", name: "Medium", service: "soft-gel", choice: "medium", shape: "almond" },
      { id: "long", name: "Long", service: "soft-gel", choice: "long", shape: "almond" }
    ],
    // What is on her nails today. option: what goes on the line. fill: she is asked whether to fill it or start over.
    today: { ask: "What’s on your nails today?", answers: [
      { id: "nothing", name: "Nothing", option: null },
      { id: "gel", name: "Gel polish", option: "off-gel" },
      { id: "extensions", name: "Extensions or builder gel", option: "off-ext" },
      { id: "ours", name: "A set of yours", option: "off-ours", fill: "fill" }
    ] },
    // The set on the first screen before anybody chooses.
    first: { length: "medium", color: "Peacock", shape: "almond", nails: { "l-ring": "pearls", "r-ring": "pearls" }, today: "nothing" },

    // What people ask on the phone.
    asks: [
      { id: "last", q: "How long does it last?", a: "Two to three weeks on your own nails. Extensions want a fill at three weeks. We fill a set once, up to four weeks old. After that it comes off and you get a new one." },
      { id: "breaks", q: "What if one breaks?", a: "In the first seven days we fix it free. After that it’s $8 a nail, about ten minutes each. Don’t glue it, it makes the fix longer." },
      { id: "picture", q: "Can I bring a picture?", a: "Yes. Match the length and the finish on this page and that’s your price. When you’ve booked, add up to three pictures. Only the studio sees them." },
      { id: "other", q: "Do you take off someone else’s work?", a: "Yes. With a new set, gel polish is $15 and extensions or builder gel are $25. Our own comes off free. We don’t fill sets from another studio." },
      { id: "late", q: "I’m running late.", a: "Come anyway. Up to 15 minutes, nothing changes. After that we leave out the art, take it off the price, and still finish the set. Past 30 minutes we do what still fits, or find you another time and move your $30 there." },
      { id: "cancel", q: "I need to cancel.", a: "Use the link in your email. Up to 24 hours before, your $30 comes back, or you can move the visit instead. After that we keep it." }
    ],

    // Six visits of a sample client, in the shape the account gives past visits, so one function draws both.
    // When: the last such weekday that is at least so many weeks ago.
    sampleClient: { firstName: "Dana", visits: [
      { id: "set-6", weeks: 2, dow: 4, time: "14:30", resourceId: "linh",
        lines: [{ id: "soft-gel", variants: { length: "medium" }, options: ["cat-eye", "off-ours"] }, { id: "art", qty: 2, variants: { art: "pearls" } }],
        answers: { color: "Peacock", shape: "almond", nails: { "l-ring": "pearls", "r-ring": "pearls" } },
        visit: [{ id: "next", label: "For next time", type: "long", value: "Left thumb is growing back well. Same size tip next time." }] },
      { id: "set-5", weeks: 5, dow: 4, time: "16:15", resourceId: "linh",
        lines: [{ id: "soft-gel", variants: { length: "long" }, options: ["cat-eye", "off-ours"] }],
        answers: { color: "Garnet", shape: "almond" },
        visit: [{ id: "color", label: "Color, if it changed at the table", type: "text", value: "Oxblood" }] },
      { id: "set-4", weeks: 8, dow: 5, time: "11:00", resourceId: "paz",
        lines: [{ id: "soft-gel", variants: { length: "short" }, options: ["off-ours"] }],
        answers: { color: "Tomato", shape: "square" }, visit: [] },
      { id: "set-3", weeks: 11, dow: 6, time: "10:15", resourceId: "an",
        lines: [{ id: "fill", options: ["chrome"] }],
        answers: { length: "medium", color: "Gold", shape: "almond" }, visit: [] },
      { id: "set-2", weeks: 14, dow: 6, time: "13:00", resourceId: "an",
        lines: [{ id: "soft-gel", variants: { length: "medium" }, options: ["off-gel"] }, { id: "art", qty: 10, variants: { art: "french" } }],
        answers: { color: "Bare", shape: "almond", nails: nails.reduce(function (all, nail) { all[nail.id] = "french"; return all; }, {}) }, visit: [] },
      { id: "set-1", weeks: 17, dow: 3, time: "12:00", resourceId: "paz",
        lines: [{ id: "own-gel" }, { id: "pedicure" }],
        answers: { color: "Signal red", shape: "oval", toes: "Signal red" }, visit: [] }
    ] },

    // ---- Money and terms

    tips: { percents: [18, 20, 25] },
    booking: { slotMinutes: 15, leadMinutes: 60, horizonDays: 42, holdMinutes: 10, moves: 2, contact: "email", maxUpcoming: 3,
      pictures: { max: 3, ask: "Pictures of what you want" } },
    // A repair or taking gel off is too small for a deposit.
    policy: { type: "deposit", depositCents: 3000, cancelHours: 24, graceMinutes: 15, lateFee: "deposit", noShow: "deposit", under: { cents: 4000, type: "none" } },
    gift: { amountsCents: [5000, 8000, 12000], minCents: 2500, maxCents: 30000,
      designs: [{ id: "peacock", name: "Peacock" }, { id: "tomato", name: "Tomato" }, { id: "champagne", name: "Champagne" }], expiresDays: null },
    codes: [{ code: "FIRSTSET", cents: 1000, on: "booking", minCents: 6000, once: true }],

    forms: [{ id: "new-set", name: "Four questions before a new set", version: 1, sign: false, fields: [
      { id: "allergies", label: "Any allergies? Write none if none.", type: "long", required: true },
      { id: "sore", label: "Is anything on your hands sore, cut or infected right now?", type: "check", required: false },
      { id: "hands", label: "What your hands do most days", type: "choice", choices: ["Type", "Lift or build", "Wash and clean", "Care for patients", "Play an instrument"], required: false },
      { id: "lift", label: "Do sets usually lift or pop off on you?", type: "check", required: false }
    ] }],
    visitFields: [
      { id: "color", label: "Color, if it changed at the table", type: "text", toClient: true },
      { id: "sizes", label: "Tip sizes, thumb to little finger", type: "text", toClient: false },
      { id: "next", label: "For next time", type: "long", toClient: true }
    ],
    preferences: [{ id: "quiet", label: "I’d rather not talk" }, { id: "no-drill", label: "No electric file near my own nails" }],

    // The sample clients: what they type (words) and what the studio wrote after a visit (answers, by field and service). Only the demo reads it.
    seed: { busy: 0.36, clients: 60, gifts: 6, waits: 1, skip: ["art"],
      words: {
        repair: ["Right index, a car door.", "It broke at the corner, I still have the tip.", "The left thumb. I play guitar tonight."], "first-week": ["The ring finger popped off in the shower.", "It’s only the tip of one."],
        pedicure: ["I’ll wear sandals.", "I’ll bring a photo of the color.", "No scrub on the left heel, please."], "take-off": ["I need a break for a month.", "Please go easy, they’re thin."],
        "*": ["I’ll bring a photo of the color.", "The same shape as last time, please.", "Shorter than last time, I started climbing.", "It’s for a wedding on Saturday.", "First time here. A friend sent me.", "I type all day, so not too long.", "I may be five minutes late, I come by bus."]
      },
      answers: {
        sizes: { "soft-gel": ["1, 5, 4, 6, 9", "2, 6, 5, 7, 9", "0, 4, 3, 5, 8", "3, 6, 5, 7, 9", "1, 4, 4, 5, 8"] },
        nails: [],
        next: {
          "soft-gel": ["One size up on the right thumb.", "Left ring lifted at the side. More prep there.", "Wants them a little shorter.", "Same tips and shape again."],
          fill: ["Third week, held well. Next time a new set.", "One tip was loose, replaced it. Look at the left index first."],
          "own-gel": ["Nails are thin at the tips. Offer builder gel.", "Dry cuticles. The oil went home with the client.", "Same shape again."],
          "own-builder": ["Growing out nicely. No splits this time.", "Thinner layer on the little fingers."],
          pedicure: ["Heels need ten minutes more.", "Same color again."],
          repair: ["Look at the index finger, it broke twice in the same place.", "File the corners rounder.", "The whole set is due in a week."], "first-week": ["Broke at the free edge. File that one shorter."],
          "take-off": ["Wants two weeks bare, then a new set."]
        }
      } },
    console: { accent: "#0B4F57", ink: "#33170C", ground: "#FBEFE6", mark: null },
    demoPin: "2468",
    live: null
  };
})();
