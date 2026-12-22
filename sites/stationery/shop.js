/* Marchbank: every fact the site states, once. A made-up business. Prices are in cents.

   Change a price, an hour or a policy here and it changes everywhere: the page, the card, the owner's console.
   The HTML repeats names, prices and hours for visitors without JavaScript. After a change run
     node sites/core/tools/check-static.mjs sites/stationery
   and it names every line of the HTML that no longer agrees.

   Ids never change once a visit or a card has been sold with them. */
(function (root) {
  "use strict";

  const ONE = { mode: "appointment", resourceKind: "room", buffer: { before: 0, after: 15 }, options: ["scalp", "feet"] };
  const TWO = { mode: "appointment", resourceKind: "room", buffer: { before: 0, after: 15 }, resources: ["ticking"] };

  /* say: how the front desk says it in the middle of a sentence. The line under the gift amounts is made from it. */
  const services = [
    { id: "massage-60", group: "Massage", name: "Massage, 60 minutes", minutes: 60, priceCents: 13500, say: "a 60-minute massage",
      desc: "Back, legs, arms, neck. You say how firm." },
    { id: "massage-90", group: "Massage", name: "Massage, 90 minutes", minutes: 90, priceCents: 19000, say: "a 90-minute massage",
      desc: "The same, with time for feet, hands and scalp." },
    { id: "stone-75", group: "Massage", name: "Hot stone massage", minutes: 75, priceCents: 17000, say: "a hot stone massage",
      desc: "Warm basalt stones on the back and legs." },
    { id: "both-120", group: "Massage", name: "Massage and facial", minutes: 120, priceCents: 26000, say: "a massage and a facial together",
      desc: "One hour of each, same room." },
    { id: "facial-30", group: "Face", name: "Short facial", minutes: 30, priceCents: 8000, say: "a short facial",
      desc: "Cleanse, exfoliate, mask." },
    { id: "facial-60", group: "Face", name: "Facial, 60 minutes", minutes: 60, priceCents: 14000, say: "a 60-minute facial",
      desc: "The short facial, plus extractions and a face and neck massage." },
    { id: "scrub-45", group: "Body", name: "Salt scrub", minutes: 45, priceCents: 9500, say: "a salt scrub",
      desc: "Salt and oil, then a rinse." },
    { id: "wrap-75", group: "Body", name: "Scrub and wrap", minutes: 75, priceCents: 16500, say: "a scrub and wrap",
      desc: "The scrub, then twenty minutes in a warm wrap." }
  ].map((service) => Object.assign({}, ONE, service)).concat([
    { id: "two-60", group: "For two", name: "Massage for two", minutes: 60, priceCents: 27000, say: "a massage for two",
      desc: "Two tables, two therapists, one room." },
    { id: "two-120", group: "For two", name: "Two hours for two", minutes: 120, priceCents: 48000, say: "two hours for two",
      desc: "A massage and a facial each, side by side." }
  ].map((service) => Object.assign({}, TWO, service)));

  root.SHOP = {
    id: "stationery", name: "Marchbank", trade: "spa", demo: true, preview: false,
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: "+19095550138", phoneLabel: "(909) 555-0138", email: null,
    address: { line1: "618 Quince Street", city: "Claremont", region: "CA", postal: "91711" },
    mapsUrl: "https://www.google.com/maps/dir/?api=1&destination=Claremont%2C+CA+91711",
    texts: false,
    links: { manage: "account.html", account: "account.html", gift: "gift.html", pay: "account.html" },

    hours: {
      0: ["10:00", "17:00"], 1: null, 2: ["10:00", "19:00"], 3: ["10:00", "19:00"],
      4: ["10:00", "20:00"], 5: ["10:00", "20:00"], 6: ["09:00", "18:00"]
    },
    closed: ["2026-12-25", "2027-01-01"],
    hoursOn: { "2026-12-24": ["09:00", "15:00"] },
    parking: "Two spaces behind us. Free two-hour parking on Quince.",

    /* The rooms. paper: its wallpaper, and the envelope lining made from it (style.css). use: the line on the wall.
       photo: null until there is a real one of that room, 4:5, taken from the door with the lamp on and the table made
       up, saved as img/<id>.jpg. While it is null nothing is drawn in its place. */
    resources: [
      { id: "leaf", kind: "room", name: "Leaf Room", use: "Massage and facials.", photo: null },
      { id: "trellis", kind: "room", name: "Trellis Room", use: "Massage and facials.", photo: null },
      { id: "ripple", kind: "room", name: "Ripple Room", use: "Scrubs, wraps and massage.", photo: null,
        services: ["scrub-45", "wrap-75", "massage-60", "massage-90"] },
      { id: "ticking", kind: "room", name: "Ticking Room", use: "Two tables, for two people.", photo: null,
        services: ["two-60", "two-120"] }
    ],

    /* Other pictures a real shop would add, each shown only once it is here:
         photos.desk    a card being written at the front desk, hands and pen only, 3:2, for "How giving works"
         photos.drawer  the drawer of lined envelopes from above, 1:1
         photos.door    the front door from the pavement in daylight, 3:2, for "Find us" */
    photos: { desk: null, drawer: null, door: null },

    services: services,
    options: [
      { id: "scalp", name: "Scalp oil", priceCents: 1500, minutes: 0 },
      { id: "feet", name: "Foot scrub", priceCents: 2500, minutes: 15 }
    ],
    tips: { percents: [15, 18, 20] },

    booking: { slotMinutes: 15, leadMinutes: 120, horizonDays: 60, holdMinutes: 10, moves: 2, contact: "email" },
    policy: { type: "deposit", depositPercent: 20, cancelHours: 24, graceMinutes: 15, lateFee: "deposit", noShow: "deposit" },

    gift: {
      amountsCents: [7500, 15000, 25000], minCents: 2500, maxCents: 50000,
      services: services.map((service) => service.id),
      designs: [
        { id: "leaf", name: "Leaf" }, { id: "trellis", name: "Trellis" },
        { id: "ripple", name: "Ripple" }, { id: "ticking", name: "Ticking" }
      ],
      expiresDays: null,
      messageMax: 240,     // letters on the card
      sendAt: "08:00",     // a card for a later day goes out at this time
      sendDays: 90,        // and at most this many days ahead
      cashUnderCents: 1500 // less than this left on a card is paid out in cash at the desk
    },

    preferences: [
      { id: "quiet", label: "Keep talk to a minimum" },
      { id: "no-scent", label: "Unscented oil only" }
    ],
    visitFields: [
      { id: "found", label: "What we noticed", type: "long", toClient: false },
      { id: "next", label: "For next time", type: "long", toClient: true }
    ],

    // The sample guests: what they type (words) and what we wrote after a visit (answers, by field and service). Only the demo reads it.
    seed: { busy: 0.55, clients: 40, gifts: 14, waits: 2,
      words: ["It’s a birthday present from my sister.", "Please, no lavender oil.", "Lighter on the legs than last time.", "I’d like to be quiet during the hour.", "First massage in years.", "My shoulders are the problem, the rest is fine.", "We’re celebrating ten years.", "I’ll come ten minutes early for the tea."],
      answers: {
        found: { "facial-30": ["Dry around the nose."], "facial-60": ["Dry on the cheeks, clear forehead.", "Some redness after the steam, gone by the end."], "scrub-45": ["Skin on the shins is very dry."], "wrap-75": ["Likes the wrap warm, not hot."],
          "both-120": ["Tight neck. Dry cheeks."], "two-60": ["One likes it firm, the other light."], "two-120": ["They would like to start with the massage."], "*": ["Right shoulder is tighter than the left.", "Sensitive behind the knees. Go light there.", "Fell asleep halfway. Wake gently."] },
        next: { "facial-30": ["The 60-minute facial, to have time for the pores."], "facial-60": ["Same again in about five weeks."], "scrub-45": ["Oil on the shins twice a week until then."], "wrap-75": ["Same again."],
          "both-120": ["A little longer on the neck."], "two-60": ["The same room, if it’s free."], "two-120": ["The same again next year."], "*": ["Ninety minutes, to have time for the legs.", "Start with the shoulders.", "Same again."] }
      } },
    console: { accent: "#C93A1E", ink: "#15392C", ground: "#FFFDF6", mark: null },
    demoPin: "2468",
    live: null
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
