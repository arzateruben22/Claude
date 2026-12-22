/* What is written in the olive block: the answer, then the days and times, then who it is for. book.js goes on from there.

     Studio.block(page, more).draw(view)    the pieces of the block for a view, in order. Drawn from the view and nothing else

   view, one plain object (page.js holds the only one):
     { at: "ask" | "prices" | "cuts" | "past" | "visit" | "mine" | "wait",      where on the page the block stands
       key: "cut-beard",                the answer, the service, the photo or the visit it stands on
       id: "haircut-beard",             the service
       step: "what" | "when" | "who" | "pay" | "done" | "sure",   or a step of the page's own, see more.steps
       photo: "high-fade" | null,       "like this one"
       day: "2027-01-05" | null,        the day that is open. null: the first one with room
       days: 6,                         how many days are listed
       start: ms | null, resourceId: "chair" | null,        the time they picked
       was: ms | null,                  the time they had picked for another service
       taken: [slots] | null,           the next free times, after someone else took the one they wanted
       said: words | null,              what went wrong a moment ago
       token: "..." | null }            of the booking, once the shop keeps the time for them

   page.go(change, how)   puts the change into the view, writes the browser history and draws again
   page.open(view)        goes to another view
   page.close()           puts the block away
   page.again()           something the block was waiting for has arrived: draws the same view again

   more, for a page with rows of its own
     title(view), facts(view)     what stands at the top of the block. Nothing: the service
     intro(view)                  pieces above the days
     visit(view)                  the visit that is being moved: { token, start, resourceId, lines, moved(booking) }
     steps: { name(view) }        the pieces of a step that is only on that page
     meet(view), holds(view)      the same as in book.js, for a payment step of the page's own */
