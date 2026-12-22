/* Booking: a time, who it is for, the payment step, the confirmation. And moving a visit, which starts the same way.

     const block = Cut.booking(host, page, moving)
     block.draw(choice)       draws the whole block from the choice, and from nothing else
     block.stay()             true while the bank is checking a card: the page says so, and nothing may close

   choice, one plain object, made by Cut.fresh(service id, { ... }):
     { id: "haircut",              the service
       photo: "high-fade" | null,  the frame the customer came from
       step: "when" | "who" | "pay" | "done",
       day: "2027-01-05" | "first" | null,   set once "Another day" is open. "first": the first day with room
       start: ms | null, resourceId: "chair" | null,       the time they picked
       taken: [slots] | null,      the next free times, after someone else took the one they wanted
       said: words | null,         what went wrong a moment ago
       was: ms | null,             the time they had picked for another service
       again: "had" | "booked" | null,   opened from Book, with the service of the last visit, or of the last booking
       token: "..." | null }       of the booking, once the shop keeps the time for them

   page
     go(change, from)  the page puts the change into the choice, writes the browser history and calls draw again
     close()           the page puts the block away
     other()           to all services. Optional
     booked(booking)   a page that shows bookings itself takes over here. Optional

   moving, only to move a visit: { token, start, lines, resourceId, done(booking) } */
