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

  const SVG = "http://www.w3.org/2000/svg";
  /* Three cars, nose to the right: length, windshield front and back, rear window front and back. */
  const CARS = [[38, 11, 17, 29, 33], [42, 10, 16, 37, 40], [40, 9, 15, 25, 28]];

  /* mine: the number on the roof of the visitor's own car. plan: it is not in the line yet, so its edge is dashed. */
  function drawCar(kind, mine, isThere) {
    const c = CARS[kind], l = c[0];
    const svg = document.createElementNS(SVG, "svg");
    const add = function (tag, attributes) {
      const el = document.createElementNS(SVG, tag);
      for (const key in attributes) el.setAttribute(key, attributes[key]);
      svg.append(el);
      return el;
    };
    svg.setAttribute("class", "car");
    svg.setAttribute("viewBox", "0 0 " + l + " 21");
    const body = { x: 0, y: 0.3, width: l, height: 20.4, rx: 6, fill: mine ? "#FFD23F" : "#FFF6E0" };
    add("rect", mine && !isThere ? { x: 0.8, y: 0.8, width: l - 1.6, height: 19.4, rx: 6, fill: "#FFD23F", stroke: "#FFF6E0", "stroke-width": 1.6, "stroke-dasharray": "3.6 2.4" } : body);
    const x = function (behind) { return l - behind; };
    add("path", { fill: "#14254F", d:
      "M" + x(c[1]) + " 3.2 Q" + (x(c[1]) + 3) + " 10.5 " + x(c[1]) + " 17.8 L" + x(c[2]) + " 16 Q" + (x(c[2]) + 2) + " 10.5 " + x(c[2]) + " 5Z" +
      " M" + x(c[3]) + " 4.8 L" + x(c[4]) + " 3.8 Q" + (x(c[4]) - 1.6) + " 10.5 " + x(c[4]) + " 17.2 L" + x(c[3]) + " 16.2Z" });
    if (mine) {
      const text = add("text", { x: (x(c[2]) + x(c[3])) / 2 + 0.6, y: 15.4, "text-anchor": "middle", "font-family": "Figtree, sans-serif", "font-weight": 800, "font-size": 14, fill: "#14254F" });
      text.textContent = mine;
    }
    return svg;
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
    CARS: CARS, drawCar: drawCar, codeBox: codeBox, share: share, kept: kept, cardLook: cardLook, demoLine: demoLine
  };
})();
