(function () {
  var S = window.STUDIO;
  S.work = S.work.filter(function (p) { return !p.off; });
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var byId = {};
  S.work.forEach(function (p) { byId[p.id] = p; });

  // Studio name, from one place
  $$("[data-studio-name]").forEach(function (el) { el.textContent = S.name; });
  document.title = S.name + " — websites for local businesses";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function img(src, w, h, alt, lazy) {
    var i = el("img"); i.src = src; i.width = w; i.height = h; i.alt = alt;
    if (lazy !== false) { i.loading = "lazy"; i.decoding = "async"; }
    return i;
  }
  function browser(p) {
    var b = el("div", "browser");
    var i = img(p.shots.desk960, 960, 600, p.name + " on a desktop screen");
    i.srcset = p.shots.desk960 + " 960w, " + p.shots.desk + " 1440w";
    i.sizes = "(max-width: 1023px) 90vw, 60vw";
    b.appendChild(i); return b;
  }
  function phone(src, alt) {
    var m = el("div", "mini"); m.appendChild(img(src, 780, 1688, alt)); return m;
  }

  // ---------- Projects ----------
  function text(p, n) {
    var t = el("div", "p-text");
    t.appendChild(el("p", "label p-status", p.status));
    t.appendChild(el("p", "p-line", p.line));
    var ul = el("ul", "p-built");
    ul.setAttribute("aria-label", "What's built");
    p.built.forEach(function (b) { ul.appendChild(el("li", null, b)); });
    t.appendChild(ul);
    var dl = el("dl", "p-meta");
    var d1 = el("div"); d1.appendChild(el("dt", "label", "Palette"));
    var dd = el("dd"); var sw = el("span", "sw");
    p.palette.forEach(function (c) { var i = el("i"); i.style.background = c; i.title = c; sw.appendChild(i); });
    dd.appendChild(sw); dd.appendChild(document.createTextNode(" ")); d1.appendChild(dd);
    dd.appendChild(el("span", "vh", p.palette.join(", ")));
    var d2 = el("div"); d2.appendChild(el("dt", "label", "Type")); d2.appendChild(el("dd", null, p.type.join(" · ")));
    dl.appendChild(d1); dl.appendChild(d2); t.appendChild(dl);
    var acts = el("div", "p-acts");
    if (p.demo) {
      var a = el("a", "btn btn-line", "Open the demo ");
      a.href = p.demo; a.target = "_blank"; a.rel = "noopener";
      a.appendChild(el("span", null, "↗")).setAttribute("aria-hidden", "true");
      a.setAttribute("aria-label", "Open the " + p.name + " demo in a new tab");
      acts.appendChild(a);
    } else {
      acts.appendChild(el("span", "soon", "Live demo shown on request"));
    }
    var ask = el("a", "ask-link", "Start a site like this →");
    ask.href = "#start"; ask.dataset.like = p.id;
    acts.appendChild(ask);
    t.appendChild(acts);
    return t;
  }

  var list = $("[data-projects]");
  S.work.forEach(function (p, i) {
    var art = el("article", "proj L-" + p.layout);
    art.id = "p-" + p.id; art.dataset.disc = p.discipline;
    art.setAttribute("aria-labelledby", "h-" + p.id);
    var head = el("header", "p-head");
    head.appendChild(el("span", "n", String(i + 1).padStart(2, "0")));
    var h = el("h3", null, p.name); h.id = "h-" + p.id; head.appendChild(h);
    head.appendChild(el("span", "label where", S.disciplines[p.discipline].label + " · " + p.place));
    art.appendChild(head);

    if (p.layout === "wide") {
      var pics = el("div", "p-pics");
      pics.appendChild(browser(p));
      pics.appendChild(phone(p.shots.phone, p.name + " on a phone"));
      art.appendChild(pics); art.appendChild(text(p));
    } else if (p.layout === "phone") {
      var pp = el("div", "p-pics"); pp.appendChild(phone(p.shots.phone, p.name + " on a phone"));
      var side = el("div", "p-side"); side.appendChild(browser(p));
      art.appendChild(pp); art.appendChild(text(p)); art.appendChild(side);
    } else if (p.layout === "set") {
      art.appendChild(text(p));
      var dirs = el("div", "p-dirs"); dirs.appendChild(browser(p)); art.appendChild(dirs);
      var scr = el("div", "p-screens");
      p.screens.forEach(function (s) {
        var a = el("a", "screen"); a.href = s.href; a.target = "_blank"; a.rel = "noopener";
        a.appendChild(phone(s.img, "UPSCALE " + s.label.toLowerCase() + " on a phone"));
        a.appendChild(el("span", "label", s.label + (s.note ? " · " + s.note : "") + " ↗"));
        a.setAttribute("aria-label", "Open the UPSCALE " + s.label.toLowerCase() + " in a new tab" + (s.note ? " (" + s.note + ")" : ""));
        scr.appendChild(a);
      });
      art.appendChild(scr);
      var tpl = el("div", "p-tpl");
      var th = el("div", "tpl-head");
      th.appendChild(el("p", "label", "Three style templates · same services, three looks"));
      var go = el("a", "btn btn-go", "Switch between the 3 styles →");
      go.href = "styles.html";
      th.appendChild(go);
      tpl.appendChild(th);
      var tr = el("div", "tpl-row");
      p.templates.forEach(function (t) {
        var a = el("a", "tpl"); a.href = t.href;
        a.appendChild(img(t.img, 390, 844, ""));
        a.appendChild(el("span", null, t.label + " →"));
        a.setAttribute("aria-label", "Open the " + t.label + " style in the style switcher");
        tr.appendChild(a);
      });
      tpl.appendChild(tr);
      art.appendChild(tpl);
    } else {
      var panel = el("div", "p-panel");
      var qp = el("div", "p-pics"); qp.appendChild(browser(p));
      panel.appendChild(qp); panel.appendChild(text(p));
      art.appendChild(panel);
    }
    list.appendChild(art);
  });

  // ---------- Index: every page, grouped ----------
  var ix = $("[data-index]");
  Object.keys(S.disciplines).forEach(function (k) {
    var projects = S.work.filter(function (p) { return p.discipline === k; });
    var wip = (S.inProgress || []).filter(function (p) { return p.discipline === k; });
    if (!projects.length && !wip.length) return;
    var g = el("section", "ix-group");
    g.setAttribute("aria-label", S.disciplines[k].label);
    g.appendChild(el("h3", "ix-kind", S.disciplines[k].label));
    var col = el("div", "ix-col");
    projects.forEach(function (p) {
      var b = el("div", "ix-proj");
      var hd = el("div", "ix-name");
      hd.appendChild(el("span", null, p.name));
      var jump = el("a", "ix-jump", "Details ↓"); jump.href = "#p-" + p.id;
      jump.setAttribute("aria-label", "Details for " + p.name);
      hd.appendChild(jump);
      b.appendChild(hd);
      var ul = el("ul", "ix-pages");
      p.pages.forEach(function (pg) {
        var li = el("li");
        if (pg.href) {
          var a = el("a"); a.href = pg.href;
          if (pg.href.indexOf("styles.html") !== 0) { a.target = "_blank"; a.rel = "noopener"; }
          a.appendChild(el("span", "ix-l", pg.label));
          a.appendChild(el("span", "ix-n", pg.note));
          a.appendChild(el("span", "ix-o", a.target ? "Open ↗" : "Open →"));
          li.appendChild(a);
        } else {
          var d = el("div", "ix-off");
          d.appendChild(el("span", "ix-l", pg.label));
          d.appendChild(el("span", "ix-n", pg.note));
          d.appendChild(el("span", "ix-o", "—"));
          li.appendChild(d);
        }
        ul.appendChild(li);
      });
      b.appendChild(ul);
      col.appendChild(b);
    });
    wip.forEach(function (p) {
      var b = el("div", "ix-proj");
      var hd = el("div", "ix-name"); hd.appendChild(el("span", null, p.name)); b.appendChild(hd);
      var ul = el("ul", "ix-pages"), li = el("li"), d = el("div", "ix-off");
      d.appendChild(el("span", "ix-l", "Website"));
      d.appendChild(el("span", "ix-n", p.note));
      d.appendChild(el("span", "ix-o ix-wip", "In progress"));
      li.appendChild(d); ul.appendChild(li); b.appendChild(ul); col.appendChild(b);
    });
    g.appendChild(col);
    ix.appendChild(g);
  });

  // ---------- Filter ----------
  var counts = { all: S.work.length };
  S.work.forEach(function (p) { counts[p.discipline] = (counts[p.discipline] || 0) + 1; });
  $$("[data-count]").forEach(function (c) { c.textContent = counts[c.dataset.count] || 0; });
  function filter(d) {
    $$("[data-filter]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filter === d)); });
    $$(".proj").forEach(function (a) { a.hidden = !(d === "all" || a.dataset.disc === d); });
  }
  $$("[data-filter]").forEach(function (b) { b.addEventListener("click", function () { filter(b.dataset.filter); }); });

  // ---------- Hero discipline ----------
  var word = $("[data-word]"), ph = $("[data-phone]"), cap = $("[data-phone-cap]"), see = $("[data-see]");
  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var CAPS = { restaurants: "ordering", barbers: "booking", spas: "booking + deposit" };
  var current = "restaurants";
  // preload the other two phones so the swap is instant
  Object.keys(S.disciplines).filter(function (k) { return S.disciplines[k].lead; }).forEach(function (k) { new Image().src = byId[S.disciplines[k].lead].shots.phone; });
  function setDisc(d) {
    current = d;
    var D = S.disciplines[d], p = byId[D.lead];
    word.textContent = D.word;
    cap.textContent = p.name.replace("Taqueria ", "").replace(" Members Barber Suite", "") + " · " + p.place.replace(", CA", "") + " · " + CAPS[d];
    var swap = function () { ph.src = p.shots.phone; ph.alt = p.name + " on a phone"; ph.classList.remove("swap"); };
    if (still.matches) swap(); else { ph.classList.add("swap"); setTimeout(swap, 180); }
  }
  $$('input[name="disc"]').forEach(function (r) { r.addEventListener("change", function () { setDisc(r.value); }); });
  see.addEventListener("click", function () { filter(current); });

  // ---------- Inquiry ----------
  var form = $(".ask"), from = $("[data-from]");
  var KIND = { restaurants: "Restaurant", barbers: "Barber", spas: "Spa" };
  var liked = null;
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-like]");
    if (!a) return;
    var p = byId[a.dataset.like]; liked = p;
    from.hidden = false;
    from.textContent = "Starting from: " + p.name;
    var k = form.querySelector('input[name="kind"][value="' + KIND[p.discipline] + '"]');
    if (k) k.checked = true;
    setTimeout(function () { form.querySelector('[name="who"]').focus({ preventScroll: true }); }, still.matches ? 0 : 450);
  });

  var err = $("[data-err]"), out = $("[data-out]"), msg = $("[data-msg]"), copied = $("[data-copied]");
  if (S.email) $("[data-hint]").textContent = "Preview: this opens your email app with the message filled in.";
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var missing = [];
    ["who", "biz", "reach"].forEach(function (n) {
      var f = form.elements[n], bad = !f.value.trim();
      f.setAttribute("aria-invalid", String(bad));
      if (bad) missing.push(f);
    });
    if (missing.length) {
      err.hidden = false;
      err.textContent = "Fill in your name, the business name and a way to reach you.";
      missing[0].focus(); return;
    }
    err.hidden = true;
    var fd = new FormData(form);
    var needs = fd.getAll("need");
    var lines = [
      "Business: " + fd.get("biz").trim() + " (" + fd.get("kind") + ")",
      "Name: " + fd.get("who").trim(),
      "Reach me at: " + fd.get("reach").trim(),
      "It should do: " + (needs.length ? needs.join(", ") : "not sure yet")
    ];
    if (liked) lines.push("Started from: " + liked.name);
    if (fd.get("note").trim()) lines.push("", fd.get("note").trim());
    var body = lines.join("\n");
    if (S.email) {
      location.href = "mailto:" + S.email + "?subject=" + encodeURIComponent("New site: " + fd.get("biz").trim()) + "&body=" + encodeURIComponent(body);
    }
    msg.textContent = body;
    out.hidden = false; copied.textContent = "";
    out.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "nearest" });
  });
  $("[data-copy]").addEventListener("click", function () {
    var done = function () { copied.textContent = "Copied."; };
    if (navigator.clipboard) navigator.clipboard.writeText(msg.textContent).then(done, function () { copied.textContent = "Select the text and copy it."; });
    else copied.textContent = "Select the text and copy it.";
  });
  $$(".f input").forEach(function (f) { f.addEventListener("input", function () { f.removeAttribute("aria-invalid"); }); });
})();
