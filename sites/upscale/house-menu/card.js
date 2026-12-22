/* The appointment card. It comes up over the wall already filled in, and it is how a visit is booked.

     const card = Wall.card({ go, close })
     card.draw(choice, quiet, lifted)     draws the whole card from the choice, and from nothing else. null puts it away.
                                          quiet: it is just there. lifted: the page brings it up

   choice, one plain object:
     { id: "haircut",                the service
       photo: "high-fade" | null,    the picture they came from
       start: ms | null,             the time they picked. null: the first opening, as the card fills itself in
       resourceId: "chair" | null,
       days: 0 | 6 | 12 ...,         how many days "All times" shows. 0: it is closed
       day: "2027-01-05" | null,     the day that is open in that list. null: the first one with room
       taken: [slots] | null,        the next free times, after someone else took the one they wanted
       was: ms | null,               the time they had picked for another service. It stays if it fits this one too
       said: words | null,           what went wrong a moment ago
       pay: "..." | null,            the token of the booking whose payment step is open
       who: { name, ... } | null,    what they typed, in this tab only, for the way back from the bank's own page
       booked: booking | null }      the finished booking, with its token. The card shows its back

   Wall.choice(id, { ... }) makes one.

   go(change, from)      the page puts the change into the choice, writes the browser history and draws again.
                         from: the button that was pressed, so that its time can move to the Time line
   open(choice)          the page opens the card with this choice, whatever is on it now
   close()               the page puts the card away

   On a phone the card hangs in a scroller the size of the screen, one screen down. Pulling it up or down is the
   browser's own scrolling: it stays under the finger and can be caught at any moment.

   How a choice becomes a booking is in book.js. */
