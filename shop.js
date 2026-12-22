/* Taqueria Los Güeros, Anaheim. A real business, not public yet.
   Every fact the page shows is here, once. A fact the shop has not confirmed is null, and a stand-in for the preview
   sits under `sample`. The page says "sample" wherever a stand-in shows.

   Change a price: `cents` in the list below. Add a meat: one line in `meats`, one line per price in `items`.
   Change the hours: fill in `hours` (it wins over sample.hours) and write the same hours in index.html.

   Photos to take. None is shown until there is a real one:
     the trompo as it stands in the shop, from the customer's side (4:5)
     one taco of each meat, same plate, from above (1:1)
     the salsa bar, if there is one (3:2)
     the front from the street (3:2)
     the people on the line, with their consent (3:2) */
(function () {
  "use strict";

  const SALSA = { id: "salsa", name: "Salsa", min: 0, max: 2, options: ["salsa-roja", "salsa-verde"] };
  const TACO = ["no-onion", "no-cilantro"];

  /* One price in the table: the meat is the row, the group is the column. */
  function food(id, meat, group, cents, desc, off) {
    const leave = { id: "leave-off", name: "Leave off", min: 0, max: off.length, options: off };
    const groups = off.length ? [SALSA, leave] : [SALSA];
    return {
      id: id, meat: meat, group: group, name: meat + " " + group.toLowerCase(), desc: desc, priceCents: cents,
      taxable: true, stock: null, groups: groups, options: [].concat(...groups.map(function (one) { return one.options; })), prepMinutes: 1
    };
  }

  function drink(id, name, cents, desc) {
    return { id: id, meat: null, group: "Drink", name: name, desc: desc, priceCents: cents, taxable: true, stock: null, prepMinutes: 0 };
  }

  function free(id, name) { return { id: id, name: name, priceCents: 0 }; }

  window.SHOP = {
    id: "los-gueros", name: "Taqueria Los Güeros", trade: "restaurant", demo: false, preview: true,
    confirm: { prices: false, hours: false, cards: false },   // the shop's own yes to each. Preview can not be turned off before all three
    cashOnly: null,                                           // true if the shop takes no cards. Then `order` stays null for good
    tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    phone: null, phoneLabel: null, email: null, texts: false,
    address: { line1: "628 W La Palma Ave", city: "Anaheim", region: "CA", postal: "92801" },
    mapsUrl: "https://maps.google.com/?q=628+W+La+Palma+Ave,+Anaheim,+CA+92801",
    privacyUrl: null,                                         // the shop's page about what it keeps of a customer. Needed before orders are real
    links: { order: "account.html", account: "account.html", pay: "account.html", manage: "" },   // the page each emailed link opens
    hours: null, order: null, tax: null, tips: null, codes: [], deals: [], services: [],

    /* The rows, from the top. `plain` says what it is in one or two words; nothing about how it is cooked. */
    meats: [
      { name: "Al pastor", plain: "pork", es: { plain: "cerdo" } },
      { name: "Asada", plain: "steak", es: { plain: "res" } },
      { name: "Carnitas", plain: "pork", es: { plain: "cerdo" } },
      { name: "Pollo asado", plain: "chicken", es: { plain: "pollo" } },
      { name: "Lengua", plain: "beef tongue", es: { plain: "lengua de res" } },
      { name: "California", isName: true },
      { name: "Bean & cheese", es: { name: "Frijol y queso" } }
    ],

    items: [
      food("taco-al-pastor", "Al pastor", "Taco", 325, "marinated pork, pineapple, onion, cilantro", TACO.concat("no-pineapple")),
      food("taco-asada", "Asada", "Taco", 325, "steak, onion, cilantro", TACO),
      food("taco-carnitas", "Carnitas", "Taco", 325, "pork, onion, cilantro", TACO),
      food("taco-pollo", "Pollo asado", "Taco", 325, "chicken, onion, cilantro", TACO),
      food("taco-lengua", "Lengua", "Taco", 375, "beef tongue, onion, cilantro", TACO),
      food("mulita-al-pastor", "Al pastor", "Mulita", 550, "two tortillas, melted cheese, pineapple, crema", ["no-pineapple", "no-crema"]),
      food("mulita-asada", "Asada", "Mulita", 550, "two tortillas, melted cheese, onion, cilantro", TACO),
      food("mulita-carnitas", "Carnitas", "Mulita", 550, "two tortillas, melted cheese, pickled onion", ["no-onion"]),
      food("burrito-al-pastor", "Al pastor", "Burrito", 1150, "rice, beans, onion, cilantro", TACO.concat("no-beans", "no-rice")),
      food("burrito-asada", "Asada", "Burrito", 1150, "rice, beans, salsa, guacamole", ["no-beans", "no-rice", "no-guacamole"]),
      food("burrito-california", "California", "Burrito", 1250, "asada, fries, cheese, crema", ["no-crema"]),
      food("burrito-bean-cheese", "Bean & cheese", "Burrito", 850, "refried beans, melted jack", []),
      drink("horchata", "Horchata", 375, "rice and cinnamon"),
      drink("jamaica", "Jamaica", 375, "hibiscus"),
      drink("tamarindo", "Tamarindo", 375, "tamarind"),
      drink("mexican-coke", "Mexican Coke", 300, "glass bottle")
    ],
    options: [
      free("salsa-roja", "Salsa roja"), free("salsa-verde", "Salsa verde"), free("no-onion", "No onion"), free("no-cilantro", "No cilantro"),
      free("no-pineapple", "No pineapple"), free("no-crema", "No crema"), free("no-beans", "No beans"), free("no-rice", "No rice"),
      free("no-guacamole", "No guacamole")
    ],

    /* The same things in Spanish, by id: the name, and what is in it. A person from the shop reads this before it goes public. */
    es: {
      names: {
        "taco-al-pastor": "Taco al pastor", "taco-asada": "Taco de asada", "taco-carnitas": "Taco de carnitas", "taco-pollo": "Taco de pollo asado",
        "taco-lengua": "Taco de lengua", "mulita-al-pastor": "Mulita al pastor", "mulita-asada": "Mulita de asada", "mulita-carnitas": "Mulita de carnitas",
        "burrito-al-pastor": "Burrito al pastor", "burrito-asada": "Burrito de asada", "burrito-california": "Burrito California",
        "burrito-bean-cheese": "Burrito de frijol y queso", "mexican-coke": "Coca mexicana",
        "no-onion": "Sin cebolla", "no-cilantro": "Sin cilantro", "no-pineapple": "Sin piña", "no-crema": "Sin crema", "no-beans": "Sin frijoles",
        "no-rice": "Sin arroz", "no-guacamole": "Sin guacamole"
      },
      descs: {
        "taco-al-pastor": "cerdo marinado, piña, cebolla, cilantro", "taco-asada": "carne asada, cebolla, cilantro", "taco-carnitas": "cerdo, cebolla, cilantro",
        "taco-pollo": "pollo, cebolla, cilantro", "taco-lengua": "lengua de res, cebolla, cilantro",
        "mulita-al-pastor": "dos tortillas, queso derretido, piña, crema", "mulita-asada": "dos tortillas, queso derretido, cebolla, cilantro",
        "mulita-carnitas": "dos tortillas, queso derretido, cebolla encurtida",
        "burrito-al-pastor": "arroz, frijoles, cebolla, cilantro", "burrito-asada": "arroz, frijoles, salsa, guacamole",
        "burrito-california": "asada, papas fritas, queso, crema", "burrito-bean-cheese": "frijoles refritos, queso jack derretido",
        "horchata": "arroz y canela", "jamaica": "flor de jamaica", "tamarindo": "tamarindo", "mexican-coke": "botella de vidrio"
      }
    },

    console: { accent: "#B8321B", ink: "#14301F", ground: "#FBFAEE", mark: null },
    demoPin: "2468",
    live: null,
    catering: null,

    /* Stand-ins, so that the preview can show ordering at work. None of them came from the shop. */
    sample: {
      hours: {
        0: ["09:00", "20:00"], 1: ["09:00", "21:00"], 2: ["09:00", "21:00"], 3: ["09:00", "21:00"], 4: ["09:00", "21:00"],
        5: ["09:00", "22:00"], 6: ["09:00", "22:00"]
      },
      order: { leadMinutes: 15, slotMinutes: 5, perSlot: 3, baseMinutes: 8, perItemMinutes: 1, maxCents: 30000, maxQty: 30, holdMinutes: 5, aheadDays: 1, firstNumber: 1 },
      tax: { percent: 7.75, on: ["items"] },   // the public rate for Anaheim. The shop's bookkeeper says what is taxed
      tips: { percents: [10, 15, 20] }
    }
  };
})();
