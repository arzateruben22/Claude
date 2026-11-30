/* Lumevina — This Week's Openings (last-minute availability)
 *
 * Evelyn's tool for filling gaps: slower weeks and cancellations. She picks
 * a day, a time and the treatments it's open for (Dashboard → Settings →
 * This week's openings), and for each opening an incentive:
 *
 *   percent   a % off the visit          (e.g. 10% off)
 *   dollar    a $ amount off             (e.g. $20 off)
 *   price     special pricing: the visit at a set price
 *   addon     a complimentary add-on      (e.g. "Complimentary dermaplaning upgrade")
 *   none      just the time, no incentive
 *
 * and who it's for: new clients, returning clients, or both. The homepage
 * section sits above the booking calendar, shows only while she has it
 * switched on and has openings still free, and hides itself otherwise. A
 * small banner on the homepage ("A few appointments are available this week")
 * can point to it.
 *
 * Members first (Nov 30 2026): a new opening can go to Glow and Glow Premium
 * members for its first 24 hours (her "Members first" box, on by default);
 * everyone else sees it after that. The server holds the same line.
 *
 * Openings live on the same calendar as every other booking
 * (js/booking.js): a booked opening's time is taken like any other, so it
 * disappears; a past one is dropped. Booking that time (from the card, or
 * the regular calendar) applies its incentive by itself, when the treatment
 * and the client fit. An existing appointment can't be moved into an opening.
 *
 * DEMO: saved in this browser (lumevina_flash). LIVE: the site_settings row
 * "openings" (functions/studio → openings_set with her studio key); the
 * server prices the booking from it (_shared/bookings.ts → priceVisit).
 */
