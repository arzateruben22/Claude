/* BASALT — public site behaviour. Data lives in js/store.js (window.Basalt). */
(function () {
  "use strict";
  var B = window.Basalt, C = B.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var money = function (n) { return "$" + n; };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fmtPhone = function (d) { d = B.digits(d); return d.length === 10 ? "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6) : d; };

  var toastT;
  var toast = function (msg) {
    var t = $(".toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2600);
  };

  /* ── Config into the page ── */
  $$("[data-street]").forEach(function (e) { e.textContent = C.street; });
  $$("[data-city]").forEach(function (e) { e.textContent = C.city; });
  $$("[data-ig]").forEach(function (e) { e.href = "https://instagram.com/" + C.instagram; });
  $$("[data-tt]").forEach(function (e) { e.href = "https://www.tiktok.com/@" + C.tiktok; });
  $$("[data-map]").forEach(function (e) { e.href = "https://maps.google.com/?q=" + encodeURIComponent(C.street + ", " + C.city); });
  $$("[data-text]").forEach(function (e) { e.href = "sms:+1" + B.digits(C.phone); });
  $$("[data-year]").forEach(function (e) { e.textContent = new Date().getFullYear(); });

  var syncSettings = function () {
    var st = B.load().settings;
    $$("[data-cancel-h]").forEach(function (e) { e.textContent = st.cancelHours; });
    $$("[data-dep-amt]").forEach(function (e) { e.textContent = money(st.deposit); });
    $$("[data-every]").forEach(function (e) { e.textContent = st.rewardEvery; });
    $$("[data-policy-short]").forEach(function (e) { e.textContent = "10 min grace, " + st.cancelHours + "h to move or cancel"; });
  };

  /* ── Index menu ── */
  (function () {
    var btn = $(".bar-menu"), menu = $("#index-menu");
    var set = function (open) {
      btn.setAttribute("aria-expanded", String(open));
      menu.hidden = !open;
      document.documentElement.classList.toggle("menu-open", open);
      document.body.style.overflow = open ? "hidden" : "";
      if (open) $("a", menu).focus();
    };
    btn.addEventListener("click", function () { set(menu.hidden); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a, button")) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) { set(false); btn.focus(); } });
  })();

  /* ── Next opening (bar, hero, index) ── */
  var syncNext = function () {
    var n = B.nextOpening(45);
    var short = $("[data-next-short]"), long = $("[data-next-long]"), status = $("[data-chair-status]");
    if (!n) {
      short.textContent = ""; long.textContent = "Fully booked for three weeks. Join a waitlist when you book.";
      status.textContent = "Fully booked"; return;
    }
    var today = B.isoDate(new Date()), tomorrow = B.isoDate(B.addDays(new Date(), 1));
    var day = n.date === today ? "Today" : n.date === tomorrow ? "Tomorrow" : B.fmtDate(n.date, { weekday: "short", month: "short", day: "numeric" });
    short.textContent = "· " + (n.date === today ? "today " : B.fmtDate(n.date, { weekday: "short" }) + " ") + B.fmtTime(n.start).replace(":00", "");
    long.textContent = "Next opening: " + day + ", " + B.fmtTime(n.start);
    status.textContent = (n.date === today ? "Open today at " : "Next chair: " + day + ", ") + B.fmtTime(n.start);
  };

  /* ── 01 Walk-in ── */
  var initWalk = function () {
    var scene = $(".scene"), walk = $(".walk");
    var scale = function () { scene.style.setProperty("--s", Math.max(.62, Math.min(1.25, innerHeight / 820)).toFixed(3)); };
    scale(); addEventListener("resize", scale);
    if (reduce || !window.gsap || !window.ScrollTrigger) {
      document.documentElement.classList.add("still");
      walk.classList.add("is-in");
      scene.style.setProperty("--z", "1500px");
      return;
    }
    gsap.registerPlugin(ScrollTrigger);
    if (document.documentElement.classList.contains("lite")) {
      // Flat walk-in: the storefront grows past the camera while the room comes closer.
      // 2D only (force3D off) so nothing gets its own oversized GPU layer.
      gsap.timeline({
        defaults: { ease: "none", force3D: false },
        scrollTrigger: {
          trigger: walk, start: "top top", end: "bottom bottom", scrub: .6,
          onUpdate: function (st) { walk.classList.toggle("is-in", st.progress > .55); }
        }
      })
        .to(".flat-front", { scale: 7, duration: .6, ease: "power2.in" }, 0)
        .to(".flat-front", { autoAlpha: 0, duration: .08 }, .52)
        .to(".flat-in", { scale: 1.7, duration: 1, ease: "power1.inOut" }, 0)
        .to(".walk-intro", { autoAlpha: 0, duration: .12 }, 0)
        .to(".walk-shade", { opacity: 1.0, duration: .3 }, .62)
        .to(".flat-dim", { opacity: 1, duration: .25 }, .58)
        .fromTo(".walk-copy", { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .22 }, .66)
        .fromTo(".walk-h span", { yPercent: 40 }, { yPercent: 0, stagger: .05, duration: .2 }, .66);
      return;
    }
    var z = { v: -520 };
    var tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: walk, start: "top top", end: "bottom bottom", scrub: .6,
        onUpdate: function (st) { walk.classList.toggle("is-in", st.progress > .55); }
      }
    });
    tl.to(z, { v: 2020, duration: 1, ease: "power1.inOut", onUpdate: function () { scene.style.setProperty("--z", z.v.toFixed(1) + "px"); } }, 0)
      .to(".walk-intro", { autoAlpha: 0, duration: .12 }, 0)
      .to(".walk-shade", { opacity: 1.0, duration: .3 }, .62)
      .fromTo(".walk-copy", { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .22 }, .66)
      .fromTo(".walk-h span", { yPercent: 40 }, { yPercent: 0, stagger: .05, duration: .2 }, .66);
    scene.style.setProperty("--z", "-520px");
  };

  /* ── Reveal ── */
  var initReveal = function () {
    if (reduce || !window.gsap) return;
    document.documentElement.classList.add("motion");
    $$("[data-reveal]").forEach(function (el) {
      gsap.to(el, { opacity: 1, y: 0, duration: .9, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%" } });
    });
    gsap.from(".receipt", { y: 60, opacity: 0, rotate: 0, stagger: .1, duration: .9, ease: "power3.out", scrollTrigger: { trigger: ".receipts", start: "top 80%" }, clearProps: "transform,opacity" });
  };

  /* ── 03 Work: cut sheets (SVG spec drawings) + uploaded photos ── */
  var CUTS = [
    { style: "fade", name: "Low Skin Fade", spec: "Skin → #1 → #2 · blend under the occipital · scissor-cut top", mins: 50, svc: "skin", lo: 176, hi: 150, top: "texture" },
    { style: "fade", name: "Mid Drop Fade", spec: "Skin at the nape, drops behind the ear · #3 to scissor over", mins: 50, svc: "skin", lo: 176, hi: 124, top: "slick" },
    { style: "fade", name: "High Bald Fade", spec: "Foil to the parietal ridge · #2 or #3 all over on top", mins: 45, svc: "skin", lo: 170, hi: 96, top: "buzz" },
    { style: "taper", name: "Low Taper", spec: "#1.5 at the sideburn and nape only · natural weight above", mins: 45, svc: "cut", lo: 178, hi: 166, top: "texture", soft: true },
    { style: "taper", name: "Burst Taper", spec: "Curves around the ear · length kept at the back for flow", mins: 45, svc: "cut", lo: 176, hi: 140, top: "texture", soft: true },
    { style: "crop", name: "Textured Crop", spec: "Mid fade · point-cut fringe, 1–2 inches on top", mins: 45, svc: "cut", lo: 176, hi: 134, top: "crop" },
    { style: "crop", name: "French Crop", spec: "Low skin fade · blunt fringe sitting on the brow", mins: 50, svc: "skin", lo: 176, hi: 146, top: "fringe" },
    { style: "beard", name: "Beard Sculpt", spec: "Bulk out, cheek line set by razor, neck 1 finger above the Adam's apple", mins: 25, svc: "beard", lo: 178, hi: 160, top: "slick", beard: true }
  ];
  var TOPS = {
    texture: "M58 60 l6 -10 l5 7 l6 -12 l6 9 l7 -13 l6 10 l8 -12 l5 11 l9 -10 l4 12 l9 -7 l3 13 l7 -3 C 150 60 146 54 140 46",
    slick: "M54 66 C 62 30 120 18 150 46 C 158 54 160 62 160 70",
    buzz: "",
    crop: "M48 74 C 50 60 56 50 66 44 l4 6 l5 -9 l6 7 l6 -10 l6 8 l8 -9 l5 9 l9 -6 l4 10 l8 -3 C 150 54 152 60 154 66",
    fringe: "M44 80 L 50 52 C 70 30 128 26 152 52 C 158 60 160 66 160 72 M44 80 L 60 80"
  };
  var sheetSVG = function (c, i) {
    var id = "g" + i;
    var top = TOPS[c.top] ? '<path d="' + TOPS[c.top] + '" fill="none" stroke="#0e0e0d" stroke-width="2.2" stroke-linejoin="round"/>' : "";
    var beard = c.beard ? '<path d="M50 140 C 50 162 66 182 92 180 L 106 128 C 96 138 74 142 50 140Z" fill="url(#bd' + id + ')"/>' : "";
    var lines = [[c.lo, c.soft ? "1.5" : "0"], [Math.round((c.lo + c.hi) / 2), c.soft ? "2" : "1"], [c.hi, c.soft ? "SC" : "2"]];
    var guides = lines.map(function (l) {
      return '<line x1="96" x2="186" y1="' + l[0] + '" y2="' + l[0] + '" stroke="#0e0e0d" stroke-width=".8" stroke-dasharray="3 3" opacity=".55"/>' +
        '<text x="190" y="' + (l[0] + 3) + '" font-family="Plex Mono, monospace" font-size="8" fill="#57544d">' + (l[1] === "SC" ? "SC" : "#" + l[1]) + "</text>";
    }).join("");
    return '<svg viewBox="0 0 210 232" role="img" aria-label="' + esc(c.name) + ' cut sheet">' +
      "<defs>" +
      '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + c.lo + '" x2="0" y2="' + c.hi + '">' +
      '<stop offset="0" stop-color="#0e0e0d" stop-opacity="' + (c.soft ? ".25" : "0") + '"/><stop offset="1" stop-color="#0e0e0d" stop-opacity=".82"/></linearGradient>' +
      '<pattern id="bd' + id + '" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#0e0e0d" opacity=".12"/><circle cx="1.5" cy="1.5" r=".9" fill="#0e0e0d" opacity=".7"/></pattern>' +
      "</defs>" +
      '<path d="M54 70 C 70 32 132 28 152 62 C 172 98 168 150 146 176 C 128 170 112 150 104 124 C 100 110 94 96 86 86 C 74 80 62 78 54 70Z" fill="url(#' + id + ')"/>' +
      top + beard +
      '<path d="M150 232 L 146 176 C 168 150 172 96 150 62 C 130 30 82 26 62 50 C 50 64 48 80 50 92 L 46 110 C 44 116 38 124 36 130 C 40 134 44 136 46 138 L 46 146 C 44 150 46 154 48 156 C 46 160 48 168 54 172 C 66 178 80 178 88 178 L 92 232" fill="none" stroke="#0e0e0d" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M120 104 C 132 100 136 116 132 126 C 130 132 124 134 120 132" fill="none" stroke="#0e0e0d" stroke-width="1.4"/>' +
      guides + "</svg>";
  };

  var renderWork = function () {
    var grid = $("[data-work-grid]"), db = B.load(), html = "";
    db.photos.forEach(function (p) {
      html += '<figure class="sheet-card is-photo" data-s="' + esc(p.style) + '"><img src="' + p.data + '" alt="' + esc(p.caption || "Cut by Teo") + '" loading="lazy">' +
        '<figcaption class="sc-meta"><p class="sc-name">' + esc(p.caption || "") + '</p><p class="sc-spec">' + esc((db.styles.filter(function (s) { return s.id === p.style; })[0] || {}).name || "") + "</p></figcaption></figure>";
    });
    CUTS.forEach(function (c, i) {
      html += '<article class="sheet-card" data-s="' + c.style + '">' +
        '<p class="sc-top mono"><span>Sheet ' + B.pad(i + 1) + "</span><span>" + c.mins + " min</span></p>" +
        '<div class="sc-art">' + sheetSVG(c, i) + "</div>" +
        '<div><h3 class="sc-name">' + c.name + '</h3><p class="sc-spec">' + c.spec + "</p>" +
        '<button type="button" class="link-btn mono sc-book" data-book-svc="' + c.svc + '" data-book-note="' + esc(c.name) + '">Book this →</button></div></article>';
    });
    grid.innerHTML = html;
    applyFilter(currentFilter);
  };
  var currentFilter = "all";
  var applyFilter = function (f) {
    currentFilter = f;
    $$(".sheet-card").forEach(function (c) { c.classList.toggle("is-hidden", f !== "all" && c.dataset.s !== f); });
  };
  $$(".work-filter .chip").forEach(function (b) {
    b.addEventListener("click", function () {
      $$(".work-filter .chip").forEach(function (x) { x.classList.toggle("is-on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
      applyFilter(b.dataset.style);
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    });
  });

  /* ── 04 Receipts from the live price list ── */
  var renderReceipts = function () {
    var db = B.load(), wrap = $("[data-receipts]");
    var titles = { cut: "Cuts", beard: "Beard & shave", extra: "Add-ons", house: "Off the menu" };
    var foots = { cut: "Hot towel included", beard: "Razor lines on every beard", extra: "Add to any service", house: "Text for groups & weddings" };
    var n = 0;
    wrap.innerHTML = Object.keys(titles).map(function (cat) {
      var items = db.services.filter(function (s) { return s.cat === cat; });
      return '<article class="receipt" data-cat="' + cat + '">' +
        '<div class="rc-head"><p class="rc-shop">BASALT</p><p class="rc-meta">' + esc(C.street) + "</p><p class=\"rc-meta\">No. " + B.pad(++n) + " — " + titles[cat] + "</p></div>" +
        '<h3 class="mono">' + titles[cat] + "</h3><ul class=\"rc-lines\">" +
        items.map(function (s) {
          return '<li><button type="button" class="rc-line" data-book-svc="' + s.id + '"><span class="rc-name">' + esc(s.name) + '</span><span class="rc-price">' + money(s.price) + '</span><span class="rc-desc">' + esc(s.desc) + '</span><span class="rc-mins">' + s.mins + " min</span></button></li>";
        }).join("") +
        '</ul><p class="rc-foot">' + foots[cat] + '</p><div class="rc-bars" aria-hidden="true"></div></article>';
    }).join("");
  };

  /* ── 05 Booking stepper (port of the 21st.dev onboarding stepper) ── */
  var Book = (function () {
    var root = $("[data-stepper]"), form = $(".st-body", root);
    var panes = $$(".st-pane", root), rail = $$(".st-rail li", root);
    var nextBtn = $("[data-next]", root), backBtn = $("[data-back]", root), nav = $(".st-nav", root);
    var live = $(".st-live", root);
    var LAST = 3;
    var s = { step: 0, svc: null, addons: [], date: null, start: null, move: null, booked: null };
    var me = {};
    try { me = JSON.parse(localStorage.getItem("basalt.me") || "{}"); } catch (e) { me = {}; }

    var svcObj = function () { return s.svc ? B.service(s.svc) : null; };
    var totals = function () {
      var sv = svcObj(), mins = sv ? sv.mins : 0, price = sv ? sv.price : 0;
      s.addons.forEach(function (id) { var a = B.service(id); if (a) { mins += a.mins; price += a.price; } });
      return { mins: mins, price: price };
    };

    var renderServices = function () {
      var db = B.load();
      $("[data-svc-list]").innerHTML = db.services.filter(function (x) { return x.cat !== "extra"; }).map(function (x) {
        return '<label class="svc"><input type="radio" name="svc" value="' + x.id + '"' + (s.svc === x.id ? " checked" : "") + '><span class="svc-n">' + esc(x.name) + '</span><span class="svc-p">' + money(x.price) + '</span><span class="svc-d">' + esc(x.desc) + '</span><span class="svc-m">' + x.mins + " min</span></label>";
      }).join("");
      $("[data-addon-list]").innerHTML = db.services.filter(function (x) { return x.cat === "extra"; }).map(function (x) {
        return '<label class="addon"><input type="checkbox" name="addon" value="' + x.id + '"' + (s.addons.indexOf(x.id) > -1 ? " checked" : "") + "><span>" + esc(x.name) + '</span><span class="mono">+' + money(x.price) + "</span></label>";
      }).join("");
    };
    form.addEventListener("change", function (e) {
      if (e.target.name === "svc") { s.svc = e.target.value; s.start = null; clearErr("svc"); }
      if (e.target.name === "addon") { s.addons = $$("input[name=addon]:checked", form).map(function (i) { return i.value; }); s.start = null; }
      if (e.target.name === "policy" && e.target.checked) clearErr("policy");
      ticket();
    });

    var renderDays = function () {
      var wrap = $("[data-days]"), mins = totals().mins || 45;
      var days = B.bookableDays();
      if (!s.date || days.indexOf(s.date) === -1) {
        s.date = days.filter(function (d) { return B.slots(d, mins).length; })[0] || days.filter(function (d) { return B.hoursFor(d); })[0];
      }
      wrap.innerHTML = days.map(function (d) {
        var open = !!B.hoursFor(d), n = open ? B.slots(d, mins).length : 0, dt = B.fromIso(d);
        var label = B.fmtDate(d, { weekday: "long", month: "long", day: "numeric" }) + (open ? (n ? ", " + n + " openings" : ", full") : ", closed");
        return '<button type="button" class="day" role="option" data-d="' + d + '" aria-selected="' + (d === s.date) + '"' + (open ? "" : " disabled") + ' aria-label="' + label + '">' +
          "<span>" + dt.toLocaleDateString("en-US", { weekday: "short" }) + "</span><b>" + dt.getDate() + "</b>" +
          "<span" + (open && !n ? ' class="full"' : "") + ">" + (open ? (n ? n + " open" : "Full") : "Closed") + "</span></button>";
      }).join("");
      var sel = $(".day[aria-selected=true]", wrap);
      if (sel) sel.scrollIntoView({ block: "nearest", inline: "nearest" });
      renderTimes();
    };
    $("[data-days]").addEventListener("click", function (e) {
      var b = e.target.closest(".day"); if (!b || b.disabled) return;
      s.date = b.dataset.d; s.start = null;
      $$(".day", this).forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
      renderTimes(); ticket();
    });
    var renderTimes = function () {
      var wrap = $("[data-times]"), wait = $("[data-wait]");
      var list = s.date ? B.slots(s.date, totals().mins, s.move) : [];
      wait.hidden = !!list.length || !s.date;
      if (!list.length) { wrap.innerHTML = ""; return; }
      var groups = [["Morning", 0, 720], ["Afternoon", 720, 1020], ["Evening", 1020, 1440]];
      wrap.innerHTML = groups.map(function (g) {
        var inG = list.filter(function (t) { return t >= g[1] && t < g[2]; });
        if (!inG.length) return "";
        return '<p class="mono times-k">' + g[0] + "</p>" + inG.map(function (t) {
          return '<button type="button" class="time" role="option" data-t="' + t + '" aria-selected="' + (t === s.start) + '">' + B.fmtTime(t) + "</button>";
        }).join("");
      }).join("");
    };
    $("[data-times]").addEventListener("click", function (e) {
      var b = e.target.closest(".time"); if (!b) return;
      s.start = +b.dataset.t; clearErr("time");
      $$(".time", this).forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
      ticket();
    });
    $("[data-join-wait]").addEventListener("click", function () {
      var n = form.wname.value.trim(), p = B.digits(form.wphone.value);
      if (n.length < 2 || p.length !== 10) { err("wait", "Name and a 10-digit mobile, please."); return; }
      var btn = this, day = s.date;
      btn.disabled = true;
      B.joinWaitlist(day, n, p).then(function () {
        err("wait", "");
        $("[data-wait]").innerHTML = "<p>You're on the list for " + B.fmtDate(day, { weekday: "long", month: "short", day: "numeric" }) + ". If a slot opens I'll text " + fmtPhone(p) + ".</p>";
      }, function (x) { btn.disabled = false; err("wait", x.message); });
    });

    var ticket = function () {
      var sv = svcObj(), t = totals(), st = B.load().settings;
      $("[data-t=svc]").textContent = sv ? sv.name : "—";
      $("[data-t=add]").textContent = s.addons.length ? s.addons.map(function (id) { return B.service(id).name; }).join(", ") : "—";
      $("[data-t=when]").textContent = s.date && s.start != null ? B.fmtDate(s.date) + ", " + B.fmtTime(s.start) : s.date ? B.fmtDate(s.date) : "—";
      $("[data-t=mins]").textContent = t.mins ? t.mins + " min" : "—";
      $("[data-t=total]").textContent = money(t.price);
      $("[data-t=dep]").textContent = C.depositLink ? money(st.deposit) + " deposit holds the slot, rest at the chair." : "Pay at the chair. No card needed to book.";
    };

    var err = function (k, msg) {
      var el = $("[data-err=" + k + "]", root) || $("[data-err=" + k + "]");
      if (!el) return;
      el.textContent = msg || "";
      var field = el.closest(".field");
      if (field) field.classList.toggle("has-err", !!msg);
      if (msg) { var tgt = field || el; tgt.classList.remove("shake"); void tgt.offsetWidth; tgt.classList.add("shake"); }
    };
    var clearErr = function (k) { err(k, ""); };

    var validate = function () {
      var ok = true;
      if (s.step === 0 && !s.svc) { err("svc", "Pick a service to see open times."); ok = false; }
      if (s.step === 1 && s.start == null) { err("time", "Pick a start time."); ok = false; }
      if (s.step === 2) {
        var name = form.name.value.trim(), phone = B.digits(form.phone.value), email = form.email.value.trim();
        if (name.length < 2) { err("name", "What should I call you?"); ok = false; } else clearErr("name");
        if (phone.length !== 10) { err("phone", "A 10-digit mobile, so I can text you."); ok = false; } else clearErr("phone");
        if (email && !/^\S+@\S+\.\S+$/.test(email)) { err("email", "That email doesn't look right."); ok = false; } else clearErr("email");
        if (!form.policy.checked) { err("policy", "Tick the box to agree to the chair rules."); ok = false; } else clearErr("policy");
      }
      return ok;
    };

    var go = function (to, focus) {
      var dir = to > s.step ? 1 : -1;
      s.step = to;
      panes.forEach(function (p, i) {
        p.hidden = i !== to;
        p.classList.remove("is-enter", "from-left");
        if (i === to && !reduce) { void p.offsetWidth; p.classList.add("is-enter"); if (dir < 0) p.classList.add("from-left"); }
      });
      rail.forEach(function (li, i) {
        li.classList.toggle("is-done", i < to || to === LAST);
        li.classList.toggle("is-cur", i === to && to !== LAST);
        if (i === to) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      });
      backBtn.hidden = to === 0 || to === LAST;
      nav.hidden = to === LAST;
      nextBtn.innerHTML = to === 2 ? (s.move ? "Move my booking" : "Confirm booking") + ' <span aria-hidden="true">→</span>' : 'Continue <span aria-hidden="true">→</span>';
      if (to === 1) renderDays();
      if (to === 2) {
        if (!form.name.value && me.name) form.name.value = me.name;
        if (!form.phone.value && me.phone) form.phone.value = fmtPhone(me.phone);
        if (!form.email.value && me.email) form.email.value = me.email;
      }
      live.textContent = "Step " + (to + 1) + " of 4: " + $(".st-lab", rail[to]).textContent;
      if (focus) {
        var f = to === LAST ? panes[to] : $("input, button", panes[to]);
        if (f) f.focus({ preventScroll: true });
      }
    };

    var busy = false;
    var finish = function () {
      if (busy) return;
      busy = true; nav.classList.add("is-busy"); nextBtn.textContent = "Booking…";
      var move = s.move;
      B.book({
        serviceId: s.svc, addons: s.addons, date: s.date, start: s.start,
        name: form.name.value, phone: move ? move.phone : form.phone.value, email: form.email.value, notes: form.notes.value,
        first: form.first.checked, moveCode: move ? move.code : null, moveFrom: move
      }).then(function (b) {
        s.booked = b;
        me = { name: form.name.value.trim(), phone: B.digits(form.phone.value), email: form.email.value.trim() };
        try { localStorage.setItem("basalt.me", JSON.stringify(me)); } catch (e2) { /* private mode */ }
        renderDone();
        s.move = null;
        go(LAST, true);
        toast(move ? "Booking moved. Same code." : "You're booked. See you in the chair.");
        syncNext();
      }, function (e) {
        if (/taken|on the book|soon|window|Closed/.test(e.message)) { s.start = null; go(1, true); err("time", e.message); }
        else err("policy", e.message);
      }).then(function () { busy = false; nav.classList.remove("is-busy"); if (s.step !== LAST) go(s.step, false); });
    };

    var renderDone = function () {
      var b = s.booked, sv = B.service(b.serviceId), st = B.load().settings;
      $("[data-done-when]").textContent = B.fmtDate(b.date, { weekday: "long", month: "long", day: "numeric" }) + " · " + B.fmtTime(b.start);
      $("[data-done-code]").textContent = b.code;
      $("[data-done-where]").innerHTML = esc(C.street) + "<br>" + esc(C.city);
      var sms = $("[data-sms]"); sms.textContent = C.phone; sms.href = "sms:+1" + B.digits(C.phone);
      var ics = $("[data-ics]");
      if (ics.dataset.url) URL.revokeObjectURL(ics.dataset.url);
      ics.dataset.url = URL.createObjectURL(new Blob([B.ics(b)], { type: "text/calendar" }));
      ics.href = ics.dataset.url;
      $("[data-gcal]").href = B.gcal(b);
      var dep = $("[data-deposit]");
      dep.hidden = !C.depositLink; if (C.depositLink) { dep.href = C.depositLink; dep.textContent = "Pay " + money(st.deposit) + " deposit"; }
      $("[data-done-punch]").textContent = "Every " + st.rewardEvery + "th cut is on me.";
      B.punches(b.phone).then(function (p) {
        $("[data-done-punch]").textContent = p.done ? p.onCard + " of " + p.every + " punches. " + (p.every - p.onCard) + " more until one's on me." : "This visit is your first punch. Every " + p.every + "th cut is on me.";
      }, function () { /* card is a nicety; the booking stands */ });
      var next = B.addDays(B.fromIso(b.date), st.rebookWeeks * 7);
      var nextIso = B.isoDate(next);
      var canNext = B.hoursFor(nextIso) && B.slots(nextIso, b.mins).indexOf(b.start) > -1;
      $("[data-done-rebook]").innerHTML = (sv && /fade|cut|crop|taper/i.test(sv.name) ? "Fades hold about " + st.rebookWeeks + " weeks. " : "") +
        (canNext ? "Same time on " + B.fmtDate(nextIso, { weekday: "long", month: "short", day: "numeric" }) + " is open. " +
          '<button type="button" class="link-btn" data-rebook="' + nextIso + '">Hold it now</button>' : "");
    };
    root.addEventListener("click", function (e) {
      var r = e.target.closest("[data-rebook]");
      if (!r) return;
      var keep = s.booked;
      s.svc = keep.serviceId; s.addons = keep.addons.slice(); s.date = r.dataset.rebook; s.start = keep.start;
      renderServices(); go(2, true); ticket();
      toast("Same service, same time. Confirm below.");
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!validate()) return;
      if (s.step === 2) { finish(); return; }
      go(s.step + 1, true);
    });
    backBtn.addEventListener("click", function () { go(Math.max(0, s.step - 1), true); });
    $("[data-restart]").addEventListener("click", function () {
      s = { step: 0, svc: null, addons: [], date: null, start: null, move: null, booked: null };
      form.reset(); renderServices(); ticket(); go(0, true);
    });

    var preset = function (svcId, opts) {
      opts = opts || {};
      if (svcId) { s.svc = svcId; s.start = null; }
      if (opts.addons) s.addons = opts.addons;
      if (opts.move) s.move = opts.move;
      if (opts.notes && !form.notes.value) form.notes.value = opts.notes;
      if (opts.name) form.name.value = opts.name;
      if (opts.phone) form.phone.value = fmtPhone(opts.phone);
      if (opts.date) s.date = opts.date;
      renderServices(); ticket();
      go(s.svc ? 1 : 0, false);
      var target = $("#book");
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
      setTimeout(function () { var f = $("input, button", panes[s.step]); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 700);
    };

    var ready = false;
    B.onChange(function () { if (ready && s.step === 1) renderDays(); });
    return {
      preset: function (a, b) { if (ready) preset(a, b); },
      init: function () { ready = true; renderServices(); ticket(); go(0, false); },
      refresh: function () { if (ready) { renderServices(); ticket(); } }
    };
  })();

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-book-svc]");
    if (b) { e.preventDefault(); Book.preset(b.dataset.bookSvc, { notes: b.dataset.bookNote ? "Looking for: " + b.dataset.bookNote : "" }); return; }
    var o = e.target.closest("[data-open-book]");
    if (o) { e.preventDefault(); Book.preset(null); }
  });

  /* ── Manage (move / cancel) ── */
  (function () {
    var dlg = $("[data-manage]"), find = $("[data-manage-find]"), found = $("[data-manage-found]"), hit = null;
    var open = function () {
      find.hidden = false; found.hidden = true; find.reset(); $("[data-err=manage]").textContent = "";
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
      find.code.focus();
    };
    $$("[data-open-manage]").forEach(function (b) { b.addEventListener("click", open); });
    find.addEventListener("submit", function (e) {
      e.preventDefault();
      var go = $("button[type=submit]", find), errEl = $("[data-err=manage]");
      go.disabled = true; errEl.textContent = "";
      B.findBooking(find.code.value, find.phone.value).then(function (b) {
        hit = b;
        if (!hit) { errEl.textContent = "No upcoming booking matches that code and number."; return; }
        var sv = B.service(hit.serviceId), st = B.load().settings;
        $("[data-manage-what]").innerHTML = "<b>" + esc(sv ? sv.name : "Appointment") + "</b><br>" + B.fmtDate(hit.date, { weekday: "long", month: "long", day: "numeric" }) + " at " + B.fmtTime(hit.start);
        var locked = hit.hoursUntil < st.cancelHours;
        $("[data-move]").disabled = locked; $("[data-cancel]").disabled = locked;
        $("[data-err=manage2]").textContent = locked ? "This one is inside " + st.cancelHours + " hours. Text " + C.phone + " and I'll sort it out." : "";
        find.hidden = true; found.hidden = false;
      }, function (x) { errEl.textContent = x.message; }).then(function () { go.disabled = false; });
    });
    $("[data-cancel]").addEventListener("click", function () {
      if (!hit) return;
      if (this.dataset.armed !== "1") { this.dataset.armed = "1"; this.textContent = "Tap again to cancel"; return; }
      var btn = this;
      btn.disabled = true;
      B.cancelBooking(hit.code, hit.phone).then(function () {
        dlg.close(); toast("Cancelled. The slot is open for someone else."); syncNext();
      }, function (x) { $("[data-err=manage2]").textContent = x.message; })
        .then(function () { btn.disabled = false; btn.dataset.armed = ""; btn.textContent = "Cancel it"; });
    });
    $("[data-move]").addEventListener("click", function () {
      if (!hit) return;
      dlg.close();
      Book.preset(hit.serviceId, { addons: hit.addons, move: hit, name: hit.name, phone: hit.phone, date: hit.date });
      toast("Pick a new time. Your code stays the same.");
    });
  })();

  /* ── 06 Reviews wall (port of the 21st.dev 3D marquee) ── */
  var renderWall = function () {
    var db = B.load(), live = db.reviews.filter(function (r) { return r.status === "live"; });
    var tilt = $("[data-wall-tilt]");
    var avg = live.length ? (live.reduce(function (a, r) { return a + r.stars; }, 0) / live.length) : 0;
    // A new shop has no reviews yet: drop the wall and say so plainly.
    // The note holds the count spans, so put it back before filling them.
    var note = $("#word .sec-note");
    if (!note.dataset.full) note.dataset.full = note.innerHTML;
    note.innerHTML = note.dataset.full;
    $("[data-review-avg]").textContent = avg ? avg.toFixed(1) : "—";
    $("[data-review-n]").textContent = live.length;
    $("[data-wall-list]").innerHTML = live.map(function (r) { return "<li>" + esc(r.name) + ", " + r.stars + " of 5: " + esc(r.body) + "</li>"; }).join("");
    $("[data-wall]").setAttribute("aria-hidden", "true");
    $("#word").classList.toggle("is-empty", !live.length);
    if (!live.length) { tilt.innerHTML = ""; note.textContent = "Nothing on the wall yet. Every review here comes from a booked appointment, so the first one is yours to write."; return; }
    var card = function (r) {
      var initials = r.name.split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
      return '<figure class="rv"><div class="rv-top"><span class="rv-init">' + esc(initials) + '</span><span class="rv-who"><b>' + esc(r.name) + "</b><span>" + esc(r.service || "") + '</span></span><span class="rv-stars">' + r.stars + '/5</span></div><blockquote class="rv-body">' + esc(r.body) + "</blockquote></figure>";
    };
    // Four columns; each shows the whole list starting at a different review.
    var cols = [0, 1, 2, 3].map(function (c) {
      var shift = Math.floor(c * live.length / 4), list = live.slice(shift).concat(live.slice(0, shift));
      while (list.length < 6) list = list.concat(list);
      var track = list.map(card).join("");
      return '<div class="wall-col' + (c % 2 ? " rev" : "") + '" style="--dur:' + (40 + c * 4) + 's"><div class="wall-track">' + track + '</div><div class="wall-track">' + track + "</div></div>";
    });
    tilt.innerHTML = cols.join("");
  };

  (function () {
    var dlg = $("[data-review]"), form = $("[data-review-form]");
    $("[data-open-review]").addEventListener("click", function () {
      form.reset(); $("[data-err=review]").textContent = "";
      var me = {}; try { me = JSON.parse(localStorage.getItem("basalt.me") || "{}"); } catch (e) { /* */ }
      if (me.phone) form.phone.value = fmtPhone(me.phone);
      dlg.showModal(); form.code.focus();
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var e2 = $("[data-err=review]"), btn = $("button[type=submit]", form), body = form.body.value.trim();
      if (body.length < 8) { e2.textContent = "A sentence, at least."; return; }
      btn.disabled = true; e2.textContent = "";
      B.submitReview(form.code.value, form.phone.value, +form.querySelector("input[name=stars]:checked").value, body).then(function () {
        dlg.close(); toast("Thanks. It goes up once Teo's seen it.");
      }, function (x) { e2.textContent = x.message; }).then(function () { btn.disabled = false; });
    });
  })();
  var wall = $("[data-wall]");
  wall.addEventListener("focusin", function () { wall.classList.add("is-paused"); });

  /* ── 07 Punch card ── */
  var renderPunch = function (phone, p) {
    var st = B.load().settings;
    p = p || { onCard: 0, every: st.rewardEvery, done: 0, free: 0 };
    var holes = "";
    for (var i = 1; i <= p.every; i++) {
      holes += '<li class="' + (i <= p.onCard ? "is-punched" : "") + (i === p.every ? " is-free" : "") + '">' + (i === p.every ? "FREE" : B.pad(i)) + "</li>";
    }
    $("[data-holes]").innerHTML = holes;
    $("[data-holes]").setAttribute("aria-label", p.onCard + " of " + p.every + " punches");
    if (phone) {
      $("[data-punch-name]").textContent = "•••-" + B.digits(phone).slice(-4);
      $("[data-punch-foot]").textContent = p.done
        ? (p.onCard === p.every - 1 ? "Next cut is on me." : (p.every - 1 - p.onCard) + " more cuts, then one's free.") + (p.free ? " Free cuts earned so far: " + p.free + "." : "")
        : "No finished cuts on this number yet. Your first visit is your first punch.";
    }
  };
  $("[data-lookup]").addEventListener("submit", function (e) {
    e.preventDefault();
    var ph = B.digits(this.phone.value);
    if (ph.length !== 10) { $("[data-err=lookup]").textContent = "Enter the 10-digit mobile you book with."; return; }
    var errEl = $("[data-err=lookup]"), btn = $("button", this);
    errEl.textContent = ""; btn.disabled = true;
    B.punches(ph).then(function (p) {
      renderPunch(ph, p);
      if (window.gsap && !reduce) gsap.from(".punch-holes li.is-punched", { scale: 0, stagger: .06, duration: .4, ease: "back.out(2)" });
    }, function (x) { errEl.textContent = x.message; }).then(function () { btn.disabled = false; });
  });

  /* ── Install (PWA) ── */
  (function () {
    var deferred = null, btn = $("[data-install-btn]"), ios = $("[data-install-ios]");
    var standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (standalone) { btn.textContent = "Saved to your home screen"; btn.disabled = true; return; }
    addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; });
    btn.addEventListener("click", function () {
      if (deferred) { deferred.prompt(); deferred.userChoice.then(function () { deferred = null; }); return; }
      ios.hidden = false;
      if (!/iphone|ipad|ipod/i.test(navigator.userAgent)) ios.textContent = "In your browser menu, choose “Install app” or “Add to Home Screen.”";
    });
    // Skip inside frames (embeds, previews): they refuse service workers.
    if ("serviceWorker" in navigator && location.protocol !== "file:" && window.top === window) {
      addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
    }
  })();

  /* ── 08 Hours ── */
  var renderHours = function () {
    var db = B.load(), today = new Date().getDay(), now = B.nowMins();
    var order = [1, 2, 3, 4, 5, 6, 0];
    $("[data-hours] tbody").innerHTML = order.map(function (d) {
      var h = db.hours[d];
      return '<tr class="' + (d === today ? "is-today" : "") + '"><th scope="row">' + B.DAY_NAMES[d] + "</th><td>" + (h ? B.fmtTime(h[0]) + " – " + B.fmtTime(h[1]) : "Closed") + "</td></tr>";
    }).join("");
    var h = db.hours[today], pill = $("[data-open-now]");
    var isOpen = h && now >= h[0] && now < h[1];
    pill.textContent = isOpen ? "Open now" : "Closed now";
    pill.classList.toggle("is-open", !!isOpen);
  };

  /* ── Boot ── */
  var renderAll = function () { syncSettings(); syncNext(); renderWork(); renderReceipts(); renderWall(); renderPunch(null); renderHours(); };
  var booted = false;
  // The page's own HTML (prices, hours) shows until the live data arrives.
  B.ready().then(function () {
    booted = true;
    renderAll(); Book.init();
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }, function (e) {
    $("[data-next-long]").textContent = "Online booking is down right now. Text " + C.phone + " to book.";
    $(".stepper").innerHTML = '<p class="st-body">Online booking is down right now. Text <a class="link-btn" href="sms:+1' + B.digits(C.phone) + '">' + esc(C.phone) + "</a> and I'll get you in.</p>";
    if (window.console) console.error(e);
  });
  B.onChange(function () { if (booted) { syncSettings(); syncNext(); renderWork(); renderReceipts(); renderWall(); renderHours(); Book.refresh(); } });
  // Someone else may have booked while this tab sat open.
  if (B.remote) document.addEventListener("visibilitychange", function () { if (!document.hidden && booted) B.refresh(); });

  var start = function () { initWalk(); initReveal(); };
  if (document.readyState === "complete") start(); else addEventListener("load", start);
})();
