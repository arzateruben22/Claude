/* The page: the days, the block, the diagram, and the lists under them.

   Everything the visitor has chosen is in one object, `choice`. What the shop answered for it is in `seen`.
   paint() draws the first screen from those two and from nothing else, so nothing of an earlier choice can stay behind.
   A stop is only ever drawn from an opening the core returned. sheets.js has what opens over the page. */
(function () {
  "use strict";

  const E = window.CoreEngine;
  const Kit = window.CoreKit;
  const MINUTE = 60000;
  const $ = function (id) { return document.getElementById(id); };
  const pretend = previewSwitch();
  const core = window.Core.init(window.SHOP);
  const S = window.LayoverShared(core);
  const make = S.make, find = S.find, person = S.person, clock = S.clock, short = S.short, full = S.full, lasts = S.lasts;
  const dayName = S.dayName, isToday = S.isToday, dayWord = S.dayWord, does = S.does, same = S.same;
  const STEP = core.shop.booking.slotMinutes * MINUTE;

  const choice = {
    serviceId: core.shop.services[0].id,
    options: [],
    date: core.time.today(),
    by: null,          // out by this moment, or null for any time
    slot: null,        // { start, end, resourceId }, one of seen.slots
    picked: false      // true: the visitor chose this time. false: it is the first one open
  };
  const seen = {
    state: "checking", // checking | ready | full | offline | broken
    slots: [],
    next: null,        // the first chair on another day, when this one is full
    note: "",          // one sentence in the place of "Next open chair", when something changed by itself
    wide: false,       // the part of the day behind the button is open
    usual: null,
    held: false,       // the chosen time is being booked right now: it is not free any more, and it is this visitor's
    still: false,      // the booking sheet is open: the time in it does not change by itself
    moving: null       // { token, booking } when the page was opened to move a visit
  };
  let turn = 0;        // which question to the shop is the latest. Answers to older ones are dropped
  let drawn = "";      // what the lines show now, to leave them alone when nothing changed

  // ---------------------------------------------------------------- small things

  function service() { return find("services", choice.serviceId); }
  function crewOf(shop) { return shop.resources.filter(function (one) { return one.kind === "staff"; }); }
  /* The question behind every look at the shop. A visit that is being moved does not stand in its own way. */
  async function ask(call, more) {
    const query = Object.assign({ lines: lines() }, more);
    if (!seen.moving) return call(query);
    const answer = await call(Object.assign({ moving: seen.moving.token }, query));
    // A shop whose server does not know that word yet gives the times around the visit, which are true as well.
    return !answer.ok && answer.error.code === "bad_request" ? call(query) : answer;
  }
  function lines(options) { return [{ id: choice.serviceId, qty: 1, options: options || choice.options, variants: {} }]; }
  function colorOf(id) { return person(id).color; }

  function hourName(ms) { const at = clock(ms); return (at.whole ? String(at.hour) : at.short) + " " + at.half; }
  function rangeText(range) { return hourAt(range[0]) + " to " + hourAt(range[1]); }
  function hourAt(minutes) {
    const hour = Math.floor(minutes / 60) % 24;
    return (hour % 12 || 12) + (minutes % 60 ? ":" + String(minutes % 60).padStart(2, "0") : "") + (hour < 12 ? " AM" : " PM");
  }

  /* What the choice costs with this person, by the shop's own rules. Null when they do not do it. */
  function price(resourceId, serviceId, options) {
    const id = serviceId || choice.serviceId;
    const quote = core.local.quote({
      kind: "booking",
      lines: [{ id: id, qty: 1, options: options || (serviceId ? [] : choice.options), variants: {} }],
      slot: resourceId ? { resourceId: resourceId } : undefined
    });
    return quote.ok ? quote : null;
  }

  /* The hours someone is in on a date: [from, to] in ms, or null. The shop's own hours that day cut them short. */
  function shift(one, date) {
    if ((one.off || []).includes(date)) return null;
    const open = E.hoursOn(core.shop, date);
    if (!open.length) return null;
    const dow = core.time.parts(core.time.toMs(date, 720)).dow;
    const own = one.hours ? one.hours[dow] || [] : open;
    if (!own.length) return null;
    const from = Math.max(own[0][0], open[0][0]);
    const to = Math.min(own[own.length - 1][1], open[open.length - 1][1]);
    return from < to ? [core.time.toMs(date, from), core.time.toMs(date, to)] : null;
  }

  function openDays(count) {
    const out = [];
    const now = core.time.now();
    for (let i = 0; i <= core.shop.booking.horizonDays && out.length < count; i += 1) {
      const date = E.time.addDays(core.time.today(), i);
      const hours = E.hoursOn(core.shop, date);
      if (hours.length && core.time.toMs(date, hours[hours.length - 1][1]) > now) out.push(date);
    }
    return out;
  }

  // ---------------------------------------------------------------- asking the shop

  function fits(slot) { return choice.by === null || slot.end <= choice.by; }
  function first() {
    const own = seen.moving && seen.slots.find(function (one) { return fits(one) && one.resourceId === seen.moving.booking.resourceId; });
    return own || seen.slots.find(fits) || null;
  }

  /* Moving keeps the price that was agreed, so a chair with another price is a new booking, and not offered. */
  function isOffered(slot) { return !seen.moving || (samePrice(slot.resourceId) && !same(slot, seen.moving.booking)); }
  function samePrice(id) {
    const now = price(id), was = price(seen.moving.booking.resourceId);
    return !!now && !!was && now.totalCents === was.totalCents;
  }

  /* why: "service", "day", "clock" or "taken": what made us ask, so that the block can say what happened. */
  async function look(why) {
    if (seen.held || seen.still) return;
    const mine = turn += 1;
    const quiet = why === "clock" || why === "taken";
    if (!navigator.onLine || pretend.show === "offline") { settle(null, "offline", why); return; }
    // An answer usually comes within a frame or two. Only when it does not, the page says that it is checking.
    const slow = quiet ? 0 : setTimeout(function () {
      if (mine !== turn) return;
      Object.assign(seen, { state: "checking", slots: [], note: "" });
      choice.slot = null;
      paint();
    }, 160);
    const answer = await pretend.slots(ask(core.slots, { date: choice.date, each: true }));
    clearTimeout(slow);
    if (mine !== turn) return;
    if (!answer.ok) { settle(null, navigator.onLine ? "broken" : "offline", why); return; }
    const open = answer.slots.filter(isOffered);
    if (open.length) { settle(open, "ready", why); return; }

    const next = await pretend.next(ask(core.next, seen.moving ? { count: 1, scan: 21, resourceId: seen.moving.booking.resourceId } : { count: 1, scan: 21 }));
    if (mine !== turn) return;
    const found = next.ok && next.slots.length ? next.slots[0] : null;
    // The page opens on a day with something in it. It never shows an empty today first.
    if (why === "open" && found && !pretend.show) { choice.date = found.date; look("open"); return; }
    seen.next = found;
    settle([], "full", why);
  }

  function settle(slots, state, why) {
    const had = choice.slot;
    seen.state = state;
    seen.slots = slots || [];
    seen.note = "";
    choice.slot = null;
    if (state === "ready") {
      const still = had && seen.slots.find(function (one) { return same(one, had) && fits(one); });
      if (still && (choice.picked || why === "clock")) choice.slot = still;
      else {
        choice.slot = first();
        if (!choice.slot) soonest();
        else if (had && !still) seen.note = reason(had, why);
        choice.picked = false;
      }
      if (choice.by !== null && !seen.slots.some(function (one) { return one.end === choice.by; }) && !seen.note && why === "service" && fits(seen.slots[0])) choice.by = null;
    } else choice.picked = false;
    openTo(choice.slot);
    paint();
    if (seen.note || why === "service" || why === "day") say(((seen.note || heading() + ":") + " " + (sentence() || $("who").textContent)).trim());
  }

  function reason(had, why) {
    const at = short(had.start);
    if (why === "service") {
      const who = person(had.resourceId);
      if (!does(who, service())) return who.name + " doesn't do " + service().many + ". First that fits:";
      return choice.picked || seen.slots[0].start !== had.start ? at + " is too short for " + service().said + ". First that fits:" : "";
    }
    if (!choice.picked) return "";
    if (had.start < core.time.now() + core.shop.booking.leadMinutes * MINUTE) return at + " is too soon now. Next open chair:";
    if (why === "clock" || why === "taken") return at + " just went. Next open chair:";
    return "";
  }

  /* Nobody finishes in time: the soonest finish of the day, and a sentence that says so. */
  function soonest() {
    const best = seen.slots.slice().sort(function (a, b) { return a.end - b.end; })[0];
    choice.slot = best;
    seen.note = "Nobody can have you out by " + short(choice.by) + ". The soonest finish is " + short(best.end) + " with " + person(best.resourceId).name + ".";
  }

  // ---------------------------------------------------------------- choosing

  /* gentle: moving with the arrow keys. The words change at once, the color and the voice wait until the hand rests. */
  let resting = 0;
  function choose(slot, from, gentle) {
    choice.slot = slot;
    choice.picked = !same(slot, first());
    seen.note = "";
    clearTimeout(resting);
    if (gentle) {
      paint("words");
      resting = setTimeout(function () { pour(from); say(sentence()); }, 500);
      return;
    }
    paint("words");
    pour(from);
    say(sentence());
  }

  function setService(id, options) {
    if (id === choice.serviceId && !options) return;
    choice.serviceId = id;
    choice.options = options || [];
    paintAsk();
    paintHeads();
    look("service");
  }

  function setDay(date) {
    if (date === choice.date && seen.state !== "broken") return;
    Object.assign(choice, { date: date, by: null, slot: null, picked: false });
    Object.assign(seen, { note: "", wide: false, next: null });
    paintDays();
    look("day");
  }

  function setBy(value) {
    choice.by = value ? Number(value) : null;
    const had = choice.slot;
    seen.note = "";
    if (!had || !fits(had) || !choice.picked) {
      choice.slot = first();
      choice.picked = false;
      if (!choice.slot) soonest();
    }
    openTo(choice.slot);
    paint("flood");
    say(sentence());
  }

  /* From a price, a name or "Your usual": sets the block and goes to it. Back returns to where the visitor was. */
  function goToBlock() {
    if (window.scrollY > 4) history.pushState(null, "", "#hero");
    window.scrollTo(0, 0);
    $("when").focus({ preventScroll: true });
  }

  async function pickNext(resourceId, note) {
    const next = await ask(core.next, { resourceId: resourceId, count: 1, scan: 21 });
    if (!next.ok || !next.slots.length) return false;
    await pickSlot(next.slots[0], note);
    return true;
  }

  /* A slot of any day becomes the choice, with the day around it. */
  async function pickSlot(slot, note) {
    const mine = turn += 1;
    const answer = await ask(core.slots, { date: slot.date || S.dateOf(slot.start), each: true });
    if (mine !== turn || !answer.ok) return;
    Object.assign(choice, { date: slot.date || S.dateOf(slot.start), by: null });
    Object.assign(seen, { state: "ready", slots: answer.slots, note: note || "", next: null, wide: false });
    choice.slot = answer.slots.find(function (one) { return same(one, slot); }) || answer.slots[0] || null;
    choice.picked = !same(choice.slot, answer.slots[0]);
    openTo(choice.slot);
    paint("flood");
    say(((note || "") + " " + sentence()).trim());
  }

  // ---------------------------------------------------------------- the frame of the day

  const isAcross = function () { return getComputedStyle($("day")).getPropertyValue("--across").trim() === "1"; };

  /* Which stretch of the day is on the screen, in ms. All of it when it fits. */
  function frame() {
    const shifts = crew().map(function (one) { return shift(one, choice.date); }).filter(Boolean);
    const starts = shifts.map(function (one) { return one[0]; });
    const opens = Math.min.apply(null, starts);
    const end = Math.max.apply(null, shifts.map(function (one) { return one[1]; }));
    if (!shifts.length) return null;
    const now = core.time.now();
    let top = isToday(choice.date) && now > opens - STEP ? Math.min(Math.floor(now / STEP) * STEP, end - STEP) : opens - STEP;
    // A morning with nothing open in it is not drawn: the day starts just before its first chair.
    if (seen.slots.length) top = Math.max(top, seen.slots[0].start - (isToday(choice.date) ? 4 : 1) * STEP);
    const hour = 60 * MINUTE;
    const across = isAcross();
    let from = top, to = end;
    if (across) {
      const room = Math.floor(($("day").clientWidth - 108) / 45) * STEP;
      if (end - top > room) {
        const cut = Math.floor((top + room) / hour) * hour;
        if (seen.wide) from = Math.max(top, end - room); else to = cut;
      }
    } else if (end - top > 5 * hour && !seen.wide) to = Math.ceil((top + 4 * hour) / hour) * hour;
    return { top: top, end: end, from: from, to: to, across: across };
  }

  /* A chosen time is never behind the button. */
  function openTo(slot) {
    const view = slot && frame();
    if (!view) return;
    if (!seen.wide && slot.start >= view.to) seen.wide = true;
    else if (seen.wide && view.across && slot.start <= view.from) seen.wide = false;
  }

  function crew() {
    const all = crewOf(core.shop);
    const working = all.filter(function (one) { return shift(one, choice.date); });
    if (seen.moving) all.sort(function (a, b) { return (b.id === seen.moving.booking.resourceId) - (a.id === seen.moving.booking.resourceId); });   // theirs first
    return working.length === 1 ? working : all;
  }

  // ---------------------------------------------------------------- drawing

  /* how: "words" leaves the color to the caller, "flood" lets it run in, anything else sets it at once. */
  function paint(how) {
    paintDays();
    paintAsk();
    paintBlock();
    paintHeads();
    paintDay();
    paintUnder();
    if (how === "flood") pour(stopOf(choice.slot));
    else if (how !== "words") tint(blockColor());
  }

  function paintDays() {
    const tabs = $("tabs");
    const days = openDays(4);
    const key = days.join() + choice.date;
    if (tabs.dataset.key !== key) {
      const hadFocus = tabs.contains(document.activeElement);
      tabs.dataset.key = key;
      tabs.replaceChildren.apply(tabs, days.map(function (date) {
        const tab = make("button", "day-tab");
        const parts = core.time.parts(core.time.toMs(date, 720));
        const on = date === choice.date;
        tab.type = "button";
        tab.dataset.date = date;
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-selected", String(on));
        tab.setAttribute("aria-controls", "hero");
        tab.tabIndex = on || (date === days[0] && !days.includes(choice.date)) ? 0 : -1;
        if (isToday(date)) tab.textContent = "Today";
        else {
          tab.setAttribute("aria-label", dayName(date));
          tab.append(dayName(date).slice(0, 3), make("span", "day-tab__date", "\u00a0" + parts.d));
        }
        return tab;
      }));
      if (hadFocus) { const on = tabs.querySelector("[tabindex='0']"); if (on) on.focus(); }
    }
    // The day may be one that has no tab of its own. Then it is written where "More" stands.
    const more = $("more");
    const last = days.indexOf(choice.date);
    const far = last < 0;
    more.textContent = far ? dayName(choice.date).replace(/^(\w+) \w+ /, "$1 ") : "More";
    more.classList.toggle("is-on", far);
    more.classList.toggle("is-fourth", last === 3);
    if (far || last === 3) more.setAttribute("aria-label", dayName(choice.date) + ". More days"); else more.removeAttribute("aria-label");
    more.dataset.short = last === 3 ? dayName(choice.date).replace(/^(\w+) \w+ /, "$1 ") : "";
  }

  function serviceWords() {
    const quote = price();
    const extra = choice.options.map(function (id) { return find("options", id).name.toLowerCase(); });
    return [service().name].concat(extra).join(" + ") + ", " + lasts(quote ? quote.minutes : service().minutes);
  }

  function paintAsk() {
    $("for-what").textContent = serviceWords();
    const select = $("by");
    const ends = Array.from(new Set(seen.slots.map(function (one) { return one.end; }))).sort(function (a, b) { return a - b; });
    if (choice.by !== null && !ends.includes(choice.by)) ends.push(choice.by);
    ends.sort(function (a, b) { return a - b; });
    const key = ends.join();
    if (select.dataset.key !== key) {
      select.dataset.key = key;
      select.replaceChildren(new Option("any time", ""));
      ends.forEach(function (end) { select.add(new Option(full(end), String(end))); });
    }
    select.value = choice.by === null ? "" : String(choice.by);
    select.disabled = seen.state !== "ready";
    $("by-what").textContent = choice.by === null ? "any time" : full(choice.by);
  }

  function heading() {
    if (seen.note) return seen.note;
    const day = isToday(choice.date) ? "today" : dayName(choice.date);
    if (seen.moving) return "Your new time, " + day;
    if (choice.picked) return "Your time, " + day;
    if (!core.open().open && choice.date === openDays(1)[0]) return "Closed now. First chair, " + day;
    return isToday(choice.date) ? "Next open chair, today" : "First chair, " + day;
  }

  function sentence() {
    if (!choice.slot) return "";
    const quote = price(choice.slot.resourceId);
    return full(choice.slot.start) + " with " + person(choice.slot.resourceId).name + ", " + core.money(quote.totalCents) + ". Out by " + full(choice.slot.end) + ".";
  }

  function blockColor() { return seen.state === "ready" && choice.slot ? colorOf(choice.slot.resourceId) : "var(--ink)"; }

  function paintBlock() {
    const slot = choice.slot;
    const take = $("take");
    const back = $("back");
    const phone = core.shop.phoneLabel;
    take.setAttribute("aria-disabled", "false");
    back.hidden = true;
    if (seen.state === "ready" && slot) {
      const name = person(slot.resourceId).name;
      $("when").textContent = heading();
      setTime(slot.start);
      $("who").textContent = "with " + name + ", " + core.money(price(slot.resourceId).totalCents) + ". Out by " + short(slot.end) + ".";
      take.textContent = (seen.moving ? "Move to " : "Take ") + short(slot.start) + " with " + name;
      back.hidden = same(slot, first()) || !first();
      back.textContent = "Back to the first chair";
    } else if (seen.state === "full") {
      const day = isToday(choice.date) ? "Today" : dayName(choice.date);
      const next = seen.next;
      $("when").textContent = day + " is full.";
      if (next) {
        const name = person(next.resourceId).name;
        setTime(next.start);
        $("who").textContent = "First chair is " + dayWord(next.date) + " with " + name + ".";
        take.textContent = (seen.moving ? "Look at " : "Take ") + short(next.start) + " " + dayWord(next.date) + " with " + name;
      } else {
        setTime(null, "Nothing open yet");
        $("who").textContent = "We'll email you if something opens.";
        take.textContent = watchWords();
      }
      back.hidden = !next || !!seen.moving;
      back.textContent = watchWords();
    } else if (seen.state === "checking") {
      $("when").textContent = heading();
      setTime(null, "Checking who's free");
      $("who").textContent = "\u00a0";
      take.textContent = "One moment";
      take.setAttribute("aria-disabled", "true");
    } else {
      const off = seen.state === "offline";
      $("when").textContent = off ? "You're offline. Prices and hours still work." : "The times didn't load.";
      setTime(null, off ? "Times need a connection" : "Call and we'll tell you who's free");
      $("who").textContent = core.open().label + ".";
      take.textContent = phone ? "Call " + phone : "Try again";
    }
    paintUsual();
  }

  /* The time, digit by digit. One that changed opens from narrow to full width in its own box; the rest stay still. */
  function setTime(ms, words) {
    const place = $("time");
    if (ms === null) {
      if (place.dataset.shown !== words) place.replaceChildren(make("span", "time__words", words));
      place.dataset.shown = words;
      return;
    }
    const at = clock(ms);
    if (place.dataset.shown === at.short + at.half) return;
    const old = Array.from(place.querySelectorAll(".time__digit")).map(function (one) { return one.textContent; }).reverse();
    place.dataset.shown = at.short + at.half;
    $("block").classList.toggle("is-five", at.short.length > 4);
    const digits = [];
    const signs = make("span", "time__signs");
    at.short.split("").forEach(function (sign) {
      const one = make("span", sign === ":" ? "time__colon" : "time__digit", sign);
      if (sign !== ":") digits.unshift(one);
      signs.append(one);
    });
    place.replaceChildren(signs, make("span", "time__half", at.half));
    if (!old.length || Kit.still()) return;
    digits.forEach(function (one, i) {
      if (old[i] !== one.textContent) one.animate([{ fontStretch: "75%" }, { fontStretch: "100%" }], { duration: 160, easing: "cubic-bezier(.2,.7,.2,1)" });
    });
  }

  function paintUsual() {
    const usual = seen.usual;
    const button = $("usual");
    if (seen.moving) {
      const now = seen.moving.booking;
      button.hidden = false;
      button.textContent = "Keep " + S.when(now.start) + " with " + person(now.resourceId).name;
      return;
    }
    button.hidden = !usual || seen.state !== "ready" || (same(usual, choice.slot) && usual.serviceId === choice.serviceId);
    if (button.hidden) return;
    const day = isToday(usual.date) ? "" : dayName(usual.date) + ", ";
    button.textContent = "Your usual: " + find("services", usual.serviceId).name.toLowerCase() + " with " + person(usual.resourceId).name + ", " + day + short(usual.start);
  }

  function paintHeads() {
    const place = $("heads");
    const people = crew();
    const day = $("day");
    place.style.setProperty("--who", people.length);
    day.style.setProperty("--who", people.length);
    $("hero").classList.toggle("is-one", people.length === 1);
    people.forEach(function (one, i) {
      let head = place.children[i];
      if (!head) { head = make("div", "head"); head.append(make("b"), make("span")); place.append(head); }
      const quote = does(one, service()) ? price(one.id) : null;
      head.style.setProperty("--c", one.color);
      head.style.setProperty("--row-n", i + 1);
      head.children[0].textContent = shortName(one.name);
      head.children[0].classList.toggle("is-long", one.name.length > 9);
      head.children[1].textContent = quote ? core.money(quote.totalCents) : "\u00a0";
      head.classList.toggle("is-on", !!choice.slot && choice.slot.resourceId === one.id);
    });
    while (place.children.length > people.length) place.lastChild.remove();
  }
  function shortName(name) { return name.length > 14 ? name.slice(0, 13) + "." : name; }

  /* The lines. Thick is the union of the openings, so the page never needs to know who else is booked. */
  function paintDay() {
    const place = $("day");
    const view = frame();
    if (!view) { place.replaceChildren(); drawn = ""; return; }
    const steps = (view.to - view.from) / STEP;
    const key = JSON.stringify([choice.date, choice.serviceId, choice.options, choice.by, seen.state, view, core.shop.phone, seen.slots.length,
      seen.slots.map(function (one) { return one.start + one.resourceId; }), choice.by !== null && choice.slot]);
    paintFold(view);
    if (key !== drawn) {
      const held = document.activeElement && document.activeElement.dataset.at;
      drawn = key;
      place.style.setProperty("--steps", steps);
      place.classList.toggle("is-bare", !seen.slots.length && seen.state !== "checking");
      place.replaceChildren.apply(place, hours(view).concat(crew().map(function (one, i) { return line(one, i, view); })));
      if (held) { const again = place.querySelector("[data-at='" + held + "']"); if (again) again.focus({ preventScroll: true }); }
    }
    let tabbed = null;
    place.querySelectorAll(".stop").forEach(function (stop) {
      const on = same(slotOf(stop), choice.slot);
      stop.setAttribute("aria-checked", String(on));
      stop.tabIndex = on ? 0 : -1;
      if (on) tabbed = stop;
    });
    if (!tabbed) { const one = place.querySelector(".stop"); if (one) one.tabIndex = 0; }
    place.querySelectorAll(".seg--lead").forEach(function (lead) { lead.hidden = !choice.slot || lead.dataset.who !== choice.slot.resourceId; });
  }

  function placed(node, view, start, end) {
    node.style.setProperty("--a", (start - view.from) / STEP);
    if (end !== undefined) node.style.setProperty("--n", (end - start) / STEP);
    return node;
  }

  function hours(view) {
    const hour = 60 * MINUTE;
    const out = [];
    for (let at = Math.ceil(view.from / hour) * hour; at <= view.to; at += hour) {
      // Where the button to the rest of the day stands, it says the hour itself.
      if (at === view.from || (view.across && ((at === view.to && view.to < view.end) || (view.from > view.top && at <= view.from + 3 * STEP)))) continue;
      const mark = placed(make("span", "hour", String(clock(at).hour)), view, at);
      mark.append(make("span", "hour__half", " " + clock(at).half));
      mark.setAttribute("aria-hidden", "true");
      out.push(mark);
    }
    return out;
  }

  function line(one, index, view) {
    const node = make("div", "line");
    const what = service();
    const now = core.time.now();
    const today = isToday(choice.date);
    const mine = shift(one, choice.date);
    node.style.setProperty("--c", one.color);
    node.style.setProperty("--row-n", index + 1);

    const who = make("p", "line__who");
    const quote = does(one, what) ? price(one.id) : null;
    who.append(make("b", "", one.name), quote ? " " + core.money(quote.totalCents) : "");
    node.append(who);

    function words(at, text, beside) { node.append(placed(make("p", "away" + (beside ? " away--" + beside : ""), text), view, at)); }
    function bar(from, to, thin) {
      const a = Math.max(from, view.from), b = Math.min(to, view.to);
      if (a < b) node.append(placed(make("span", "seg" + (thin ? " seg--thin" : "")), view, a, b));
    }
    if (!mine || (today && mine[1] <= now)) {
      node.append(placed(make("span", "cap cap--shut"), view, view.from));
      words(view.from, (mine ? "Done today." : today ? "Off today." : "Off.") + back(one), "shut");
      return node;
    }
    if (seen.moving && does(one, what) && !samePrice(one.id)) {
      node.append(placed(make("span", "cap cap--shut"), view, view.from));
      words(view.from, "Another price. That's a new booking.", "shut");
      return node;
    }
    if (!does(one, what)) {
      node.append(placed(make("span", "cap cap--shut"), view, view.from));
      words(view.from, "No " + what.many + (one.note === "Apprentice" ? " yet." : "."), "shut");
      return node;
    }
    const open = seen.slots.filter(function (slot) { return slot.resourceId === one.id; });
    const from = Math.max(mine[0], view.top);
    if (from > view.from) {
      if (from - view.from > 2 * STEP) words(view.from, "In at " + hourName(from).replace(/ .M$/, "") + ".", "in");
      if (from < view.to) {
        node.append(placed(make("span", "cap"), view, from));
        const lead = placed(make("span", "seg seg--thin seg--lead"), view, view.from, from);
        lead.dataset.who = one.id;
        lead.hidden = true;
        node.append(lead);
      }
    }
    bar(from, mine[1], true);
    let run = null;
    open.forEach(function (slot) {
      if (run && slot.start <= run[1]) { run[1] = Math.max(run[1], slot.end); return; }
      if (run) bar(run[0], run[1]);
      run = [slot.start, slot.end];
    });
    if (run) bar(run[0], run[1]);
    if (mine[1] <= view.to) node.append(placed(make("span", "cap"), view, mine[1]));
    open.forEach(function (slot) {
      if (slot.start < view.from || (slot.start === view.from && view.from > view.top) || slot.start > view.to || (slot.start === view.to && view.to < view.end)) return;
      if (!fits(slot) && !same(slot, choice.slot)) { node.append(placed(make("span", "dot"), view, slot.start)); return; }
      node.append(stop(slot, one, view));
    });
    if (seen.state === "ready" && !open.length && from - view.from <= 2 * STEP) {
      words(from, "Nothing open.", "by");
    }
    return node;
  }

  function back(one) {
    for (let i = 1; i < 15; i += 1) {
      const date = E.time.addDays(choice.date, i);
      const next = shift(one, date);
      if (next) return " Back " + dayName(date).slice(0, 3) + " at\u00a0" + hourName(next[0]).replace(/ .M$/, "") + ".";
    }
    return "";
  }

  function stop(slot, one, view) {
    const at = clock(slot.start);
    const node = make("button", "stop");
    const quote = price(one.id);
    node.type = "button";
    node.dataset.at = slot.start + "/" + slot.resourceId;
    node.setAttribute("role", "radio");
    node.setAttribute("aria-label", full(slot.start) + " with " + one.name + ", out by " + full(slot.end) + ", " + core.money(quote.totalCents).replace("$", "") + " dollars");
    const words = make("span", "stop__at");
    words.append(make("span", "stop__more", String(at.hour)), at.minutes, make("span", "stop__more", " " + at.half));
    node.append(words);
    return placed(node, view, slot.start);
  }
  function slotOf(node) {
    const key = node.dataset.at;
    return seen.slots.find(function (one) { return one.start + "/" + one.resourceId === key; }) || null;
  }
  function stopOf(slot) { return slot ? $("day").querySelector("[data-at='" + slot.start + "/" + slot.resourceId + "']") : null; }

  function paintFold(view) {
    const fold = $("fold");
    const part = view.from > view.top || view.to < view.end;
    fold.hidden = !part;
    if (!part) return;
    if (view.across) fold.textContent = seen.wide ? "Earlier, " + hourName(Math.floor((view.top + STEP) / (60 * MINUTE)) * 60 * MINUTE) + " on" : "Later, " + hourName(view.to) + " on";
    else fold.textContent = "Show " + hourName(view.to) + " to " + hourName(view.end);
    fold.classList.toggle("is-back", seen.wide);
  }

  function watchWords() { return "Watch " + (isToday(choice.date) ? "today" : dayName(choice.date)); }

  /* The list takes someone for a day with nothing left, or for a person with nothing left on it. With openings all
     over the day there is nothing to wait for. */
  function watchable() {
    if (seen.state === "full") return [];
    if (seen.state !== "ready" || seen.moving) return null;
    const people = crew().filter(function (one) {
      const mine = shift(one, choice.date);
      return mine && does(one, service()) && mine[1] - core.time.now() > service().minutes * MINUTE && !seen.slots.some(function (slot) { return slot.resourceId === one.id; });
    });
    return people.length ? people : null;
  }

  function paintUnder() {
    const waits = watchable();
    $("watch").textContent = watchWords();
    $("watch").parentNode.hidden = !waits;
    $("watch-words").textContent = waits && waits.length ? "Want " + waits.map(function (one) { return one.name; }).join(" or ") + "? We'll email you if a chair opens." : "Nothing that works? We'll email you if something opens.";
    $("sample").hidden = core.mode !== "demo" || !seen.slots.length;
    const people = crew();
    const learning = people.find(function (one) { return one.note === "Apprentice"; });
    const notes = [];
    if (people.length === 1) notes.push("Only " + people[0].name + " " + (isToday(choice.date) ? "today." : "that day."));
    if (learning) notes.push(learning.name + " is an apprentice. Same cuts, lower price, no skin fades yet.");
    $("notes").textContent = notes.join(" ");
    // Without the times, a thin line only means that someone is in.
    $("key").textContent = seen.state === "offline" || seen.state === "broken" ? "The lines show who's in, not what's open." : "Thick line: open. Thin line: booked, or not enough time.";
  }

  // ---------------------------------------------------------------- the color runs into the block

  const surfaces = [$("block"), $("take-row")];
  const CURVE = "cubic-bezier(.2,.7,.2,1)";
  let flow = null;

  function tint(color) {
    if (flow) flow();
    surfaces.forEach(function (one) { one.style.setProperty("--c", color); });
  }

  /* From the stop up its own line, then over the block from the point where the line meets it. The words are already
     new when this starts. A second tap in the middle puts the first one in its end state and starts from there. */
  function pour(from) {
    if (flow) flow();
    const color = blockColor();
    const head = document.querySelector(".head.is-on");
    if (!from || !head || Kit.still() || document.hidden) { tint(color); return; }
    const across = isAcross();
    const hero = $("hero").getBoundingClientRect();
    const foot = surfaces[1].getBoundingClientRect();
    const ring = from.getBoundingClientRect();
    const top = head.getBoundingClientRect();
    const run = make("span", "run");
    let far, x, y;
    if (across) {
      y = top.top + 66;
      x = foot.right;
      far = ring.left + ring.width / 2 - 13 - foot.right;
      Object.assign(run.style, { left: foot.right - hero.left + "px", top: y - hero.top - 7 + "px", width: far + "px", height: "14px" });
    } else {
      x = top.left + 10;
      far = ring.top + ring.height / 2 - 10 - foot.bottom;
      Object.assign(run.style, { left: x - hero.left - 6 + "px", top: foot.bottom - hero.top + "px", width: "12px", height: Math.max(0, far) + "px" });
    }
    if (far <= 0) { tint(color); return; }
    const going = Math.min(220, Math.max(40, far * .32));
    const spread = 260;
    const changes = getComputedStyle(surfaces[0]).backgroundColor !== getComputedStyle(head, "::before").backgroundColor;
    run.style.setProperty("--c", color);
    $("hero").append(run);
    const all = going + (changes ? spread : 120);
    const empty = across ? ["inset(0 0 0 100%)", "inset(0 100% 0 0)"] : ["inset(100% 0 0 0)", "inset(0 0 100% 0)"];
    const edge = surfaces.map(function (one) { return one.getBoundingClientRect(); });
    const above = Math.min(edge[0].top, edge[1].top), below = Math.max(edge[0].bottom, edge[1].bottom);
    const parts = [run.animate([{ clipPath: empty[0], easing: CURVE }, { clipPath: "inset(0)", offset: going / all, easing: CURVE }, { clipPath: empty[1] }], { duration: all, fill: "both" })];
    if (changes) {
      surfaces.forEach(function (one) {
        const box = one.getBoundingClientRect();
        const start = across ? [y - 7 - box.top, 0, box.bottom - y - 7, 0] : [0, box.right - x - 6, 0, x - 6 - box.left];
        one.style.setProperty("--to", color);
        one.classList.add("is-flooding");
        const inset = "inset(" + start.map(function (side) { return Math.round(side) + "px"; }).join(" ") + ")";
        // Before the line arrives nothing shows, not even the first strip of it.
        const none = across ? "inset(" + Math.round(y - box.top) + "px 0 " + Math.round(box.bottom - y) + "px 0)" : "inset(0 " + Math.round(box.right - x) + "px 0 " + Math.round(x - box.left) + "px)";
        parts.push(one.querySelector(".flood").animate([{ clipPath: none }, { clipPath: none, offset: going / all }, { clipPath: inset, offset: going / all, easing: CURVE }, { clipPath: "inset(" + (above - box.top) + "px 0 " + (box.bottom - below) + "px 0)" }], { duration: all, fill: "both" }));
      });
      parts.push(head.animate([{ transform: across ? "scaleX(0)" : "scaleY(0)" }, { transform: "none" }], { duration: Math.max(40, going * .3), delay: going * .5, fill: "backwards", easing: "linear", pseudoElement: "::before" }));
    }
    const done = function () {
      if (flow !== done) return;
      flow = null;
      clearTimeout(timer);
      parts.forEach(function (one) { one.cancel(); });
      run.remove();
      surfaces.forEach(function (one) { one.classList.remove("is-flooding"); one.style.removeProperty("--to"); one.style.setProperty("--c", color); });
    };
    flow = done;
    const timer = setTimeout(done, all + 20);
  }

  function say(words) { $("live").textContent = words; }

  // ---------------------------------------------------------------- the lists under the diagram, from the catalog

  const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

  function paintLists() {
    core.shop.services.forEach(function (what) {
      const row = document.querySelector("[data-service='" + what.id + "']");
      if (!row) return;
      const fill = function (name, text) { row.querySelector("[data-fill='" + name + "']").textContent = text; };
      row.hidden = !!what.hidden;
      row.style.setProperty("--n", what.minutes / 20);
      fill("name", what.name);
      fill("minutes", lasts(what.minutes));
      fill("price", (what.from ? "from " : "") + core.money(what.priceCents));
      fill("desc", what.desc);
      fill("own", crewOf(core.shop).filter(function (one) { return does(one, what) && one.priceCents && typeof one.priceCents[what.id] === "number" && one.priceCents[what.id] !== what.priceCents; })
        .map(function (one) { return core.money(one.priceCents[what.id]) + " with " + one.name; }).join(", "));
    });
    const extras = core.shop.options.filter(function (one) { return !one.hidden; }).map(function (one, i) {
      return (i ? one.name : one.name.toLowerCase()) + ", " + core.money(one.priceCents) + " and " + (one.minutes ? lasts(one.minutes) : "no extra time") + ".";
    });
    $("extras").textContent = extras.length ? "Add to a cut: " + extras.join(" ") : "";
    const pack = core.shop.packs[0];
    $("ahead").hidden = !pack && !core.shop.gift;
    if (pack) {
      const each = find("services", pack.serviceId);
      $("pack-words").textContent = COUNT[pack.count] + " " + each.many + " for " + core.money(pack.priceCents) + " instead of " + core.money(each.priceCents * pack.count) +
        ". Any barber, " + (pack.expiresDays ? "good for " + pack.expiresDays + " days" : "no expiry") + ". Sign in when you book and each cut comes off your count.";
    }
    if (core.shop.gift) $("gift-words").textContent = "Gift cards from " + core.money(core.shop.gift.minCents) + ", by email.";
    const fee = price() && price().policy.noShowFeeCents;
    if (fee) $("terms").textContent = "Cancel or move any time before your start, free. If you don't show, we charge " + core.money(fee) + " to the card you saved.";
    paintHours();
    paintWeek();
    paintPhotos();
  }

  /* Days with the same hours stand together, and the next three weeks' odd days are named with their date. */
  function paintHours() {
    const week = E.week(core.shop);
    const order = weekOrder().map(function (dow) { return week.find(function (one) { return one.dow === dow; }); });
    const rows = [];
    order.forEach(function (one) {
      const last = rows[rows.length - 1];
      if (last && last.text === one.text) last.to = one; else rows.push({ from: one, to: one, text: one.text });
    });
    const list = rows.map(function (row) { return [row.from === row.to ? row.from.name : row.from.name + " to " + row.to.name, row.text, order.slice(order.indexOf(row.from), order.indexOf(row.to) + 1)]; });
    for (let i = 0; i <= core.shop.booking.horizonDays; i += 1) {
      const date = E.time.addDays(core.time.today(), i);
      if (!(core.shop.closed || []).includes(date) && !(core.shop.hoursOn || {})[date]) continue;
      const hours = E.hoursOn(core.shop, date);
      list.push([dayName(date), hours.length ? hours.map(rangeText).join(", ") : "Closed", []]);
    }
    $("hours").replaceChildren.apply($("hours"), list.map(function (row) {
      const node = make("div");
      node.append(make("dt", "", row[0]), make("dd", "", row[1]));
      return node;
    }));
  }

  /* The week begins after the day the shop is closed, so that the lines run through. */
  function weekOrder() {
    const shut = [0, 1, 2, 3, 4, 5, 6].filter(function (dow) { return !(core.shop.hours[dow] || []).length; });
    const start = shut.length ? (shut[shut.length - 1] + 1) % 7 : 1;
    return [0, 1, 2, 3, 4, 5, 6].map(function (i) { return (start + i) % 7; });
  }

  function paintWeek() {
    const people = crewOf(core.shop);
    const order = weekOrder();
    const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const today = core.time.parts(core.time.now()).dow;
    const rows = document.querySelectorAll(".map tr");
    const bare = function (minutes) { return hourAt(minutes).replace(/ .M$/, ""); };
    const own = function (one, dow) { return dow === undefined || !(core.shop.hours[dow] || []).length ? [] : (one.hours ? one.hours[dow] || [] : core.shop.hours[dow]); };
    document.querySelector(".map").style.setProperty("--who", people.length);
    rows[0].replaceChildren.apply(rows[0], [cell("td")].concat(people.map(function (one) {
      const head = cell("th", "columnheader");
      const link = make("a", one.name.length > 9 ? "is-long" : "", shortName(one.name));
      head.scope = "col";
      link.href = "#hero";
      link.dataset.next = one.id;
      link.setAttribute("aria-label", "See " + one.name + "'s next openings");
      head.append(link);
      return head;
    })));
    order.forEach(function (dow, i) {
      const row = rows[i + 1];
      const head = cell("th", "rowheader");
      const name = make("abbr", "", names[dow].slice(0, 3));
      name.title = names[dow];
      head.scope = "row";
      head.append(name);
      row.classList.toggle("is-today", dow === today);
      if (!(core.shop.hours[dow] || []).length) {
        const shut = cell("td", "cell", "Closed");
        shut.className = "shut";
        shut.colSpan = people.length;
        row.replaceChildren(head, shut);
        return;
      }
      row.replaceChildren.apply(row, [head].concat(people.map(function (one) {
        const hours = own(one, dow);
        const td = cell("td", "cell", hours.length ? bare(hours[0][0]) + " to " + bare(hours[hours.length - 1][1]) : "Off");
        td.dataset.who = one.name;
        if (!hours.length) return td;
        td.className = "on" + (own(one, order[i - 1]).length ? "" : " first") + (own(one, order[i + 1]).length ? "" : " last");
        td.style.setProperty("--c", one.color);
        return td;
      })));
    });
    function cell(tag, role, text) {
      const node = make(tag, "", text);
      node.setAttribute("role", role || "cell");
      return node;
    }
  }

  /* Photos of a real shop. Nothing is drawn for one that is missing or does not load. */
  function paintPhotos() {
    const photos = core.shop.photos || {};
    if (document.querySelector(".photo")) return;
    const cuts = (photos.cuts || []).filter(function (one) { return find("services", one.service) && person(one.who); });
    const people = crewOf(core.shop).filter(function (one) { return photos.people && photos.people[one.id]; });
    if (cuts.length) {
      const place = make("section", "cuts");
      place.id = "cuts";
      place.append(make("h2", "", "Cuts"), gallery(cuts.map(function (one) {
        const link = make("a", "cut__go", find("services", one.service).name + " with " + person(one.who).name);
        link.href = "#hero";
        link.dataset.see = one.service;
        link.dataset.next = one.who;
        return cut(one, person(one.who).color, link);
      })));
      $("ahead").before(place);
    }
    if (people.length) {
      document.querySelector(".map").after(gallery(people.map(function (one) { return cut(photos.people[one.id], one.color, make("p", "cut__go", one.name)); })));
    }
    if (photos.front) $("find").querySelector(".find__where").append(photo(photos.front));
  }
  function gallery(items) {
    const list = make("ul", "cuts__list");
    list.append.apply(list, items);
    return list;
  }
  function cut(one, color, words) {
    const item = make("li", "cut");
    item.style.setProperty("--c", color);
    item.append(photo(one), words);
    return item;
  }
  function photo(one) {
    const img = make("img", "photo");
    Object.assign(img, { alt: one.alt || "", width: one.w, height: one.h, loading: "lazy", decoding: "async" });
    img.addEventListener("error", function () { img.remove(); });
    img.src = one.src;
    return img;
  }

  // ---------------------------------------------------------------- hands and keys

  $("day").addEventListener("click", function (event) {
    const node = event.target.closest(".stop");
    if (!node || seen.state !== "ready") return;
    const slot = slotOf(node);
    if (slot) choose(slot, node);
  });

  /* The arrows go where they point: along a line, or to the nearest time on the next one. */
  $("day").addEventListener("keydown", function (event) {
    const node = event.target.closest(".stop");
    const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (!node) return;
    if (event.key === " " || event.key === "Enter") return;
    if (!arrows[event.key]) return;
    event.preventDefault();
    const across = isAcross();
    const along = arrows[event.key][across ? 0 : 1], over = arrows[event.key][across ? 1 : 0];
    const slot = slotOf(node);
    const stops = Array.from($("day").querySelectorAll(".stop"));
    let to = null;
    if (along) {
      const mine = stops.filter(function (one) { return slotOf(one).resourceId === slot.resourceId; });
      to = mine[mine.indexOf(node) + along];
    } else {
      const ids = crew().map(function (one) { return one.id; }).filter(function (id) { return stops.some(function (one) { return slotOf(one).resourceId === id; }); });
      const id = ids[(ids.indexOf(slot.resourceId) + over + ids.length) % ids.length];
      to = stops.filter(function (one) { return slotOf(one).resourceId === id; })
        .sort(function (a, b) { return Math.abs(slotOf(a).start - slot.start) - Math.abs(slotOf(b).start - slot.start); })[0];
    }
    if (!to) return;
    const key = to.dataset.at;
    choose(slotOf(to), to, true);
    const now = $("day").querySelector("[data-at='" + key + "']");
    if (now) now.focus();
  });

  $("tabs").addEventListener("click", function (event) {
    const tab = event.target.closest("[data-date]");
    if (tab) setDay(tab.dataset.date);
  });
  $("tabs").addEventListener("keydown", function (event) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    const tabs = Array.from($("tabs").children).filter(function (one) { return one.offsetParent; });
    const to = tabs[(tabs.indexOf(event.target.closest("[data-date]")) + by + tabs.length) % tabs.length];
    event.preventDefault();
    if (!to) return;
    const date = to.dataset.date;
    to.focus();
    setDay(date);
  });

  $("by").addEventListener("change", function () { setBy($("by").value); });
  $("back").addEventListener("click", function () {
    if (seen.state === "full") { sheets.watch(); return; }
    choice.slot = first();
    choice.picked = false;
    seen.note = "";
    openTo(choice.slot);
    paint("flood");
    say(sentence());
    $("take").focus({ preventScroll: true });
  });
  $("fold").addEventListener("click", function () {
    const old = new Set(Array.from($("day").querySelectorAll(".stop")).map(function (one) { return one.dataset.at; }));
    seen.wide = !seen.wide;
    paintDay();
    const fresh = Array.from($("day").querySelectorAll(".stop")).find(function (one) { return !old.has(one.dataset.at); });
    if (fresh && $("fold").hidden) fresh.focus({ preventScroll: true });
  });
  $("usual").addEventListener("click", function () {
    if (seen.moving) { backToVisit(""); return; }
    const usual = seen.usual;
    choice.serviceId = usual.serviceId;
    choice.options = [];
    pickSlot(usual);
    $("take").focus({ preventScroll: true });
  });
  $("take").addEventListener("click", function () {
    if ($("take").getAttribute("aria-disabled") === "true") return;
    if (seen.moving && seen.state === "ready" && choice.slot) moveIt();
    else if (seen.moving && seen.state === "full" && seen.next) pickSlot(seen.next);
    else if (seen.moving && seen.state === "full") backToVisit("");
    else if (seen.state === "ready" && choice.slot) sheets.booking();
    else if (seen.state === "full" && seen.next) pickSlot(seen.next).then(function () { if (choice.slot) sheets.booking(); });
    else if (seen.state === "full") sheets.watch();
    else if (core.shop.phone) location.href = "tel:" + core.shop.phone;
    else look("open");
  });
  $("for").addEventListener("click", function () { sheets.services(); });
  $("more").addEventListener("click", function () { sheets.days(); });
  $("watch").addEventListener("click", function () { sheets.watch(); });
  $("pack").addEventListener("click", function () { sheets.pack(); });
  $("gift").addEventListener("click", function () { sheets.gift(); });

  document.addEventListener("click", async function (event) {
    const link = event.target.closest("[data-see], [data-next]");
    if (!link) return;
    event.preventDefault();
    if (link.dataset.see) { choice.serviceId = link.dataset.see; choice.options = []; choice.by = null; }
    goToBlock();
    if (link.dataset.next) {
      // Someone who does not do the chosen service: their first one takes its place, and the block says so.
      const who = person(link.dataset.next), was = service();
      if (!does(who, was)) {
        choice.serviceId = core.shop.services.find(function (one) { return does(who, one); }).id;
        choice.options = [];
      }
      await pickNext(who.id, service() === was ? "" : who.name + " doesn't do " + was.many + ". For " + service().said + ":");
      return;
    }
    choice.picked = false;
    choice.slot = null;
    paintAsk();
    paintHeads();
    look("day");
  });

  // ---------------------------------------------------------------- the day moves on

  function onTheMinute() {
    setTimeout(function () {
      if (!document.hidden && seen.state !== "checking") look("clock");
      onTheMinute();
    }, MINUTE - core.time.now() % MINUTE + 50);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && seen.state !== "checking") look("clock"); });
  window.addEventListener("online", function () { look("open"); });
  window.addEventListener("offline", function () { look("clock"); });
  core.on("booking", function () { look("clock"); });
  core.on("catalog", function () { paintLists(); drawn = ""; look("clock"); });
  let width = 0;
  new ResizeObserver(function () {
    const now = $("hero").clientWidth;
    if (now === width) return;
    width = now;
    if (flow) flow();
    openTo(choice.slot);
    paintDay();
  }).observe($("hero"));

  /* This device was here before: the same service with the same person, one tap away. */
  async function findUsual() {
    const last = core.recall("last");
    const one = last && person(last.resourceId), what = last && find("services", last.serviceId);
    if (!one || !what || !does(one, what)) return;
    const next = await core.next({ lines: [{ id: what.id, qty: 1, options: [], variants: {} }], resourceId: one.id, count: 1, scan: 21 });
    if (!next.ok || !next.slots.length) return;
    seen.usual = Object.assign({ serviceId: what.id }, next.slots[0]);
    paintUsual();
  }

  /* Only in the demo, to look at states that depend on luck. The hour is the core's own: ?demoTime=16:24
       ?show=full, checking, offline, broken      what the block and the lines say then
       ?show=gone               the chosen time is taken by someone else after four seconds */
  function previewSwitch() {
    const out = { show: window.SHOP.demo ? new URLSearchParams(location.search).get("show") : null, slots: function (answer) { return answer; }, next: function (answer) { return answer; } };
    if (out.show === "checking") out.slots = function () { return new Promise(function () {}); };
    if (out.show === "broken") out.slots = function () { return Promise.resolve({ ok: false, error: { code: "server" } }); };
    if (out.show === "full") {
      out.slots = function (answer) { return choice.date === openDays(1)[0] ? Promise.resolve({ ok: true, slots: [] }) : answer; };
      out.next = async function () {
        for (const date of openDays(9).slice(1)) {
          const day = await core.slots({ lines: lines(), date: date, each: true });
          if (day.ok && day.slots.length) return { ok: true, slots: [Object.assign({ date: date }, day.slots[0])] };
        }
        return { ok: true, slots: [] };
      };
    }
    if (out.show === "gone") {
      let gone = null;
      out.slots = async function (answer) {
        const real = await answer;
        return gone && real.ok ? Object.assign({}, real, { slots: real.slots.filter(function (one) { return !same(one, gone); }) }) : real;
      };
      setTimeout(function () { gone = choice.slot; choice.picked = true; look("taken"); }, 4000);
    }
    return out;
  }

  // ---------------------------------------------------------------- moving a visit

  /* account.html sends someone here with their visit, because this is where the times are: the same lines, theirs
     first, and only the button does something else. The link's token stays in this tab. */
  const MOVE = core.shop.id + ":moving";

  function kept(value) {
    try {
      if (value === null) sessionStorage.removeItem(MOVE);
      return sessionStorage.getItem(MOVE);
    } catch (err) { return null; }
  }
  function backToVisit(how) {
    const token = seen.moving.token;
    kept(null);
    try { if (how) sessionStorage.setItem(core.shop.id + ":moved", how); } catch (err) { /* then the page only shows the new time */ }
    location.replace("account.html#m=" + encodeURIComponent(token));
  }

  async function beginMoving(token) {
    const answer = await core.manage.get(token);
    if (!answer.ok || !answer.can.move) { seen.moving = { token: token }; backToVisit(""); return; }
    const booking = answer.booking, line = booking.lines[0];
    seen.moving = { token: token, booking: booking };
    choice.serviceId = line.id;
    choice.options = (line.options || []).map(function (one) { return one.id || one; });
    choice.date = S.dateOf(booking.start);
    $("for").disabled = true;
    document.title = "Move your time, " + core.shop.name;
    look("open");
  }

  async function moveIt() {
    const slot = choice.slot, take = $("take");
    seen.held = true;
    const answer = await S.working(take, function () { return core.manage.move(seen.moving.token, { start: slot.start, resourceId: slot.resourceId }); });
    if (answer && answer.ok) { backToVisit("yes"); return; }
    seen.held = false;
    if (!answer) return;
    if (answer.error.code === "slot_taken") { choice.picked = true; look("taken"); return; }
    seen.note = S.errorWords(answer.error);
    paint();
    say(seen.note);
  }

  /* "Same again" from the account, or a time from the waiting list: the choice waits on this device for this page. */
  function pickUp() {
    const again = core.recall("again");
    core.remember("again", null);
    if (!again || !find("services", again.serviceId)) return false;
    const who = again.resourceId && person(again.resourceId);
    choice.serviceId = again.serviceId;
    choice.options = (again.options || []).filter(function (id) { return find("options", id); });
    if (again.slot) pickSlot(again.slot).then(function () { if (again.open && choice.slot && choice.slot.start === again.slot.start) sheets.booking(); });
    else if (who && does(who, service())) pickNext(who.id).then(function (found) { if (!found) look("open"); });
    else look("open");
    return true;
  }

  // ---------------------------------------------------------------- begin

  const sheets = window.LayoverSheets({
    core: core, shared: S, choice: choice, seen: seen, service: service, price: price, lines: lines, rangeText: rangeText, openDays: openDays,
    setService: setService, setDay: setDay, pickSlot: pickSlot, look: look, paint: paint, watchWords: watchWords, watchable: watchable,
    serviceWords: serviceWords, findUsual: findUsual
  });

  const opensOn = openDays(1)[0];
  const moveToken = location.hash === "#move" ? kept() : null;
  if (opensOn) choice.date = opensOn;
  if (moveToken) document.documentElement.classList.add("is-moving");
  paintLists();
  paint();
  // First, because someone may be back from their bank's own page with a booking half done.
  core.pay.resume().then(function (back) {
    return core.ready().then(function () {
      if (moveToken) { beginMoving(moveToken); return; }
      if (!pickUp()) look("open");
      findUsual();
      if (back) sheets.afterBank(back);
    });
  }).catch(function () { settle(null, navigator.onLine ? "broken" : "offline", "open"); });
  onTheMinute();
  document.documentElement.classList.add("is-ready");
})();
