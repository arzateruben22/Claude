/* Your visits: the next one, the ones before it, and everything that can be done about them. It opens from every link the
   shop sends:

     #m=   one visit             #in=  sign in
     #p=   something to pay      #w=   a place on the waiting list
     and without a link for whoever is signed in on this device, or wants to be

   It works like the first page: a sentence, answers in the customer's words, and the olive block that opens on the one that
   was pressed. A row is drawn by row(), and what its block says is in "more" below. */
(function () {
  "use strict";

  const Studio = window.Studio, core = Studio.core, el = Studio.el, word = Studio.word, problem = Studio.problem;
  const main = document.querySelector("[data-page]");

  /* Which link this is. The history entry remembers it, so a reload opens the same thing and a new visit does not.
     "All your visits" goes to account.html?all: a link to the very address one is on is a reload to the browser. */
  const mark = (/^#(m|in|p|w)=/.exec(location.hash) || [])[1];
  if (mark && mark !== "in") history.replaceState(Object.assign({}, history.state, { link: mark }), "");
  const link = mark || (history.state || {}).link || "";
  const token = link ? core.token(link) : null;

  let me = null, visits = [], waiting = null;      // visits: [{ b, token, can, outcome, at }], the ones ahead or the one of the link
  let stale = false, news = "", spoken = false, turn = 0, card = null;       // spoken: the news is new. card: { ref, place, part }, the step that is open for another card

  const visitOf = function (view) { return visits.find(function (v) { return v.b.ref === view.key.split(" ")[1]; }); };
  const pastOf = function (view) { return (me ? me.past : visits.map(function (v) { return v.b; })).find(function (b) { return (b.id || b.ref) === view.key; }); };
  const head = function (text, big) { return el("h3", { class: big ? "ask" : "say", tabindex: -1, "data-head": true, "data-key": "head" }, text); };
  const shut = function (text) { return el("div", { class: "foot-words" }, word(text || "Close", "shut", function () { page.close(); })); };

  const LABELS = { move: "I need another time", cancel: "I can't make it", card: "Use another card", receipts: "My receipts", cards: "My saved card", details: "My name and phone" };

  const page = Studio.page({
    title: function (view) { return LABELS[view.key.split(" ")[0]] || null; },
    facts: function () { return null; },
    intro: function (view) { return view.at === "past" ? before(pastOf(view)) : []; },
    visit: function (view) {
      const v = visitOf(view);
      return !v || view.step === "card" || view.step === "cancel" ? null : {
        token: v.token, start: v.b.start, resourceId: v.b.resourceId, lines: v.b.lines.map(function (l) { return { id: l.id, qty: l.qty }; }),
        moved: function () { leave(core.mode === "demo" ? "Moved, in this preview only. Nothing is sent." : "Moved. We'll email you the new time."); }
      };
    },
    steps: { cancel: cancelling, card: anotherCard, receipts: receipts, cards: cards, details: details },
    holds: function (view) { return view.step === "card" && !!card && card.ref === view.key && card.place.isConnected; },
    meet: function (view) { if (card && !(view && view.step === "card" && view.key === card.ref)) { if (card.part) card.part.destroy(); card = null; } },
    closed: function () { if (stale) load(); }
  });

  /* Puts away what is open and reads everything again: something was booked, moved or cancelled. */
  function leave(words) { news = words; spoken = true; stale = true; if (page.view()) page.close(); else load(); }

  // ------------------------------------------------------------ drawing the page

  const put = function (...parts) { main.replaceChildren(...parts.flat(Infinity).filter(Boolean)); };
  const question = function (words, ...kids) { return el("section", { class: "question" }, el("h1", { tabindex: -1, "data-moves": "h1" }, words), kids); };
  const lead = function (...kids) { return el("div", { class: "lead", "data-moves": "lead" }, kids); };
  const rows = function (list) { return list.length ? el("ul", { class: "rows answers" }, list) : null; };

  function row(view, label, fact) {
    const name = view.at + " " + view.key;
    return el("li", { "data-row": name, "data-moves": name },
      el("button", { type: "button", class: "row-go", "aria-expanded": "false", onclick: function (event) { news = ""; page.toggle(event, view); } }, el("span", { class: "row-words", "data-words": true }, label)),
      el("p", { class: "row-fact" }, fact));
  }

  /* What just happened. It stays until something else is pressed. */
  function newsLine() { return news ? el("p", { class: "news", role: "status" }, news) : null; }

  function headline(b, on, i) {
    const when = Studio.at(b.start), first = when.replace(/^./, function (c) { return c.toUpperCase(); });
    if (on) return b.status === "arrived" ? "You're checked in." : i ? "And for " + when + "." : "We have you down for " + when + ".";
    return { pending: "This one isn't booked yet.", expired: "This booking was not finished.", cancelled: first + " is cancelled.", no_show: "You missed " + when + "." }[b.status] || "Your visit, " + when + ".";
  }

  const isOn = function (b) { return ["confirmed", "arrived"].includes(b.status) && b.end > core.time.now(); };

  /* One visit. A coming one has its answers under it, one that is over has the way to book it again. */
  function visit(v, i) {
    const b = v.b, on = isOn(b), id = b.lines[0].id, s = Studio.service(id), sentences = (b.quote.policy || {}).sentences || {};
    const open = function (kind, step) { return { at: "visit", key: kind + " " + b.ref, id: id, step: step }; };
    const answers = on ? [
      v.can.move ? row(open("move", "when"), LABELS.move, "Now it is " + Studio.inFull(b.start) + ".") : null,
      v.can.cancel ? row(open("cancel", "cancel"), LABELS.cancel, v.outcome && v.outcome.sentence) : null,
      v.can.card ? row(open("card", "card"), LABELS.card, "For this visit only.") : null
    ].filter(Boolean) : !me && s && b.status !== "pending" ? [row({ at: "past", key: b.ref, id: id, step: "when" }, "The same again", Studio.line(s))] : [];
    const facts = lead(
      i ? null : newsLine(),
      el("p", { class: "lead-what" }, Studio.names(b), ", " + (b.quote.totalCents ? core.money(b.quote.totalCents) : "Free") + ", " + Studio.long(b.quote.minutes)),
      on ? el("p", {}, Studio.inFull(b.start) + ". ", Studio.owed(b)) : null,
      b.status === "pending" ? el("p", {}, "The payment step is not finished, so the time is only kept for a few minutes.") : null,
      on ? el("p", { class: "lead-words" },
        el("a", { class: "word", href: core.ics(b), download: "upscale-" + b.ref + ".ics" }, "Add to calendar"),
        core.shop.mapsUrl ? el("a", { class: "word", href: core.shop.mapsUrl, rel: "noopener" }, "Directions") : null) : null);
    const after = el("div", { class: "after", "data-moves": "after " + b.ref },
      on && !answers.length ? el("p", {}, "This can't be changed online any more. Please ask the shop.") : null,
      on && sentences.cancel ? el("p", {}, sentences.cancel) : null, on && sentences.cancel ? Studio.sampleTerms() : null,
      me ? null : el("p", {}, on ? "Looking for an older visit? " : "", el("a", { class: "word", href: on ? "account.html?all" : "index.html" }, on ? "All your visits" : "What are you coming in for?")));
    if (!i) return question(headline(b, on, 0), facts, rows(answers), after);
    return el("section", { class: "question" }, el("h2", { "data-moves": "h " + b.ref }, headline(b, on, i)), facts, rows(answers), after);
  }

  function draw() {
    const last = me && me.past.find(function (b) { return b.status === "done" && Studio.service(b.lines[0].id); }), s = last && Studio.service(last.lines[0].id);
    put(
      visits.length ? visits.map(visit) : question("Nothing is booked.", lead(newsLine(), el("p", {}, s ? "The last one was " + core.time.label(last.start, "date") + "." : "The first page asks what you are coming in for.")),
        rows(s ? [row({ at: "past", key: "again", id: s.id, step: "when" }, "The same again", Studio.line(s))] : []),
        el("p", { class: "after", "data-moves": "after" }, el("a", { class: "word", href: "index.html" }, "What are you coming in for?"))),
      me && me.past.length ? el("section", { class: "prices past" }, el("h2", { "data-moves": "past-h" }, "Your cuts"), el("ul", { class: "rows price-list" }, me.past.map(pastRow))) : null,
      me ? el("section", { class: "mine", "aria-label": "Your account" }, rows([
        me.receipts.length ? row({ at: "mine", key: "receipts", id: "-", step: "receipts" }, LABELS.receipts, me.receipts.length === 1 ? "One payment" : me.receipts.length + " payments") : null,
        me.cards.length ? row({ at: "mine", key: "cards", id: "-", step: "cards" }, me.cards.length > 1 ? "My saved cards" : LABELS.cards, me.cards.map(Studio.cardName).join(", ")) : null,
        row({ at: "mine", key: "details", id: "-", step: "details" }, LABELS.details, [me.client.name, me.client.phone].filter(Boolean).join(", "))
      ].filter(Boolean)), el("p", { class: "after", "data-moves": "out" }, "Signed in as " + me.client.email + ". ", word("Sign out", "out", async function () { await core.account.out(); me = null; askEmail(); }))) : null);
  }

  const OVER = { no_show: "Missed", cancelled: "Cancelled" };

  function pastRow(b) {
    const s = Studio.service(b.lines[0].id), inside = [el("span", { class: "row-words", "data-words": true }, Studio.names(b)),
      el("span", { class: "row-facts" }, el("span", { class: "row-price" }, core.money(b.quote.totalCents)), " ", el("span", { class: "row-time row-time--day" }, (OVER[b.status] ? OVER[b.status] + ", " : "") + core.time.label(b.start, "date")))];
    const note = b.visit && b.visit[0] ? b.visit[0].label + ": " + b.visit[0].value : "";
    if (!s) return el("li", { "data-moves": "past " + b.id }, el("div", { class: "row-go" }, inside), el("p", { class: "row-in" }, note));
    return el("li", { "data-row": "past " + b.id, "data-moves": "past " + b.id },
      el("button", { type: "button", class: "row-go", "aria-expanded": "false", onclick: function (event) { news = ""; page.toggle(event, { at: "past", key: b.id, id: s.id, step: "when" }); } }, inside),
      el("p", { class: "row-in" }, note));
  }

  // ------------------------------------------------------------ what the block says on this page

  /* A visit before: what the barber wrote down for this client, the photos, and whether the price is another one now. */
  function before(b) {
    if (!b) return [];
    const s = Studio.service(b.lines[0].id), was = b.lines[0].totalCents, photos = (b.photos || []).filter(function (p) { return p.url; });
    return [
      (b.visit || []).map(function (note) { return el("p", { class: "say" }, el("b", {}, note.label + ": "), note.value); }),
      photos.length ? el("ul", { class: "strip strip--mine" }, photos.map(function (p) { return el("li", {}, el("div", { class: "shot" }, el("img", { src: p.url, alt: p.caption || "Your cut on " + core.time.label(b.start, "date"), width: p.width, height: p.height }))); })) : null,
      was !== s.priceCents ? el("p", { class: "say" }, "It was " + core.money(was) + " that time. Now it is " + Studio.price(s) + ".") : null
    ].flat().filter(Boolean);
  }

  /* What it means in money, worked out by the shop at this moment. It is on the page before the button is. */
  function cancelling(view) {
    const v = visitOf(view), said = el("div", { "aria-live": "assertive" });
    if (core.time.now() - v.at > 20000) {
      core.manage.get(v.token).then(function (seen) {
        if (seen.ok) Object.assign(v, read(seen, v.token)); else v.at = core.time.now();
        if (seen.ok && !v.can.cancel) return leave("");
        if (page.view() && page.view().step === "cancel") page.redraw();
      });
      return [el("p", { class: "say wait", "data-head": true, role: "status" }, "One moment")];
    }
    const yes = el("button", { type: "button", class: "main", "data-key": "yes", onclick: async function () {
      if (yes.disabled) return;
      yes.disabled = true;
      const answer = await core.manage.cancel(v.token);
      yes.disabled = false;
      if (!answer.ok) return said.replaceChildren(problem(answer.error.message));
      Studio.settled();
      leave((me ? Studio.inFull(v.b.start) + " is cancelled. " : "") + ((answer.outcome || {}).sentence || ""));
    } }, "Cancel it");
    return [head((v.outcome || {}).sentence || "This visit can be cancelled.", true), Studio.sampleTerms(),
      el("div", { class: "pair" }, yes, el("button", { type: "button", class: "other", "data-key": "no", onclick: function () { page.close(); } }, "Keep it")), said];
  }

  function anotherCard(view) {
    const v = visitOf(view), place = el("div", { class: "paying paying--card" }, el("p", { class: "say wait", role: "status" }, "One moment")), mine = card = { ref: view.key, place: place, part: null };
    core.manage.card(v.token).then(function (answer) {
      if (card !== mine) return;
      if (!answer.ok) return place.replaceChildren(problem(answer.error.message));
      mine.part = core.parts.pay(place, answer.payment, { what: "card", focus: false, level: 4, appearance: Studio.cardLook, text: Studio.cardWords });
      mine.part.promise.then(function (result) {
        if (!result || card !== mine) return;
        if (result.ok) return leave(core.mode === "demo" ? "Done, in this preview only. No card was asked for or saved." : "Your new card is saved for this visit.");
        place.after(problem(result.error.message));
      });
    });
    return [head("Which card should we keep for " + Studio.at(v.b.start) + "?", true), place, shut()];
  }

  function receipts() {
    return [head("What you have paid here", true), el("ul", { class: "lines" }, me.receipts.map(function (r) {
      return el("li", {}, el("p", {}, r.what, el("small", {}, core.time.label(r.at, "date") + ". " + r.how + (r.status === "on_its_way" ? ". On its way back to you" : ""))),
        el("p", { class: "lines-sum" }, (r.type === "refund" ? "\u2212" : "") + core.moneyExact(r.cents)));
    })), shut()];
  }

  function cards() {
    return [head("Kept for your next visit", true), el("ul", { class: "lines" }, me.cards.map(function (c) {
      const li = el("li", {}, el("p", {}, Studio.cardName(c), el("small", {}, "Expires " + c.expMonth + "/" + c.expYear + (core.mode === "demo" ? ". A sample card" : ""))));
      let sure = false;
      const button = word("Remove", "remove " + c.id, async function () {                // the second press removes it
        if (!sure) { sure = true; button.textContent = "Yes, remove it"; return; }
        const answer = await core.account.forgetCard(c.id), old = li.querySelector(".problem");
        if (old) old.remove();
        if (answer.ok) { stale = true; return li.replaceChildren(el("p", { role: "status" }, "The card is removed.")); }
        sure = false;
        button.textContent = "Remove";
        li.append(problem(answer.error.message));
      });
      li.append(button);
      return li;
    })), shut()];
  }

  function details() {
    const field = function (id, label, value, set) { return el("div", { class: "field" }, el("label", { for: "my-" + id }, label), el("input", Object.assign({ type: "text", id: "my-" + id, name: id, value: value || "", "data-key": "my-" + id }, set))); };
    const said = el("div", { "aria-live": "polite" }), button = el("button", { type: "submit", class: "main" }, "Save");
    const form = el("form", { class: "fields", novalidate: true },
      field("name", "Name", me.client.name, { autocomplete: "name", autocapitalize: "words", enterkeyhint: "next" }),
      field("phone", "Phone (optional)", me.client.phone, { type: "tel", autocomplete: "tel", inputmode: "tel", enterkeyhint: "done" }),
      el("p", { class: "aside" }, "Your email is " + me.client.email + ". Only the shop can change it."), button, said);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const name = form.elements.name, old = form.querySelector(".field .problem");
      if (old) old.remove();
      if (!name.value.trim()) return Studio.mark(name, "Please add your name.").focus();
      if (button.disabled) return;
      button.disabled = true;
      const answer = await core.account.save({ name: name.value.trim(), phone: form.elements.phone.value.trim() || null });
      button.disabled = false;
      stale = stale || answer.ok;
      said.replaceChildren(answer.ok ? el("p", { class: "say" }, "Saved.") : problem(answer.error.message));
    });
    return [head("How the shop reaches you", true), form, shut()];
  }

  // ------------------------------------------------------------ not signed in

  function askEmail(message) {
    const said = el("div", { "aria-live": "polite" });
    const field = el("input", { id: "email", name: "email", type: "email", autocomplete: "email", inputmode: "email", enterkeyhint: "send", value: (core.recall("me") || {}).email });
    const button = el("button", { type: "submit", class: "main" }, "Send me the link");
    const form = el("form", { class: "fields sign-in", novalidate: true }, message ? problem(message) : null,
      el("div", { class: "field" }, el("label", { for: "email" }, "Your email"), field), button, said,
      core.mode === "demo" ? el("p", { class: "aside" }, "Preview. To look around, ", word("use a sample client", "sample", function () { field.value = "sample.client.3@example.com"; field.focus(); }), ".") : null);
    field.addEventListener("input", function () { const old = field.parentNode.querySelector(".problem"); if (old) { old.remove(); field.removeAttribute("aria-invalid"); } });
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (button.disabled) return;
      if (!/^\S+@\S+\.\S+$/.test(field.value.trim())) return Studio.mark(field, field.value.trim() ? "That email doesn't look complete." : "Please add your email.").focus();
      button.disabled = true;
      button.textContent = "One moment";
      said.replaceChildren();
      const answer = await core.account.link(field.value.trim());
      button.disabled = false;
      button.textContent = "Send me the link";
      if (!answer.ok) return said.replaceChildren(problem(answer.error.message));
      said.replaceChildren(el("p", { class: "say" }, "If that email has booked here, a link is on its way. It works once, for 15 minutes."));
      if (core.mode !== "demo") return;
      said.append(answer.demoLink ? el("p", { class: "say" }, "In the real one it comes by email. ", el("a", { class: "word", href: answer.demoLink }, "Open it here"))
        : el("p", { class: "say" }, "This is a preview, and nobody with that email has booked here, so there is no link to open."));
    });
    put(question("Which email did you book with?", el("p", { class: "lead" }, "We send you a link. It opens your next visit, the ones before it, and your receipts."), form,
      el("p", { class: "after" }, "First time here? ", el("a", { class: "word", href: "index.html" }, "What are you coming in for?"))));
  }

  // ------------------------------------------------------------ the waiting list

  function drawWait() {
    const w = waiting.wait, s = Studio.service(w.lines[0].id), over = w.status === "gone" || w.status === "booked";
    const day = w.until ? "until " + Studio.dayName(w.until) : "on " + Studio.dayName(w.date);
    const free = over || !s ? [] : waiting.slots, out = el("div", { "aria-live": "assertive" });
    put(question(w.status === "booked" ? "You have your time." : over ? "You're off the list." : free.length ? "A time has opened." : "You're on the list.",
      lead(newsLine(), s ? el("p", { class: "lead-what" }, Studio.line(s)) : null,
        over ? null : el("p", {}, free.length ? "It goes to whoever books it first." : "Nothing is free " + day + " yet. We'll email you if a time opens.")),
      rows(free.slice(0, 6).map(function (slot) {
        return row({ at: "wait", key: String(slot.start), id: s.id, step: "who", start: slot.start, resourceId: slot.resourceId }, Studio.at(slot.start).replace(/^./, function (c) { return c.toUpperCase(); }), Studio.inFull(slot.start));
      })),
      el("p", { class: "after", "data-moves": "after" }, over ? el("a", { class: "word", href: "index.html" }, "What are you coming in for?") : word("Take me off the list", "off", async function () {
        const answer = await core.wait.leave(token);
        if (!answer.ok) return out.replaceChildren(problem(answer.error.message));
        waiting.wait.status = "gone";
        drawWait();
        main.querySelector("h1").focus({ preventScroll: true });
      })), out));
  }

  // ------------------------------------------------------------ start

  const read = function (seen, itsToken) { return { b: seen.booking, can: seen.can || {}, outcome: seen.cancelOutcome, token: itsToken, at: core.time.now() }; };
  const NO_LINK = "This link doesn't work any more. Ask for a new one with your email.";

  function noSignal(message) {
    put(question("Your visits", el("p", { class: "lead" }, navigator.onLine === false ? "No signal. Try again when you have one." : message),
      el("p", { class: "after" }, word("Try again", "retry", function () { load(); }))));
  }

  /* After a reload what was open is open again. Once: later the page knows. */
  let begun = false;
  function begin() { if (!begun) { begun = true; page.start(); } }

  async function load() {
    const mine = turn += 1;                           // an answer that comes in after a newer question is left alone
    stale = false;
    if (link === "p") {
      const host = el("div", { class: "block" });
      put(el("section", { class: "lone" }, host));
      return core.parts.paylink(host, { appearance: Studio.cardLook, text: Studio.cardWords, inner: { pay: { text: Studio.cardWords } }, level: 1 });
    }
    if (link === "w") {
      const answer = await core.wait.get(token);
      if (mine !== turn) return;
      if (!answer.ok) return answer.error.code === "server" ? noSignal(answer.error.message) : askEmail(NO_LINK);
      waiting = answer;
      if (page.view()) return;
      drawWait();
      return begin();
    }
    if (link === "m") {
      const seen = await core.manage.get(token);
      if (mine !== turn) return;
      if (!seen.ok) return seen.error.code === "server" ? noSignal(seen.error.message) : askEmail(NO_LINK);
      visits = [read(seen, token)];
    } else {
      if (!core.account.signedIn()) return askEmail();
      const answer = await core.account.me();
      if (mine !== turn) return;
      if (!answer.ok) return answer.error.code === "sign_in" ? askEmail("You were signed out because it has been a while.") : noSignal(answer.error.message);
      me = answer;
      const found = await Promise.all(me.upcoming.map(async function (b) {
        const seen = await core.manage.get(b.token);
        return seen.ok ? read(seen, b.token) : { b: b, can: {}, outcome: null, token: b.token, at: 0 };
      }));
      if (mine !== turn) return;
      visits = found;
    }
    if (page.view()) { stale = true; return; }        // opened while this was asked
    draw();
    begin();
    if (spoken) { spoken = false; scrollTo({ top: 0 }); main.querySelector("h1").focus({ preventScroll: true }); }
  }

  async function start() {
    if (!link && !core.account.signedIn()) return askEmail();
    main.classList.add("is-waiting");
    const back = await Studio.fromBank;
    if (back) { news = back.ok ? "Your bank approved it." : back.error.message; spoken = true; }
    if (mark === "in") {
      const opened = await core.account.open(token);
      if (!opened.ok) { main.classList.remove("is-waiting"); return askEmail("That sign-in link was used already or is too old. Ask for a new one."); }
    }
    await load();
    main.classList.remove("is-waiting");
  }

  addEventListener("hashchange", function () { if (/#(m|in|p|w)=/.test(location.hash)) location.reload(); });
  // Changed in another tab, by the shop, or by a booking made in the block: read again once nothing is open.
  core.on("booking", function () { if (!me && link !== "m" && link !== "w") return; stale = true; if (!page.view()) load(); });
  start();
})();
