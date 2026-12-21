/* Live viewer: every openable page from work.js, one at a time, in a
   phone or desktop frame. The address keeps the place: viewer.html#style/page */
(function () {
  var S = window.STUDIO, stops = S.stops;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  document.title = "Live viewer — " + S.name;
  var area = $("[data-area]"), frame = $("[data-frame]"), vp = $("[data-vp]"), iframe = $("[data-iframe]");
  var crumb = $("[data-crumb]"), pickT = $("[data-pick-t]"), open = $("[data-open]"), url = $("[data-url]");
  var notes = $("[data-notes]"), sheet = $("[data-sheet]"), sheetNotes = $("[data-sheet-notes]");
  var where = $("[data-where]"), prevL = $("[data-prev]"), nextL = $("[data-next]");
  var small = matchMedia("(max-width: 719px)");
  var cur = -1;
  var dev = "phone";
  try { if (localStorage.getItem("studio.dev") === "desk") dev = "desk"; } catch (e) {}

  // ---------- The list (rail on wide screens, sheet on small ones) ----------
  function rail() {
    var wrap = el("div", "r");
    S.industries.forEach(function (ind) {
      var styles = S.visible.filter(function (s) { return s.industry === ind.id; });
      if (!styles.length) return;
      var sec = el("section", "r-ind");
      var h = el("h2", "r-k", ind.label + " ");
      h.appendChild(el("span", null, String(styles.length)));
      sec.appendChild(h);
      var ul = el("ul", "r-list");
      styles.forEach(function (s) {
        var li = el("li", "r-style");
        var main = s.pages[0];
        var m = main.href ? el("a", "r-main") : el("div", "r-main r-off");
        if (main.href) { m.href = "#" + s.id + "/" + main.id; m.dataset.key = s.id + "/" + main.id; }
        m.appendChild(el("span", "r-name", s.style));
        m.appendChild(el("span", "r-client", s.short + (main.href ? "" : " · " + main.note)));
        li.appendChild(m);
        if (s.pages.length > 1) {
          var sub = el("ul", "r-pages");
          s.pages.slice(1).forEach(function (p) {
            var pli = el("li");
            var a = el("a", null, p.label);
            a.href = "#" + s.id + "/" + p.id; a.dataset.key = s.id + "/" + p.id;
            if (p.note) a.appendChild(el("span", null, p.note));
            pli.appendChild(a); sub.appendChild(pli);
          });
          li.appendChild(sub);
        }
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      wrap.appendChild(sec);
    });
    return wrap;
  }
  $("[data-rail]").appendChild(rail());
  $("[data-sheet-rail]").appendChild(rail());

  // ---------- Notes about the current style ----------
  function notesFor(st, compact) {
    var s = st.style, p = st.page, f = document.createDocumentFragment();
    var n = S.visible.indexOf(s) + 1;
    f.appendChild(el("p", "label n-k", S.industry[s.industry].label + " · " + String(n).padStart(2, "0") + " of " + String(S.visible.length).padStart(2, "0")));
    f.appendChild(el("h2", "n-style", s.style));
    f.appendChild(el("p", "n-client", s.client + " · " + s.place));
    var parts = s.status.text.split(" · ");
    var stt = el("p", "n-status k-" + s.status.kind);
    stt.appendChild(el("i", null)); stt.appendChild(document.createTextNode(parts[0]));
    f.appendChild(stt);
    if (parts[1]) f.appendChild(el("p", "n-status-t", parts[1].charAt(0).toUpperCase() + parts[1].slice(1) + "."));
    if (p.note) {
      var pn = el("p", "n-page");
      pn.appendChild(el("b", null, p.label)); pn.appendChild(document.createTextNode(" · " + p.note));
      f.appendChild(pn);
    }
    var lw = el("p", "n-leads");
    lw.appendChild(el("span", "label", "Leads with"));
    lw.appendChild(el("span", null, s.leads));
    f.appendChild(lw);
    if (compact) return f;
    f.appendChild(el("p", "n-line", s.line));
    var ul = el("ul", "n-built"); ul.setAttribute("aria-label", "What's built");
    s.built.forEach(function (b) { ul.appendChild(el("li", null, b)); });
    f.appendChild(ul);
    var dl = el("dl", "n-meta");
    var d1 = el("div"); d1.appendChild(el("dt", "label", "Palette"));
    var dd = el("dd", "sw");
    s.palette.forEach(function (c) { var i = el("i"); i.style.background = c; i.title = c; dd.appendChild(i); });
    dd.appendChild(el("span", "vh", s.palette.join(", ")));
    d1.appendChild(dd); dl.appendChild(d1);
    var d2 = el("div"); d2.appendChild(el("dt", "label", "Type")); d2.appendChild(el("dd", null, s.type.join(" · ")));
    dl.appendChild(d2); f.appendChild(dl);
    var ask = el("a", "ask-link", "Start a site like this →");
    ask.href = "index.html?like=" + encodeURIComponent(s.id) + "#start";
    f.appendChild(ask);
    return f;
  }

  // ---------- Fit the frame to the space ----------
  var PW = 390, PH = 844, BEZ = 10, BAR = 34, DW = 1440;
  function fit() {
    var r = area.getBoundingClientRect();
    frame.style.cssText = ""; iframe.style.cssText = ""; vp.style.cssText = "";
    if (small.matches) return; // the phone in hand is the frame
    var pad = 24, W = Math.max(200, r.width - pad * 2), H = Math.max(200, r.height - pad * 2);
    if (dev === "phone") {
      var fw = PW + BEZ * 2, fh = PH + BEZ * 2;
      var s = Math.min(1, W / fw, H / fh);
      frame.style.width = fw + "px"; frame.style.height = fh + "px";
      frame.style.transform = "translate(-50%, -50%) scale(" + s + ")";
      vp.style.width = PW + "px"; vp.style.height = PH + "px";
      iframe.style.width = PW + "px"; iframe.style.height = PH + "px";
    } else {
      var w = W - 2, iw = Math.max(DW, w), k = Math.min(1, w / DW), vh = H - 2 - BAR; // 2 = the frame's border
      frame.style.width = W + "px"; frame.style.height = H + "px";
      frame.style.transform = "translate(-50%, -50%)";
      vp.style.width = w + "px"; vp.style.height = vh + "px";
      iframe.style.width = iw + "px"; iframe.style.height = (vh / k) + "px";
      iframe.style.transform = "scale(" + k + ")";
    }
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(area); else window.addEventListener("resize", fit);
  small.addEventListener ? small.addEventListener("change", fit) : small.addListener(fit);

  function setDev(d, save) {
    dev = d;
    document.body.dataset.dev = d;
    $$("[data-dev]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.dev === d)); });
    if (save) { try { localStorage.setItem("studio.dev", d); } catch (e) {} }
    fit();
  }

  // ---------- Show a page ----------
  function label(st) { return st.style.style + (st.page.id === st.style.pages[0].id ? "" : " · " + st.page.label); }
  function find(key) {
    if (!key) return 0;
    for (var i = 0; i < stops.length; i++) if (stops[i].key === key) return i;
    // a style on its own (old links: styles.html#house-menu) opens its first page
    for (var j = 0; j < stops.length; j++) if (stops[j].style.id === key.split("/")[0]) return j;
    return 0;
  }
  function show(i, opts) {
    opts = opts || {};
    i = (i + stops.length) % stops.length;
    var st = stops[i];
    if (i !== cur || opts.force) {
      vp.classList.remove("ready");
      iframe.src = st.page.href;
    }
    cur = i;
    iframe.title = st.style.style + " (" + st.style.client + "): " + st.page.label;
    open.href = st.page.href;
    open.setAttribute("aria-label", "Open " + st.style.style + " " + st.page.label.toLowerCase() + " on its own, in a new tab");
    url.textContent = st.style.client + (st.page.id === st.style.pages[0].id ? "" : " · " + st.page.label);
    crumb.textContent = "";
    crumb.appendChild(el("span", "c-k", S.industry[st.style.industry].label));
    crumb.appendChild(el("b", null, st.style.style));
    crumb.appendChild(el("span", null, st.style.client + (st.page.id === st.style.pages[0].id ? "" : " · " + st.page.label)));
    pickT.textContent = label(st);
    notes.textContent = ""; notes.appendChild(notesFor(st));
    sheetNotes.textContent = ""; sheetNotes.appendChild(notesFor(st, true));
    where.textContent = (i + 1) + " / " + stops.length;
    where.setAttribute("aria-label", "Page " + (i + 1) + " of " + stops.length);
    prevL.textContent = label(stops[(i - 1 + stops.length) % stops.length]);
    nextL.textContent = label(stops[(i + 1) % stops.length]);
    $$("[data-key]").forEach(function (a) {
      if (a.dataset.key === st.key) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    var on = $(".vw-rail [aria-current]");
    if (on && on.scrollIntoView && opts.scroll !== false) on.scrollIntoView({ block: "nearest" });
    document.title = st.style.style + " · " + st.page.label + " — Live viewer";
    if (location.hash.slice(1) !== st.key) history.replaceState(null, "", "#" + st.key);
  }
  iframe.addEventListener("load", function () {
    vp.classList.add("ready");
    try { // same-origin demos only; a field or control inside the site keeps its own keys
      iframe.contentDocument.addEventListener("keydown", function (e) {
        var t = e.target, d = iframe.contentDocument;
        if (t !== d.body && t !== d.documentElement) return;
        keys(e);
      });
    } catch (err) {}
  });

  // ---------- Controls ----------
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-key]");
    if (!a) return;
    e.preventDefault();
    show(find(a.dataset.key));
    if (sheet.open) sheet.close();
  });
  $$("[data-step]").forEach(function (b) { b.addEventListener("click", function () { show(cur + +b.dataset.step); }); });
  $$("[data-dev]").forEach(function (b) { b.addEventListener("click", function () { setDev(b.dataset.dev, true); }); });
  $("[data-pick]").addEventListener("click", function () {
    if (sheet.showModal) sheet.showModal();
    var on = $(".vw-sheet [aria-current]");
    if (on) on.scrollIntoView({ block: "nearest" });
  });
  $("[data-close]").addEventListener("click", function () { sheet.close(); });
  sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.close(); });
  function keys(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || sheet.open || /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === "ArrowRight") { show(cur + 1); e.preventDefault(); }
    else if (e.key === "ArrowLeft") { show(cur - 1); e.preventDefault(); }
    else if (e.key === "p" || e.key === "P") setDev("phone", true);
    else if (e.key === "d" || e.key === "D") setDev("desk", true);
  }
  document.addEventListener("keydown", keys);
  window.addEventListener("hashchange", function () { var i = find(location.hash.slice(1)); if (i !== cur) show(i); });

  setDev(dev);
  show(find(decodeURIComponent(location.hash.slice(1))), { force: true });
})();
