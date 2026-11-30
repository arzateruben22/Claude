/* Lumevina — flash openings
 *
 * Evelyn's tool for slow weeks: she picks a day, a time and a treatment
 * (Dashboard → Settings → Flash openings) and that time is 10% off. The
 * home page's "Open this week, 10% off" section lists the ones still free;
 * tapping one opens the booking sheet on that exact time with the 10% off
 * taken in the summary. The section stays hidden when there are none.
 *
 * Besides the one starred 10%-off time the calendar picks by itself each
 * day (js/booking.js), these are hers, by hand.
 *
 * DEMO: saved in this browser (lumevina_flash), like her hours. Until she
 * has saved her own, the site shows two sample openings (marked "Sample")
 * so the section can be seen. LIVE: needs the flash_slots table filled from
 * the dashboard (see GO-LIVE.md); until then the live site shows only what
 * is saved on the device that reads it.
 */
(function () {
  "use strict";

  var KEY = "lumevina_flash";
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var keyOf = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var dateOf = function (k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var fmt = function (m) {
    var h = Math.floor(m / 60), mm = m % 60;
    return (h % 12 || 12) + ":" + pad(mm) + " " + (h < 12 ? "AM" : "PM");
  };

  var read = function () {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.offers)) return s;
    } catch (e) { /* private mode */ }
    return null;
  };
  var write = function (offers) {
    try { localStorage.setItem(KEY, JSON.stringify({ offers: offers, at: new Date().toISOString() })); } catch (e) { /* private mode */ }
    listeners.forEach(function (f) { try { f(); } catch (e) { /* a listener failing must not stop the others */ } });
  };
  var listeners = [];
  window.addEventListener("storage", function (e) { if (e.key === KEY) listeners.forEach(function (f) { f(); }); });

  var clean = function (o) {
    return o && /^\d{4}-\d{2}-\d{2}$/.test(o.dayKey) && typeof o.slot === "number" && o.serviceId;
  };

  var F = window.LumevinaFlash = {
    all: function () { var s = read(); return s ? s.offers.filter(clean) : []; },
    saved: function () { return !!read(); },
    add: function (o) {
      var offers = F.all();
      offers.push({ id: "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        dayKey: o.dayKey, slot: o.slot, serviceId: o.serviceId });
      write(offers);
    },
    remove: function (id) { write(F.all().filter(function (o) { return o.id !== id; })); },
    onChange: function (f) { listeners.push(f); },
    fmt: fmt, dateOf: dateOf, keyOf: keyOf
  };

  /* ═══ the home page section ═══ */
  var section = document.getElementById("flash");
  var list = document.getElementById("flash-list");
  var B = window.LumevinaBooking;
  if (section && list && B && !B.external) {
    var SV = window.LUMEVINA_SERVICES;
    var stillFree = function (o) {
      var d = dateOf(o.dayKey), today = new Date(); today.setHours(0, 0, 0, 0);
      if (d < today) return false;
      return B.times(o.dayKey, o.serviceId).some(function (t) { return t.slot === o.slot && t.free; });
    };
    /* two samples, only until Evelyn has saved her own (and never on the live site) */
    var samples = function () {
      var out = [], pick = B.list().filter(function (x) { return /^custom-facial/.test(x.id) && !/dermaplan/.test(x.id); })[0] || B.list()[0], svc = pick && pick.id;
      if (!svc) return out;
      var now = new Date();
      for (var i = 1; i < 21 && out.length < 2; i++) {
        var k = keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
        var t = B.times(k, svc).filter(function (x) { return x.free; });
        if (!t.length) continue;
        out.push({ id: "sample" + out.length, dayKey: k, slot: t[Math.floor(t.length / 2)].slot, serviceId: svc, sample: true });
      }
      return out;
    };
    var paint = function () {
      var offers = F.all();
      if (!F.saved() && !B.live) offers = samples();
      offers = offers.filter(function (o) { return B.service(o.serviceId) && stillFree(o); })
        .sort(function (a, b) { return a.dayKey === b.dayKey ? a.slot - b.slot : a.dayKey < b.dayKey ? -1 : 1; })
        .slice(0, 6);
      list.textContent = "";
      section.hidden = !offers.length;
      offers.forEach(function (o) {
        var s = B.service(o.serviceId);
        var li = document.createElement("li");
        li.className = "flash-card";
        var when = document.createElement("p");
        when.className = "flash-when";
        when.textContent = dateOf(o.dayKey).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
        var time = document.createElement("p");
        time.className = "flash-time";
        time.textContent = fmt(o.slot);
        var what = document.createElement("p");
        what.className = "flash-what";
        what.textContent = ((SV && SV.get(o.serviceId) || {}).name || s.name);
        var perk = document.createElement("p");
        perk.className = "flash-perk";
        perk.textContent = "10% off";
        var go = document.createElement("button");
        go.type = "button";
        go.className = "btn btn-solid flash-go";
        go.textContent = "Book this time";
        go.addEventListener("click", function () { B.open(o.serviceId, { dayKey: o.dayKey, slot: o.slot, flash: true }); });
        li.append(when, time, what, perk, go);
        if (o.sample) {
          var tag = document.createElement("span");
          tag.className = "flash-sample";
          tag.textContent = "Sample";
          li.appendChild(tag);
        }
        list.appendChild(li);
      });
    };
    paint();
    F.onChange(paint);
    if (window.LumevinaHours && window.LumevinaHours.onChange) window.LumevinaHours.onChange(paint);
  }

  /* ═══ the dashboard editor ═══ */
  var form = document.getElementById("flash-form");
  if (form) {
    var SVC = window.LUMEVINA_SERVICES;
    var day = document.getElementById("fl-day"), time = document.getElementById("fl-time"),
        svcSel = document.getElementById("fl-svc"), rows = document.getElementById("fl-list"),
        msg = document.getElementById("fl-msg");
    var todayKey = keyOf(new Date());
    day.min = todayKey;
    if (!day.value) day.value = todayKey;
    for (var m = 8 * 60; m <= 18 * 60 + 30; m += 30) {
      var op = document.createElement("option");
      op.value = String(m); op.textContent = fmt(m);
      if (m === 13 * 60) op.selected = true;
      time.appendChild(op);
    }
    var all = (SVC && SVC.all) || [];
    all.filter(function (s) { return !s.addon && !s.ask; }).forEach(function (s) {
      var o = document.createElement("option");
      o.value = s.id; o.textContent = s.name;
      svcSel.appendChild(o);
    });
    var nameOf = function (id) { return (SVC && SVC.get(id) || {}).name || id; };
    var paintRows = function () {
      var offers = F.all().sort(function (a, b) { return a.dayKey === b.dayKey ? a.slot - b.slot : a.dayKey < b.dayKey ? -1 : 1; });
      rows.textContent = "";
      if (!offers.length) {
        var none = document.createElement("li");
        none.className = "fl-none";
        none.textContent = "None yet. Add a time you'd like to fill.";
        rows.appendChild(none);
        return;
      }
      offers.forEach(function (o) {
        var li = document.createElement("li");
        li.className = "fl-row";
        var t = document.createElement("span");
        t.textContent = dateOf(o.dayKey).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) +
          ", " + fmt(o.slot) + " · " + nameOf(o.serviceId) + " · 10% off";
        if (o.dayKey < todayKey) t.className = "fl-past";
        var rm = document.createElement("button");
        rm.type = "button"; rm.className = "crm-plan-btn"; rm.textContent = "Remove";
        rm.addEventListener("click", function () { F.remove(o.id); });
        li.append(t, rm);
        rows.appendChild(li);
      });
    };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!day.value || !svcSel.value) { msg.textContent = "Pick a day and a treatment."; return; }
      if (day.value < todayKey) { msg.textContent = "Pick today or a day ahead."; return; }
      F.add({ dayKey: day.value, slot: Number(time.value), serviceId: svcSel.value });
      msg.textContent = "Added. It shows on the website at 10% off while that time is still open.";
    });
    F.onChange(paintRows);
    paintRows();
  }
})();
