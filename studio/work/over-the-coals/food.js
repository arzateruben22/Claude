/* What a number of people means in food. The page, the booking behind an emailed link and the gift card all ask here,
   so the pounds on the first screen are the pounds in the confirmation.

     Food.amount(shop, { people, noMeat, extras })   { pounds, chicken, plates, roasts }
     Food.lines(shop, job)                           the same, as lines to read
     Food.jobOf(booking)                             a booking from the core, as { people, way, extras, noMeat }
     Food.inWords(shop, job)                         "Barbecue for 40, picked up"
     Food.list(words)                                "a, b and c"
     Food.calendar(core, shop, booking)              the calendar file, with the hour the food is ready
     Food.band({ big, word, lines, roasts })         the pit at the top of the account and gift card pages. People stand behind it in
                                                     steel, money and order codes are painted on its red front
     Food.word("is paid")                            other words beside what stands there now
     Food.card()                                     the look of the card field, for the payment step */
(function () {
  "use strict";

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

  /* Null when it is not a catering job, so a page can fall back on the core’s own words. */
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

  /* The core writes a day’s catering as an all-day entry. Someone who has to be at the red door at 12:30 needs the hour. */
  function calendar(core, shop, booking) {
    const job = jobOf(booking);
    return core.ics(job ? Object.assign({}, booking, { mode: "slot", lines: [{ qty: 1, name: inWords(shop, job) }].concat(lines(shop, job).map(function (words) { return { qty: 1, name: words }; })) }) : booking);
  }

  let pit = null;
  function at(id) { return document.getElementById(id); }

  function band(what) {
    const big = String(what.big || ""), isSteel = /^\d{1,3}$/.test(big), top = at("band"), front = at("front");
    const say = function (place, lines) {
      place.replaceChildren.apply(place, (lines || []).map(function (words) {
        const line = document.createElement("li");
        line.textContent = words;
        return line;
      }));
    };
    top.classList.toggle("is-quiet", !isSteel);
    at("count").hidden = !isSteel;
    at("side").hidden = !isSteel;
    at("number").textContent = isSteel ? big : "";
    at("count").classList.toggle("is-three", big.length > 2);
    front.classList.toggle("is-bare", isSteel || !big);
    at("cost").textContent = isSteel ? "" : big;
    at("cost").style.setProperty("--long", Math.max(5, big.length));    // a long amount is painted smaller, to fit
    at("word").textContent = isSteel ? what.word || "" : "";
    at("cost-word").textContent = isSteel ? "" : what.word || "";
    say(at("get"), isSteel ? what.lines : []);
    say(at("cost-lines"), isSteel ? [] : what.lines);
    window.Pit.plates(at("count").querySelector(".digits"), isSteel ? big : "");
    const isNew = !pit;
    if (isNew) pit = window.Pit.make(top, at("coals"));
    pit.number(isSteel ? big : "");
    pit.load(what.roasts === undefined ? 5 : what.roasts, isNew);
    if (!isNew) return;
    let wide = document.documentElement.clientWidth;
    window.addEventListener("resize", function () {
      if (wide === document.documentElement.clientWidth) return;
      wide = document.documentElement.clientWidth;
      pit.fit();
    });
    pit.light(new URLSearchParams(location.search).get("show") === "plain");
  }

  function word(words) {
    if (at("count").hidden) at("cost-word").textContent = at("cost").textContent ? words : "";
    else at("word").textContent = words;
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

  window.Food = { calendar: calendar, band: band, word: word, card: card, amount: amount, lines: lines, jobOf: jobOf, inWords: inWords, list: list };
})();
