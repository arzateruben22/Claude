/* Sample activity for a demo (API.md sections 6 and 9): the console never opens empty.

     await CoreSeed.fill(ctx) -> { filled, made: { clients, bookings, ... } }

   fill() makes four months of a working shop out of the shop's own services, items,
   people, hours and policies: regulars and new faces, today and the next days
   booked with gaps left free, deposits, holds and saved cards as the policy says,
   gift cards, packs, plans, orders, a live line. It works for any shop.js.

   Rules it keeps

   - Only for a demo. With ctx.demo false it throws, so sample people can never end
     up in a real shop's database. A shop that has clients or bookings is left alone.
   - The same shop on the same day gets the same people and the same bookings. The
     only thing that follows the clock is how far the day has come: what is done,
     who is in the chair, which orders are being made.
   - Every booking is placed by the engine, at a moment before the visit when a
     customer could really have booked it. So none of them breaks a rule.
   - Every row says sample: true where its table can. No gateway and no mail is
     used: a payment is a row with a card brand and four digits.
   - Names are made up, every email ends in @example.com, phones are 555-01xx.
   - A preview of a real shop (config.preview) gets "Sample client 1" and so on, and
     no note, message or reason that reads as if the shop had written it. Nobody in it
     misses a visit, cancels late or pays a fee.
   - It is made a few milliseconds at a time, so that the page can draw and answer.

   While the demo is open, a step of the sweep (sample.day) lets the sample cars and
   orders move on and new ones come, and takes a visitor's own order through the kitchen
   until somebody signs in at the console. What a person did is never touched.

   shop.js may give hints: seed: { busy, clients, gifts, waits, load, line, first }.
   API.md section 4 says what each of them means. line has two shapes:

     line: { serving: 46, waiting: 5 }     a kitchen: the number being made, how many wait
     line: { lanes: { paid: 1, a: 4 } }    lanes: the cars in each, 0 to 20, the one being
                                           washed counted. A lane that is not named gets
                                           a number of its own */
