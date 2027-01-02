/* A booking from the day to the confirmation, as one block that changes in place: the month and its free times, who is
   coming, paying, and what was booked. It brings the order, the words, the keyboard, the Back button and every refusal.
   It has no colors and no layout: each site styles it. Load it after core.js and calendar.js (and kit/move.js, if the site
   has it: then the steps change with CoreKit.swap).

     const book = CoreKit.book(box, {
       core,
       lines: () => [{ id, qty: 1, options: [], variants: {} }],   what is booked, as it is chosen right now
       resource: () => null,                                       only this person or place, or null for any
       recap: () => ["Inside and out", "SUV"],                     what it is in words, over the later steps
       ask: () => [{ id, label, type, required }],                 more questions than name, email and phone. They go along as `answers`
       extra: (args) => args,                                      change what is sent: vehicle, address, note
       start: core.book.start,                                     or another *.start, for what has no time (times: false)
       what: "booking", times: true, level: 3, words: {...},
       pay: {...}, done: (box, made, token) => ...                 options for core.parts.pay, and a last page of the site's own
       on: (what, detail) => ...                                   "step" (its name), "slot", "day", "done", "restart"
     })
     book.show(slot)      the times, and with a slot straight to who is coming
     book.fresh()         what is booked was changed: ask for the free times again
     book.step()          "when", "who", "pay" or "done"
     book.resume()        once at load, for who comes back from a bank's own page. -> true when there was something

   Hooks: k-book (data-step), k-book__head, __title, __recap, __change, __body, __say (what just happened, spoken), __error.
   when: __month (the c-cal), __day, __day-name, __note, __slots, __slot, __slot-time (__half: AM or PM), __later (a button to a
   later day), __wait. who: __form, __fields (the c-fields), __keep, __terms, __sum, __go. done: __when, __what, __links. */