(function () {
  "use strict";

  const Studio = window.Studio, core = Studio.core, el = Studio.el, word = Studio.word, problem = Studio.problem;
  const FRESH = 60 * 1000, AHEAD = 30, DAYS = 6;

  /* What the customer typed. It stays while they change their mind about the service or the time. */
  const known = core.recall("me") || {};
  const person = { name: known.name || "", email: known.email || "", phone: known.phone || "", note: "", remember: !!known.name, card: "" };

  function show(answer) {
    const as = Studio.pretend;
    if (as === "error") return { ok: false };
    if ((as === "full" || as === "none") && answer.days) {
      let first = as === "full";
      return Object.assign({}, answer, { days: answer.days.map(function (d) {
        if (!d.open || (as === "full" && !first)) return d;
        first = false;
        return Object.assign({}, d, { open: false, reason: "full" });
      }) });
    }
    return answer;
  }

  Studio.block = function (page, more) {
    /* Free times, kept for a minute so that going back and forth is instant. */
    let kept = {}, onList = {};
    const strips = {}, forget = function () { kept = {}; };
    let me = null;                                  // the client, when signed in
    core.on("booking", forget);
    core.on("catalog", forget);
    core.on("account", function () { me = null; });
    const booking = Studio.booking(page, { forget: forget, person: person });

    function ask(key, run) {
      const have = kept[key];
      if (have && core.time.now() - have.at < FRESH) return have.answer;
      const mine = kept[key] = { at: core.time.now(), answer: null };
      run().catch(function () { return { ok: false }; }).then(function (answer) {
        mine.answer = show(answer);
        if (kept[key] !== mine) return;
        const now = page.view();
        if (now && now.step === "when") page.again();        // the days are also looked up ahead, while nothing is waiting for them
        if (!mine.answer.ok) delete kept[key];               // a failure is shown once, and asked again the next time
      });
      return null;
    }

    /* What every question about free times carries. A visit that moves does not stand in its own way. */
    const moving = function (view) { return view.at === "visit" && more.visit ? more.visit(view) : null; };
    const lines = function (view) { const v = moving(view); return v ? v.lines : [{ id: view.id }]; };
    const query = function (view, rest) { const v = moving(view); return Object.assign({ lines: lines(view) }, v ? { moving: v.token, resourceId: v.resourceId || undefined } : {}, rest); };
    const about = function (view) { const v = moving(view); return v ? v.token : view.id; };
    const daysFor = function (view) { return ask("days " + about(view), function () { return core.days(query(view, { from: core.time.today(), count: AHEAD })); }); };
    const timesFor = function (view, date) { return ask("day " + about(view) + " " + date, function () { return core.slots(query(view, { date: date })); }); };

    function draw(view) {
      const s = Studio.service(view.id) || { id: view.id, name: "", minutes: 0, includes: [] };
      const draws = Object.assign({ what: what, when: when, who: who, pay: booking.pay, done: booking.done, sure: function (v) { return booking.sure(v, moving(v)); } }, more.steps);
      return [title(view, s), facts(view, s)].concat([].concat(draws[view.step](view, s)).flat()).filter(Boolean);
    }

    /* The row that was pressed is the title on a phone, so this one is only seen where the block stands apart from it. */
    function title(view, s) {
      const own = more.title && more.title(view);
      const p = view.at === "cuts" && Studio.photo(view.key), a = view.at === "ask" && Studio.answers().find(function (one) { return one.id === view.key; });
      return el("div", { class: "block-top" },
        el("h2", { class: "block-title" + (p || a || own ? "" : " is-name"), tabindex: -1, "data-title": true, "data-key": "title" }, own ? own : p ? p.look : a ? a.label : Studio.name(s.name)),
        el("button", { type: "button", class: "word", "data-key": "close", onclick: page.close }, "Close"));
    }

    function facts(view, s) {
      if (view.at === "visit" || view.at === "mine") return more.facts ? more.facts(view) : null;
      return el("p", { class: "facts", tabindex: -1 }, view.at === "prices" || view.at === "past" ? [Studio.price(s), ", ", Studio.long(s.minutes)] : Studio.line(s));
    }

    // ------------------------------------------------------------ what it is

    /* Looks up the days once the block has come to rest, so that the next press has them already. */
    let later = 0;
    function soon(view) {
      clearTimeout(later);
      if (!Studio.canBook()) return;
      const look = function () {
        const list = daysFor(view), first = list && list.ok && list.days.find(function (d) { return d.open; });
        if (first) timesFor(view, first.date);
      };
      later = setTimeout(function () { look(); later = setTimeout(look, 300); }, 450);
    }

    function what(view, s) {
      soon(view);
      const p = view.at === "cuts" && Studio.photo(view.key);
      return [
        p ? el("p", { class: "say" }, "Ask for: " + p.finish.charAt(0).toLowerCase() + p.finish.slice(1)) : say(view, s),
        p && p.note ? el("p", { class: "say" }, p.note) : null,
        Studio.canBook() ? null : el("p", { class: "say" }, "Online booking isn't open yet."),
        pair((Studio.canBook() ? [el("button", { type: "button", class: "main", "data-key": "times", onclick: function () { page.go({ step: "when", said: null }); } }, "Pick a time")] : []).concat(others(view, s))),
        p ? null : strip(view, s)
      ];
    }

    const pair = function (buttons) { return buttons.length ? el("div", { class: "pair" }, buttons) : null; };

    function say(view, s) {
      const a = view.at === "ask" && Studio.answers().find(function (one) { return one.id === view.key; });
      if (a) return el("p", { class: "say" }, Studio.say(a));
      const near = Studio.alike(s), own = s.includes.length ? s.includes.join(". ") + "." : core.shop.groupNotes[s.group] || "";
      // A sentence that opens with this service's own name already says what is in it.
      const whole = near && near.text.replace(/^A /, "").startsWith(Studio.short(s) + " ");
      return el("p", { class: "say" }, [whole ? "" : own, near ? near.text : ""].filter(Boolean).join(" "));
    }

    /* The ones it is mixed up with. An answer that has its own row is gone to; anything else changes in place. */
    function others(view, s) {
      const all = Studio.answers(), a = all.find(function (one) { return view.at === "ask" ? one.id === view.key : one.services.includes(s.id); });
      const p = view.at === "cuts" && Studio.photo(view.key), near = Studio.alike(s);
      const ids = view.at === "ask" ? a.services : p ? p.options : near ? [near.service.id] : a ? a.services : [];
      return ids.filter(function (id) { return id !== s.id && Studio.service(id); }).map(function (id) {
        const other = Studio.service(id), row = view.at === "ask" && id !== a.services[0] && all.find(function (one) { return one.services[0] === id; });
        return el("button", {
          type: "button", class: "other", "data-key": "other " + id,
          onclick: function () {
            if (view.at === "prices") return page.open({ at: "prices", key: id, id: id, step: "when" });
            if (row) return page.open({ at: "ask", key: row.id, id: id, step: "what", photo: keepPhoto(view.photo, id) });
            page.go({ id: id, photo: keepPhoto(view.photo, id), day: null, start: null, was: view.start || view.was, taken: null, said: null });
          }
        }, Studio.short(other) + (!other.priceCents && /^free\b/i.test(Studio.short(other)) ? "" : ", " + Studio.price(other)));
      });
    }

    const keepPhoto = function (id, service) { const p = id && Studio.photo(id); return p && p.options.includes(service) ? id : null; };

    // A photo with a note asks for something the menu does not have. It comes later.
    const fit = function (p, s) { return p.options.indexOf(s.id) + (p.note ? 1.5 : 0); };

    /* The shop's photos of this service, the ones that suit it best first. The same strip is used again, so it never loads twice. */
    function strip(view, s) {
      const list = (core.shop.photos || []).filter(function (p) { return p.options.includes(s.id); })
        .sort(function (a, b) { return fit(a, s) - fit(b, s); });
      if (!list.length) return null;
      const made = strips[s.id] = strips[s.id] || makeStrip(list);
      made.press(view.photo);
      return made.node;
    }

    function makeStrip(list) {
      const row = el("ul", { class: "strip", "aria-label": "Cuts from the chair" }, list.map(function (p) {
        return el("li", {}, el("button", {
          type: "button", class: "shot", "data-photo": p.id, "aria-pressed": "false", "aria-label": "Like this one: " + p.look,
          onclick: function (event) {
            const on = event.currentTarget.getAttribute("aria-pressed") !== "true";
            press(on ? p.id : null);
            page.go({ photo: on ? p.id : null }, { still: true });
          }
        }, Studio.picture(p, "(min-width: 56.25em) 160px, 150px", { alt: p.finish }), el("span", { class: "shot-said" }, "Like this one")));
      }));
      const by = function (way) { return function () { row.scrollBy({ left: way * 2 * (row.children[0].offsetWidth + 8), behavior: window.CoreKit.still() ? "auto" : "smooth" }); }; };
      const back = el("button", { type: "button", class: "word", onclick: by(-1) }, "Earlier"), on = el("button", { type: "button", class: "word", onclick: by(1) }, "More");
      const turn = el("div", { class: "strip-turn" }, back, on), node = el("div", { class: "strip-box" }, row, turn);
      let at = 0, wait = 0;
      function ends() {
        turn.hidden = row.scrollWidth <= row.clientWidth + 1;
        back.disabled = row.scrollLeft < 4;
        on.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 4;
      }
      row.addEventListener("scroll", function () { at = row.scrollLeft; cancelAnimationFrame(wait); wait = requestAnimationFrame(ends); }, { passive: true });
      new ResizeObserver(function () { if (row.isConnected) { row.scrollLeft = at; ends(); } }).observe(row);
      function press(id) { row.querySelectorAll(".shot").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.photo === id)); }); }
      return { node: node, press: press };
    }

    // ------------------------------------------------------------ when

    function when(view, s) {
      const first = view.at !== "ask" && view.at !== "cuts", visit = moving(view);
      const head = function (text) { return el("h3", { class: "ask", tabindex: -1, "data-head": true, "data-key": "head" }, text); };
      const foot = function (another) { return [view.at === "prices" ? pair(others(view, s)) : null, el("div", { class: "foot-words" }, another, word(first ? "Close" : "Back", "back", first ? page.close : function () { page.go({ step: "what" }); }))]; };
      const intro = view.at === "prices" ? [say(view, s)] : more.intro ? more.intro(view) : [];
      if (!Studio.canBook()) return intro.concat([el("p", { class: "say", "data-head": true, "data-key": "head", tabindex: -1 }, "Online booking isn't open yet."), foot()]);
      if (view.taken) return [
        head("Which time?"), problem(view.said || "That time was just taken. " + (view.taken.length > 1 ? "These are the next ones." : "This is the next one.")),
        el("ul", { class: "next" }, view.taken.map(function (slot) { return el("li", {}, time(view, slot, Studio.inFull(slot.start))); })),
        foot(word("Every day", "every", function () { page.go({ taken: null, said: null, day: null }); }))];

      const said = view.said ? problem(view.said) : view.was && !view.start && !visit ? stillFits(view, s) : null;
      const found = daysFor(view), only = s.only && s.only.days;
      if (!found) return intro.concat([head("Which day?"), said, Studio.sampleTimes(), el("p", { class: "say wait", role: "status" }, "Looking for free days"), foot()]);
      if (!found.ok) return intro.concat([head("Which day?"), failed(), foot()]);
      const list = found.days.filter(function (d) { return d.open || d.reason === "full"; }), open = list.find(function (d) { return d.open; });
      if (!open) return intro.concat([head("Which day?"), said, el("p", { class: "say" }, "Nothing is free in the next " + AHEAD + " days."),
        list.length && !visit ? waiting(s, list[0].date, list[list.length - 1].date) : null, foot()]);

      const day = list.find(function (d) { return d.date === view.day; }) || open, shown = list.slice(0, Math.max(view.days || DAYS, list.indexOf(day) + 1));
      return intro.concat([
        head("Which day?"), said, Studio.sampleTimes(),
        el("ul", { class: "days" }, shown.map(function (d) {
          const on = d === day;
          return el("li", { class: "day" + (on ? " is-on" : ""), "data-moves": "day " + d.date },
            el("button", { type: "button", class: "day-go", "aria-expanded": String(on), "data-key": d.date, onclick: function () { page.go({ day: d.date, said: null }); } },
              Studio.dayName(d.date), d.open ? null : el("span", { class: "day-full" }, "Full")),
            on ? d.open ? times(view, s, d) : [el("p", { class: "say" }, "Every time is taken on this day."), visit ? null : waiting(s, d.date)] : null);
        })),
        only && only.length === 1 ? el("p", { class: "aside", "data-moves": "only" }, core.time.label(core.time.toMs(day.date, 720), "weekday") + "s only.") : null,
        foot(shown.length < list.length ? word("Later days", "later", function () { page.go({ days: shown.length + DAYS, day: day.date }); }) : null)
      ]);
    }

    /* They had picked a time, and then another service. It may be too long for that gap. */
    function stillFits(view, s) {
      const got = timesFor(view, core.time.parts(view.was).date), name = Studio.at(view.was).replace(/^./, function (c) { return c.toUpperCase(); });
      if (!got || !got.ok) return null;
      const slot = got.slots.find(function (one) { return one.start === view.was; });
      return slot ? el("p", { class: "say keep" }, name + " works for this one too. ", word("Keep it", "keep", function () { pick(slot); }, { "aria-label": "Keep " + name }))
        : problem(name + " doesn't fit " + Studio.short(s) + ". Pick another time.");
    }

    const pick = function (slot) {
      page.go({ step: page.view().at === "visit" ? "sure" : "who", start: slot.start, resourceId: slot.resourceId, day: core.time.parts(slot.start).date, taken: null, said: null, was: null, token: null });
    };

    function times(view, s, d) {
      const got = timesFor(view, d.date), visit = moving(view);
      if (!got) return el("p", { class: "say wait", role: "status" }, "Looking for free times");
      if (!got.ok) return failed();
      const parts = [["Morning", 0, 720], ["Afternoon", 720, 1020], ["Evening", 1020, 2880]].map(function (part) {
        return [part[0], got.slots.filter(function (slot) { if (visit && slot.start === visit.start) return false; const m = core.time.parts(slot.start).minutes; return m >= part[1] && m < part[2]; })];
      });
      if (!parts.some(function (part) { return part[1].length; })) return el("p", { class: "say" }, visit ? "No other time is free on this day." : "The last time on this day was just taken.");
      return parts.filter(function (part) { return part[1].length; }).map(function (part) {
        return el("div", { class: "times", role: "group", "aria-label": part[0] }, el("p", { class: "times-part" }, part[0]),
          el("div", { class: "times-list" }, part[1].map(function (slot) { return time(view, slot, core.time.label(slot.start, "time").replace(/\s?[AP]M$/i, "")); })));
      });
    }

    function time(view, slot, text) {
      return el("button", {
        type: "button", class: "time", "aria-pressed": String(slot.start === view.start), "data-key": "t" + slot.start, "aria-label": core.time.label(slot.start, "full"),
        onclick: function () { pick(slot); }
      }, text);
    }

    function failed() {
      return el("div", {}, problem(navigator.onLine === false ? "No signal, so the times didn't load." : "The times didn't load."), word("Try again", "retry", function () { forget(); page.again(); }));
    }

    /* A place on the list, for a day that is full or, with a second date, for any day up to it. */
    function waiting(s, date, until) {
      const key = s.id + date + (until || ""), what = until ? "in the next " + AHEAD + " days" : "on " + Studio.dayName(date);
      const done = function () {
        return [el("p", { class: "say", role: "status" }, "You're on the list. We'll email you if a time opens " + what + "."),
          core.mode === "demo" ? el("p", { class: "aside" }, "Preview. This is not sent to the shop. In the real one a link to your place on the list comes by email. ",
            el("a", { class: "word", href: core.shop.links.manage + "#w=" + onList[key] }, "Open it here"), ".") : ""];
      };
      if (onList[key]) return el("div", { class: "fields" }, done());
      const said = el("div", { "aria-live": "polite" }), idem = core.idem();
      const form = el("form", { class: "fields", novalidate: true }, el("p", { class: "say" }, "Tell me if a time opens " + what + "."),
        input("name", "Name", { autocomplete: "name", id: "wait-name" }), input("email", "Email", { type: "email", autocomplete: "email", inputmode: "email", id: "wait-email" }),
        el("button", { type: "submit", class: "main", "data-key": "wait" }, "Tell me"), said);
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (!checked(form)) return;
        const button = form.querySelector("[type=submit]");
        if (button.disabled) return;
        button.disabled = true;
        const answer = await core.wait.join({ lines: [{ id: s.id }], date: date, until: until, client: { name: person.name.trim(), email: person.email.trim() }, idem: idem });
        button.disabled = false;
        if (!answer.ok) {
          const free = answer.error.slots;             // something opened while they were typing
          if (free && free.length) { forget(); return page.go({ taken: free, said: "There is a free time already." }); }
          return markField(form, answer.error) || said.replaceChildren(problem(answer.error.message));
        }
        onList[key] = answer.token;
        form.replaceChildren(...done());
      });
      return form;
    }

    // ------------------------------------------------------------ who

    /* The cards of a client who is signed in, and always the way to use another one. */
    function cardsOf(client) {
      const cards = client.cards.filter(function (card) { return !card.expired; }), known = cards.some(function (card) { return card.id === person.card; });
      if (!known && person.card !== "new") person.card = cards.length ? (cards.find(function (card) { return card.isDefault; }) || cards[0]).id : "new";
      return cards;
    }

    function who(view, s) {
      const quote = core.local.quote({ kind: "booking", lines: lines(view), slot: { start: view.start, resourceId: view.resourceId } });
      const chosen = el("div", { class: "chosen" },
        el("h3", { class: "ask", tabindex: -1, "data-head": true, "data-key": "head" }, Studio.inFull(view.start)),
        word("Change", "change", view.at === "wait" ? page.close : function () { page.go({ step: "when", said: null }); }, { "aria-label": "Change the time" }));
      if (!quote.ok) return [chosen, problem(quote.error.message)];
      if (core.account.signedIn() && !me) {
        Studio.client().then(function (found) { me = found || { client: null, cards: [] }; const now = page.view(); if (now && now.step === "who") page.redraw(); });
        return [chosen, el("p", { class: "say wait", role: "status" }, "One moment")];
      }
      if (core.parts.load) core.parts.load();               // the payment step is next

      const p = view.photo && Studio.photo(view.photo), said = el("div", { "aria-live": "assertive" }, view.said ? problem(view.said) : null);
      const client = me && me.client, pays = quote.policy.needsCard || quote.dueNowCents > 0, cards = client && pays ? cardsOf(me) : [];
      const button = el("button", { type: "submit", class: "main", "data-key": "book" });
      const label = function () { button.textContent = quote.dueNowCents ? "Pay " + core.money(quote.dueNowCents) + " and book" : pays && !(cards.length && person.card !== "new") ? "Save card and book" : "Book it"; };
      const terms = [quote.policy.sentences.now, quote.policy.sentences.later, quote.policy.sentences.cancel].filter(Boolean);
      const form = el("form", { class: "fields", novalidate: true },
        p ? el("div", { class: "like" }, Studio.picture(p, "72px", { alt: "", loading: "eager" }), el("p", {}, el("b", {}, "Like this one"), el("br"), p.look),
          word("Remove", "remove", function () { page.go({ photo: null }); }, { "aria-label": "Remove the photo" })) : null,
        client ? el("p", { class: "say as-who" }, "Booking as " + client.name + ", " + client.email + ". ", word("Not you?", "out", async function () { await core.account.out(); me = null; page.redraw(); }, { "aria-label": "Not you? Sign out" })) : [
          input("name", "Name", { autocomplete: "name", autocapitalize: "words", enterkeyhint: "next" }),
          input("email", "Email", { type: "email", autocomplete: "email", inputmode: "email", enterkeyhint: "next" }),
          input("phone", "Phone (optional)", { type: "tel", autocomplete: "tel", inputmode: "tel", enterkeyhint: "next" })],
        input("note", "Anything the barber should know? (optional)", { autocomplete: "off", maxlength: 300, enterkeyhint: "done" }),
        client ? null : el("label", { class: "tick" }, el("input", { type: "checkbox", name: "remember", "data-key": "remember", checked: person.remember, onchange: function (e) { person.remember = e.target.checked; } }), "Remember me on this device"),
        cards.length ? el("fieldset", { class: "cards" }, el("legend", {}, "Which card?"),
          cards.map(function (card) { return [card.id, Studio.cardName(card)]; }).concat([["new", "Another card"]]).map(function (one) {
            return el("label", { class: "tick" }, el("input", { type: "radio", name: "card", value: one[0], "data-key": "card " + one[0], checked: person.card === one[0], onchange: function () { person.card = one[0]; label(); } }), one[1]);
          })) : null,
        el("div", { class: "terms" }, terms.map(function (one) { return el("p", {}, one); }), pays ? Studio.sampleTerms() : null),
        button, said);
      label();

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!client && !checked(form)) return;
        booking.send(page.view(), {
          lines: lines(view), slot: { start: view.start, resourceId: view.resourceId },
          client: client ? undefined : { name: person.name.trim(), email: person.email.trim(), phone: person.phone.trim() || undefined },
          note: [p ? "Like this one: " + p.look + "." : "", person.note.trim()].filter(Boolean).join(" ") || undefined,
          cardId: cards.length && person.card !== "new" ? person.card : undefined,
          agreed: true
        }, {
          button: button, field: function (error) { return markField(form, error); },
          say: function (text) { said.replaceChildren(text ? problem(text) : ""); }
        });
      });
      return [chosen, form];
    }

    return {
      draw: draw, forget: forget,
      meet: function (view) { booking.meet(view); if (more.meet) more.meet(view); },
      holds: function (view) { return booking.holds(view) || !!more.holds && more.holds(view); },
      unmount: function () { booking.unmount(); if (more.meet) more.meet(null); }
    };
  };

  // -------------------------------------------------------------- fields

  function input(field, label, set) {
    const id = (set && set.id) || "who-" + field;
    return el("div", { class: "field" + (field === "note" ? " field--long" : "") }, el("label", { for: id }, label),
      el("input", Object.assign({ type: "text", name: field, value: person[field], "data-key": id, oninput: function (e) { person[field] = e.target.value; clear(e.target); } }, set, { id: id })));
  }

  function clear(node) {
    const note = node.parentNode.querySelector(".problem");
    if (note) note.remove();
    node.removeAttribute("aria-invalid");
    node.removeAttribute("aria-describedby");
  }

  /* What is wrong with a field, in words, under it. */
  function mark(node, text) {
    const id = node.id + "-wrong";
    clear(node);
    node.setAttribute("aria-invalid", "true");
    node.setAttribute("aria-describedby", id);
    node.after(el("p", { class: "problem", id: id }, text));
    return node;
  }

  /* A refusal of the shop about one field, beside that field. */
  function markField(form, error) {
    const node = error.field && form.elements[String(error.field).split(".").pop()];
    if (!node || !node.id) return false;
    mark(node, error.message).focus();
    return true;
  }

  /* Name and email. The core checks everything again. */
  function checked(form) {
    const wrong = [["name", person.name.trim(), "Please add your name."],
      ["email", /^\S+@\S+\.\S+$/.test(person.email.trim()), person.email.trim() ? "That email doesn't look complete." : "Please add your email, so we can send you the details."]]
      .filter(function (rule) { return !rule[1]; }).map(function (rule) { return mark(form.elements[rule[0]], rule[2]); });
    if (wrong.length) wrong[0].focus();
    return !wrong.length;
  }

  Studio.mark = mark;
})();
