(function () {
  var M = window.MD;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var stillMQ = matchMedia("(prefers-reduced-motion: reduce)");
  var still = stillMQ.matches;
  root.classList.add("js");
  if (still) root.classList.add("still");
  var money = function (n) { return "$" + n; };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var pkById = {}; M.packages.forEach(function (p) { pkById[p.id] = p; });
  var addons = M.showDraftAddons ? M.addons : M.addons.filter(function (a) { return !a.draft; });

  // ---------------- The wash ----------------
  var wash = $("[data-wash]"), frame = $(".car-frame"), img = $(".car-img"), canvas = $(".grime"), sheen = $(".sheen");
  var lines = $$(".ln"), stages = $$(".stages li"), hint = $("[data-hint]");
  var ctx = canvas.getContext("2d"), dirt = null, sized = "", lastP = -1, ticking = false;
  function sizeCanvas() {
    var r = frame.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (sized === w + "x" + h) return;
    sized = w + "x" + h; canvas.width = w; canvas.height = h;
    dirt = Grime.make(w, h, 11); lastP = -1;
  }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function progress() {
    var r = wash.getBoundingClientRect(), run = wash.offsetHeight - innerHeight;
    return run > 0 ? clamp(-r.top / run, 0, 1) : 1;
  }
  function render() {
    ticking = false;
    var p = progress();
    if (Math.abs(p - lastP) < 0.001) return;
    lastP = p;
    var w = clamp((p - 0.1) / 0.68, 0, 1); // how much is wiped
    Grime.wipe(ctx, dirt, w);
    img.style.filter = "saturate(" + (0.55 + 0.45 * w) + ") brightness(" + (0.8 + 0.2 * w) + ") sepia(" + ((1 - w) * 0.2).toFixed(3) + ")";
    var s = clamp((p - 0.8) / 0.18, 0, 1);
    sheen.style.opacity = s > 0 && s < 1 ? String(Math.sin(s * Math.PI)) : "0";
    sheen.style.transform = "translateX(" + (-60 + 120 * s) + "%)";
    var li = p < 0.2 ? 0 : p < 0.48 ? 1 : p < 0.76 ? 2 : 3;
    lines.forEach(function (l, i) { l.classList.toggle("on", i === li); });
    var st = p < 0.3 ? 0 : p < 0.55 ? 1 : p < 0.78 ? 2 : 3;
    stages.forEach(function (s2, i) { s2.classList.toggle("on", i === st); s2.classList.toggle("done", i < st); });
    if (hint) hint.hidden = p > 0.05;
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(render); } }
  if (!still) {
    lines.forEach(function (l) { l.setAttribute("aria-hidden", "true"); });
    lines[0].removeAttribute("aria-hidden");
    // screen readers get the whole headline once
    var h1 = $("#wash-h"); h1.setAttribute("aria-label", lines.map(function (l) { return l.textContent; }).join(" "));
    sizeCanvas(); render();
    addEventListener("scroll", onScroll, { passive: true });
    new ResizeObserver(function () { sizeCanvas(); render(); }).observe(frame);
  }
  stillMQ.addEventListener && stillMQ.addEventListener("change", function () { location.reload(); });

  // ---------------- Packages ----------------
  var keys = Object.keys(M.items);
  var wrap = $("[data-packages]");
  var tbl = el("table", "pk-table");
  var cap = el("caption", "vh", "What each package includes"); tbl.appendChild(cap);
  var thead = el("thead"), hr = el("tr");
  hr.appendChild(el("th", null, "")).setAttribute("scope", "col");
  M.packages.forEach(function (p, i) {
    var th = el("th"); th.scope = "col"; if (i === M.packages.length - 1) th.className = "hot";
    th.appendChild(el("span", "pk-name", p.name));
    var pr = el("span", "pk-price"); pr.appendChild(el("sup", null, "$")); pr.appendChild(document.createTextNode(p.price)); th.appendChild(pr);
    th.appendChild(el("span", "pk-line", p.line));
    var b = el("button", "btn " + (i === M.packages.length - 1 ? "btn-go" : "btn-line"), "Request this");
    b.type = "button"; b.dataset.book = ""; b.dataset.pk = p.id;
    b.setAttribute("aria-label", "Request " + p.name + ", " + money(p.price));
    th.appendChild(b); hr.appendChild(th);
  });
  thead.appendChild(hr); tbl.appendChild(thead);
  var tb = el("tbody");
  keys.forEach(function (k) {
    var tr = el("tr"), th = el("th", null, M.items[k]); th.scope = "row"; tr.appendChild(th);
    M.packages.forEach(function (p, i) {
      var td = el("td"); if (i === M.packages.length - 1) td.className = "hot";
      var has = p.includes.indexOf(k) > -1;
      var mark = el("span", has ? "yes" : "no"); td.appendChild(mark);
      td.appendChild(el("span", "vh", has ? "Included" : "Not included"));
      tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  tbl.appendChild(tb); wrap.appendChild(tbl);

  var cards = el("ul", "pk-cards"), base = M.packages[0].includes;
  M.packages.forEach(function (p, i) {
    var li = el("li", "pk-card");
    li.appendChild(el("span", "pk-name", p.name));
    var pr = el("span", "pk-price"); pr.appendChild(el("sup", null, "$")); pr.appendChild(document.createTextNode(p.price)); li.appendChild(pr);
    li.appendChild(el("span", "pk-line", p.line));
    var ul = el("ul");
    p.includes.forEach(function (k) { ul.appendChild(el("li", i > 0 && base.indexOf(k) < 0 ? "plus" : null, M.items[k])); });
    li.appendChild(ul);
    var b = el("button", "btn " + (i === M.packages.length - 1 ? "btn-go" : "btn-line"), "Request " + p.name);
    b.type = "button"; b.dataset.book = ""; b.dataset.pk = p.id; li.appendChild(b);
    cards.appendChild(li);
  });
  wrap.appendChild(cards);
  if (addons.length) {
    var an = $("[data-addons-note]");
    an.textContent = "Add-ons: " + addons.map(function (a) { return a.name.toLowerCase(); }).join(", ") + ". Ask when you request; MD confirms the price by text.";
    an.hidden = false;
  }

  // ---------------- Before / after ----------------
  var ba = $("[data-ba]");
  if (ba) {
    var range = $(".ba-range", ba), bc = $(".ba-before canvas", ba), bctx = bc.getContext("2d"), bsize = "";
    function baDraw() {
      var r = ba.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      var w = Math.round(r.width * d), h = Math.round(r.height * d);
      if (!w || bsize === w + "x" + h) return;
      bsize = w + "x" + h; bc.width = w; bc.height = h;
      Grime.wipe(bctx, Grime.make(w, h, 23), 0, false);
    }
    range.addEventListener("input", function () { ba.style.setProperty("--x", range.value + "%"); });
    new ResizeObserver(baDraw).observe(ba);
  }

  // ---------------- ZIP check ----------------
  function inArea(z) { return /^\d{5}$/.test(z) && M.zipPrefixes.indexOf(z.slice(0, 3)) > -1; }
  var zf = $("[data-zip]"), zo = $("[data-zip-out]");
  zf.addEventListener("submit", function (e) {
    e.preventDefault();
    var z = zf.elements.zip.value.trim();
    zo.className = "zip-out";
    if (!/^\d{5}$/.test(z)) { zo.textContent = "Enter a 5-digit ZIP."; return; }
    if (inArea(z)) { zo.textContent = z + " is in our usual area. Request a time and we'll confirm."; zo.classList.add("ok"); }
    else zo.textContent = z + " is outside our usual area. Send a request anyway and MD will tell you if they can make it.";
  });

  // ---------------- Request a time ----------------
  var dlg = $(".book"), form = $(".bk", dlg), panes = $$("[data-pane]", dlg);
  var nextB = $("[data-next]", dlg), backB = $("[data-back]", dlg), foot = $("[data-foot]", dlg);
  var err = $("[data-err]", dlg), stepLab = $("[data-step-label]", dlg), totalEl = $("[data-total]", dlg);
  var step = 0, STEPS = 4;
  var ME_KEY = "md.me";

  // package + add-on choices
  var pkBox = $("[data-pk-choices]", dlg);
  M.packages.forEach(function (p) {
    var l = el("label", "ch"), i = el("input"); i.type = "radio"; i.name = "pk"; i.value = p.id;
    l.appendChild(i);
    var t = el("span", "t"); t.appendChild(el("b", null, p.name)); t.appendChild(el("small", null, p.line)); l.appendChild(t);
    l.appendChild(el("span", "p", money(p.price)));
    pkBox.appendChild(l);
  });
  if (addons.length) {
    $("[data-addon-wrap]", dlg).hidden = false;
    var aBox = $("[data-addon-choices]", dlg);
    addons.forEach(function (a) {
      var l = el("label", "ch"), i = el("input"); i.type = "checkbox"; i.name = "addon"; i.value = a.id;
      l.appendChild(i);
      var t = el("span", "t"); t.appendChild(el("b", null, a.name)); l.appendChild(t);
      l.appendChild(el("span", a.price == null ? "p q" : "p", a.price == null ? "Price by text" : "+" + money(a.price)));
      aBox.appendChild(l);
    });
  }
  // days
  var dBox = $("[data-days]", dlg), WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  var t0 = new Date(); t0.setHours(12, 0, 0, 0);
  for (var k = 1; k <= M.daysAhead; k++) {
    var d = new Date(t0); d.setDate(t0.getDate() + k);
    if (M.closedDays.indexOf(d.getDay()) > -1) continue;
    var l = el("label", "day"), i = el("input"); i.type = "radio"; i.name = "day"; i.value = iso(d);
    i.dataset.long = WD[d.getDay()] + " " + MO[d.getMonth()] + " " + d.getDate();
    i.setAttribute("aria-label", i.dataset.long);
    l.appendChild(i);
    l.appendChild(el("span", "w", k === 1 ? "Tmrw" : WD[d.getDay()]));
    l.appendChild(el("span", "d", String(d.getDate())));
    l.appendChild(el("span", "m", MO[d.getMonth()]));
    dBox.appendChild(l);
  }
  var wBox = $("[data-windows]", dlg);
  M.windows.forEach(function (w) {
    var l = el("label", "ch"), i = el("input"); i.type = "radio"; i.name = "win"; i.value = w.id;
    l.appendChild(i);
    var t = el("span", "t"); t.appendChild(el("b", null, w.label)); if (w.range) t.appendChild(el("small", null, w.range)); l.appendChild(t);
    wBox.appendChild(l);
  });

  function val(n) { var f = form.elements[n]; return f ? String(f.value || "").trim() : ""; }
  function checked(n) { var c = form.querySelector('input[name="' + n + '"]:checked'); return c ? c.value : ""; }
  function pickedAddons() { return $$('input[name="addon"]:checked', form).map(function (i) { return addons.filter(function (a) { return a.id === i.value; })[0]; }); }
  function total() {
    var p = pkById[checked("pk")]; if (!p) return 0;
    return p.price + pickedAddons().reduce(function (s, a) { return s + (a.price || 0); }, 0);
  }
  function refreshTotal() {
    var hasQuote = pickedAddons().some(function (a) { return a.price == null; });
    totalEl.textContent = money(total());
    if (hasQuote) totalEl.appendChild(el("small", null, "+ add-ons"));
  }
  form.addEventListener("change", function (e) {
    refreshTotal(); err.hidden = true;
    if (e.target.name === "zip") zipWarn();
  });
  function zipWarn() {
    var z = val("zip"), w = $("[data-zip-warn]", dlg);
    w.hidden = !(/^\d{5}$/.test(z) && !inArea(z));
    w.textContent = "That ZIP is outside our usual LA and Orange County area. Send it anyway and MD will let you know.";
  }

  function show(n) {
    step = n;
    panes.forEach(function (p) { p.hidden = +p.dataset.pane !== n; });
    var done = n === STEPS;
    foot.hidden = done;
    backB.hidden = n === 0;
    nextB.textContent = n === STEPS - 1 ? "Write my request" : "Next";
    stepLab.textContent = done ? "Ready to send" : "Step " + (n + 1) + " of " + STEPS;
    err.hidden = true;
    if (n === STEPS - 1) summary();
    $(".bk-body", dlg).scrollTop = 0;
    var first = panes[n].querySelector("legend, h3");
    if (first) { first.tabIndex = -1; first.focus({ preventScroll: true }); }
  }
  function fail(msg, field) {
    err.textContent = msg; err.hidden = false;
    if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
  }
  function check(n) {
    $$("[aria-invalid]", form).forEach(function (f) { f.removeAttribute("aria-invalid"); });
    if (n === 0 && !checked("pk")) return fail("Pick a package to continue."), false;
    if (n === 1 && !checked("day")) return fail("Pick a day."), false;
    if (n === 1 && !checked("win")) return fail("Pick a time of day."), false;
    if (n === 2) {
      var req = [["street", "Add the street address."], ["city", "Add the city."], ["zip", "Add a 5-digit ZIP."], ["car", "Add the year, make and model."]];
      for (var i = 0; i < req.length; i++) {
        var f = form.elements[req[i][0]], v = val(req[i][0]);
        if (!v || (req[i][0] === "zip" && !/^\d{5}$/.test(v))) return fail(req[i][1], f), false;
      }
    }
    if (n === 3) {
      if (!val("name")) return fail("Add your name.", form.elements.name), false;
      if (val("phone").replace(/\D/g, "").length < 10) return fail("Add a mobile number MD can text, with area code.", form.elements.phone), false;
    }
    return true;
  }
  function lines4() {
    var p = pkById[checked("pk")], ad = pickedAddons();
    var day = form.querySelector('input[name="day"]:checked'), win = M.windows.filter(function (w) { return w.id === checked("win"); })[0];
    return {
      pk: p, ad: ad, when: (day ? day.dataset.long : "") + ", " + (win ? win.label.toLowerCase() : ""),
      where: val("street") + ", " + val("city") + " " + val("zip")
    };
  }
  function summary() {
    var s = lines4(), box = $("[data-summary]", dlg); box.textContent = "";
    [["Package", s.pk.name + " · " + money(s.pk.price)],
     ["Add-ons", s.ad.length ? s.ad.map(function (a) { return a.name; }).join(", ") : "None"],
     ["When", s.when], ["Where", s.where], ["Car", val("car")]].forEach(function (r) {
      var d = el("div"); d.appendChild(el("span", null, r[0])); d.appendChild(el("span", null, r[1])); box.appendChild(d);
    });
  }
  function compose() {
    var s = lines4();
    var out = [
      "Hi MD, I'd like to book a detail.",
      "",
      "Package: " + s.pk.name + " (" + money(s.pk.price) + ")",
      s.ad.length ? "Add-ons: " + s.ad.map(function (a) { return a.name; }).join(", ") + " (price to confirm)" : null,
      "When: " + s.when,
      "Where: " + s.where,
      "Car: " + val("car"),
      "Name: " + val("name"),
      "Mobile: " + val("phone"),
      val("note") ? "Notes: " + val("note") : null
    ].filter(function (x) { return x !== null; }).join("\n");
    return out;
  }
  function goNext() {
    if (!check(step)) return;
    if (step < STEPS - 1) { show(step + 1); return; }
    var body = compose();
    $("[data-msg]", dlg).textContent = body;
    $("[data-sms]", dlg).href = "sms:" + M.phone + "?&body=" + encodeURIComponent(body);
    try { localStorage.setItem(ME_KEY, JSON.stringify({ name: val("name"), phone: val("phone"), street: val("street"), city: val("city"), zip: val("zip"), car: val("car") })); } catch (e) {}
    show(STEPS);
  }
  // Next is the form's submit button, so Enter in a field also means Next
  form.addEventListener("submit", function (e) { e.preventDefault(); if (step < STEPS) goNext(); });
  $("[data-close]", dlg).addEventListener("click", function () { dlg.close(); });
  backB.addEventListener("click", function () { if (step > 0) show(step - 1); });
  $("[data-copy]", dlg).addEventListener("click", function () {
    var c = $("[data-copied]", dlg), t = $("[data-msg]", dlg).textContent;
    var ok = function () { c.textContent = "Copied. Paste it into a text to " + M.phoneLabel + "."; };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, function () { c.textContent = "Select the message and copy it."; });
    else c.textContent = "Select the message and copy it.";
  });

  function openBook(pk) {
    form.reset(); $("[data-copied]", dlg).textContent = "";
    try {
      var me = JSON.parse(localStorage.getItem(ME_KEY) || "null");
      if (me) Object.keys(me).forEach(function (k2) { if (form.elements[k2]) form.elements[k2].value = me[k2]; });
    } catch (e) {}
    if (pk) { var r = form.querySelector('input[name="pk"][value="' + pk + '"]'); if (r) r.checked = true; }
    refreshTotal(); zipWarn();
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    show(0);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-book]");
    if (b) { e.preventDefault(); openBook(b.dataset.pk); }
  });
  dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
})();
