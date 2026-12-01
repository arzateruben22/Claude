/* Lumevina — Request a Time: the short form for an after-hours appointment
 *
 * "Request a Time" on the After-Hours Appointment (its menu line and pop-up, the FAQ's hours answer, the Book
 * section and the chat) opens this: a preferred date, a preferred time and a service. A client who isn't signed in
 * also gives a name and an email, so Evelyn can answer. It is sent the way a question from the chat is
 * (js/ask.js: LumevinaAsk.submit), so it lands in her Questions and her reply goes back by email. Nothing is booked
 * or charged until she confirms.
 *
 * LumevinaRequestTime.open({ service: "<id>" })   or any element with [data-request-time].
 * The pop-up's frame is the service sheet's (css/styles.css .svc-*); the fields are the site's .field.
 */
(function () {
  "use strict";

  var S = window.LUMEVINA_SERVICES;
  if (!S) return;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var ITEM = S.get("after-hours-facial") || { name: "After-Hours Appointment", price: 50 };

  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var keyOf = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var dateOf = function (k) { var p = String(k).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var longDate = function (k) { return dateOf(k).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }); };
  var clock = function (hhmm) { var p = String(hhmm).split(":"); var h = +p[0]; return (h % 12 || 12) + ":" + p[1] + " " + (h < 12 ? "AM" : "PM"); };
  var shortDay = function (iso) { return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };

  /* what can be asked for: every treatment on the menu, each option by the line the menu shows for it (not the add-ons,
     and not the Virtual Consultation, which has its own Monday-only message) */
  var choices = function () {
    var out = [];
    S.menu.forEach(function (g) {
      (g.subs || [{ group: g.group, items: g.items }]).forEach(function (sg) {
        var list = [];
        sg.items.forEach(function (it) {
          if (it.ask || it.addon) return;
          (it.options || [it]).forEach(function (o) { if (o.price > 0) list.push({ id: o.id, label: o.line || o.name }); });
        });
        if (list.length) out.push({ group: g.subs ? g.group + " · " + sg.group : g.group, items: list });
      });
    });
    return out;
  };

  /* ── the sheet ── */
  var overlay = document.createElement("div");
  overlay.className = "svc-overlay";
  overlay.hidden = true;
  var sheet = document.createElement("div");
  sheet.className = "svc-sheet rq-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "rq-title");
  sheet.tabIndex = -1;
  sheet.hidden = true;
  sheet.innerHTML =
    '<button class="svc-x" type="button" aria-label="Close">×</button>' +
    '<div class="svc-scroll">' +
      '<p class="svc-k" id="rq-k"></p>' +
      '<h3 class="svc-title" id="rq-title">Request a Time</h3>' +
      '<p class="svc-meta" id="rq-meta"></p>' +
      '<form class="rq-form" id="rq-form" novalidate>' +
        '<p class="rq-lede"></p>' +
        '<div class="field-row">' +
          '<div class="field"><label for="rq-date">Preferred date</label><input id="rq-date" name="date" type="date" required></div>' +
          '<div class="field"><label for="rq-time">Preferred time</label><input id="rq-time" name="time" type="time" required></div>' +
        "</div>" +
        '<div class="field"><label for="rq-svc">Service</label><select id="rq-svc" name="service" required></select></div>' +
        '<div class="rq-who" hidden>' +
          '<div class="field"><label for="rq-name">Your name</label><input id="rq-name" name="name" type="text" autocomplete="name" autocapitalize="words"></div>' +
          '<div class="field"><label for="rq-email">Your email</label><input id="rq-email" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"></div>' +
        "</div>" +
        '<p class="form-status rq-status" role="status" aria-live="polite"></p>' +
      "</form>" +
      '<div class="rq-done" hidden>' +
        '<ul class="rq-summary" role="list"></ul>' +
        '<p class="rq-done-line"></p>' +
      "</div>" +
    "</div>" +
    '<div class="svc-foot">' +
      '<button class="btn btn-solid rq-send" type="submit" form="rq-form">Send request</button>' +
      '<button class="btn btn-solid rq-close" type="button" hidden>Done</button>' +
      '<button class="svc-keep rq-cancel" type="button">Cancel</button>' +
    "</div>";
  document.body.appendChild(overlay);
  document.body.appendChild(sheet);
  var $ = function (sel) { return sheet.querySelector(sel); };
  var form = $("#rq-form"), date = $("#rq-date"), time = $("#rq-time"), svc = $("#rq-svc");
  var who = $(".rq-who"), nameEl = $("#rq-name"), emailEl = $("#rq-email"), status = $(".rq-status");
  var sendBtn = $(".rq-send"), doneBtn = $(".rq-close"), cancelBtn = $(".rq-cancel");

  var fillServices = function (pick) {
    svc.textContent = "";
    var first = document.createElement("option");
    first.value = ""; first.textContent = "Choose a service"; first.disabled = true;
    svc.appendChild(first);
    choices().forEach(function (g) {
      var og = document.createElement("optgroup");
      og.label = g.group;
      g.items.forEach(function (c) {
        var o = document.createElement("option");
        o.value = c.id; o.textContent = c.label;
        og.appendChild(o);
      });
      svc.appendChild(og);
    });
    var unsure = document.createElement("option");
    unsure.value = "unsure"; unsure.textContent = "Not sure yet";
    svc.appendChild(unsure);
    svc.value = pick && svc.querySelector('option[value="' + pick + '"]') ? pick : "";
    if (!svc.value) first.selected = true;
  };

  var signedIn = function () { return window.LumevinaAccount && window.LumevinaAccount.current ? window.LumevinaAccount.current() : null; };
  var labelOf = function (id) {
    if (id === "unsure") return "Not sure yet (Evelyn can recommend)";
    var o = svc.querySelector('option[value="' + id + '"]');
    return o ? o.textContent : id;
  };

  var lastFocus = null;
  var fail = function (msg, field) {
    status.textContent = msg;
    status.classList.add("is-error");
    [date, time, svc, nameEl, emailEl].forEach(function (f) { f.removeAttribute("aria-invalid"); });
    if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
  };
  var clear = function () {
    status.textContent = "";
    status.classList.remove("is-error");
    [date, time, svc, nameEl, emailEl].forEach(function (f) { f.removeAttribute("aria-invalid"); });
  };

  var open = function (opts) {
    opts = opts || {};
    lastFocus = document.activeElement;
    var today = new Date();
    date.min = keyOf(today);
    var ahead = window.LumevinaBooking && window.LumevinaBooking.ahead ? window.LumevinaBooking.ahead : 60;
    var last = new Date(today.getFullYear(), today.getMonth(), today.getDate() + Math.max(ahead, 60));
    date.max = keyOf(last);
    $("#rq-k").textContent = ITEM.name + " · +$" + ITEM.price;
    $("#rq-meta").textContent = ITEM.meta || "Evelyn confirms availability before you book";
    $(".rq-lede").textContent = ITEM.desc || "Request an appointment outside regular hours or on a day the studio is closed.";
    $("#rq-title").textContent = "Request a Time";
    form.hidden = false;
    $(".rq-done").hidden = true;
    sendBtn.hidden = false; sendBtn.disabled = false; sendBtn.textContent = "Send request";
    doneBtn.hidden = true; cancelBtn.hidden = false;
    clear();
    /* what they typed before stays if they only closed it; a service picked from outside (the Book section) wins */
    var keep = svc.value;
    fillServices(opts.service || keep);
    var acct = signedIn();
    who.hidden = !!acct;
    if (acct) { nameEl.value = acct.name || ""; emailEl.value = acct.email || ""; }

    overlay.hidden = false;
    sheet.hidden = false;
    $(".svc-scroll").scrollTop = 0;
    document.documentElement.classList.add("svc-open");
    requestAnimationFrame(function () { sheet.classList.add("show"); overlay.classList.add("show"); });
    setTimeout(function () { (date.value ? (time.value ? svc : time) : date).focus({ preventScroll: true }); }, calm ? 0 : 320);
  };
  var close = function () {
    if (sheet.hidden) return;
    sheet.classList.remove("show");
    overlay.classList.remove("show");
    document.documentElement.classList.remove("svc-open");
    setTimeout(function () { sheet.hidden = true; overlay.hidden = true; }, calm ? 0 : 280);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };

  var sent = false, busy = false;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    clear();
    var d = date.value, t = time.value, id = svc.value;
    if (!d || isNaN(dateOf(d).getTime())) return fail("Choose the date you'd like.", date);
    if (d < date.min) return fail("Choose today or a day ahead.", date);
    if (d > date.max) return fail("Choose a day within the next few months.", date);
    if (!t) return fail("Choose the time you'd like.", time);
    if (!id) return fail("Choose a service, or \"Not sure yet\".", svc);
    var acct = signedIn();
    var name = acct ? (acct.name || "") : nameEl.value.trim();
    var email = acct ? acct.email : emailEl.value.trim();
    if (!acct && name.length < 2) return fail("Add your name so Evelyn knows who is asking.", nameEl);
    if (!acct && !EMAIL.test(email)) return fail("Add the email Evelyn can reply to.", emailEl);
    var A = window.LumevinaAsk;
    if (!A || !A.submit) return fail("This didn't send. Please try again in a moment.");

    var service = labelOf(id);
    var text = "After-hours request (+$" + ITEM.price + ")\nService: " + service + "\nPreferred date: " + longDate(d) + "\nPreferred time: " + clock(t);
    busy = true; sendBtn.disabled = true; sendBtn.textContent = "Sending…"; sheet.setAttribute("aria-busy", "true");
    A.submit({
      text: text, kind: "request", why: "After-hours request: " + service, name: name, email: email,
      draft: "Hi " + (name.split(" ")[0] || "there") + ", thank you for asking. I'll check " + longDate(d) + " at " + clock(t) + " and confirm by email. After-hours appointments are an extra $" + ITEM.price + " on top of the service. — Evelyn"
    }).then(function (r) {
      busy = false; sheet.removeAttribute("aria-busy");
      if (r && r.ok) return done({ service: service, date: longDate(d), time: clock(t), dueAt: r.dueAt });
      sendBtn.disabled = false; sendBtn.textContent = "Send request";
      if (r && r.needsContact) { who.hidden = false; return fail("Add your name and email so Evelyn can reply.", nameEl); }
      fail("It didn't send. Check your connection and tap Send request again.");
    });
  });

  var done = function (r) {
    sent = true;
    $("#rq-k").textContent = ITEM.name;
    $("#rq-title").textContent = "Request sent";
    $("#rq-meta").textContent = "Nothing is booked or charged yet";
    form.hidden = true;
    var list = $(".rq-summary");
    list.textContent = "";
    [["Service", r.service], ["Date", r.date], ["Time", r.time]].forEach(function (row) {
      var li = document.createElement("li");
      var b = document.createElement("strong"); b.textContent = row[0] + ": ";
      li.appendChild(b); li.appendChild(document.createTextNode(row[1]));
      list.appendChild(li);
    });
    $(".rq-done-line").textContent = "Evelyn will confirm availability by email, by " + shortDay(r.dueAt) + ", before you book.";
    $(".rq-done").hidden = false;
    sendBtn.hidden = true; cancelBtn.hidden = true; doneBtn.hidden = false;
    /* a fresh start next time */
    date.value = ""; time.value = ""; svc.value = "";
    $(".svc-scroll").scrollTop = 0;
    (doneBtn).focus({ preventScroll: true });
  };

  $(".svc-x").addEventListener("click", close);
  overlay.addEventListener("click", close);
  cancelBtn.addEventListener("click", close);
  doneBtn.addEventListener("click", close);
  [date, time, svc, nameEl, emailEl].forEach(function (f) { f.addEventListener("input", function () { if (status.classList.contains("is-error")) clear(); }); });
  document.addEventListener("keydown", function (e) {
    if (sheet.hidden) return;
    if (e.key === "Escape") { close(); return; }
    if (e.key === "Tab") {                              /* keep focus inside the sheet */
      var f = Array.prototype.filter.call(sheet.querySelectorAll("button, a[href], input, select"), function (x) { return !x.disabled && !x.hidden && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });

  /* any "Request a Time" button or link on the page */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-request-time]");
    if (!b) return;
    e.preventDefault();
    open({ service: b.getAttribute("data-request-service") || "" });
  });

  window.LumevinaRequestTime = { open: open, close: close, sent: function () { return sent; } };
})();
