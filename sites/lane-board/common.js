/* What every page of the site shares: the core, building elements, clock words, what a code is good for,
   the drawn cars, and the small list of codes bought on this phone. */
(function () {
  "use strict";

  const core = Core.init(window.SHOP);
  const site = window.SHOP.site;

  function build(tag, attributes, children) {
    const el = document.createElement(tag);
    for (const key in attributes || {}) {
      if (key === "text") el.textContent = attributes[key];
      else if (key === "class") el.className = attributes[key];
      else el.setAttribute(key, attributes[key]);
    }
    (children || []).forEach(function (child) { if (child) el.append(child); });
    return el;
  }

  function button(text, look, onPress) {
    const el = build("button", { type: "button", class: look, text: text });
    el.addEventListener("click", function () { onPress(el); });
    return el;
  }

  /* One press, one call. The button says it is working and can not be pressed again until the answer is in. */
  async function working(el, task) {
    if (el.getAttribute("aria-disabled") === "true") return null;
    const words = el.textContent;
    el.setAttribute("aria-disabled", "true");
    el.textContent = "One moment";
    try { return await task(); }
    finally { el.removeAttribute("aria-disabled"); el.textContent = words; }
  }

  // ---------------------------------------------------------------- words

  /* "2:41 PM", never broken between the figure and the PM. */
  const clockText = function (ms) { return core.time.label(ms, "time").replace(" ", "\u00a0"); };
  /* "Jan 4". The year only when it is another one. */
  function dayText(ms) {
    const at = core.time.parts(ms), now = core.time.parts(core.time.now());
    const words = core.time.label(ms, "day").replace(/^\w+, /, "");
    return (at.y === now.y ? words : words + ", " + at.y).replace(" ", "\u00a0");
  }
  const dollars = function (cents) { return cents % 100 ? core.moneyExact(cents) : core.money(cents); };
  const sizeOf = function (id) { return core.shop.variants[0].choices.find(function (one) { return one.id === id; }) || null; };
  /* "car", "SUV or truck", "oversize", in the middle of a sentence. */
  const sizeWord = function (id) { const size = sizeOf(id); return !size ? "" : id === "suv" ? size.name : size.name.toLowerCase(); };
  const itemOf = function (id) { return core.shop.items.find(function (one) { return one.id === id; }) || null; };

  /* What a code is good for: { wash, n, name, size, extras }, or null when it is not one of the four numbers.
     A plan and a book carry their number and size in their id ("month-3-suv"). */
  function goodFor(item, detail) {
    const id = (detail && (detail.packId || detail.planId)) || (item && item.id) || "";
    const parts = /^(?:month|book)-(\d)-(\w+)$/.exec(id);
    if (parts) {
      const wash = Object.keys(site.numbers).find(function (one) { return site.numbers[one] === Number(parts[1]); });
      return wash ? { wash: wash, n: Number(parts[1]), name: itemOf(wash).name, size: parts[2], extras: [] } : null;
    }
    if (!item || !site.numbers[item.id]) return null;
    const size = (item.variants || []).find(function (one) { return one.id === "size"; });
    return { wash: item.id, n: site.numbers[item.id], name: item.name, size: size ? size.choice : null, extras: (item.options || []).map(function (one) { return one.name.toLowerCase(); }) };
  }

  const joined = function (list) { return list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0] || ""; };

  // ---------------------------------------------------------------- cars from above

  /* The cars in the lanes: the name of the picture, and how long the car is in metres. */
  const CARS = [["sedan-white", 4.78], ["hatch-red", 4.1], ["suv-black", 4.92], ["hatch-sky", 4.1], ["pickup-silver", 5.72], ["sedan-blue", 4.78], ["van-white", 5.34], ["hatch-green", 4.1], ["suv-silver", 4.92]];
  /* The visitor's car in each size: how long it is, and how far behind its middle the number stands on the roof. */
  const MINE = { car: 4.78, suv: 4.92, oversize: 5.34 }, ROOF = { car: 0.18, suv: 0.63, oversize: 0.6 };

  /* One car from above, nose to the right, `ppm` pixels to the metre. The picture is 7.2 by 3.6 metres, so that its
     shadow has room; the element is only as long as the car.
     kind: a place in CARS, or null for the visitor's own car: yellow, in their size, their number on its roof. */
  function drawCar(kind, ppm, mine) {
    const name = mine ? "mine-" + mine.size : "lane-" + CARS[kind][0], long = mine ? MINE[mine.size] : CARS[kind][1];
    const img = build("img", { src: "img/" + name + ".webp", srcset: "img/" + name + "-s.webp 302w, img/" + name + ".webp 605w", sizes: Math.round(7.2 * ppm) + "px", width: 605, height: 302, alt: "", decoding: "async" });
    const el = build("span", { class: "car" + (mine ? " car--mine" : "") }, [img, mine ? build("b", { text: String(mine.n) }) : null]);
    el.style.setProperty("--ppm", ppm + "px");
    el.style.setProperty("--long", long);
    if (mine) el.style.setProperty("--roof", ROOF[mine.size]);
    return el;
  }

  /* The visitor's car on a strip of the Paid ahead lane, as the checkout shows it. `mine` as in drawCar, or null for the
     car with a bow on it. at: how far up the lane it stands, 0 to 1. */
  function ownLane(mine, at) {
    const car = mine ? drawCar(null, 28, mine) : build("img", { class: "ownlane__gift", src: "img/gift.webp", width: 988, height: 546, alt: "" });
    const lane = build("div", { class: "ownlane", "aria-hidden": "true" }, [car]);
    lane.style.setProperty("--at", at);
    return lane;
  }

  // ---------------------------------------------------------------- a code to show

  /* The code as a square for the scanner and as letters for when the scanner fails. */
  function codeBox(qr, shown) {
    const picture = core.qr(qr);
    picture.setAttribute("role", "img");
    picture.setAttribute("aria-label", "Your code as a QR code");
    return build("div", { class: "code" }, [
      build("div", { class: "code__qr" }, [picture]),
      build("p", { class: "code__text" }, shown.split("-").map(function (part, i, all) { return build("span", { text: part + (i < all.length - 1 ? "-" : "") }); })),
      core.shop.demo ? build("p", { class: "code__demo", text: "Demo code. Not valid at any car wash." }) : null
    ]);
  }

  /* The phone's own share sheet, or the clipboard where there is none. */
  async function share(el, text, url) {
    const give = url ? { text: text, url: url } : { text: text };
    if (navigator.share) {
      try { await navigator.share(give); return; }
      catch (error) { if (error && error.name === "AbortError") return; }
    }
    const words = el.textContent;
    let done = false;
    try { await navigator.clipboard.writeText(url ? text + " " + url : text); done = true; } catch (error) { /* said below */ }
    el.textContent = done ? "Copied. Paste it in a message" : "This browser can't share. Copy the code by hand";
    setTimeout(function () { el.textContent = words; }, 4000);
  }

  // ---------------------------------------------------------------- codes this phone has seen

  /* So that a code opens in a parking lot without a signal, and with its number already on the glass.
     Newest first. A few letters of the link tell them apart. Never a name, an email or a plate. */
  const keyOf = function (token) { return token.slice(-8); };
  const kept = {
    find: function (token) { return (core.recall("codes") || []).find(function (one) { return one.key === keyOf(token); }) || null; },
    save: function (token, more) {
      const rest = (core.recall("codes") || []).filter(function (one) { return one.key !== keyOf(token); });
      core.remember("codes", [Object.assign({}, kept.find(token), more, { key: keyOf(token) })].concat(rest).slice(0, 4));
    },
    clear: function () { core.remember("codes", null); }
  };

  /* The card field on the live site, in the colors and type of this one. */
  const fontFile = new URL("fonts/figtree.woff2", document.baseURI).href;
  const cardLook = {
    appearance: { theme: "stripe", variables: { colorPrimary: "#14254F", colorBackground: "#FFFFFF", colorText: "#14254F", colorTextSecondary: "#3F4A6B", colorDanger: "#B0203A", fontFamily: "Figtree, Arial, sans-serif", fontSizeBase: "17px", borderRadius: "0px" } },
    fonts: [{ family: "Figtree", src: "url(" + fontFile + ")", weight: "300 900" }]
  };

  const demoLine = "Preview. This is not sent to the shop. Nothing is booked or charged.";

  window.Common = {
    core: core, site: site, build: build, button: button, working: working, byId: function (id) { return document.getElementById(id); },
    clockText: clockText, dayText: dayText, dollars: dollars, sizeOf: sizeOf, sizeWord: sizeWord, itemOf: itemOf, goodFor: goodFor, joined: joined,
    CARS: CARS, MINE: MINE, drawCar: drawCar, ownLane: ownLane, codeBox: codeBox, share: share, kept: kept, cardLook: cardLook, demoLine: demoLine
  };
})();
