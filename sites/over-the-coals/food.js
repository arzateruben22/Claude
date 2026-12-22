/* What a number of people means in food. The page, the booking behind an emailed link and the gift card all ask here,
   so the pounds on the first screen are the pounds in the confirmation.

     Food.amount(shop, { people, noMeat, extras })   { pounds, chicken, plates, roasts }
     Food.lines(shop, job)                           the same, as lines to read
     Food.jobOf(booking)                             a booking from the core, as { people, way, extras, noMeat }
     Food.inWords(shop, job)                         "Barbecue for 40, picked up"
     Food.roasts(place, count)                       plain black roasts on the bar, as many as asked
     Food.list(words)                                "a, b and c"
     Food.calendar(core, shop, booking)              the calendar file, with the hour the food is ready
     Food.band({ big, word, lines, roasts })         the gold top of the account and gift card pages
     Food.card()                                     the look of the card field, for the payment step */
(function () {
  "use strict";

  // The outlines of the pit, without its fire.
  const OUTLINES = [
    "M0 100L2 88L6 75L12 61L20 48L30 37L40 30L50 24L60 18L70 13L80 16L88 28L94 46L98 67L100 100Z",
    "M0 100L2 68L6 46L12 29L20 18L30 15L40 15L50 12L60 15L70 24L80 39L88 55L94 71L98 86L100 100Z",
    "M0 100L2 74L6 57L12 43L20 32L30 23L40 17L50 17L60 23L70 33L80 46L88 59L94 73L98 86L100 100Z",
    "M0 100L2 87L6 73L12 58L20 44L30 33L40 26L50 21L60 15L70 12L80 17L88 30L94 48L98 69L100 100Z",
    "M0 100L2 69L6 48L12 31L20 19L30 14L40 12L50 9L60 10L70 19L80 35L88 52L94 68L98 84L100 100Z"
  ];

  function up(number) { return Math.ceil(number - 1e-6); }

  function list(words) {
    return words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
  }

  function amount(shop, job) {
    const per = shop.perHead;
    const meat = Math.max(0, job.people - job.noMeat);
    const pounds = up(meat * (per.tritipLb + (job.extras.includes("extra-tritip") ? per.extraTritipLb : 0)));
    return { pounds: pounds, chicken: meat * per.chicken, plates: job.people - meat, roasts: up(pounds / per.roastLb) };
  }

  function lines(shop, job) {
    const food = amount(shop, job), out = [];
    if (food.pounds) out.push(food.pounds + " lb of tri-tip");
    if (food.chicken) out.push(food.chicken + " pieces of chicken");
    if (food.plates) out.push(food.plates + (food.plates === 1 ? " portobello plate" : " portobello plates"));
    out.push("Beans, salad, garlic bread, salsa");
    const more = job.extras.filter(function (id) { return id !== "extra-tritip"; }).map(function (id) {
      return (shop.options.find(function (one) { return one.id === id; }) || {}).name;
    }).filter(Boolean);
    if (more.length) out.push(list(more.map(function (name, i) { return i ? name.charAt(0).toLowerCase() + name.slice(1) : name; })));
    return out;
  }

  /* Null when it is not a catering job, so a page can fall back on the core's own words. */
  function jobOf(booking) {
    const line = ((booking || {}).lines || [])[0];
    if (!line) return null;
    const answers = booking.answers || {};
    return {
      people: line.qty || 1, way: line.id, noMeat: Math.min(line.qty || 1, Number(answers["no-meat"]) || 0),
      extras: (line.options || []).map(function (one) { return typeof one === "string" ? one : one.id; })
    };
  }

  function inWords(shop, job) {
    const way = shop.services.find(function (one) { return one.id === job.way; });
    return "Barbecue for " + job.people + (way ? ", " + way.title : "");
  }

  function roasts(place, count) {
    const space = "http://www.w3.org/2000/svg";
    place.replaceChildren();
    for (let n = 0; n < count; n += 1) {
      const picture = document.createElementNS(space, "svg"), path = document.createElementNS(space, "path");
      picture.setAttribute("viewBox", "0 0 100 100");
      picture.setAttribute("preserveAspectRatio", "none");
      path.setAttribute("d", OUTLINES[(n * 3) % OUTLINES.length]);
      picture.append(path);
      place.append(picture);
    }
  }

  /* The core writes a day's catering as an all-day entry. Someone who has to be at the red door at 12:30 needs the hour. */
  function calendar(core, shop, booking) {
    const job = jobOf(booking);
    return core.ics(job ? Object.assign({}, booking, { mode: "slot", lines: [{ qty: 1, name: inWords(shop, job) }].concat(lines(shop, job).map(function (words) { return { qty: 1, name: words }; })) }) : booking);
  }

  function band(what) {
    const at = function (id) { return document.getElementById(id); }, big = String(what.big || "");
    at("number").textContent = big;
    at("count").className = "count" + (big.length > 4 ? " is-money" : big.length > 2 ? " is-three" : "") + (big.charAt(0) === "$" ? " is-dollars" : "");
    at("count").style.setProperty("--long", Math.max(5, big.length));   // a long amount is set smaller, to fit
    at("count").hidden = !big;
    at("band").classList.toggle("is-quiet", !big);
    at("word").textContent = what.word || "";
    at("get").replaceChildren.apply(at("get"), (what.lines || []).map(function (words) {
      const line = document.createElement("li");
      line.textContent = words;
      return line;
    }));
    at("roasts").hidden = !what.roasts;
    roasts(at("roasts"), what.roasts || 0);
    const row = at("roasts"), most = Math.max(1, (what.roasts || 0) - 1);
    row.style.setProperty("--lap", "min(var(--gap), calc((100% - " + (most + 1) + " * var(--roast)) / " + most + "))");
  }

  function card() {
    const font = "url(" + new URL("fonts/zilla-slab-500.woff2", document.baseURI).href + ")";
    return {
      appearance: {
        theme: "flat",
        variables: { colorPrimary: "#A3160F", colorBackground: "#FFF6E0", colorText: "#17120D", colorDanger: "#A3160F", fontFamily: "Zilla Slab, Georgia, serif", fontSizeBase: "17px", borderRadius: "0px" },
        rules: { ".Input": { border: "2px solid #17120D" }, ".Tab": { border: "2px solid #17120D" }, ".Label": { fontWeight: "700" } }
      },
      fonts: [{ family: "Zilla Slab", src: font, weight: "500" }]
    };
  }

  window.Food = { calendar: calendar, band: band, card: card, amount: amount, lines: lines, jobOf: jobOf, inWords: inWords, roasts: roasts, list: list };
})();
