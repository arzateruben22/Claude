/* The page behind every link in the shop's emails: one booking, a waiting list place, a payment, a sign-in link, and,
   once signed in, everything one person has here.

   What is shown follows from history.state alone: { mark, token, open }. mark: "m" a booking, "w" a waiting list place,
   "p" a payment, none: the client's own page. open: the part of it that is unfolded. So Back folds it up again. */
(function () {
  "use strict";
  const { make, put, show, link, timeInto, wall } = window.Rounds;
  const { dowOf, long, NAMES } = window.Rounds.days;
  const byId = (id) => document.getElementById(id);
  const core = window.Core.init(window.SHOP);
  const MINUTE = 60000, SHUT = "is-busy";
  const place = byId("place");
  const isDemo = core.mode === "demo";
  const money = core.money, clock = (ms) => core.time.label(ms, "time").replace(" ", "\u00a0");
  const session = () => core.shop.services[0];
  let now = null;                  // the booking on the page, as core.manage.get answered
  let me = null;                   // the signed-in client, as core.account.me answered
  let part = null;                 // a piece of core.parts that is on the page
  let news = "";                   // what has just been done, said at the top until the next step
  let isDone = false;              // the step back that follows is ours, and what was done is still to be read
  let turn = 0;                    // of drawing the page: an answer for an earlier one is dropped

  /* ---------- small pieces ---------- */

  function p(text, name) { return make("p", name || "", text); }
  function dateOf(ms) { return core.time.parts(ms).date; }
  function dayWord(ms) {
    const date = dateOf(ms), today = core.time.today();
    return date === today ? "today" : date === core.time.addDays(today, 1) ? "tomorrow" : "on " + NAMES[dowOf(date)] + ", " + long(date);
  }
  function many(count) { return count + (count === 1 ? " place" : " places"); }
  function placesOf(booking) { return booking.lines.reduce((sum, line) => sum + (line.qty || 1), 0); }
  function hasRobes(booking) { return booking.lines.some((line) => (line.options || []).length > 0); }
  function placesWords(booking) { const n = placesOf(booking); return many(n) + (!hasRobes(booking) ? "" : n === 1 ? " and a robe" : " with robes"); }
  function title(text) { const node = make("h1", "", text); node.tabIndex = -1; return node; }
  function button(text, name, press) { const node = make("button", name, text); node.type = "button"; node.addEventListener("click", press); return node; }
  function preview() { return isDemo ? p(core.previewLine(), "preview") : ""; }

  /* One press at a time. Gives back the answer, and says what went wrong on a line next to the button. */
  async function press(node, line, work) {
    if (node.classList.contains(SHUT)) return null;
    const words = node.textContent;
    show(line, "");
    node.classList.add(SHUT);
    node.setAttribute("aria-disabled", "true");
    put(node, "One moment");
    let answer;
    try { answer = await work(); } finally {
      node.classList.remove(SHUT);
      node.removeAttribute("aria-disabled");
      put(node, words);
    }
    if (!answer.ok) show(line, answer.error.code === "offline" ? "You're offline. This needs a connection." : answer.error.message);
    return answer;
  }
  function wrongLine() { const line = p("", "wrong"); line.hidden = true; line.setAttribute("role", "alert"); return line; }

  /* ---------- which page ---------- */

  const MARKS = ["m", "w", "p", "in"];

  /* The core takes the token out of the address. It goes on in this entry of the history, which only this tab can read. */
  function readAddress() {
    const found = /^#(?:.*&)?(p|m|w|in)=/.exec(location.hash);
    if (!found || !MARKS.includes(found[1])) return false;
    const open = (/[#&]do=(move|add|cancel|rules)\b/.exec(location.hash) || [])[1] || null;
    const mark = found[1], written = location.hash.split(mark + "=")[1].split("&")[0];
    // A link that was cut off must not open the booking looked at before it.
    const token = core.token(mark) === decodeURIComponent(written) ? core.token(mark) : null;
    history.replaceState({ mark, token }, "", location.pathname + location.search);
    if (open) history.pushState({ mark, token, open, isOver: true }, "");
    return true;
  }

  async function start() {
    if (!isDemo) document.querySelector("a[href='owner.html']").remove();
    readAddress();
    const back = await core.pay.resume();
    if (back) news = back.ok ? "Paid. Thank you." : (back.error || {}).message || "";
    await core.ready();
    if (window.RoundsSample) await window.RoundsSample.fill(core).catch(() => {});
    draw(true);
    window.addEventListener("popstate", () => { if (!isDone) news = ""; isDone = false; draw(readAddress()); });
    window.addEventListener("hashchange", () => { if (readAddress()) draw(true); });
    // The waiting list place and the pay link look after themselves.
    core.on("booking", () => { if ((!at().mark || at().mark === "m") && !at().open && !part && !place.querySelector("." + SHUT)) draw(); });
    core.on("account", () => { if (!at().mark && !!me !== core.account.signedIn()) draw(); });
    const offline = byId("offline");
    const watch = () => { offline.hidden = navigator.onLine; };
    window.addEventListener("online", watch);
    window.addEventListener("offline", watch);
    watch();
  }

  function at() { return history.state || {}; }

  /* isNew: another page than before, so it starts at its top. */
  async function draw(isNew) {
    const mine = turn += 1, state = at();
    if (part) part.destroy();
    part = null;
    byId("to-mine").hidden = !core.account.signedIn() || !state.mark;
    const drawn = state.mark && state.mark !== "in" && !state.token ? noLink({ code: "not_found" }) : state.mark === "m" ? await bookingPage(state) : state.mark === "w" ? waitPage(state) : state.mark === "p" ? payPage(state)
      : state.mark === "in" ? await openLink(state) : await clientPage();
    if (mine !== turn || !drawn) return;
    if (drawn !== true) place.replaceChildren(...drawn);
    if (news) put(byId("say"), news);
    const opened = place.querySelector(".unfolded");
    if (opened && !isNew) opened.scrollIntoView({ block: "nearest" });
    else if (opened) opened.parentNode.scrollIntoView();
    const head = place.querySelector("h1");
    if (isNew && !opened && head) { head.focus({ preventScroll: true }); if (scrollY > 0) window.scrollTo(0, 0); }
  }

  function unfold(what) {
    if (place.querySelector("." + SHUT)) return;
    const state = at();
    if (state.open === what) return fold();
    news = "";
    if (state.open) { history.replaceState(Object.assign({}, state, { open: what }), ""); return draw(); }
    history.pushState(Object.assign({}, state, { open: what, isOver: true }), "");
    draw();
  }
  function fold() { if (at().isOver) history.back(); else { history.replaceState(Object.assign({}, at(), { open: null }), ""); draw(); } }
  /* Something was done: the unfolded part is gone, and Back must not open it again. */
  function done(words) {
    news = words;
    if (!at().isOver) { history.replaceState(Object.assign({}, at(), { open: null }), ""); return draw(true); }
    isDone = true;
    window.addEventListener("popstate", () => window.scrollTo(0, 0), { once: true });
    history.back();
  }

  /* A line with something to do. What it unfolds comes right under it. */
  function line(what, words, content) {
    const item = make("li"), isOpen = at().open === what, hit = button(words, "", () => unfold(what));
    hit.setAttribute("aria-expanded", isOpen);
    item.append(hit);
    if (isOpen) { const box = make("div", "unfolded"); box.append(...content()); item.append(box); }
    return item;
  }
  function away(words, href, isNewTab) {
    const item = make("li"), node = link(words, href);
    if (isNewTab) { node.target = "_blank"; node.rel = "noopener"; }
    item.append(node);
    return item;
  }

  /* ---------- one booking ---------- */

  async function bookingPage(state) {
    const answer = await core.manage.get(state.token);
    if (!answer.ok) return noLink(answer.error);
    now = answer;
    const one = answer.booking, date = dateOf(one.start), can = answer.can, isComing = one.status === "confirmed" && one.end > core.time.now();
    const sheet = make("article", "sheet"), doors = make("div", "wall"), text = make("div", "about");
    doors.setAttribute("aria-hidden", "true");
    wall.build(doors, session().capacity);
    wall.paint(doors, 0, isComing ? placesOf(one) : 0, true);
    const head = title((date === core.time.today() ? "Today" : NAMES[dowOf(date)]) + " " + clock(one.start));
    text.append(head);
    if (news) text.append(p(news, "news"));
    text.append(p(long(date) + ", " + placesWords(one) + "."));
    if (!isComing) {
      text.append(p(stateWords(one)), link("See sessions", "index.html", "book as-link"), preview());
      sheet.append(doors, text);
      return [sheet];
    }
    text.append(p("Arrive by " + clock(one.start - core.shop.arriveMinutes * MINUTE) + ". Doors close at " + clock(one.start + core.shop.doorsCloseMinutes * MINUTE) + "."));
    text.append(p(paidWords(one), "paid"), p(freeWords(answer), "free"));
    const list = make("ul", "next"), rules = (answer.forms || []).find((form) => !form.done);
    if (rules) list.append(line("rules", "Sign two house rules", rulesPanel));
    if (can.move) list.append(line("move", "Move to another session", movePanel));
    if (can.change && mayAdd(one)) list.append(line("add", "Add a place", addPanel));
    if (can.cancel) list.append(line("cancel", "Cancel this booking", cancelPanel));
    const file = away("Add to calendar", core.ics(one));
    file.firstChild.download = "rounds-" + one.ref + ".ics";
    list.append(file, away("Get directions", core.shop.mapsUrl, true));
    if (!can.move || !can.cancel) list.append(away("Call " + core.shop.phoneLabel, "tel:" + core.shop.phone));
    text.append(list, preview());
    sheet.append(doors, text);
    return [sheet];
  }

  function stateWords(one) {
    if (one.status === "cancelled") return "This booking is canceled.";
    if (one.status === "pending") return "This booking isn't paid yet, so the places are only held for a few minutes.";
    if (one.status === "expired") return "This booking was never paid, so the places went back on the board.";
    return "This session is over.";
  }

  function paidWords(one) {
    const used = one.quote.creditUsed, card = one.paid ? money(one.paid) + " paid by card" : "";
    const credit = !used ? "" : used.source === "plan" ? "Covered by your Monthly" : "Paid with " + used.count + (used.count === 1 ? " session" : " sessions") + " from your five";
    return [credit, card].filter(Boolean).join(", ") + (one.due ? ". " + money(one.due) + " to pay at the desk." : ".");
  }

  function freeWords(answer) {
    const by = answer.booking.quote.policy.cancelBy, one = answer.booking;
    if (by > core.time.now()) return "Free to cancel " + (answer.can.move ? "or move " : "") + "until " + clock(by) + " " + dayWord(by) + ".";
    if (answer.cancelOutcome && answer.cancelOutcome.free) return "You've just booked, so you can still cancel free for a few minutes.";
    return "It's too late to cancel free. You can give your " + (placesOf(one) === 1 ? "place" : "places") + " to someone else.";
  }

  /* ----- move ----- */

  const move = { date: null, start: null, known: new Map() };

  function movePanel() {
    const one = now.booking, box = make("div", "move"), days = make("div", "tabs"), rows = make("div", "rows");
    const isCredit = one.quote.totalCents > 0 && one.quote.creditCents >= one.quote.totalCents;
    const price = one.lines[0].unitCents - (one.lines[0].options || []).reduce((sum, robe) => sum + robe.cents, 0), places = placesOf(one);
    const says = p("", "terms"), wrong = wrongLine(), go = button("", "book", send);
    const lines = one.lines.map((each) => ({ id: each.id, qty: each.qty, options: (each.options || []).map((robe) => robe.id) }));
    const today = core.time.today(), week = Array.from({ length: 7 }, (_, i) => core.time.addDays(today, i));
    move.date = week.includes(dateOf(one.start)) ? dateOf(one.start) : today;
    move.start = null;
    move.known.clear();
    days.setAttribute("role", "group");
    days.setAttribute("aria-label", "Day");
    for (const date of week) {
      const tab = button("", "tab", () => { if (go.classList.contains(SHUT)) return; move.date = date; move.start = null; show(wrong, ""); load(); });
      tab.dataset.date = date;
      tab.setAttribute("aria-label", NAMES[dowOf(date)] + ", " + long(date));
      tab.classList.toggle("is-shut", (core.shop.closed || []).includes(date));
      tab.append(date === today ? "Today" : NAMES[dowOf(date)].slice(0, 3), make("b", "", String(Number(date.slice(8)))));
      days.append(tab);
    }
    box.append(days, rows, says, wrong, go);
    load();
    return [box];

    async function load() {
      const date = move.date;
      paint();
      const answer = await core.slots({ lines, date, moving: at().token });
      if (answer.ok) move.known.set(date, answer.slots.filter((slot) => slot.start !== one.start));
      else if (!move.known.has(date)) return show(wrong, answer.error.message);
      if (date === move.date) paint();
    }

    function paint() {
      const known = move.known.get(move.date);
      for (const tab of days.children) { tab.setAttribute("aria-pressed", tab.dataset.date === move.date); }
      go.hidden = !move.start;
      if (move.start) put(go, "Move to " + NAMES[dowOf(move.date)] + " " + clock(move.start));
      if (!known) { rows.replaceChildren(p("Looking at the board.", "terms")); return; }
      const fits = known.filter((slot) => isCredit || slot.priceCents === price);
      rows.replaceChildren(...fits.map((slot) => {
        const row = make("div", "row"), hit = button("", "hit", () => { if (go.classList.contains(SHUT)) return; move.start = slot.start; show(wrong, ""); paint(); go.scrollIntoView({ block: "nearest" }); });
        const isPicked = move.start === slot.start, when = make("span", "when"), time = make("span", "time"), strip = make("span", "strip"), run = make("span", "run"), all = session().capacity;
        timeInto(time, core.time.label(slot.start, "time"));
        when.append(time, make("span", "kind", slot.kind + ", " + money(slot.priceCents)));
        run.style.setProperty("--t", all - slot.left);
        strip.append(run);
        if (isPicked) { const own = make("span", "mine"); own.style.setProperty("--from", slot.left - places); own.style.setProperty("--q", places); strip.append(own); }
        hit.append(when, make("span", "count", slot.left + " left"), strip);
        hit.setAttribute("aria-pressed", isPicked);
        row.classList.toggle("is-picked", isPicked);
        row.append(hit);
        return row;
      }));
      const isShut = !known.length && (core.shop.closed || []).includes(move.date);
      put(says, (isShut ? "We're closed on " + long(move.date) + ". " : !fits.length ? "Nothing here with " + many(places) + " left. Try another day. " : "")
        + (isCredit ? "" : "These are the " + money(price) + " sessions. For one with another price, cancel in time and book again."));
      if (move.start) put(says, "Nothing to pay. You can move a booking up to three times.");
    }

    async function send() {
      const slot = move.known.get(move.date).find((each) => each.start === move.start);
      const answer = await press(go, wrong, () => core.manage.move(at().token, { start: slot.start }));
      if (!answer) return;
      if (answer.ok) return done("Moved to " + NAMES[dowOf(dateOf(slot.start))] + " " + clock(slot.start) + ".");
      if (["slot_taken", "sold_out", "closed", "too_soon"].includes(answer.error.code)) {
        show(wrong, "The last places at " + clock(slot.start) + " have just gone. These still have room.");
        move.start = null;
        load();
      }
    }
  }

  /* ----- one more place ----- */

  /* A code or a credit belongs to the places it was used for, so another one is a new booking. */
  function mayAdd(one) { return !one.quote.creditUsed && !one.quote.discountCents && placesOf(one) < session().qty.max; }

  function addPanel() {
    const one = now.booking, robe = hasRobes(one), wrong = wrongLine(), each = one.lines[0].unitCents;
    const go = button("Add a place, " + money(each), "book", async () => {
      const lines = one.lines.map((all, i) => ({ id: all.id, qty: all.qty + (i ? 0 : 1), options: (all.options || []).map((o) => o.id) }));
      const answer = await press(go, wrong, () => core.manage.change(at().token, { lines }));
      if (answer && answer.ok) done("Added. You have " + many(placesOf(one) + 1) + " now.");
      else if (answer && ["slot_taken", "sold_out"].includes(answer.error.code)) show(wrong, "There is no place left in this session. You can move to one with more room.");
    });
    return [p("One more for this session" + (robe ? ", with a robe" : "") + ". You pay the " + money(each) + " at the desk when you come.", "terms"), wrong, go];
  }

  /* ----- cancel ----- */

  function cancelPanel() {
    const out = now.cancelOutcome, one = now.booking, wrong = wrongLine(), n = placesOf(one);
    const back = [out.refundCents ? money(out.refundCents) + " goes back to your card" : "", out.returnCredit ? "your " + (one.quote.creditUsed.source === "plan" ? "session for the day" : one.quote.creditUsed.count === 1 ? "credit" : one.quote.creditUsed.count + " credits") + " can be used again" : ""].filter(Boolean).join(", and ");
    const says = back ? "Cancel now: " + back + "." : "Nothing comes back now. The " + (n === 1 ? "place is" : "places are") + " still yours to give away.";
    const go = button("Cancel " + many(n) + (out.refundCents ? ", " + money(out.refundCents) + " back" : back ? "" : ", nothing back"), "book", async () => {
      const answer = await press(go, wrong, () => core.manage.cancel(at().token));
      if (answer && answer.ok) done(answer.outcome.refundCents ? money(answer.outcome.refundCents) + " is on its way back to your card." : answer.outcome.returnCredit ? "Done. What you used is back with your sessions." : "Done. Thank you for letting us know.");
    });
    return [p(says, "outcome"), wrong, go, button("Keep it", "under", fold)];
  }

  /* ----- the house rules ----- */

  function rulesPanel() {
    const form = core.shop.forms.find((one) => one.id === (now.forms.find((each) => !each.done) || {}).id), box = make("div", "rules"), wrong = wrongLine();
    const go = button("Sign", "book", async () => {
      if (!part.check()) return;
      const answer = await press(go, wrong, () => core.manage.form(at().token, form.id, part.read(), part.signedName()));
      if (!answer) return;
      if (answer.ok) return done("Signed. That's everything we need from you.");
      if (part.showError(answer.error)) show(wrong, "");
    });
    core.parts.load().then(() => { part = core.parts.fields(box, form.fields, { sign: true, level: 2, text: { sign: "Your full name, as a signature" } }); });
    return [box, p("One signature is for everyone on this booking.", "terms"), wrong, go];
  }

  /* ---------- a link that doesn't work any more, a waiting list place, a payment ---------- */

  function noLink(error) {
    const isLost = ["not_found", "expired", "bad_request"].includes(error.code);
    const sheet = make("section", "sheet slim"), box = make("div", "about");
    if (!isLost) {
      box.append(title("That didn't load."), p(error.code === "offline" ? "You're offline. Your booking is safe." : error.message), button("Try again", "book", () => draw(true)));
    } else {
      box.append(title("This link doesn't work."), p("It may be old, or part of it is missing. Open the newest email from us, or sign in to see all your sessions."), link("Sign in", "account.html", "book as-link"));
    }
    box.append(p("Or call us: "));
    box.lastChild.append(link(core.shop.phoneLabel, "tel:" + core.shop.phone));
    sheet.append(box);
    return [sheet];
  }

  function shared() {
    const sheet = make("section", "sheet slim"), box = make("div", "about");
    sheet.append(box);
    place.replaceChildren(sheet);
    return box;
  }

  /* The waiting list and the pay link come from the core as they are. style.css and account.css dress them. */
  function waitPage(state) {
    const box = shared();
    core.parts.load().then(() => {
      part = core.parts.wait(box, {
        token: state.token, focus: true,
        text: { title: "Waiting list", leave: "Take me off the list", asked: "For {day}.", none: "Nothing is free yet. We email you when a place opens." },
        onPick: (slot, entry) => { core.remember("again", { start: slot.start, places: entry.lines[0].qty || 1, robe: (entry.lines[0].options || []).length > 0 }); location.href = "index.html"; }
      });
    });
    return true;
  }

  function payPage(state) {
    const box = shared();
    core.parts.load().then(() => { part = core.parts.paylink(box, { token: state.token, focus: true, level: 1 }); });
    return true;
  }

  async function openLink(state) {
    const answer = state.token ? await core.account.open(state.token) : { ok: false, error: { code: "not_found" } };
    history.replaceState({}, "");
    if (answer.ok || core.account.signedIn()) return clientPage();
    return signInPage(answer.error.code === "server" || answer.error.code === "offline" ? answer.error.message : "That sign-in link was used or is older than 15 minutes. Type your email for a new one.");
  }

  /* ---------- sign in ---------- */

  function signInPage(words) {
    const sheet = make("section", "sheet slim"), box = make("div", "about"), form = make("form"), field = make("label", "field"), input = make("input");
    const wrong = wrongLine(), go = make("button", "book", "Email me a sign-in link"), known = core.recall("me");
    form.noValidate = true;
    Object.assign(input, { type: "email", name: "email", autocomplete: "email", inputMode: "email", value: known ? known.email : "" });
    field.append(make("span", "", "Your email"), input);
    form.append(field, wrong, go);
    box.append(title("Your sessions"), p(words || "There is no password. We email you a link that works for 15 minutes.", words ? "news" : ""), form, p("Only here to move or cancel? The link is in your booking email too.", "terms"));
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { show(wrong, "Add your email, like name@example.com."); return input.focus(); }
      const answer = await press(go, wrong, () => core.account.link(email));
      if (!answer || !answer.ok) return;
      box.replaceChildren(title("Check your email."), p("If " + email + " has booked with us, a sign-in link is there now. It works for 15 minutes."));
      if (isDemo) {
        const demo = p(answer.demoLink ? "In the real one this comes by email. " : "In this demo nobody has booked with that email yet. Book a session first, then sign in.");
        if (answer.demoLink) demo.append(link("Open it here", answer.demoLink), ".");
        box.append(demo);
      }
      box.append(button("Use another email", "under", () => draw(true)));
      box.firstChild.focus();
    });
    sheet.append(box);
    return [sheet];
  }

  /* ---------- the client's own page ---------- */

  async function clientPage() {
    me = null;
    if (!core.account.signedIn()) return signInPage();
    const answer = await core.account.me();
    if (!answer.ok) return answer.error.code === "sign_in" ? signInPage("You've been signed out.") : noLink(answer.error);
    me = answer;
    const sheet = make("div", "sheet mine-page"), left = make("div", "about"), right = make("div", "about more");
    left.append(title("Your sessions"));
    if (news) left.append(p(news, "news"));
    const coming = me.upcoming.filter((one) => one.status !== "pending");
    if (!coming.length) left.append(p("Nothing booked right now."));
    const list = make("ul", "visits");
    coming.forEach((one) => list.append(visit(one, true)));
    left.append(list, link(coming.length ? "Book another session" : "See sessions", "index.html", "book as-link"));
    if (me.past.length) {
      const past = make("ul", "visits past");
      me.past.forEach((one) => past.append(visit(one, false)));
      left.append(make("h2", "", me.past.some((one) => one.status === "cancelled") ? "Past and canceled" : "Past"), past);
    }
    const credits = me.credits.filter((one) => one.left > 0);
    if (credits.length) right.append(make("h2", "", "Five sessions"), ...credits.map(creditStrip));
    me.plans.forEach((plan) => right.append(...planPart(plan)));
    const list2 = make("ul", "next");
    if (me.receipts.length) list2.append(line("receipts", "Receipts", receipts));
    if (me.cards.length) list2.append(line("cards", "Saved cards", cards));
    list2.append(line("details", "Your name and email", details));
    const out = make("li"), wrong = wrongLine(), leave = button("Sign out", "", async () => {
      const gone = await press(leave, wrong, () => core.account.out());
      if (gone && gone.ok) { news = ""; draw(true); }
    });
    out.append(leave, wrong);
    list2.append(out);
    right.append(make("h2", "", "Your account"), list2, preview());
    sheet.append(left, right);
    return [sheet];
  }

  function visit(one, isComing) {
    const item = make("li"), date = dateOf(one.start), time = make("span", "time"), when = make("span", "when-day", NAMES[dowOf(date)] + ", " + long(date));
    const box = make(isComing ? "a" : "div", "visit-line"), text = make("span", "what", placesWords(one));
    timeInto(time, core.time.label(one.start, "time"));
    box.append(when, time, text);
    if (isComing) {
      box.href = "#m=" + encodeURIComponent(one.token);
      text.append(make("span", "go", (one.forms || []).length ? "Rules to sign" : "Move or cancel"));
      item.append(box);
      return item;
    }
    item.append(box);
    const wrong = wrongLine(), again = button("Book again", "under", async () => {
      const answer = await press(again, wrong, () => core.account.again(one.id));
      if (!answer || !answer.ok) return;
      const line1 = answer.lines[0];
      if (!line1) return show(wrong, answer.message);
      core.remember("again", { dow: dowOf(date), minute: core.time.parts(one.start).minutes, places: line1.qty || 1, robe: (line1.options || []).length > 0 });
      location.href = "index.html";
    });
    if (one.status === "cancelled") text.append(make("span", "go", "Canceled"));
    item.append(again, wrong);
    return item;
  }

  function creditStrip(lot) {
    const box = make("div", "credits"), blocks = make("div", "blocks"), all = core.shop.packs[0].count, date = dateOf(lot.expiresAt || core.time.now());
    blocks.setAttribute("aria-hidden", "true");
    for (let i = 0; i < Math.max(all, lot.left); i += 1) blocks.append(make("i", i < lot.left ? "" : "is-used"));
    box.append(blocks, p(lot.left + " left" + (lot.expiresAt ? ", to use by " + long(date) + ", " + date.slice(0, 4) : "") + "."));
    return box;
  }

  function planPart(plan) {
    const list = make("ul", "next"), end = plan.endsAt ? dateOf(plan.endsAt) : null, bill = plan.nextBillAt ? dateOf(plan.nextBillAt) : null;
    const says = plan.status === "past_due" ? "The last payment didn't go through. Change your card to keep the plan." : end ? "Stopped. It runs until " + long(end) + "." : "One session a day, any time. " + (bill ? "Renews " + long(bill) + ", " + money(plan.nextBillCents || plan.priceCents) + "." : "");
    if (!end) {
      list.append(line("stop-" + plan.id, "Stop Monthly", () => {
        const wrong = wrongLine(), go = button("Stop Monthly", "book", async () => {
          const answer = await press(go, wrong, () => core.account.stopPlan({ id: plan.id }));
          if (answer && answer.ok) done("Monthly is stopped. No more payments.");
        });
        return [p("There are no more payments. You can keep booking with it" + (bill ? " until " + long(bill) : " to the end of the month you've paid for") + ".", "outcome"), wrong, go, button("Keep it", "under", fold)];
      }));
      list.append(line("card-" + plan.id, "Change the card", () => {
        const box = make("div", "card-step"), wrong = wrongLine();
        core.parts.load().then(() => core.account.planCard({ id: plan.id })).then((answer) => {
          if (!box.isConnected) return;
          if (!answer.ok) return show(wrong, answer.error.message);
          // The sentences that come with it are those of the first month, and nothing is charged now.
          part = core.parts.pay(box, Object.assign({}, answer.payment, { sentences: null }), { what: "card", level: 3, text: { title_setup: "Your new card" } });
          part.promise.then((result) => { if (result && result.ok) done("Your new card is saved."); });
        });
        return [p("Nothing is charged now. The new card pays from " + (bill ? long(bill) : "the next time") + ".", "terms"), box, wrong];
      }));
    }
    return [make("h2", "", plan.name), p(says + (plan.card && plan.card.last4 ? " Card ending " + plan.card.last4 + "." : "")), list];
  }

  function receipts() {
    const list = make("ul", "receipts");
    me.receipts.forEach((one) => {
      const item = make("li"), sum = make("b", "", one.type === "refund" ? money(one.cents) + " back" : money(one.cents)), date = dateOf(one.at);
      item.append(make("span", "", one.what), sum, make("small", "", long(date) + ", " + date.slice(0, 4) + (one.how ? ", " + one.how : "") + (one.status === "on_its_way" ? ", on its way" : "")));
      list.append(item);
    });
    return [list];
  }

  function cards() {
    const list = make("ul", "receipts");
    me.cards.forEach((card) => {
      const item = make("li"), wrong = wrongLine(), go = button("Remove", "under", async () => {
        const answer = await press(go, wrong, () => core.account.forgetCard(card.id));
        if (answer && answer.ok) done("The card is removed.");
      });
      item.append(make("span", "", "Card ending " + card.last4), go, wrong);
      list.append(item);
    });
    return [list];
  }

  function details() {
    const form = make("form"), wrong = wrongLine(), go = make("button", "book", "Save"), field = make("label", "field"), name = make("input");
    form.noValidate = true;
    Object.assign(name, { type: "text", name: "name", autocomplete: "name", value: me.client.name || "" });
    field.append(make("span", "", "Your name"), name);
    form.append(field, p("Your email is " + me.client.email + ". It's how we know you, so to change it, call " + core.shop.phoneLabel + ".", "terms"), wrong, go);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!name.value.trim()) { show(wrong, "Add your name, so we know who's coming."); return name.focus(); }
      const answer = await press(go, wrong, () => core.account.save({ name: name.value.trim() }));
      if (answer && answer.ok) done("Saved.");
    });
    return [form];
  }

  start();
})();
