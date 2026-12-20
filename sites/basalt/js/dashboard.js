/* UPSCALE — the barber's dashboard. Reads and writes the same store as the
   public site (js/store.js), so a booking made on the site shows up here
   the moment this tab is focused, and price/hour edits show up on the site.
   With Supabase configured (js/store.js CONFIG), the same code reads and
   writes the database instead, and the PIN gives way to an emailed link. */
(function () {
  "use strict";
  var B = window.Basalt, C = B.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var money = function (n) { return "$" + Math.round(n).toLocaleString("en-US"); };
  var fmtPhone = function (d) { d = B.digits(d); return d.length === 10 ? "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6) : d; };
  var today = function () { return B.isoDate(new Date()); };
  var hm = function (str) { var p = String(str).split(":"); return (+p[0]) * 60 + (+p[1] || 0); };
  var toHM = function (m) { return B.pad(Math.floor(m / 60)) + ":" + B.pad(m % 60); };
  var siteUrl = function () { return location.href.replace(/dashboard\.html.*$/, ""); };
  var toastT;
  var toast = function (msg) { var t = $(".toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2400); };
  var sms = function (phone, body) { return "sms:+1" + B.digits(phone) + (/iphone|ipad/i.test(navigator.userAgent) ? "&" : "?") + "body=" + encodeURIComponent(body); };
  var first = function (name) { return String(name || "").split(/\s+/)[0]; };
  var svcName = function (id) { var s = B.service(id); return s ? s.name : "Service"; };
  var withAddons = function (b) {
    return svcName(b.serviceId) + (b.addons && b.addons.length ? " + " + b.addons.map(svcName).join(", ") : "");
  };

  /* ── Gate ──
     Local mode: a PIN, which only keeps clients off a shared phone.
     Supabase mode: an emailed sign-in link. Only the email listed in the
     barbers table gets in, and the database checks that on every request. */
  var gate = $("[data-gate]"), app = $("[data-app]"), gateForm = $("[data-gate-form]"), gateErr = $("[data-gate-err]");
  var persist = function (msg) {
    return B.save().then(function () { if (msg) toast(msg); }, function (e) { if (!B.remote) toast(e.message); });
  };
  B.onError(function (e) { toast(e.message); });
  var unlock = function () {
    gateErr.textContent = "";
    B.ready({ barber: true }).then(function () {
      gate.hidden = true; app.hidden = false; show(current);
    }, function (e) { gateErr.textContent = e.message; });
  };
  if (B.remote) {
    gateForm.pin.closest(".field").outerHTML = '<label class="field"><span class="mono">Your email</span><span class="f-in"><input name="email" type="email" autocomplete="email" required></span></label>';
    $(".gate-hint", gateForm).textContent = "You'll get a sign-in link. Only the barber's address gets in.";
    $("button[type=submit]", gateForm).textContent = "Email me a link";
    $$("[data-clear-sample], [data-reset]").forEach(function (b) { b.hidden = true; });
    $("[data-rules-form] [name=pin]").closest(".field").hidden = true;
    $("[data-pane=settings] .small").textContent = "Bookings live in your Supabase database. Export a copy now and then anyway.";
  }
  gateForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = this, btn = $("button[type=submit]", f);
    if (!B.remote) {
      if (f.pin.value === B.load().settings.pin) { sessionStorage.setItem("basalt.unlocked", "1"); f.reset(); unlock(); }
      else { gateErr.textContent = "That's not it."; f.pin.select(); }
      return;
    }
    btn.disabled = true; gateErr.textContent = "";
    B.auth.sendLink(f.email.value.trim()).then(function () {
      $(".gate-hint", f).textContent = "Sent. Open the link in the email on this device.";
    }, function (x) { gateErr.textContent = x.message; }).then(function () { btn.disabled = false; });
  });
  $("[data-lock]").addEventListener("click", function () {
    sessionStorage.removeItem("basalt.unlocked");
    (B.remote ? B.auth.signOut() : Promise.resolve()).then(function () { location.reload(); });
  });

  /* ── Tabs ── */
  var current = "today";
  var show = function (tab) {
    current = tab;
    $$(".rail-tabs [data-tab]").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.tab === tab)); });
    $$(".pane").forEach(function (p) { p.hidden = p.dataset.pane !== tab; });
    render(tab);
    scrollTo(0, 0);
  };
  $$(".rail-tabs [data-tab]").forEach(function (b) { b.addEventListener("click", function () { show(b.dataset.tab); history.replaceState(null, "", "#" + b.dataset.tab); }); });

  /* ── Booking actions (shared by Today and Schedule) ── */
  var actions = function (b, opts) {
    opts = opts || {};
    if (b.status !== "booked") return '<span class="tl-status">' + ({ done: "Done", noshow: "No-show", cancelled: "Cancelled" }[b.status] || b.status) + '</span><button class="btn btn-ghost" data-act="undo" data-id="' + b.id + '">Undo</button>';
    var late = "Hey " + first(b.name) + ", it's UPSCALE. Running about 10 minutes behind, see you shortly.";
    var remind = "Hey " + first(b.name) + ", UPSCALE here. See you " + B.fmtDate(b.date, { weekday: "long" }) + " at " + B.fmtTime(b.start) + " for your " + svcName(b.serviceId) + ". Code " + b.code + " if you need to move it: " + siteUrl();
    return (opts.past ? '<button class="btn btn-solid" data-act="done" data-id="' + b.id + '">Done</button><button class="btn btn-line" data-act="noshow" data-id="' + b.id + '">No-show</button>'
      : '<a class="btn btn-line" href="' + sms(b.phone, remind) + '">Remind</a>' + (opts.today ? '<a class="btn btn-line" href="' + sms(b.phone, late) + '">Running late</a><button class="btn btn-solid" data-act="done" data-id="' + b.id + '">Done</button>' : "")) +
      '<button class="btn btn-ghost" data-act="cancel" data-id="' + b.id + '">Cancel</button>';
  };
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-act]"); if (!a) return;
    var id = a.dataset.id, act = a.dataset.act;
    if (act === "cancel" && a.dataset.armed !== "1") { a.dataset.armed = "1"; a.textContent = "Tap to confirm"; setTimeout(function () { if (a.isConnected) { a.dataset.armed = ""; a.textContent = "Cancel"; } }, 3000); return; }
    var map = { done: "done", noshow: "noshow", cancel: "cancelled", undo: "booked" };
    var msg = { done: "Marked done. Punch added to their card.", noshow: "Marked as no-show.", cancel: "Cancelled. Slot is open on the site.", undo: "Back on the books." }[act];
    var p = B.setStatus(id, map[act]);
    render(current); // optimistic: the store already changed the row
    p.then(function () { toast(msg); }, function () { /* onError toasts; the store rolled back */ })
      .then(function () { render(current); badge(); });
  });

  var noteFor = function (phone) { return B.load().notes[B.digits(phone)] || ""; };
  var historyOf = function (phone) { return B.load().bookings.filter(function (x) { return x.phone === phone; }); };

  var tlItem = function (b, opts) {
    var past = (b.date < today()) || (b.date === today() && b.start + b.mins <= B.nowMins());
    var now = b.date === today() && b.start <= B.nowMins() && B.nowMins() < b.start + b.mins && b.status === "booked";
    var h = historyOf(b.phone), visits = h.filter(function (x) { return x.status === "done"; }).length, ns = h.filter(function (x) { return x.status === "noshow"; }).length;
    var note = noteFor(b.phone);
    return '<li class="tl-item is-' + b.status + (now ? " is-now" : "") + '">' +
      '<div class="tl-time">' + B.fmtTime(b.start) + "<small>" + b.mins + " min · " + money(b.total) + "</small></div>" +
      '<div class="tl-who"><b>' + esc(b.name) + "</b>" + (b.first || !visits ? '<span class="tag">New</span>' : '<span class="tag">Visit ' + (visits + 1) + "</span>") + (ns ? '<span class="tag tag-warn">' + ns + " no-show" + (ns > 1 ? "s" : "") + "</span>" : "") +
      "<p>" + esc(withAddons(b)) + " · " + fmtPhone(b.phone) + "</p>" +
      (b.notes ? "<p>“" + esc(b.notes) + "”</p>" : "") + (note ? '<p class="mono">Your note: ' + esc(note) + "</p>" : "") + "</div>" +
      '<div class="tl-acts">' + actions(b, { today: opts && opts.today, past: past }) + "</div></li>";
  };

  /* ── Today ── */
  var renderToday = function () {
    var db = B.load(), d = today();
    $("[data-today-date]").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    var list = db.bookings.filter(function (b) { return b.date === d && b.status !== "cancelled"; }).sort(function (a, b) { return a.start - b.start; });
    var booked = list.filter(function (b) { return b.status !== "noshow"; });
    var done = list.filter(function (b) { return b.status === "done"; });
    var h = B.hoursFor(d), openMins = h ? h[1] - h[0] : 0, bookedMins = booked.reduce(function (a, b) { return a + b.mins; }, 0);
    var free = B.slots(d, 45).length;
    $("[data-today-stats]").innerHTML =
      stat("In the chair", booked.length, done.length + " done") +
      stat("Booked", money(booked.reduce(function (a, b) { return a + b.total; }, 0)), money(done.reduce(function (a, b) { return a + b.total; }, 0)) + " earned so far") +
      stat("Chair filled", openMins ? Math.round(bookedMins / openMins * 100) + "%" : "Closed", h ? B.fmtTime(h[0]) + " – " + B.fmtTime(h[1]) : "Day off") +
      stat("Open 45-min slots", free, free ? "Still bookable today" : "Nothing left");
    $("[data-today-list]").innerHTML = list.length ? list.map(function (b) { return tlItem(b, { today: true }); }).join("") : '<li class="empty">' + (h ? "Nothing booked yet today." : "You're closed today. Enjoy it.") + "</li>";
    var nx = list.filter(function (b) { return b.status === "booked" && b.start + b.mins > B.nowMins(); })[0];
    $("[data-next-card]").innerHTML = nx
      ? '<p class="mono dim">' + B.fmtTime(nx.start) + " · in " + Math.max(0, nx.start - B.nowMins()) + " min</p><h3>" + esc(nx.name) + "</h3><p>" + esc(withAddons(nx)) + "</p>" + (nx.notes ? "<p>“" + esc(nx.notes) + "”</p>" : "") +
        (noteFor(nx.phone) ? '<p class="mono">Your note: ' + esc(noteFor(nx.phone)) + "</p>" : "") +
        '<div class="row-acts"><a class="btn btn-line" href="tel:+1' + nx.phone + '">Call</a><a class="btn btn-line" href="' + sms(nx.phone, "Hey " + first(nx.name) + ", it's UPSCALE. Ready for you.") + '">Text “ready”</a></div>'
      : '<p class="dim">No one else today.</p>';
    var w = db.waitlist.filter(function (x) { return x.date === d; });
    $("[data-today-wait]").innerHTML = w.length ? w.map(function (x) {
      return "<li><span>" + esc(x.name) + ' <span class="mono">' + fmtPhone(x.phone) + '</span></span><a class="btn btn-line" href="' + sms(x.phone, "Hey " + first(x.name) + ", UPSCALE here. A slot just opened today. Grab it at " + siteUrl() + "#book") + '">Text</a></li>';
    }).join("") : '<li class="dim">Nobody waiting.</li>';
  };
  var stat = function (k, v, small) { return '<dl class="stat"><dt>' + k + "</dt><dd>" + v + "<small>" + small + "</small></dd></dl>"; };

  /* ── Schedule ── */
  var renderWeek = function () {
    var db = B.load(), out = "";
    var start = B.addDays(new Date(), -2);
    for (var i = 0; i < 16; i++) {
      var d = B.isoDate(B.addDays(start, i)), h = B.hoursFor(d);
      var list = db.bookings.filter(function (b) { return b.date === d && b.status !== "cancelled"; }).sort(function (a, b) { return a.start - b.start; });
      var blocks = db.blocks.filter(function (x) { return x.date === d; });
      var w = db.waitlist.filter(function (x) { return x.date === d; });
      if (!h && !list.length) continue;
      out += '<div class="day-h"><h2>' + (d === today() ? "Today · " : "") + B.fmtDate(d, { weekday: "long", month: "short", day: "numeric" }) + '</h2><span class="mono">' +
        (h ? list.length + " booked · " + B.slots(d, 45).length + " open" : "Closed") + (w.length ? " · " + w.length + " waiting" : "") + "</span></div>";
      out += '<ol class="tl">' + (blocks.map(function (x) {
        return '<li class="tl-item is-cancelled"><div class="tl-time">' + (x.start == null ? "All day" : B.fmtTime(x.start) + "<small>to " + B.fmtTime(x.end) + "</small>") + '</div><div class="tl-who"><b>Blocked</b><p>' + esc(x.note || "") + "</p></div><div></div></li>";
      }).join("")) + (list.length ? list.map(function (b) { return tlItem(b, { today: d === today() }); }).join("") : (blocks.length ? "" : '<li class="empty">Open all day.</li>')) + "</ol>";
    }
    $("[data-week]").innerHTML = out;
  };
  (function () {
    var f = $("[data-add-form]");
    var fillTimes = function () {
      var s = B.service(f.svc.value), d = f.date.value, sel = $("[data-add-time]");
      var list = d && s ? B.slots(d, s.mins, null, s.id) : [];
      sel.innerHTML = list.length ? list.map(function (t) { return '<option value="' + t + '">' + B.fmtTime(t) + "</option>"; }).join("") : '<option value="">No open times</option>';
    };
    $("[data-add-open]").addEventListener("click", function () {
      $("[data-add-svc]").innerHTML = B.load().services.filter(function (s) { return s.cat !== "extra"; }).map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + " · " + money(s.price) + "</option>"; }).join("");
      f.date.value = today(); f.date.min = today(); fillTimes(); f.hidden = false; f.name.focus();
    });
    $("[data-add-close]").addEventListener("click", function () { f.hidden = true; });
    f.svc.addEventListener("change", fillTimes); f.date.addEventListener("change", fillTimes);
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var s = B.service(f.svc.value), err = $("[data-err=add]");
      if (f.name.value.trim().length < 2 || B.digits(f.phone.value).length !== 10) { err.textContent = "Name and a 10-digit mobile."; return; }
      if (!f.time.value) { err.textContent = "No open time that day for that service."; return; }
      var btn = $("button[type=submit]", f); btn.disabled = true;
      B.book({ serviceId: s.id, addons: [], date: f.date.value, start: +f.time.value, name: f.name.value, phone: f.phone.value, notes: f.notes.value }).then(function (b) {
        err.textContent = ""; f.reset(); f.hidden = true;
        toast("Booked " + first(b.name) + ". Code " + b.code + ".");
        return B.remote ? B.refresh() : null;
      }, function (x) { err.textContent = x.message; fillTimes(); })
        .then(function () { btn.disabled = false; renderWeek(); });
    });
  })();

  /* ── Clients ── */
  var clientFilter = "all";
  var clients = function () {
    var db = B.load(), map = {};
    db.bookings.forEach(function (b) {
      var c = map[b.phone] || (map[b.phone] = { phone: b.phone, name: b.name, all: [], done: 0, spent: 0, noshow: 0, last: null, next: null, firstSeen: b.date });
      c.all.push(b); c.name = b.name;
      if (b.date < c.firstSeen) c.firstSeen = b.date;
      if (b.status === "done") { c.done++; c.spent += b.total; if (!c.last || b.date > c.last) c.last = b.date; }
      if (b.status === "noshow") c.noshow++;
      if (b.status === "booked" && b.date >= today() && (!c.next || b.date < c.next.date)) c.next = b;
    });
    var weeks = db.settings.rebookWeeks;
    return Object.keys(map).map(function (k) {
      var c = map[k];
      c.due = !c.next && c.last && (new Date() - B.fromIso(c.last)) / 864e5 >= weeks * 7;
      return c;
    }).sort(function (a, b) { return (b.last || "").localeCompare(a.last || ""); });
  };
  var renderClients = function () {
    var q = ($("[data-c-search]").value || "").toLowerCase(), qd = B.digits(q);
    var monthAgo = B.isoDate(B.addDays(new Date(), -30));
    var list = clients().filter(function (c) {
      if (clientFilter === "due" && !c.due) return false;
      if (clientFilter === "new" && c.firstSeen < monthAgo) return false;
      return !q || c.name.toLowerCase().indexOf(q) > -1 || (qd && c.phone.indexOf(qd) > -1);
    });
    $("[data-clients]").innerHTML = list.length ? list.map(function (c) {
      var rebook = "Hey " + first(c.name) + ", UPSCALE here. It's been a few weeks since your last cut. Want your usual? Book here: " + siteUrl() + "#book";
      return '<details class="client" data-phone="' + c.phone + '"><summary>' +
        '<span class="c-name"><b>' + esc(c.name) + "</b><span>" + fmtPhone(c.phone) + "</span></span>" +
        '<span class="c-k c-keep">' + c.done + "<small>visits</small></span>" +
        '<span class="c-k">' + money(c.spent) + "<small>spent</small></span>" +
        '<span class="c-k' + (c.due ? " c-due" : "") + '">' + (c.next ? B.fmtDate(c.next.date) : c.last ? B.fmtDate(c.last) : "—") + "<small>" + (c.next ? "next" : c.due ? "due now" : "last") + "</small></span>" +
        '<span class="c-k">' + (c.due ? '<a class="btn btn-line" href="' + sms(c.phone, rebook) + '">Text to rebook</a>' : "") + "</span></summary>" +
        '<div class="c-body"><label class="field"><span class="mono">Notes: guards, products, what they like</span><span class="f-in"><textarea data-note>' + esc(noteFor(c.phone)) + "</textarea></span></label>" +
        '<div><p class="mono dim">History' + (c.noshow ? " · " + c.noshow + " no-show" + (c.noshow > 1 ? "s" : "") : "") + '</p><ul class="c-hist">' +
        c.all.slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 8).map(function (b) {
          return "<li><span>" + B.fmtDate(b.date) + " · " + esc(svcName(b.serviceId)) + '</span><span class="mono">' + ({ done: money(b.total), booked: "upcoming", noshow: "no-show", cancelled: "cancelled" }[b.status]) + "</span></li>";
        }).join("") + "</ul></div></div></details>";
    }).join("") : '<p class="empty">' + (clientFilter === "due" ? "Nobody's overdue. Nice." : "No clients match.") + "</p>";
  };
  $("[data-c-search]").addEventListener("input", renderClients);
  $$("[data-cf]").forEach(function (b) {
    b.addEventListener("click", function () {
      clientFilter = b.dataset.cf;
      $$("[data-cf]").forEach(function (x) { x.classList.toggle("is-on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
      renderClients();
    });
  });
  $("[data-clients]").addEventListener("change", function (e) {
    if (!e.target.matches("[data-note]")) return;
    var ph = e.target.closest("[data-phone]").dataset.phone;
    B.load().notes[ph] = e.target.value.trim(); persist("Note saved.");
  });

  /* ── Numbers ── */
  var renderNumbers = function () {
    var db = B.load(), all = db.bookings;
    var since = function (days) { var d = B.isoDate(B.addDays(new Date(), -days)); return all.filter(function (b) { return b.date > d && b.date <= today(); }); };
    var m30 = since(30), done30 = m30.filter(function (b) { return b.status === "done"; }), ns30 = m30.filter(function (b) { return b.status === "noshow"; });
    var w7 = since(7).filter(function (b) { return b.status === "done"; });
    var rev30 = done30.reduce(function (a, b) { return a + b.total; }, 0);
    var regulars = clients().filter(function (c) { return c.done >= 2; }).length, total = clients().length;
    $("[data-num-stats]").innerHTML =
      stat("Last 7 days", money(w7.reduce(function (a, b) { return a + b.total; }, 0)), w7.length + " cuts") +
      stat("Last 30 days", money(rev30), done30.length + " cuts · avg " + money(done30.length ? rev30 / done30.length : 0)) +
      stat("No-show rate", (m30.length ? Math.round(ns30.length / (done30.length + ns30.length || 1) * 100) : 0) + "%", ns30.length + " in 30 days") +
      stat("Regulars", regulars, "of " + total + " clients came back");
    var weeks = [], max = 1;
    for (var i = 7; i >= 0; i--) {
      var end = B.addDays(new Date(), -i * 7), startD = B.addDays(end, -6), s = B.isoDate(startD), e = B.isoDate(end);
      var v = all.filter(function (b) { return b.status === "done" && b.date >= s && b.date <= e; }).reduce(function (a, b) { return a + b.total; }, 0);
      weeks.push({ v: v, k: startD.toLocaleDateString("en-US", { month: "numeric", day: "numeric" }), cur: i === 0 }); if (v > max) max = v;
    }
    $("[data-num-weeks]").innerHTML = weeks.map(function (w) { return '<div class="bar-col' + (w.cur ? " is-cur" : "") + '"><span class="v">' + money(w.v) + '</span><i style="height:' + Math.round(w.v / max * 100) + '%"></i><span class="k">' + w.k + "</span></div>"; }).join("");
    var by = {};
    all.filter(function (b) { return b.status === "done"; }).forEach(function (b) { by[b.serviceId] = (by[b.serviceId] || 0) + 1; });
    var top = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }), tmax = by[top[0]] || 1;
    $("[data-num-svc]").innerHTML = top.length ? top.map(function (id) { return '<div class="hbar"><div class="hbar-top"><span>' + esc(svcName(id)) + '</span><span class="mono">' + by[id] + '</span></div><i><b style="width:' + Math.round(by[id] / tmax * 100) + '%"></b></i></div>'; }).join("") : '<p class="dim">No finished cuts yet.</p>';
  };

  /* ── Hours + time off ── */
  var renderHours = function () {
    var db = B.load(), order = [1, 2, 3, 4, 5, 6, 0];
    $("[data-hours-ed]").innerHTML = order.map(function (d) {
      var h = db.hours[d];
      return '<div class="h-row' + (h ? "" : " is-closed") + '" data-d="' + d + '"><b>' + B.DAY_NAMES[d] + '</b><label class="tick"><input type="checkbox" data-open' + (h ? " checked" : "") + "><span>Open</span></label>" +
        '<input type="time" step="900" data-from value="' + toHM(h ? h[0] : 600) + '" aria-label="' + B.DAY_NAMES[d] + ' opens"><input type="time" step="900" data-to value="' + toHM(h ? h[1] : 1140) + '" aria-label="' + B.DAY_NAMES[d] + ' closes"></div>';
    }).join("");
    var blocks = db.blocks.filter(function (x) { return x.date >= today(); }).sort(function (a, b) { return a.date.localeCompare(b.date) || (a.start || 0) - (b.start || 0); });
    $("[data-blocks]").innerHTML = blocks.length ? blocks.map(function (x) {
      return "<li><span>" + B.fmtDate(x.date) + ' <span class="mono">' + (x.start == null ? "all day" : B.fmtTime(x.start) + "–" + B.fmtTime(x.end)) + "</span> " + esc(x.note || "") + '</span><button class="btn btn-ghost" data-unblock="' + x.id + '">Remove</button></li>';
    }).join("") : '<li class="dim">No time off coming up.</li>';
  };
  $("[data-hours-ed]").addEventListener("change", function (e) {
    if (e.target.matches("[data-open]")) e.target.closest(".h-row").classList.toggle("is-closed", !e.target.checked);
  });
  $("[data-hours-form]").addEventListener("submit", function (e) {
    e.preventDefault();
    var next = {}, bad = false;
    $$(".h-row", this).forEach(function (r) {
      var open = $("[data-open]", r).checked, a = hm($("[data-from]", r).value), z = hm($("[data-to]", r).value);
      if (open && z <= a) bad = true;
      next[r.dataset.d] = open ? [a, z] : null;
    });
    if (bad) { toast("Closing time has to be after opening."); return; }
    B.load().hours = next; persist("Hours saved. The site and open slots are updated.");
  });
  (function () {
    var f = $("[data-block-form]");
    f.date.min = today();
    f.allday.addEventListener("change", function () { $("[data-block-times]").hidden = f.allday.checked; });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = $("[data-err=block]");
      if (!f.date.value) { err.textContent = "Pick a date."; return; }
      var x = { id: B.uid(), date: f.date.value, start: null, end: null, note: f.note.value.trim() };
      if (!f.allday.checked) { x.start = hm(f.from.value); x.end = hm(f.to.value); if (x.end <= x.start) { err.textContent = "End after start."; return; } }
      var clash = B.load().bookings.filter(function (b) { return b.date === x.date && b.status === "booked" && (x.start == null || (b.start < x.end && b.start + b.mins > x.start)); });
      B.load().blocks.push(x); persist(); err.textContent = "";
      f.reset(); f.allday.checked = true; $("[data-block-times]").hidden = true;
      toast(clash.length ? "Blocked. Heads up: " + clash.length + " booking" + (clash.length > 1 ? "s" : "") + " still on that time. Text them from Schedule." : "Blocked. Clients can't book it.");
      renderHours();
    });
    $("[data-blocks]").addEventListener("click", function (e) {
      var b = e.target.closest("[data-unblock]"); if (!b) return;
      var db = B.load(); db.blocks = db.blocks.filter(function (x) { return x.id !== b.dataset.unblock; }); persist(); renderHours();
    });
  })();

  /* ── Work (portfolio photos) ── */
  var renderWork = function () {
    var db = B.load();
    $("[data-up-style]").innerHTML = db.styles.map(function (s) { return '<option value="' + s.id + '">' + s.name + "</option>"; }).join("");
    $("[data-photos]").innerHTML = db.photos.length ? db.photos.map(function (p) {
      return '<figure class="photo"><img src="' + p.data + '" alt=""><div><span>' + esc(p.caption || "Untitled") + '<br><span class="mono">' + esc(p.style) + '</span></span><button class="btn btn-ghost" data-rm-photo="' + p.id + '">Remove</button></div></figure>';
    }).join("") : '<p class="dim">No photos yet. Until you add some, the site shows the cut sheets.</p>';
  };
  var shrink = function (file) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 900, s = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", .76));
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("Couldn't read that file.")); };
      img.src = url;
    });
  };
  var addFiles = function (files) {
    var f = $("[data-up-form]"), err = $("[data-err=up]");
    var imgs = [].slice.call(files).filter(function (x) { return /^image\//.test(x.type); });
    if (!imgs.length) return;
    Promise.all(imgs.map(shrink)).then(function (datas) {
      var db = B.load();
      datas.forEach(function (d) { db.photos.unshift({ id: B.uid(), style: f.style.value, caption: f.caption.value.trim(), data: d }); });
      err.textContent = ""; f.caption.value = "";
      B.save().then(function () {
        toast(datas.length + " photo" + (datas.length > 1 ? "s" : "") + " added to the site.");
      }, function (x) {
        if (!B.remote) db.photos.splice(0, datas.length); // remote: the store already reloaded
        err.textContent = x.message;
      }).then(renderWork);
    }).catch(function (x) { err.textContent = x.message; });
  };
  $("[data-up-files]").addEventListener("change", function () { addFiles(this.files); this.value = ""; });
  var drop = $("[data-drop]");
  ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("is-over"); }); });
  ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function () { drop.classList.remove("is-over"); }); });
  drop.addEventListener("drop", function (e) { e.preventDefault(); addFiles(e.dataTransfer.files); });
  $("[data-photos]").addEventListener("click", function (e) {
    var b = e.target.closest("[data-rm-photo]"); if (!b) return;
    var db = B.load(); db.photos = db.photos.filter(function (p) { return p.id !== b.dataset.rmPhoto; }); persist(); renderWork();
  });

  /* ── Reviews ── */
  var badge = function () {
    var n = B.load().reviews.filter(function (r) { return r.status === "pending"; }).length, el = $("[data-pending]");
    el.hidden = !n; el.textContent = n;
  };
  var renderReviews = function () {
    var db = B.load(), order = { pending: 0, live: 1, hidden: 2 };
    var list = db.reviews.slice().sort(function (a, b) { return order[a.status] - order[b.status] || b.date.localeCompare(a.date); });
    $("[data-reviews]").innerHTML = list.length ? list.map(function (r) {
      return '<div class="rev is-' + r.status + '"><div><p class="mono">' + r.stars + "/5 · " + esc(r.service || "") + " · " + B.fmtDate(r.date) + " · " + ({ pending: "Waiting for you", live: "On the wall", hidden: "Hidden" }[r.status]) + (r.sample ? " · sample" : "") + "</p><b>" + esc(r.name) + "</b><blockquote>" + esc(r.body) + '</blockquote></div><div class="row-acts">' +
        (r.status !== "live" ? '<button class="btn btn-solid" data-rv="live" data-id="' + r.id + '">Put on wall</button>' : "") +
        (r.status !== "hidden" ? '<button class="btn btn-line" data-rv="hidden" data-id="' + r.id + '">Hide</button>' : "") + "</div></div>";
    }).join("") : '<p class="empty">No reviews yet.</p>';
  };
  $("[data-reviews]").addEventListener("click", function (e) {
    var b = e.target.closest("[data-rv]"); if (!b) return;
    var r = B.load().reviews.filter(function (x) { return x.id === b.dataset.id; })[0];
    if (r) { r.status = b.dataset.rv; persist(); renderReviews(); badge(); }
  });

  /* ── Settings ── */
  var CATS = [["cut", "Cuts"], ["quick", "Quick & early"], ["unit", "Hair systems"], ["extra", "Add-on"], ["house", "Off the menu"]];
  var svcRow = function (s) {
    return '<div class="s-row" data-id="' + esc(s.id) + '"><select data-k="cat" aria-label="Section">' + CATS.map(function (c) { return '<option value="' + c[0] + '"' + (s.cat === c[0] ? " selected" : "") + ">" + c[1] + "</option>"; }).join("") + "</select>" +
      '<input data-k="name" value="' + esc(s.name) + '" aria-label="Name"><input data-k="price" type="number" min="0" value="' + s.price + '" aria-label="Price"><input data-k="mins" type="number" min="5" step="5" value="' + s.mins + '" aria-label="Minutes">' +
      '<input class="s-desc" data-k="desc" value="' + esc(s.desc) + '" aria-label="Description"><button type="button" class="icon-btn" data-rm-svc aria-label="Remove ' + esc(s.name) + '">×</button></div>';
  };
  var renderSettings = function () {
    var db = B.load(), st = db.settings;
    $("[data-svc-ed]").innerHTML = '<div class="s-row s-head"><span>Section</span><span>Name</span><span>Price $</span><span>Minutes</span><span>Description</span><span></span></div>' + db.services.map(svcRow).join("");
    var f = $("[data-rules-form]");
    ["deposit", "cancelHours", "rewardEvery", "rebookWeeks", "buffer", "leadMins", "daysOut"].forEach(function (k) { f[k].value = st[k]; });
    f.pin.value = "";
  };
  $("[data-svc-add]").addEventListener("click", function () {
    $("[data-svc-ed]").insertAdjacentHTML("beforeend", svcRow({ id: "s" + B.uid(), cat: "cut", name: "", price: 0, mins: 30, desc: "" }));
    $("[data-svc-ed] .s-row:last-child [data-k=name]").focus();
  });
  $("[data-svc-ed]").addEventListener("click", function (e) {
    var b = e.target.closest("[data-rm-svc]"); if (!b) return;
    var row = b.closest(".s-row"), id = row.dataset.id;
    var upcoming = B.load().bookings.some(function (x) { return x.serviceId === id && x.status === "booked"; });
    if (upcoming) { toast("Someone's booked for that one. Change the price instead, or remove it after."); return; }
    row.remove();
  });
  $("[data-svc-form]").addEventListener("submit", function (e) {
    e.preventDefault();
    var rows = $$(".s-row:not(.s-head)", this), out = [], bad = false;
    rows.forEach(function (r) {
      var g = function (k) { return $("[data-k=" + k + "]", r).value; };
      if (!g("name").trim()) { bad = true; return; }
      var was = B.service(r.dataset.id) || {};
      out.push({ id: r.dataset.id, cat: g("cat"), name: g("name").trim(), price: Math.max(0, Math.round(+g("price"))), mins: Math.max(5, Math.round(+g("mins"))), desc: g("desc").trim(), fits: was.fits || [], tag: was.tag || "", days: was.days || [], win: was.win || null });
    });
    if (bad) { toast("Every service needs a name."); return; }
    if (!out.some(function (s) { return s.cat !== "extra"; })) { toast("Keep at least one main service."); return; }
    B.load().services = out; persist("Prices saved. The site's price list is updated.");
  });
  $("[data-rules-form]").addEventListener("submit", function (e) {
    e.preventDefault();
    var st = B.load().settings, f = this;
    ["deposit", "cancelHours", "rewardEvery", "rebookWeeks", "buffer", "leadMins", "daysOut"].forEach(function (k) { var v = Math.round(+f[k].value); if (!isNaN(v) && v >= 0) st[k] = v; });
    st.rewardEvery = Math.max(2, st.rewardEvery); st.daysOut = Math.min(90, Math.max(1, st.daysOut)); st.rebookWeeks = Math.max(1, st.rebookWeeks);
    if (f.pin.value) { if (!/^\d{4,8}$/.test(f.pin.value)) { toast("PIN: 4 to 8 digits."); return; } st.pin = f.pin.value; }
    f.pin.value = ""; persist("Rules saved.");
  });
  $("[data-export]").addEventListener("click", function () {
    var rows = [["code", "date", "start", "minutes", "service", "add_ons", "total", "status", "name", "phone", "email", "notes"]];
    B.load().bookings.slice().sort(function (a, b) { return a.date.localeCompare(b.date) || a.start - b.start; }).forEach(function (b) {
      rows.push([b.code, b.date, B.fmtTime(b.start), b.mins, svcName(b.serviceId), (b.addons || []).map(svcName).join(" + "), b.total, b.status, b.name, fmtPhone(b.phone), b.email, b.notes]);
    });
    var csv = rows.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "upscale-bookings-" + today() + ".csv"; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  var twoTap = function (btn, label, fn) {
    btn.addEventListener("click", function () {
      if (btn.dataset.armed !== "1") { btn.dataset.armed = "1"; btn.textContent = "Tap again to confirm"; setTimeout(function () { btn.dataset.armed = ""; btn.textContent = label; }, 3000); return; }
      btn.dataset.armed = ""; btn.textContent = label; fn();
    });
  };
  twoTap($("[data-clear-sample]"), "Clear sample data", function () {
    var db = B.load();
    db.bookings = db.bookings.filter(function (b) { return !b.sample; });
    db.reviews = db.reviews.filter(function (r) { return !r.sample; });
    persist("Sample bookings and reviews removed.").then(renderAll);
  });
  twoTap($("[data-reset]"), "Erase everything", function () { B.reset(); renderAll(); toast("Back to a fresh install."); });

  /* ── Render ── */
  var render = function (tab) {
    ({ today: renderToday, week: renderWeek, clients: renderClients, numbers: renderNumbers, hours: renderHours, work: renderWork, reviews: renderReviews, settings: renderSettings }[tab] || renderToday)();
  };
  var renderAll = function () { badge(); render(current); };
  B.onChange(function () { if (!app.hidden) { badge(); if (current === "today" || current === "week" || current === "reviews") render(current); } });
  setInterval(function () { if (!app.hidden && current === "today") renderToday(); }, 60000);

  var hash = location.hash.slice(1);
  if (hash && $('[data-tab="' + hash + '"]')) current = hash;
  if (B.remote) {
    B.auth.status().then(function (st) {
      if (st === "barber") return unlock();
      if (st === "not-barber") {
        B.auth.email().then(function (em) { gateErr.textContent = (em || "That account") + " isn't the barber's. Sign out and use the right email."; });
        var out = document.createElement("button");
        out.type = "button"; out.className = "btn btn-line"; out.textContent = "Sign out";
        out.addEventListener("click", function () { B.auth.signOut().then(function () { location.reload(); }); });
        gateErr.after(out);
      }
      gateForm.email.focus();
    }, function (e) { gateErr.textContent = e.message; });
    // Pull in bookings made on the site while this tab sat open.
    var pull = function () {
      if (app.hidden || document.hidden || ["today", "week", "reviews", "clients", "numbers"].indexOf(current) === -1) return;
      var a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest(".pane")) return;
      B.refresh().then(function () { badge(); render(current); }, function () {});
    };
    setInterval(pull, 60000);
    document.addEventListener("visibilitychange", pull);
  } else if (sessionStorage.getItem("basalt.unlocked") === "1") unlock();
  else gateForm.pin.focus();
})();
