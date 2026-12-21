(function () {
  var S = window.STUDIO;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var pad2 = function (n) { return String(n).padStart(2, "0"); };
  var view = function (s, p) { return "viewer.html#" + s.id + "/" + (p || s.pages[0]).id; };
  var used = S.industries.filter(function (i) { return S.visible.some(function (s) { return s.industry === i.id; }); });

  // Studio name, from one place
  $$("[data-studio-name]").forEach(function (e) { e.textContent = S.name; });
  document.title = S.name + " — websites for local businesses";
  var trades = used.map(function (i) { return i.label.toLowerCase(); });
  $("[data-trades]").textContent = trades.slice(0, -1).join(", ") + " and " + trades[trades.length - 1];
  $("[data-work-label]").textContent = "01 — Work · " + S.visible.length + " styles · " + used.length + " trades";

  // ---------- The work: one card per style, in trade order ----------
  var cat = $("[data-cat]");
  S.visible.forEach(function (s) {
    var ind = S.industry[s.industry];
    var n = S.visible.filter(function (x) { return x.industry === s.industry; }).indexOf(s) + 1;
    var live = !!s.pages[0].href;
    var c = el("article", "card");
    c.id = "w-" + s.id; c.dataset.ind = s.industry;
    c.setAttribute("aria-labelledby", "h-" + s.id);

    var shot = el(live ? "a" : "div", "card-shot");
    if (live) { shot.href = view(s); shot.tabIndex = -1; shot.setAttribute("aria-hidden", "true"); }
    var im = el("img"); im.src = s.phone; im.width = 780; im.height = 1688; im.alt = "";
    im.loading = "lazy"; im.decoding = "async";
    shot.appendChild(im);
    c.appendChild(shot);

    var k = el("p", "card-k");
    k.appendChild(el("span", null, ind.label)); k.appendChild(el("span", null, pad2(n)));
    c.appendChild(k);
    var h = el("h3", null, s.style); h.id = "h-" + s.id; c.appendChild(h);
    c.appendChild(el("p", "card-who", s.client + " · " + s.place));
    var lw = el("p", "card-leads");
    lw.appendChild(el("span", "label", "Leads with"));
    lw.appendChild(el("span", null, s.leads));
    c.appendChild(lw);
    var st = el("p", "st k-" + s.status.kind);
    st.appendChild(el("i")); st.appendChild(document.createTextNode(s.status.text.split(" · ")[0]));
    c.appendChild(st);

    var acts = el("div", "card-acts");
    if (live) {
      var go = el("a", "go", "View live ");
      go.href = view(s);
      go.appendChild(el("span", null, "→")).setAttribute("aria-hidden", "true");
      go.setAttribute("aria-label", "View " + s.style + " live, in the viewer");
      acts.appendChild(go);
      var raw = el("a", "raw", "↗");
      raw.href = s.pages[0].href; raw.target = "_blank"; raw.rel = "noopener";
      raw.setAttribute("aria-label", "Open " + s.style + " on its own, in a new tab");
      raw.title = "Open on its own";
      acts.appendChild(raw);
    } else {
      var ask = el("a", "go", "Ask for a walkthrough ");
      ask.href = "#start"; ask.dataset.like = s.id;
      ask.appendChild(el("span", null, "→")).setAttribute("aria-hidden", "true");
      acts.appendChild(ask);
    }
    c.appendChild(acts);

    var more = s.pages.slice(1).filter(function (p) { return p.href; });
    if (more.length) {
      var also = el("p", "card-also");
      also.appendChild(el("span", "label", "Also built"));
      more.forEach(function (p) {
        var a = el("a", null, p.label); a.href = view(s, p);
        if (p.note) a.title = p.note;
        also.appendChild(a);
      });
      c.appendChild(also);
    }
    cat.appendChild(c);
  });

  // ---------- Filter by trade ----------
  var filters = $("[data-filters]");
  [{ id: "all", label: "All", n: S.visible.length }].concat(used.map(function (i) {
    return { id: i.id, label: i.label, n: S.visible.filter(function (s) { return s.industry === i.id; }).length };
  })).forEach(function (f, i) {
    var b = el("button", null, f.label + " ");
    b.type = "button"; b.dataset.filter = f.id; b.setAttribute("aria-pressed", String(i === 0));
    b.appendChild(el("span", null, String(f.n))).dataset.count = "";
    filters.appendChild(b);
  });
  function filter(d) {
    $$("[data-filter]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filter === d)); });
    $$(".card").forEach(function (c) { c.hidden = !(d === "all" || c.dataset.ind === d); });
  }
  filters.addEventListener("click", function (e) {
    var b = e.target.closest("[data-filter]"); if (b) filter(b.dataset.filter);
  });

  // ---------- Hero: one phone per trade ----------
  var chips = $("[data-hero-chips]");
  chips.textContent = "";
  used.forEach(function (i, n) {
    var l = el("label"), r = el("input");
    r.type = "radio"; r.name = "disc"; r.value = i.id; r.checked = n === 0;
    l.appendChild(r); l.appendChild(el("span", null, i.label));
    chips.appendChild(l);
  });
  var word = $("[data-word]"), ph = $("[data-phone]"), phl = $("[data-phone-link]"), cap = $("[data-phone-cap]");
  var see = $("[data-see]"), heroView = $("[data-hero-view]");
  var current = used[0].id;
  used.forEach(function (i) { var s = S.byId[i.lead]; if (s) new Image().src = s.phone; });
  function setDisc(d, first) {
    current = d;
    var I = S.industry[d], s = S.byId[I.lead];
    if (!s) return;
    word.textContent = I.word;
    cap.textContent = s.short + " · " + s.style + " · " + I.cap;
    var live = !!s.pages[0].href;
    phl.href = live ? view(s) : "#w-" + s.id;
    phl.setAttribute("aria-label", live ? "Open " + s.style + " in the live viewer" : "See " + s.style + " in the work");
    heroView.href = live ? view(s) : "viewer.html";
    var swap = function () { ph.src = s.phone; ph.alt = s.client + ": its website on a phone"; ph.classList.remove("swap"); };
    if (first || still.matches) swap(); else { ph.classList.add("swap"); setTimeout(swap, 180); }
  }
  chips.addEventListener("change", function (e) { if (e.target.name === "disc") setDisc(e.target.value); });
  see.addEventListener("click", function () { filter(current); });
  setDisc(current, true);

  // ---------- Inquiry ----------
  var form = $(".ask"), from = $("[data-from]");
  var KIND = { barbers: "Barber", carcare: "Car care", restaurants: "Restaurant", spas: "Spa" };
  var liked = null;
  function like(id, focus) {
    var s = S.byId[id]; if (!s) return;
    liked = s;
    from.hidden = false;
    from.textContent = "Starting from: " + s.style + " (" + s.client + ")";
    var k = form.querySelector('input[name="kind"][value="' + KIND[s.industry] + '"]');
    if (k) k.checked = true;
    if (focus) setTimeout(function () { form.querySelector('[name="who"]').focus({ preventScroll: true }); }, still.matches ? 0 : 450);
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-like]");
    if (a) like(a.dataset.like, true);
  });
  // From the viewer: index.html?like=<style>#start
  var q = new URLSearchParams(location.search).get("like");
  if (q) like(q, false);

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
    if (liked) lines.push("Started from: " + liked.style + " (" + liked.client + ")");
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
