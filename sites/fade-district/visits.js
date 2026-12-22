/* "Your visits": the page behind every link the shop sends. A visit, the waiting list, a gift card, a payment, and the
   page of someone who is signed in. The shared parts draw what is on it and do the work. This file gives a visit the
   grey and the number of its guard, and says what the guard was last time. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const mine = window.Guard.mine(core);
  const main = document.querySelector("[data-mine]");
  const place = document.querySelector("[data-place]");
  const SVG = "http://www.w3.org/2000/svg";
  let regular = null;    // the demo's way in for someone who has not booked anything

  function el(tag, more, kids) {
    const node = document.createElement(tag);
    Object.keys(more || {}).forEach(function (key) {
      if (key === "text") node.textContent = more[key];
      else if (key === "on") node.addEventListener("click", more[key]);
      else node.setAttribute(key === "cls" ? "class" : key, more[key]);
    });
    (kids || []).forEach(function (kid) { if (kid) node.append(kid); });
    return node;
  }

  function serviceOf(row) {
    const id = ((row || {}).lines || [{}])[0].id;
    return core.shop.services.find(function (one) { return one.id === id; }) || null;
  }

  /* ---------- the guard a visit belongs to ---------- */

  function comb(guard) {
    const svg = document.createElementNS(SVG, "svg"), path = document.createElementNS(SVG, "path");
    svg.setAttribute("viewBox", "0 0 78 38");
    path.setAttribute("d", window.Guard.comb(guard));
    svg.append(path);
    return el("div", { cls: "comb" + (guard >= 3 ? " on-dark" : ""), "aria-hidden": "true" }, [svg]);
  }

  /* The page takes the grey of that guard. null: plain steel, as under "No guard". */
  function dress(guard) {
    const old = main.querySelector(".mark");
    if (old) old.remove();
    main.className = "mine";
    if (guard === null || guard === undefined) return;
    main.classList.add("g" + guard, "has-mark");
    main.prepend(el("div", { cls: "mark" }, [comb(guard), el("span", { cls: "n", text: String(guard), "aria-hidden": "true" }), el("span", { cls: "leaves", text: core.shop.guards[guard].leaves })]));
  }

  /* ---------- last time ---------- */

  const SIDES = { skin: "Skin on the sides", scissors: "Scissors on the sides" };
  const TOPS = { scissors: "scissors on top", clippers: "clippers on top" };

  /* What the barber wrote down, in one line: "Guard 1 on the sides, scissors on top". */
  function sentence(visit) {
    const wrote = {};
    (visit.visit || []).forEach(function (one) { wrote[one.id] = String(one.value); });
    if (wrote.guard === "scissors" && wrote.top === "scissors") return { words: "Scissors on the sides and on top", guard: null };
    const sides = wrote.guard ? SIDES[wrote.guard] || "Guard " + wrote.guard + " on the sides" : "";
    const words = [sides, TOPS[wrote.top]].filter(Boolean).join(", ");
    const guard = wrote.guard === "skin" ? 0 : /^[1-4]$/.test(wrote.guard) ? Number(wrote.guard) : null;
    if (sides) return { words: words, guard: guard };
    return { words: words ? words.charAt(0).toUpperCase() + words.slice(1) : "", guard: (serviceOf(visit) || {}).guard };
  }

  function lastTime(visit) {
    const cut = sentence(visit), service = serviceOf(visit), guard = cut.guard === undefined ? null : cut.guard;
    const name = service ? service.name : ((visit.lines || [])[0] || {}).name || "Your visit";
    const day = new Intl.DateTimeFormat(core.shop.locale, { timeZone: core.shop.tz, month: "long", day: "numeric" }).format(visit.start);
    const who = visit.resourceName ? " with " + visit.resourceName : "";
    const error = el("p", { cls: "alert", role: "alert", hidden: "" });
    const again = el("button", { type: "button", cls: "go plain", text: "Same again", on: async function () {
      if (again.getAttribute("aria-disabled")) return;
      again.setAttribute("aria-disabled", "true");
      const answer = await core.account.again(visit.id);
      again.removeAttribute("aria-disabled");
      if (answer.ok && answer.lines.length) return book({ service: answer.lines[0].id, who: answer.resourceId });
      error.textContent = answer.ok ? answer.message : answer.error.message;
      error.hidden = false;
    } });
    return el("section", { cls: "last" + (guard === null ? " g0" : " g" + guard), "aria-labelledby": "last-title" }, [
      guard === null ? null : comb(guard), guard === null ? null : el("span", { cls: "n", text: String(guard), "aria-hidden": "true" }),
      el("h2", { id: "last-title", text: "Last time" }),
      el("p", { cls: "chosen", text: cut.words || name }),
      el("p", { text: (cut.words ? name + who : (who.slice(1, 2).toUpperCase() + who.slice(2)) || name) + ", " + day + "." }),
      error, again
    ]);
  }

  /* The page with the prices opens at this cut, with this barber. */
  function book(again) {
    core.remember("again", again);
    location.href = "index.html";
  }

  /* ---------- a gift card's worth, cut like the name over the door ---------- */

  function cutWorth() {
    const line = place.querySelector(".c-gift__worth, .c-purchase__worth");
    const amount = line && /\$[\d,.]+/.exec(line.textContent);
    if (!amount) return;
    const canvas = el("canvas", { "aria-hidden": "true" });
    line.before(el("div", { cls: "worth" }, [canvas]));
    const lettering = window.Guard.name(canvas, [amount[0]]);
    lettering.measure();
    lettering.cut(1.5);
  }

  /* ---------- the parts ---------- */

  function isAccount() { return !!place.querySelector(":scope > .c-account"); }

  function happened(what, detail) {
    if (detail.booking && core.token("m")) {
      mine.drop(core.token("m"));
      mine.keep(detail.booking, core.token("m"));
    }
    if (isAccount()) {
      if (detail.account) {
        const last = (detail.account.past || []).find(function (one) { return !["cancelled", "no_show"].includes(one.status); });
        if (last) place.querySelector(".c-account__title").after(lastTime(last));
        dress(null);
      }
      return showRegular();
    }
    if (what === "loaded") {
      const service = serviceOf(detail.booking || detail.wait);
      dress(service ? service.guard : null);
      cutWorth();
      nextStep(detail.booking);
    } else if (what === "nolink") dress(null);
    else if (what === "cancelled") nextStep(detail.booking);
    showRegular();
  }

  /* A visit that is over or canceled is not the end of the road: the same cut again, one press away. */
  function nextStep(booking) {
    const old = main.querySelector(".onward");
    if (old) old.remove();
    if (!booking || !serviceOf(booking) || !["cancelled", "expired", "no_show", "done"].includes(booking.status)) return;
    main.append(el("p", { cls: "onward" }, [el("button", { type: "button", cls: "go plain", text: booking.status === "done" ? "Same again" : "Pick another time", on: function () { book({ service: serviceOf(booking).id, who: booking.resourceId }); } })]));
  }

  /* Someone who booked on this device finds it here without the email. */
  function showBooked() {
    const old = main.querySelector(".booked"), list = mine.list();
    if (old) old.remove();
    if (!list.length || !isAccount() || core.account.signedIn()) return;
    list.sort(function (a, b) { return a.start - b.start; });
    main.prepend(el("section", { cls: "booked", "aria-label": "Booked on this device" }, list.map(window.Guard.ticket)));
  }

  function showRegular() {
    const wanted = core.mode === "demo" && isAccount() && !core.account.signedIn();
    showBooked();
    if (!regular) {
      const open = el("button", { type: "button", cls: "word", text: "Open the page of a made-up regular", on: async function () {
        const answer = await core.account.link(core.shop.sampleRegular);
        // The sign-in link of the email this shop would send. The page reads it from its own address.
        if (answer.ok && answer.demoLink) location.hash = answer.demoLink.split("#")[1];
      } });
      regular = el("div", { cls: "regular" }, [el("p", { text: "This is a demo. To see the page after a few visits:" }), open]);
      main.append(regular);
    }
    regular.hidden = !wanted;
  }

  const TEXT = {
    account: {
      title: "Your visits", title_named: "{name}\u2019s visits", signin: "Type the email you booked with. We send a link that opens your page. There is no password.",
      change: "Move or cancel", again: "Same again", past: "Before", details: "You", news: "Email me when it is about time for the next cut"
    },
    manage: { title: "Your visit", title_past: "You were here", move: "Move it", cancel: "Cancel it", cancel_title: "Cancel this visit?", cancel_yes: "Yes, cancel it", cancel_no: "Keep it", title_cancelled: "Canceled", title_expired: "Not finished", card_title: "Use a different card", moved: "Moved to {when}.", cancelled: "Your visit is canceled." },
    gift: { worth: "{amount} to spend at Low Guard" },
    purchase: { worth: "{amount} to spend at Low Guard" },
    wait: { title: "The waiting list" }
  };

  function open() {
    const own = {};
    Object.keys(TEXT).forEach(function (name) { own[name] = { text: TEXT[name] }; });
    own.manage.calendar = function (booking) { return { title: booking.lines[0].name + " at " + core.shop.name, note: core.shop.parking }; };
    own.account.onAgain = function (answer) { if (answer.lines.length) book({ service: answer.lines[0].id, who: answer.resourceId }); };
    own.wait.onPick = function (slot, wait) { book({ service: wait.lines[0].id, slot: { start: slot.start, resourceId: slot.resourceId } }); };
    return core.parts.fromLink(place, Object.assign({
      level: 1, on: happened, inner: { times: { short: true }, manage: { text: TEXT.manage }, pay: { text: { title_setup: "Nothing is charged now. The new card is kept for this visit." } } }
    }, own));
  }

  function paintOpen() {
    document.querySelector("[data-open]").textContent = core.open().label;
  }

  // The browser takes a link to the page one is on for a reload, and would open the same visit again.
  document.querySelector(".bar [aria-current]").addEventListener("click", function () { history.replaceState(null, ""); });

  window.Guard.times(main);
  paintOpen();
  window.setInterval(paintOpen, 30000);
  core.pay.resume().then(function (back) {
    open();
    showRegular();
    if (back && !back.ok) place.prepend(el("p", { cls: "alert page", role: "alert", text: back.error.message }));
  });
  core.on("account", showRegular);
})();
