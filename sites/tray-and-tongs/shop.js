/* La Vitrina: every fact the site shows, once.

   The business is made up, and everything in this file is sample data. Money is in cents. Times are the shop's own.

   Change a price, a name, an hour or a bake time here (or in the owner's page) and every page follows. Ids never change.

   Fields that only this site reads:
     one, many    how the bread is called in a sentence: "Took one vanilla concha", "The orejas are gone"
     bakeName     what a bake is called on the count line and the line of the day. Three kinds of concha are one bake
     drawing      which row of the drawings in pan.js it is
     stock        how many come out in the morning. The demo sells some of them before you open the page
     byTheBag     adds a second button, "Take 6"
     contains     only what the shop has said about it: "lard", "nuts", "noEgg"

   Photographs: none yet. The drawings stay until there is one top-down photo of every single piece, on white, in the
   same light. Then all of them change at once, never a few. The other pictures to take:
     the case at 7 in the morning, straight on, full width (3:2)
     a hand with tongs lifting a concha (4:5)
     a rack coming out of the oven (4:5)
     the front of the shop with its sign (3:2) */
(function () {
  "use strict";

  const HOURLY = ["06:30", "07:30", "08:30", "09:30"];
  const NAME = { id: "name-on-box", label: "Name on the box", type: "text", required: false };

  function pan(id, group, name, desc, cents, stock, bakes, words) {
    return Object.assign({
      id: id, group: group, name: name, desc: desc, priceCents: cents, stock: stock, showLeft: stock !== null,
      bakes: bakes, taxable: false, prepMinutes: 0
    }, words);
  }

  function box(id, name, desc, cents, more) {
    return Object.assign({
      id: id, name: name, desc: desc, group: "For another morning", mode: "day", perDay: 24, dayPool: "boxes",
      leadDays: 1, minutes: 30, times: HOURLY, priceCents: cents,
      qty: { min: 1, max: 20, step: 1, label: "boxes" }, questions: [NAME]
    }, more);
  }

  window.SHOP = {
    id: "tray-and-tongs",
    name: "La Vitrina",
    trade: "restaurant",
    demo: true,
    tz: "America/Los_Angeles",
    currency: "USD",
    locale: "en-US",

    phone: "+17145550118",
    phoneLabel: "(714) 555-0118",
    email: "pan@example.com",
    texts: false,
    address: { line1: "1530 W Jacinto St", city: "Santa Ana", region: "CA", postal: "92703" },
    mapsUrl: null,
    parking: "Free parking behind the shop.",
    links: { manage: "account.html", account: "account.html", order: "index.html", gift: "account.html", pay: "account.html" },

    hours: {
      0: ["06:00", "18:00"], 1: ["06:00", "20:00"], 2: ["06:00", "20:00"], 3: ["06:00", "20:00"],
      4: ["06:00", "20:00"], 5: ["06:00", "20:00"], 6: ["06:00", "20:00"]
    },
    closed: ["2026-12-25"],
    hoursOn: { "2026-12-24": ["05:00", "16:00"], "2027-01-01": ["08:00", "14:00"] },

    /* Boxes and cakes, ordered a day or more ahead. */
    services: [
      box("box-dozen", "A dozen, we pick", "12 pieces of pan dulce, at least five kinds", 2700, {
        tiers: [[1, 2700], [5, 2500]],
        groups: [{ id: "leave-out", name: "Leave out", min: 0, max: 3, options: ["no-nuts", "no-lard", "no-chocolate"] }],
        options: ["no-nuts", "no-lard", "no-chocolate"]
      }),
      box("box-bolillos", "Two dozen bolillos", "For tortas or a party", 1800),
      box("cake-tres-leches", "Tres leches, quarter sheet", "Serves 20", 5800, {
        perDay: 6, dayPool: null, leadDays: 2,
        qty: { min: 1, max: 2, step: 1, label: "cakes" },
        questions: [{ id: "writing", label: "Words on the cake, up to 30 letters", type: "text", required: false }, NAME]
      })
    ],
    options: [
      { id: "no-nuts", name: "No nuts", priceCents: 0 },
      { id: "no-lard", name: "No lard", priceCents: 0 },
      { id: "no-chocolate", name: "No chocolate", priceCents: 0 }
    ],

    /* The case, in the order of the shelves. The first five are the first screen of a phone. */
    items: [
      pan("concha-vainilla", "Pan dulce", "Concha, vanilla", "Soft sweet roll, sugar shell", 225, 22, ["05:30", "10:30", "15:00"],
        { drawing: 0, one: "vanilla concha", many: "vanilla conchas", bakeName: "Conchas" }),
      pan("concha-chocolate", "Pan dulce", "Concha, chocolate", "The same roll, cocoa shell", 225, 6, ["05:30", "10:30", "15:00"],
        { drawing: 1, one: "chocolate concha", many: "chocolate conchas", bakeName: "Conchas" }),
      pan("oreja", "Pan dulce", "Oreja", "Crisp puff pastry, burnt sugar edge", 275, 0, ["07:00", "15:30"],
        { drawing: 3, one: "oreja", many: "orejas", bakeName: "Orejas" }),
      pan("cuernito", "Pan dulce", "Cuernito", "Buttery crescent, a bit sweet", 275, 13, ["07:00"],
        { drawing: 4, one: "cuernito", many: "cuernitos", bakeName: "Cuernitos" }),
      pan("puerquito", "Pan dulce", "Puerquito", "Soft molasses cookie", 250, 18, ["07:00"],
        { drawing: 5, one: "puerquito", many: "puerquitos", bakeName: "Puerquitos", contains: ["lard"] }),
      pan("concha-fresa", "Pan dulce", "Concha, strawberry", "The same roll, pink shell", 225, 14, ["05:30", "15:00"],
        { drawing: 2, one: "strawberry concha", many: "strawberry conchas", bakeName: "Conchas" }),
      pan("ojo-de-buey", "Pan dulce", "Ojo de buey", "Orange cake inside a pastry ring", 325, 10, ["07:00"],
        { drawing: 6, one: "ojo de buey", many: "ojos de buey", bakeName: "Ojos de buey" }),
      pan("empanada-calabaza", "Pan dulce", "Empanada de calabaza", "Pumpkin turnover with cinnamon", 295, 11, ["10:30"],
        { drawing: 9, one: "pumpkin empanada", many: "pumpkin empanadas", bakeName: "Empanadas" }),
      pan("polvoron", "Pan dulce", "Polvorón tricolor", "Crumbly shortbread in three colors", 195, 19, ["07:00"],
        { drawing: 10, one: "polvorón", many: "polvorones", bakeName: "Polvorones", contains: ["lard"] }),
      pan("mantecada", "Pan dulce", "Mantecada", "Plain cupcake in a red paper", 225, 16, ["07:00"],
        { drawing: 11, one: "mantecada", many: "mantecadas", bakeName: "Mantecadas" }),
      pan("bolillo", "Pan salado", "Bolillo", "Crusty roll, the one for tortas", 85, 48, ["05:30", "10:30", "15:00"],
        { drawing: 7, one: "bolillo", many: "bolillos", bakeName: "Bolillos", byTheBag: 6 }),
      pan("telera", "Pan salado", "Telera", "Soft flat roll", 95, 28, ["05:30", "10:30"],
        { drawing: 8, one: "telera", many: "teleras", bakeName: "Teleras", byTheBag: 6 }),
      pan("bolillo-jalapeno", "Pan salado", "Bolillo with jalapeño and cheese", "Baked in, a little hot", 275, 8, ["10:30"],
        { drawing: 12, one: "jalapeño bolillo", many: "jalapeño bolillos", bakeName: "Jalapeño bolillos" }),
      pan("tres-leches-slice", "Cake", "Tres leches, a slice", "Milk-soaked sponge, whipped cream", 550, 10, [],
        { drawing: 13, one: "slice of tres leches", many: "slices of tres leches" }),
      pan("flan-slice", "Cake", "Flan, a slice", "Vanilla, dark caramel", 495, 6, [],
        { drawing: 14, one: "slice of flan", many: "slices of flan" }),
      pan("cafe-de-olla", "To drink", "Café de olla", "Coffee with cinnamon and piloncillo, 12 oz", 375, null, [],
        { drawing: 15, one: "café de olla", many: "cafés de olla" }),
      pan("champurrado", "To drink", "Champurrado", "Thick chocolate and corn, 12 oz", 425, null, [],
        { drawing: 16, one: "champurrado", many: "champurrados", days: [0, 6] })
    ],

    order: {
      leadMinutes: 10, slotMinutes: 5, perSlot: 3, baseMinutes: 5, perItemMinutes: 0, minCents: 0, maxCents: 20000,
      maxQty: 36, holdMinutes: 5, aheadDays: 0, firstNumber: 101
    },
    booking: { leadMinutes: 1080, horizonDays: 30, holdMinutes: 10, moveHours: 18, moves: 1, contact: "email", maxUpcoming: 4 },
    policy: { type: "prepay", cancelHours: 18, graceMinutes: 30, lateFee: { percent: 100 }, noShow: { percent: 100 } },

    tax: { percent: 9.25, on: ["items"] },
    tips: { percents: [] },
    deals: [{ id: "last-hour", name: "Last hour", percent: 30, on: "items", days: [1, 2, 3, 4, 5, 6], from: "19:00", to: "20:00" }],
    codes: [{ code: "PAN10", percent: 10, on: "any", minCents: 1000, until: null, once: true }],
    gift: { amountsCents: [1500, 2500, 5000], minCents: 1000, maxCents: 20000, designs: [{ id: "box", name: "Pink box" }], expiresDays: null },

    alerts: { email: null, on: ["booking", "cancel", "order"] },
    // The sample customers: what they type with an order or a box, and what goes on the cake. Only the demo reads it.
    seed: {
      words: {
        orders: ["It’s for the office, eleven of us.", "A separate bag for the empanadas, please.", "My daughter picks up.", "If the conchas are gone, take any others.", "Bolillos on the crusty side.", "No bag needed."],
        "box-dozen": ["Nothing with coconut, please.", "It’s for the office, so something for everybody.", "Please tie the box, we have a long drive.", "Extra conchas, if you can."],
        "box-bolillos": ["On the crusty side, please.", "It’s for tortas, so not too small.", "My daughter picks up."],
        "*": ["My daughter picks up.", "Please tie the box, we have a long drive.", "It’s a surprise, so please call me and not the house."]
      },
      notes: { client: ["Orders for the office on Fridays.", "Asks for a receipt with the company name.", "Calls ahead when they are late.", "Buys for the whole team on paydays.", "Nothing with nuts, for the youngest.", "Comes early, before the conchas go."] },
      answers: { writing: ["Feliz cumpleaños, Abuela", "Happy birthday, Mateo", "Felicidades, Daniela", null, "Gracias, Maestra Ruiz", "Happy 50th, Rosa"] }
    },
    console: { accent: "#37190F", ink: "#37190F", ground: "#FFFBF4", mark: null },
    demoPin: "2468",
    live: null
  };
})();
