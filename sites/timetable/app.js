/* The first screen: the days, the block, the diagram, the lists. Why it is the way it is: NOTES.md. */
(function () {
  "use strict";

  const E = window.CoreEngine;
  const Kit = window.CoreKit;
  const MINUTE = 60000;
  const $ = function (id) { return document.getElementById(id); };
  const core = window.Core.init(window.SHOP);
  const S = window.LayoverShared(core);
  const make = S.make, find = S.find, person = S.person, clock = S.clock, short = S.short, full = S.full, lasts = S.lasts;
  const dayName = S.dayName, isToday = S.isToday, dayWord = S.dayWord, does = S.does, same = S.same;
  const STEP = core.shop.booking.slotMinutes * MINUTE;

  const choice = {
    serviceId: core.shop.services[0].id,
    options: [],
    date: core.time.today(),
    by: null,
    slot: null,
    picked: false      // true: the visitor chose this time. false: it is the first one open
  };
  const seen = {
    state: "checking",
    slots: [],
    next: null,
    note: "",
    usual: null,
    held: false,
    still: false,
    moving: null,
    mine: null,
    another: false,
    wants: false       // "Take the next open chair" was pressed before the shop answered
  };
  let turn = 0;
  let drawn = "";


  function service() { return find("services", choice.serviceId); }
  function crewOf(shop) { return shop.resources.filter(function (one) { return one.kind === "staff"; }); }
  /* The question behind every look at the shop. */
  async function ask(call, more) {
    const query = Object.assign({ lines: lines() }, more);
    if (!seen.moving) return call(query);
    const answer = await call(Object.assign({ moving: seen.moving.token }, query));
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

  function price(resourceId, serviceId, options) {
    const id = serviceId || choice.serviceId;
    const quote = core.local.quote({
      kind: "booking",
      lines: [{ id: id, qty: 1, options: options || (serviceId ? [] : choice.options), variants: {} }],
      slot: resourceId ? { resourceId: resourceId } : undefined
    });
    return quote.ok ? quote : null;
  }

  /* The same in words. */
  function cost(resourceId, brief) {
    const now = price(resourceId);
    const paid = seen.moving ? (seen.moving.booking.quote || {}).creditUsed && (!resourceId || samePrice(resourceId)) : sheets.paidCut(choice.serviceId);
    if (!now || !paid) return core.money(now ? now.totalCents : service().priceCents);
    const extra = now.totalCents - price(resourceId, choice.serviceId).totalCents;
    if (brief) return extra > 0 ? "Paid + " + core.money(extra) : "Paid cut";
    return "a paid cut" + (extra > 0 ? " and " + core.money(extra) : "");
  }

  /* The hours someone is in on a date. */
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


  function fits(slot) { return choice.by === null || slot.end <= choice.by; }
  function first() {
    const own = seen.moving && seen.slots.find(function (one) { return fits(one) && one.resourceId === seen.moving.booking.resourceId; });
    return own || seen.slots.find(fits) || null;
  }

  function isOffered(slot) { return !seen.moving || (samePrice(slot.resourceId) && !same(slot, seen.moving.booking)); }
  function samePrice(id) {
    const was = seen.moving.booking;
    const left = function (who) {
      const now = price(who);
      return now && now.totalCents - ((was.quote || {}).creditUsed ? price(who, choice.serviceId).totalCents : 0);
    };
    return left(id) !== null && left(id) === left(was.resourceId);
  }

  /* why: "service", "day", "clock" or "taken". */
  async function look(why) {
    if (seen.held || seen.still) return;
    if (choice.date < core.time.today()) {
      Object.assign(choice, { date: openDays(1)[0] || core.time.today(), by: null, slot: null, picked: false });
      Object.assign(seen, { next: null });
      why = "day";
    }
    const mine = turn += 1;
    const quiet = why === "clock" || why === "taken";
    if (!navigator.onLine) { settle(null, "offline", why); return; }
    const slow = quiet ? 0 : setTimeout(function () {
      if (mine !== turn) return;
      Object.assign(seen, { state: "checking", slots: [], note: "" });
      choice.slot = null;
      paint();
    }, 160);
    const answer = await ask(core.slots, { date: choice.date, each: true });
    clearTimeout(slow);
    if (mine !== turn) return;
    if (!answer.ok) { settle(null, navigator.onLine ? "broken" : "offline", why); return; }
    const open = answer.slots.filter(isOffered);
    if (open.length) { settle(open, "ready", why); return; }

    const next = await ask(core.next, seen.moving ? { count: 1, scan: 21, resourceId: seen.moving.booking.resourceId } : { count: 1, scan: 21 });
    if (mine !== turn) return;
    const found = next.ok && next.slots.length ? next.slots[0] : null;
    if (why === "open" && found) { choice.date = found.date; look("open"); return; }
    seen.next = found;
    settle([], "full", why);
  }

  function settle(slots, state, why) {
    const had = choice.slot, said = seen.note;
    seen.state = state;
    seen.slots = slots || [];
    seen.note = "";
    choice.slot = null;
    if (state === "ready") {
      const still = had && seen.slots.find(function (one) { return same(one, had) && fits(one); });
      if (still && (choice.picked || why === "clock")) { choice.slot = still; if (why === "clock") seen.note = said; }
      else {
        choice.slot = first();
        if (!choice.slot) soonest();
        else if (had && !still) seen.note = reason(had, why);
        choice.picked = false;
      }
      if (choice.by !== null && !seen.slots.some(function (one) { return one.end === choice.by; }) && !seen.note && why === "service" && fits(seen.slots[0])) choice.by = null;
    } else choice.picked = false;
    paint();
    if (seen.note || why === "service" || why === "day") say(((seen.note || heading() + ":") + " " + (sentence() || $("who").textContent)).trim());
    if (seen.wants) {
      seen.wants = false;
      if (state === "ready" && choice.slot && !seen.moving) sheets.booking();
    }
  }

  function reason(had, why) {
    const at = short(had.start);
    if (why === "service") {
      const who = person(had.resourceId);
      if (!does(who, service())) return who.name + " doesn’t do " + service().many + ". First that fits:";
      return choice.picked || seen.slots[0].start !== had.start ? at + " is too short for " + service().said + ". First that fits:" : "";
    }
    if (!choice.picked) return "";
    if (had.start < core.time.now() + core.shop.booking.leadMinutes * MINUTE) return at + " is too soon now. Next open chair:";
    if (why === "clock" || why === "taken") return at + " just went. Next open chair:";
    return "";
  }

  /* Nobody finishes in time. */
  function soonest() {
    const best = seen.slots.slice().sort(function (a, b) { return a.end - b.end; })[0];
    choice.slot = best;
    seen.note = "Nobody can have you out by " + short(choice.by) + ". The soonest finish is " + short(best.end) + " with " + person(best.resourceId).name + ".";
  }


  /* gentle: moving with the arrow keys or along the rail. What it is now is said when the hand rests. */
  let resting = 0;
  function choose(slot, gentle) {
    seen.another = true;
    choice.slot = slot;
    choice.picked = !same(slot, first());
    seen.note = "";
    clearTimeout(resting);
    paint();
    if (gentle) resting = setTimeout(function () { say(sentence()); }, 500);
    else say(sentence());
  }

  function setService(id, options) {
    if (id === choice.serviceId && !options && !choice.options.length) return;
    seen.another = true;
    choice.serviceId = id;
    choice.options = options || [];
    paintAsk();
    look("service");
  }

  function setDay(date) {
    if (date === choice.date && seen.state !== "broken") return;
    seen.another = true;
    Object.assign(choice, { date: date, by: null, slot: null, picked: false });
    Object.assign(seen, { note: "", next: null });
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
    paint();
    say(sentence());
  }

  /* From a price, a name or "Your usual". */
  function goToBlock() {
    if (window.scrollY > 4) history.pushState(null, "", "#hero");
    $("hero").scrollIntoView();
    $("when").focus({ preventScroll: true });
  }

  async function pickNext(resourceId, note) {
    const next = await ask(core.next, { resourceId: resourceId, count: 1, scan: 21 });
    if (!next.ok || !next.slots.length) return false;
    await pickSlot(next.slots[0], note);
    return true;
  }

  async function pickSlot(slot, note) {
    const mine = turn += 1;
    seen.another = true;
    const answer = await ask(core.slots, { date: slot.date || S.dateOf(slot.start), each: true });
    if (mine !== turn || !answer.ok) return;
    Object.assign(choice, { date: slot.date || S.dateOf(slot.start), by: null });
    const found = answer.slots.find(function (one) { return same(one, slot); });
    if (typeof note === "function") note = note(!!found);
    Object.assign(seen, { state: "ready", slots: answer.slots, note: note || "", next: null });
    choice.slot = found || answer.slots[0] || null;
    choice.picked = !same(choice.slot, answer.slots[0]);
    paint();
    say(((note || "") + " " + sentence()).trim());
  }


  /* Is there a day to show: someone is in. */
  function anyoneIn() { return crew().some(function (one) { return shift(one, choice.date); }); }

  function crew() {
    const all = crewOf(core.shop);
    const working = all.filter(function (one) { return shift(one, choice.date); });
    if (seen.moving) all.sort(function (a, b) { return (b.id === seen.moving.booking.resourceId) - (a.id === seen.moving.booking.resourceId); });
    return working.length === 1 ? working : all;
  }


  function paint() {
    paintDays();
    paintAsk();
    paintBlock();
    paintDay();
    paintUnder();
    tint(blockColor());
    keepFirst();
    document.dispatchEvent(new Event("layover:paint"));
  }

  function keepFirst() {
    if (!seen.moving && choice.serviceId === core.shop.services[0].id && !choice.options.length && crew().length === crewOf(core.shop).length) S.keepFirst();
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
    const more = $("more");
    const last = days.indexOf(choice.date);
    const far = last < 0;
    more.textContent = far ? dayName(choice.date).replace(/^(\w+) \w+ /, "$1 ") : "Calendar";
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
    return full(choice.slot.start) + " with " + person(choice.slot.resourceId).name + ", " + cost(choice.slot.resourceId) + ". Out by " + full(choice.slot.end) + ".";
  }

  /* A visit of their own comes before the next open chair. */
  function showsMine() { return !!seen.mine && !seen.another && !seen.moving && !moveToken; }
  function shownWho() { return showsMine() ? seen.mine.resourceId : choice.slot && seen.state === "ready" ? choice.slot.resourceId : null; }
  function blockColor() { return showsMine() ? colorOf(seen.mine.resourceId) : seen.state === "ready" && choice.slot ? colorOf(choice.slot.resourceId) : "var(--ink)"; }
  function holdWords() { return S.holdWords(service(), price(), cost()); }

  function paintBlock() {
    const slot = choice.slot;
    const take = $("take");
    const back = $("back");
    const phone = core.shop.phoneLabel;
    take.classList.toggle("is-wanted", seen.wants && seen.state === "checking");
    back.hidden = true;
    if (showsMine()) {
      const mine = seen.mine, date = S.dateOf(mine.start);
      $("when").textContent = person(mine.resourceId).name + " has you, " + (isToday(date) ? "today" : dayName(date));
      setTime(mine.start);
      $("who").textContent = mine.what + ". Out by " + short(mine.end) + ".";
      take.textContent = "See your booking";
      back.hidden = false;
      back.textContent = "Book another time";
    } else if (seen.state === "ready" && slot) {
      const name = person(slot.resourceId).name;
      $("when").textContent = heading();
      setTime(slot.start);
      $("who").textContent = "with " + name + ", " + cost(slot.resourceId) + ". Out by " + short(slot.end) + ".";
      take.textContent = (seen.moving ? "Move to " : "Take ") + short(slot.start) + " with " + name;
      back.hidden = same(slot, first()) || !first();
      back.textContent = "Back to the first chair";
    } else if (seen.state === "full") {
      const day = isToday(choice.date) ? "Today" : dayName(choice.date);
      const next = seen.next;
      $("when").textContent = day + " is full." + (next ? " Next chair, " + dayWord(next.date) + ":" : "");
      if (next) {
        const name = person(next.resourceId).name;
        setTime(next.start);
        $("who").textContent = "with " + name + ", " + cost(next.resourceId) + ". Out by " + short(next.end) + ".";
        take.textContent = (seen.moving ? "Look at " : "Take ") + short(next.start) + " " + dayWord(next.date) + " with " + name;
      } else {
        setTime(null, "Nothing open yet");
        $("who").textContent = "We’ll email you if something opens.";
        take.textContent = watchWords();
      }
      back.hidden = !next || !!seen.moving;
      back.textContent = watchWords();
    } else if (seen.state === "checking") {
      $("when").textContent = heading();
      setTime(null, "");
      $("who").textContent = holdWords();
      take.textContent = isToday(choice.date) ? "Take the next open chair" : "Take the first chair";
    } else {
      const off = seen.state === "offline";
      $("when").textContent = off ? "You’re offline. Prices and hours still work." : "The times didn’t load.";
      setTime(null, off ? "Times need a connection" : "Call and we’ll tell you who’s free");
      $("who").textContent = core.open().label + ".";
      take.textContent = phone ? "Call " + phone : "Try again";
    }
    paintUsual();
  }

  /* The time, digit by digit. */
  function setTime(ms, words) {
    const place = $("time");
    if (ms === null) {
      if (place.dataset.shown !== words) {
        const node = make("span", words ? "time__words" : "time__hold", words);
        if (!words) node.setAttribute("aria-hidden", "true");
        place.replaceChildren(node);
      }
      place.dataset.shown = words;
      return;
    }
    const at = clock(ms);
    if (place.dataset.shown === at.short + at.half) return;
    const digits = function () { return Array.from(place.querySelectorAll(".time__digit")).reverse(); };
    const old = digits().map(function (one) { return one.textContent; });
    place.dataset.shown = at.short + at.half;
    $("block").classList.toggle("is-five", at.short.length > 4);
    place.replaceChildren.apply(place, S.bigTime(ms));
    if (!old.length || Kit.still()) return;
    digits().forEach(function (one, i) {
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
    if (seen.mine && seen.another) {
      button.hidden = false;
      button.textContent = "You’re booked: " + S.when(seen.mine.start) + " with " + person(seen.mine.resourceId).name;
      return;
    }
    button.hidden = !usual || showsMine() || seen.state !== "ready" || (same(usual, choice.slot) && usual.serviceId === choice.serviceId);
    if (button.hidden) return;
    const day = isToday(usual.date) ? "" : dayName(usual.date) + ", ";
    button.textContent = "Your usual: " + find("services", usual.serviceId).name.toLowerCase() + " with " + person(usual.resourceId).name + ", " + day + short(usual.start);
  }

  /* Every chair: who has it, and the times that are open in it. */
  function paintDay() {
    const place = $("day");
    if (!anyoneIn()) { place.replaceChildren(); drawn = ""; return; }
    const people = crew();
    const key = JSON.stringify([choice.date, choice.serviceId, choice.options, choice.by, seen.state, people.map(function (one) { return one.id; }), cost(), seen.slots.length,
      seen.slots.map(function (one) { return one.start + one.resourceId; }), choice.by !== null && choice.slot, minuteOfDay()]);
    if (key !== drawn) {
      const held = document.activeElement && document.activeElement.dataset.at;
      drawn = key;
      place.style.setProperty("--who", people.length);
      place.replaceChildren.apply(place, people.map(line));
      if (held) { const again = place.querySelector("[data-at='" + held + "']"); if (again) again.focus({ preventScroll: true }); }
    }
    let tabbed = null;
    const stops = place.querySelectorAll(".stop");
    if (stops.length) {
      place.setAttribute("role", "radiogroup");
      place.setAttribute("aria-label", "Open times, " + (isToday(choice.date) ? "today" : dayName(choice.date)));
    } else { place.removeAttribute("role"); place.removeAttribute("aria-label"); }
    stops.forEach(function (stop) {
      const on = !showsMine() && same(slotOf(stop), choice.slot);
      stop.setAttribute("aria-checked", String(on));
      stop.tabIndex = on ? 0 : -1;
      if (on) tabbed = stop;
    });
    if (!tabbed && stops[0]) stops[0].tabIndex = 0;
    const who = shownWho();
    Array.from(place.children).forEach(function (one) { one.classList.toggle("is-on", one.dataset.who === who); });
  }
  /* "Done today" comes true while the page is open. */
  function minuteOfDay() { return isToday(choice.date) ? crew().map(function (one) { const mine = shift(one, choice.date); return !!mine && mine[1] <= core.time.now(); }).join() : ""; }

  function line(one) {
    const what = service();
    const mine = shift(one, choice.date);
    const quote = does(one, what) ? price(one.id) : null;
    const node = make("div", "line");
    node.dataset.who = one.id;
    node.style.setProperty("--c", one.color);
    node.style.setProperty("--i", crewOf(core.shop).findIndex(function (other) { return other.id === one.id; }));
    const pic = make("span", "line__pic");
    pic.setAttribute("aria-hidden", "true");
    const who = make("p", "line__who");
    const paid = quote ? cost(one.id, true) : "";
    who.append(make("b", "", one.name), make("span", paid.charAt(0) === "P" ? "is-paid" : "", paid));
    const times = make("div", "line__times");
    node.append(pic, who, times);
    const words = function (text) { times.append(make("p", "away", text)); return node; };

    if (!mine || (isToday(choice.date) && mine[1] <= core.time.now())) return words((mine ? "Done today." : isToday(choice.date) ? "Off today." : "Off.") + back(one));
    if (seen.moving && does(one, what) && !samePrice(one.id)) return words("Another price. That’s a new booking.");
    if (!does(one, what)) return words("No " + what.many + (one.note === "Apprentice" ? " yet." : "."));
    if (seen.state !== "ready" && seen.state !== "full") return seen.state === "checking" ? node : words("In " + hourName(mine[0]).replace(/ .M$/, "") + " to " + hourName(mine[1]).replace(/ .M$/, "") + ".");
    const open = seen.slots.filter(function (slot) { return slot.resourceId === one.id && (fits(slot) || same(slot, choice.slot)); });
    if (!open.length) return words(seen.slots.some(function (slot) { return slot.resourceId === one.id; }) ? "Nothing that early." : "Nothing open.");
    /* A row starts again after a time that is booked. */
    open.forEach(function (slot, i) {
      if (i && slot.start - open[i - 1].start > STEP) times.append(make("span", "line__gap"));
      times.append(stop(slot, one));
    });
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

  function stop(slot, one) {
    const node = make("button", "stop", short(slot.start));
    node.type = "button";
    node.dataset.at = slot.start + "/" + slot.resourceId;
    node.setAttribute("role", "radio");
    node.setAttribute("aria-label", full(slot.start) + " with " + one.name + ", out by " + full(slot.end) + ", " + cost(one.id).replace(/\$([\d.]+)/, "$1 dollars"));
    return node;
  }
  function slotOf(node) {
    const key = node.dataset.at;
    return seen.slots.find(function (one) { return one.start + "/" + one.resourceId === key; }) || null;
  }

  function watchWords() { return "Watch " + (isToday(choice.date) ? "today" : dayName(choice.date)); }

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
    $("watch-words").textContent = waits && waits.length ? "Want " + waits.map(function (one) { return one.name; }).join(" or ") + "? We’ll email you if a chair opens." : "Nothing that works? We’ll email you if something opens.";
    $("sample").hidden = core.mode !== "demo" || !seen.slots.length;
    const people = crew();
    const learning = people.find(function (one) { return one.note === "Apprentice"; });
    const notes = [];
    if (people.length === 1) notes.push("Only " + people[0].name + " " + (isToday(choice.date) ? "today." : "that day."));
    const lacks = learning ? core.shop.services.filter(function (one) { return !one.hidden && !does(learning, one); }).map(function (one) { return one.many; }) : [];
    if (learning) notes.push(learning.name + " is an apprentice. Lower price, " + (lacks.length ? "and no " + S.orList(lacks) + " yet." : "same cuts."));
    $("notes").textContent = notes.join(" ");
    $("key").textContent = seen.state === "offline" || seen.state === "broken" ? "This shows who’s in, not what’s open." : "";
  }


  function tint(color) { $("block").style.setProperty("--c", color); }

  function say(words) { $("live").textContent = words; }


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
    if (pack) $("pack-words").textContent = S.packWords(pack) + " Sign in when you book and each cut comes off your count.";
    if (core.shop.gift) $("gift-words").textContent = "Gift cards from " + core.money(core.shop.gift.minCents) + ", by email.";
    const fee = price() && price().policy.noShowFeeCents;
    if (fee) $("terms").textContent = "Cancel or move any time before your start, free. If you don’t show, we charge " + core.money(fee) + " to the card you saved.";
    paintHours();
    paintWeek();
  }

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

  function weekOrder() {
    const shut = [0, 1, 2, 3, 4, 5, 6].filter(function (dow) { return !(core.shop.hours[dow] || []).length; });
    const start = shut.length ? (shut[shut.length - 1] + 1) % 7 : 1;
    return [0, 1, 2, 3, 4, 5, 6].map(function (i) { return (start + i) % 7; });
  }

  /* The next seven days as they will be. */
  function paintWeek() {
    const people = crewOf(core.shop);
    const rows = document.querySelectorAll(".map tr");
    const bare = function (ms) { return hourName(ms).replace(/ .M$/, ""); };
    const today = core.time.today();
    document.querySelector(".map").style.setProperty("--who", people.length);
    rows[0].replaceChildren.apply(rows[0], [cell("td")].concat(people.map(function (one) {
      const head = cell("th", "columnheader");
      const link = make("a", "", one.name);
      head.scope = "col";
      head.style.setProperty("--c", one.color);
      link.href = "#hero";
      link.dataset.next = one.id;
      link.setAttribute("aria-label", "See " + one.name + "’s next openings");
      head.append(link);
      return head;
    })));
    for (let i = 0; i < 7; i += 1) {
      const date = E.time.addDays(today, i);
      const row = rows[i + 1];
      const head = cell("th", "rowheader");
      const name = make("abbr", "", i ? dayName(date).slice(0, 3) : "Today");
      name.title = dayName(date);
      head.scope = "row";
      head.append(name);
      if (i) head.append(make("span", "map__date", String(core.time.parts(core.time.toMs(date, 720)).d)));
      row.classList.toggle("is-today", !i);
      if (!E.hoursOn(core.shop, date).length) {
        const shut = cell("td", "cell", "Closed");
        shut.className = "shut";
        shut.colSpan = people.length;
        row.replaceChildren(head, shut);
        continue;
      }
      row.replaceChildren.apply(row, [head].concat(people.map(function (one) {
        const hours = shift(one, date);
        const td = cell("td", "cell", hours ? bare(hours[0]) + " to " + bare(hours[1]) : "Off");
        td.dataset.who = one.name;
        if (!hours) return td;
        td.className = "on" + (i && shift(one, E.time.addDays(date, -1)) ? "" : " first") + (i < 6 && shift(one, E.time.addDays(date, 1)) ? "" : " last");
        td.style.setProperty("--c", one.color);
        return td;
      })));
    }
    function cell(tag, role, text) {
      const node = make(tag, "", text);
      node.setAttribute("role", role || "cell");
      return node;
    }
  }

  $("day").addEventListener("click", function (event) {
    const node = event.target.closest(".stop");
    if (!node || seen.state !== "ready") return;
    const slot = slotOf(node);
    if (slot) choose(slot);
  });

  /* The arrows go through every open time, chair by chair. */
  $("day").addEventListener("keydown", function (event) {
    const node = event.target.closest(".stop");
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!node || !by) return;
    event.preventDefault();
    const stops = Array.from($("day").querySelectorAll(".stop"));
    const to = stops[(stops.indexOf(node) + by + stops.length) % stops.length];
    const key = to.dataset.at;
    choose(slotOf(to), true);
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
    if (showsMine()) {
      seen.another = true;
      paint();
      say(sentence() || $("when").textContent);
      $("take").focus({ preventScroll: true });
      return;
    }
    if (seen.state === "full") { sheets.watch(); return; }
    choice.slot = first();
    choice.picked = false;
    seen.note = "";
    paint();
    say(sentence());
    $("take").focus({ preventScroll: true });
  });
  $("usual").addEventListener("click", function () {
    if (seen.moving) { backToVisit(""); return; }
    if (seen.mine && seen.another) { location.href = visitLink(); return; }
    const usual = seen.usual;
    choice.serviceId = usual.serviceId;
    choice.options = [];
    pickSlot(usual);
    $("take").focus({ preventScroll: true });
  });
  $("take").addEventListener("click", function () {
    if ($("take").getAttribute("aria-disabled") === "true") return;
    if (showsMine()) location.href = visitLink();
    else if (seen.state === "checking") { seen.wants = true; paintBlock(); say("Taking the next open chair."); }
    else if (seen.moving && seen.state === "ready" && choice.slot) moveIt();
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
    seen.another = true;
    if (link.dataset.see) { choice.serviceId = link.dataset.see; choice.options = []; choice.by = null; }
    goToBlock();
    if (link.dataset.next) {
      const who = person(link.dataset.next), was = service();
      if (!does(who, was)) {
        choice.serviceId = core.shop.services.find(function (one) { return does(who, one); }).id;
        choice.options = [];
      }
      await pickNext(who.id, service() === was ? "" : who.name + " doesn’t do " + was.many + ". For " + service().said + ":");
      return;
    }
    choice.picked = false;
    choice.slot = null;
    paintAsk();
    look("day");
  });


  function onTheMinute() {
    setTimeout(function () {
      paintOpen();
      if (seen.mine && seen.mine.end <= core.time.now()) { seen.mine = S.mine()[0] || null; paint(); }
      if (!document.hidden && seen.state !== "checking") look("clock");
      onTheMinute();
    }, MINUTE - core.time.now() % MINUTE + 50);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && seen.state !== "checking") look("clock"); });
  window.addEventListener("online", function () { look("open"); });
  window.addEventListener("offline", function () { look("clock"); });
  core.on("booking", function () { look("clock"); });
  core.on("catalog", function () { paintLists(); drawn = ""; look("clock"); });
  /* This device was here before. */
  async function findUsual() {
    const last = core.recall("last");
    const one = last && person(last.resourceId), what = last && find("services", last.serviceId);
    if (!one || !what || !does(one, what)) return;
    const next = await core.next({ lines: [{ id: what.id, qty: 1, options: [], variants: {} }], resourceId: one.id, count: 1, scan: 21 });
    if (!next.ok || !next.slots.length) return;
    seen.usual = Object.assign({ serviceId: what.id }, next.slots[0]);
    paintUsual();
  }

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
    location.replace(S.visitHref(token));
  }

  async function beginMoving(token) {
    const answer = await core.manage.get(token);
    if (!answer.ok || !answer.can.move) { seen.moving = { token: token }; backToVisit(""); return; }
    const booking = answer.booking, line = booking.lines[0];
    seen.moving = { token: token, booking: booking };
    choice.serviceId = line.id;
    choice.options = S.optionIds(line);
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

  function pickUp() {
    const again = core.recall("again");
    core.remember("again", null);
    if (!again || !find("services", again.serviceId)) return false;
    seen.another = true;
    const who = again.resourceId && person(again.resourceId);
    choice.serviceId = again.serviceId;
    choice.options = (again.options || []).filter(function (id) { return find("options", id); });
    if (again.slot) pickSlot(again.slot).then(function () { if (again.open && choice.slot && choice.slot.start === again.slot.start) sheets.booking(); });
    else if (who && does(who, service())) pickNext(who.id).then(function (found) { if (!found) look("open"); });
    else look("open");
    return true;
  }


  const moveToken = location.hash === "#move" ? kept() : null;
  const sheets = window.LayoverSheets({
    core: core, shared: S, choice: choice, seen: seen, service: service, price: price, lines: lines, rangeText: rangeText, openDays: openDays,
    setService: setService, setDay: setDay, pickSlot: pickSlot, look: look, paint: paint, watchWords: watchWords, watchable: watchable,
    serviceWords: serviceWords, findUsual: findUsual
  });

  function visitLink() { return S.visitHref(seen.mine.token); }
  async function checkMine() {
    const had = seen.mine;
    if (!had) return;
    const answer = await core.manage.get(had.token);
    if (!answer.ok && !["not_found", "expired", "bad_request"].includes(answer.error.code)) return;
    if (answer.ok) S.keepMine(answer.booking, had.token); else S.dropMine(had.token);
    seen.mine = S.mine()[0] || null;
    if (JSON.stringify(seen.mine) !== JSON.stringify(had)) paint();
  }
  function paintOpen() { $("open-now").textContent = core.open().label; }

  /* The room at the top (room.js) shows this choice as light, and sets it. */
  window.Layover = { core: core, shared: S, kit: Kit, choice: choice, seen: seen, choose: choose, pickNext: pickNext, setDay: setDay, shift: shift, crew: function () { return crewOf(core.shop); }, does: function (one) { return does(one, service()); }, shownWho: shownWho, showsMine: showsMine, price: price, color: blockColor };

  const opensOn = openDays(1)[0];
  if (opensOn) choice.date = opensOn;
  if (moveToken) document.documentElement.classList.add("is-moving");
  seen.mine = S.mine()[0] || null;
  const early = window.pressed ? window.pressed.id : "";
  window.chairHeard = true;
  seen.wants = (early === "take" || early === "desk-take") && !seen.mine && !moveToken;
  $("for").classList.remove("is-wanted");
  paintLists();
  paintOpen();
  paint();
  if (early === "for" && !moveToken) sheets.services();
  core.pay.resume().then(function (back) {
    return core.ready().then(function () {
      if (moveToken) { beginMoving(moveToken); return; }
      (back ? Promise.resolve(false) : sheets.reopen()).then(function (again) {
        if (!again && !pickUp()) { look("open"); return; }
        /* An early press on the button is not kept for later. */
        if (again && seen.wants && seen.state === "ready" && choice.slot) sheets.booking();
        seen.wants = false;
      });
      findUsual();
      checkMine();
      if (back) sheets.afterBank(back);
    });
  }).catch(function () { settle(null, navigator.onLine ? "broken" : "offline", "open"); });
  onTheMinute();
  document.documentElement.classList.add("is-ready");
})();