(function () {
  "use strict";

  const Wall = window.Wall, Kit = window.CoreKit, core = Wall.core, el = Wall.el;
  const FRESH = 60 * 1000, CURVE = "cubic-bezier(.2, .7, .2, 1)", STEP = 6;

  /* What the customer typed. It stays while they change their mind about the service or the time. */
  const known = core.recall("me") || {};
  const person = { name: known.name || "", email: known.email || "", phone: known.phone || "", remember: !!known.name, card: "" };

  /* To look at the rare answers without waiting for them, in a preview only: ?times=full, none, error or taken. */
  const pretend = core.mode === "demo" ? new URLSearchParams(location.search).get("times") : null;
  function staged(answer) {
    if (pretend === "error") return { ok: false };
    if (pretend === "none" && answer.slots) return Object.assign({}, answer, { slots: [] });
    if ((pretend === "none" || pretend === "full") && answer.days) {
      let left = pretend === "none" ? Infinity : 1;
      return Object.assign({}, answer, { days: answer.days.map(function (d) {
        return d.open && left-- > 0 ? Object.assign({}, d, { open: false, reason: "full" }) : d;
      }) });
    }
    return answer;
  }

  /* Free times, kept for a minute so that going back and forth is instant. Older ones, or ones that something may
     have changed, still show until the new ones are here. */
  let kept = {};
  const doubt = function () { Object.values(kept).forEach(function (one) { one.at = 0; }); };
  core.on("booking", doubt);
  core.on("catalog", doubt);

  function ask(key, run, whenKnown) {
    const have = kept[key] = kept[key] || { at: 0, answer: null, busy: false, tell: [] };
    if (have.answer && core.time.now() - have.at < FRESH) return have.answer;
    if (whenKnown) have.tell.push(whenKnown);
    if (have.busy) return have.answer;
    have.busy = true;
    run().catch(function () { return { ok: false }; }).then(function (answer) {
      const tell = have.tell.splice(0);
      Object.assign(have, { at: core.time.now(), answer: staged(answer), busy: false });
      tell.forEach(function (fn) { fn(); });
      if (!have.answer.ok && kept[key] === have) delete kept[key];        // shown once, and asked again the next time
    });
    return have.answer;
  }

  const askNext = function (id, then) { return ask("next " + id, function () { return core.next({ lines: [{ id: id }], count: 6, scan: 28 }); }, then); };
  const askDays = function (id, then) { return ask("days " + id, function () { return core.days({ lines: [{ id: id }], from: core.time.today(), count: 30 }); }, then); };
  const askDay = function (id, date, then) { return ask("day " + id + " " + date, function () { return core.slots({ lines: [{ id: id }], date: date }); }, then); };

  /* The page calls this as the finger goes down, so the times are often there before the card is. */
  Wall.warm = function (id) { if (Wall.canBook()) askNext(id); };

  const say = function (ms, style) { return core.time.label(ms, style); };
  const noon = function (date) { return core.time.toMs(date, 720); };
  const isToday = function (ms) { return core.time.parts(ms).date === core.time.today(); };
  const dayName = function (ms) { return isToday(ms) ? "Today" : say(ms, "day").split(",")[0]; };
  const clock = function (ms) { return say(ms, "time").replace(/ [AP]M$/, ""); };

  Wall.choice = function (id, more) {
    return Object.assign({ id: id, photo: null, start: null, resourceId: null, days: 0, day: null, taken: null, was: null, said: null, pay: null, who: null, booked: null }, more);
  };

  const TIME_GONE = ["closed", "too_soon", "too_far", "full", "sold_out", "not_that_day", "out_of_area"];

  Wall.card = function (page) {
    const pull = document.querySelector("[data-pull]"), card = document.querySelector("[data-card]"), bar = document.querySelector("[data-bar]");
    let choice = null, drawn = {}, down = false, idle = 0, deaf = 0, byHand = false, stood = null;

    /* The front of the card. The pieces stay; what is in them is drawn again when it changes. */
    const box = {};
    ["service", "when", "about", "times", "photo", "days", "me", "terms", "result", "paying"].forEach(function (id) { box[id] = el("div", { class: "c-" + id }); });
    const go = el("button", { type: "submit", class: "main" });
    const form = el("form", { class: "who", novalidate: true }, box.me,
      field("name", "Name", { autocomplete: "name", autocapitalize: "words", enterkeyhint: "next" }),
      field("email", "Email", { type: "email", autocomplete: "email", inputmode: "email", enterkeyhint: "next" }),
      field("phone", "Phone", { type: "tel", autocomplete: "tel", inputmode: "tel", placeholder: "optional", "aria-label": "Phone, optional", enterkeyhint: "done" }),
      el("label", { class: "tick" }, el("input", { type: "checkbox", name: "remember", checked: person.remember, onchange: function (e) { person.remember = e.target.checked; } }), "Remember me on this device"),
      box.terms, go, box.result);
    box.result.setAttribute("aria-live", "assertive");
    const front = el("div", { class: "face front" },
      strip(),
      box.service, box.when, box.about, box.times, box.days, box.photo, form, box.paying);
    form.addEventListener("submit", submit);
    Object.assign(box.paying, { tabIndex: -1 });
    box.paying.setAttribute("role", "group");
    box.paying.setAttribute("aria-label", "Payment");

    const book = Wall.book({
      working: function (on) {
        if (on) go.setAttribute("aria-disabled", "true"); else go.removeAttribute("aria-disabled");
        label();
      },
      same: function (draft) { return !!choice && !choice.booked && !choice.pay && choice.id === draft.lines[0].id && choice.start === draft.slot.start; },
      pay: function (token, words) { settled(); page.go({ pay: token, said: words || null, days: 0, who: Wall.me() ? null : { name: person.name, email: person.email, phone: person.phone } }); },
      over: function (words) { if (choice && choice.pay) page.go({ pay: null, said: words }); },
      refused: refused,
      booked: function (b, token) {
        const mine = Object.assign({}, b, { token: token });
        kept = {};
        settled();
        core.remember("last", b.lines[0].id);
        if (person.name && !core.account.signedIn()) {
          core.remember("me", person.remember ? { name: person.name.trim(), email: person.email.trim(), phone: person.phone.trim() } : null, { personal: true });
        }
        Wall.keepNext(mine, person.remember || core.account.signedIn());
        if (choice && choice.id === b.lines[0].id) page.go({ booked: mine, pay: null, who: null, days: 0, taken: null, said: null });
        else page.open(Wall.choice(b.lines[0].id, { booked: mine }));
      }
    });

    /* The second tap of a double tap comes after the card has changed under the finger. It must not press what is there
       now, on the card or on the wall behind it. */
    const settled = function () { deaf = performance.now() + 350; };
    ["mousedown", "click"].forEach(function (name) {
      window.addEventListener(name, function (event) {
        if (event.detail && performance.now() < deaf) { event.preventDefault(); event.stopImmediatePropagation(); }
      }, true);
    });

    function strip() {
      const logo = document.querySelector("[data-bar] .logo").cloneNode(true);
      logo.removeAttribute("role"); logo.removeAttribute("aria-label"); logo.setAttribute("aria-hidden", "true");
      return el("div", { class: "strip" }, logo, el("button", { type: "button", class: "word close", onclick: page.close }, "Close"));
    }

    /* Draws one piece again only when what it shows has changed. */
    function part(name, facts, make) {
      const key = JSON.stringify(facts);
      if (drawn[name] === key) return;
      drawn[name] = key;
      const held = box[name].contains(document.activeElement) ? document.activeElement.dataset.key : "";
      box[name].replaceChildren(...[].concat(make() || []).filter(Boolean));
      const same = held && box[name].querySelector("[data-key='" + held + "']");
      if (same) same.focus({ preventScroll: true });
    }

    // ------------------------------------------------------------ what is on the card

    const openings = function () { return Wall.canBook() ? askNext(choice.id, again) : { ok: true, slots: [] }; };
    function again() { if (choice && !choice.booked) paint(); }

    /* The time on the card now: the one they picked, or the first opening. */
    function chosen() {
      if (choice.taken) return null;
      if (choice.start) return { start: choice.start, resourceId: choice.resourceId };
      if (choice.was) {
        // Until the shop has answered, the time stands as they picked it.
        const got = Wall.canBook() && askDay(choice.id, core.time.parts(choice.was).date, again);
        if (!got) return { start: choice.was, resourceId: null };
        const same = got.ok && got.slots.find(function (one) { return one.start === choice.was; });
        if (same) return same;
      }
      const found = openings();
      return found && found.ok && found.slots[0] || null;
    }

    function paint() {
      const s = Wall.service(choice.id), found = openings(), slot = chosen(), open = Wall.canBook();
      const quote = core.local.quote({ kind: "booking", lines: [{ id: s.id }], slot: slot ? { start: slot.start, resourceId: slot.resourceId } : undefined });
      const none = !!found && found.ok && !found.slots.length && !choice.start, paying = !!choice.pay;
      const lost = choice.was && !choice.start && slot && slot.start !== choice.was ? (s.short || s.name) + " can\u2019t start on " + full(choice.was) + ". This is the first time that fits." : "";

      // The first opening can go while they fill in the card. The next one takes its place, and the card says so.
      if (!stood || stood.id !== s.id || choice.start || choice.taken || choice.was) stood = { id: s.id, start: null, gone: null };
      if (slot && !choice.start && !choice.taken && slot.start !== stood.start) stood = { id: s.id, start: slot.start, gone: stood.start || null };
      const lapsed = stood.gone ? full(stood.gone) + " is no longer free. This is the first time now." : "";

      part("service", [s.name, s.priceCents, s.minutes], function () {
        return el("h2", { class: "line line--service", id: "card-title", tabindex: -1 }, el("span", { class: "label" }, "Service"), " ",
          el("span", { class: "value" }, el("span", { "data-name": true }, Wall.name(s.name)), " ", el("small", {}, Wall.long(s.minutes))), " ",
          el("span", { class: "sum", "data-price": true }, Wall.price(quote.ok ? quote.totalCents : s.priceCents)));
      });
      part("when", [slot && slot.start, !!choice.taken, choice.said, open && !none, slot && isToday(slot.start)], function () {
        return open && !none ? el("p", { class: "pair" + (choice.taken && !choice.said ? " is-wrong" : ""), "aria-live": "polite" },
          el("span", { class: "line" }, el("span", { class: "label" }, "Day"), " ", el("span", { class: "value" }, slot ? (isToday(slot.start) ? "Today, " + say(slot.start, "day").split(", ")[1] : say(slot.start, "day")) : "")), " ",
          el("span", { class: "line" }, el("span", { class: "label" }, "Time"), " ", el("span", { class: "value", "data-time": true }, slot ? say(slot.start, "time") : ""))) : null;
      });
      const words = choice.days || choice.taken || paying ? "" : Wall.about(s);
      part("about", [words], function () { return words ? el("p", {}, words) : null; });
      part("times", [choice.days, open, choice.taken, choice.said, lost, lapsed, paying, slot && slot.start, found && (found.ok ? found.slots : "failed")], function () {
        return choice.days || paying ? null : [choice.said && !choice.taken ? Wall.problem(choice.said) : null, lost || lapsed ? el("p", { class: "note", role: "status" }, lost || lapsed) : null].concat(times(found, slot));
      });
      part("photo", [choice.photo, choice.days, paying], function () { return choice.photo && !choice.days && !paying ? cutLine(Wall.photo(choice.photo)) : null; });
      days(s);
      form.hidden = paying || !!choice.days || !open || none || (!!found && !found.ok && !slot && !choice.taken);
      part("terms", [quote], function () {
        if (!quote.ok) return Wall.problem(quote.error.message);
        const words = quote.policy.sentences;
        return [words.now, words.later, words.cancel].filter(Boolean).map(function (one) { return el("p", {}, one); })
          .concat(quote.policy.needsCard || quote.dueNowCents ? Wall.sampleTerms() : null);
      });
      const pays = quote.ok && (quote.policy.needsCard || quote.dueNowCents > 0);
      whoIs(pays);
      says = !quote.ok ? "Book it" : quote.dueNowCents ? "Pay " + core.money(quote.dueNowCents) + " and book" : pays && (!person.card || person.card === "new") ? "Save card and book" : "Book it";
      label();
      // What was said about an earlier choice does not stand under a new one.
      part("result", [choice.id, slot && slot.start], function () { return null; });
      part("paying", [choice.pay, choice.said], function () { return paying ? payStep() : null; });
      if (paying) book.pay(choice.pay, box.paying.querySelector("[data-pay-host]"));
    }

    let says = "";
    function label() { go.textContent = book.busy() ? "One moment" : says; }
    const full = function (ms) { return say(ms, "full").replace(/ (\S+)$/, "\u00a0$1"); };

    /* The card is filled in, and the payment step stands under it. Back goes to the lines to write on. */
    function payStep() {
      const me = Wall.me(), who = me ? me.client : { name: person.name.trim(), email: person.email.trim() };
      const line = function (name, value) { return value ? el("p", { class: "line" }, el("span", { class: "label" }, name), " ", el("span", { class: "value value--long" }, value)) : null; };
      return [line("Name", who.name), line("Email", who.email),
        choice.said ? Wall.problem(choice.said) : null,
        el("div", { class: "pay-in" }, el("button", { type: "button", class: "word pay-back", "data-key": "back", onclick: function () { page.go({ pay: null, said: null }); } }, "Back"),
          el("div", { "data-pay-host": true }, el("p", { class: "note", role: "status" }, "One moment")))];
    }

    /* Someone who is signed in has nothing to type. They may pay with a card the shop has already. */
    function whoIs(pays) {
      const me = Wall.me(), cards = me && pays ? me.cards.filter(function (one) { return !one.expired; }) : [];
      if (!me) person.card = "";
      else if (pays && person.card !== "new" && !cards.some(function (one) { return one.id === person.card; })) person.card = cards.length ? (cards.find(function (one) { return one.isDefault; }) || cards[0]).id : "new";
      part("me", [me && [me.client.name, me.client.email], cards.map(function (one) { return one.id; }), person.card], function () {
        if (!me) return null;
        return [el("p", { class: "line" }, el("span", { class: "label" }, "Name"), " ", el("span", { class: "value" }, me.client.name), " ",
          el("button", { type: "button", class: "word", "data-key": "out", "aria-label": "Not you? Sign out", onclick: async function () { await core.account.out(); again(); } }, "Not you?")),
          el("p", { class: "line" }, el("span", { class: "label" }, "Email"), " ", el("span", { class: "value value--long" }, me.client.email)),
          cards.length ? el("fieldset", { class: "cards" }, el("legend", { class: "label" }, "Card"),
            cards.map(function (one) { return [one.id, Wall.cardName(one)]; }).concat([["new", "Another card"]]).map(function (one) {
              return el("label", { class: "tick" }, el("input", { type: "radio", name: "card", value: one[0], "data-key": "card-" + one[0], checked: person.card === one[0], onchange: function () { person.card = one[0]; paint(); } }), one[1]);
            })) : null];
      });
      form.querySelectorAll(":scope > .field, :scope > .tick").forEach(function (one) { one.hidden = !!me; });
    }

    const pick = function (slot) { return function (event) { page.go({ start: slot.start, resourceId: slot.resourceId, days: 0, day: null, taken: null, was: null, said: null }, event.currentTarget); }; };
    const allTimes = function (more) { return el("button", Object.assign({ type: "button", "data-key": "all", onclick: function () { page.go({ days: STEP, day: null }); } }, more), "All times"); };

    /* Three buttons: two other times and the way to all of them. */
    function times(found, slot) {
      if (!Wall.canBook()) return el("p", { class: "note" }, "Online booking isn't open yet.");
      if (found && !found.ok && !choice.start && !choice.taken) return failed();
      if (choice.taken) {
        const n = choice.taken.length;
        return [choice.said ? el("p", { class: "note", role: "status" }, choice.said) : Wall.problem("That time was just taken." + (n ? " Here " + (n === 1 ? "is the next one." : "are the next " + (n === 2 ? "two." : "three.")) : " Pick another one.")),
          el("div", { class: "three" }, choice.taken.map(function (one, i) { return other(one, "o" + i); })), allTimes({ class: "word" })];
      }
      if (found && found.ok && !found.slots.length && !choice.start) {
        const s = Wall.service(choice.id);
        return [el("p", { class: "note" }, "Nothing is free in the next four weeks."), waiting(s, core.time.today(), lastDay(), "a time opens")];
      }
      const list = found && found.ok ? others(found.slots, slot) : [null, null];
      return [el("div", { class: "three" }, list.map(function (one, i) { return other(one, "o" + i); }), allTimes({ class: "time" })), Wall.sampleTimes()];
    }

    /* Four weeks from today, the days that were looked at. */
    const lastDay = function () { return window.CoreEngine.time.addDays(core.time.today(), 27); };

    /* The first opening, the one after it and the first one on another day, without the one on the card. */
    function others(slots, slot) {
      const on = function (one) { return core.time.parts(one.start).date; };
      const three = [slots[0], slots[1], slots.slice(2).find(function (one) { return on(one) !== on(slots[0]) && on(one) !== on(slots[1]); }) || slots[2]].filter(Boolean);
      return three.filter(function (one) { return !slot || one.start !== slot.start; }).slice(0, 2);
    }

    function other(slot, key) {
      if (!slot) return el("span", { class: "time", "aria-hidden": "true" });
      return el("button", { type: "button", class: "time", "data-key": key, "aria-label": say(slot.start, "full"), onclick: pick(slot) }, dayName(slot.start) + " " + clock(slot.start));
    }

    const failed = function () {
      return [Wall.problem("The times didn't load."), el("button", { type: "button", class: "word", "data-key": "retry", onclick: function () { kept = {}; drawn = {}; paint(); } }, "Try again")];
    };

    function cutLine(p) {
      return el("p", { class: "line line--cut" }, el("span", { class: "label" }, "Like"), " ", el("span", { class: "value" }, p.look), " ",
        el("button", { type: "button", class: "word", "aria-label": "Remove " + p.look, onclick: function () { page.go({ photo: null }); } }, "Remove"));
    }

    // ------------------------------------------------------------ all times

    /* Days are read down like the prices: the date big on the left, what it is beside it. */
    function days(s) {
      const found = choice.days ? askDays(s.id, again) : null;
      const list = found && found.ok ? found.days.filter(function (d) { return d.open || d.reason === "full"; }) : [];
      const day = choice.days && (list.find(function (d) { return d.date === choice.day; }) || list.find(function (d) { return d.open; }) || list[0]);
      const got = day && day.open ? askDay(s.id, day.date, again) : null;
      part("days", [choice.days, found && (found.ok ? list : "failed"), day && day.date, got && (got.ok ? got.slots : "failed"), choice.start], function () {
        if (!choice.days) return null;
        const top = el("div", { class: "days-top" }, el("h3", { tabindex: -1, "data-key": "title", "data-days": true }, "All times"),
          el("button", { type: "button", class: "word", "data-key": "back", onclick: function () { page.go({ days: 0, day: null }); } }, "Back"));
        if (found && !found.ok) return [top].concat(failed());
        if (!found) return [top, el("p", { class: "note", role: "status" }, "Finding free times")];
        const shown = list.slice(0, choice.days), rows = [];
        shown.forEach(function (d, i) {
          const shut = i && !s.only ? found.days.filter(function (x) { return x.date > shown[i - 1].date && x.date < d.date; }) : [];
          if (shut.length) rows.push(el("li", { class: "shut" }, "Closed " + shut.map(function (x) { return say(noon(x.date), "weekday"); }).join(" and ")));
          rows.push(dayRow(s, d, d === day, got));
        });
        return [top, Wall.sampleTimes(), el("ol", { class: "days" }, rows),
          list.length > choice.days ? el("button", { type: "button", class: "word", "data-key": "more", onclick: function () { page.go({ days: choice.days + STEP, day: day && day.date }); } }, "Another day") : null];
      });
    }

    function dayRow(s, d, open, got) {
      const at = noon(d.date), name = say(at, "weekday"), parts = core.time.parts(at);
      const row = el("li", { class: "day" + (d.open ? "" : " is-full") },
        el("button", { type: "button", class: "day-go", "data-key": d.date, "aria-expanded": String(open), onclick: function () { page.go({ day: d.date }); } },
          el("span", { class: "day-no", "aria-hidden": "true" }, String(parts.d)),
          el("span", { class: "day-text" }, el("span", { class: "day-name" }, d.date === core.time.today() ? "Today" : name), " ",
            el("small", {}, say(at, "date").split(",")[0] + (d.open ? "" : ", full")))));
      if (!open) return row;
      if (!d.open) row.append(el("div", { class: "day-more" }, el("p", {}, "Every time on this " + name + " is taken."), waiting(s, d.date, null, "one opens")));
      else if (!got) row.append(el("div", { class: "day-more" }, el("p", { role: "status" }, "Finding free times")));
      else if (!got.ok) row.append(el("div", { class: "day-more" }, failed()));
      else row.append(el("div", { class: "day-more day-times" }, got.slots.map(function (slot) {
        return el("button", { type: "button", class: "time", "data-key": "t" + slot.start, "aria-pressed": String(slot.start === choice.start), "aria-label": say(slot.start, "full"), onclick: pick(slot) }, say(slot.start, "time"));
      })));
      return row;
    }

    /* A place on the list for a day, or for the days until another one, when all is full. */
    function waiting(s, date, until, what) {
      const out = el("div", { "aria-live": "polite" }), idem = core.idem();
      const wait = el("form", { class: "who wait", novalidate: true },
        field("name", "Name", { autocomplete: "name", id: "wait-name" }), field("email", "Email", { type: "email", autocomplete: "email", inputmode: "email", id: "wait-email" }),
        el("button", { type: "submit", class: "main" }, "Email me if " + what), out);
      wait.addEventListener("submit", async function (event) {
        event.preventDefault();
        const button = wait.querySelector("[type=submit]");
        if (button.disabled || !checked(wait)) return;
        button.disabled = true;
        button.textContent = "One moment";
        const answer = await core.wait.join({ lines: [{ id: s.id }], date: date, until: until || undefined, client: { name: person.name.trim(), email: person.email.trim() }, idem: idem });
        button.disabled = false;
        button.textContent = "Email me if " + what;
        if (!answer.ok && answer.error.slots && answer.error.slots.length) {      // one came free while they typed
          kept = {};
          return page.go({ days: 0, day: null, start: null, was: null, taken: answer.error.slots.slice(0, 3), said: "Good timing. There is room again:" });
        }
        if (!answer.ok) return refusedField(wait, answer.error) || out.replaceChildren(Wall.problem(plain(answer.error)));
        wait.replaceChildren(el("p", { role: "status" }, "You\u2019re on the list. We\u2019ll email you if " + what + "."),
          ...(core.mode === "demo" ? [el("p", { class: "aside" }, "Preview. This is not sent to the shop. In the real one your place on the list comes by email."),
            el("a", { class: "word", href: core.shop.links.manage + "#w=" + answer.token }, "Open it here")] : []));
      });
      return wait;
    }

    // ------------------------------------------------------------ who

    function field(id, label, set) {
      const at = set.id || "who-" + id;
      return el("div", { class: "field" }, el("div", { class: "line" }, el("label", { class: "label", for: at }, label),
        el("input", Object.assign({ type: "text", name: id, value: person[id], oninput: function (e) { person[id] = e.target.value; clear(e.target); } }, set, { id: at }))));
    }

    function clear(input) {
      const host = input.closest(".field"), note = host.querySelector(".wrong");
      if (note) note.remove();
      host.classList.remove("is-wrong");
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
    }

    /* Name and email, in words, under the line. The core checks everything again. */
    function checked(from) {
      const wrong = [["name", person.name.trim(), "Please add your name."],
        ["email", /^\S+@\S+\.\S+$/.test(person.email.trim()), person.email.trim() ? "That email doesn't look complete." : "Please add your email, so we can send you the details."]]
        .filter(function (rule) { clear(from.elements[rule[0]]); return !rule[1]; });
      wrong.forEach(function (rule) { mark(from.elements[rule[0]], rule[2]); });
      if (wrong.length) from.elements[wrong[0][0]].focus();
      return !wrong.length;
    }

    function mark(input, words) {
      const host = input.closest(".field"), id = input.id + "-wrong";
      clear(input);
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", id);
      host.classList.add("is-wrong");
      host.append(el("p", { class: "wrong", id: id }, words));
    }

    /* A refusal of the shop about one line, under that line. */
    function refusedField(from, error) {
      const input = error.field && from.elements[String(error.field).split(".").pop()];
      if (!input || !input.closest || !input.closest(".field") || input.closest("[hidden]")) return false;
      mark(input, error.message);
      input.focus();
      return true;
    }

    const plain = function (error) { return navigator.onLine === false ? "No signal. Press it again when you have one." : error.message; };
    const result = function (text) { box.result.replaceChildren(...(text ? [Wall.problem(text)] : [])); };

    /* Every refusal says what to do next, on the card, and leaves what was typed. */
    function refused(error) {
      if (error.code === "slot_taken" || TIME_GONE.includes(error.code)) {
        const more = error.code === "slot_taken" ? (error.next || []).slice(0, 3) : null;
        kept = {};
        page.go({ start: null, resourceId: null, was: null, pay: null, days: 0, taken: more, said: more ? null : error.message });
        const first = box.times.querySelector("button");
        if (first) first.focus({ preventScroll: true });
        return;
      }
      if (error.field === "cardId") person.card = "new";
      if (error.code === "sign_in" || error.field === "cardId") paint();
      if (!refusedField(form, error)) result(plain(error));
    }

    async function submit(event) {
      event.preventDefault();
      if (book.busy()) return;
      if (core.account.signedIn() && !Wall.me()) await Wall.known();
      const me = Wall.me();
      result("");
      if (!me && !checked(form)) return;
      // Quicker than the shop: the first opening is still on its way.
      if (!choice.taken && !openings()) {
        go.textContent = "One moment";
        await new Promise(function (then) { if (askNext(choice.id, then)) then(); });
        if (!choice || choice.booked) return;
        label();
      }
      const slot = chosen();
      if (!slot) { const first = box.times.querySelector("button"); result("Pick a time first."); if (first) first.focus(); return; }
      const quote = core.local.quote({ kind: "booking", lines: [{ id: choice.id }], slot: { start: slot.start, resourceId: slot.resourceId } });
      if (!quote.ok) return result(quote.error.message);
      // From here on the time on the card is theirs, and no longer just the first one there is.
      page.go({ start: slot.start, resourceId: slot.resourceId, was: null, said: null });
      const p = choice.photo && Wall.photo(choice.photo), pays = quote.policy.needsCard || quote.dueNowCents > 0;
      const draft = {
        lines: [{ id: choice.id }], slot: { start: slot.start, resourceId: slot.resourceId || undefined },
        client: me ? undefined : { name: person.name.trim(), email: person.email.trim(), phone: person.phone.trim() || undefined },
        note: p ? "Like the photo: " + p.look + "." : undefined,
        cardId: me && pays && person.card && person.card !== "new" ? person.card : undefined, agreed: true
      };
      if (pretend === "taken") {
        const more = await core.next({ lines: draft.lines, count: 4, scan: 28 });
        return refused({ code: "slot_taken", next: more.ok ? more.slots.filter(function (one) { return one.start !== slot.start; }) : [] });
      }
      book.send(draft);
    }

    // ------------------------------------------------------------ the back: a finished booking

    const BACK = {
      pending: ["Your payment is still going through. We\u2019ll email you as soon as it\u2019s booked."],
      cancelled: ["This visit is cancelled."], expired: ["This booking was not finished. Nothing was charged."]
    };

    function backOf(b) {
      const links = core.shop.links, words = say(b.start, "weekday") + ", " + say(b.start, "date").split(",")[0], on = !BACK[b.status];
      const money = [b.paid ? core.money(b.paid) + " paid." : "", b.due ? core.money(b.due) + " at the chair." : b.paid ? "" : "Nothing to pay."].filter(Boolean).join(" ");
      return el("div", { class: "face back" + (on ? "" : " is-off") }, strip(),
        el("h2", { class: "back-when", id: "card-title", tabindex: -1 }, on ? el("span", { class: "unseen" }, "Booked. ") : null, el("span", {}, words), " ", el("span", {}, say(b.start, "time").replace(" ", "\u00a0"))),
        el("p", { class: "back-what" }, b.lines.map(function (l) { return l.name; }).join(", ") + ". " + (on ? money : "")),
        on ? null : el("p", { class: "note" }, BACK[b.status][0]),
        core.mode === "demo" ? el("p", { class: "aside" }, "Preview. This is not sent to the shop. Nothing is booked or charged." + (on ? " In the real one, these details and the link to move or cancel come by email." : ""))
          : on ? el("p", {}, "We\u2019ll email you these details, with the link to move or cancel.") : null,
        el("p", { class: "back-do" }, on ? el("a", { class: "word", href: core.ics(b), download: "upscale-" + b.ref + ".ics" }, "Add to calendar") : null,
          b.token && b.status !== "expired" ? el("a", { class: "word", href: links.manage + "#m=" + b.token }, on ? "Move or cancel" : "See it") : null));
    }

    /* After a reload, or when it was moved or cancelled on another page: the back says what is true now. */
    async function look() {
      const b = choice && choice.booked;
      if (!b || !b.token) return;
      const seen = await core.manage.get(b.token);
      if (!seen.ok || !choice || choice.booked !== b || (seen.booking.start === b.start && seen.booking.status === b.status)) return;
      page.go({ booked: Object.assign({}, seen.booking, { token: b.token }) });
    }
    const whoAgain = function () { Wall.known().then(again); };
    core.on("account", whoAgain);
    if (core.account.signedIn()) whoAgain();
    core.on("booking", function (event) { if (!event.elsewhere) return; look(); again(); });
    addEventListener("pageshow", function (event) { if (event.persisted) look(); });

    /* One half turn on the long edge. The back is on the page before the card moves, so it is read out at once. */
    function turn(back, still) {
      if (still || Kit.still() || !front.isConnected) return card.replaceChildren(back);
      const height = card.offsetHeight;
      front.inert = true;
      front.style.height = height + "px";
      card.replaceChildren(back, front);
      card.classList.add("is-turning");
      const move = card.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(-180deg)" }], { duration: 440, easing: "cubic-bezier(.45, 0, .2, 1)" });
      move.finished.catch(function () {}).then(function () { card.classList.remove("is-turning"); front.inert = false; front.style.height = ""; front.remove(); });
    }

    // ------------------------------------------------------------ up, down and in between

    const hangs = function () { return getComputedStyle(pull, "::before").content !== "none"; };     // on a phone; on a desk it stands

    /* How far up the card rests: the lines to write on are in sight, and so is the wall above it. */
    function restHeight() {
      if (!hangs()) return 0;
      const last = choice.booked ? card.firstChild : form.hidden ? null : box.me.firstChild ? box.me : form.elements.email;
      const need = last ? last.getBoundingClientRect().bottom - card.getBoundingClientRect().top + 12 : card.offsetHeight;
      return Math.round(Math.min(need, pull.clientHeight - 100, card.offsetHeight));
    }

    function toRest(how) { pull.scrollTo({ top: restHeight(), behavior: how || "smooth" }); }

    function settle() {
      if (down || !choice || !hangs()) return;
      const rest = restHeight(), theirs = byHand;
      byHand = false;
      // Only a pull puts it away. A tap is not one, and what is on the card may get shorter or longer by itself.
      if (theirs && pull.scrollTop < rest * 0.62) return page.close();
      if (pull.scrollTop < rest) toRest();
    }

    pull.addEventListener("scroll", function () { clearTimeout(idle); idle = setTimeout(settle, 140); }, { passive: true });
    pull.addEventListener("touchstart", function () { down = true; }, { passive: true });
    pull.addEventListener("touchmove", function () { byHand = true; }, { passive: true });
    pull.addEventListener("wheel", function () { byHand = true; clearTimeout(idle); idle = setTimeout(settle, 140); }, { passive: true });
    ["touchend", "touchcancel"].forEach(function (name) {
      pull.addEventListener(name, function () { down = false; clearTimeout(idle); idle = setTimeout(settle, 140); }, { passive: true });
    });

    /* The payment step arrives a moment after its place does. The card comes up with it. */
    new ResizeObserver(function () {
      if (!choice || !choice.pay || !hangs() || down) return;
      const rest = restHeight();
      document.documentElement.style.setProperty("--rest", rest + "px");
      if (pull.scrollTop < rest) toRest(Kit.still() ? "auto" : "smooth");
    }).observe(card);

    function draw(next, quiet, lifted) {
      const was = choice;
      choice = next;
      byHand = false;
      if (was && was.pay && !(next && (next.pay === was.pay || next.booked))) book.leave(was.pay);
      clearTimeout(idle);
      if (!next) {
        if (!was || !pull.open) return;
        document.documentElement.classList.remove("has-card");
        if (quiet || Kit.still()) return pull.close();
        const shown = hangs() ? pull.scrollTop : pull.clientHeight + 60;
        const leave = card.animate([{ transform: "none" }, { transform: "translateY(" + shown + "px)" }], { duration: 200, easing: "cubic-bezier(.5, 0, .8, .4)" });
        leave.finished.then(function () { if (!choice) pull.close(); }, function () {});
        return;
      }
      const fresh = !was || !pull.open;
      if (fresh) stood = null;
      if (next && next.who && !person.name) ["name", "email", "phone"].forEach(function (id) { form.elements[id].value = person[id] = next.who[id] || ""; });
      card.getAnimations().forEach(function (a) { a.cancel(); });
      if (next.booked) {
        if (fresh || was.booked !== next.booked) turn(backOf(next.booked), fresh || !!was.booked);
        if (fresh && quiet) look();
      }
      else {
        if (!front.isConnected) { drawn = {}; card.replaceChildren(front); }
        paint();
      }
      // On a desk it stands on the side the price is not on. Beside a photo it stands on the right.
      const price = document.querySelector("main:not([inert]) [data-row='" + next.id + "']");
      card.classList.toggle("is-tall", !!next.days);
      pull.classList.toggle("at-left", !!price && price.getBoundingClientRect().left > innerWidth / 2);
      if (fresh) {
        pull.show();
        document.documentElement.classList.add("has-card");
      }
      const rest = restHeight();
      document.documentElement.style.setProperty("--rest", rest + "px");
      if (fresh) {
        pull.scrollTop = rest;
        const rise = (hangs() ? rest : pull.clientHeight + 60) + "px";
        document.documentElement.style.setProperty("--rise", rise);
        if (!quiet && !lifted && !Kit.still()) card.animate([{ transform: "translateY(" + rise + ")" }, { transform: "none" }], { duration: 300, easing: CURVE });
      } else if (next.days && !was.days) pull.scrollTo({ top: hangs() ? pull.clientHeight : 0, behavior: Kit.still() ? "auto" : "smooth" });
      else if (!next.days && (was.days || was.id !== next.id || next.booked || was.pay !== next.pay || was.said !== next.said || was.taken !== next.taken)) hangs() ? toRest(Kit.still() ? "auto" : "smooth") : pull.scrollTo({ top: 0 });
    }

    return {
      draw: draw,
      top: function () { return hangs() ? innerHeight - restHeight() : innerHeight; },
      bar: function () { return bar.getBoundingClientRect().bottom; },
      place: function (what) { return card.querySelector("[data-" + what + "]"); },
      focus: function (where) { const node = card.querySelector(where || "#card-title") || card.querySelector("#card-title"); if (node) node.focus({ preventScroll: true }); }
    };
  };
})();
