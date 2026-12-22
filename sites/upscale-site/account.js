/* Your cuts: the next appointment, and the ones before it. It opens from every link the shop sends:

     #m=   one appointment          #in=  sign in
     #p=   something to pay         #w=   a place on the waiting list
     and without a link for whoever is signed in on this phone, or wants to be

   What is open is one plain object, "view":
     { open: null | { kind: "move" | "again" | "cancel" | "card" | "wait" | "sign", id: the visit, choice: see booking.js } } */
(function () {
  "use strict";

  const Cut = window.Cut, core = Cut.core, el = Cut.el;
  const page = document.querySelector("[data-page]"), bar = document.querySelector("[data-preview]");
  const CLOSED = { open: null };

  /* Which link this is. The history entry remembers it, so a reload opens the same thing and a new visit does not. */
  const mark = (/^#(m|in|p|w)=/.exec(location.hash) || [])[1];
  if (mark && mark !== "in") history.replaceState(Object.assign({}, history.state, { link: mark }), "");
  const link = mark || (history.state || {}).link || "";
  const token = link ? core.token(link) : null;

  let view = CLOSED, block = null, card = null;     // what is open now, and the piece that draws it
  let me = null, visits = [];                       // visits: [{ b, token, can, outcome }], the ones ahead or the one of the link
  let install = null;

  const word = function (text, run, more) { return el("button", Object.assign({ type: "button", class: "word", onclick: run }, more), text); };
  if (link === "m") page.classList.add("by-link");
  const put = function (...parts) { closePanel(); page.replaceChildren(...parts.flat().filter(Boolean)); Cut.ringTimes(page); };
  const spoken = function (text) { return el("p", { class: "mine-say", role: "status" }, text); };

  // ------------------------------------------------------------ what is open

  const trail = Cut.trail({
    start: CLOSED,
    depth: function (v) { return !v.open ? 0 : v.open.choice ? Cut.steps(v.open.choice) : 1; },
    show: show,
    under: function (next) { return { open: Object.assign({}, next.open, { choice: Cut.step(next.open.choice, "when") }) }; },
    leaving: function (now, next) { return now.open ? { open: Object.assign({}, next.open, { choice: Cut.step(next.open.choice, now.open.choice.step) }) } : now; }
  });
  view = trail.first;

  function closePanel() {
    if (block) block.destroy();
    if (card) card.destroy();
    block = card = null;
    page.querySelectorAll("[data-panel]").forEach(function (panel) { panel.replaceChildren(); });
  }

  function show(next, how) {
    const was = view.open, open = next.open;
    view = next;
    if (how && how.words) return load(how.words);
    if (was && was.kind === "sign") return load();
    if (block && open && was && open.kind === was.kind && open.id === was.id) {
      block.draw(open.choice);
      return toBlock();
    }
    closePanel();
    if (open) {
      page.querySelectorAll(".mine-say").forEach(function (old) { old.remove(); });    // said, and read
      return openPanel(open);
    }
    const from = was && page.querySelector("[data-open='" + was.kind + "'][data-for='" + was.id + "']");
    if (from) { from.focus({ preventScroll: true }); Cut.reveal(from); }
  }

  /* Puts away what is open and reads everything again: something was booked, moved or canceled. */
  function leave(words) {
    if (view.open) trail.go(CLOSED, { words: words }); else load(words);
  }

  const shut = function () { trail.go(CLOSED); };
  const visit = function (id) { return visits.find(function (v) { return v.b.ref === id; }); };

  function toBlock() {
    const start = block.root.querySelector("[data-chosen]") || block.root.querySelector("[data-head]");
    start.tabIndex = -1;
    start.focus({ preventScroll: true });
    Cut.reveal(block.root);
  }

  function openPanel(open) {
    if (open.kind === "sign") return askEmail();
    const panel = page.querySelector("[data-panel='" + open.id + "']"), v = visit(open.id);
    if (!panel || (!v && open.kind !== "again" && open.kind !== "wait")) return trail.go(CLOSED);     // it is not there any more
    if (open.kind === "cancel") cancelPanel(panel, v);
    else if (open.kind === "card") cardPanel(panel, v);
    else {
      block = Cut.booking(panel, {
        go: function (change) { trail.go({ open: Object.assign({}, view.open, { choice: Object.assign({}, view.open.choice, change) }) }); },
        close: shut,
        booked: function (b, itsToken) {
          if (link && link !== "in") { location.href = "account.html#m=" + itsToken; return; }
          leave(core.mode === "demo" ? "Booked, in this preview only. Nothing is sent or charged." : "Booked. We'll email you the details.");
        }
      }, open.kind === "move" ? {
        token: v.token, start: v.b.start, resourceId: v.b.resourceId, lines: v.b.lines.map(function (l) { return { id: l.id, qty: l.qty }; }),
        done: async function (b) {
          const seen = await core.manage.get(v.token);
          Cut.keep(b, v.token);
          leave("Moved to " + Cut.at(b.start) + "." + (seen.ok && !seen.can.move ? " That was the last move you can make online." : ""));
        }
      } : null);
      block.draw(open.choice);
      toBlock();
    }
    Cut.grow(panel);
  }

  /* One press, one question to the shop. What comes back opens, or the refusal stands beside the button. */
  async function pressed(event, run) {
    const button = event.currentTarget;
    if (button.getAttribute("aria-disabled") === "true") return;
    const old = button.parentNode.parentNode.querySelector(":scope > .problem");
    if (old) old.remove();
    button.setAttribute("aria-disabled", "true");
    const problem = await run();
    button.removeAttribute("aria-disabled");
    if (problem) button.parentNode.after(Cut.problem(problem));
  }

  // ------------------------------------------------------------ not signed in

  /* Four of the shop's cuts, for whoever has nothing booked. A frame opens on the shop's page. */
  function shopSheet() {
    return el("ol", { class: "sheet mine-sheet" }, (core.shop.photos || []).slice(0, 4).map(function (p) {
      return el("li", { class: "frame" }, el("a", { class: "frame-go", href: "index.html#cut-" + p.id }, el("span", { class: "frame-no" }, Cut.frameNumber(p)),
        el("span", { class: "frame-pic" }, Cut.picture(p, "(min-width: 56rem) 21vw, 40vw", { alt: "" })), el("span", { class: "frame-name" }, p.look)));
    }));
  }

  /* message: why they have to sign in. words: what has just been done, when nothing is booked any more. */
  function askEmail(message, words) {
    const say = el("div", { "aria-live": "polite" });
    const field = el("input", { id: "email", name: "email", type: "email", autocomplete: "email", inputmode: "email", enterkeyhint: "send", required: true, value: (core.recall("me") || {}).email });
    const form = el("form", { class: "fields mine-ask", novalidate: true },
      el("div", { class: "field" }, el("label", { for: "email" }, "Your email"), field),
      el("button", { type: "submit", class: "solid" }, "Send me the link"), say);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const button = form.querySelector("button");
      if (button.disabled) return;
      say.replaceChildren();
      if (!/^\S+@\S+\.\S+$/.test(field.value.trim())) { say.replaceChildren(Cut.problem("That email doesn't look complete.")); return field.focus(); }
      button.disabled = true;
      button.textContent = "Sending";
      const answer = await core.account.link(field.value.trim());
      button.disabled = false;
      button.textContent = "Send me the link";
      if (!answer.ok) return say.replaceChildren(Cut.problem(answer.error.message));
      say.replaceChildren(el("p", { class: "ask" }, "If that email has booked here, a link is on its way. It works once, for 15 minutes."));
      if (core.mode !== "demo") return;
      say.append(el("p", { class: "aside" }, answer.demoLink ? "Preview. In the real one the link comes by email. " : "Preview. Nobody with that email has booked here, so there is no link to open."));
      if (answer.demoLink) say.append(el("a", { class: "word", href: answer.demoLink }, "Open it here"));
    });
    page.classList.remove("by-link");
    bar.textContent = "Preview: sample visits, sample times and terms.";
    const pick = function (look) { return el("a", { class: look, href: "index.html#cuts" }, "Pick a cut"); };
    put(el("div", { class: "mine-door" }, words ? spoken(words) : null, el("h1", { class: "mine-title", tabindex: -1 }, words ? "Nothing booked" : "Your cuts"),
      words ? pick("solid") : [message ? Cut.problem(message) : null, el("p", { class: "ask" }, "See your next cut, move it, or book the same again.")]),
    el("div", { class: "mine-enter" }, words ? el("h2", {}, "Your earlier cuts") : null, form,
      core.mode === "demo" ? el("p", { class: "aside" }, "To look around: ", word("use a sample client", function () { field.value = "sample.client.4@example.com"; form.requestSubmit(); })) : null,
      words ? null : el("p", { class: "mine-first" }, "First time here? ", pick("word"))),
    shopSheet());
    if (words) toTop();
  }

  // ------------------------------------------------------------ appointments

  function draw(words) {
    // The last one they paid for: nobody wants the free talk again.
    const last = me && me.past.find(function (v) { const s = v.status === "done" && Cut.service(v.lines[0].id); return s && s.priceCents; });
    if (me && /^sample client/i.test(me.client.name || "")) bar.textContent = "Preview: sample client, sample visits.";
    put(el("div", { class: "mine-next" }, words ? spoken(words) : null, visits.length ? visits.map(function (v, i) { return coming(v, i, !!words); }) : nothing(last)),
      me ? past() : null,
      me ? foot() : el("div", { class: "words mine-foot" }, link ? el("a", { class: "word", href: "account.html" }, "All your cuts") : word("Sign in to see all your cuts", function () { trail.go({ open: { kind: "sign" } }); }), visits[0].can.cancel ? el("a", { class: "word", href: "index.html#cuts" }, "Shop's cuts") : null),
      !me && !visits[0].can.cancel ? shopSheet() : null);
    if (view.open) openPanel(view.open);
  }

  const TITLES = { arrived: "You're checked in", pending: "Not booked yet", expired: "This booking was not finished", cancelled: "This one is canceled", no_show: "Missed", done: "Your cut" };

  /* A booked day and time is large and ringed. One that is over or called off is a line of text. */
  function coming(v, i, told) {
    const b = v.b, id = b.ref, on = ["confirmed", "arrived"].includes(b.status) && b.end > core.time.now();
    const title = on && b.status === "confirmed" ? (i ? "After that" : "Your next cut") : TITLES[b.status === "confirmed" || (b.status === "arrived" && !on) ? "done" : b.status] || "Your cut";
    const opens = function (kind) { return { "data-open": kind, "data-for": id }; };
    const sentences = (b.quote.policy || {}).sentences || {};
    const buttons = [
      v.can.move ? el("button", Object.assign({ type: "button", class: "outlined", onclick: function () { trail.go({ open: { kind: "move", id: id, choice: Cut.fresh(b.lines[0].id) } }); } }, opens("move")), "Move") : null,
      v.can.cancel && on ? el("button", Object.assign({ type: "button", class: "outlined", onclick: function (event) { pressed(event, function () { return askCancel(v); }); } }, opens("cancel")), "Cancel") : null
    ].filter(Boolean);
    return el("article", { class: "coming" + (on ? "" : " is-over") },
      el("div", { class: "coming-main" },
        el(i ? "h2" : "h1", { class: "coming-title", tabindex: -1 }, title, on ? el("span", { class: "unseen" }, ", " + core.time.label(b.start, "full")) : null),
        on ? Cut.when(b) : el("p", { class: "coming-old" }, Cut.onOneLine(b.start)),
        on ? Cut.facts(b, Cut.owed(b)) : [el("p", { class: "coming-what" }, Cut.names(b), ", " + Cut.long(b.quote.minutes) + "."), !told && Cut.settledUp(b) ? el("p", { class: "coming-owed" }, Cut.settledUp(b)) : null],
        b.status === "pending" ? el("p", { class: "coming-terms" }, "The payment step is not finished, so the time is only kept for a few minutes.") : null,
        buttons.length ? el("div", { class: "pair" }, buttons) : null,
        on ? el("div", { class: "words" },
          el("a", { class: "word", href: core.ics(b), download: "upscale-" + b.ref + ".ics" }, "Add to calendar"),
          v.can.card ? word("Use a different card", function (event) { pressed(event, function () { return askCard(v); }); }, opens("card")) : null,
          core.shop.address && core.shop.mapsUrl ? el("a", { class: "word", href: core.shop.mapsUrl, rel: "noopener" }, "Directions") : null) : null,
        on && !v.can.move ? el("p", { class: "coming-terms" }, !v.can.cancel ? "This can't be changed online any more. Please ask the shop."
          : "It can't be moved online any more." + (b.quote.dueNowCents ? " Please ask the shop." : " Ask the shop, or cancel it and pick a new time.")) : null,
        on ? null : el("a", { class: "solid", href: "index.html#cuts" }, "Pick a cut")),
      el("div", { class: "coming-side" },
        el("div", { "data-panel": id }),
        on && sentences.cancel ? el("div", { class: "coming-terms" }, me ? null : el("h2", {}, "If plans change"), el("p", {}, sentences.cancel), Cut.sampleTerms()) : null,
        core.mode === "demo" && !me ? el("p", { class: "aside" }, "Preview. This is not sent to the shop. Nothing is booked or charged.") : null));
  }

  function nothing(last) {
    const s = last && Cut.service(last.lines[0].id);
    return el("div", { class: "coming" }, el("h1", { class: "mine-title", tabindex: -1 }, "Nothing booked"),
      s ? el("div", {}, el("button", { type: "button", class: "solid", onclick: function (event) { pressed(event, function () { return again(last); }); } }, "Same again: " + (s.short || s.name) + ", " + Cut.price(s)))
        : el("a", { class: "solid", href: "index.html#cuts" }, "Pick a cut"));
  }

  // ------------------------------------------------------------ cancelling, and another card

  /* What it means in money, worked out by the shop at this moment. It is on the page before the button is. */
  async function askCancel(v) {
    const seen = await core.manage.get(v.token);
    if (!seen.ok) return seen.error.message;
    Object.assign(v, read(seen, v.token));
    if (!v.can.cancel) { load(); return ""; }
    trail.go({ open: { kind: "cancel", id: v.b.ref } });
    return "";
  }

  function cancelPanel(panel, v) {
    const say = el("div", { role: "alert" }), head = el("p", { class: "ask" }), title = el("h2", { class: "block-name", tabindex: -1 }, "Cancel this cut?");
    const price = function () { const o = v.outcome || {}; return [o.feeCents || 0, o.refundCents || 0].join(); };
    let shown = "", late = 0;
    const tell = function () { shown = price(); head.replaceChildren((v.outcome || {}).sentence || ""); };
    /* Asked again at the press and when the free time ends: what they agree to is what happens. */
    async function same() {
      const seen = await core.manage.get(v.token);
      if (!seen.ok) { say.replaceChildren(Cut.problem(seen.error.message)); return false; }
      Object.assign(v, read(seen, v.token));
      if (!v.can.cancel) { load(); return false; }
      if (price() === shown) return true;
      tell();
      say.replaceChildren(Cut.problem("The free time to cancel has just ended. Please read this again."));
      return false;
    }
    const yes = el("button", { type: "button", class: "outlined", onclick: async function () {
      if (yes.disabled) return;
      yes.disabled = true;
      say.replaceChildren();
      const answer = (await same()) ? await core.manage.cancel(v.token) : null;
      yes.disabled = false;
      if (!answer) return;
      if (!answer.ok) return say.replaceChildren(Cut.problem(answer.error.message));
      Cut.drop(v.token);
      Cut.settled();
      leave([link === "m" ? "" : "Canceled.", (answer.outcome || {}).sentence].filter(Boolean).join(" "));
    } }, "Cancel it");
    tell();
    panel.replaceChildren(el("div", { class: "asked" }, title, head, Cut.sampleTerms(),
      el("div", { class: "pair" }, yes, el("button", { type: "button", class: "outlined is-main", onclick: shut }, "Keep it")), say));
    const until = ((v.b.quote.policy || {}).cancelBy || 0) - core.time.now();
    if (until > 0 && until < 864e5) late = setTimeout(same, until + 1000);
    card = { destroy: function () { clearTimeout(late); } };
    title.focus({ preventScroll: true });
    Cut.reveal(panel);
  }

  let cardStep = null;
  async function askCard(v) {
    const answer = await core.manage.card(v.token);
    if (!answer.ok) return answer.error.message;
    cardStep = answer.payment;
    trail.go({ open: { kind: "card", id: v.b.ref } });
    return "";
  }

  async function cardPanel(panel, v) {
    const place = el("div", { class: "paying" });
    panel.replaceChildren(el("div", { class: "asked" }, place, word("Close", shut)));
    if (!cardStep) {                                    // after a reload
      const answer = await core.manage.card(v.token);
      if (!place.isConnected) return;
      if (!answer.ok) return place.replaceChildren(Cut.problem(answer.error.message));
      cardStep = answer.payment;
    }
    card = core.parts.pay(place, cardStep, {
      what: "card", level: 2, appearance: Cut.cardLook, onRestart: shut, text: Cut.cardWords,
      on: function (what) { if (what === "declined") Cut.markLine(place); }
    });
    cardStep = null;
    Cut.reveal(panel);
    const result = await card.promise;
    if (result && result.ok) leave("Your new card is saved for this visit.");
  }

  // ------------------------------------------------------------ the visits before

  function past() {
    if (!me.past.length) return null;
    return el("section", { class: "mine-past", "aria-labelledby": "past-h" }, el("h2", { id: "past-h" }, "Your cuts"),
      strip(), el("ol", {}, me.past.map(row)));
  }

  function row(b) {
    const s = Cut.service(b.lines[0].id), missed = b.status === "no_show" ? "Missed" : b.status === "cancelled" ? "Canceled" : "";
    return el("li", { class: "visit-row", "data-visit": b.id },
      el("p", { class: "visit-date" }, core.time.label(b.start, "day").split(", ")[1], el("small", {}, core.time.parts(b.start).y)),
      el("div", { class: "visit-what" }, el("p", { class: "visit-name" }, Cut.names(b), missed ? el("small", {}, missed) : null),
        b.visit.map(function (note) { return el("p", {}, note.label + ": " + note.value); })),
      s ? el("div", { class: "visit-again" }, word("Book again", function (event) { pressed(event, function () { return again(b); }); }, { "data-open": "again", "data-for": b.id, "aria-label": "Book again: " + s.name })) : null,
      el("div", { class: "visit-block", "data-panel": b.id }));
  }

  /* The same again: at today's price, and only if the shop still offers it. */
  async function again(b) {
    const answer = await core.account.again(b.id);
    if (!answer.ok) return answer.error.message;
    if (!answer.lines.length) return answer.message;
    trail.go({ open: { kind: "again", id: b.id, choice: Cut.fresh(answer.lines[0].id, { lastCents: answer.lastCents }) } });
    return "";
  }

  /* Photos the shop saved for this client, on one strip like the shop's own sheet. None: no strip. */
  function strip() {
    const photos = me.past.flatMap(function (b) { return (b.photos || []).map(function (p) { return { p: p, b: b }; }); }).filter(function (one) { return one.p.url; });
    if (!photos.length) return null;
    return el("ol", { class: "sheet sheet--mine" }, photos.map(function (one, i) {
      const name = core.time.label(one.b.start, "day").split(", ")[1];
      return el("li", { class: "frame" }, el("button", { type: "button", class: "frame-go", onclick: function (event) {
        const pic = event.currentTarget.querySelector(".frame-pic");
        page.querySelectorAll(".sheet--mine .wax--ring").forEach(function (ring) { ring.remove(); });
        window.CutRing.around(pic, { seed: one.p.id });
        Cut.reveal(page.querySelector("[data-visit='" + one.b.id + "']"));
      } }, el("span", { class: "frame-no" }, i + 1), el("span", { class: "frame-pic" }, el("img", { src: one.p.url, alt: one.p.caption || "Your cut on " + name, width: one.p.width, height: one.p.height, loading: "lazy" })),
      el("span", { class: "frame-name" }, name)));
    }));
  }

  // ------------------------------------------------------------ receipts, cards, details

  const opened = function (title, body) { return el("details", { class: "more" }, el("summary", {}, title), el("div", { class: "more-in" }, body)); };

  function foot() {
    const cash = function (r) { return (r.type === "refund" ? "-" : "") + core.moneyExact(r.cents); };
    return el("section", { class: "mine-foot", "aria-label": "Your account" },
      me.receipts.length ? opened("Receipts", el("ul", {}, me.receipts.map(function (r) {
        return el("li", { class: "line" }, el("p", {}, r.what, el("small", {}, core.time.label(r.at, "date") + ". " + r.how + (r.status === "on_its_way" ? ". On its way back to you" : ""))), el("p", { class: "line-sum" }, cash(r)));
      }))) : null,
      me.cards.length ? opened(me.cards.length > 1 ? "Saved cards" : "Saved card", el("ul", {}, me.cards.map(cardRow))) : null,
      opened("Your details", details()),
      el("div", { class: "words" }, word("Sign out", async function () { await core.account.out(); Cut.drop(); me = null; askEmail(); }),
        install ? word("Add this to your home screen", function () { install.prompt(); install = null; }) : null));
  }

  function cardRow(c) {
    const li = el("li", { class: "line" }, el("p", {}, Cut.cardName(c), el("small", {}, "Expires " + c.expMonth + "/" + c.expYear)));
    const remove = word("Remove", async function (event) {
      if (event.currentTarget.dataset.sure !== "yes") {          // the second press removes it
        event.currentTarget.dataset.sure = "yes";
        event.currentTarget.textContent = "Yes, remove it";
        return;
      }
      const answer = await core.account.forgetCard(c.id), old = li.querySelector(".problem");
      if (old) old.remove();
      if (answer.ok) return li.replaceChildren(el("p", { role: "status" }, "The card is removed."));
      remove.dataset.sure = "";
      remove.textContent = "Remove";
      li.append(Cut.problem(answer.error.message));
    }, { "aria-label": null });
    li.append(remove);
    return li;
  }

  function details() {
    const field = function (id, label, value, more) { return el("div", { class: "field" }, el("label", { for: "my-" + id }, label), el("input", Object.assign({ id: "my-" + id, name: id, value: value || "" }, more))); };
    const weeks = Math.round(Math.max(0, ...core.shop.services.map(function (s) { return s.againDays || 0; })) / 7), say = el("div", { role: "status" });
    const form = el("form", { class: "fields", novalidate: true },
      field("name", "Name", me.client.name, { autocomplete: "name" }), field("phone", "Phone (optional)", me.client.phone, { type: "tel", autocomplete: "tel", inputmode: "tel" }),
      el("p", { class: "aside" }, "Your email is " + me.client.email + ". Only the shop can change it."),
      weeks ? el("label", { class: "tick" }, el("input", { type: "checkbox", name: "remind", checked: me.client.marketingOk }), "Remind me when I'm due. We'll email you about " + weeks + " weeks after a cut.") : null,
      el("button", { type: "submit", class: "solid" }, "Save"), say);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const name = form.elements.name.value.trim();
      if (!name) { say.replaceChildren(Cut.problem("Please add your name.")); return form.elements.name.focus(); }
      const answer = await core.account.save(Object.assign({ name: name, phone: form.elements.phone.value.trim() || null }, weeks ? { marketingOk: form.elements.remind.checked } : {}));
      say.replaceChildren(answer.ok ? el("p", {}, "Saved.") : Cut.problem(answer.error.message));
    });
    return form;
  }

  // ------------------------------------------------------------ no signal

  /* What was saved here the last time: when, what and how long. Nothing that would need the shop. */
  function fromPhone(offline) {
    const kept = Cut.kept(link === "m" ? token : null);
    if (!kept) return false;
    if (!offline && link && link !== "m") return false;
    put(el("div", { class: "mine-next" }, el("article", { class: "coming" },
      el("h1", { class: "coming-title" }, "Your next cut", el("span", { class: "unseen" }, ", " + core.time.label(kept.start, "full"))),
      Cut.when({ start: kept.start, ref: String(kept.start) }),
      Cut.facts({ start: kept.start, lines: [{ name: kept.what }], quote: { minutes: kept.minutes } }),
      offline ? el("p", { class: "ask" }, "No signal. Saved " + core.time.label(kept.at, "weekday") + ", " + core.time.label(kept.at, "time") + ".") : null)));
    return true;
  }

  function noSignal(message) {
    if (fromPhone(true)) return;
    put(el("h1", { class: "mine-title" }, "Your cuts"), el("p", { class: "ask" }, message || "No signal. Open this page again when you have one."),
      word("Try again", function () { load(); }));
  }

  // ------------------------------------------------------------ start

  const read = function (seen, itsToken) { return { b: seen.booking, can: seen.can || {}, outcome: seen.cancelOutcome, token: itsToken }; };
  const NO_LINK = "This link doesn't work any more. Ask for a new one with your email.";

  async function load(words) {
    if (navigator.onLine === false) return noSignal();
    if (link === "p") return core.parts.paylink(only(), { appearance: Cut.cardLook, level: 1 });
    if (link === "w") return waitPage();
    if (link === "m") {
      const seen = await core.manage.get(token);
      if (!seen.ok) return seen.error.code === "server" ? noSignal(seen.error.message) : askEmail(NO_LINK);
      visits = [read(seen, token)];
    } else {
      if (!core.account.signedIn()) {
        // Booked on this phone: here it is, without an email.
        const mine = await Promise.all(Cut.visits().map(async function (one) {
          const seen = await core.manage.get(one.token), stands = seen.ok && ["confirmed", "arrived"].includes(seen.booking.status);
          if (stands) Cut.keep(seen.booking, one.token); else if (seen.ok || seen.error.code !== "server") Cut.drop(one.token);
          return stands ? read(seen, one.token) : null;
        }));
        visits = mine.filter(Boolean);
        if (!visits.length) return askEmail("", words);
        page.classList.toggle("by-link", visits.length === 1);
        return draw(words);
      }
      page.classList.remove("by-link");
      const answer = await core.account.me();
      if (!answer.ok) return answer.error.code === "sign_in" ? askEmail("You were signed out because it has been a while.") : noSignal(answer.error.message);
      me = answer;
      visits = (await Promise.all(me.upcoming.map(async function (b) {
        const seen = await core.manage.get(b.token);
        return seen.ok ? read(seen, b.token) : { b: b, can: {}, outcome: null, token: b.token };
      })));
    }
    const ahead = visits.find(function (v) { return ["confirmed", "arrived"].includes(v.b.status) && v.b.end > core.time.now(); });
    if (ahead) Cut.keep(ahead.b, ahead.token); else if (link === "m") Cut.drop(token);
    draw(words);
    if (words) toTop();
  }

  function toTop() { scrollTo({ top: 0 }); page.querySelector("h1").focus({ preventScroll: true }); }

  const only = function () { const host = el("div", { class: "mine-part" }); put(host); return host; };

  /* The place on the list, and the free times when there are any. A time opens the booking right here. */
  function waitPage() {
    const host = only(), panel = el("div", { "data-panel": "wait" });
    page.append(panel);
    core.parts.wait(host, { level: 1, onPick: function (slot, wait) {
      trail.go({ open: { kind: "wait", id: "wait", choice: Cut.fresh(wait.lines[0].id, { step: "who", start: slot.start, resourceId: slot.resourceId }) } });
    } });
    if (view.open) openPanel(view.open);
  }

  async function start() {
    if (navigator.onLine === false) return noSignal();
    fromPhone(false);
    const back = await Cut.fromBank;
    if (mark === "in") {
      const opened = await core.account.open(token);
      if (!opened.ok && !core.account.signedIn()) return askEmail("That sign-in link was used already or is too old. Ask for a new one.");
    }
    await load(back ? back.ok ? "Your bank approved it." : back.error.message : "");
  }

  addEventListener("hashchange", function () { if (/#(m|in|p|w)=/.test(location.hash)) location.reload(); });
  addEventListener("online", function () { load(); });
  addEventListener("offline", function () { if (!view.open) noSignal(); });
  // Changed in another tab, or by the shop: read it again, unless something is open.
  core.on("booking", function (event) { if (event.elsewhere && !view.open && (me || link === "m")) load(); });
  addEventListener("beforeinstallprompt", function (event) { event.preventDefault(); install = event; });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () { /* the page works without it */ });
  start();
})();
