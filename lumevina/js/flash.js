/* Lumevina — Last-Minute Openings (last-minute availability)
 *
 * Evelyn's tool for filling a gap: a cancellation, a slow afternoon. She picks the exact
 * treatment, day and time (Studio → Last-Minute Openings), and for it:
 *
 *   a flash price      that treatment at a set price, for that time only (add-ons stay at their regular price)
 *   or another offer   a % off, a $ amount off, or a complimentary add-on (kept from before, tucked under "Another kind of offer")
 *   or just the time   no discount
 *
 * and who it's for: new clients, returning clients, or both. Any five minutes will do, so a
 * gap at 1:15 PM is booked at 1:15 PM (the calendar's other times are on the half hour).
 *
 * Clients see it on the homepage under Last-Minute Availability, as a Last-Minute Opening:
 *
 *   Thursday at 1:15 PM · Lumevina Custom Facial
 *   $185 · Regularly $200
 *   For returning clients booking a new appointment. Please keep any existing appointment as scheduled.
 *   [ Book this opening ]
 *
 * Tapping it opens the booking with that treatment, that time and the flash price already
 * chosen. It is for a NEW booking: an eligible returning client can claim it and keeps every
 * appointment they already have, exactly as scheduled; an existing appointment can't be moved
 * into one. Once the time is booked, or it's less than two hours away (the server's own
 * lead time for booking online), or it has passed, the card goes by itself. The section sits
 * above the booking calendar, shows only while she has it switched on and has openings still
 * free, and hides itself otherwise; a small banner can point to it.
 *
 * No head start (Dec 1 2026): an opening is for everyone the moment she posts it. Neither
 * membership gets early access to it (the server holds the same line).
 *
 * Openings live on the same calendar as every other booking (js/booking.js): the opening's
 * time is added to the day's times for the clients it's for (marked ✦), a booked opening's
 * time is taken like any other, and booking it applies its price by itself when the
 * treatment and the client fit.
 *
 * DEMO: saved in this browser (lumevina_flash). LIVE: the site_settings row "openings"
 * (functions/studio → openings_set with her studio key); the server checks the opening again
 * and prices the booking from it (_shared/openings.ts → checkOffer, _shared/bookings.ts → priceVisit).
 */