(function () {
  "use strict";

  const Cut = window.Cut, core = Cut.core, el = Cut.el;
  const FRESH = 60 * 1000;

  /* What the customer typed. It stays while they change their mind about the service or the time. */
  const known = core.recall("me") || {};
  const person = { name: known.name || "", email: known.email || "", phone: known.phone || "", note: "", remember: !!known.name, card: "" };
  /* And after a reload, in this tab only, until it is booked. */
  const TYPED = "upscale:typed";
  try { Object.assign(person, JSON.parse(sessionStorage.getItem(TYPED))); } catch (e) { /* nothing was typed */ }
  function typed() { try { sessionStorage.setItem(TYPED, JSON.stringify({ name: person.name, email: person.email, phone: person.phone, note: person.note })); } catch (e) { /* it is only for a reload */ } }

  /* The payment step: how the card field looks, what a refusal says, and the pencil mark in front of it. */
  const DECLINED = "Your bank turned that card down. Nothing was charged. Try another one.";
  Cut.cardWords = { error_payment_failed: DECLINED, declined: DECLINED };
  Cut.cardLook = { theme: "flat", variables: { colorPrimary: "#3355ff", colorText: "#0d0d0e", colorBackground: "#ffffff", borderRadius: "0px", fontSizeBase: "17px" } };
  Cut.markLine = function (place) { const line = place.querySelector("[class*='__error']:not([hidden])"); if (line) line.prepend(window.CutRing.mark("declined")); };

  /* The booking on its way. print: what was sent, so that the same thing sent twice is one booking.
     token: the shop keeps the time from here on, until it is paid, given back or ten minutes have passed. */
  let attempt = null, paying = null;
  const booked = {};       // what was booked on this page, by token
  const given = {};        // tokens of times that were given back
  let seen = null;         // { id, cents }: the price the details step showed last, to say so when it changes
  const pause = function (ms) { return new Promise(function (done) { setTimeout(done, ms); }); };

  /* Some banks open a page of their own and send the customer back here. Asked first, before anything is drawn. */
  const fromBank = Cut.fromBank = core.pay.resume();

  // ------------------------------------------------------------ the client, when signed in

  let me = null, asking = null;
  core.on("account", function () { me = null; asking = null; });

  Cut.me = function () {
    if (!core.account.signedIn()) return Promise.resolve(null);
    if (!asking) asking = core.account.me().then(function (answer) { me = answer.ok ? answer : null; if (!me) asking = null; return me; });
    return asking;
  };

  // ------------------------------------------------------------ free times

  /* To look at the rare answers without waiting for them: ?times=full, ?times=none or ?times=error, in a preview only. */
  const pretend = core.mode === "demo" ? new URLSearchParams(location.search).get("times") : null;
  function show(answer) {
    if (pretend === "error") return { ok: false };
    if (pretend === "none" && answer.slots) return Object.assign({}, answer, { slots: [], reason: "full" });
    if ((pretend === "full" || pretend === "none") && answer.days) {
      let first = pretend === "full";
      return Object.assign({}, answer, { days: answer.days.map(function (d) {
        if (!d.open || (pretend === "full" && !first)) return d;
        first = false;
        return Object.assign({}, d, { open: false, reason: "full" });
      }) });
    }
    return answer;
  }

  /* Kept for a minute so that going back and forth is instant. */
  let kept = {};
  core.on("booking", function () { kept = {}; });
  core.on("catalog", function () { kept = {}; });

  function ask(key, run, whenKnown) {
    const have = kept[key];
    if (have && core.time.now() - have.at < FRESH) return have.answer;
    if (!have || have.answer) {
      const mine = kept[key] = { at: core.time.now(), answer: null };
      run().catch(function () { return { ok: false }; }).then(function (answer) {
        mine.answer = answer = show(answer);
        if (kept[key] === mine) whenKnown();
        if (!answer.ok) delete kept[key];                    // a failure is shown once, and asked again the next time
      });
    }
    return null;
  }

  const stands = function (booking) { return booking && ["confirmed", "arrived"].includes(booking.status) ? booking : null; };

  /* Gives back a time that was kept for them and not paid for. Gives the booking when it went through after all. */
  async function letGo(token) {
    const started = paying && paying.token === token ? paying.started : null;
    attempt = null;
    paying = null;
    if (given[token]) return null;
    given[token] = true;
    core.remember("unpaid", null);
    if (started) {
      let left = await core.pay.leave(started);
      for (let i = 0; i < 20 && !left.ok && left.error.code === "conflict"; i += 1) { await pause(500); left = await core.pay.leave(started); }
      kept = {};
      if (left.ok && !left.paid) return null;
      if (left.ok) return stands(left.paid.booking);
    }
    const now = await core.manage.get(token);
    kept = {};
    if (!now.ok) return null;
    if (now.booking.status === "pending") { const gone = await core.manage.cancel(token); kept = {}; return gone.ok ? stands(gone.booking) : null; }
    return stands(now.booking);
  }

  /* A card step that was left behind in a closed tab still keeps its time. The next page that opens gives it back at once,
     unless that tab is still there: an open card step holds a lock with the name of its booking. */
  const lockName = function (token) { return "upscale-card-" + token.slice(-10); };
  core.ready().then(async function () {
    const left = core.recall("unpaid"), here = history.state && history.state.view, open = here && (here.book || (here.open || {}).choice);
    if (!left || (open && open.token === left)) return;
    const free = async function () { const went = await letGo(left); if (went) Cut.keep(went, left); };
    if (navigator.locks) navigator.locks.request(lockName(left), { ifAvailable: true }, function (lock) { return lock ? free() : null; }); else free();
  }).catch(function () { /* the page says so where it asks for times */ });

  /* The block was put away while the bank was thinking. What comes of it shows at the top of the page. */
  async function watch(token) {
    for (let i = 0; i < 20; i += 1) {
      const now = await core.manage.get(token);
      if (!now.ok) return;
      if (stands(now.booking)) { core.remember("unpaid", null); return Cut.keep(now.booking, token); }
      if (now.booking.status !== "pending") return;
      await pause(1000);
    }
    letGo(token);
  }

  Cut.booking = function (host, page, moving) {
    let choice = null, step = null, gone = false, busy = false;
    const spoken = el("p", { class: "unseen", role: "status" }), body = el("div", { class: "block" });
    const root = host.appendChild(el("div", {}, spoken, body));

    const lines = function () { return moving ? moving.lines : [{ id: choice.id }]; };
    /* What every question about free times carries. A visit that moves does not stand in its own way. */
    const query = function (more) { return Object.assign({ lines: lines() }, moving ? { moving: moving.token, resourceId: moving.resourceId || undefined } : {}, more); };
    const key = function (what) { return what + " " + (moving ? moving.token : choice.id); };
    const again = function () { if (!gone && choice.step === "when") paint(); };
    const free = function (slots) { return moving ? slots.filter(function (slot) { return slot.start !== moving.start; }) : slots; };

    /* While the bank is thinking nobody can go back: it would look as if nothing had been booked. The page says so above
       the button for as long as it takes, and says it again to whoever tries. */
    const CHECKING = "Your card is being checked. One moment.";
    const line = el("p", { class: "checking" }, CHECKING);
    function stay() {
      if (!step || !step.sent) return false;
      spoken.textContent = "";
      spoken.textContent = CHECKING;
      Cut.reveal(line);
      return true;
    }
    function checking(mine, on) {
      mine.sent = on;
      const buttons = root.querySelector(".c-pay__buttons"), row = root.closest("[data-row]");
      if (on && buttons) buttons.before(line); else line.remove();
      [root.querySelector(".block-close"), row && row.querySelector("button")].filter(Boolean).forEach(function (close) {
        if (on) close.setAttribute("aria-disabled", "true"); else close.removeAttribute("aria-disabled");
      });
    }

    function draw(next) {
      if (next.step !== "pay" && stay()) {
        const same = choice;
        return setTimeout(function () { if (!gone) page.go(same); });
      }
      choice = next;
      // The time is theirs only while they are paying for it.
      const old = attempt || (choice.token && choice.step === "when" ? choice : null);
      if (choice.step === "when" && old && old.token) letGo(old.token).then(function (went) { if (gone) return; if (went) finish(went, old.token); else again(); });
      paint();
    }

    function paint() {
      if (step && choice.step === "pay" && step.token === choice.token) return;
      if (step) endStep();
      const s = Cut.service(choice.id) || { id: choice.id, name: "", minutes: 0, includes: [] };
      const held = document.activeElement, field = root.contains(held) ? held.name || held.dataset.key : "";
      const draws = { when: when, who: moving ? sure : who, pay: pay, done: done };
      if (choice.step === "when") seen = null;
      body.classList.toggle("is-booked", choice.step === "done");
      body.replaceChildren(...(choice.step === "done" ? [] : [head(s)]), ...draws[choice.step](s));
      if (choice.step === "pay" && paying && paying.token === choice.token) mount();
      if (choice.step === "done") Cut.ringTimes(root);
      if (field) {
        const same = root.querySelector('[name="' + field + '"], [data-key="' + field + '"]') || root.querySelector("[data-chosen], [data-head]");
        if (same) { if (!same.matches("button, input")) same.tabIndex = -1; same.focus({ preventScroll: true }); }
      }
    }

    function endStep() { step.part.destroy(); if (step.let) step.let(); step = null; }

    const word = function (text, name, run, label) { return el("button", { type: "button", class: "word", "data-key": name, "aria-label": label, onclick: run }, text); };

    function head(s) {
      const before = choice.lastCents && choice.lastCents !== s.priceCents ? " It was " + core.money(choice.lastCents) + " last time." : "";
      return el("div", { class: "block-head" },
        moving ? el("h3", { class: "block-name", tabindex: -1, "data-head": true, "data-key": "head" }, "Pick a new time")
          : el("h3", { class: "block-name" + (s.name.length > 24 ? " is-long" : ""), tabindex: -1, "data-head": true, "data-key": "head" }, Cut.name(s.name)),
        el("button", { type: "button", class: "word block-close", "data-key": "close", onclick: function () { if (!stay()) page.close(); } }, "Close"),
        moving ? null : el("p", { class: "block-what" }, el("strong", { class: "block-price" }, Cut.price(s)), el("span", { class: "block-long" }, Cut.long(s.minutes) + ". "), s.includes.map(function (one) { return one + ". "; }), before));
    }

    // ------------------------------------------------------------ when

    function when(s) {
      if (!Cut.canBook()) return [el("p", { class: "block-say" }, "Online booking isn't open yet.")];
      const lost = choice.taken && choice.taken.length ? choice.taken : null;
      const first = lost ? { ok: true, slots: lost } : ask(key("next"), function () { return core.next(query({ count: 6, scan: 14 })); }, again);
      const parts = [Cut.sampleTimes()];
      if (choice.again && page.other) parts.push(el("p", { class: "block-again" }, "Same again? This is what you " + choice.again + " last" + (choice.again === "had" ? " time." : "."), word("Change", "other", page.other, "Choose another service")));
      if (choice.taken) parts.push(problem("That time was just taken." + (choice.taken.length === 1 ? " This is the next one." : choice.taken.length === 3 ? " These are the next three." : choice.taken.length ? " These are the next ones." : "")));
      else if (choice.said) parts.push(problem(choice.said));
      if (choice.was && !choice.start && !choice.taken) parts.push(stillFits(s));
      if (choice.day) parts.push(...calendar(s));
      else {
        const slots = first && first.ok ? free(first.slots) : [];
        if (first && first.ok) spoken.textContent = slots.length ? slots.length + (slots.length === 1 ? " free time, " : " free times, the first ") + Cut.at(slots[0].start) + "." : "";
        parts.push(!first ? wait() : !first.ok ? failed() : slots.length ? byDay(slots) : el("p", { class: "block-say" }, "Nothing is free in the next two weeks."));
        if (first && first.ok) parts.push(word("Another day", "days", function () { page.go({ day: "first", taken: null, said: null }); }));
      }
      return parts;
    }

    /* They had picked a time, and then another service. It may be too long for that gap. */
    function stillFits(s) {
      const date = core.time.parts(choice.was).date, got = ask(key("day") + " " + date, function () { return core.slots(query({ date: date })); }, again);
      if (!got || !got.ok) return null;
      const slot = got.slots.find(function (one) { return one.start === choice.was; }), name = Cut.at(choice.was);
      return slot ? el("p", { class: "block-again" }, name + " works for this one too.", word("Keep it", "keep", function (event) { pick(slot, event.currentTarget); }, "Keep " + name))
        : problem(name + " doesn't fit " + (s.short || s.name) + ". Pick another time.");
    }

    const wait = function (text) { return el("p", { class: "block-say block-wait", role: "status" }, text || "Finding free times"); };

    function failed() {
      return el("div", {}, problem(navigator.onLine === false ? "No signal, so the times didn't load." : "The times didn't load."),
        word("Try again", "retry", function () { kept = {}; paint(); }));
    }

    function pick(slot, from) {
      page.go({ step: "who", start: slot.start, resourceId: slot.resourceId, taken: null, said: null, was: null, token: null }, from);
    }

    function time(slot) {
      const label = core.time.label(slot.start, "time"), on = slot.start === choice.start;
      return el("button", {
        type: "button", class: "time", "aria-pressed": String(on), "data-key": "t" + slot.start, "aria-label": core.time.label(slot.start, "full"),
        onclick: function (event) {
          event.currentTarget.setAttribute("aria-pressed", "true");
          pick(slot, event.currentTarget);
        }
      }, label);
    }

    function byDay(slots) {
      const days = [];
      slots.forEach(function (slot) {
        const date = core.time.parts(slot.start).date;
        if (!days.length || days[days.length - 1].date !== date) days.push({ date: date, slots: [] });
        days[days.length - 1].slots.push(slot);
      });
      const today = core.time.today();
      return el("ul", { class: "days" }, days.map(function (day) {
        const words = Cut.dateText(day.date, "day").split(", ");
        return el("li", { class: "day" },
          el("p", { class: "day-name" }, day.date === today ? "Today" : words[0], el("small", {}, words[1])),
          el("div", { class: "times" }, day.slots.map(time)));
      }));
    }

    function calendar(s) {
      const from = core.time.today();
      const found = ask(key("days"), function () { return core.days(query({ from: from, count: 14 })); }, again);
      if (!found) return [wait()];
      if (!found.ok) return [failed()];
      const open = found.days.filter(function (d) { return d.open; });
      const day = found.days.find(function (d) { return d.date === choice.day; }) || open[0] || found.days[0];
      const grid = el("ul", { class: "fortnight" }, found.days.map(function (d) {
        const words = Cut.dateText(d.date, "day").split(", "), on = d.date === day.date, shut = !d.open && d.reason !== "full";
        return el("li", {}, el("button", {
          type: "button", class: "date" + (d.open ? "" : shut ? " is-shut" : " is-full"), "aria-pressed": String(on), "data-key": d.date,
          "aria-label": Cut.dateText(d.date, "weekday") + ", " + words[1] + (d.open ? "" : !shut ? ", full" : d.reason === "too_soon" ? ", too late for today" : s.only && s.only.days && !s.only.days.includes(new Date(d.date + "T12:00Z").getUTCDay()) ? ", not offered" : ", closed"),
          onclick: function () { page.go({ day: d.date, taken: null, said: null }); }
        }, el("small", {}, words[0]), el("span", {}, words[1].split(" ")[1])));
      }));
      return [grid, el("div", { class: "one-day" }, oneDay(s, day))];
    }

    function oneDay(s, day) {
      const name = Cut.dateText(day.date, "weekday"), title = el("h4", { class: "small-head" }, name + ", " + Cut.dateText(day.date, "day").split(", ")[1]);
      if (day.open) {
        const got = ask(key("day") + " " + day.date, function () { return core.slots(query({ date: day.date })); }, again);
        if (!got) return [title, wait()];
        if (!got.ok) return [title, failed()];
        if (free(got.slots).length) spoken.textContent = title.textContent + ": " + free(got.slots).length + " free times.";
        if (free(got.slots).length) return [title, el("div", { class: "times" }, free(got.slots).map(time))];
      } else if (day.reason !== "full") {
        const only = s.only && s.only.days;
        return [title, el("p", { class: "block-say" }, day.reason === "too_soon" ? "It's too late to book for today." : only && !only.includes(new Date(day.date + "T12:00Z").getUTCDay()) ? "This one isn't offered on a " + name + "." : "Closed on this " + name + ".")];
      }
      return [title, el("p", { class: "block-say" }, "Every time is taken on this " + name + "."), moving ? null : waiting(s, day.date, name)].filter(Boolean);
    }

    /* A place on the list for a day that is full. */
    function waiting(s, date, name) {
      const say = el("div", { "aria-live": "polite" }), idem = core.idem();
      const form = el("form", { class: "fields", novalidate: true }, el("p", { class: "fields-title" }, "Tell me if a time opens on " + name + "."),
        input("name", "Name", { autocomplete: "name", id: "wait-name" }), input("email", "Email", { type: "email", autocomplete: "email", inputmode: "email", id: "wait-email", enterkeyhint: "done" }),
        el("button", { type: "submit", class: "solid" }, "Tell me"), say);
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        const button = form.querySelector("[type=submit]");
        if (button.disabled || !checked(form)) return;
        button.disabled = true;
        const answer = await core.wait.join({ lines: [{ id: s.id }], date: date, client: { name: person.name.trim(), email: person.email.trim() }, idem: idem });
        button.disabled = false;
        if (!answer.ok) return markField(form, answer.error) || say.replaceChildren(problem(answer.error.message));
        form.replaceChildren(el("p", { class: "block-say", role: "status" }, "You're on the list. We'll email you if a time opens on " + name + "."),
          core.mode === "demo" ? el("p", { class: "aside" }, PREVIEW + " In the real one the email has a link to your place on the list.") : "",
          core.mode === "demo" ? el("a", { class: "word", href: core.shop.links.manage + "#w=" + answer.token }, "Open it here") : "");
      });
      return form;
    }

    // ------------------------------------------------------------ who

    function chosenTime(change) {
      return el("div", { class: "chosen", "data-chosen": true },
        el("p", {}, core.time.label(choice.start, "day"), el("strong", {}, core.time.label(choice.start, "time"))),
        change ? word("Change", "change", function () { page.go({ step: "when" }); }, "Change the time") : null);
    }

    /* The cards of a client who is signed in, and always the way to use another one. */
    function cardsOf(client) {
      const cards = client ? client.cards.filter(function (card) { return !card.expired; }) : [];
      if (!cards.some(function (card) { return card.id === person.card; }) && person.card !== "new") person.card = cards.length ? (cards.find(function (card) { return card.isDefault; }) || cards[0]).id : "new";
      return cards;
    }

    function cardChoice(cards, changed) {
      return el("fieldset", { class: "cards" }, el("legend", { class: "fields-title" }, "Card"),
        cards.map(function (card) { return [card.id, Cut.cardName(card)]; }).concat([["new", "Another card"]]).map(function (one) {
          return el("label", { class: "tick" }, el("input", { type: "radio", name: "card", value: one[0], checked: person.card === one[0], onchange: function () { person.card = one[0]; changed(); } }), one[1]);
        }));
    }

    function who(s) {
      const quote = core.local.quote({ kind: "booking", lines: lines(), slot: { start: choice.start, resourceId: choice.resourceId } });
      const chosen = chosenTime(true);
      if (!quote.ok) return [chosen, problem(quote.error.message)];
      const signedIn = core.account.signedIn();
      core.parts.load();                           // the card step is there before it is asked for
      if (signedIn && !me) { Cut.me().then(function () { if (!gone && choice.step === "who") paint(); }); return [chosen, wait("One moment")]; }

      const p = choice.photo && Cut.photo(choice.photo), client = me && me.client, pays = quote.policy.needsCard || quote.dueNowCents > 0;
      const cards = pays ? cardsOf(me) : [];
      const changed = seen && seen.id === choice.id && seen.cents !== quote.totalCents ? "The price changed to " + core.money(quote.totalCents) + ". Please check it before you book." : "";
      const say = el("div", { class: "form-say", role: "alert" }, changed ? problem(changed) : null);
      if (!changed) seen = { id: choice.id, cents: quote.totalCents };
      const button = el("button", { type: "submit", class: "solid solid--big" });
      const saved = function () { return cards.length > 0 && person.card !== "new"; };
      // Only the last button says that it pays and books.
      const name = function () { button.textContent = !pays ? "Book it" : quote.dueNowCents ? (saved() ? "Pay " + core.money(quote.dueNowCents) + " and book" : "Next: the " + core.money(quote.dueNowCents) + " deposit") : saved() ? "Book it" : "Next: your card"; };
      const words = quote.totalCents ? [quote.policy.sentences.now, quote.policy.sentences.later, quote.policy.sentences.cancel].filter(Boolean) : ["It's free. No card needed."];
      const form = el("form", { class: "fields", novalidate: true },
        p ? el("div", { class: "picked" }, Cut.picture(p, "64px", { alt: "" }),
          el("p", {}, "You picked " + p.look + ", number " + Cut.frameNumber(p)),
          word("Remove", "remove", function () { page.go({ photo: null }); }, "Remove the photo")) : null,
        client ? el("p", { class: "block-again" }, "Booking as " + client.name + ", " + client.email, word("Not you?", "out", signOut, "Not you? Sign out")) : null,
        client ? null : input("name", "Name", { autocomplete: "name", autocapitalize: "words", enterkeyhint: "next" }),
        client ? null : input("email", "Email", { type: "email", autocomplete: "email", inputmode: "email", enterkeyhint: "next" }),
        client ? null : input("phone", "Phone (optional)", { type: "tel", autocomplete: "tel", inputmode: "tel", enterkeyhint: "next" }),
        input("note", "Anything the barber should know?", { autocomplete: "off", maxlength: 400, enterkeyhint: "done" }),
        client ? null : el("label", { class: "tick" }, el("input", { type: "checkbox", name: "remember", checked: person.remember, onchange: function (e) { person.remember = e.target.checked; } }), "Remember me on this phone"),
        cards.length ? cardChoice(cards, name) : null,
        el("div", { class: "terms" }, words.map(function (one) { return el("p", {}, one); }), pays ? Cut.sampleTerms() : null),
        button, say);
      name();

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (busy || (!client && !checked(form))) return;
        const cut = p ? "Cut: " + p.look + ", number " + Cut.frameNumber(p) + "." : "";
        send({
          quote: quote,
          lines: lines(), slot: { start: choice.start, resourceId: choice.resourceId },
          client: client ? undefined : { name: person.name.trim(), email: person.email.trim(), phone: person.phone.trim() || undefined },
          note: [cut, person.note.trim()].filter(Boolean).join(" ") || undefined,
          cardId: client && pays && person.card !== "new" ? person.card : undefined,
          agreed: true
        }, form, button, say);
      });
      // What brought them back to this step stands above it. A refusal of the form stands beside its button.
      return [choice.said ? problem(choice.said) : null, chosen, form].filter(Boolean);
    }

    async function signOut() {
      await core.account.out();
      if (!gone) paint();
    }

    /* From here the time is kept for them. Pressing twice, or coming back with the same details, is still one booking. */
    async function send(draft, form, button, say) {
      const text = button.textContent, print = JSON.stringify(draft), earlier = attempt || (choice.token ? { print: null, token: choice.token } : null);
      const release = function () { busy = false; button.disabled = false; button.textContent = text; };
      busy = true;
      button.disabled = true;
      button.textContent = "One moment";
      say.replaceChildren();
      if (earlier && earlier.print !== print) {
        // Something was changed after the time was kept: the first one is given back, so that it is not in the way.
        attempt = null;
        const went = earlier.token ? await letGo(earlier.token) : null;
        if (went) { release(); return finish(went, earlier.token); }
      }
      if (!attempt) attempt = { print: print, idem: core.idem(), token: null };
      const answer = await core.book.start(Object.assign({ idem: attempt.idem }, draft));
      release();
      if (answer.ok) attempt.token = answer.token || attempt.token;
      if (gone || choice.step !== "who") return answer.ok && answer.payment ? letGo(attempt.token) : undefined;
      if (!answer.ok) return refused(answer.error, form, say);
      if (!answer.payment) return finish(answer.booking, attempt.token);
      paying = { token: attempt.token, payment: answer.payment, started: answer };
      core.remember("unpaid", attempt.token);
      Cut.settled();
      page.go({ step: "pay", token: attempt.token, said: null });
    }

    const NO_SIGNAL = "No signal. Nothing was booked. Try again when you have one.";
    const TIME_GONE = ["slot_taken", "closed", "too_soon", "too_far", "full", "sold_out", "not_that_day", "out_of_area"];

    /* Every refusal says what to do next, on the screen where it can be done. */
    function refused(error, form, say) {
      if (error.field === "expectCents") return paint();          // the price moved a moment ago: the new one, and a word about it
      if (error.code !== "server" && error.code !== "rate_limited") attempt = null;
      if (TIME_GONE.includes(error.code)) {
        kept = {};
        return page.go({ step: "when", start: null, resourceId: null, day: null, token: null, taken: error.code === "slot_taken" ? error.next || [] : null, said: error.message });
      }
      if (error.field === "cardId") {
        person.card = "new";
        page.go({ said: null, token: null });
        paint();
        return root.querySelector(".form-say").replaceChildren(problem(error.message));
      }
      if (form && markField(form, error)) return;
      say.replaceChildren(problem(navigator.onLine === false ? NO_SIGNAL : error.message));
    }

    // ------------------------------------------------------------ paying

    function pay() {
      if (!paying || paying.token !== choice.token) recover();
      return [chosenTime(false), el("div", { class: "paying" }, paying && paying.token === choice.token ? null : wait("One moment"))];
    }

    function mount() {
      const place = root.querySelector(".paying"), token = choice.token;
      const part = core.parts.pay(place, paying.payment, {
        what: "booking", token: token, focus: false, level: 4,
        appearance: Cut.cardLook, text: Cut.cardWords,
        on: function (what) { if (what === "declined") { checking(mine, false); Cut.markLine(place); } }
      });
      const mine = step = { token: token, part: part, sent: false, let: null };
      place.addEventListener("click", function (event) { if (event.target.closest(".c-pay__button--main:not([aria-disabled='true'])")) checking(mine, true); }, true);
      if (navigator.locks) navigator.locks.request(lockName(token), function () { return new Promise(function (done) { mine.let = done; }); }).catch(function () {});
      part.promise.then(function (result) {
        checking(mine, false);
        if (!result || gone) return;
        if (result.ok) return finish(result.booking, token);
        overWith(result.error, result.next);
      });
    }

    /* It can not be finished any more. The time went to someone else, or the bank said no too often. */
    async function overWith(error, next) {
      if (error.code === "slot_taken") { attempt = null; paying = null; core.remember("unpaid", null); return refused(Object.assign({}, error, { next: error.next || next })); }
      const token = choice.token, went = await letGo(token);          // their own time must not be in their way
      if (gone) return;
      if (went) return finish(went, token);
      page.go({ step: "who", token: null, said: navigator.onLine === false ? NO_SIGNAL : error.message });
    }

    /* The payment step after a reload, or on the way back from the bank's own page. */
    async function recover() {
      const token = choice.token, back = await fromBank;
      if (gone || choice.step !== "pay" || choice.token !== token) return;
      if (back && back.ok) return finish(back.booking, token);
      if (back && back.payment) {
        paying = { token: token, payment: back.payment };
        paint();
        const line = root.querySelector(".paying");
        return line && line.before(problem(DECLINED));
      }
      const went = await letGo(token);
      if (gone) return;
      if (went) return finish(went, token);
      page.go({ step: "who", token: null, said: back && back.error ? back.error.message : "The card step was closed before it was finished. Nothing was booked or charged." });
    }

    // ------------------------------------------------------------ booked

    function finish(booking, token) {
      Cut.settled();
      attempt = null;
      paying = null;
      kept = {};
      person.note = "";
      booked[token] = booking;
      core.remember("unpaid", null);
      try { sessionStorage.removeItem(TYPED); } catch (e) { /* it was not kept */ }
      if (stands(booking)) Cut.keep(booking, token);
      core.remember("last", choice.id);
      if (!core.account.signedIn()) core.remember("me", person.remember ? { name: person.name.trim(), email: person.email.trim(), phone: person.phone.trim() } : null, { personal: true });
      asking = null;                              // the next look at the client's page has this visit in it
      if (page.booked) return page.booked(booking, token);
      page.go({ step: "done", token: token, said: null, taken: null });
    }

    function done(s) {
      const b = booked[choice.token];
      if (!b) { look(); return [wait("One moment")]; }
      const on = ["confirmed", "arrived"].includes(b.status), p = choice.photo && Cut.photo(choice.photo);
      return [
        el("div", { class: "booked", "data-booked": true, tabindex: -1 },
          el("h3", { class: "coming-title" }, on ? "You're booked" : b.status === "pending" ? "Your payment is still going through" : "This one is canceled",
            el("span", { class: "unseen" }, ". " + core.time.label(b.start, "full"))),
          on ? Cut.when(b) : el("p", { class: "coming-old" }, Cut.onOneLine(b.start)),
          Cut.facts(b, on ? Cut.owed(b) : ""),
          p && on ? el("div", { class: "picked" }, Cut.picture(p, "64px", { alt: "" }), el("p", {}, "You picked " + p.look + ", number " + Cut.frameNumber(p) + ". The barber sees it with your booking.")) : null,
          on ? el("p", { class: "words" },
            el("a", { class: "word", href: core.shop.links.manage + "#m=" + choice.token }, "Move or cancel"),
            el("a", { class: "word", href: core.ics(b), download: "upscale-" + b.ref + ".ics" }, "Add to calendar"),
            el("a", { class: "word", href: core.shop.links.account }, "Your cuts")) : null,
          el("p", { class: "booked-mail" }, on ? "We'll email you the details. This phone keeps it too: it is at the top of the page." : b.status === "pending" ? "We'll email you as soon as it is booked." : ""),
          core.mode === "demo" ? el("p", { class: "aside" }, PREVIEW + (on ? " In the real one, \"Move or cancel\" is also the link in the email." : "")) : null),
        el("button", { type: "button", class: "word", "data-key": "close", onclick: page.close }, "Close")
      ];
    }

    /* After a reload, or when it was moved or canceled on another page. */
    async function look() {
      const token = choice.token, seen = await core.manage.get(token);
      if (gone || choice.token !== token || choice.step !== "done") return;
      if (!seen.ok) return page.close();
      booked[token] = seen.booking;
      paint();
    }
    const changed = function (event) {
      if (!choice || choice.step !== "done" || !(event.elsewhere || event.persisted)) return;
      delete booked[choice.token];
      look();
    };
    const off = core.on("booking", changed);
    addEventListener("pageshow", changed);

    // ------------------------------------------------------------ moving a visit

    function sure() {
      const say = el("div", { class: "form-say", role: "alert" });
      const button = el("button", { type: "button", class: "solid solid--big", onclick: async function () {
        if (busy) return;
        busy = true;
        button.disabled = true;
        button.textContent = "One moment";
        const answer = await core.manage.move(moving.token, { start: choice.start, resourceId: choice.resourceId });
        busy = false;
        button.disabled = false;
        button.textContent = "Move it";
        if (gone) return;
        if (!answer.ok) return refused(answer.error, null, say);
        kept = {};
        Cut.settled();
        moving.done(answer.booking);
      } }, "Move it");
      return [chosenTime(true), el("div", { class: "fields" },
        el("p", { class: "ask" }, "This moves your cut from " + Cut.at(moving.start) + " to " + Cut.at(choice.start) + "."), button, say)];
    }

    return {
      draw: draw, root: root, stay: stay,
      destroy: function () {
        gone = true;
        off();
        removeEventListener("pageshow", changed);
        const sent = step && step.sent ? step.token : "";
        if (step) endStep();
        // Put away in the middle of paying: the time goes back, unless the bank has it.
        if (sent) { attempt = null; watch(sent); } else if (attempt && attempt.token && !busy) letGo(attempt.token);
        root.remove();
      }
    };
  };

  // -------------------------------------------------------------- fields

  const PREVIEW = "Preview. This is not sent to the shop. Nothing is booked or charged.";

  function input(field, label, set) {
    const id = (set && set.id) || "who-" + field;
    return el("div", { class: "field field--" + field }, el("label", { for: id }, label),
      el("input", Object.assign({ type: "text", name: field, value: person[field], oninput: function (e) { person[field] = e.target.value; clear(e.target); typed(); } }, set, { id: id })));
  }

  function clear(node) {
    const note = node.parentNode.querySelector(".wrong");
    if (note) note.remove();
    node.removeAttribute("aria-invalid");
    node.removeAttribute("aria-describedby");
  }

  function mark(node, text) {
    const id = node.id + "-wrong";
    clear(node);
    node.setAttribute("aria-invalid", "true");
    node.setAttribute("aria-describedby", id);
    node.after(el("p", { class: "wrong", id: id }, window.CutRing.mark(id), text));
    return node;
  }

  /* A refusal of the shop about one field, beside that field. */
  function markField(form, error) {
    const node = error.field && form.elements[String(error.field).split(".").pop()];
    if (!node || !node.id) return false;
    mark(node, error.message).focus();
    return true;
  }

  /* Name and email, in words, beside the field. The core checks everything again. */
  function checked(form) {
    const wrong = [["name", person.name.trim(), "Please add your name."],
      ["email", /^\S+@\S+\.\S+$/.test(person.email.trim()), person.email.trim() ? "That email doesn't look complete." : "Please add your email, so we can send you the details."]]
      .filter(function (rule) { return !rule[1]; })
      .map(function (rule) { return mark(form.elements[rule[0]], rule[2]); });
    if (wrong.length) wrong[0].focus();
    return !wrong.length;
  }

  function problem(text) { return el("p", { class: "problem", role: "alert" }, window.CutRing.mark(text), text); }
  Cut.problem = problem;
})();
