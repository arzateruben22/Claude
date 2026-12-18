/* Lumevina — dashboard: hours, days off and blocked times (Dec 2 2026)
 * Evelyn closes a whole day, blocks a few hours on a day, or changes her usual week. Everything goes through
 * js/hours.js, which saves it for the website (functions/studio → hours_set); the booking calendar reads it on load
 * and the server refuses a time outside it (functions/book).
 * Dec 9 2026: several days at once. Tap each day on the calendar, or pick a date and a "through" date; closing or
 * blocking then covers every picked day in one save, and a closed stretch is listed (and opened again) as one line.
 */
(function () {
  "use strict";
  var H = window.LumevinaHours, card = document.getElementById("hours-card");
  if (!H || !card) return;
  var $ = function (s) { return card.querySelector(s); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var mins = function (v) { var m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? +m[1] * 60 + +m[2] : null; };
  var hhmm = function (n) { return (n < 600 ? "0" : "") + Math.floor(n / 60) + ":" + (n % 60 < 10 ? "0" : "") + (n % 60); };
  var nice = function (key) { return H.dateOf(key).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
  var md = function (key) { return H.dateOf(key).toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
  var nextKey = function (key) { var d = H.dateOf(key); return H.keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)); };
  var today = H.keyOf(new Date());
  var dateIn = $(".hc-date"), thruIn = $(".hc-thru"), msg = $(".hc-msg"), offBtn = $(".hc-off"), blockBtn = $(".hc-block");
  dateIn.min = today;
  dateIn.value = today;
  if (thruIn) thruIn.min = today;

  /* the days she's working on: picked on the calendar or as a range; none picked means the Date box */
  var picked = [];
  var range = function (a, b) { var out = [], k = a; while (k <= b && out.length < 400) { out.push(k); k = nextKey(k); } return out; };
  var targets = function () { return (picked.length ? picked.slice() : dateIn.value ? [dateIn.value] : []).filter(function (k) { return k >= today; }); };
  /* "Dec 22", "Dec 22 – Dec 28", "Dec 22, Dec 24 and Jan 3", "Dec 22, Dec 24, Dec 30 and 4 more" */
  var label = function (keys) {
    if (!keys.length) return "";
    if (keys.length === 1) return md(keys[0]);
    var contiguous = keys.every(function (k, i) { return !i || nextKey(keys[i - 1]) === k; });
    if (contiguous) return md(keys[0]) + " – " + md(keys[keys.length - 1]);
    if (keys.length <= 3) return keys.slice(0, -1).map(md).join(", ") + " and " + md(keys[keys.length - 1]);
    return keys.slice(0, 3).map(md).join(", ") + " and " + (keys.length - 3) + " more";
  };

  var note = "";
  var say = function (t) {
    if (t != null) note = t;
    var s = H.saveStatus();
    var status = !H.live ? "Saved on this device (demo)." : s === "saving" ? "Saving…" : s === "saved" ? "Saved. The website uses it now." :
      s === "no_key" ? "Sign in to Studio to save this for the website." : s === "failed" ? "Didn't save. Check the connection and try again." : "";
    msg.textContent = [note, status].filter(Boolean).join(" ");
  };

  var paintPicked = function () {
    var n = picked.length, box = $(".hc-picked");
    offBtn.textContent = n > 1 ? "Close these " + n + " days" : "Close the whole day";
    blockBtn.textContent = n > 1 ? "Block these hours on all " + n : "Block these hours";
    if (!box) return;
    box.hidden = n < 2;
    box.textContent = "";
    if (n < 2) return;
    var clear = el("button", "", "Clear");
    clear.type = "button";
    clear.addEventListener("click", function () { picked = []; if (thruIn) thruIn.value = ""; note = ""; paint(); });
    box.append(el("span", "", n + " days picked: " + label(picked)), clear);
  };

  offBtn.addEventListener("click", function () {
    var keys = targets();
    if (!keys.length) return say("Pick a date first.");
    var open = keys.filter(function (k) { return !!H.hoursFor(k); });   /* days the week already closes need nothing */
    if (!open.length) return say(keys.length > 1 ? "Those days are already closed." : "That day is already closed.");
    picked = []; if (thruIn) thruIn.value = "";
    /* name what she picked ("Jan 10 – Jan 20"), not the open days inside it, which skip her usual days off */
    note = "Closed " + label(keys) + (keys.length > 1 && open.length !== keys.length ? " (" + open.length + " days you'd normally be open)." : ".");
    H.setOffMany(open, true);
  });
  blockBtn.addEventListener("click", function () {
    var a = mins($(".hc-from").value), b = mins($(".hc-to").value), keys = targets();
    if (!keys.length) return say("Pick a date first.");
    if (a == null || b == null || b <= a) return say("The end time has to be after the start time.");
    var open = keys.filter(function (k) { return !!H.hoursFor(k); });
    if (!open.length) return say(keys.length > 1 ? "Those days are closed already." : "That day is closed already.");
    picked = []; if (thruIn) thruIn.value = "";
    var shut = keys.length - open.length;
    note = "Blocked " + H.fmt(a) + "–" + H.fmt(b) + " on " + label(open) + "." + (shut ? " Skipped " + shut + (shut === 1 ? " day that's" : " days that are") + " already closed." : "");
    H.addBlockMany(open, a, b);
  });

  /* a long block (Dec 18 2026): any start and end, or no end date. The website only stops offering those times, inside the
     booking window it already has; nothing about it shows on the calendar. */
  var sFd = $(".hc-s-fd"), sFt = $(".hc-s-ft"), sTd = $(".hc-s-td"), sTt = $(".hc-s-tt"), sOpen = $(".hc-s-open"), sBtn = $(".hc-span-btn");
  var stampNice = function (v) {
    var p = H.stampParts(v);
    return p ? H.dateOf(p.day).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + ", " + H.fmt(p.min) : "";
  };
  /* live: the long-stretch form shows only once the server says it keeps long blocks (hours_get returns spans), so it never
     looks saved while the server would drop it. Until then it stays hidden; nothing else changes. */
  var longRow = $(".hc-long");
  if (longRow && H.live) {
    longRow.hidden = true;
    var SHOPX = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {}, askedKey = "";
    try { askedKey = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
    if (SHOPX.supabase && window.fetch) {
      fetch(SHOPX.supabase.replace(/\/$/, "") + "/functions/v1/studio", { method: "POST",
        headers: { "Content-Type": "application/json", apikey: SHOPX.key, Authorization: "Bearer " + SHOPX.key, "x-studio-key": askedKey }, body: JSON.stringify({ action: "hours_get" }) })
        .then(function (r) { return r.json(); }).then(function (j) { longRow.hidden = !(j && j.value && Array.isArray(j.value.spans)); }, function () { /* stays hidden */ });
    }
  }
  if (sFd) {
    sFd.value = today;
    var syncOpen = function () { sTd.disabled = sTt.disabled = sOpen.checked; };
    sOpen.addEventListener("change", syncOpen); syncOpen();
    sBtn.addEventListener("click", function () {
      if (!sFd.value) return say("Pick the start date.");
      if (!sOpen.checked && !sTd.value) return say("Pick the end date, or tick No end date.");
      var from = sFd.value + "T" + (sFt.value || "00:00").slice(0, 5), to = sOpen.checked ? null : sTd.value + "T" + (sTt.value || "23:55").slice(0, 5);
      if (!H.addSpan(from, to)) return say("The end has to be after the start (and you can keep up to 60 long blocks).");
      note = "Blocked " + stampNice(from) + (to ? " to " + stampNice(to) : ", no end date") + ". The website stops offering those times. Appointments already booked stay.";
      sOpen.checked = false; syncOpen(); sTd.value = "";
    });
  }

  var paintList = function () {
    var ul = $(".hc-list");
    ul.textContent = "";
    var items = [];
    /* closed days in a row are one line; a day the usual week closes anyway doesn't break the run */
    var off = H.offDays().filter(function (k) { return k >= today; }), runs = [];
    off.forEach(function (k) {
      var last = runs[runs.length - 1];
      if (last) {
        var gap = nextKey(last[last.length - 1]), bridged = true;
        while (gap < k) { if (H.hoursFor(gap)) { bridged = false; break; } gap = nextKey(gap); }
        if (bridged) { last.push(k); return; }
      }
      runs.push([k]);
    });
    runs.forEach(function (run) {
      var first = run[0], end = run[run.length - 1];
      items.push({ k: first, t: run.length === 1 ? nice(first) + " · closed all day" : nice(first) + " – " + nice(end) + " · closed (" + run.length + " days)",
        undo: function () { note = ""; H.setOffMany(run, false); } });
    });
    H.blockDays().filter(function (d) { return d.key >= today; }).forEach(function (d) {
      d.list.forEach(function (r, i) {
        items.push({ k: d.key + hhmm(r[0]), t: nice(d.key) + " · blocked " + H.fmt(r[0]) + "–" + H.fmt(r[1]), undo: function () { note = ""; H.removeBlock(d.key, i); } });
      });
    });
    var nowStamp = (function () { var d = new Date(); return H.keyOf(d) + "T" + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); })();
    H.spans().filter(function (sp) { return !sp.to || sp.to >= nowStamp; }).forEach(function (sp) {
      items.push({ k: sp.from, t: stampNice(sp.from) + " → " + (sp.to ? stampNice(sp.to) : "no end date") + " · blocked", undo: function () { note = ""; H.removeSpan(sp.id); } });
    });
    items.sort(function (a, b) { return a.k < b.k ? -1 : 1; });
    if (!items.length) { ul.appendChild(el("li", "", "Nothing closed or blocked coming up.")); return; }
    items.forEach(function (it) {
      var li = el("li"), btn = el("button", "crm-plan-btn", "Open again");
      btn.type = "button";
      btn.addEventListener("click", it.undo);
      li.append(el("span", "", it.t), btn);
      ul.appendChild(li);
    });
  };

  var paintWeek = function () {
    var box = $(".hc-days");
    box.textContent = "";
    H.week().forEach(function (h, dow) {
      var row = el("div", "hc-day"), on = el("input"), from = el("input"), to = el("input");
      on.type = "checkbox"; on.checked = !!h; on.setAttribute("aria-label", "Open on " + H.DAY_NAMES[dow]);
      from.type = "time"; to.type = "time"; from.step = to.step = "900";
      var cur = h || H.STANDARD;
      from.value = hhmm(cur.open); to.value = hhmm(cur.close);
      from.disabled = to.disabled = !h;
      var save = function () {
        if (!on.checked) return H.setWeekday(dow, null);
        var a = mins(from.value), b = mins(to.value);
        if (a == null || b == null || b <= a) return say("Closing time has to be after opening time.");
        H.setWeekday(dow, { open: a, close: b, lunch: h && h.lunch, lunchEnd: h && h.lunchEnd });
      };
      on.addEventListener("change", save); from.addEventListener("change", save); to.addEventListener("change", save);
      row.append(el("b", "", H.DAY_NAMES[dow]), on, from, el("span", "", "to"), to);
      box.appendChild(row);
    });
  };

  /* the month: tap days to pick them (tap again to unpick); closed days are shaded, blocked ones tagged */
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var month = (function () { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
  var isPicked = function (key) { return picked.length ? picked.indexOf(key) !== -1 : key === dateIn.value; };
  var paintCal = function () {
    var grid = $(".hc-grid"), head = $(".hc-month");
    if (!grid) return;
    head.textContent = MONTHS[month.getMonth()] + " " + month.getFullYear();
    grid.textContent = "";
    ["S", "M", "T", "W", "T", "F", "S"].forEach(function (d) { grid.appendChild(el("span", "apc-dow", d)); });
    var first = new Date(month.getFullYear(), month.getMonth(), 1), days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    for (var i = 0; i < first.getDay(); i++) grid.appendChild(el("span"));
    for (var d = 1; d <= days; d++) {
      var key = H.keyOf(new Date(month.getFullYear(), month.getMonth(), d)), closed = !H.hoursFor(key), blocked = H.allBlocksFor(key).length, on = isPicked(key);
      var b = el("button", "apc-day" + (key === today ? " is-today" : "") + (on ? " is-on" : "") + (closed ? " is-closed" : "") + (key < today ? " is-past" : ""));
      b.type = "button"; b.dataset.day = key;
      b.setAttribute("aria-pressed", String(on));
      b.innerHTML = "<b>" + d + "</b>" + (closed ? '<span class="apc-tag">Closed</span>' : blocked ? '<span class="apc-tag">Blocked</span>' : "");
      grid.appendChild(b);
    }
  };
  card.querySelector(".hc-cal").addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t) return;
    if (t.classList.contains("hc-prev")) month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
    else if (t.classList.contains("hc-next")) month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    else if (t.dataset.day) {
      var key = t.dataset.day;
      if (key < today) return;
      var at = picked.indexOf(key);
      if (at === -1) picked.push(key); else picked.splice(at, 1);
      picked.sort();
      if (thruIn) thruIn.value = "";
      dateIn.value = picked[0] || today;
      note = "";
      if (picked.length === 1) {
        var h = H.hoursFor(key);
        note = H.dateOf(key).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) + ": " + (h ? "open " + H.fmt(h.open) + "–" + H.fmt(h.close) + "." : "closed.") + " Tap more days to pick several.";
      }
      paintPicked(); say();
    }
    paintCal();
  });
  var fromInputs = function () {
    if (!dateIn.value) return;
    if (thruIn) thruIn.min = dateIn.value;
    var d = H.dateOf(dateIn.value); month = new Date(d.getFullYear(), d.getMonth(), 1);
    var thru = thruIn && thruIn.value;
    if (thru && thru < dateIn.value) { picked = [dateIn.value]; say("The “through” date has to be on or after the first date."); }
    else { picked = thru ? range(dateIn.value, thru) : []; note = ""; say(); }
    paintPicked(); paintCal();
  };
  dateIn.addEventListener("change", fromInputs);
  if (thruIn) thruIn.addEventListener("change", fromInputs);
  var paint = function () { paintList(); paintWeek(); paintCal(); paintPicked(); say(); };
  H.onChange(window.LumevinaSync ? window.LumevinaSync.calm(card, paint) : paint);
  paint();
})();