(function () {
  "use strict";

  var KEY = "lumevina_flash";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var LEAD = 120;   /* minutes: the server books nothing closer than two hours online */
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var keyOf = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var dateOf = function (k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var fmt = function (m) {
    var h = Math.floor(m / 60), mm = m % 60;
    return (h % 12 || 12) + ":" + pad(mm) + " " + (h < 12 ? "AM" : "PM");
  };
  var money = function (n) { n = Number(n) || 0; return "$" + (n % 1 ? n.toFixed(2) : n); };
  var SV = function () { return window.LUMEVINA_SERVICES; };
  var svc = function (id) { return SV() && SV().get(id) || null; };
  var svcName = function (id) { var s = svc(id); return s ? s.name : id; };

  /* an older opening ({ serviceId }, 10% off) reads as the new shape */
  var clean = function (o) {
    if (!o || !/^\d{4}-\d{2}-\d{2}$/.test(o.dayKey) || typeof o.slot !== "number") return null;
    var services = Array.isArray(o.services) ? o.services.filter(Boolean) : o.serviceId ? [o.serviceId] : [];
    var inc = o.incentive && typeof o.incentive === "object" ? o.incentive : { type: "percent", value: 10 };
    if (["price", "percent", "dollar", "addon", "none"].indexOf(inc.type) === -1) inc = { type: "none" };
    return { id: o.id || "f" + o.dayKey + o.slot, dayKey: o.dayKey, slot: o.slot, services: services,
      incentive: { type: inc.type, value: Number(inc.value) || 0, label: String(inc.label || "").slice(0, 120) },
      audience: o.audience === "new" || o.audience === "returning" ? o.audience : "all", claimed: o.claimed || null };
  };
  var read = function () {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private mode */ }
    s = s && typeof s === "object" ? s : null;
    return {
      saved: !!s,
      on: s ? s.on !== false : true,
      banner: s ? !!s.banner : false,
      offers: s && Array.isArray(s.offers) ? s.offers.map(clean).filter(Boolean) : []
    };
  };
  var listeners = [];
  var emit = function () { listeners.forEach(function (f) { try { f(); } catch (e) { /* a listener failing must not stop the others */ } }); };
  var saveStatus = null;
  var write = function (st) {
    var v = { on: !!st.on, banner: !!st.banner, offers: st.offers, at: new Date().toISOString() };
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode */ }
    emit();
    if (!LIVE) return;
    var key = "";
    try { key = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
    if (!key) { saveStatus = "no_key"; emit(); return; }
    saveStatus = "saving";
    fetch(base + "/functions/v1/studio", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
      body: JSON.stringify({ action: "openings_set", value: { on: v.on, banner: v.banner, offers: v.offers } })
    }).then(function (r) { saveStatus = r.ok ? "saved" : "failed"; }, function () { saveStatus = "failed"; }).then(emit);
  };
  window.addEventListener("storage", function (e) { if (e.key === KEY) emit(); });
  if (LIVE && window.fetch) {
    fetch(base + "/rest/v1/site_settings?key=eq.openings&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var v = rows && rows[0] && rows[0].value;
        if (!v) return;
        try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode */ }
        emit();
      }, function () { /* offline: the last copy stands */ });
  }

  /* the offer, in words */
  var label = function (o) {
    var i = o.incentive;
    return i.type === "price" ? "Flash price " + money(i.value) : i.type === "percent" ? i.value + "% off" : i.type === "dollar" ? money(i.value) + " off"
      : i.type === "addon" ? (i.label || "Complimentary add-on") : "";
  };
  /* the visit's service the offer is for (a flash price is that treatment's price, never the whole visit's): items = [{ id, price }] */
  var baseOf = function (o, items, coveredId) {
    if (!items) return null;
    var hit = null;
    items.forEach(function (x) { if (!hit && o.services.indexOf(x.id) !== -1) hit = x; });
    if (!hit && !o.services.length) hit = items[0] || null;
    return !hit || hit.id === coveredId ? 0 : Number(hit.price) || 0;
  };
  /* what it takes off: a flash price off its own treatment; a % or $ off the visit's price. items and coveredId are optional (an older caller). */
  var discount = function (o, price, items, coveredId) {
    var i = o.incentive, p = Number(price) || 0, off = 0;
    if (i.type === "percent") off = p * i.value / 100;
    else if (i.type === "dollar") off = i.value;
    else if (i.type === "price") { var b = baseOf(o, items, coveredId); off = (b == null ? p : b) - i.value; }
    return Math.max(0, Math.min(p, Math.round(off * 100) / 100));
  };
  var startsAt = function (o) { var d = dateOf(o.dayKey); d.setMinutes(o.slot); return d.getTime(); };
  var future = function (o) { return startsAt(o) > Date.now(); };
  /* still bookable online: at least two hours ahead */
  var open = function (o) { return startsAt(o) > Date.now() + LEAD * 60000; };
  var fits = function (o, ids) { return !o.services.length || (ids || []).some(function (id) { return o.services.indexOf(id) !== -1; }); };
  /* the opening for this day and time that fits these treatments and this client, if any (isNew: true / false / null = not known) */
  var match = function (dayKey, slot, serviceIds, isNew) {
    var st = read();
    if (!st.on) return null;
    return st.offers.filter(function (o) {
      if (o.claimed || o.dayKey !== dayKey || o.slot !== slot || !open(o)) return false;
      if (o.audience === "new" && isNew === false) return false;
      if (o.audience === "returning" && isNew === true) return false;
      return fits(o, serviceIds);
    })[0] || null;
  };
  /* the exact times Evelyn opened on a day for these treatments and this client: the calendar adds them to the half-hour times.
     Only for a client it's known to be for (a returning-only opening isn't listed to someone who hasn't said they're returning). */
  var slots = function (dayKey, serviceIds, isNew) {
    var st = read(), out = [];
    if (!st.on) return out;
    st.offers.forEach(function (o) {
      if (o.claimed || o.dayKey !== dayKey || !open(o) || !fits(o, serviceIds)) return;
      if (o.audience === "new" && isNew !== true) return;
      if (o.audience === "returning" && isNew !== false) return;
      if (out.indexOf(o.slot) === -1) out.push(o.slot);
    });
    return out.sort(function (a, b) { return a - b; });
  };
  /* the minutes an opening takes on her day: its longest treatment in half hours, and her 30 minutes of cleaning after */
  var spanOf = function (o) {
    var d = 30;
    o.services.forEach(function (id) { var s = svc(id); if (s && s.min) d = Math.max(d, Math.ceil(s.min / 30) * 30); });
    return d + 30;
  };
  /* is this stretch of a day (an existing appointment being moved) on an opening that's still free? It can't be moved into one */
  var holds = function (dayKey, start, dur) {
    var st = read();
    if (!st.on) return false;
    return st.offers.some(function (o) { return !o.claimed && o.dayKey === dayKey && future(o) && start < o.slot + spanOf(o) && o.slot < start + dur + 30; });
  };
  /* "Thursday at 1:15 PM": today and tomorrow by name, the week by its day, later by its date */
  var whenText = function (o) {
    var d = dateOf(o.dayKey), t0 = new Date(); t0.setHours(0, 0, 0, 0);
    var days = Math.round((d - t0) / 864e5);
    var day = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days > 1 && days < 7 ? d.toLocaleDateString("en-US", { weekday: "long" })
      : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    return day + " at " + fmt(o.slot);
  };
  var audienceLine = function (o) {
    return o.audience === "returning" ? "For returning clients booking a new appointment. Please keep any existing appointment as scheduled."
      : o.audience === "new" ? "For new clients booking their first appointment."
      : "For new and returning clients booking a new appointment. Please keep any existing appointment as scheduled.";
  };
  /* "Regularly $200" and what it costs with the offer, for a single treatment: { regular, now, from } or null */
  var priceOf = function (o, id) {
    var s = svc(id);
    if (!s || !(Number(s.price) > 0)) return null;
    var reg = Number(s.price);
    return { regular: reg, now: Math.round((reg - discount(o, reg, [{ id: id, price: reg }], null)) * 100) / 100, from: !!s.from };
  };

  var F = window.LumevinaFlash = {
    all: function () { return read().offers; },
    saved: function () { return read().saved; },
    settings: function () { var s = read(); return { on: s.on, banner: s.banner }; },
    setOn: function (on) { var s = read(); s.on = !!on; write(s); },
    setBanner: function (on) { var s = read(); s.banner = !!on; write(s); },
    add: function (o) {
      var s = read();
      var c = clean({ id: "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), dayKey: o.dayKey, slot: o.slot,
        services: o.services, incentive: o.incentive, audience: o.audience });
      if (c) {
        /* the ones from more than two weeks ago are done with */
        var cut = Date.now() - 14 * 864e5;
        s.offers = s.offers.filter(function (x) { return startsAt(x) > cut; });
        s.offers.push(c); write(s);
      }
      return c;
    },
    remove: function (id) { var s = read(); s.offers = s.offers.filter(function (o) { return o.id !== id; }); write(s); },
    claim: function (id, ref) { var s = read(); s.offers.forEach(function (o) { if (o.id === id) o.claimed = ref || true; }); write(s); },
    match: match, slots: slots, holds: holds, label: label, discount: discount, priceOf: priceOf, when: whenText, audienceLine: audienceLine,
    /* the stretch around an opening (an hour before to three after): the demo keeps it clear of its sample busy times */
    near: function (dayKey, cell) { var st = read(); return st.on && st.offers.some(function (o) { return !o.claimed && o.dayKey === dayKey && cell >= o.slot - 60 && cell < o.slot + 180; }); },
    saveStatus: function () { return saveStatus; },
    onChange: function (f) { listeners.push(f); },
    fmt: fmt, dateOf: dateOf, keyOf: keyOf, open: open, future: future
  };

  /* ═══ the homepage section, and its banner ═══ */
  var section = document.getElementById("flash");
  var list = document.getElementById("flash-list");
  var banner = document.getElementById("openings-banner");
  var B = window.LumevinaBooking;
  if (section && list && B && !B.external) {
    var clientOf = function (o) { return o.audience === "new" ? "new" : o.audience === "returning" ? "returning" : null; };
    /* still bookable: two hours ahead or more, and at least one of its treatments is free at that time for the clients it's for */
    var bookableFor = function (o) {
      if (o.claimed || !open(o)) return null;
      var ids = o.services.length ? o.services : B.list().filter(function (x) { return !x.addon; }).map(function (x) { return x.id; }).slice(0, 1);
      return ids.filter(function (id) {
        return B.service(id) && B.times(o.dayKey, id, [], clientOf(o)).some(function (t) { return t.slot === o.slot && t.free; });
      });
    };
    var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    var paint = function () {
      var st = read();
      var offers = st.on ? st.offers.map(function (o) { return { o: o, ids: bookableFor(o) }; })
        .filter(function (x) { return x.ids && x.ids.length; })
        /* a client who has booked here before isn't shown what is for new clients */
        .filter(function (x) { return !(x.o.audience === "new" && B.hasBooked && B.hasBooked()); })
        .sort(function (a, b) { return a.o.dayKey === b.o.dayKey ? a.o.slot - b.o.slot : a.o.dayKey < b.o.dayKey ? -1 : 1; })
        .slice(0, 8) : [];
      list.textContent = "";
      section.hidden = !offers.length;
      /* the small "Last-minute openings" link under the booking buttons: only while she has openings to promote */
      document.querySelectorAll("[data-lastminute]").forEach(function (a) { a.hidden = !offers.length; });
      if (banner) banner.hidden = !(offers.length && st.banner);
      offers.forEach(function (x) {
        var o = x.o, one = x.ids.length === 1 ? x.ids[0] : null;
        var li = el("li", "flash-card");
        li.setAttribute("data-offer", o.id);
        li.appendChild(el("p", "flash-kicker", "Last-Minute Opening"));
        li.appendChild(el("h3", "flash-title", whenText(o) + " · " + x.ids.map(svcName).join(" or ")));
        /* $185 · Regularly $200 */
        var pr = one ? priceOf(o, one) : null, line = el("p", "flash-price");
        if (pr && pr.now < pr.regular) {
          line.append(el("strong", "", (pr.from ? "from " : "") + money(pr.now)), document.createTextNode(" · Regularly " + (pr.from ? "from " : "") + money(pr.regular)));
        } else if (pr) {
          line.appendChild(el("strong", "", (pr.from ? "from " : "") + money(pr.regular)));
          if (label(o)) line.appendChild(document.createTextNode(" · " + label(o)));
        } else if (label(o)) line.appendChild(el("strong", "", label(o)));
        if (line.childNodes.length) li.appendChild(line);
        li.appendChild(el("p", "flash-for", audienceLine(o)));
        var go = el("button", "btn btn-solid flash-go", "Book this opening");
        go.type = "button";
        /* the treatment, the time, the flash price and who it's for: all chosen before the sheet opens */
        go.addEventListener("click", function () { B.open(x.ids[0], { dayKey: o.dayKey, slot: o.slot, offer: o.id, choices: x.ids, clientType: clientOf(o) }); });
        li.appendChild(go);
        list.appendChild(li);
      });
    };
    paint();
    F.onChange(paint);
    if (window.LumevinaHours && window.LumevinaHours.onChange) window.LumevinaHours.onChange(paint);
    document.addEventListener("lumevina:booked", function () { setTimeout(paint, 50); });
    document.addEventListener("lumevina:availability", paint);
    /* a time passing takes a card away: look again every minute */
    setInterval(paint, 60000);
  } else if (banner) banner.hidden = true;

  /* ═══ the dashboard editor ═══ */
  var form = document.getElementById("flash-form");
  if (form) {
    var SVC = SV();
    var svcSel = document.getElementById("fl-svc"), day = document.getElementById("fl-day"), time = document.getElementById("fl-time"),
        price = document.getElementById("fl-price"), reg = document.getElementById("fl-reg"), rows = document.getElementById("fl-list"),
        msg = document.getElementById("fl-msg"), incType = document.getElementById("fl-inc"),
        incVal = document.getElementById("fl-inc-val"), incLabel = document.getElementById("fl-inc-label"),
        aud = document.getElementById("fl-aud"), onBox = document.getElementById("fl-on"), banBox = document.getElementById("fl-banner");
    var todayKey = keyOf(new Date());
    day.min = todayKey;
    if (!day.value) day.value = todayKey;
    /* one treatment, each with what it costs: the flash price is set against that */
    var all = ((SVC && SVC.all) || []).filter(function (s) { return !s.addon && !s.ask && Number(s.price) > 0; });
    (SVC ? SVC.menu : []).forEach(function (g) {
      var items = all.filter(function (s) { return s.sector === g.key; });
      if (!items.length) return;
      var og = document.createElement("optgroup"); og.label = g.group;
      items.forEach(function (s) {
        var o = document.createElement("option");
        o.value = s.id; o.textContent = s.name + " · " + (s.from ? "from " : "") + money(s.price);
        og.appendChild(o);
      });
      svcSel.appendChild(og);
    });
    var syncReg = function () {
      var s = svc(svcSel.value);
      reg.textContent = s ? "Regularly " + (s.from ? "from " : "") + money(s.price) + ". Leave blank for just the time, no discount." : "";
    };
    svcSel.addEventListener("change", syncReg); syncReg();
    var syncInc = function () {
      var t = incType.value;
      incVal.closest("label").hidden = !(t === "percent" || t === "dollar");
      incLabel.closest("label").hidden = t !== "addon";
      incVal.placeholder = t === "percent" ? "10" : "20";
      incVal.previousSibling.textContent = t === "percent" ? "Percent off " : "Dollars off ";
    };
    incType.addEventListener("change", syncInc); syncInc();
    var paintSettings = function () { var st = read(); onBox.checked = st.on; banBox.checked = st.banner; };
    onBox.addEventListener("change", function () { F.setOn(onBox.checked); msg.textContent = onBox.checked ? "Last-Minute Openings show on the website while you have openings." : "Hidden from the website. Your openings are kept for when you switch it back on."; });
    banBox.addEventListener("change", function () { F.setBanner(banBox.checked); msg.textContent = banBox.checked ? "The homepage banner shows while you have openings." : "Banner off."; });
    var audName = { all: "New and returning clients", "new": "New clients", returning: "Returning clients" };
    var paintRows = function () {
      paintSettings();
      var offers = read().offers.slice().sort(function (a, b) { return a.dayKey === b.dayKey ? a.slot - b.slot : a.dayKey < b.dayKey ? -1 : 1; });
      rows.textContent = "";
      if (!offers.length) {
        var none = document.createElement("li");
        none.className = "fl-none";
        none.textContent = "No openings yet. Pick a gap you'd like to fill.";
        rows.appendChild(none);
        return;
      }
      offers.forEach(function (o) {
        var li = document.createElement("li");
        li.className = "fl-row";
        var t = document.createElement("span");
        var gone = o.claimed ? "Booked" : !future(o) ? "Passed" : !open(o) ? "Less than 2 hours away, so it's no longer shown" : "";
        var one = o.services.length === 1 ? priceOf(o, o.services[0]) : null;
        var what = o.incentive.type === "price" && one ? money(o.incentive.value) + " (regularly " + money(one.regular) + ")" : label(o) || "Just the time";
        t.textContent = dateOf(o.dayKey).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) +
          ", " + fmt(o.slot) + " · " + (o.services.length ? o.services.map(svcName).join(", ") : "Any treatment") +
          " · " + what + " · " + audName[o.audience] + (gone ? " · " + gone : "");
        if (gone) t.className = "fl-past";
        var rm = document.createElement("button");
        rm.type = "button"; rm.className = "crm-plan-btn"; rm.textContent = "Remove";
        rm.addEventListener("click", function () { F.remove(o.id); });
        li.append(t, rm);
        rows.appendChild(li);
      });
    };
    /* her hours that day: an opening outside them, or on a blocked time, could never be booked */
    var hoursProblem = function (dayKey, slot, dur) {
      var H = window.LumevinaHours;
      if (!H || !H.hoursFor) return "";
      var d = dateOf(dayKey), h = H.hoursFor(d);
      var name = d.toLocaleDateString("en-US", { weekday: "long" });
      if (!h) return "You're closed that day (" + name + "). Open it first in Your calendar, or pick another day.";
      if (slot < h.open || slot + dur > h.close) return "That's outside your hours on " + name + " (" + fmt(h.open) + " to " + fmt(h.close) + ") for a " + dur + "-minute treatment. Pick a time inside them.";
      if (h.lunch != null && slot < h.lunchEnd && slot + dur > h.lunch) return "That runs into your break on " + name + " (" + fmt(h.lunch) + " to " + fmt(h.lunchEnd) + ").";
      if (H.blocksFor && H.blocksFor(dayKey).some(function (b) { return slot < b[1] && slot + dur > b[0]; })) return "You've blocked out part of that time in Your calendar.";
      return "";
    };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var id = svcSel.value, s = svc(id);
      if (!s) { msg.textContent = "Pick the treatment this opening is for."; svcSel.focus(); return; }
      if (!day.value) { msg.textContent = "Pick a day."; day.focus(); return; }
      if (day.value < todayKey) { msg.textContent = "Pick today or a day ahead."; day.focus(); return; }
      var hm = String(time.value || "").split(":"), slot = (+hm[0]) * 60 + (+hm[1] || 0);
      if (!time.value || isNaN(slot)) { msg.textContent = "Pick the time."; time.focus(); return; }
      if (slot % 5) { msg.textContent = "Use a time on the five minutes (1:15, 1:20, 1:25…)."; time.focus(); return; }
      var at = dateOf(day.value); at.setMinutes(slot);
      if (at.getTime() < Date.now() + LEAD * 60000) { msg.textContent = "That's less than two hours from now, and clients can't book online that close. Pick a later time."; time.focus(); return; }
      var dur = Math.max(30, Math.ceil((Number(s.min) || 60) / 30) * 30);
      var bad = hoursProblem(day.value, slot, dur);
      if (bad) { msg.textContent = bad; return; }
      if (read().offers.some(function (o) { return o.dayKey === day.value && o.slot === slot && o.services.indexOf(id) !== -1 && !o.claimed; })) { msg.textContent = "You already have this opening."; return; }
      var inc = { type: "none", value: 0, label: "" }, flash = price.value.trim(), other = incType.value;
      if (flash !== "" && other) { msg.textContent = "Choose a flash price or another kind of offer, not both."; return; }
      if (flash !== "") {
        var v = Number(flash);
        if (!(v > 0)) { msg.textContent = "Type the flash price in dollars, like 185."; price.focus(); return; }
        if (v >= Number(s.price)) { msg.textContent = "A flash price is less than the regular price (" + money(s.price) + "). Type a lower amount, or leave it blank."; price.focus(); return; }
        inc = { type: "price", value: v, label: "" };
      } else if (other === "percent" || other === "dollar") {
        var n = Number(incVal.value);
        if (!(n > 0)) { msg.textContent = "Add the amount for the offer."; incVal.focus(); return; }
        if (other === "percent" && n > 100) { msg.textContent = "A percentage can't be more than 100."; return; }
        inc = { type: other, value: n, label: "" };
      } else if (other === "addon") {
        if (!incLabel.value.trim()) { msg.textContent = "Write the complimentary add-on, e.g. Complimentary dermaplaning upgrade."; incLabel.focus(); return; }
        inc = { type: "addon", value: 0, label: incLabel.value.trim() };
      }
      F.add({ dayKey: day.value, slot: slot, services: [id], audience: aud.value, incentive: inc });
      msg.textContent = (read().on ? "Added. It shows under Last-Minute Availability while that time is free, and goes by itself once it's booked or the time has passed."
        : "Added. Switch Last-Minute Openings on (above) to show it on the website.");
      price.value = ""; incType.value = ""; incVal.value = ""; incLabel.value = ""; syncInc();
    });
    F.onChange(paintRows);
    paintRows();
    /* a minute passing can move one to "Passed" */
    setInterval(paintRows, 60000);
  }
})();
