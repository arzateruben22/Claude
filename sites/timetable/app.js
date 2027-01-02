/* The choice of a chair and a time, the controls under the picture, and the lists. The picture is stage.js. Why it is the way it is: NOTES.md. */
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

  const choice = {
    serviceId: core.shop.services[0].id,
    options: [],
    date: core.time.today(),
    by: null,
    who: null,         // only this barber. null is anyone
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
  function asked(slot) { return !choice.who || slot.resourceId === choice.who; }
  function first() {
    const own = seen.moving && seen.slots.find(function (one) { return fits(one) && asked(one) && one.resourceId === seen.moving.booking.resourceId; });
    return own || seen.slots.find(function (one) { return fits(one) && asked(one); }) || null;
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
      const gone = choice.who && !seen.slots.some(asked) ? person(choice.who) : null;
      if (gone) choice.who = null;
      const still = had && seen.slots.find(function (one) { return same(one, had) && fits(one); });
      if (still && (choice.picked || why === "clock")) { choice.slot = still; if (why === "clock") seen.note = said; }
      else {
        choice.slot = first();
        if (!choice.slot) soonest();
        else if (gone) seen.note = noChair(gone) + " First that’s open:";
        else if (had && !still) seen.note = reason(had, why);
        choice.picked = false;
      }
      if (choice.by !== null && !seen.slots.some(function (one) { return one.end === choice.by; }) && !seen.note && why === "service" && fits(seen.slots[0])) choice.by = null;
    } else choice.picked = false;
    paint();
    if (seen.note || why === "service" || why === "day") say(((seen.note || heading() + ":") + " " + (sentence() || $("note").textContent)).trim());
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
    const best = seen.slots.filter(asked).sort(function (a, b) { return a.end - b.end; })[0];
    choice.slot = best;
    seen.note = (choice.who ? person(choice.who).name + " can’t" : "Nobody can") + " have you out by " + short(choice.by) + ". The soonest finish is " + short(best.end) + " with " + person(best.resourceId).name + ".";
  }


  /* gentle: moving with the arrow keys or along the dial. What it is now is said when the hand rests. */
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

  /* Only this barber, or anyone again. */
  function setWho(id) {
    if (seen.state !== "ready") return;
    seen.another = true;
    const one = id && person(id), at = choice.slot ? choice.slot.start : 0;
    if (!id) { choice.who = null; seen.note = ""; paint(); say("Anyone. " + sentence()); return; }
    if (!does(one, service()) || (seen.moving && !samePrice(id))) { seen.note = noChair(one); paint(); say(seen.note); return; }
    const all = seen.slots.filter(function (slot) { return slot.resourceId === id; }), open = all.filter(fits);
    if (open.length) { choice.who = id; choose(open.find(function (slot) { return slot.start >= at; }) || open[open.length - 1]); return; }
    if (all.length) { seen.note = one.name + " can’t have you out by " + short(choice.by) + "."; paint(); say(seen.note); return; }
    const words = noChair(one);
    pickNext(id, words + " First opening:").then(function (found) { if (found) return; seen.note = words; paint(); say(words); });
  }

  /* Why this barber has no time on the day that is shown. */
  function noChair(one) {
    const day = isToday(choice.date) ? "today" : "on " + dayName(choice.date), mine = shift(one, choice.date);
    if (!does(one, service())) return one.name + " doesn’t do " + service().many + (one.note === "Apprentice" ? " yet." : ".");
    if (seen.moving && !samePrice(one.id)) return one.name + " is another price. That’s a new booking.";
    if (!mine) return one.name + " is off " + day + ".";
    return isToday(choice.date) && mine[1] <= core.time.now() ? one.name + " is done for today." : one.name + " is full " + day + ".";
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
    if (window.scrollY > 4) history.pushState(null, "", "#stage");
    $("stage").scrollIntoView();
    $("when").focus({ preventScroll: true });
  }

  async function pickNext(resourceId, note) {
    const next = await ask(core.next, { resourceId: resourceId, count: 1, scan: 21 });
    if (!next.ok || !next.slots.length) return false;
    choice.who = resourceId;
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
    if (choice.who && choice.who !== slot.resourceId) choice.who = null;
    choice.slot = found || first();
    choice.picked = !same(choice.slot, first());
    paint();
    say(((note || "") + " " + sentence()).trim());
  }


  function crew() {
    const all = crewOf(core.shop);
    const working = all.filter(function (one) { return shift(one, choice.date); });
    return working.length === 1 ? working : all;
  }


  function paint() {
    paintDays();
    paintAsk();
    paintCrew();
    paintDial();
    paintBlock();
    paintUnder();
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
        tab.setAttribute("aria-controls", "dial");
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
    /* A phone has room for one day: the one that is shown. A wide page has the next four, and the calendar. */
    $("day-what").textContent = dayShort(choice.date);
    $("more-what").textContent = far ? dayShort(choice.date) : "Calendar";
    more.classList.toggle("is-on", far);
    more.setAttribute("aria-label", dayName(choice.date) + ". Pick another day");
  }

  function dayShort(date) { return isToday(date) ? "Today" : dayName(date).replace(/^(\w+) \w+ /, "$1 "); }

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

  /* ---------- the names and the dial ---------- */

  /* Who is free at the time that is shown has a light on. */
  function paintCrew() {
    const place = $("crew"), people = crew();
    const key = people.map(function (one) { return one.id + one.name; }).join();
    if (place.dataset.key !== key) {
      place.dataset.key = key;
      place.replaceChildren.apply(place, [{ id: "", name: "Anyone" }].concat(people).map(function (one) {
        const node = make("button", "crew__one", one.name);
        node.type = "button";
        node.dataset.who = one.id;
        node.setAttribute("role", "radio");
        return node;
      }));
    }
    place.hidden = people.length < 2;
    const at = choice.slot && seen.state === "ready" && !showsMine() ? choice.slot.start : 0;
    Array.from(place.children).forEach(function (node) {
      const id = node.dataset.who, on = (choice.who || "") === id;
      node.setAttribute("aria-checked", String(on));
      node.tabIndex = on ? 0 : -1;
      if (!id) return;
      const open = seen.state !== "ready" || seen.slots.some(function (slot) { return slot.resourceId === id; });
      node.classList.toggle("is-free", !!at && seen.slots.some(function (slot) { return slot.start === at && slot.resourceId === id && fits(slot); }));
      node.classList.toggle("is-off", !open);
    });
  }

  /* Every start that is open, once. */
  function starts() {
    if (seen.state !== "ready") return [];
    return Array.from(new Set(seen.slots.filter(function (one) { return (fits(one) && asked(one)) || same(one, choice.slot); }).map(function (one) { return one.start; })));
  }
  /* Who takes it: whoever has the chair now, else the chair that is nearest. */
  function slotAt(start) {
    const order = crewOf(core.shop).map(function (one) { return one.id; });
    const at = choice.slot ? order.indexOf(choice.slot.resourceId) : 0;
    const far = function (one) { return Math.abs(order.indexOf(one.resourceId) - at); };
    return seen.slots.filter(function (one) { return one.start === start && asked(one) && (fits(one) || same(one, choice.slot)); }).sort(function (a, b) { return far(a) - far(b); })[0] || null;
  }

  function paintDial() {
    const place = $("dial"), times = starts();
    const key = times.join() + (times.length ? "" : seen.state);
    if (place.dataset.key !== key) {
      const held = place.contains(document.activeElement);
      place.dataset.key = key;
      place.classList.toggle("is-empty", !times.length);
      place.replaceChildren.apply(place, times.length ? times.map(stop) : [make("p", "dial__words", seen.state === "full" ? dayShort(choice.date) + " is full" : "")]);
      if (held) { const again = place.querySelector("[data-at='" + (choice.slot || {}).start + "']"); if (again) again.focus({ preventScroll: true }); }
    }
    if (times.length) {
      place.setAttribute("role", "radiogroup");
      place.setAttribute("aria-label", "Open times, " + (isToday(choice.date) ? "today" : dayName(choice.date)) + (choice.who ? ", with " + person(choice.who).name : ""));
    } else { place.removeAttribute("role"); place.removeAttribute("aria-label"); }
    const mine = showsMine();
    Array.from(place.querySelectorAll(".stop")).forEach(function (node, i) {
      const on = !mine && !!choice.slot && Number(node.dataset.at) === choice.slot.start;
      node.setAttribute("aria-checked", String(on));
      node.tabIndex = on || (!i && (mine || !choice.slot)) ? 0 : -1;
      if (on) { const slot = choice.slot; node.setAttribute("aria-label", full(slot.start) + " with " + person(slot.resourceId).name + ", out by " + full(slot.end)); roll(i); }
      else node.setAttribute("aria-label", full(Number(node.dataset.at)));
    });
  }
  function stop(start) {
    const node = make("button", "stop"), at = clock(start);
    node.type = "button";
    node.dataset.at = start;
    node.setAttribute("role", "radio");
    node.append(make("span", "", at.short));
    return node;
  }

  /* The dial turns to the time that is chosen, and the time that stands in the middle is the one that is chosen. */
  let guided = 0, pulled = null;
  function wideness() { const one = $("dial").querySelector(".stop"); return one ? one.getBoundingClientRect().width : 0; }
  function roll(i) {
    const place = $("dial"), to = Math.round(i * wideness());
    if (pulled || Math.abs(place.scrollLeft - to) < 2) return;
    guided = Date.now() + 900;
    place.scrollTo({ left: to, behavior: Kit.still() || !place.dataset.rolled ? "auto" : "smooth" });
    place.dataset.rolled = "1";
  }
  (function () {
    const place = $("dial");
    const hand = function () { guided = 0; };
    ["touchstart", "wheel", "pointerdown"].forEach(function (name) { place.addEventListener(name, hand, { passive: true }); });
    place.addEventListener("scrollend", hand);
    place.addEventListener("scroll", function () {
      if (Date.now() < guided || seen.state !== "ready") return;
      const all = place.querySelectorAll(".stop"), node = all[Math.max(0, Math.min(all.length - 1, Math.round(place.scrollLeft / (wideness() || 1))))];
      if (!node || (choice.slot && Number(node.dataset.at) === choice.slot.start && !showsMine())) return;
      const slot = slotAt(Number(node.dataset.at));
      pulled = true;
      if (slot) choose(slot, true);
      pulled = null;
    }, { passive: true });
    /* A mouse pulls it too. */
    let from = null;
    place.addEventListener("pointerdown", function (event) { if (event.pointerType === "mouse" && !event.button) from = { x: event.clientX, left: place.scrollLeft, moved: false }; });
    addEventListener("pointermove", function (event) {
      if (!from) return;
      const by = event.clientX - from.x;
      if (!from.moved && Math.abs(by) < 5) return;
      if (!from.moved) { from.moved = true; place.classList.add("is-held"); }
      place.scrollLeft = from.left - by;
    });
    addEventListener("pointerup", function () {
      if (!from) return;
      const was = from;
      setTimeout(function () { from = null; }, 0);
      if (!was.moved) return;
      place.classList.remove("is-held");
      const i = starts().indexOf((choice.slot || {}).start);
      if (i >= 0) roll(i);
    });
    place.addEventListener("click", function (event) {
      const node = event.target.closest(".stop");
      if (!node || (from && from.moved) || seen.state !== "ready") return;
      const slot = slotAt(Number(node.dataset.at));
      if (slot) choose(slot);
    });
    place.addEventListener("keydown", function (event) {
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      const all = Array.from(place.querySelectorAll(".stop")), at = all.indexOf(event.target.closest(".stop"));
      if (at < 0 || (!by && event.key !== "Home" && event.key !== "End")) return;
      event.preventDefault();
      const to = all[event.key === "Home" ? 0 : event.key === "End" ? all.length - 1 : Math.max(0, Math.min(all.length - 1, at + by))];
      const slot = slotAt(Number(to.dataset.at));
      if (slot) choose(slot, true);
      to.focus({ preventScroll: true });
    });
    addEventListener("resize", function () { const i = starts().indexOf((choice.slot || {}).start); if (i >= 0) { place.dataset.rolled = ""; roll(i); } });
  })();

  $("crew").addEventListener("click", function (event) { const node = event.target.closest("[data-who]"); if (node) setWho(node.dataset.who || null); });
  $("crew").addEventListener("keydown", function (event) {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const all = Array.from($("crew").children), at = all.indexOf(event.target.closest("[data-who]"));
    if (!by || at < 0) return;
    event.preventDefault();
    const to = all[(at + by + all.length) % all.length];
    setWho(to.dataset.who || null);
    (all.find(function (one) { return one.tabIndex === 0; }) || to).focus({ preventScroll: true });
  });

  /* ---------- what is written in the mirrors ---------- */

  function board() {
    const mine = showsMine() ? seen.mine : null, ready = seen.state === "ready";
    const slot = mine || (ready ? choice.slot : seen.state === "full" ? seen.next : null), all = crewOf(core.shop);
    const face = function (ms, more) { const at = clock(ms); return Object.assign({ time: at.short, half: at.half }, more); };
    return {
      chair: slot ? all.findIndex(function (one) { return one.id === slot.resourceId; }) : -1,
      minute: core.time.parts(slot ? slot.start : core.time.now()).minutes,
      mirrors: all.slice(0, 4).map(function (one) {
        const day = isToday(choice.date) ? " today" : "";
        if (slot && slot.resourceId === one.id) return face(slot.start, { free: true, top: topWords(mine), low: "Out by " + short(slot.end), label: mine ? "Your booking, " + full(slot.start) + " with " + one.name : full(slot.start) + " with " + one.name + ", out by " + full(slot.end) });
        if (mine || !slot || !ready) return null;
        const open = seen.slots.filter(function (other) { return other.resourceId === one.id && fits(other); });
        if (!open.length) {
          const hours = shift(one, choice.date);
          const text = !does(one, service()) ? "No " + service().many : seen.moving && !samePrice(one.id) ? "Another price" : !hours ? "Off" + day : hours[1] <= core.time.now() ? "Done" + day : "Full" + day;
          return { free: false, low: text, label: one.name + ": " + text };
        }
        const same_ = open.find(function (other) { return other.start === slot.start; });
        if (same_) return face(same_.start, { free: true, low: "Free too", label: full(same_.start) + " with " + one.name });
        const next = open.find(function (other) { return other.start > slot.start; }), last = next || open[open.length - 1];
        return face(last.start, { free: false, top: next ? "Next" : "Last", label: full(last.start) + " with " + one.name });
      })
    };
  }
  function topWords(mine) {
    if (mine) return "You’re booked" + (isToday(S.dateOf(mine.start)) ? "" : ", " + dayShort(S.dateOf(mine.start)));
    const slot = seen.state === "full" ? seen.next : choice.slot, date = S.dateOf(slot.start);
    if (!isToday(date)) return dayShort(date);
    if (seen.moving) return "Your new time";
    if (choice.picked) return "Today";
    const wait = Math.ceil((slot.start - core.time.now()) / MINUTE);
    return wait < 2 ? "Free now" : wait < 60 ? "Free in " + wait + " min" : choice.who ? "Next opening" : "Next open chair";
  }

  /* The words over the button, the price and the button. The time itself is in the mirror. */
  function paintBlock() {
    const slot = choice.slot, take = $("take"), phone = core.shop.phoneLabel;
    const put = function (head, button, cost_, note, back) {
      $("when").textContent = head;
      take.textContent = button;
      $("cost").textContent = cost_ || "";
      $("cost").hidden = !cost_;
      $("note").textContent = note || "";
      $("note").hidden = !note;
      $("back").textContent = back || "";
      $("back").hidden = !back;
    };
    take.classList.toggle("is-wanted", seen.wants && seen.state === "checking");
    if (showsMine()) {
      const mine = seen.mine, date = S.dateOf(mine.start), name = person(mine.resourceId).name;
      put(name + " has you, " + (isToday(date) ? "today" : dayName(date)) + ", " + full(mine.start), "See your booking", "", mine.what + " with " + name + ".", "Book another time");
    } else if (seen.state === "ready" && slot) {
      const name = person(slot.resourceId).name;
      put(heading(), (seen.moving ? "Move to " : "Take ") + short(slot.start) + " with " + name, cost(slot.resourceId, true), seen.note);
    } else if (seen.state === "full") {
      const day = isToday(choice.date) ? "Today" : dayName(choice.date), next = seen.next;
      if (next) put(day + " is full. Next chair, " + dayWord(next.date) + ":", (seen.moving ? "Look at " : "Take ") + short(next.start) + " " + dayWord(next.date) + " with " + person(next.resourceId).name, cost(next.resourceId, true), "", seen.moving ? "" : watchWords());
      else put(day + " is full.", watchWords(), "", "Nothing open yet. We’ll email you if something opens.");
    } else if (seen.state === "checking") put(heading(), isToday(choice.date) ? "Take the next open chair" : "Take the first chair", price() ? cost(null, true) : "");
    else {
      const off = seen.state === "offline";
      put("Times", phone ? "Call " + phone : "Try again", "", (off ? "You’re offline. Prices and hours still work, times need a connection." : "The times didn’t load. Call and we’ll tell you who’s free.") + " " + core.open().label + ".");
    }
    paintUsual();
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
    button.hidden = !usual || showsMine() || seen.state !== "ready" || !!seen.note || (same(usual, choice.slot) && usual.serviceId === choice.serviceId);
    if (button.hidden) return;
    const day = isToday(usual.date) ? "" : dayName(usual.date) + ", ";
    button.textContent = "Your usual: " + find("services", usual.serviceId).name.toLowerCase() + " with " + person(usual.resourceId).name + ", " + day + short(usual.start);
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
    const people = crew();
    const learning = people.find(function (one) { return one.note === "Apprentice"; });
    const notes = [];
    if (people.length === 1) notes.push("Only " + people[0].name + " " + (isToday(choice.date) ? "today." : "that day."));
    const lacks = learning ? core.shop.services.filter(function (one) { return !one.hidden && !does(learning, one); }).map(function (one) { return one.many; }) : [];
    if (learning) notes.push(learning.name + " is an apprentice. Lower price, " + (lacks.length ? "and no " + S.orList(lacks) + " yet." : "same cuts."));
    $("notes").textContent = notes.join(" ");
  }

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
      link.href = "#stage";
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
    } else if (seen.state === "full") sheets.watch();
  });
  $("usual").addEventListener("click", function () {
    if (seen.moving) { backToVisit(""); return; }
    if (seen.mine && seen.another) { location.href = visitLink(); return; }
    const usual = seen.usual;
    choice.serviceId = usual.serviceId;
    choice.options = [];
    choice.who = null;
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
  ["more", "day-open"].forEach(function (id) { $(id).addEventListener("click", function () { sheets.days(); }); });
  $("watch").addEventListener("click", function () { sheets.watch(); });
  $("pack").addEventListener("click", function () { sheets.pack(); });
  $("gift").addEventListener("click", function () { sheets.gift(); });

  document.addEventListener("click", async function (event) {
    const link = event.target.closest("[data-see], [data-next]");
    if (!link) return;
    event.preventDefault();
    seen.another = true;
    if (link.dataset.see) { choice.serviceId = link.dataset.see; choice.options = []; choice.by = null; if (choice.who && !does(person(choice.who), service())) choice.who = null; }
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
  core.on("catalog", function () { paintLists(); $("crew").dataset.key = $("dial").dataset.key = ""; look("clock"); });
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

  /* The picture (stage.js) shows this choice as light, and hands back the chair that is pressed. */
  window.Layover = { core: core, shared: S, kit: Kit, choice: choice, seen: seen, board: board, crew: function () { return crewOf(core.shop); },
    mirror: function (one) { if (!one) return; if (showsMine()) location.href = visitLink(); else setWho(one.id); } };

  const opensOn = openDays(1)[0];
  if (opensOn) choice.date = opensOn;
  if (moveToken) document.documentElement.classList.add("is-moving");
  seen.mine = S.mine()[0] || null;
  const early = window.pressed ? window.pressed.id : "";
  window.chairHeard = true;
  seen.wants = early === "take" && !seen.mine && !moveToken;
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