(function (root) {
  "use strict";

  const Kit = root.CoreKit = root.CoreKit || {};
  const WORDS = {
    when: "Pick a day and a time", who: "Who is coming", pay: "Payment", done: "You’re booked",
    change: "Change", loading: "Looking for free times", none: "Nothing is free on {day}.", next: "{day}", closed: "We’re closed on {day}.",
    broken: "The times did not load. Check your connection and try again.", again: "Try again", ahead: "Nothing is free in the next {days} days.",
    name: "Name", email: "Email", phone: "Phone", optional: "{label}, if you like", keep: "Remember me on this device",
    missing: "Please fill this in.", bad_email: "Please check the email.",
    go: "Book it", go_pay: "Go to payment", go_card: "Go to the card", busy: "One moment", free: "Free. Nothing to pay.",
    gone: "Someone just took {time}. These are still free.", price: "The price changed. Look at it once more, then press again.",
    count_one: "One free time on {day}.", count: "{count} free times on {day}.", full: "Full", off: "None free", shut: "Closed",
    wait: "Tell me if something opens", waiting: "We’ll email you if a time opens on {day}.", manage: "Move or cancel it", calendar: "Add to your calendar",
    mail: "We sent the details to {email}.", mail_demo: "On the live site the details come by email. Here is the page they link to:", restart: "Book another"
  };
  let counter = 0;

  Kit.book = function (box, given) {
    const doc = root.document, core = given.core, opts = Object.assign({ times: true, what: "booking", level: 3 }, given);
    const words = Object.assign({}, WORDS, given.words), id = "k-book-" + (counter += 1);
    const time = root.CoreEngine.time, tell = function (what, detail) { if (opts.on) opts.on(what, detail); };
    const say = function (key, values) { return String(words[key] || key).replace(/\{(\w+)\}/g, function (all, name) { return values && values[name] !== undefined ? values[name] : all; }); };
    const first = opts.times ? "when" : "who";
    const typed = Object.assign({ name: "", email: "", phone: "", answers: {}, keep: !!core.recall("me") }, core.recall("me"));
    let step = null, slot = null, date = null, idem = core.idem(), made = null, quote = null, asked = 0, depth = 0, cal = null, known = [], form = null, going = false, settled = null;

    function make(tag, name, inside) {
      const node = doc.createElement(tag);
      if (name) node.className = name.split(" ").map(function (one) { return one.startsWith("c-") || one.startsWith("is-") ? one : "k-book__" + one; }).join(" ");
      [].concat(inside === undefined || inside === null ? [] : inside).forEach(function (one) { if (one) node.append(one); });
      if (tag === "button") node.type = "button";
      return node;
    }
    function press(name, inside, task) { const node = make("button", name, inside); node.addEventListener("click", function () { task(node); }); return node; }

    const dayLong = function (ms) { return core.time.label(ms, "day"); };
    const noon = function (day) { return core.time.toMs(day, 720); };
    const dayName = function (day) { return day === core.time.today() ? "today" : day === time.addDays(core.time.today(), 1) ? "tomorrow" : dayLong(noon(day)); };
    const big = function (text) { return text.charAt(0).toUpperCase() + text.slice(1); };
    const clock = function (ms) { return core.time.label(ms, "time"); };
    const query = function (more) { return Object.assign({ lines: opts.lines(), resourceId: (opts.resource && opts.resource()) || undefined }, more); };

    /* ---------- the frame ---------- */

    const head = make("div", "head"), title = make("h" + opts.level, "title"), recap = make("div", "recap"), body = make("div", "body"), spoken = make("p", "say");
    title.id = id; title.tabIndex = -1;
    spoken.setAttribute("role", "status");
    box.classList.add("k-book");
    head.append(title, recap);
    box.replaceChildren(head, body, spoken);
    box.setAttribute("role", "group");
    box.setAttribute("aria-labelledby", id);

    function swap(change) { return Kit.swap && opts.swap !== false ? Kit.swap(change) : (change(), Promise.resolve()); }

    /* `quiet`: nobody asked for it, so the keyboard stays where it is. */
    function put(name, draw, quiet) {
      return swap(function () {
        step = name; box.dataset.step = name;
        title.textContent = words[name];
        spoken.textContent = "";
        drawRecap();
        body.replaceChildren();
        draw();
        if (!quiet) { title.focus({ preventScroll: true }); inView(); }
        tell("step", name);
      });
    }
    function inView() {
      const r = box.getBoundingClientRect(), edge = parseFloat(root.getComputedStyle(box).scrollMarginTop) || 0;
      if (r.top < edge - 2 || r.top > root.innerHeight * .55) box.scrollIntoView({ block: "start", behavior: Kit.still && Kit.still() ? "auto" : "smooth" });
    }
    function drawRecap() {
      const what = step === "when" ? [] : [].concat(opts.recap ? opts.recap() : []).filter(Boolean), when = slot && step !== "when" ? whenWords() : null;
      recap.replaceChildren.apply(recap, what.concat(when ? [when] : []).map(function (one) { const p = make("p"); p.append(one); return p; }));
      if (step === "who" && opts.times) recap.append(press("change", say("change"), function () { root.history.back(); }));
      recap.hidden = !recap.childNodes.length || step === "done";
    }
    function whenWords() { return big(dayName(core.time.parts(slot.start).date)) + ", " + clock(slot.start); }

    /* ---------- the month and the times ---------- */

    async function when(quiet) {
      let list, note, dayTitle;
      const more = make("div", "more");
      const isOld = (function () { const mine = asked += 1; return function () { return mine !== asked || step !== "when"; }; })();
      await put("when", function () {
        const last = time.addDays(core.time.today(), core.shop.booking.horizonDays);
        cal = root.CoreCalendar({ core: core, last: last, open: true, onPick: function (day) { pick(day, true); }, words: { full: words.full, closed: words.shut, off: words.off } });
        const month = make("div", "month", cal.node), day = make("div", "day");
        dayTitle = make("h" + Math.min(6, opts.level + 1), "day-name"); note = make("p", "note"); list = make("div", "slots");
        note.setAttribute("role", "status");
        day.append(dayTitle, note, list, more);
        body.append(month, day);
        list.classList.add("is-asking");
        if (known.length) cal.set(known);
      }, quiet);

      const days = await core.days(query({ count: core.shop.booking.horizonDays + 1 }));
      if (isOld()) return;
      if (!days.ok) return trouble();
      known = days.days.map(function (day) { return Object.assign({}, day, { why: day.open ? "" : day.reason === "closed" ? words.shut : day.reason === "full" ? words.full : words.off, pick: !day.open && !!day.message }); });
      cal.set(known);
      const open = days.days.filter(function (day) { return day.open; });
      if (!open.length) { dayTitle.textContent = ""; list.classList.remove("is-asking"); note.textContent = say("ahead", { days: core.shop.booking.horizonDays }); return; }
      const keep = date && open.find(function (day) { return day.date === date; });
      pick(keep ? date : open[0].date, false);

      function trouble() {
        list.classList.remove("is-asking"); list.replaceChildren();
        note.textContent = say("broken");
        more.replaceChildren(press("again", say("again"), function () { when(); }));
      }

      async function pick(day, byHand) {
        const mine = asked += 1;
        date = day; cal.choose(day);
        dayTitle.textContent = big(dayName(day));
        note.textContent = ""; more.replaceChildren();
        list.classList.add("is-asking");
        const got = await core.slots(query({ date: day }));
        if (mine !== asked || step !== "when") return;
        list.classList.remove("is-asking");
        if (!got.ok) return trouble();
        list.replaceChildren.apply(list, got.slots.map(slotButton));
        tell("day", { date: day, slots: got.slots });
        if (got.slots.length) { if (byHand) spoken.textContent = got.slots.length === 1 ? say("count_one", { day: dayName(day) }) : say("count", { count: got.slots.length, day: dayName(day) }); return; }
        note.textContent = got.message || say(got.reason === "closed" ? "closed" : "none", { day: dayName(day) });
        const later = known.find(function (one) { return one.open && one.date > day; }) || known.find(function (one) { return one.open; });
        if (later) more.append(press("later", say("next", { day: big(dayName(later.date)) }), function () { pick(later.date, true).then(function () { const b = list.querySelector("button"); if (b) b.focus(); }); }));
      }
    }

    function slotButton(one) {
      const at = clock(one.start).split(/\s/), half = make("span", "half", at[1] || "");
      const node = press("slot", [make("span", "slot-time", [at[0], at[1] ? "\u00a0" : "", at[1] ? half : null])], function () { take(one); });
      if (slot && slot.start === one.start) { node.classList.add("is-chosen"); node.setAttribute("aria-current", "true"); }
      return node;
    }

    function take(one) {
      slot = Object.assign({ date: date }, one);
      date = slot.date || date;
      tell("slot", slot);
      forward("who");
    }

    /* ---------- who is coming ---------- */

    function askQuote() { return core.local.quote({ kind: opts.what, lines: opts.lines(), slot: slot ? { start: slot.start, resourceId: slot.resourceId } : undefined }); }

    async function who(quiet, problem) {
      await core.parts.load();
      await put("who", function () {
        quote = askQuote();
        const fields = make("div", "fields"), error = make("p", "error"), keep = doc.createElement("input");
        const list = [
          { id: "name", type: "name", label: words.name, required: true, value: typed.name },
          { id: "email", type: "email", label: words.email, required: true, value: typed.email }
        ].concat(opts.phone === false ? [] : [{ id: "phone", type: "phone", label: words.phone, value: typed.phone }])
          .concat((opts.ask ? opts.ask() : []).map(function (one) { return Object.assign({ value: typed.answers[one.id] }, one); }));
        form = make("form", "form"); form.noValidate = true;
        form.setAttribute("aria-labelledby", id);
        error.setAttribute("role", "alert"); error.hidden = true;
        keep.type = "checkbox"; keep.checked = typed.keep;
        keep.addEventListener("change", function () { typed.keep = keep.checked; if (!keep.checked) core.forget("me"); });
        const sum = make("p", "sum"), terms = make("p", "terms"), go = make("button", "go");
        go.type = "submit";
        form.append(fields, make("label", "keep", [keep, make("span", null, words.keep)]), sum, terms, error, go);
        body.append(form);
        const part = core.parts.fields(fields, list, { level: opts.level + 1, text: { optional: words.optional, missing: words.missing, email: words.bad_email } });
        const inputs = fields.querySelectorAll("input:not([type=radio]):not([type=checkbox])");
        inputs.forEach(function (one, i) { one.setAttribute("enterkeyhint", i === inputs.length - 1 ? "done" : "next"); });
        paintSum();
        if (problem) tellError(problem);

        function paintSum() {
          if (!quote.ok) { sum.textContent = quote.error.message; return; }
          const p = quote.policy;
          sum.textContent = quote.totalCents ? core.money(quote.totalCents) : say("free");
          terms.textContent = quote.totalCents || p.needsCard ? [p.sentences.now, p.sentences.later, p.sentences.cancel].filter(Boolean).join(" ") : "";
          terms.hidden = !terms.textContent;
          go.textContent = quote.dueNowCents ? say("go_pay") : p.needsCard || quote.holdCents ? say("go_card") : say("go");
        }
        function tellError(text) { error.textContent = text; error.hidden = false; }

        form.addEventListener("submit", async function (event) {
          event.preventDefault();
          if (going) return;
          error.hidden = true;
          const now = part.read();
          Object.assign(typed, { name: now.name || "", email: now.email || "", phone: now.phone || "" });
          (opts.ask ? opts.ask() : []).forEach(function (one) { typed.answers[one.id] = now[one.id]; });
          if (!part.check()) return;
          if (typed.keep) core.remember("me", { name: typed.name, email: typed.email, phone: typed.phone }, { personal: true });
          const words0 = go.textContent;
          going = true; go.setAttribute("aria-disabled", "true"); go.textContent = say("busy");
          const client = { name: typed.name, email: typed.email }; if (typed.phone) client.phone = typed.phone;
          const answers = {}; Object.keys(typed.answers).forEach(function (key) { const v = typed.answers[key]; if (v !== undefined && v !== "" && v !== null) answers[key] = v; });
          let args = { lines: opts.lines(), client: client, agreed: true, quote: quote, idem: idem };
          if (slot) args.slot = { start: slot.start, resourceId: slot.resourceId };
          if (Object.keys(answers).length) args.answers = answers;
          if (opts.extra) args = opts.extra(args, now) || args;
          const answer = await (opts.start || core.book.start)(args);
          going = false; go.removeAttribute("aria-disabled"); go.textContent = words0;
          if (step !== "who") { if (answer.ok && answer.payment) core.pay.leave(answer); return; }
          if (answer.ok) { made = answer; if (answer.payment) return forward("pay"); return finish(answer, answer.token); }
          if (answer.error.field === "expectCents" && answer.error.quote) { quote = answer.error.quote; paintSum(); return tellError(say("price")); }
          if (answer.error.code === "slot_taken" || answer.error.field === "slot") { const was = clock(slot.start); slot = null; idem = core.idem(); await toWhen(say("gone", { time: was })); return; }
          if (!part.showError(answer.error)) { tellError(core.sentence(answer.error)); error.scrollIntoView({ block: "nearest" }); }
        });
      }, quiet);
    }

    async function toWhen(words_) {
      depth = Math.max(0, depth - 1); skip += 1; root.history.back();
      await when();
      if (words_) spoken.textContent = words_;
      const note = body.querySelector(".k-book__day"); if (words_ && note) note.prepend(make("p", "error", words_));
    }

    /* ---------- paying ---------- */

    async function pay(back) {
      const mine = made;
      await put("pay", function () {
        const place = make("div", "pay"); body.append(place);
        const go = function (answer) {
          const part = core.parts.pay(place, answer.payment, Object.assign({ quote: answer.quote, what: opts.what, token: answer.token, heading: false, focus: false, level: opts.level + 1,
            onRestart: function () { idem = core.idem(); made = null; backTo(); } }, opts.pay, { text: Object.assign({}, (opts.pay || {}).text) }));
          part.promise.then(function (paid) {
            if (!paid || mine !== made) return;
            if (paid.ok) { settled = made; finish(paid, answer.token); }
          });
        };
        go(back || made);
      });
    }

    /* ---------- the end ---------- */

    function finish(answer, token) {
      const entry = answer[opts.what] || answer.booking || answer.purchase || {};
      made = null; idem = core.idem();
      const count = depth; depth = 0;
      if (count) { skip += 1; root.history.go(-count); }              // Back leaves the page from here, it does not pay again
      put("done", function () {
        if (opts.done) opts.done(body, answer, token, { make: make, press: press, say: say, restart: restart });
        else {
          const at = entry.start || (slot && slot.start), links = make("p", "links");
          if (at) body.append(make("p", "when", [make("span", "when-day", big(dayName(core.time.parts(at).date || date))), " ", make("span", "when-time", clock(at))]));
          body.append(make("div", "what", [].concat(opts.recap ? opts.recap() : []).filter(Boolean).map(function (one) { const p = make("p"); p.append(one); return p; })));
          const manage = core.shop.links.manage || core.shop.links.account;
          if (core.mode === "demo") body.append(make("p", "mail", say("mail_demo")));
          else body.append(make("p", "mail", say("mail", { email: typed.email })));
          if (manage && token) { const a = make("a", "link", say("manage")); a.href = manage + "#m=" + token; links.append(a); }
          if (at && entry.ref) { const a = make("a", "link", say("calendar")); a.href = core.ics(entry, opts.calendar || {}); a.download = "visit.ics"; links.append(a); }
          links.append(press("link", say("restart"), restart));
          body.append(links);
          const line = core.previewLine(); if (line) body.append(make("p", "c-note c-note--preview", line));
        }
      });
      tell("done", { answer: answer, token: token, slot: slot });
      slot = null;
    }
    function restart() { slot = null; made = null; idem = core.idem(); tell("restart"); if (opts.times) when(); else who(); }

    /* ---------- Back and forward ---------- */

    let skip = 0;
    function forward(name) {
      depth += 1;
      root.history.pushState(Object.assign({}, root.history.state, { book: id, at: depth }), "");
      return name === "who" ? who() : pay();
    }
    function backTo() { root.history.back(); }
    async function leaving() {
      const was = made;
      made = null; idem = core.idem();
      const answer = was ? await core.pay.leave(was) : null;
      if (answer && answer.paid) { finish(answer.paid, was.token); return false; }
      return answer && answer.message ? answer.message : true;
    }
    root.addEventListener("popstate", async function () {
      if (skip) { skip -= 1; return; }
      const at = (root.history.state || {}).book === id ? root.history.state.at : 0;
      if (at >= depth) { if (at > depth) root.history.back(); return; }        // forward again: the step is not there any more
      depth = at;
      if (step === "pay") { const ok = await leaving(); if (ok) await who(false, typeof ok === "string" ? ok : ""); }
      else if (step === "who" && opts.times) when();
    });

    return {
      show: function (one) { if (one) { date = one.date || date; take(one); } else if (step === null || step === "done") { slot = null; return opts.times ? when(true) : who(true); } return null; },
      fresh: async function () {
        if (step === "when") return when(true);
        if (step === "who") { if (!opts.times) return who(true); slot = null; if (depth) { skip += 1; root.history.go(-depth); depth = 0; } return when(true); }
        if (step === "pay") { await leaving(); slot = null; if (depth) { skip += 1; root.history.go(-depth); depth = 0; } return opts.times ? when(true) : who(true); }
        if (step === "done" || step === null) return opts.times ? when(true) : who(true);
        return null;
      },
      step: function () { return step; },
      slot: function () { return slot; },
      resume: async function () {
        const back = await core.pay.resume();
        if (!back || !back.ok) return back || null;
        finish(back, back.token || null);
        return back;
      }
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
