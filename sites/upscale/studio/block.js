/* What is written in the olive block: the answer, then the days and times, then who it is for.

     Studio.block(page).draw(view)    the pieces of the block for a view, in order. Drawn from the view and nothing else

   view, one plain object (app.js holds the only one):
     { at: "ask" | "prices" | "cuts",   where on the page the block stands
       key: "cut-beard",                the answer, the service or the photo it stands on
       id: "haircut-beard",             the service
       step: "what" | "when" | "who",
       photo: "high-fade" | null,       "like this one"
       day: "2027-01-05" | null,        the day that is open. null: the first one with room
       days: 6,                         how many days are listed
       start: ms | null, resourceId: "chair" | null,        the time they picked
       taken: [slots] | null }          the next free times, after someone else took the one they wanted

   page.go(change, how)   puts the change into the view, writes the browser history and draws again
   page.open(view)        goes to another view
   page.close()           puts the block away
   page.again()           something the block was waiting for has arrived: draws the same view again

   Studio.commit, at the end of this file, is where a choice becomes a booking. */
(function () {
  "use strict";

  const Studio = window.Studio, core = Studio.core, el = Studio.el;
  const FRESH = 60 * 1000, AHEAD = 30, DAYS = 6;

  /* What the customer typed. It stays while they change their mind about the service or the time. */
  const known = core.recall("me") || {};
  const person = { name: known.name || "", email: known.email || "", phone: known.phone || "", note: "", remember: !!known.name };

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

  Studio.block = function (page) {
    /* Free times, kept for a minute so that going back and forth is instant. */
    let kept = {}, attempt = { for: "", idem: "" }, onList = {};
    const strips = {};
    core.on("booking", function () { kept = {}; });
    core.on("catalog", function () { kept = {}; });

    function ask(key, run) {
      const have = kept[key];
      if (have && core.time.now() - have.at < FRESH) return have.answer;
      const mine = kept[key] = { at: core.time.now(), answer: null };
      run().catch(function () { return { ok: false }; }).then(function (answer) {
        mine.answer = show(answer);
        if (kept[key] !== mine) return;
        page.again();
        if (!mine.answer.ok) delete kept[key];               // a failure is shown once, and asked again the next time
      });
      return null;
    }

    const lines = function (id) { return [{ id: id }]; };
    const daysFor = function (id) { return ask("days " + id, function () { return core.days({ lines: lines(id), from: core.time.today(), count: AHEAD }); }); };
    const timesFor = function (id, date) { return ask("day " + id + " " + date, function () { return core.slots({ lines: lines(id), date: date }); }); };
    const word = function (text, key, run) { return el("button", { type: "button", class: "word", "data-key": key, onclick: run }, text); };

    function draw(view) {
      const s = Studio.service(view.id);
      const parts = view.step === "who" ? who(view, s) : view.step === "when" ? when(view, s) : what(view, s);
      return [title(view, s), facts(view, s)].concat(parts.flat()).filter(Boolean);
    }

    /* The row that was pressed is the title on a phone, so this one is only seen where the block stands apart from it. */
    function title(view, s) {
      const p = view.at === "cuts" && Studio.photo(view.key), a = view.at === "ask" && Studio.answers().find(function (one) { return one.id === view.key; });
      return el("div", { class: "block-top" },
        el("h2", { class: "block-title" + (p || a ? "" : " is-name"), tabindex: -1, "data-title": true, "data-key": "title" }, p ? p.look : a ? a.label : Studio.name(s.name)),
        el("button", { type: "button", class: "word", "data-key": "close", onclick: page.close }, "Close"));
    }

    function facts(view, s) {
      return el("p", { class: "facts", tabindex: -1 }, view.at === "prices" ? [Studio.price(s), ", ", Studio.long(s.minutes)] : Studio.line(s));
    }

    // ------------------------------------------------------------ what it is

    /* Looks up the days once the block has come to rest, so that the next press has them already. */
    let later = 0;
    function soon(id) {
      clearTimeout(later);
      if (!Studio.canBook()) return;
      const look = function () {
        const list = daysFor(id), first = list && list.ok && list.days.find(function (d) { return d.open; });
        if (first) timesFor(id, first.date);
      };
      later = setTimeout(function () { look(); later = setTimeout(look, 300); }, 450);
    }

    function what(view, s) {
      soon(s.id);
      const p = view.at === "cuts" && Studio.photo(view.key);
      return [
        p ? el("p", { class: "say" }, "Ask for: " + p.finish.charAt(0).toLowerCase() + p.finish.slice(1)) : say(view, s),
        p && p.note ? el("p", { class: "say" }, p.note) : null,
        Studio.canBook() ? null : el("p", { class: "say" }, "Online booking isn't open yet."),
        pair((Studio.canBook() ? [el("button", { type: "button", class: "main", "data-key": "times", onclick: function () { page.go({ step: "when" }); } }, "Pick a time")] : []).concat(others(view, s))),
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
            page.go({ id: id, photo: keepPhoto(view.photo, id), day: null, start: null, taken: null });
          }
        }, Studio.short(other) + ", " + Studio.price(other));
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
      const head = function (text) { return el("h3", { class: "ask", tabindex: -1, "data-head": true, "data-key": "head" }, text); };
      const foot = function (more) { return [view.at === "prices" ? pair(others(view, s)) : null, el("div", { class: "foot-words" }, more, word(view.at === "prices" ? "Close" : "Back", "back", view.at === "prices" ? page.close : function () { page.go({ step: "what" }); }))]; };
      const intro = view.at === "prices" ? [say(view, s)] : [];
      if (!Studio.canBook()) return intro.concat([el("p", { class: "say", "data-head": true, "data-key": "head", tabindex: -1 }, "Online booking isn't open yet."), foot()]);
      if (view.taken) return [
        head("Which time?"), problem("That time was just taken. " + (view.taken.length > 1 ? "These are the next ones." : view.taken.length ? "This is the next one." : "")),
        el("ul", { class: "next" }, view.taken.map(function (slot) { return el("li", {}, time(view, slot, Studio.dayName(core.time.parts(slot.start).date) + " at " + core.time.label(slot.start, "time"))); })),
        foot(word("Every day", "every", function () { page.go({ taken: null, day: null }); }))];

      const found = daysFor(s.id), only = s.only && s.only.days;
      if (!found) return intro.concat([head("Which day?"), Studio.sampleTimes(), el("p", { class: "say wait", role: "status" }, "Looking for free days"), foot()]);
      if (!found.ok) return intro.concat([head("Which day?"), failed(), foot()]);
      const list = found.days.filter(function (d) { return d.open || d.reason === "full"; }), open = list.find(function (d) { return d.open; });
      if (!open) return intro.concat([head("Which day?"), el("p", { class: "say" }, "Nothing is free in the next " + AHEAD + " days."),
        list.length ? waiting(s, list[0].date, list[list.length - 1].date) : null, foot()]);

      const day = list.find(function (d) { return d.date === view.day; }) || open, shown = list.slice(0, Math.max(view.days || DAYS, list.indexOf(day) + 1));
      return intro.concat([
        head("Which day?"), Studio.sampleTimes(),
        el("ul", { class: "days" }, shown.map(function (d) {
          const on = d === day;
          return el("li", { class: "day" + (on ? " is-on" : ""), "data-moves": "day " + d.date },
            el("button", { type: "button", class: "day-go", "aria-expanded": String(on), "data-key": d.date, onclick: function () { page.go({ day: d.date }); } },
              Studio.dayName(d.date), d.open ? null : el("span", { class: "day-full" }, "Full")),
            on ? d.open ? times(view, s, d) : [el("p", { class: "say" }, "Every time is taken on this day."), waiting(s, d.date)] : null);
        })),
        only && only.length === 1 ? el("p", { class: "aside", "data-moves": "only" }, core.time.label(core.time.toMs(day.date, 720), "weekday") + "s only.") : null,
        foot(shown.length < list.length ? word("Later days", "later", function () { page.go({ days: shown.length + DAYS, day: day.date }); }) : null)
      ]);
    }

    function times(view, s, d) {
      const got = timesFor(s.id, d.date);
      if (!got) return el("p", { class: "say wait", role: "status" }, "Looking for free times");
      if (!got.ok) return failed();
      const parts = [["Morning", 0, 720], ["Afternoon", 720, 1020], ["Evening", 1020, 2880]].map(function (part) {
        return [part[0], got.slots.filter(function (slot) { const m = core.time.parts(slot.start).minutes; return m >= part[1] && m < part[2]; })];
      });
      return parts.filter(function (part) { return part[1].length; }).map(function (part) {
        return el("div", { class: "times", role: "group", "aria-label": part[0] }, el("p", { class: "times-part" }, part[0]),
          el("div", { class: "times-list" }, part[1].map(function (slot) { return time(view, slot, core.time.label(slot.start, "time").replace(/\s?[AP]M$/i, "")); })));
      });
    }

    function time(view, slot, text) {
      return el("button", {
        type: "button", class: "time", "aria-pressed": String(slot.start === view.start), "data-key": "t" + slot.start, "aria-label": core.time.label(slot.start, "full"),
        onclick: function () { page.go({ step: "who", start: slot.start, resourceId: slot.resourceId, day: core.time.parts(slot.start).date, taken: null }); }
      }, text);
    }

    function failed() {
      return el("div", {}, problem("The times didn't load."), word("Try again", "retry", function () { kept = {}; page.again(); }));
    }

    /* A place on the list, for a day that is full or, with a second date, for any day up to it. */
    function waiting(s, date, until) {
      const key = s.id + date + (until || ""), what = until ? "in the next " + AHEAD + " days" : "on " + Studio.dayName(date);
      const done = function () {
        return [el("p", { class: "say", role: "status" }, "You're on the list. We'll email you if a time opens " + what + "."),
          core.mode === "demo" ? el("p", { class: "aside" }, "Preview. This is not sent to the shop.") : ""];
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
        button.disabled = true;
        const answer = await core.wait.join({ lines: lines(s.id), date: date, until: until, client: { name: person.name.trim(), email: person.email.trim() }, idem: idem });
        button.disabled = false;
        if (!answer.ok) return said.replaceChildren(problem(answer.error.message));
        onList[key] = true;
        form.replaceChildren(...done());
      });
      return form;
    }

    // ------------------------------------------------------------ who

    function who(view, s) {
      const quote = core.local.quote({ kind: "booking", lines: lines(s.id), slot: { start: view.start, resourceId: view.resourceId } });
      const chosen = el("div", { class: "chosen" },
        el("h3", { class: "ask", tabindex: -1, "data-head": true, "data-key": "head" }, Studio.dayName(core.time.parts(view.start).date) + " at " + core.time.label(view.start, "time")),
        word("Change", "change", function () { page.go({ step: "when" }); }));
      if (!quote.ok) return [chosen, problem(quote.error.message)];

      const p = view.photo && Studio.photo(view.photo), said = el("div", { "aria-live": "assertive" });
      const button = el("button", { type: "submit", class: "main", "data-key": "book" },
        quote.dueNowCents ? "Pay " + core.money(quote.dueNowCents) + " and book" : quote.policy.needsCard ? "Save card and book" : "Book it");
      const terms = [quote.policy.sentences.now, quote.policy.sentences.later, quote.policy.sentences.cancel].filter(Boolean);
      const form = el("form", { class: "fields", novalidate: true },
        p ? el("div", { class: "like" }, Studio.picture(p, "72px", { alt: "", loading: "eager" }), el("p", {}, el("b", {}, "Like this one"), el("br"), p.look),
          word("Remove", "remove", function () { page.go({ photo: null }); })) : null,
        input("name", "Name", { autocomplete: "name" }),
        input("email", "Email", { type: "email", autocomplete: "email", inputmode: "email" }),
        input("phone", "Phone (optional)", { type: "tel", autocomplete: "tel", inputmode: "tel" }),
        input("note", "Anything the barber should know? (optional)", { autocomplete: "off", maxlength: 300 }),
        el("label", { class: "tick" }, el("input", { type: "checkbox", name: "remember", checked: person.remember, onchange: function (e) { person.remember = e.target.checked; } }), "Remember me on this device"),
        el("div", { class: "terms" }, terms.map(function (one) { return el("p", {}, one); }), quote.policy.needsCard || quote.dueNowCents ? Studio.sampleTerms() : null),
        button, said);

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!checked(form)) return;
        const mine = [s.id, view.start].join(" ");
        if (attempt.for !== mine) attempt = { for: mine, idem: core.idem() };
        Studio.commit({
          lines: lines(s.id), slot: { start: view.start, resourceId: view.resourceId },
          client: { name: person.name.trim(), email: person.email.trim(), phone: person.phone.trim() || undefined },
          note: [p ? "Like this one: " + p.look + "." : "", person.note.trim()].filter(Boolean).join(" ") || undefined,
          agreed: true, idem: attempt.idem
        }, {
          view: view, quote: quote, remember: person.remember, form: form, button: button,
          say: function (text) { said.replaceChildren(text ? problem(text) : ""); },
          taken: function (slots) { kept = {}; page.go({ step: "when", start: null, day: null, taken: slots }); }
        });
      });
      return [chosen, form];
    }

    return { draw: draw };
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

  /* Name and email, in words, beside the field. The core checks everything again. */
  function checked(form) {
    const wrong = [["name", person.name.trim(), "Please add your name."],
      ["email", /^\S+@\S+\.\S+$/.test(person.email.trim()), person.email.trim() ? "That email doesn't look complete." : "Please add your email, so we can send you the details."]]
      .filter(function (rule) { return !rule[1]; })
      .map(function (rule) {
        const node = form.elements[rule[0]], id = node.id + "-wrong";
        clear(node);
        node.setAttribute("aria-invalid", "true");
        node.setAttribute("aria-describedby", id);
        node.after(el("p", { class: "problem", id: id }, rule[2]));
        return node;
      });
    if (wrong.length) wrong[0].focus();
    return !wrong.length;
  }

  function problem(text) { return el("p", { class: "problem", role: "alert" }, text); }

  /* The one place where a choice becomes a booking.
       draft   what core.book.start takes: lines, slot, client, note, agreed, idem. idem stays the same while the
               service and the time do, so pressing twice books once
       block   { view, quote, remember, form, button, say(text), taken(slots) }: the block it came from.
               say("") clears the line under the button. taken(slots) goes back to the times and offers these */
  Studio.commit = async function (draft, block) {
    if (Studio.pretend === "taken") {
      const next = await core.next({ lines: draft.lines, count: 3, scan: 14 });
      return block.taken(next.ok ? next.slots : []);
    }
    block.say("This preview stops here. Nothing was sent, booked or charged.");
  };
})();