(function (root) {
  "use strict";

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  const DAYS_BACK = 120;           // four months of visits
  const DAYS_AHEAD = 18;
  const RARE_AHEAD = 45;           // catering and jobs of several days
  const FULL_AHEAD = 14;           // a board of two weeks is as full on its last day as on its first
  const KNOWN_AHEAD = 3;           // up to here most visits belong to somebody in the book of clients. Later it is mostly a first name
  const FULL_DAYS = 7;             // the last days before today are as busy as today. Before that it was quieter
  const MOST_PAST = 170;           // visits, so that a demo stays light on a phone
  const MOST_AHEAD = 560;          // the same for the two weeks to come
  const MOST_A_DAY = 22;
  const MOST_PAST_ORDERS = 150;
  const MOST_TODAY = 70;           // orders made for the hint about the line
  const LINK_DAY = DAY;            // a manage link works until a day after the visit

  const ID_LETTERS = "abcdefghijklmnopqrstuvwxyz234567";
  const REF_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  /* ---------- words ---------- */

  const FIRST = ["Marcus", "Elena", "Dev", "Priya", "Tomas", "Renee", "Isaac", "Naomi", "Hugo", "Leila", "Andre", "Mei", "Caleb", "Rosa", "Owen", "Yara", "Felix", "Imani",
    "Diego", "Clara", "Malik", "Hana", "Jonas", "Bianca", "Theo", "Amara", "Luis", "Greta", "Kofi", "Paula", "Nico", "Sofia", "Desmond", "Iris", "Arturo", "Wendy", "Samir",
    "Lucia", "Trent", "Noemi", "Elias", "Carmen", "Victor", "Alma", "Reggie", "Talia", "Oscar", "June", "Emilio", "Dana", "Kwame", "Marisol", "Peter", "Anjali", "Gabe",
    "Vera", "Rafael", "Nadia", "Curtis", "Lena"];
  const LAST = ["Okafor", "Reyes", "Lindqvist", "Patel", "Moreno", "Whitfield", "Tanaka", "Abrams", "Castillo", "Nguyen", "Brandt", "Haddad", "Ferreira", "Coleman", "Ibarra",
    "Novak", "Sandoval", "Mbeki", "Larsen", "Quintero", "Fischer", "Delgado", "Chaudhry", "Rourke", "Salinas", "Pham", "Weiss", "Navarro", "Adeyemi", "Holloway", "Cruz",
    "Yamada", "Barrett", "Fuentes", "Kaplan", "Osei", "Medina", "Lindgren", "Varga", "Bautista", "Donnelly", "Rahimi", "Espinoza", "Mercer", "Solis", "Park", "Ellison",
    "Trujillo", "Bishop", "Zamora", "Keane", "Orozco", "Hassan", "Villareal", "Prescott", "Luna", "Chandler", "Rivas", "Sorensen", "Aguilar"];

  // What a shop of each trade writes down. visit: after a visit. client: kept about the person. Nothing here is a real person.
  const WORDS = {
    barber: {
      visit: ["Number 2 on the sides, scissors on top.", "Took the fade up half an inch from last time.", "Left the length at the crown, it stands up when short.", "Skin at the neck, natural line at the back.",
        "Trimmed the beard to a 3, kept the corners.", "Growing it out. Only cleaned up the edges.", "Used the light pomade, he asked what it was."],
      client: ["Always runs ten minutes late, so do not book tight after him.", "Prefers no small talk before nine.", "Cowlick on the left side. Cut that part dry.", "Brings his son every other visit.",
        "Sensitive skin. No alcohol after the shave.", "Likes the chair by the window.", "Pays with the card on file, tips at the chair.", "Wears a hat to work. Keep the top flat.", "Two crowns at the back.",
        "Shift work, so evenings only.", "Wants the same cut every time. Look at the last visit.", "Double check the left sideburn, he will."],
      tags: ["regular", "beard", "brings a kid", "early bird"], booking: ["First time here. A friend sent me.", "Can we keep it longer on top this time?", "I may be five minutes late."],
      extra: ["Clay", 1800], reason: "One side was uneven", field: ["2 on the sides, 5 on top", "Mid fade, 1.5 to 3", "Scissors only"], long: ["Go a little shorter at the back.", "Wants to try a side part.", "Leave the beard alone next time."]
    },
    carcare: {
      visit: ["Two rounds on the seats, the coffee stain is lighter but still there.", "Clay bar on the hood, heavy tar behind the wheels.", "Dog hair in the back took an extra half hour.", "Water spots on the roof. Told them about sealing it.",
        "Rear bumper has an old scratch, showed it before we started.", "Wheels were baked with brake dust.", "Dressed the trim, it had gone gray."],
      client: ["Gate code is on the side door. Text on arrival.", "Has a tap by the garage, no need for the tank.", "Parks in the sun, so come early.", "Two kids and a dog. Allow extra time inside.",
        "Do not use tire shine, he does not like it.", "Leaves the key in the box.", "Always asks for the same van.", "Low garage door. The van stays on the street.",
        "New leather in the front seats. Only the mild cleaner.", "Text, do not call. Works nights.", "The car seat stays in. Work around it.", "Second car next door, same family."],
      tags: ["regular", "dog hair", "two cars", "garage"], booking: ["The dog rides in the back, sorry in advance.", "Please do not move the child seat.", "There is a tap next to the garage."],
      extra: ["Engine bay wipe down", 3500], reason: "Streaks on the windshield", field: ["Light swirls on the hood", "Clean, no surprises", "Tree sap on the roof"],
      long: ["Light swirls on the hood, deep scratch on the left door. Tar behind the front wheels.", "Sand under the mats. Seats came up well.", "Brake dust on all four wheels, the rest was in good shape."]
    },
    restaurant: {
      visit: ["Asked for the corner table again.", "Birthday. Brought out the flan with a candle.", "Stayed for two rounds of coffee.", "One of them does not eat pork."],
      client: ["Allergic to shellfish. Tell the kitchen.", "Likes the table by the wall.", "Orders for the office on Fridays.", "Comes with a stroller, keep a spot free.", "Calls ahead when they are late.", "No cilantro, ever.", "Always wants the salsa on the side.",
        "Brings the whole team on paydays.", "Asks for a receipt with the company name.", "Will wait for a booth.", "Two high chairs."],
      tags: ["regular", "office orders", "allergy", "family"], booking: ["It is a birthday, no singing please.", "We will have a stroller with us.", "A quiet table if there is one."],
      extra: ["Extra tray", 1500], reason: "An item was missing from the bag", field: ["Corner table", "By the window"], long: ["Prefers the quiet side of the room.", "Bring the check with the coffee."]
    },
    spa: {
      visit: ["Worked mostly on the shoulders and upper back.", "Lighter pressure on the left side today.", "Fell asleep, so kept the room quiet to the end.", "Slept better after last time, same plan again.", "Used the unscented oil."],
      client: ["Prefers the room warm.", "Unscented oil only.", "Would rather not talk during the visit.", "Comes straight from work, likes ten minutes to settle in.", "Books for her sister as well.", "Firm pressure, except the neck.", "Cold hands, so warm the oil.",
        "Runs on weekends. Calves are tight on Mondays.", "Keep the music low.", "Likes the first visit of the day.", "Tea with honey, no sugar."],
      tags: ["regular", "unscented", "gift card", "evenings"], booking: ["Shoulders are tight from desk work.", "This is a present to myself.", "Please use the unscented oil."],
      extra: ["Hot stones", 2000], reason: "The visit started late", field: ["Shoulders and neck", "Lower back"], long: ["Shorter on the legs, longer on the back.", "Ask about the left shoulder first.", "Likes the towel warmer."]
    }
  };
  // For the preview of a real shop: nothing here may read as if the shop or a customer had written it.
  const PLAIN = {
    visit: ["Sample note. What you write after a visit shows here."], client: ["Sample note. What your staff should know about a client shows here."], tags: ["sample"],
    booking: ["Sample note. What a customer types when booking shows here."], extra: ["Sample extra", 1000], reason: "Sample reason", field: ["Sample answer"], long: ["Sample note"]
  };

  // Make, model, body, and the first year there was one, where that is not long ago.
  const CARS = [
    ["Toyota", "Camry", "sedan"], ["Honda", "Civic", "sedan"], ["Tesla", "Model 3", "sedan", 2018], ["BMW", "330i", "sedan"], ["Mazda", "3", "sedan"], ["Hyundai", "Elantra", "sedan"],
    ["Toyota", "RAV4", "suv"], ["Honda", "CR-V", "suv"], ["Ford", "Explorer", "suv"], ["Subaru", "Outback", "suv"], ["Kia", "Telluride", "suv", 2020], ["Tesla", "Model Y", "suv", 2020],
    ["Ford", "F-150", "truck"], ["Toyota", "Tacoma", "truck"], ["Ram", "1500", "truck"], ["Chevrolet", "Silverado", "truck"], ["Honda", "Odyssey", "van"], ["Toyota", "Sienna", "van"]
  ];
  const COLORS = ["Black", "White", "Silver", "Gray", "Blue", "Red"];
  const BRANDS = ["visa", "visa", "visa", "mastercard", "mastercard", "amex"];
  const GIFT_WORDS = ["Happy birthday. Take an hour for yourself.", "Thank you for watching the house.", "Congratulations on the new job.", "For a slow Saturday."];
  const FALLBACK = { barber: "barber", carcare: "carcare", restaurant: "restaurant", spa: "spa" };

  /* ---------- small helpers ---------- */

  function given(value) {
    return value !== null && value !== undefined;
  }

  function sum(list, pick) {
    return list.reduce((total, item) => total + pick(item), 0);
  }

  function clamp(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  /* A number from a text, to start the generator with (FNV-1a). */
  function numberFrom(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
  }

  /* A small generator (mulberry32). The same start gives the same numbers on every device. */
  function makeDice(text) {
    let state = numberFrom(text);
    const next = function () {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const whole = (low, high) => low + Math.floor(next() * (high - low + 1));
    return {
      whole, chance: (share) => next() < share, pick: (list) => list[Math.floor(next() * list.length)],
      letters: (alphabet, count) => { let out = ""; for (let i = 0; i < count; i += 1) out += alphabet[Math.floor(next() * alphabet.length)]; return out; },
      shuffle: (list) => {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i -= 1) { const j = whole(0, i); [out[i], out[j]] = [out[j], out[i]]; }
        return out;
      }
    };
  }

  /* ---------- a few milliseconds at a time ---------- */

  const SLICE = 12; // ms of work before the page gets its turn

  function clockNow() {
    return root.performance ? root.performance.now() : Date.now();
  }

  /* Says when it is the page's turn, and gives it. A message to oneself comes back after the page has had it. A timer
     would do the same, but in a tab in the background it waits a whole second each time. */
  function makeTurns() {
    const channel = typeof root.MessageChannel === "function" ? new root.MessageChannel() : null;
    let since = clockNow();
    const pause = () => new Promise((resolve) => {
      if (!channel) { root.setTimeout(resolve, 0); return; }
      channel.port1.onmessage = () => {
        if (channel.port1.unref) channel.port1.unref(); // in Node an open port would keep a finished program running
        resolve();
      };
      channel.port2.postMessage(null);
    });
    return {
      isDue: () => clockNow() - since >= SLICE,
      give: async () => { await pause(); since = clockNow(); },
      end: () => { if (channel) channel.port1.close(); }
    };
  }

  /* ---------- the workshop: everything is made in memory first, then written in one go ---------- */

  function makeWorld(ctx) {
    const Engine = root.CoreEngine;
    const config = ctx.config;
    const now = ctx.now();
    const today = Engine.time.today(config.tz, now);
    const isPreview = config.preview === true;
    const world = {
      ctx, config, Engine, Ops: root.CoreOps, now, today, isPreview,
      start: Engine.time.toMs(today, 0, config.tz),
      minutes: Engine.time.parts(now, config.tz).minutes,
      dice: makeDice(config.id + "|" + today),
      names: makeDice(config.id + "|ids|" + today),
      words: isPreview ? PLAIN : WORDS[FALLBACK[config.trade] || "barber"],
      hints: config.seed || {},
      people: [], rows: {}, held: new Map(), reservations: [], hashes: [], owner: null, plainConfig: null, strangers: 0
    };
    world.id = (prefix) => prefix + "_" + world.names.letters(ID_LETTERS, 20);
    world.ref = () => world.names.letters(REF_LETTERS, 6);
    return world;
  }

  /* Gives a part of the work its own numbers. What happened by now depends on the hour, and without this
     one visit more that is over would change everybody after it. */
  function apart(world, key, work) {
    const { dice, names } = world;
    world.dice = makeDice(world.config.id + "|" + world.today + "|" + key);
    world.names = makeDice(world.config.id + "|" + world.today + "|ids|" + key);
    try {
      return work();
    } finally {
      Object.assign(world, { dice, names });
    }
  }

  /* The same for a part that takes long. It is a generator: at every yield the page may have its turn. */
  async function apartInTurns(world, key, turns, work) {
    const steps = apart(world, key, () => {
      const made = work();
      return made && typeof made.next === "function" ? { made, dice: world.dice, names: world.names } : null;
    });
    if (!steps) return;
    const { dice, names } = world;
    Object.assign(world, { dice: steps.dice, names: steps.names });
    try {
      while (!steps.made.next().done) if (turns.isDue()) await turns.give();
    } finally {
      Object.assign(world, { dice, names });
    }
  }

  function dayAt(world, date, minutes) {
    return world.Engine.time.toMs(date, minutes, world.config.tz);
  }

  function addDays(world, date, count) {
    return world.Engine.time.addDays(date, count);
  }

  function dateOf(world, ms) {
    return world.Engine.time.parts(ms, world.config.tz).date;
  }

  /* A row for later. Fields that are not given get the defaults of tables.js. */
  function add(world, table, prefix, fields) {
    const row = Object.assign({ id: world.id(prefix) }, fields);
    (world.rows[table] = world.rows[table] || []).push(row);
    return row;
  }

  /* A row that opens with a link gets the hash of its token. Worked out together at the end, before anything is written. */
  function withLink(world, row, kind, field) {
    row.link_v = 1;
    world.hashes.push(world.Ops.token(world.ctx, kind, row).then((made) => { row[field] = made.hash; }));
  }

  /* ---------- people ---------- */

  function makeStaff(world) {
    const { config } = world;
    // The ids do not change from day to day, so whoever is signed in stays signed in when the demo starts again.
    const idFor = makeDice(config.id + "|staff");
    const person = (name, email, role, resourceId) => {
      const row = { id: "sf_" + idFor.letters(ID_LETTERS, 20), name, email, role, resource_id: resourceId, active: true, created_at: world.start - DAYS_BACK * DAY };
      (world.rows.staff = world.rows.staff || []).push(row);
      return row;
    };
    world.owner = person("Owner", "owner@example.com", "owner", null);
    for (const one of config.resources.filter((resource) => resource.kind === "staff")) person(one.name, one.id + "@example.com", "staff", one.id);
  }

  function makeName(world, number) {
    if (world.isPreview) return "Sample client " + number;
    // Two lists of different steps, so no full name comes twice before all are used.
    const { first } = world.hints;
    const from = Number.isInteger(first) && first >= 0 ? (first * 3) % FIRST.length : numberFrom(world.config.id) % FIRST.length;
    return FIRST[(from + number * 7) % FIRST.length] + " " + LAST[(from * 3 + number * 11 + Math.floor(number / LAST.length)) % LAST.length];
  }

  function emailOf(name, number) {
    const plain = name.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");
    return plain + (number > 59 ? number : "") + "@example.com";
  }

  function phoneOf(world, number) {
    return number < 100 ? "555-01" + String(number).padStart(2, "0") : null;
  }

  /* kind: "regular" comes back at a steady pace, "casual" now and then, "new" in the last three weeks, "missing" does not always show up. */
  function makePerson(world, number, kind) {
    const { dice, config } = world;
    const name = makeName(world, number + 1);
    const email = emailOf(name, number);
    const phone = phoneOf(world, number);
    const row = add(world, "clients", "cl", {
      name, email, email_lc: email, phone, phone_digits: phone ? world.Ops.phoneDigits(world.ctx, phone) : null, address: null, summary: null, tags: [], prefs: null,
      marketing_ok: false, last_visit_at: null, provisional: false, sample: true
    });
    if (kind === "regular") row.tags.push(world.words.tags[0]);
    if (dice.chance(0.2)) row.tags.push(dice.pick(world.words.tags));
    row.tags = Array.from(new Set(row.tags));
    if (config.preferences.length && dice.chance(0.3)) row.prefs = { [dice.pick(config.preferences).id]: true };
    const pace = kind === "regular" ? dice.pick([14, 21, 28, 28, 35]) : dice.whole(35, 80);
    const person = {
      row, kind, pace, due: kind === "new" ? addDays(world, world.today, -dice.whole(0, 14)) : addDays(world, world.today, dice.whole(-DAYS_BACK, -DAYS_BACK + pace)),
      card: null, vehicle: null, address: null, zone: null, lots: [], choice: {}, visits: 0, orders: 0, last: ""
    };
    world.people.push(person);
    return person;
  }

  /* Someone the shop knew by then. A new face has no order from three months ago. */
  function someoneAt(world, at) {
    const known = world.people.filter((person) => person.kind !== "new" || at > world.start - 20 * DAY);
    return known.length ? world.dice.pick(known) : null;
  }

  function makePeople(world) {
    const count = world.hints.clients === undefined ? 50 : clamp(world.hints.clients, 0, 200);
    for (let i = 0; i < count; i += 1) {
      const share = i / Math.max(1, count);
      makePerson(world, i, i === 0 && !world.isPreview ? "missing" : share < 0.45 ? "regular" : share < 0.86 ? "casual" : "new");
    }
  }

  /* Someone who walked in or called, and is not in the book of clients. */
  function strangerName(world) {
    world.strangers += 1;
    return shortName(world, world.dice, world.people.length + world.strangers);
  }

  function shortName(world, dice, number) {
    return world.isPreview ? "Sample client " + number : dice.pick(FIRST) + " " + dice.pick(LAST)[0] + ".";
  }

  /* Somebody who called, with a car or an address and no page in the book of clients. */
  function makeStranger(world) {
    return { row: { name: strangerName(world) }, isStranger: true, card: null, vehicle: null, address: null, zone: null, lots: [], choice: {} };
  }

  function contactOf(person) {
    return { name: person.row.name, email: person.row.email, phone: person.row.phone };
  }

  function makeCard(world, person, at) {
    const { dice } = world;
    const card = add(world, "cards", "cd", {
      client_id: person.row.id, brand: dice.pick(BRANDS), last4: String(dice.whole(1000, 9999)), exp_month: dice.whole(1, 12),
      exp_year: Number(world.today.slice(0, 4)) + dice.whole(1, 4), is_default: true, created_at: at
    });
    // Not a card at any payment service: only a name for this row.
    card.pm = "sample_" + card.id;
    return card;
  }

  /* The card a person saved. It is made the first time something is paid with it. */
  function cardOf(world, person, at) {
    if (!person.card) person.card = apart(world, "card|" + person.row.id, () => makeCard(world, person, at));
    if (at < person.card.created_at) person.card.created_at = at;
    return person.card;
  }

  /* Which of the shop's sizes a car is, by the words the shop uses for them. */
  function sizeOf(choices, body) {
    const looks = { sedan: /sedan|coupe|small|compact|car/i, suv: /suv|crossover|mid|large/i, truck: /truck|pick|large|xl/i, van: /van|minivan|xl|large|truck/i }[body];
    return choices.find((choice) => looks.test(choice.id + " " + choice.name)) || null;
  }

  function carOf(world, person, at) {
    if (person.vehicle) return person.vehicle;
    const { dice } = world;
    const [make, model, body, since] = world.isPreview ? ["Sample", "car", "sedan"] : dice.pick(CARS);
    const sizes = world.config.variants.find((variant) => /size|vehicle|car/i.test(variant.id + " " + variant.name));
    const choice = sizes ? sizeOf(sizes.choices, body) || dice.pick(sizes.choices) : null;
    if (sizes && choice) person.choice[sizes.id] = choice.id;
    const number = person.isStranger ? world.people.length + world.strangers : world.people.indexOf(person) + 1;
    const known = { year: Math.max(since || 0, Number(world.today.slice(0, 4)) - dice.whole(1, 12)), make, model, color: dice.pick(COLORS), plate: "SMPL" + String(number).padStart(3, "0"), size: choice ? choice.id : null };
    const row = person.isStranger ? null : add(world, "vehicles", "vh", Object.assign({ client_id: person.row.id, created_at: at }, known));
    person.vehicle = { id: row && row.id, row, facts: Object.keys(known).reduce((out, key) => (given(known[key]) ? Object.assign(out, { [key]: known[key] }) : out), {}) };
    return person.vehicle;
  }

  /* The zones a van goes to on this day, or null when it goes everywhere. */
  function zonesOn(world, date, resource) {
    if (!resource || !resource.zoneDays || !world.config.zones.length) return null;
    return resource.zoneDays[weekdayOf(date)] || [];
  }

  /* An address in one of the zones the shop goes to. The street is not a real one. */
  function addressOf(world, person, zones) {
    if (person.address) return person.address;
    const { config, dice, Engine } = world;
    const home = config.address || {};
    let postal = home.postal || "90001";
    let city = home.city || null;
    if (config.zones.length) {
      const zone = dice.pick(zones && zones.length ? config.zones.filter((one) => zones.includes(one.id)) : config.zones);
      const full = zone.zips.map((zip) => (zip.length < 5 ? (zip + "0002").slice(0, 3) + (zip + "0002").slice(-2) : zip));
      postal = full.find((zip) => { const found = Engine.zoneFor(config, zip); return (found && found.id ? found.id : found) === zone.id; }) || full[0];
      city = zone.name;
      person.zone = zone.id;
    }
    person.address = { line1: dice.whole(100, 9900) + " Sample Street", city, region: home.region || null, postal };
    for (const key of Object.keys(person.address)) if (!given(person.address[key])) delete person.address[key];
    person.row.address = person.address;
    return person.address;
  }

  /* ---------- what is ordered or booked ---------- */

  function weekdayOf(date) {
    return new Date(date + "T00:00:00Z").getUTCDay();
  }

  function isOffered(thing, date) {
    if (thing.hidden || thing.sell === false) return false;
    // An item has its weekdays in days. A service has them in only.days: there days is how long the job takes.
    const weekdays = thing.only ? thing.only.days : Array.isArray(thing.days) ? thing.days : null;
    if (weekdays && !weekdays.includes(weekdayOf(date))) return false;
    const dates = thing.dates || {};
    return (!dates.from || date >= dates.from) && (!dates.until || date <= dates.until);
  }

  /* One line of a booking or an order: choices where they are needed, an add-on now and then. */
  function lineFor(world, thing, person, qty) {
    const { dice } = world;
    const shown = (list) => (list || []).filter((id) => { const option = world.config.options.find((one) => one.id === id); return option && !option.hidden; });
    const options = [];
    const grouped = new Set();
    for (const group of thing.groups || []) {
      group.options.forEach((id) => grouped.add(id));
      const count = Math.max(group.min || 0, dice.chance(0.4) ? 1 : 0);
      options.push(...dice.shuffle(shown(group.options)).slice(0, Math.min(count, given(group.max) ? group.max : count)));
    }
    const loose = shown(thing.options).filter((id) => !grouped.has(id));
    if (loose.length && dice.chance(0.25)) options.push(dice.pick(loose));
    const variants = {};
    for (const id of thing.variants || []) {
      const variant = world.config.variants.find((one) => one.id === id);
      if (!variant) continue;
      const kept = person && variant.choices.find((choice) => choice.id === person.choice[id]);
      variants[id] = (kept || dice.pick(variant.choices)).id;
      if (person) person.choice[id] = variants[id];
    }
    const line = { id: thing.id, qty: qty || 1 };
    if (options.length) line.options = Array.from(new Set(options));
    if (Object.keys(variants).length) line.variants = variants;
    return line;
  }

  /* most: how many places a session still has for sample people. more: bigger parties, when the day is fuller than the
     book of clients is long, and further ahead, where nobody looks at every name. */
  function quantityFor(world, service, most, more) {
    const range = service.qty;
    if (service.mode === "session") return clamp(world.dice.pick([1, 1, 2, 2, 3]) + (more || 0), 1, Math.max(1, Math.min(service.capacity || 1, most || 10, range && range.max ? range.max : 10)));
    if (!range || !(range.min > 1)) return 1;
    const step = range.step || 1;
    const steps = Math.floor((Math.min(range.max || range.min * 3, range.min * 4) - range.min) / step);
    return range.min + step * world.dice.whole(0, Math.max(0, steps));
  }

  /* A party that belongs at this table: nobody books the big one for two when they can help it. */
  function partyFor(world, service, resource) {
    const seats = (resource && resource.seats) || {};
    const least = Math.max(service.partyMin || 1, seats.min || 1);
    const most = Math.max(least, Math.min(service.partyMax || 8, seats.max || 8));
    return clamp(world.dice.pick([2, 2, 2, 3, 4, 4, 5, 6]), least, most);
  }

  /* An answer to a question of a form, by its type. */
  function answerTo(world, field) {
    const { dice, words } = world;
    if (field.type === "choice") {
      const choice = dice.pick(field.choices || []);
      return choice && typeof choice === "object" ? choice.id : choice;
    }
    // What has to be ticked is ticked. The rest is mostly about health: nobody in a preview has any of it.
    if (field.type === "check") return field.required === true || (!world.isPreview && dice.chance(0.15));
    if (field.type === "number") return dice.whole(1, 5);
    if (field.type === "map") return field.parts && field.marks ? { [dice.pick(field.parts).id]: dice.pick(field.marks).id } : undefined;
    if (/allerg/i.test(field.label)) return world.isPreview ? "Sample answer" : dice.pick(["None", "None", "Lavender", "Latex"]);
    if (/plate/i.test(field.label)) return "SMPL" + dice.whole(100, 999);
    if (/first name|your name|^name/i.test(field.label)) return "Sample";
    return dice.pick(field.type === "long" ? words.long : words.field);
  }

  function answersTo(world, fields, share) {
    const out = {};
    for (const field of fields) {
      const value = field.required || world.dice.chance(share) ? answerTo(world, field) : undefined;
      if (given(value)) out[field.id] = value;
    }
    return Object.keys(out).length ? out : null;
  }

  /* ---------- the book: where there is room ---------- */

  function hold(world, reservations, booking) {
    for (const one of reservations) {
      const row = Object.assign({}, one, { booking_id: booking ? booking.id : null, active: true });
      world.reservations.push(row);
      for (let ms = one.start_at - DAY; ms < one.end_at + DAY; ms += DAY) {
        const date = dateOf(world, ms);
        if (!world.held.has(date)) world.held.set(date, new Set());
        world.held.get(date).add(row);
      }
    }
  }

  function stateOn(world, date, days) {
    const rows = new Set();
    for (let i = 0; i <= days; i += 1) for (const row of world.held.get(addDays(world, date, i)) || []) rows.add(row);
    return { reservations: Array.from(rows), stock: {}, orders: [], live_queue: null };
  }

  /* When this visit was booked: days before it, at an hour when people are awake, and always before today. */
  function bookedAt(world, date, service) {
    const { config, dice } = world;
    const least = Math.ceil(config.booking.leadMinutes / 1440) + (service.leadDays || 0) + (service.mode === "day" ? 1 : 0);
    const most = Math.max(least, Math.min(config.booking.horizonDays - 1, least + dice.pick([1, 2, 3, 5, 8, 12])));
    const ahead = dice.whole(least, most);
    const at = dayAt(world, addDays(world, date, -ahead), dice.whole(8 * 60, 21 * 60));
    return Math.min(at, world.start - dice.whole(2, 30) * HOUR);
  }

  /* The person who is due for a visit: the longest waiting first, never twice on one day. */
  function whoComes(world, date, service, seen, fate, zones) {
    // It is always the same one who does not show up.
    if (fate && fate.kind === "no_show") return world.people.find((person) => person.kind === "missing" && !seen.has(person)) || null;
    const due = whoCould(world, date, service, seen, true, zones);
    const free = due.length ? due : whoCould(world, date, service, seen, false, zones);
    return free.length ? free[world.dice.whole(0, Math.min(2, free.length - 1))] : null;
  }

  /* Those who are due, or with onlyDue false also those who may come a little early: to a sauna every other
     day, to a chair not twice in twelve days. zones: where the van goes that day. */
  function whoCould(world, date, service, seen, onlyDue, zones) {
    const isSession = service.mode === "session";
    const before = addDays(world, date, isSession ? -1 : -11);
    const month = addDays(world, date, -30);
    const early = (person) => person.visits > 0 && person.last < before && (person.kind === "regular" || (person.kind === "casual" && (isSession || person.last < month)));
    const isThere = (person) => !zones || !person.zone || zones.includes(person.zone);
    return world.people.filter((person) => !seen.has(person) && isThere(person) && (person.due <= date || (!onlyDue && early(person))) && canCome(world, person, service))
      .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  }

  function canCome(world, person, service) {
    if (service.mode === "day" && person.kind !== "casual") return false;
    // Someone with visits left on a pack comes for those.
    if (person.lots.length) return person.lots.some((lot) => lot.serviceId === service.id);
    return true;
  }

  function creditFor(person, service, at, qty) {
    if (qty > 1) return null;
    return person.lots.find((lot) => lot.serviceId === service.id && lot.from <= at && (!given(lot.expiresAt) || lot.expiresAt > at) && (lot.left === null || lot.left >= qty)) || null;
  }

  function factsWith(lot, at) {
    const facts = { nowMs: at, gift: null, credits: [], plan: null };
    if (!lot) return facts;
    if (lot.planId) facts.plan = { id: lot.planId, serviceId: lot.serviceId, left: lot.left === null ? lot.perDay || 1 : lot.left };
    else facts.credits.push({ serviceId: lot.serviceId, left: lot.left, expiresAt: lot.expiresAt });
    return facts;
  }

  /* A place from the engine, or null. Asking for the whole list of openings is slow, so a gap that looks right is
     tried first. The engine has the last word either way. Sets request.slot. */
  function findPlace(world, date, service, request, state, at, options) {
    const { config, dice, Engine } = world;
    const ask = (start, resourceId) => {
      request.slot = { start, resourceId };
      const place = Engine.place(config, request, state, at);
      return place.ok ? place : null;
    };
    if (options.start) return ask(options.start, options.resource ? options.resource.id : null);
    if (options.resource && options.resource.kind !== "van" && ["appointment", "table"].includes(service.mode)) {
      const gaps = gapsOn(world, date, options.resource, service, state);
      if (!gaps.length) return null;
      const place = ask(dice.pick(gaps), options.resource.id);
      if (place) return place;
    }
    const found = Engine.slots(config, Object.assign({ date }, request, { slot: undefined }, options.resource ? { resourceId: options.resource.id } : {}), state, at);
    if (!found.slots.length) return null;
    const slot = dice.pick(found.slots);
    return ask(slot.start, slot.resourceId);
  }

  /* Starts on the grid with enough room behind them for the service alone. */
  function gapsOn(world, date, resource, service, state) {
    const taken = state.reservations.filter((row) => row.resource_id === resource.id);
    const midnight = dayAt(world, date, 0);
    const length = lengthOf(service) * MINUTE;
    const out = [];
    for (const [from, to] of openRanges(world, date, resource)) {
      for (let minute = from; minute * MINUTE + length <= to * MINUTE; minute += world.config.booking.slotMinutes) {
        const start = midnight + minute * MINUTE;
        if (!taken.some((row) => row.start_at < start + length && row.end_at > start)) out.push(start);
      }
    }
    return out;
  }

  /* Tries to put one visit in the book on this date. Gives the booking, or null when there is no room. */
  function bookVisit(world, date, service, options) {
    const { config, dice, Engine } = world;
    const seen = options.seen;
    const fate = options.fate || null;
    // Today everybody has filled in the form. For a later day somebody may have called, and does it when they come.
    const isEarly = date > world.today;
    const walkIn = options.walkIn && !fate && (isEarly || (!service.vehicle && !service.address && !(service.forms || []).length));
    const zones = service.address ? zonesOn(world, date, options.resource) : null;
    if (zones && !zones.length) return null;
    const person = walkIn ? null : whoComes(world, date, service, seen, fate, zones);
    const isDesk = walkIn || (!fate && dice.chance(0.2));
    if (!person && !walkIn) return null;
    const at = bookedAt(world, date, service);
    const stranger = walkIn ? makeStranger(world) : null;
    const car = service.vehicle ? carOf(world, person || stranger, at) : null;
    const address = service.address ? addressOf(world, person || stranger, zones) : null;
    const qty = quantityFor(world, service, options.most, options.more);
    const lines = [lineFor(world, service, person || stranger, qty)];
    const request = { kind: "booking", lines };
    if (service.mode === "table") request.partySize = partyFor(world, service, options.resource);
    if (address) request.postal = address.postal;
    const state = stateOn(world, date, service.mode === "days" ? 14 : 1);
    if (options.keep) state.reservations.push(options.keep);
    const place = findPlace(world, date, service, request, state, at, options);
    if (!place) return null;
    const lot = person && !isDesk ? creditFor(person, service, at, qty) : null;
    if (lot) request.useCredit = true;
    // A visit that was taken down at the desk has no terms: the customer agreed to nothing.
    const quote = Engine.quote(isDesk ? withoutTerms(world) : config, request, factsWith(lot, at));
    if (!quote.ok || (fate && fate.kind === "no_show" && fate.needsFee && !quote.policy.noShowFeeCents)) return null;
    return writeVisit(world, { date, service, person, stranger, car, address, request, quote, place, lot, at, isDesk, walkIn, fate });
  }

  const NO_TERMS = { type: "none", lateFee: null, noShow: null, under: null, withCredit: null };

  function withoutTerms(world) {
    if (!world.plainConfig) {
      const { config } = world;
      const services = config.services.map((service) => Object.assign({}, service, { policy: null }));
      const byId = services.reduce((out, one) => Object.assign(out, { [one.id]: one }), Object.create(null));
      world.plainConfig = Object.assign({}, config, { policy: Object.assign({}, config.policy || {}, NO_TERMS), services, index: Object.assign({}, config.index, { services: byId }) });
    }
    return world.plainConfig;
  }

  function writeVisit(world, visit) {
    const { dice, now, words } = world;
    const { person, quote, place, request, at } = visit;
    const row = add(world, "bookings", "bk", {
      ref: world.ref(), client_id: person ? person.row.id : null, contact: person ? contactOf(person) : { name: visit.stranger.row.name, email: null, phone: null },
      status: place.end_at <= now ? "done" : place.start_at <= now ? "arrived" : "confirmed", mode: place.mode, start_at: place.start_at, end_at: place.end_at,
      resource_id: place.resource_id, party_size: request.partySize || 1, lines: request.lines, quote, answers: answersTo(world, visit.service.questions || [], 0.5),
      note: !visit.walkIn && dice.chance(0.15) ? dice.pick(words.booking) : null, zone: place.zone || null, address: visit.address, vehicle_id: visit.car ? visit.car.id : null,
      vehicle: visit.car ? visit.car.facts : null, source: visit.isDesk ? "staff" : "site", agreed_at: quote.policy.type !== "none" ? at : null, card_id: null,
      extras: [], visit_notes: null, visit_data: null, fee_done: false, hold_at: null, balance_at: null, moves: 0, sample: true, created_at: at
    });
    const booking = { row, person, visit, payments: [], reservations: place.reservations };
    if (place.end_at > now - LINK_DAY) withLink(world, row, "manage", "manage_hash");
    apart(world, "ahead|" + row.id, () => payAhead(world, booking));
    if (visit.lot) useLot(world, booking, visit.lot);
    if (person) {
      person.visits += 1;
      person.last = visit.date;
      if (!given(person.row.created_at) || at < person.row.created_at) person.row.created_at = at;
      person.due = addDays(world, visit.date, person.pace + dice.whole(-3, 4));
    }
    if (visit.fate && row.end_at <= now && person && fateOf(world, booking, visit.fate)) return booking;
    hold(world, place.reservations, row);
    if (row.status === "done") apart(world, "after|" + row.id, () => finishVisit(world, booking));
    if (row.status === "arrived" && person) person.row.last_visit_at = row.start_at;
    return booking;
  }

  /* ---------- money of a visit ---------- */

  function pay(world, ids, fields) {
    const cents = fields.amount_cents || 0;
    const isTaken = fields.status === undefined || fields.status === "succeeded";
    return add(world, "payments", "py", Object.assign({
      status: "succeeded", tip_cents: 0, captured_cents: isTaken && fields.mode !== "setup" ? cents : 0, refunded_cents: 0, currency: world.config.currency.toLowerCase(),
      created_at: fields.settled_at, sample: true
    }, ids, fields));
  }

  function byCard(card) {
    return { card_id: card.id, card_brand: card.brand, card_last4: card.last4 };
  }

  /* The payment step of the booking, as the policy asked for it on that day. */
  function payAhead(world, booking) {
    const { row, person, visit } = booking;
    const { quote } = row;
    const { now } = world;
    if (!person || visit.isDesk) return;
    const needsCard = quote.dueNowCents > 0 || quote.holdCents > 0 || quote.policy.needsCard;
    if (!needsCard) return;
    const card = cardOf(world, person, visit.at);
    const ids = { client_id: person.row.id, booking_id: row.id };
    const take = (fields) => booking.payments.push(pay(world, ids, Object.assign(byCard(card), fields)));
    row.card_id = card.id;
    if (quote.dueNowCents > 0) take({ kind: quote.policy.type === "deposit" ? "deposit" : "prepay", mode: "pay", amount_cents: quote.dueNowCents, settled_at: visit.at });
    const heldAt = quote.holdWhen === "now" ? visit.at : quote.holdWhen === "later" ? quote.holdAt : null;
    if (quote.holdWhen !== "now" && !quote.dueNowCents) take({ kind: "card_setup", mode: "setup", amount_cents: 0, settled_at: visit.at });
    if (heldAt !== null && quote.holdCents > 0) {
      if (heldAt <= now) take({ kind: "hold", mode: "hold", status: "authorized", amount_cents: quote.holdCents, settled_at: heldAt, lapses_at: heldAt + 7 * DAY, off_session: quote.holdWhen === "later" });
      else row.hold_at = heldAt;
    }
    if (given(quote.balanceAt)) {
      if (quote.balanceAt <= now) take({ kind: "balance", mode: "saved", amount_cents: quote.dueLaterCents, settled_at: Math.max(quote.balanceAt, visit.at + MINUTE), off_session: true });
      else row.balance_at = quote.balanceAt;
    }
  }

  function dueOf(world, booking) {
    return world.Engine.due(booking.row, booking.payments).dueCents;
  }

  function holdOf(booking) {
    return booking.payments.find((payment) => payment.mode === "hold" && payment.status === "authorized") || null;
  }

  function letHoldGo(booking) {
    const held = holdOf(booking);
    if (held) held.status = "canceled";
  }

  /* The visit is over: what was added, the rest, the tip, the notes. */
  function finishVisit(world, booking) {
    const { dice, config, words, now } = world;
    const { row, person } = booking;
    const over = Math.min(row.end_at + dice.whole(1, 9) * MINUTE, now);
    if (person && dice.chance(0.05)) {
      const [name, cents] = words.extra;
      row.extras = [{ id: world.id("ex"), item_id: null, kind: "custom", name, cents, qty: 1, taxable: false, by_staff: world.owner.id, at: over }];
    }
    letHoldGo(booking);
    const due = dueOf(world, booking);
    const base = row.quote.subtotalCents - (row.quote.discountCents || 0);
    const tip = base > 0 && config.tips.percents.length && dice.chance(0.7) ? Math.round((base * dice.pick(config.tips.percents)) / 100) : 0;
    const ids = { client_id: person ? person.row.id : null, booking_id: row.id };
    const mode = person && person.card && row.card_id ? dice.pick(["saved", "saved", "saved", "cash", "reader"]) : dice.pick(["cash", "reader", "reader"]);
    const kind = due > 0 ? "balance" : "tip";
    // A card can not be charged less than 50 cents.
    if (due + tip >= 50) booking.payments.push(pay(world, ids, Object.assign({ kind, mode, amount_cents: due + tip, tip_cents: tip, settled_at: over }, mode === "saved" ? byCard(person.card) : {})));
    if (!person) return;
    person.row.last_visit_at = Math.max(person.row.last_visit_at || 0, row.start_at);
    if (dice.chance(0.35)) row.visit_notes = dice.pick(words.visit);
    if (dice.chance(0.6)) row.visit_data = answersTo(world, config.visitFields, 0.7);
  }

  /* What does not go to plan: a late cancellation, one in good time, a visit nobody came to, a refund.
     True when it happened to this booking. The amounts come from the engine, as they would have on the day. */
  function fateOf(world, booking, fate) {
    const { Engine, config, dice } = world;
    const { row, visit } = booking;
    if (fate.kind === "no_show") {
      const outcome = Engine.noShowOutcome(row, booking.payments, config);
      row.status = "no_show";
      settleOutcome(world, booking, outcome, row.start_at + 40 * MINUTE, "fee_no_show");
    } else {
      const isLate = fate.kind === "late_cancel";
      const gap = isLate ? 3 * HOUR : Math.max(2 * DAY, ((config.policy && config.policy.cancelHours) || 24) * HOUR + 5 * HOUR);
      const at = row.start_at - gap;
      if (at <= visit.at) return false;
      const outcome = Engine.cancelOutcome(row, booking.payments, at, config, "client");
      if (isLate && !outcome.feeCents) return false;
      if (!isLate && !outcome.free) return false;
      Object.assign(row, { status: "cancelled", cancelled_at: at, cancelled_by: "client", quote: Object.assign({}, row.quote, { outcome, toApply: outcome }) });
      settleOutcome(world, booking, outcome, at, "fee_late_cancel");
      if (isLate) booking.person.due = addDays(world, visit.date, dice.whole(5, 12));
    }
    fate.done = true;
    return true;
  }

  function settleOutcome(world, booking, outcome, at, feeKind) {
    const { row, person } = booking;
    const held = holdOf(booking);
    if (held && outcome.fromHoldCents > 0) Object.assign(held, { status: "succeeded", captured_cents: outcome.fromHoldCents, settled_at: at });
    else if (held) held.status = "canceled";
    let back = outcome.refundCents || 0;
    for (const payment of booking.payments.filter((one) => one.status === "succeeded" && one.captured_cents > 0 && one.mode !== "hold")) {
      const part = Math.min(back, payment.captured_cents - payment.refunded_cents);
      if (part > 0) giveBack(world, payment, part, at, "cancelled");
      back -= Math.max(0, part);
    }
    if (outcome.chargeCents > 0 && person && person.card) {
      booking.payments.push(pay(world, { client_id: person.row.id, booking_id: row.id }, Object.assign({ kind: feeKind, mode: "saved", amount_cents: outcome.chargeCents, settled_at: at + MINUTE, off_session: true }, byCard(person.card))));
    }
    if (outcome.returnCredit && booking.used) returnLot(world, booking, at);
    Object.assign(row, { fee_done: true, hold_at: null, balance_at: null });
  }

  function giveBack(world, payment, cents, at, reason) {
    payment.refunded_cents += cents;
    add(world, "refunds", "rf", { payment_id: payment.id, amount_cents: cents, reason, status: "succeeded", by_staff: reason === "cancelled" ? null : world.owner.id, created_at: at });
  }

  /* ---------- packs, plans, gift cards, prepaid codes ---------- */

  function useLot(world, booking, lot) {
    const { row, person } = booking;
    const used = row.quote.creditUsed;
    if (!used) return;
    const isOpen = lot.left === null;
    if (!isOpen) lot.left -= used.count;
    booking.used = { lot, count: used.count };
    add(world, "credits", "cr", creditRow(person, lot, isOpen ? 0 : -used.count, "used", row, 0));
  }

  function returnLot(world, booking, at) {
    const { lot, count } = booking.used;
    if (lot.left !== null) lot.left += count;
    add(world, "credits", "cr", Object.assign(creditRow(booking.person, lot, lot.left === null ? 0 : count, "returned", booking.row, 1), { created_at: at }));
  }

  function creditRow(person, lot, delta, reason, booking, number) {
    return {
      client_id: person.row.id, service_id: lot.serviceId, delta, expires_at: lot.expiresAt, purchase_id: lot.purchaseId, membership_id: lot.membershipId || null,
      booking_id: booking.id, reason, ref: number ? booking.id + ":" + number : booking.id, created_at: booking.created_at
    };
  }

  /* A purchase with its payment. Null when the shop's own rules do not allow it. */
  function buy(world, person, request, detail, at, mode) {
    const quote = world.Engine.quote(world.config, request, { nowMs: at });
    if (!quote.ok || !(quote.dueNowCents > 0)) return null;
    const row = add(world, "purchases", "pu", {
      client_id: person.row.id, contact: contactOf(person), kind: request.kind, status: "paid", detail: typeof detail === "function" ? detail(quote) : detail, quote, sample: true, created_at: at
    });
    withLink(world, row, "purchase", "token_hash");
    const card = mode ? null : cardOf(world, person, at);
    pay(world, { client_id: person.row.id, purchase_id: row.id }, Object.assign({ kind: request.kind, mode: mode || "pay", amount_cents: quote.dueNowCents, tip_cents: Math.min(quote.tipCents || 0, quote.dueNowCents), settled_at: at }, card ? byCard(card) : {}));
    if (!given(person.row.created_at) || at < person.row.created_at) person.row.created_at = at;
    return row;
  }

  function issue(world, purchase, fields, at) {
    const uses = given(fields.uses_left) ? fields.uses_left : null;
    const cents = fields.balance_cents || 0;
    const row = add(world, "vouchers", "vc", Object.assign({ status: "active", link_v: 1, initial_cents: cents, balance_cents: 0, uses_left: null, purchase_id: purchase.id, sample: true, created_at: at }, fields));
    world.hashes.push(world.Ops.voucherCode(world.ctx, row).then((code) => { row.code_hash = code.hash; row.code_hint = code.hint; }));
    move(world, row, { delta_cents: cents, delta_uses: uses || 0, reason: "issued", purchase_id: purchase.id }, at, true);
    return row;
  }

  /* One change of a voucher with its row in the ledger: the balance is always the sum of its moves. */
  function move(world, voucher, fields, at, isFirst) {
    add(world, "voucher_moves", "vm", Object.assign({ voucher_id: voucher.id, delta_cents: 0, delta_uses: 0, by_staff: isFirst ? null : world.owner.id, created_at: at }, fields));
    if (isFirst) return;
    voucher.balance_cents += fields.delta_cents || 0;
    if (voucher.uses_left !== null) voucher.uses_left += fields.delta_uses || 0;
    voucher.last_used_at = at;
    if (!voucher.balance_cents && !voucher.uses_left && voucher.kind !== "pass") voucher.status = "used";
  }

  function endOfDay(world, at, days) {
    return dayAt(world, addDays(world, dateOf(world, at), days), 24 * 60);
  }

  function somewhen(world, from, to) {
    return dayAt(world, addDays(world, world.today, -world.dice.whole(from, to)), world.dice.whole(9 * 60, 20 * 60));
  }

  function nameOf(world, id) {
    const thing = world.config.services.concat(world.config.items).find((one) => one.id === id);
    return thing ? thing.name : id;
  }

  function* makePacks(world, people) {
    for (const pack of world.config.packs) {
      for (const person of people.splice(0, 3)) {
        yield;
        const at = somewhen(world, 12, 70);
        const purchase = buy(world, person, { kind: "pack", packId: pack.id }, { packId: pack.id, pack: { serviceId: pack.serviceId, count: pack.count, expiresDays: pack.expiresDays, asCode: pack.asCode }, vehicle: null }, at);
        if (!purchase) continue;
        const expiresAt = pack.expiresDays ? endOfDay(world, at, pack.expiresDays) : null;
        const isService = world.config.services.some((service) => service.id === pack.serviceId);
        if (pack.asCode || !isService) {
          const voucher = issue(world, purchase, {
            kind: "code", service_id: isService ? pack.serviceId : null, uses_left: pack.count, expires_at: expiresAt, client_id: person.row.id, recipient: contactOf(person),
            item: { id: pack.serviceId, name: nameOf(world, pack.serviceId), paidCents: purchase.quote.totalCents }
          }, at);
          scanSome(world, voucher, at, world.dice.whole(1, pack.count - 1));
          continue;
        }
        add(world, "credits", "cr", { client_id: person.row.id, service_id: pack.serviceId, delta: pack.count, expires_at: expiresAt, purchase_id: purchase.id, reason: "pack", ref: purchase.id, created_at: at });
        person.lots.push({ serviceId: pack.serviceId, purchaseId: purchase.id, left: pack.count, expiresAt, from: at });
        person.pace = world.dice.whole(8, 14);
        person.due = dateOf(world, at + DAY);
      }
    }
  }

  /* Uses at the counter, on days the shop is open, one a day. */
  function scanSome(world, voucher, from, uses) {
    const { Engine, config, dice, now } = world;
    let date = addDays(world, dateOf(world, from), 1);
    for (let left = uses; left > 0 && date < world.today; date = addDays(world, date, dice.whole(1, 9))) {
      const hours = Engine.hoursOn(config, date);
      if (!hours.length) continue;
      const at = dayAt(world, date, dice.whole(hours[0][0], hours[0][1] - 1));
      if (at >= now) break;
      move(world, voucher, { delta_uses: -1, reason: "redeemed" }, at);
      left -= 1;
    }
  }

  function periodEnd(plan, at) {
    return at + (plan.interval === "week" ? 7 : plan.interval === "year" ? 365 : 30) * DAY;
  }

  function* makePlans(world, people) {
    for (const plan of world.config.plans) {
      for (const person of people.splice(0, 3)) {
        yield;
        const at = somewhen(world, 5, 95);
        const isService = world.config.services.some((service) => service.id === plan.serviceId);
        const terms = { id: plan.id, name: plan.name, serviceId: plan.serviceId, perPeriod: plan.perPeriod, perDay: plan.perDay, asCode: plan.asCode, interval: plan.interval, priceCents: plan.priceCents };
        const car = world.config.trade === "carcare" ? carOf(world, person, at) : null;
        const purchase = buy(world, person, { kind: "plan", planId: plan.id }, { planId: plan.id, vehicle: car ? { id: car.id } : null, plan: terms }, at);
        if (!purchase) continue;
        const member = add(world, "memberships", "mb", { client_id: person.row.id, plan_id: plan.id, status: "active", purchase_id: purchase.id, card_id: person.card.id, vehicle_id: car ? car.id : null, sample: true, created_at: at });
        const pass = plan.asCode ? issue(world, purchase, {
          kind: "pass", uses_left: plan.perPeriod, per_day: plan.perDay || 1, service_id: isService ? plan.serviceId : null, item: { id: plan.id, name: plan.name }, client_id: person.row.id,
          membership_id: member.id, recipient: contactOf(person)
        }, at) : null;
        apart(world, "periods|" + member.id, () => {
          payPeriods(world, person, plan, purchase, member, pass, at);
          if (pass) scanSome(world, pass, Math.max(at, member.period_end - 30 * DAY), Math.min(4, plan.perPeriod || 4));
        });
      }
    }
  }

  /* Every bill since the start is one period. What was left of the one before ended with it. */
  function payPeriods(world, person, plan, purchase, member, pass, start) {
    for (let at = start, number = 0; at <= world.now; at = periodEnd(plan, at), number += 1) {
      const end = periodEnd(plan, at);
      if (number > 0) pay(world, { client_id: person.row.id, purchase_id: purchase.id }, Object.assign({ kind: "plan", mode: "saved", amount_cents: plan.priceCents, settled_at: at, off_session: true }, byCard(person.card)));
      const counted = plan.asCode || !given(plan.perPeriod) ? 0 : plan.perPeriod;
      add(world, "credits", "cr", { client_id: person.row.id, service_id: plan.serviceId, delta: counted, expires_at: end, purchase_id: purchase.id, membership_id: member.id, reason: "period", ref: purchase.id + ":" + number, created_at: at });
      if (!plan.asCode && plan.serviceId) {
        person.lots.push({ planId: plan.id, serviceId: plan.serviceId, purchaseId: purchase.id, membershipId: member.id, left: given(plan.perPeriod) ? plan.perPeriod : null, perDay: plan.perDay, expiresAt: end, from: at });
      }
      member.period_end = end;
    }
    if (person.lots.length) Object.assign(person, { pace: world.dice.whole(5, 9), due: dateOf(world, start + DAY) });
  }

  /* Some for an amount, some for a service. Half of them were used at least once. */
  function* makeGifts(world) {
    const { config, dice } = world;
    const gift = config.gift;
    const count = world.hints.gifts === undefined ? 8 : clamp(world.hints.gifts, 0, 60);
    if (!gift || !world.people.length) return;
    const amounts = (gift.amountsCents || []).length ? gift.amountsCents : gift.minCents ? [gift.minCents] : [];
    for (let i = 0; i < count; i += 1) {
      yield;
      const serviceId = gift.services.length && (dice.chance(0.3) || !amounts.length) ? dice.pick(gift.services) : null;
      if (!serviceId && !amounts.length) return;
      const amountCents = serviceId ? null : dice.pick(amounts);
      const at = somewhen(world, i < 2 ? 1 : 3, i < 2 ? 4 : 100);
      const buyer = someoneAt(world, at);
      if (!buyer) continue;
      const others = world.people.filter((person) => person !== buyer);
      const to = others.length ? dice.pick(others) : buyer;
      const message = world.isPreview ? "Sample message" : dice.pick(GIFT_WORDS);
      const design = gift.designs.length ? dice.pick(gift.designs).id : null;
      const purchase = buy(world, buyer, serviceId ? { kind: "gift", serviceId } : { kind: "gift", amountCents }, {
        amountCents, serviceId, to: { name: to.row.name, email: to.row.email }, from: { name: buyer.row.name, email: buyer.row.email }, message, sign: null, design, deliverAt: null
      }, at);
      if (!purchase) continue;
      const voucher = issue(world, purchase, Object.assign({
        recipient: { name: to.row.name, email: to.row.email }, message, design, delivered_at: at + MINUTE, client_id: null, expires_at: gift.expiresDays ? endOfDay(world, at, gift.expiresDays) : null
      }, serviceId ? { kind: "service", service_id: serviceId, uses_left: 1, item: { id: serviceId, name: nameOf(world, serviceId), paidCents: purchase.quote.totalCents } } : { kind: "gift", balance_cents: amountCents }), at);
      const usedAt = dayAt(world, addDays(world, dateOf(world, at), dice.whole(2, 20)), 13 * 60);
      if (i % 2 === 0 || usedAt >= world.start) continue;
      if (serviceId) move(world, voucher, { delta_uses: -1, reason: "redeemed" }, usedAt);
      else move(world, voucher, { delta_cents: -Math.min(amountCents, dice.pick([amountCents, 500 * dice.whole(2, 9)])), reason: "redeemed" }, usedAt);
    }
  }

  /* Washes paid ahead: codes for items, for shops with a live line or passes. */
  function* makeCodes(world) {
    const { config, dice } = world;
    const sold = config.items.filter((item) => !item.hidden && item.sell !== false && item.priceCents > 0 && !item.days);
    if (!sellsCodes(config) || !sold.length || !world.people.length) return;
    for (let i = 0; i < 14; i += 1) {
      yield;
      const at = somewhen(world, i < 3 ? 1 : 2, i < 3 ? 2 : 45);
      const person = someoneAt(world, at);
      if (!person) continue;
      const item = dice.pick(sold);
      const least = item.qty && item.qty.min ? item.qty.min : 1;
      const line = lineFor(world, item, person, Math.max(least, dice.pick([1, 1, 2, 3])));
      const purchase = buy(world, person, { kind: "code", lines: [line] }, (quote) => ({ lines: quote.lines, vehicle: null }), at);
      if (!purchase) continue;
      person.orders += 1;
      const bought = purchase.quote.lines[0];
      const voucher = issue(world, purchase, {
        kind: "code", uses_left: bought.qty, client_id: person.row.id, recipient: contactOf(person),
        item: { id: bought.id, name: bought.name, options: bought.options, variants: bought.variants, paidCents: purchase.quote.totalCents }
      }, at);
      if (i % 3 > 0) scanSome(world, voucher, at, dice.whole(1, bought.qty));
    }
  }

  /* A queue without lanes is not a live line: that shop has a counter. */
  function hasLanes(config) {
    return !!config.queue && config.queue.lanes.length > 0;
  }

  function sellsCodes(config) {
    return hasLanes(config) || !!(config.passes && (config.passes.selfRefund || config.passes.prefix));
  }

  /* ---------- filling the days ---------- */

  /* When someone works, close enough to plan with: their own hours, or the shop's. */
  function openRanges(world, date, resource) {
    if (resource && (resource.off || []).includes(date)) return [];
    return hoursWithin(world, date, resource && resource.hours);
  }

  /* The hours of a person or the kitchen, or the shop's. On a day with one-off hours nobody works outside them. */
  function hoursWithin(world, date, own) {
    const shop = world.Engine.hoursOn(world.config, date);
    if (!shop.length || !own) return shop;
    const mine = own[weekdayOf(date)] || [];
    if (!(world.config.hoursOn || {})[date]) return mine;
    const out = [];
    for (const [from, to] of shop) for (const range of mine) if (Math.max(from, range[0]) < Math.min(to, range[1])) out.push([Math.max(from, range[0]), Math.min(to, range[1])]);
    return out;
  }

  function openMinutes(world, date, resource) {
    return sum(openRanges(world, date, resource), (range) => range[1] - range[0]);
  }

  /* Who can be booked and for what: [{ resource, services }] for people, tables, vans and bays. */
  function poolsOf(world) {
    const { config } = world;
    const booked = config.services.filter((service) => !service.hidden && ["appointment", "table"].includes(service.mode));
    return config.resources.map((resource) => ({
      resource,
      services: booked.filter((service) => (service.resourceKind || (service.mode === "table" ? "table" : "staff")) === resource.kind && (!(service.resources || []).length || service.resources.includes(resource.id)) &&
        (!(resource.services || []).length || resource.services.includes(service.id)))
    })).filter((pool) => pool.services.length);
  }

  function lengthOf(service) {
    const table = (service.minutesByParty || [])[0];
    return Math.max(20, service.minutes || (table && table[1]) || 60) + ((service.buffer && service.buffer.before + service.buffer.after) || 0);
  }

  /* How busy a day is, against a normal busy day. Four months ago it was quieter. The next two weeks are as full as
     today, because a page shows them side by side. After that it thins out. */
  function shareOn(ahead, curve) {
    if (ahead >= 0) return ahead <= FULL_AHEAD ? 1 : Math.pow(0.7, ahead - FULL_AHEAD);
    const back = -ahead;
    return back <= FULL_DAYS ? 1 : 0.06 + 0.94 * Math.exp(-(back - FULL_DAYS) / curve);
  }

  /* How many visits a normal day has in each pool, so the four months can be kept to a size a phone can carry. */
  function curveFor(perDay) {
    let curve = 90;
    const total = (value) => { let count = 0; for (let back = 1; back <= DAYS_BACK; back += 1) count += perDay * 0.85 * shareOn(-back, value); return count; };
    while (curve > 3 && total(curve) > MOST_PAST) curve *= 0.8;
    return curve;
  }

  function weightedService(world, services, date) {
    const open = services.filter((service) => isOffered(service, date));
    if (!open.length) return null;
    // The first ones on the list are what a shop sells most.
    return open[Math.min(world.dice.whole(0, open.length - 1), world.dice.whole(0, open.length - 1))];
  }

  function* fillDays(world) {
    const { config } = world;
    const busy = world.hints.busy === undefined ? 0.6 : world.hints.busy;
    const pools = poolsOf(world);
    const sessions = config.services.filter((service) => !service.hidden && service.mode === "session");
    const rare = config.services.filter((service) => !service.hidden && ["day", "days"].includes(service.mode));
    const curves = clockCurves(world, pools);
    const curveOf = (pool) => curves.find((one) => one.pools.includes(pool)) || null;
    const usual = sum(pools, (pool) => (openMinutesUsually(world, pool.resource) * (curveOf(pool) ? averageLoad(world, curveOf(pool)) : busy)) / (sum(pool.services, lengthOf) / pool.services.length));
    const usualSessions = sum(sessions, (service) => (startsUsually(service) * (service.capacity || 8) * (averageOf(loadOn(world, service.id, 3)) || busy)) / 1.8);
    const perDay = usual + usualSessions;
    // Where everybody fills in a form there are no strangers, so the days can only be as full as the book of clients is long.
    const strangers = pools.length > 0 || sessions.some((service) => !(service.forms || []).length);
    const most = strangers ? MOST_A_DAY : Math.min(MOST_A_DAY, Math.max(1, world.people.length / 6));
    const size = perDay > most ? most / perDay : 1;
    const curve = curveFor(perDay * size);
    // back: from how many days ago it may happen. The first visit that fits is the one.
    const fates = [
      { kind: "no_show", back: 34 }, { kind: "cancel", back: 20 }, { kind: "no_show", back: 11, needsFee: true }, { kind: "late_cancel", back: 8 }, { kind: "cancel", back: 4 }, { kind: "late_cancel", back: 3 }
    ].filter((fate) => !world.isPreview || fate.kind === "cancel");
    // A shop with eight full chairs has more visits in two weeks than a phone should carry. The first days stay as they are.
    const near = perDay * 0.85 * (KNOWN_AHEAD + 1);
    const thin = clamp((MOST_AHEAD - near) / Math.max(1, perDay * 0.85 * (FULL_AHEAD - KNOWN_AHEAD)), 0.3, 1);
    const last = Math.min(DAYS_AHEAD, config.booking.horizonDays - 1);
    for (let ahead = -DAYS_BACK; ahead <= last; ahead += 1) {
      const date = addDays(world, world.today, ahead);
      const part = (ahead < 0 ? size : ahead > KNOWN_AHEAD ? thin : 1) * shareOn(ahead, curve);
      const day = { date, ahead, part, share: busy * part, isFar: ahead > KNOWN_AHEAD, seen: new Set(), fates: fates.filter((fate) => !fate.done && ahead < 0 && -ahead <= fate.back) };
      for (const one of curves) yield* fillByClock(world, day, one);
      for (const [number, pool] of pools.entries()) if (!curveOf(pool)) yield* fillPool(world, day, pool, number);
      for (const service of sessions) yield* fillSessions(world, day, service);
      for (const service of rare) fillRare(world, day, service);
      yield;
    }
    // Catering and paint jobs are booked weeks before, so their calendar goes on.
    for (let ahead = last + 1; rare.length && ahead <= Math.min(RARE_AHEAD, config.booking.horizonDays - 1); ahead += 1) {
      const day = { date: addDays(world, world.today, ahead), ahead, share: busy, seen: new Set(), fates: [] };
      for (const service of rare) fillRare(world, day, service);
      yield;
    }
  }

  /* Whether the next visit of a day is somebody who is not in the book of clients. usual: how often that is so today. */
  function isStranger(world, day, usual) {
    return world.dice.chance(day.isFar ? 0.8 : usual);
  }

  /* ---- seed.load: how full the day is, start by start ---- */

  /* What shop.js says about a service on this weekday: a list for a session, times of day for the rest. */
  function loadOn(world, serviceId, weekday) {
    const load = (world.hints.load || {})[serviceId];
    if (!load) return null;
    const isWeekend = weekday === 0 || weekday === 6;
    return (isWeekend ? load.weekend || load.weekday : load.weekday || load.weekend) || null;
  }

  function averageOf(list) {
    return Array.isArray(list) && list.length ? sum(list, Number) / list.length : 0;
  }

  function minutesOf(clock) {
    const [hours, minutes] = clock.split(":").map(Number);
    return hours * 60 + minutes;
  }

  /* The share of the chairs or tables taken at a minute of the day. Between two times it goes evenly from one to the other. */
  function shareAt(points, minute) {
    const known = Object.keys(points).map((clock) => [minutesOf(clock), clamp(Number(points[clock]) || 0, 0, 1)]).sort((a, b) => a[0] - b[0]);
    if (!known.length || minute < known[0][0] || minute > known[known.length - 1][0]) return 0;
    const next = known.findIndex((point) => point[0] >= minute);
    if (known[next][0] === minute) return known[next][1];
    const [from, low] = known[next - 1];
    const [to, high] = known[next];
    return low + ((high - low) * (minute - from)) / (to - from);
  }

  /* The services with such a curve, each with the people or tables that do it. */
  function clockCurves(world, pools) {
    const taken = new Set();
    return Object.keys(world.hints.load || {}).map((serviceId) => {
      const mine = pools.filter((pool) => !taken.has(pool) && pool.services.some((service) => service.id === serviceId));
      mine.forEach((pool) => taken.add(pool));
      return { serviceId, pools: mine };
    }).filter((curve) => curve.pools.length);
  }

  /* The share of a whole day that is taken, on a Wednesday. */
  function averageLoad(world, curve) {
    const points = loadOn(world, curve.serviceId, 3) || {};
    let total = 0;
    for (let minute = 0; minute < 24 * 60; minute += 30) total += shareAt(points, minute) * 30;
    return total / Math.max(1, openMinutesUsually(world, null));
  }

  function startsUsually(service) {
    return sum(service.schedule || [], (entry) => entry.days.length * entry.starts.length) / 7;
  }

  /* Walks through the day and seats people until as many chairs or tables are taken as the curve says. */
  function* fillByClock(world, day, curve) {
    const { config, dice } = world;
    const points = loadOn(world, curve.serviceId, weekdayOf(day.date));
    const ranges = openRanges(world, day.date, null);
    if (!points || Array.isArray(points)) return;
    for (const [from, to] of ranges) {
      for (let minute = from; minute < to; minute += config.booking.slotMinutes) {
        const start = dayAt(world, day.date, minute);
        const rows = stateOn(world, day.date, 0).reservations.filter((row) => row.start_at <= start && row.end_at > start);
        const isFree = (pool) => !rows.some((row) => row.resource_id === pool.resource.id);
        const wanted = curve.pools.length * shareAt(points, minute) * day.part;
        // A half table is a table every other time.
        let missing = Math.floor(wanted) + (dice.chance(wanted % 1) ? 1 : 0) - curve.pools.filter((pool) => !isFree(pool)).length;
        for (const pool of dice.shuffle(curve.pools.filter(isFree))) {
          if (missing <= 0) break;
          const service = weightedService(world, pool.services, day.date);
          if (service && (tryVisit(world, day, service, { resource: pool.resource, start, walkIn: isStranger(world, day, 0.3) }) || tryVisit(world, day, service, { resource: pool.resource, start, walkIn: true }))) missing -= 1;
          yield;
        }
      }
    }
  }

  function openMinutesUsually(world, resource) {
    let total = 0;
    for (let i = 1; i <= 7; i += 1) total += openMinutes(world, addDays(world, world.today, -i - 7), resource);
    return total / 7;
  }

  function tryVisit(world, day, service, options) {
    const fate = day.fates.find((one) => !one.done) || null;
    const booking = bookVisit(world, day.date, service, Object.assign({ seen: day.seen, fate }, options));
    if (booking && booking.person) day.seen.add(booking.person);
    return booking;
  }

  function shortestOf(services, date) {
    return services.filter((service) => isOffered(service, date)).sort((a, b) => lengthOf(a) - lengthOf(b))[0] || null;
  }

  /* Where a job takes a fifth of the day or more, a bay with a wash at ten and one at two has no room for it. So a
     stretch is left free that is long enough, on every coming day, or where the days are too full for that on every
     other one: { start_at, end_at } of a bay, a van or a chair. */
  function roomFor(world, day, pool, number) {
    if (day.ahead < 1) return null;
    const travel = pool.resource.kind === "van" ? world.config.booking.travelMinutes : 0;
    const longest = Math.max(...pool.services.map(lengthOf)) + travel;
    const [from, to] = openRanges(world, day.date, pool.resource).slice().sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0] || [0, 0];
    if (longest < (to - from) * 0.2 || to - from - longest < 1.5 * lengthOf(shortestOf(pool.services, day.date) || pool.services[0])) return null;
    const isTooFull = openMinutes(world, day.date, pool.resource) * day.share > to - from - longest;
    if (isTooFull && (day.ahead + number) % 2) return null;
    const { slotMinutes } = world.config.booking;
    const start = world.dice.chance(0.5) ? from : from + Math.floor((to - from - longest) / slotMinutes) * slotMinutes;
    return { resource_id: pool.resource.id, start_at: dayAt(world, day.date, start), end_at: dayAt(world, day.date, start + longest), units: 1, capacity: 1, kind: "block", active: true };
  }

  function* fillPool(world, day, pool, number) {
    const { dice, config } = world;
    const open = openMinutes(world, day.date, pool.resource);
    const keep = roomFor(world, day, pool, number);
    const target = Math.min(open * day.share, keep ? open - (keep.end_at - keep.start_at) / MINUTE : open);
    if (target <= 0) return;
    const walkIns = pool.resource.kind === "staff" || pool.resource.kind === "table" ? 0.22 : day.ahead > 0 ? 0.1 : 0;
    let used = 0;
    let misses = 0;
    // Counted as chances, so that a quiet day has one visit now and then instead of never.
    while (used < target && misses < 3) {
      // Where a long one did not fit, a short one may.
      let service = misses === 1 ? shortestOf(pool.services, day.date) : weightedService(world, pool.services, day.date);
      if (!service) return;
      if (used === 0 && lengthOf(service) > target) service = shortestOf(pool.services, day.date);
      const length = lengthOf(service);
      if (used + length > target && !dice.chance((target - used) / length)) return;
      const known = tryVisit(world, day, service, { resource: pool.resource, keep, walkIn: isStranger(world, day, walkIns) }) ||
        (walkIns ? tryVisit(world, day, service, { resource: pool.resource, keep, walkIn: true }) : null);
      yield;
      if (known && known.row.status === "cancelled") continue; // its place is free again
      if (known) used += (known.row.end_at - known.row.start_at) / MINUTE + config.booking.travelMinutes * (pool.resource.kind === "van" ? 1 : 0);
      else misses += 1;
    }
  }

  function* fillSessions(world, day, service) {
    const { dice, config } = world;
    if (!isOffered(service, day.date) || !config.hours) return;
    const at = dayAt(world, day.date, 0) - Math.max(2, Math.ceil(config.booking.leadMinutes / 1440)) * DAY;
    const found = world.Engine.slots(config, { date: day.date, lines: [{ id: service.id, qty: 1 }] }, stateOn(world, day.date, 1), at);
    const load = loadOn(world, service.id, weekdayOf(day.date));
    // With a hint the day looks as it says. Without one every start is a little different.
    const shareOf = (i) => (Array.isArray(load) ? clamp(Number(load[i]) || 0, 0, 1) * day.part : day.share * (0.4 + dice.whole(0, 100) / 90));
    // One more or one less on another day, or every Tuesday would have the same numbers as this one. Full stays full.
    const seats = service.capacity || 1;
    const nudge = (places) => (day.ahead !== 0 && seats > 5 && places > 0 && places < seats ? clamp(places + dice.pick([-1, 0, 0, 1]), 1, seats) : places);
    const starts = found.slots.map((slot, i) => ({ start: slot.start, places: nudge(Math.round(seats * Math.min(1, shareOf(i)))) }));
    const each = sum(starts, (one) => one.places) / Math.max(1, whoCould(world, day.date, service, day.seen, false).length);
    const more = day.isFar ? 2 : clamp(Math.ceil(each - 1.8), 0, 3);
    // The fullest first: if somebody has to be missing, then not at the busy hour.
    for (const one of starts.sort((a, b) => b.places - a.places || a.start - b.start)) {
      let { places } = one;
      for (let tries = 0; places > 0 && tries < 20; tries += 1) {
        const booking = tryVisit(world, day, service, { start: one.start, most: places, more, walkIn: isStranger(world, day, 0.25) || tries > 9 });
        if (booking) places -= booking.row.lines[0].qty;
        yield;
      }
    }
  }

  /* Catering and jobs of several days: a few in a month, and one or two to come. */
  function fillRare(world, day, service) {
    const chance = service.mode === "day" ? 0.16 : 0.22;
    if (isOffered(service, day.date) && world.dice.chance(day.ahead >= 0 ? chance * 1.6 : chance * Math.max(0.3, day.share))) tryVisit(world, day, service, { walkIn: false });
  }

  /* Someone's hour off tomorrow or the day after, set before anything is booked around it. */
  function makeBlock(world) {
    const { config, dice } = world;
    const resource = config.resources.find((one) => one.kind === "staff") || null;
    if (!resource) return;
    for (let ahead = 1; ahead <= 6; ahead += 1) {
      const date = addDays(world, world.today, ahead);
      if (openMinutes(world, date, resource) < 300) continue;
      const [open, close] = openRanges(world, date, resource)[0];
      const from = dayAt(world, date, Math.floor((open + close) / 2 / 60) * 60);
      hold(world, [{ resource_id: resource.id, start_at: from, end_at: from + HOUR, units: 1, capacity: 1, kind: "block", note: world.isPreview ? "Sample time off" : dice.pick(["Lunch", "Dentist", "Supply run"]) }], null);
      return;
    }
  }

  /* ---------- orders ---------- */

  function sellsOrders(config) {
    return !!config.order && !hasLanes(config) && config.items.some((item) => !item.hidden && item.sell !== false && item.priceCents > 0);
  }

  /* Pickup times of a day, on the grid the shop uses. */
  function pickupTimes(world, date) {
    const { config } = world;
    const out = [];
    for (const [from, to] of hoursWithin(world, date, config.order.hours)) for (let at = from; at < to; at += config.order.slotMinutes) if (at >= from + config.order.leadMinutes) out.push(dayAt(world, date, at));
    return out;
  }

  /* When the kitchen opened for a pickup at this moment. times: those of the day. */
  function openedBefore(world, times, at) {
    const { leadMinutes, slotMinutes } = world.config.order;
    const firsts = times.filter((time, i) => time <= at && (i === 0 || time - times[i - 1] > slotMinutes * MINUTE));
    return (firsts.length ? firsts[firsts.length - 1] : at) - leadMinutes * MINUTE;
  }

  function orderLines(world, date, isThere) {
    const { config, dice } = world;
    const open = config.items.filter((item) => isOffered(item, date) && item.priceCents > 0 && (!isThere || isThere(item)));
    if (!open.length) return null;
    const lines = [];
    for (const item of dice.shuffle(open).slice(0, dice.pick([1, 2, 2, 3]))) {
      const least = item.qty && item.qty.min ? item.qty.min : 1;
      lines.push(lineFor(world, item, null, Math.max(least, dice.pick([1, 1, 2, 2, 3]))));
    }
    return lines;
  }

  function takeOrder(world, date, pickupAt, plan) {
    const { dice, config, Engine, words } = world;
    const lines = orderLines(world, date);
    if (!lines) return null;
    const isDesk = dice.chance(0.25);
    const at = plan.at;
    const person = isDesk ? null : someoneAt(world, at);
    const request = { kind: "order", lines };
    if (config.tips.percents.length && dice.chance(0.5)) request.tipPercent = dice.pick(config.tips.percents);
    const quote = Engine.quote(config, request, { nowMs: at });
    if (!quote.ok) return null;
    const row = add(world, "orders", "od", {
      number: 0, day: date, client_id: person ? person.row.id : null, contact: person ? contactOf(person) : { name: strangerName(world), email: null, phone: null },
      status: plan.status, pickup_at: pickupAt, ready_at: plan.readyAt || null, started_at: plan.startedAt || null, done_at: plan.doneAt || null, asap: plan.asap !== false, lines, quote,
      note: dice.chance(0.12) ? (world.isPreview ? "Sample note" : dice.pick(["Extra napkins please.", "I will be in a blue car.", "No bag needed.", "Cut in half please."])) : null,
      source: isDesk ? "counter" : "site", sample: true, created_at: at
    });
    if (pickupAt > world.now - LINK_DAY) withLink(world, row, "order", "token_hash");
    if (quote.dueNowCents > 0) {
      const card = person ? cardOf(world, person, at) : null;
      pay(world, { client_id: row.client_id, order_id: row.id }, Object.assign({ kind: "order", mode: person ? "pay" : dice.pick(["cash", "reader"]), amount_cents: quote.dueNowCents, tip_cents: Math.min(quote.tipCents || 0, quote.dueNowCents), settled_at: at }, card ? byCard(card) : {}));
    }
    if (person) {
      if (!given(person.row.created_at) || at < person.row.created_at) person.row.created_at = at;
      person.orders += 1;
      if (row.status === "picked_up") person.row.last_visit_at = Math.max(person.row.last_visit_at || 0, pickupAt);
    }
    return row;
  }

  function doneOrder(world, date, pickupAt, number) {
    return apart(world, "order|" + pickupAt + "|" + (number || 0), () => {
      const at = pickupAt - world.dice.whole(12, 40) * MINUTE;
      return takeOrder(world, date, pickupAt, { status: "picked_up", at, startedAt: Math.max(at + 3 * MINUTE, openedBefore(world, pickupTimes(world, date), pickupAt)), readyAt: pickupAt - MINUTE, doneAt: pickupAt + world.dice.whole(0, 8) * MINUTE });
    });
  }

  function* makeOrders(world) {
    const { config, dice } = world;
    if (!sellsOrders(config)) return;
    const busy = world.hints.busy === undefined ? 0.6 : world.hints.busy;
    const usual = config.trade === "restaurant" ? Math.round(24 * busy) : Math.round(4 * busy);
    let left = MOST_PAST_ORDERS;
    for (let back = 1; back <= DAYS_BACK && left > 0; back += 1) {
      const date = addDays(world, world.today, -back);
      const times = pickupTimes(world, date);
      const wanted = Math.min(left, times.length, back <= 6 ? usual : Math.max(1, Math.round((usual * 0.5) / (1 + back / 12))));
      const orders = [];
      for (const at of dice.shuffle(times).slice(0, wanted)) {
        const order = doneOrder(world, date, at);
        if (order) orders.push(order);
        yield;
      }
      left -= orders.length;
      numberOrders(world, orders, date);
    }
    yield* makeToday(world, usual);
  }

  function* makeToday(world, usual) {
    const { config, dice, now, today } = world;
    const times = pickupTimes(world, today);
    const isOver = (at) => at < now - 20 * MINUTE;
    // The hint says how the afternoon looks. In the evening all of those orders are done, before the opening there are none.
    const isAfter = times.length > 0 && now > times[times.length - 1];
    const line = isKitchenOpen(world, times) || isAfter ? lineHint(world) : null;
    const board = ordersNow(world, times, isAfter ? null : line);
    const chosen = dice.shuffle(times).slice(0, usual);
    let over = chosen.filter(isOver);
    let later = chosen.filter((at) => at > now + 75 * MINUTE).slice(0, 3);
    if (over.length < 2) over = times.filter(isOver).slice(0, 2);
    if (line) {
      // As many before it as the number of the order being made says.
      const first = config.order.firstNumber || 1;
      const before = isAfter ? line.serving + line.waiting + 1 - first - board.length : line.serving - first - board.filter((order) => order.status === "ready").length;
      later = later.slice(0, Math.max(0, before));
      const past = times.filter(isOver);
      over = [];
      for (let i = 0; past.length && i < Math.min(MOST_TODAY, before - later.length); i += 1) over.push(past[(i * 7) % past.length] + Math.floor(i / past.length) * MINUTE);
    }
    const orders = [];
    for (let i = 0; i < over.length; i += 1) {
      orders.push(doneOrder(world, today, over[i], i));
      yield;
    }
    // Ordered this morning for later today.
    later.forEach((at, i) => orders.push(takeOrder(world, today, at, { status: "received", at: now - (100 + i * 25) * MINUTE, asap: false })));
    numberOrders(world, orders.concat(board).filter(Boolean), today, line ? line.serving + line.waiting : null);
  }

  /* seed.line: the number being made when the demo opens, and how many wait behind it. */
  function lineHint(world) {
    const line = world.hints.line;
    const first = world.config.order.firstNumber || 1;
    if (!line || !(line.serving >= first)) return null;
    return { serving: Math.floor(line.serving), waiting: clamp(Math.floor(line.waiting) || 0, 0, 20) };
  }

  function isKitchenOpen(world, times) {
    return times.length > 0 && world.now >= times[0] - world.config.order.leadMinutes * MINUTE && world.now <= times[times.length - 1];
  }

  /* What is on the board at the moment the demo is opened: some waiting, some being made, some ready.
     At night there are orders for the next opening, and one nobody came for. */
  function ordersNow(world, times, line) {
    const { config, dice, now } = world;
    const orders = [];
    if (isKitchenOpen(world, times)) {
      const opened = openedBefore(world, times, now + config.order.leadMinutes * MINUTE);
      // Nothing was on the stove before the kitchen opened, and nothing is promised for after it closes.
      const cooked = (minutes) => Math.max(opened, now - minutes * MINUTE);
      const coming = times.filter((at) => at >= now);
      const aSlot = Math.min(2, config.order.perSlot || 1);
      const pickupOf = (place) => coming[Math.min(coming.length - 1, Math.floor(place / aSlot))];
      const steps = (count) => Array.from({ length: count }, (none, i) => i);
      const ready = line ? Math.min(2, line.serving - (config.order.firstNumber || 1)) : 2;
      [2, 9].slice(0, ready).filter((minutes) => now - (minutes + 12) * MINUTE >= opened)
        .forEach((minutes) => orders.push(takeOrder(world, world.today, now - minutes * MINUTE, { status: "ready", at: now - (minutes + dice.whole(16, 24)) * MINUTE, startedAt: now - (minutes + 12) * MINUTE, readyAt: now - minutes * MINUTE })));
      const making = line ? 1 : 2;
      steps(making).forEach((step) => orders.push(takeOrder(world, world.today, pickupOf(step), { status: "making", at: now - dice.whole(10, 15) * MINUTE, startedAt: cooked(6 - step * 3) })));
      const waiting = line ? line.waiting : 3;
      steps(waiting).forEach((step) => orders.push(takeOrder(world, world.today, pickupOf(making + step), { status: "received", at: now - Math.round((8 * MINUTE * (waiting - step)) / (waiting + 1)) })));
      return orders.filter(Boolean);
    }
    const last = times.filter((at) => at < now).pop();
    if (last) orders.push(takeOrder(world, world.today, last, { status: "ready", at: last - 25 * MINUTE, startedAt: last - 14 * MINUTE, readyAt: last - 2 * MINUTE }));
    for (let ahead = 0; ahead <= config.order.aheadDays; ahead += 1) {
      const date = addDays(world, world.today, ahead);
      const coming = pickupTimes(world, date).filter((at) => at > now);
      if (!coming.length) continue;
      const early = coming.slice(0, 4).map((at, i) => takeOrder(world, date, at, { status: "received", at: now - (30 - i * 6) * MINUTE, asap: false })).filter(Boolean);
      if (date === world.today) return orders.concat(early);
      numberOrders(world, early, date);
      break;
    }
    return orders;
  }

  /* In the order they came in. last: the number of the last one, when the hint says it. */
  function numberOrders(world, orders, date, last) {
    const first = world.config.order.firstNumber || 1;
    const from = last ? last - orders.length + 1 : first;
    orders.sort((a, b) => a.created_at - b.created_at || (a.id < b.id ? -1 : 1)).forEach((order, i) => { order.number = from + i; });
    if (date >= world.today && orders.length) (world.rows.counters = world.rows.counters || []).push({ id: "order:" + date, value: from + orders.length - first });
  }

  /* How far the shop is through its hours: 0 before it opens and on a closed day, 1 once it is closed. */
  function progressOf(world) {
    const hours = world.Engine.hoursOn(world.config, world.today);
    if (!hours.length) return 0;
    return clamp((world.minutes - hours[0][0]) / (hours[hours.length - 1][1] - hours[0][0]), 0, 1);
  }

  /* What is left on the shelf: the count in shop.js less what was sold today, and in the course of the day one thing
     sold out. An item can have its own count and take from a pool as well: then both go down. */
  function makeStock(world) {
    const { config, dice } = world;
    const isSold = (item) => isOffered(item, world.today);
    const items = config.items.filter((item) => given(item.stock));
    const pools = config.pools.filter((pool) => given(pool.stock));
    const counted = items.concat(pools);
    if (!counted.length) return;
    const sold = new Map();
    for (const order of (world.rows.orders || []).filter((row) => row.day === world.today)) {
      for (const line of order.lines) {
        const item = config.items.find((one) => one.id === line.id);
        for (const id of [item.id, item.pool].filter(Boolean)) sold.set(id, (sold.get(id) || 0) + line.qty);
      }
    }
    const progress = progressOf(world);
    const isUsed = (thing) => (pools.includes(thing) ? config.items.some((item) => item.pool === thing.id && isSold(item)) : isSold(thing));
    const out = soldOutToday(items, counted, config.items.filter((item) => isSold(item) && item.priceCents > 0), progress);
    for (const thing of counted) {
      const share = isUsed(thing) ? progress * 0.6 * (0.6 + dice.whole(0, 40) / 100) : 0;
      // A shop bakes again before the tray is empty, so a fifth is always left.
      const gone = Math.min(Math.floor(thing.stock * 0.8), Math.max(sold.get(thing.id) || 0, Math.ceil(thing.stock * share)));
      (world.rows.stock = world.rows.stock || []).push({ id: thing.id, left: thing === out ? 0 : thing.stock - gone, sold_out: false });
    }
  }

  /* The one thing that is gone today: the smallest tray. Never a pool, because everything made of it would be gone too,
     and only where a whole menu is left without it. */
  function soldOutToday(items, counted, onSale, progress) {
    if (progress < 0.35 || progress >= 1 || counted.length <= 3 || counted.some((thing) => thing.stock === 0)) return null;
    const small = items.filter((item) => onSale.includes(item)).sort((x, y) => x.stock - y.stock)[0];
    return small && onSale.length > 4 ? small : null;
  }

  /* ---- the live line ---- */

  /* When the shop is open around a moment: { from, to }, or null when it is closed. A shop that names no hours is always open. */
  function openAround(Engine, config, at) {
    if (!config.hours && !Object.keys(config.hoursOn || {}).length) return { from: at - DAY, to: at + DAY };
    const today = Engine.time.today(config.tz, at);
    for (const date of [today, Engine.time.addDays(today, -1)]) {
      for (const [from, to] of Engine.hoursOn(config, date)) {
        const range = { from: Engine.time.toMs(date, from, config.tz), to: Engine.time.toMs(date, to, config.tz) };
        if (range.from <= at && at < range.to) return range;
      }
    }
    return null;
  }

  /* How many cars each lane has when nothing special is going on: what seed.line says, or a few. */
  function carsUsually(config) {
    const said = (config.seed && config.seed.line && config.seed.line.lanes) || {};
    const { lanes } = config.queue;
    const dice = makeDice(config.id + "|lanes");
    return lanes.map((lane, i) => {
      const own = lanes.length === 1 ? 4 : i === 0 ? 2 : dice.whole(2, 4);
      const count = Number.isFinite(said[lane.id]) ? said[lane.id] : own;
      return { lane, count: clamp(Math.floor(count), 0, 20) };
    });
  }

  /* No car is let in that could not be done before the shop closes. */
  function carsBefore(config, open, at) {
    return Math.floor((open.to - at) / (config.queue.perItemMinutes * MINUTE));
  }

  function carItems(config, date) {
    return config.items.filter((item) => isOffered(item, date) && item.priceCents > 0 && !(item.qty && item.qty.max > 1));
  }

  function carLabel(config, dice, number) {
    if (config.preview) return "Sample car " + number;
    const [make, model] = dice.pick(CARS);
    return dice.pick(COLORS) + " " + (/^\d/.test(model) ? make + " " + model : model); // nobody says "a silver 1500"
  }

  /* The line as it is when the demo opens. The one in front of each lane is being washed, the others came one after the
     other, and one is done and waits for its driver. At night the lot is empty. */
  function makeQueue(world) {
    const { config, dice, now, Engine } = world;
    if (!hasLanes(config)) return;
    const open = openAround(Engine, config, now);
    const each = config.queue.perItemMinutes;
    const items = carItems(config, world.today);
    const entries = [];
    const ago = (minutes) => Math.max(open.from, now - minutes * MINUTE);
    const put = (lane, fields) => {
      let label = carLabel(config, dice, entries.length + 1);
      while (!config.preview && entries.some((entry) => entry.label === label)) label = carLabel(config, dice, 0);
      entries.push(Object.assign({ id: world.id("ln"), lane: lane.id, itemId: items.length ? dice.pick(items).id : null, label, startedAt: null, readyAt: null, voucherId: null, note: null, sample: true }, fields));
    };
    const usually = open ? carsUsually(config) : [];
    const first = usually.find((one) => one.count > 0);
    if (first && now - (each + 3) * MINUTE >= open.from) put(first.lane, { status: "ready", at: ago(2 * each + 2), startedAt: ago(each + 2), readyAt: ago(2) });
    for (const { lane, count } of usually) {
      const cars = Math.min(count, carsBefore(config, open, now));
      for (let i = 0; i < cars; i += 1) {
        const came = Math.max(1, Math.round((cars - i) * each * 0.9 - 1));
        put(lane, i === 0 ? { status: "working", at: ago(came), startedAt: ago(Math.min(came, dice.whole(0, each - 1))) } : { status: "in_line", at: ago(came) });
      }
    }
    (world.rows.shops = world.rows.shops || []).push({ id: config.id, live_queue: { paused: false, reason: null, until: null, addMinutes: 0, entries, updatedAt: now } });
  }

  /* ---------- what is written down about people ---------- */

  function makeNotes(world) {
    const { dice, words } = world;
    const sentences = world.isPreview ? new Array(12).fill(words.client[0]) : dice.shuffle(words.client);
    const missed = new Set((world.rows.bookings || []).filter((row) => row.status === "no_show").map((row) => row.client_id));
    for (const person of world.people) {
      if (!given(person.row.created_at)) person.row.created_at = person.kind === "new" ? somewhen(world, 1, 20) : somewhen(world, 20, 110);
      if (dice.chance(0.4)) Object.assign(person.row, { marketing_ok: true, marketing_at: person.row.created_at, marketing_source: "booking" });
      if (missed.has(person.row.id)) {
        person.row.tags = ["missed a visit"];
        note(world, person, "Did not show up last time. Ask for a deposit before booking again.", true);
      } else if ((person.visits > 1 || person.orders > 0) && dice.chance(0.45)) {
        // Each sentence once: the same words under two people would give the game away.
        const body = sentences.pop();
        if (body) note(world, person, body, dice.chance(0.3));
      }
      if (person.kind === "regular" && person.visits > 2 && dice.chance(0.3)) person.row.summary = world.isPreview ? "Sample summary" : "Comes about every " + Math.round(person.pace / 7) + " weeks.";
    }
  }

  function note(world, person, body, pinned) {
    const at = Math.min(world.now - HOUR, (person.row.last_visit_at || person.row.created_at) + HOUR);
    add(world, "client_notes", "nt", { client_id: person.row.id, body, pinned, by_staff: world.owner.id, created_at: Math.max(at, person.row.created_at) });
  }

  /* Every visit that asks for a form has its own. One in five of the coming visits still waits for it. */
  function* makeForms(world) {
    const { config, dice } = world;
    const since = world.start - 60 * DAY; // older ones only make the demo heavier
    for (const booking of (world.rows.bookings || []).filter((row) => row.client_id && row.start_at > since && ["done", "arrived", "confirmed"].includes(row.status))) {
      const ids = new Set();
      for (const line of booking.lines) for (const id of (config.services.find((service) => service.id === line.id) || {}).forms || []) ids.add(id);
      for (const id of ids) {
        yield;
        const form = config.forms.find((one) => one.id === id);
        if (!form || (booking.status === "confirmed" && dice.chance(0.2))) continue;
        const at = Math.min(booking.created_at + 20 * MINUTE, world.now);
        add(world, "form_answers", "fa", { client_id: booking.client_id, booking_id: booking.id, form_id: id, version: form.version, answers: answersTo(world, form.fields, 0.6) || {}, signed_name: form.sign ? booking.contact.name : null, signed_at: form.sign ? at : null, created_at: at });
      }
    }
  }

  /* One visit was not good, and the owner gave a part of it back the day after. It was over by then, so it is not owed
     again (goodwill_cents). */
  function makeRefund(world) {
    const day = world.start - 2 * DAY;
    const overAt = new Map();
    for (const row of world.rows.bookings || []) if (row.status === "done") overAt.set(row.id, row.end_at);
    for (const row of world.rows.orders || []) if (row.status === "picked_up") overAt.set(row.id, row.pickup_at);
    const whenOver = (payment) => overAt.get(payment.booking_id || payment.order_id) || Infinity;
    const payment = (world.rows.payments || [])
      .filter((row) => row.status === "succeeded" && ["pay", "saved"].includes(row.mode) && row.refunded_cents === 0 && row.captured_cents - row.tip_cents >= 500 && whenOver(row) < day)
      .sort((x, y) => whenOver(y) - whenOver(x) || (x.id < y.id ? -1 : 1))[0];
    if (!payment) return;
    const cents = Math.max(100, Math.round((payment.captured_cents - payment.tip_cents) / 400) * 100);
    const at = dayAt(world, addDays(world, dateOf(world, whenOver(payment)), 1), 11 * 60 + world.dice.whole(0, 50));
    giveBack(world, payment, cents, at, world.words.reason);
    payment.goodwill_cents = cents;
    tell(world, "refund", { payment_id: payment.id, booking_id: payment.booking_id || null, order_id: payment.order_id || null, client_id: payment.client_id }, at, { cents });
  }

  function makeWaits(world) {
    const { config, dice } = world;
    const wanted = world.hints.waits === undefined ? 3 : clamp(world.hints.waits, 0, 20);
    const services = config.services.filter((service) => !service.hidden && ["appointment", "table", "session"].includes(service.mode));
    const people = world.people.filter((person) => person.kind !== "missing");
    if (!services.length || !people.length) return;
    for (let i = 0, ahead = 1; i < wanted && ahead <= 14; ahead += 1) {
      const date = addDays(world, world.today, ahead);
      if (!openMinutes(world, date, null)) continue;
      for (const person of dice.shuffle(people).slice(0, Math.min(2, wanted - i))) {
        const service = dice.pick(services);
        const row = add(world, "waits", "wt", {
          kind: "visit", client_id: person.row.id, contact: contactOf(person), lines: [lineFor(world, service, person, 1)], day: date, resource_id: null,
          party_size: service.mode === "table" ? clamp(2, service.partyMin || 1, service.partyMax || 2) : 1, zone: null, status: "waiting", sample: true, created_at: world.start - dice.whole(3, 40) * HOUR
        });
        withLink(world, row, "wait", "token_hash");
        i += 1;
      }
    }
  }

  /* ---------- messages and what staff did ---------- */

  function tell(world, template, ids, at, data, sendAfter) {
    const waits = given(sendAfter) && sendAfter > world.now;
    add(world, "messages", "ms", Object.assign({
      channel: "email", template, data: data || {}, status: waits ? "queued" : "held", error: waits ? null : "sample", tries: waits ? 0 : 1, send_after: given(sendAfter) ? sendAfter : at,
      sent_at: null, sample: true, created_at: at
    }, ids));
  }

  function* makeMessages(world) {
    const { now } = world;
    const recent = now - 6 * DAY;
    const emails = new Map(world.people.map((person) => [person.row.id, person.row.email]));
    for (const row of (world.rows.bookings || []).filter((one) => one.client_id && (one.created_at > recent || one.start_at > now))) {
      yield;
      const to = { to_email: emails.get(row.client_id), booking_id: row.id };
      tell(world, "booking_confirmed", Object.assign({ once: "booking_confirmed:" + row.id }, to), row.created_at, {});
      if (row.cancelled_at) tell(world, "booking_cancelled", Object.assign({ once: "booking_cancelled:" + row.id }, to), row.cancelled_at, { by: "client" });
      if (row.status === "confirmed" && row.start_at - row.created_at > 26 * HOUR) {
        tell(world, "booking_reminder", Object.assign({ once: "booking_reminder:" + row.id + ":" + row.start_at }, to), row.created_at, { start: row.start_at }, row.start_at - DAY);
      }
    }
    for (const row of (world.rows.orders || []).filter((one) => one.client_id && one.day >= world.today)) {
      const to = { to_email: emails.get(row.client_id), order_id: row.id };
      tell(world, "order_received", Object.assign({ once: "order_received:" + row.id }, to), row.created_at, {});
      if (row.ready_at) tell(world, "order_ready", Object.assign({ once: "order_ready:" + row.id }, to), row.ready_at, {});
    }
    for (const row of (world.rows.payments || []).filter((one) => one.client_id && one.status === "succeeded" && one.captured_cents > 0 && one.settled_at > now - 4 * DAY)) {
      const isFee = row.kind.startsWith("fee_");
      tell(world, isFee ? "fee_charged" : "receipt", { once: (isFee ? "fee_charged:" : "receipt:") + row.id, to_email: emails.get(row.client_id), payment_id: row.id, booking_id: row.booking_id || null, order_id: row.order_id || null, purchase_id: row.purchase_id || null }, row.settled_at, { cents: row.captured_cents, tipCents: row.tip_cents, reason: row.kind });
    }
  }

  /* A few lines for the list of who did what. */
  function makeAudit(world) {
    const team = world.rows.staff;
    const say = (action, target, at, staff) => add(world, "audit", "au", { actor: "staff", staff_id: staff.id, action, target, detail: { sample: true }, created_at: at });
    const done = (world.rows.bookings || []).filter((row) => row.status === "done" && row.end_at > world.start - 3 * DAY).slice(-8);
    done.forEach((row, i) => say("admin.booking.status", row.id, row.end_at + MINUTE, team[i % team.length]));
    for (const refund of (world.rows.refunds || []).filter((row) => row.by_staff)) say("admin.refund", refund.payment_id, refund.created_at, world.owner);
    for (const row of (world.rows.client_notes || []).slice(0, 4)) say("admin.client.note.add", row.client_id, row.created_at, world.owner);
  }

  /* ---------- while the demo is open ---------- */

  const MOVED = "sample:day";      // the counter that says up to which minute the sample day has come
  const FILLING = "sample:filling"; // there while a demo is being filled
  const STEP = "sample.day";  // the step of the sweep
  const MOST_CATCH_UP = 180;       // minutes. A tab that was away for longer goes on from there
  const DRIVER_COMES = 4;          // minutes a car that is done still stands there
  const SOON = 45;                 // minutes. An order for later today does not wait in front of the others

  /* Runs in a demo only, inside the sweep that the page does every minute. The day goes on minute by minute from where
     it was left, and where that is stands in the store. Each minute has its own numbers. So two open tabs move it no
     faster than one, and a tab that slept catches up. */
  async function moveDay(ctx) {
    if (ctx.demo !== true || !root.CoreEngine) return 0;
    const { config } = ctx;
    if (await ctx.store.get("counters", FILLING)) {
      await finishFill(ctx);
      return 0;
    }
    if (!hasLanes(config) && !sellsOrders(config)) return 0;
    const to = Math.floor(ctx.now() / MINUTE);
    const mark = await ctx.store.get("counters", MOVED);
    if (!mark || mark.value === to) return 0; // not filled by this file, or nothing to do yet
    return ctx.store.tx(async (tx) => {
      await tx.lock("orders");
      await tx.lock("line");
      const from = (await tx.get("counters", MOVED)).value;
      if (from === to) return 0;
      const day = await readDay(ctx, tx);
      for (let minute = Math.max(from, to - MOST_CATCH_UP) + 1; minute <= to; minute += 1) {
        const at = minute * MINUTE;
        const open = openAround(root.CoreEngine, config, at);
        if (isPausedAt(day.queue, at)) continue;
        if (hasLanes(config)) moveLanes(day, open, at);
        else if (open) await moveKitchen(day, tx, open, at);
      }
      if (day.lineChanged) await tx.update("shops", ctx.shopId, { live_queue: Object.assign({}, day.queue, { updatedAt: ctx.now() }) });
      // Written when something moved, and else now and then, so that a quiet minute costs the phone nothing.
      if (day.changes || to < from || to - from > 2 || isPausedAt(day.queue, ctx.now())) await tx.update("counters", MOVED, { value: to });
      return day.changes;
    });
  }

  function isPausedAt(queue, at) {
    return !!queue && queue.paused === true && (!given(queue.until) || queue.until > at);
  }

  async function readDay(ctx, tx) {
    const { config } = ctx;
    const shop = await tx.get("shops", ctx.shopId);
    const since = ctx.now() - DAY;
    // What somebody at the counter has touched is theirs from then on.
    const theirs = new Set((await tx.find("audit", { actor: "staff", created_at: { gte: since } })).filter((row) => !(row.detail && row.detail.sample)).map((row) => row.target));
    const day = { ctx, config, Engine: root.CoreEngine, theirs, queue: (shop && shop.live_queue) || null, changes: 0, lineChanged: false };
    if (hasLanes(config)) return day;
    day.orders = await tx.find("orders", { status: { in: ["received", "making", "ready", "picked_up"] }, pickup_at: { gte: since } });
    day.stock = (await tx.find("stock", {})).reduce((out, row) => Object.assign(out, { [row.id]: { left: row.left, sold_out: row.sold_out, next_at: row.next_at } }), {});
    // Nobody at the counter yet: then the kitchen makes a visitor's order too, so that they see how it goes.
    day.isAlone = !theirs.size && !(await tx.find("sessions", { kind: "staff" }, { limit: 1 })).length;
    return day;
  }

  /* ---- cars ---- */

  function moveLanes(day, open, at) {
    const { queue, config } = day;
    if (!queue) return;
    const isSample = (entry) => entry.sample === true && !day.theirs.has(entry.id);
    const change = (entry, patch) => {
      queue.entries = queue.entries.map((one) => (one.id === entry.id ? Object.assign({}, one, patch) : one));
      noteLine(day);
    };
    const leave = (gone) => {
      const stay = queue.entries.filter((entry) => !(isSample(entry) && gone(entry)));
      if (stay.length === queue.entries.length) return;
      queue.entries = stay;
      noteLine(day);
    };
    if (!open) { leave(() => true); return; } // the lot is empty at night
    leave((entry) => entry.at < open.from || (entry.status === "ready" && at - (entry.readyAt || entry.at) >= DRIVER_COMES * MINUTE));
    const each = config.queue.perItemMinutes * MINUTE;
    for (const { lane, count } of carsUsually(config)) {
      const inLane = (status) => queue.entries.filter((entry) => entry.lane === lane.id && entry.status === status);
      for (const entry of inLane("working")) if (isSample(entry) && at - (entry.startedAt || entry.at) >= each) change(entry, { status: "ready", readyAt: at });
      startNext(day, lane, inLane, { at, each, isSample, change });
      const cars = inLane("working").length + inLane("in_line").length;
      if (cars < carsBefore(config, open, at)) arrive(day, lane, count, cars, at);
    }
  }

  function noteLine(day) {
    day.lineChanged = true;
    day.changes += 1;
  }

  /* The next car of a lane, when its bay is free. A car somebody else put there stays where it is. It keeps the bay for as
     long as three cars take, and then the sample cars behind it go on, so that the lane does not stand still for good. */
  function startNext(day, lane, inLane, step) {
    const { at, each, isSample, change } = step;
    const fronts = day.queue.fronts || {};
    const working = inLane("working");
    const front = working[0] || inLane("in_line")[0];
    if (!front) return;
    if (!isSample(front)) {
      const since = fronts[lane.id] && fronts[lane.id].id === front.id ? fronts[lane.id].at : null;
      if (since === null) {
        day.queue.fronts = Object.assign({}, fronts, { [lane.id]: { id: front.id, at } });
        noteLine(day);
      }
      if (since === null || at - since < 3 * each) return;
    }
    if (working.some(isSample)) return;
    const next = inLane("in_line").find(isSample);
    if (next) change(next, { status: "working", startedAt: at });
  }

  /* A new car now and then: as many come as are done while a lane has its usual number, more when it has fewer. */
  function arrive(day, lane, count, cars, at) {
    const { config, queue } = day;
    const minute = at / MINUTE;
    const dice = makeDice(config.id + "|car|" + lane.id + "|" + minute);
    const each = config.queue.perItemMinutes;
    // The usual number is one more or one less for a while, so that the board is not the same all day.
    const wave = makeDice(config.id + "|wave|" + lane.id + "|" + Math.floor(minute / (6 * each))).whole(-1, 1);
    const wanted = count === 0 ? Math.max(0, wave) : Math.max(1, count + wave);
    if (cars > wanted || !dice.chance(clamp((wanted - cars + 1) / each, 0, 0.8) * (count === 0 && cars === wanted ? 0 : 1))) return;
    const items = carItems(config, day.Engine.time.today(config.tz, at));
    const used = queue.entries.map((entry) => entry.label);
    let label = carLabel(config, dice, 1);
    for (let number = 2; used.includes(label); number += 1) label = carLabel(config, dice, number);
    queue.entries = queue.entries.concat([{
      id: "ln_" + dice.letters(ID_LETTERS, 20), lane: lane.id, itemId: items.length ? dice.pick(items).id : null, label, status: "in_line", at,
      startedAt: null, readyAt: null, voucherId: null, note: null, sample: true
    }]);
    noteLine(day);
  }

  /* ---- orders ---- */

  async function moveKitchen(day, tx, open, at) {
    const may = (order) => (order.sample ? !day.theirs.has(order.id) : day.isAlone && order.source === "site");
    const change = async (order, patch) => {
      const next = await tx.update("orders", order.id, patch, { status: order.status });
      if (!next) return null;
      day.orders = day.orders.map((one) => (one.id === order.id ? next : one));
      day.changes += 1;
      return next;
    };
    const having = (status) => day.orders.filter((order) => order.status === status).sort((a, b) => a.pickup_at - b.pickup_at || a.number - b.number);
    // The number on the board is the highest one that is being made or ready. Whoever has it comes for it when there is a
    // higher one, or later, so that the board does not go back to a number from this morning.
    const onBoard = () => Math.max(0, ...having("making").concat(having("ready")).map((order) => order.number));
    for (const order of having("ready")) {
      const waits = (makeDice(order.id).whole(1, 7) + (order.number === onBoard() ? 10 : 0)) * MINUTE;
      if (order.sample && may(order) && at >= Math.max(order.pickup_at, order.ready_at || 0) + waits) await change(order, { status: "picked_up", done_at: at });
    }
    for (const order of having("making")) {
      if (!may(order) || at < order.pickup_at - MINUTE || at - (order.started_at || 0) < 2 * MINUTE) continue;
      const ready = await change(order, { status: "ready", ready_at: at });
      if (ready && !order.sample) await tellReady(day.ctx, tx, order);
    }
    // One at a time, in the order they are due. One that is due in a moment does not wait for the one before it, and one
    // that was ordered long ago for now is made next to the others.
    for (const order of having("received").filter((one) => one.pickup_at - at <= SOON * MINUTE)) {
      const minutes = (order.pickup_at - at) / MINUTE;
      const isNext = order.asap === false ? minutes <= 12 : !having("making").some((one) => one.asap !== false);
      if (may(order) && (isNext || minutes <= 4)) await change(order, { status: "making", started_at: at });
    }
    const waiting = having("received").filter((one) => one.asap !== false && one.pickup_at - at <= SOON * MINUTE).length;
    await orderComes(day, tx, open, waiting, at);
  }

  /* The visitor who ordered hears it as they would from a real shop. */
  async function tellReady(ctx, tx, order) {
    for (const message of await tx.find("messages", { order_id: order.id, template: "order_late", status: "queued", tries: 0 })) await tx.remove("messages", message.id);
    await root.CoreOps.say(ctx, tx, "order_ready", { order_id: order.id }, { once: "order_ready:" + order.id });
  }

  function waitingUsually(config) {
    const line = config.seed && config.seed.line;
    return line && Number.isFinite(line.waiting) ? clamp(Math.floor(line.waiting), 0, 20) : 3;
  }

  /* Somebody orders at the counter. Less likely the more wait already, and never so many that a visitor finds no time. */
  async function orderComes(day, tx, open, waiting, at) {
    const { ctx, config, Engine } = day;
    const dice = makeDice(config.id + "|order|" + at / MINUTE);
    const missing = waitingUsually(config) - waiting;
    if (missing < -1 || !dice.chance(missing > 1 ? 0.7 : missing === 1 ? 0.5 : missing === 0 ? 0.3 : 0.1)) return;
    const date = Engine.time.today(config.tz, at);
    const world = { ctx, config, Engine, now: at, today: date, isPreview: config.preview === true, dice, strangers: 0, people: [] };
    await fillShelf(day, tx);
    const lines = orderLines(world, date, (item) => [item.id, item.pool].every((id) => hasPlenty(day, id, 1)));
    const taken = lines && countedIn(day, lines);
    if (!lines || !taken.every((one) => hasPlenty(day, one.id, one.qty))) return;
    const state = { orders: day.orders, stock: day.stock, live_queue: day.queue };
    const place = Engine.pickup(config, lines, state, at, "asap");
    if (!place.ok || place.readyAt - at > SOON * MINUTE || place.readyAt >= open.to) return;
    const quote = Engine.quote(config, { kind: "order", lines }, { nowMs: at });
    if (!quote.ok) return;
    if (taken.length) await tx.takeStock(taken);
    for (const one of taken) day.stock[one.id].left -= one.qty;
    const number = (config.order.firstNumber || 1) - 1 + (await tx.next("order:" + date));
    const row = await tx.insert("orders", {
      id: "od_" + dice.letters(ID_LETTERS, 20), number, day: date, contact: { name: shortName(world, dice, number), email: null, phone: null }, status: "received",
      pickup_at: place.readyAt, asap: true, lines, quote, source: "counter", sample: true, created_at: at
    });
    if (quote.dueNowCents > 0) {
      await tx.insert("payments", {
        id: "py_" + dice.letters(ID_LETTERS, 20), order_id: row.id, kind: "order", mode: dice.pick(["cash", "reader"]), status: "succeeded", amount_cents: quote.dueNowCents,
        tip_cents: 0, captured_cents: quote.dueNowCents, currency: config.currency.toLowerCase(), settled_at: at, sample: true, created_at: at
      });
    }
    day.orders = day.orders.concat([row]);
    day.changes += 1;
  }

  /* What these lines take from the shelf: [{ id, qty }], from an item's own count and from its pool. */
  function countedIn(day, lines) {
    const out = new Map();
    for (const line of lines) {
      const item = day.config.items.find((one) => one.id === line.id);
      for (const id of [item.id, item.pool].filter((one) => one && day.stock[one] && given(day.stock[one].left))) out.set(id, (out.get(id) || 0) + line.qty);
    }
    return Array.from(out, ([id, qty]) => ({ id, qty }));
  }

  /* Sample people leave a fifth on the shelf, so whoever tries the shop always finds something. */
  function hasPlenty(day, id, qty) {
    const row = id && day.stock[id];
    if (!row) return true;
    const thing = day.config.items.concat(day.config.pools).find((one) => one.id === id);
    return !row.sold_out && (!given(row.left) || row.left - qty >= ((thing && thing.stock) || 0) * 0.2);
  }

  /* More dough is rolled when a pool runs low, unless somebody at the counter keeps the count. */
  async function fillShelf(day, tx) {
    for (const pool of day.config.pools) {
      const row = day.stock[pool.id];
      if (!row || !given(row.left) || !given(pool.stock) || day.theirs.has(pool.id) || hasPlenty(day, pool.id, Math.ceil((pool.stock || 0) * 0.1))) continue;
      row.left = Math.round(pool.stock * 0.6);
      await tx.update("stock", pool.id, { left: row.left });
    }
  }

  /* This file may be read before ops.js is, so it is tried again when a demo is filled. */
  function joinSweep() {
    const Ops = root.CoreOps;
    if (Ops && Ops.onSweep && !Ops.sweepSteps().some((step) => step.name === STEP)) Ops.onSweep(STEP, 59, moveDay);
  }

  /* ---------- writing it down ---------- */

  // People before what is theirs. The store does not mind, a reader of the list might.
  const ORDER = ["staff", "clients", "vehicles", "cards", "purchases", "vouchers", "voucher_moves", "memberships", "bookings", "credits", "orders", "payments", "refunds", "client_notes",
    "form_answers", "waits", "stock", "counters", "shops", "messages", "audit"];

  // About how many letters a row of a table is in the store. The rest are about as long as a payment.
  const WEIGHT = { bookings: 1350, orders: 1400, purchases: 1300, clients: 350, reservations: 270 };
  const PART = 400000; // letters. The store writes a part in one go, and that is a stop for the page

  /* In parts, each one a transaction. FILLING says that there is more to come, so a page that was closed halfway is
     found out (see finishFill). When a part fails, nothing stays. */
  async function write(world, turns) {
    const { store } = world.ctx;
    const rows = [].concat(...ORDER.map((table) => (world.rows[table] || []).map((row) => ({ table, row }))));
    // Through reserve, not insert: if two of them stood on the same chair, the store would say so here.
    rows.push(...world.reservations.map((row) => ({ table: "reservations", row: Object.assign({}, row, { id: world.id("rs") }) })));
    try {
      for (let from = 0; from < rows.length;) {
        let size = 0;
        const first = from;
        await store.tx(async (tx) => {
          if (first === 0) await tx.insert("counters", { id: FILLING, value: 1 });
          for (; from < rows.length && size < PART; from += 1) {
            const { table, row } = rows[from];
            size += WEIGHT[table] || 450;
            if (table === "reservations") await tx.reserve([row]);
            else if (table !== "staff" || !(await tx.find("staff", { email: row.email }, { limit: 1 })).length) await tx.insert(table, row);
            if (turns.isDue()) await turns.give();
          }
          if (from === rows.length) await tx.remove("counters", FILLING);
          await turns.give();
        });
        await turns.give();
      }
    } catch (err) {
      await store.reset();
      throw err;
    }
  }

  /* The page was closed while its demo was being filled: half of the visits are there. It is made again, unless somebody
     has begun to use what there is. Another tab that is still at it is left alone: it holds the lock. */
  async function finishFill(ctx) {
    await aloneFor(ctx, true, async () => {
      if (!(await ctx.store.get("counters", FILLING))) return;
      let isInUse = false;
      for (const table of ["clients", "bookings", "orders", "purchases"]) isInUse = isInUse || (await ctx.store.find(table, { sample: false }, { limit: 1 })).length > 0;
      if (isInUse) {
        await ctx.store.remove("counters", FILLING);
        return;
      }
      await ctx.store.reset();
      await fillNow(ctx);
    });
  }

  const atWork = new WeakSet(); // the stores this page is filling now

  /* Runs fn while no other tab of this browser fills the same demo. ifFree: only if none does, else not at all. */
  async function aloneFor(ctx, ifFree, fn) {
    const { store } = ctx;
    if (atWork.has(store)) return null;
    const locks = root.navigator && root.navigator.locks;
    let began = false;
    const work = async (lock) => {
      if (!lock) return null;
      began = true;
      atWork.add(store);
      try {
        return await fn();
      } finally {
        atWork.delete(store);
      }
    };
    if (!locks || typeof locks.request !== "function") return work(true);
    try {
      return await locks.request("core:" + ctx.config.id + ":sample", { ifAvailable: ifFree }, work);
    } catch (err) {
      if (began) throw err;
      return work(true); // a window that may not lock has no other tab to mind
    }
  }

  async function isUsed(store) {
    for (const table of ["clients", "bookings", "orders", "purchases"]) if ((await store.find(table, {}, { limit: 1 })).length) return true;
    return false;
  }

  async function fill(ctx) {
    if (!ctx || ctx.demo !== true) throw new Error("CoreSeed.fill: sample activity is only for a demo");
    joinSweep();
    return (await aloneFor(ctx, false, () => fillNow(ctx))) || { filled: false, made: {} };
  }

  async function fillNow(ctx) {
    if (await isUsed(ctx.store)) return { filled: false, made: {} };
    const world = makeWorld(ctx);
    const turns = makeTurns();
    try {
      await makeAll(world, turns);
    } finally {
      turns.end();
    }
    const made = { reservations: world.reservations.length };
    for (const table of ORDER) if (world.rows[table]) made[table] = world.rows[table].length;
    return { filled: true, made };
  }

  async function makeAll(world, turns) {
    makeStaff(world);
    makePeople(world);
    const buyers = world.people.filter((person) => person.kind === "regular").reverse();
    const steps = {
      packs: () => makePacks(world, buyers), plans: () => makePlans(world, buyers), gifts: () => makeGifts(world), codes: () => makeCodes(world), block: () => makeBlock(world),
      days: () => fillDays(world), orders: () => makeOrders(world), stock: () => makeStock(world), queue: () => makeQueue(world), refund: () => makeRefund(world),
      notes: () => makeNotes(world), forms: () => makeForms(world), waits: () => makeWaits(world), messages: () => makeMessages(world), audit: () => makeAudit(world)
    };
    for (const name of Object.keys(steps)) {
      await apartInTurns(world, name, turns, steps[name]);
      if (turns.isDue()) await turns.give();
    }
    (world.rows.counters = world.rows.counters || []).push({ id: MOVED, value: Math.floor(world.now / MINUTE) });
    await Promise.all(world.hashes);
    await write(world, turns);
  }

  joinSweep();
  root.CoreSeed = { fill };
})(typeof globalThis !== "undefined" ? globalThis : this);