(function () {
  "use strict";

  var KEY = "lumevina_flash";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var keyOf = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var dateOf = function (k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var fmt = function (m) {
    var h = Math.floor(m / 60), mm = m % 60;
    return (h % 12 || 12) + ":" + pad(mm) + " " + (h < 12 ? "AM" : "PM");
  };
  var money = function (n) { n = Number(n) || 0; return "$" + (n % 1 ? n.toFixed(2) : n); };
  var SV = function () { return window.LUMEVINA_SERVICES; };
  var svcName = function (id) { var s = SV() && SV().get(id); return s ? s.name : id; };

  /* an older opening ({ serviceId }, 10% off) reads as the new shape */
  var clean = function (o) {
    if (!o || !/^\d{4}-\d{2}-\d{2}$/.test(o.dayKey) || typeof o.slot !== "number") return null;
    var services = Array.isArray(o.services) ? o.services.filter(Boolean) : o.serviceId ? [o.serviceId] : [];
    var inc = o.incentive && typeof o.incentive === "object" ? o.incentive : { type: "percent", value: 10 };
    if (["percent", "dollar", "price", "addon", "none"].indexOf(inc.type) === -1) inc = { type: "none" };
    return { id: o.id || "f" + o.dayKey + o.slot, dayKey: o.dayKey, slot: o.slot, services: services,
      incentive: { type: inc.type, value: Number(inc.value) || 0, label: String(inc.label || "").slice(0, 120) },
      audience: o.audience === "new" || o.audience === "returning" ? o.audience : "all", claimed: o.claimed || null,
      /* members see and book a new opening first: everyone else from this moment (ISO), or at once when absent */
      membersUntil: typeof o.membersUntil === "string" ? o.membersUntil : null };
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

  /* the incentive, in words, and what it takes off a price */
  var label = function (o) {
    var i = o.incentive;
    return i.type === "percent" ? i.value + "% off" : i.type === "dollar" ? money(i.value) + " off"
      : i.type === "price" ? "Special price: " + money(i.value) : i.type === "addon" ? (i.label || "Complimentary add-on") : "";
  };
  var discount = function (o, price) {
    var i = o.incentive, p = Number(price) || 0;
    var off = i.type === "percent" ? p * i.value / 100 : i.type === "dollar" ? i.value : i.type === "price" ? p - i.value : 0;
    return Math.max(0, Math.min(p, Math.round(off * 100) / 100));
  };
  var future = function (o) {
    var d = dateOf(o.dayKey); d.setMinutes(o.slot);
    return d.getTime() > Date.now();
  };
  /* members' 24-hour head start on a new opening (both memberships) */
  var MEMBERS_FIRST_MS = 24 * 36e5;
  var isMember = function () {
    var LM = window.LumevinaMembership, a = window.LumevinaAccount && window.LumevinaAccount.current();
    var email = a && a.email;
    return !!(LM && email && LM.isMember(LM.get(email)));
  };
  var membersOnlyNow = function (o) { return !!o.membersUntil && Date.parse(o.membersUntil) > Date.now(); };
  var visibleTo = function (o) { return !membersOnlyNow(o) || isMember(); };
  /* the opening for this day and time that fits these treatments and this client, if any */
  var match = function (dayKey, slot, serviceIds, isNew) {
    var st = read();
    if (!st.on) return null;
    return st.offers.filter(function (o) {
      if (o.claimed || o.dayKey !== dayKey || o.slot !== slot || !future(o) || !visibleTo(o)) return false;
      if (o.audience === "new" && isNew === false) return false;
      if (o.audience === "returning" && isNew === true) return false;
      return !o.services.length || (serviceIds || []).some(function (id) { return o.services.indexOf(id) !== -1; });
    })[0] || null;
  };
  /* is this stretch of a day held as an opening (an existing appointment can't move into one) */
  var holds = function (dayKey, start, dur) {
    var st = read();
    if (!st.on) return false;
    return st.offers.some(function (o) { return !o.claimed && o.dayKey === dayKey && future(o) && start < o.slot + 30 && o.slot < start + dur; });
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
        services: o.services, incentive: o.incentive, audience: o.audience,
        membersUntil: o.membersFirst ? new Date(Date.now() + MEMBERS_FIRST_MS).toISOString() : null });
      if (c) { s.offers.push(c); write(s); }
      return c;
    },
    remove: function (id) { var s = read(); s.offers = s.offers.filter(function (o) { return o.id !== id; }); write(s); },
    claim: function (id, ref) { var s = read(); s.offers.forEach(function (o) { if (o.id === id) o.claimed = ref || true; }); write(s); },
    match: match, holds: holds, label: label, discount: discount,
    /* the stretch around an opening (an hour before to three after): the demo keeps it clear of its sample busy times */
    near: function (dayKey, cell) { var st = read(); return st.on && st.offers.some(function (o) { return !o.claimed && o.dayKey === dayKey && cell >= o.slot - 60 && cell < o.slot + 180; }); },
    saveStatus: function () { return saveStatus; },
    onChange: function (f) { listeners.push(f); },
    fmt: fmt, dateOf: dateOf, keyOf: keyOf
  };

  /* ═══ the homepage section, and its banner ═══ */
  var section = document.getElementById("flash");
  var list = document.getElementById("flash-list");
  var banner = document.getElementById("openings-banner");
  var B = window.LumevinaBooking;
  if (section && list && B && !B.external) {
    /* still bookable: in the future, and at least one of its treatments fits that time */
    var bookableFor = function (o) {
      if (o.claimed || !future(o) || !visibleTo(o)) return null;
      var ids = o.services.length ? o.services : B.list().filter(function (x) { return !x.addon; }).map(function (x) { return x.id; }).slice(0, 1);
      return ids.filter(function (id) {
        return B.service(id) && B.times(o.dayKey, id).some(function (t) { return t.slot === o.slot && t.free; });
      });
    };
    var audienceLine = { "new": "New clients", returning: "Returning clients", all: "" };
    var paint = function () {
      var st = read();
      var offers = st.on ? st.offers.map(function (o) { return { o: o, ids: bookableFor(o) }; })
        .filter(function (x) { return x.ids && x.ids.length; })
        .sort(function (a, b) { return a.o.dayKey === b.o.dayKey ? a.o.slot - b.o.slot : a.o.dayKey < b.o.dayKey ? -1 : 1; })
        .slice(0, 8) : [];
      list.textContent = "";
      section.hidden = !offers.length;
      if (banner) banner.hidden = !(offers.length && st.banner);
      offers.forEach(function (x) {
        var o = x.o;
        var li = document.createElement("li");
        li.className = "flash-card";
        var top = document.createElement("div");
        top.className = "flash-top";
        var when = document.createElement("p");
        when.className = "flash-when";
        when.textContent = dateOf(o.dayKey).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
        top.appendChild(when);
        if (membersOnlyNow(o)) {
          var mf = document.createElement("span");
          mf.className = "flash-aud flash-members";
          mf.textContent = "Members first";
          top.appendChild(mf);
        } else if (audienceLine[o.audience]) {
          var aud = document.createElement("span");
          aud.className = "flash-aud";
          aud.textContent = audienceLine[o.audience];
          top.appendChild(aud);
        }
        var time = document.createElement("p");
        time.className = "flash-time";
        time.textContent = fmt(o.slot);
        var what = document.createElement("p");
        what.className = "flash-what";
        what.textContent = x.ids.map(svcName).join(" or ");
        li.append(top, time, what);
        if (label(o)) {
          var perk = document.createElement("p");
          perk.className = "flash-perk";
          perk.textContent = label(o);
          li.appendChild(perk);
        }
        var go = document.createElement("button");
        go.type = "button";
        go.className = "btn btn-solid flash-go";
        go.textContent = "Reserve this opening";
        go.addEventListener("click", function () { B.open(x.ids[0], { dayKey: o.dayKey, slot: o.slot, offer: o.id, choices: x.ids }); });
        li.appendChild(go);
        list.appendChild(li);
      });
    };
    paint();
    F.onChange(paint);
    if (window.LumevinaHours && window.LumevinaHours.onChange) window.LumevinaHours.onChange(paint);
    document.addEventListener("lumevina:booked", function () { setTimeout(paint, 50); });
    document.addEventListener("lumevina:availability", paint);
  } else if (banner) banner.hidden = true;

  /* ═══ the dashboard editor ═══ */
  var form = document.getElementById("flash-form");
  if (form) {
    var SVC = SV();
    var day = document.getElementById("fl-day"), time = document.getElementById("fl-time"),
        svcBox = document.getElementById("fl-svcs"), rows = document.getElementById("fl-list"),
        msg = document.getElementById("fl-msg"), incType = document.getElementById("fl-inc"),
        incVal = document.getElementById("fl-inc-val"), incLabel = document.getElementById("fl-inc-label"),
        aud = document.getElementById("fl-aud"), onBox = document.getElementById("fl-on"), banBox = document.getElementById("fl-banner");
    var todayKey = keyOf(new Date());
    day.min = todayKey;
    if (!day.value) day.value = todayKey;
    for (var m = 8 * 60; m <= 18 * 60 + 30; m += 30) {
      var op = document.createElement("option");
      op.value = String(m); op.textContent = fmt(m);
      if (m === 13 * 60) op.selected = true;
      time.appendChild(op);
    }
    var all = ((SVC && SVC.all) || []).filter(function (s) { return !s.addon && !s.ask; });
    (SVC ? SVC.menu : []).forEach(function (g) {
      var items = all.filter(function (s) { return s.sector === g.key; });
      if (!items.length) return;
      var fs = document.createElement("fieldset"); fs.className = "fl-svc-group";
      var lg = document.createElement("legend"); lg.textContent = g.group; fs.appendChild(lg);
      items.forEach(function (s) {
        var l = document.createElement("label"), c = document.createElement("input");
        c.type = "checkbox"; c.value = s.id;
        l.append(c, document.createTextNode(" " + s.name)); fs.appendChild(l);
      });
      svcBox.appendChild(fs);
    });
    var syncInc = function () {
      var t = incType.value;
      incVal.closest("label").hidden = !(t === "percent" || t === "dollar" || t === "price");
      incLabel.closest("label").hidden = t !== "addon";
      incVal.placeholder = t === "percent" ? "10" : t === "dollar" ? "20" : "150";
      incVal.previousSibling.textContent = t === "percent" ? "Percent off " : t === "dollar" ? "Dollars off " : "Special price $ ";
    };
    incType.addEventListener("change", syncInc); syncInc();
    var paintSettings = function () { var st = read(); onBox.checked = st.on; banBox.checked = st.banner; };
    onBox.addEventListener("change", function () { F.setOn(onBox.checked); msg.textContent = onBox.checked ? "The section shows on the website while you have openings." : "Hidden from the website. Your openings are kept for when you switch it back on."; });
    banBox.addEventListener("change", function () { F.setBanner(banBox.checked); msg.textContent = banBox.checked ? "The homepage banner shows while you have openings." : "Banner off."; });
    var audName = { all: "Everyone", "new": "New clients only", returning: "Returning clients only" };
    var paintRows = function () {
      paintSettings();
      var offers = read().offers.slice().sort(function (a, b) { return a.dayKey === b.dayKey ? a.slot - b.slot : a.dayKey < b.dayKey ? -1 : 1; });
      rows.textContent = "";
      if (!offers.length) {
        var none = document.createElement("li");
        none.className = "fl-none";
        none.textContent = "No openings yet. Add a time you'd like to fill.";
        rows.appendChild(none);
        return;
      }
      offers.forEach(function (o) {
        var li = document.createElement("li");
        li.className = "fl-row";
        var t = document.createElement("span");
        var gone = o.claimed ? " · booked" : !future(o) ? " · passed" : "";
        t.textContent = dateOf(o.dayKey).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) +
          ", " + fmt(o.slot) + " · " + (o.services.length ? o.services.map(svcName).join(", ") : "Any treatment") +
          " · " + (label(o) || "No incentive") + " · " + audName[o.audience] +
          (membersOnlyNow(o) ? " · members first until " + new Date(o.membersUntil).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "") + gone;
        if (gone) t.className = "fl-past";
        var rm = document.createElement("button");
        rm.type = "button"; rm.className = "crm-plan-btn"; rm.textContent = "Remove";
        rm.addEventListener("click", function () { F.remove(o.id); });
        li.append(t, rm);
        rows.appendChild(li);
      });
    };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var services = [].map.call(svcBox.querySelectorAll("input:checked"), function (c) { return c.value; });
      if (!day.value) { msg.textContent = "Pick a day."; return; }
      if (day.value < todayKey) { msg.textContent = "Pick today or a day ahead."; return; }
      if (!services.length) { msg.textContent = "Pick at least one treatment for this opening."; return; }
      var t = incType.value, v = Number(incVal.value);
      if ((t === "percent" || t === "dollar" || t === "price") && !(v > 0)) { msg.textContent = "Add the amount for the incentive."; incVal.focus(); return; }
      if (t === "percent" && v > 100) { msg.textContent = "A percentage can't be more than 100."; return; }
      if (t === "addon" && !incLabel.value.trim()) { msg.textContent = "Write the complimentary add-on, e.g. Complimentary dermaplaning upgrade."; incLabel.focus(); return; }
      var mfBox = document.getElementById("fl-members");
      F.add({ dayKey: day.value, slot: Number(time.value), services: services, audience: aud.value, membersFirst: !!(mfBox && mfBox.checked),
        incentive: { type: t, value: v || 0, label: incLabel.value.trim() } });
      msg.textContent = read().on ? "Added. It shows in This Week's Openings while that time is free, and disappears once it's booked or past." : "Added. Switch the section on (above) to show it on the website.";
      [].forEach.call(svcBox.querySelectorAll("input:checked"), function (c) { c.checked = false; });
    });
    F.onChange(paintRows);
    paintRows();
  }
})();
