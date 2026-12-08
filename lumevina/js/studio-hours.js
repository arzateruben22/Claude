/* Lumevina — dashboard: hours, days off and blocked times (Dec 2 2026)
 * Evelyn closes a whole day, blocks a few hours on a day, or changes her usual week. Everything goes through
 * js/hours.js, which saves it for the website (functions/studio → hours_set); the booking calendar reads it on load
 * and the server refuses a time outside it (functions/book).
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
  var today = H.keyOf(new Date());
  var dateIn = $(".hc-date"), msg = $(".hc-msg");
  dateIn.min = today;
  dateIn.value = today;

  var say = function (t) {
    var s = H.saveStatus();
    msg.textContent = t || (!H.live ? "Saved on this device (demo)." : s === "saving" ? "Saving…" : s === "saved" ? "Saved. The website uses it now." :
      s === "no_key" ? "Sign in to Studio to save this for the website." : s === "failed" ? "Didn't save. Check the connection and try again." : "");
  };

  $(".hc-off").addEventListener("click", function () {
    if (!dateIn.value) return say("Pick a date first.");
    H.setOff(dateIn.value, true);
  });
  $(".hc-block").addEventListener("click", function () {
    var a = mins($(".hc-from").value), b = mins($(".hc-to").value);
    if (!dateIn.value) return say("Pick a date first.");
    if (a == null || b == null || b <= a) return say("The end time has to be after the start time.");
    H.addBlock(dateIn.value, a, b);
  });

  var paintList = function () {
    var ul = $(".hc-list");
    ul.textContent = "";
    var items = [];
    H.offDays().filter(function (k) { return k >= today; }).forEach(function (k) { items.push({ k: k, t: nice(k) + " · closed all day", undo: function () { H.setOff(k, false); } }); });
    H.blockDays().filter(function (d) { return d.key >= today; }).forEach(function (d) {
      d.list.forEach(function (r, i) {
        items.push({ k: d.key + hhmm(r[0]), t: nice(d.key) + " · blocked " + H.fmt(r[0]) + "–" + H.fmt(r[1]), undo: function () { H.removeBlock(d.key, i); } });
      });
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

  /* the month: tap a day to pick it; closed days are shaded, blocked ones tagged */
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var month = (function () { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
  var paintCal = function () {
    var grid = $(".hc-grid"), head = $(".hc-month");
    if (!grid) return;
    head.textContent = MONTHS[month.getMonth()] + " " + month.getFullYear();
    grid.textContent = "";
    ["S", "M", "T", "W", "T", "F", "S"].forEach(function (d) { grid.appendChild(el("span", "apc-dow", d)); });
    var first = new Date(month.getFullYear(), month.getMonth(), 1), days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    for (var i = 0; i < first.getDay(); i++) grid.appendChild(el("span"));
    for (var d = 1; d <= days; d++) {
      var key = H.keyOf(new Date(month.getFullYear(), month.getMonth(), d)), closed = !H.hoursFor(key), blocked = H.blocksFor(key).length;
      var b = el("button", "apc-day" + (key === today ? " is-today" : "") + (key === dateIn.value ? " is-on" : "") + (closed ? " is-closed" : "") + (key < today ? " is-past" : ""));
      b.type = "button"; b.dataset.day = key;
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
      if (t.dataset.day < today) return;
      dateIn.value = t.dataset.day;
      var h = H.hoursFor(t.dataset.day);
      say(H.dateOf(t.dataset.day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) + ": " + (h ? "open " + H.fmt(h.open) + "–" + H.fmt(h.close) + "." : "closed."));
    }
    paintCal();
  });
  dateIn.addEventListener("change", function () { var d = H.dateOf(dateIn.value); month = new Date(d.getFullYear(), d.getMonth(), 1); paintCal(); });
  var paint = function () { paintList(); paintWeek(); paintCal(); say(); };
  H.onChange(window.LumevinaSync ? window.LumevinaSync.calm(card, paint) : paint);
  paint();
})();
