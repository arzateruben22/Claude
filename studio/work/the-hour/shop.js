/* Every fact about the shop, once. The page, the booking, the emails and the owner's console all read it here.
   Back by One is a made-up business: names, prices, hours, people and address are samples.

   Two rules of this shop:
     steps    every facial is built from the same seven steps, in this order, each a multiple of five minutes. The steps of a
              facial add up to its minutes. app.js checks both when the page loads.
     also     what sets a facial apart from the others of the same length, in a few words. It follows "30 minutes, ".

   Photos: none yet, so none are listed, and the page leaves no gap for them. The ones worth taking:
     the four chairs in a row from the door, in daylight (3:2)
     each esthetician at their chair, tools down (4:5)
     a cart from above with the seven products in order, left to right (3:2)
     the door from the pavement at noon (3:2) */
window.SHOP = (function () {
  "use strict";

  const day = ["10:00", "19:00"], saturday = ["10:00", "16:00"];
  const mask = ["red-light", "hands"];                  // both happen while the mask is on

  function facial(id, group, name, minutes, priceCents, desc, also, steps, more) {
    return Object.assign({
      id: id, group: group, name: name, minutes: minutes, priceCents: priceCents, desc: desc, also: also, steps: steps,
      mode: "appointment", buffer: { before: 0, after: 5 },
      options: steps.some(function (step) { return step[0] === "mask"; }) ? mask : []
    }, more);
  }

  return {
    id: "the-hour", name: "Back by One", trade: "spa", demo: true, preview: false,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+13105550127", phoneLabel: "(310) 555-0127", email: null,
    address: { line1: "1131 Halyard Street", city: "El Segundo", region: "CA", postal: "90245" },
    texts: false,
    links: { manage: "account.html", account: "account.html", pay: "account.html" },

    hours: { 0: null, 1: day, 2: day, 3: day, 4: day, 5: day, 6: saturday },
    closed: ["2026-12-25", "2027-01-01"],
    hoursOn: { "2026-12-24": ["10:00", "14:00"] },

    // Every day each person works. A day left out, or null, is a day off. `does` is what they are known for.
    resources: [
      { id: "noor", kind: "staff", name: "Noor", does: "Extractions.",
        hours: { 0: null, 1: day, 2: day, 3: day, 4: day, 5: day, 6: null } },
      { id: "beatriz", kind: "staff", name: "Beatriz", does: "Peels.",
        hours: { 0: null, 1: day, 2: day, 3: day, 4: day, 5: null, 6: saturday } },
      { id: "cass", kind: "staff", name: "Cass", does: "Face massage.",
        hours: { 0: null, 1: null, 2: day, 3: day, 4: day, 5: day, 6: saturday } },
      { id: "tomas", kind: "staff", name: "Tomas", does: "Does all of them.",
        hours: { 0: null, 1: null, 2: null, 3: day, 4: day, 5: day, 6: saturday } }
    ],

    // The seven steps: `name` is what stands on the clock (seven letters at most), `line` what happens in it.
    steps: [
      { id: "wash", name: "Wash", line: "Makeup and sunscreen off, twice if it needs it." },
      { id: "steam", name: "Steam", line: "Five minutes, so the next part hurts less." },
      { id: "extract", name: "Extract", line: "By hand, only what’s ready." },
      { id: "peel", name: "Peel", line: "A mild fruit or milk acid. It tingles. Your skin won’t flake after." },
      { id: "mask", name: "Mask", line: "Clay or gel, whichever you need that day." },
      { id: "massage", name: "Massage", line: "Jaw, temples, neck." },
      { id: "spf", name: "SPF", line: "Sunscreen, always last." }
    ],

    // In order of length. The first of a length is the one the page suggests; `suggest: false` is never suggested first.
    services: [
      facial("light-peel", "In 20 minutes", "Light peel", 20, 6400, "A mild acid, off again in minutes.",
        "a peel, no mask", [["wash", 5], ["peel", 10], ["spf", 5]], { forms: ["skin"] }),
      facial("quick-mask", "In 20 minutes", "Quick mask", 20, 5200, "For the day before something.",
        "a mask, no peel", [["wash", 5], ["mask", 10], ["spf", 5]]),
      facial("extraction-30", "In 30 minutes", "Extraction facial", 30, 7200, "Steam, then ten minutes of extractions.",
        "with extractions", [["wash", 5], ["steam", 5], ["extract", 10], ["mask", 5], ["spf", 5]], { againDays: 28 }),
      facial("face-massage", "In 30 minutes", "Face massage", 30, 6800, "Jaw, temples and neck. No extractions.",
        "no extractions", [["wash", 5], ["massage", 20], ["spf", 5]]),
      facial("teen-30", "In 30 minutes", "Under 18", 30, 5800, "The extraction facial, gentler. A parent stays the first time.",
        "for anyone under 18", [["wash", 5], ["steam", 5], ["extract", 10], ["mask", 5], ["spf", 5]], { againDays: 28, suggest: false }),
      facial("peel-massage-45", "In 45 minutes", "Peel and massage", 45, 10800, "The extraction facial, plus a peel and a face massage.",
        "a peel and a massage too", [["wash", 5], ["steam", 5], ["extract", 10], ["peel", 5], ["mask", 5], ["massage", 10], ["spf", 5]], { forms: ["skin"] }),
      facial("extraction-45", "In 45 minutes", "Long extraction facial", 45, 9800, "Twice the extractions. No peel.",
        "twice the extractions", [["wash", 5], ["steam", 10], ["extract", 20], ["mask", 5], ["spf", 5]], { againDays: 28 }),
      facial("whole-hour", "The whole hour", "The whole hour", 60, 13800, "All seven steps, with longer on each.",
        "all seven steps", [["wash", 5], ["steam", 5], ["extract", 15], ["peel", 10], ["mask", 10], ["massage", 10], ["spf", 5]],
        { forms: ["skin"], policy: { depositCents: 2500 } })
    ],
    options: [
      { id: "red-light", name: "Red light", priceCents: 2000, minutes: 0, desc: "Ten minutes under an LED panel, while the mask is on." },
      { id: "hands", name: "Hand massage", priceCents: 1500, minutes: 0, desc: "While the mask is on." }
    ],

    tips: { percents: [18, 20, 25] },
    booking: { slotMinutes: 15, leadMinutes: 10, horizonDays: 30, holdMinutes: 10, moveHours: 1, moves: 2, contact: "email" },
    policy: { type: "deposit", depositCents: 1500, cancelHours: 2, graceMinutes: 5, lateFee: "deposit", noShow: "deposit" },

    forms: [{ id: "skin", name: "Four questions before a peel", version: 1, sign: false, fields: [
      { id: "retinol", label: "Used retinol or tretinoin in the last 3 days?", type: "check", required: false },
      { id: "accutane", label: "Taken isotretinoin (Accutane) in the last 6 months?", type: "check", required: false },
      { id: "wax", label: "Waxed your face in the last 2 days?", type: "check", required: false },
      { id: "allergies", label: "Any allergies? Write none if none.", type: "long", required: true }
    ] }],
    visitFields: [
      { id: "skin", label: "Skin today", type: "long", toClient: false },
      { id: "used", label: "What we used", type: "long", toClient: true },
      { id: "next", label: "Next time", type: "long", toClient: true }
    ],
    preferences: [{ id: "quiet", label: "I’d rather not talk" }, { id: "no-scent", label: "Fragrance-free products" }],

    // The sample clients: what they type (words) and what we wrote after a visit (answers, by field and service). Only the demo reads it.
    seed: { busy: 0.35, clients: 45, gifts: 0, waits: 1,
      words: ["I have a meeting right after, so I can’t run over.", "Photos on Friday. Nothing that leaves me red, please.", "First facial ever.", "Please skip the fragrance.", "My chin is breaking out again.", "I wear contacts.", "I jumped off a call, I may be two minutes late.", "Same as last time."],
      answers: {
        skin: { "teen-30": ["Clogged on the forehead, calm elsewhere."], "face-massage": ["Tight jaw, more on the left."], "*": ["Dry on the cheeks, shiny on the forehead.", "Clogged around the nose, calm elsewhere.", "Two sore spots on the chin. Left them alone.", "A little red on arrival, from the walk here."] },
        used: { "light-peel": ["Lactic acid, eight minutes. Sunscreen."], "quick-mask": ["Clay on the forehead, cream on the cheeks."], "face-massage": ["Unscented oil, sunscreen."], "peel-massage-45": ["Steam, a mild peel, cooling mask, sunscreen."],
          "whole-hour": ["Steam, a mild peel, cream mask, unscented oil, sunscreen."], "*": ["Steam, clay mask, sunscreen.", "Steam, cooling mask, sunscreen."] },
        next: { "light-peel": ["No retinol for three days before. Then ten minutes."], "quick-mask": ["The day before the photos again."], "face-massage": ["Start with the jaw."], "teen-30": ["Every six weeks is enough."],
          "*": ["Same again in four weeks.", "Look at the chin first.", "Try the light peel, if there was no retinol."] }
      } },
    console: { accent: "#3A1230", ink: "#3A1230", ground: "#FFF4E6", mark: null },
    demoPin: "2468",
    live: null
  };
})();
