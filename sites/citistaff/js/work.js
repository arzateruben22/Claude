/* Find work. A sentence filters the cards, a card opens out into a sheet, and every answer brings the missing piece one move closer.
   The address says what is open: #receptionist, #apply, #apply-receptionist. Taps, links, Back and Forward all go through sync(). */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var doc = document.documentElement, body = document.body, calm = matchMedia("(prefers-reduced-motion: reduce)"), OUT = "cubic-bezier(.16,1,.3,1)";
  /* The openings give up their ids: the address is read here now, and the browser would move the focus to a dialog named like it. */
  var ones = Object.create(null); $$(".one").forEach(function (d) { ones[d.id] = d; d.dataset.id = d.id; d.removeAttribute("id"); });

  /* ---- the sentence. Cards that stay slide to their new place, the others leave. */
  var list = $("#list"), cards = $$(".job", list), ask = $("#ask"), picks = $$("select", ask), none = $("#none"), count = $("#count");
  function fits(card) { var d = ones[card.dataset.id].dataset; return picks.every(function (s) { return !s.value || d[s.name] === s.value; }); }
  function filter(quiet, change) {
    var was = cards.map(function (c) { return c.hidden ? null : c.getBoundingClientRect(); }), open = 0, filled = 0, d = count.dataset; if (change) change();
    cards.forEach(function (c) {
      c.getAnimations().forEach(function (a) { a.cancel(); }); c.removeAttribute("style"); c.hidden = !fits(c);
      if (!c.hidden) { if (c.dataset.state === "open") open++; else filled++; }
    });
    picks.forEach(function (s) { s.previousElementSibling.textContent = s.selectedOptions[0].textContent; });
    none.hidden = open > 0; count.parentNode.classList.toggle("sr", !open && !filled); /* the line under it says so already */
    var k = count.children; k[0].textContent = open + " " + (open === 1 ? d.one : d.many); k[1].textContent = filled + " " + (filled === 1 ? d.oneFilled : d.manyFilled); k[1].hidden = !filled;
    if (quiet || calm.matches) return;
    var base = list.getBoundingClientRect();
    cards.map(function (c) { return c.hidden ? null : c.getBoundingClientRect(); }).forEach(function (b, i) {
      var c = cards[i], a = was[i];
      if (a && b) { if (a.left !== b.left || a.top !== b.top) c.animate([{ transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px)" }, { transform: "none" }], { duration: 650, easing: OUT }); }
      else if (b) c.animate([{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 500, easing: OUT });
      else if (a) {
        c.hidden = false; c.style.cssText = "position:absolute;pointer-events:none;left:" + (a.left - base.left) + "px;top:" + (a.top - base.top) + "px;width:" + a.width + "px;height:" + a.height + "px";
        c.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(.94)" }], { duration: 200, easing: "ease-out" }).onfinish = function () { c.hidden = true; c.removeAttribute("style"); };
      }
    });
  }
  function here(q) { q = q.toString(); return location.pathname + (q ? "?" + q : ""); }
  function changed() {
    var q = new URLSearchParams(location.search); picks.forEach(function (s) { if (s.value) q.set(s.name, s.value); else q.delete(s.name); });
    history.replaceState(history.state, "", here(q) + location.hash); filter();
  }
  ask.addEventListener("change", changed); ask.addEventListener("submit", function (e) { e.preventDefault(); });
  $("#all").addEventListener("click", function () { picks.forEach(function (s) { s.value = ""; }); changed(); picks[0].focus(); });

  /* ---- where somebody starts from: every job says about how long the way is, and the closest comes first */
  var near = $("#near"); if (window.NEAR) {
    near.addEventListener("click", function (e) { if (e.target.closest("button")) NEAR.ask(); });
    NEAR.on(function (p, now) {
      var t = $(".near__t", near), b = p.all[0], a = document.createElement("a"), says = (b.miles > 75 ? near.dataset.closest : near.dataset.branch).split("#");
      t.textContent = near.dataset.from.replace("#", NEAR.label(p)) + " " + says[0]; a.href = near.dataset.about + "#b-" + b.id; a.textContent = b.name; t.append(a, says[1]);
      filter(!now, function () {
        cards.forEach(function (c) { var d = ones[c.dataset.id], m = NEAR.to(p, d.dataset.city); c.far = m === null ? 1e6 : m; [c, d].forEach(function (el) { $("[data-far]", el).textContent = m === null ? "" : ", " + NEAR.far(m); }); });
        cards.slice().sort(function (a, b) { return (b.dataset.state === "open") - (a.dataset.state === "open") || a.far - b.far; }).forEach(function (c) { list.append(c); });
      });
    });
  }

  /* ---- the address */
  var now = null, app = $("#application"), leave = $("#leave"), dirty = false, sure = false;
  function wanted() {
    var h = ""; try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* not one of ours */ }
    var apply = /^apply(-|$)/.test(h), d = ones[apply ? h.slice(6) : h]; if (apply && d && d.dataset.state !== "open") d = null;
    return { one: d || null, apply: apply };
  }
  function go(hash, card) { history.pushState({ on: 1 }, "", "#" + hash); sync(card); }
  function back() { history.back(); }
  function sync(card) {
    var w = wanted();
    if (app.open && !w.apply) {
      /* Back with answers in the form: put the page back, and ask. A second Back means "stay". */
      if (dirty && !sure) { history.pushState({ on: 1 }, "", app.dataset.at); if (leave.open) leave.close(); else leave.showModal(); return; }
      shutApp();
    }
    if (now && now !== w.one) shut(now);
    if (w.one && now !== w.one) show(w.one, card);
    if (w.apply && !app.open) openApp(w.one);
  }
  addEventListener("popstate", function () { sync(); });

  function lock(on) {
    if (on === (doc.style.overflow === "hidden")) return;
    var bar = innerWidth - doc.clientWidth; doc.style.overflow = on ? "hidden" : ""; body.style.paddingRight = on && bar ? bar + "px" : "";
  }

  /* ---- one opening. Its parts start exactly on the card and move to their place in the sheet; closing takes them back.
     They always set off from wherever they are, so it can be turned round half way. */
  function move(d, card, opening, after) {
    var f = function (s) { return $(s, d); }, rest = { transform: "none", opacity: 1 }, parts = [], ms = opening ? 620 : 460;
    var r = card && !card.hidden && card.getBoundingClientRect(), on = r && r.bottom > 0 && r.top < innerHeight && !calm.matches;
    function size(el) { return parseFloat(getComputedStyle(el).fontSize); }
    function part(el, away, late) { if (el) parts.push({ el: el, away: away, late: late || 0 }); }
    function lay(x, y, sx, sy) { return { transform: "translate(" + x + "px," + y + "px) scale(" + sx + "," + (sy || sx) + ")", opacity: 1 }; }
    var els = $$(".one__dim,.one__plate,.one__wall,.one__name,.one__meta,.one__you,.one__who,.one__l,.one__facts,.one__do,.one__x,.one__sheet", d);
    var from = els.map(function (el) { var a = el.getAnimations(), s = getComputedStyle(el), v = a.length ? { transform: s.transform, opacity: s.opacity } : null; return [v, a]; });
    from.forEach(function (x) { x[1].forEach(function (a) { a.cancel(); }); });
    part(f(".one__dim"), { opacity: 0 });
    if (!on) part(f(".one__sheet"), calm.matches ? { opacity: 0 } : { opacity: 0, transform: "translateY(2rem)" });
    else {
      [f(".one__plate"), f(".one__wall")].forEach(function (el) { var b = el.getBoundingClientRect(); part(el, lay(r.left - b.left, r.top - b.top, r.width / b.width, r.height / b.height)); });
      [["name", 0], ["meta", 0], ["you", 1], ["who", 0]].forEach(function (x) {
        var el = f(".one__" + x[0]), was = $(".job__" + x[0], card); if (!el || !was) return;
        var a = was.getBoundingClientRect(), b = el.getBoundingClientRect(), k = x[0] === "who" ? a.width / b.width : size(was) / size(el);
        part(el, lay(a.left - b.left, x[1] ? a.bottom - b.bottom : a.top - b.top, k));
        /* The word sets off as wide as it stands on the card, and opens while the red grows. Closing takes it back. */
        if (x[1]) { var w = [{ fontStretch: getComputedStyle(was).fontStretch }, {}]; el.animate(opening ? w : w.reverse(), { duration: opening ? 900 : ms, easing: OUT, fill: opening ? "none" : "forwards" }); }
      });
      $$(".one__l", d).forEach(function (el) { part(el, { opacity: 0, transform: "none" }, opening ? 260 : -1); });
      [[".one__facts", 160], [".one__do", 160], [".one__x", 300]].forEach(function (x) { part(f(x[0]), { opacity: 0, transform: x[0] === ".one__facts" ? "translateY(1.25rem)" : "none" }, opening ? x[1] : -1); });
    }
    if (calm.matches) ms = 160;
    if (card) card.style.opacity = on ? "0" : "";
    var last = null;
    parts.forEach(function (p) {
      var i = els.indexOf(p.el), a = from[i][0] || (opening ? p.away : rest), b = opening ? rest : p.away;
      var x = p.el.animate([a, b], { duration: p.late < 0 ? 100 : ms, delay: Math.max(0, p.late), easing: OUT, fill: "both" });
      if (p.late >= 0) last = x;
      if (opening) x.onfinish = function () { x.cancel(); };
    });
    d.last = last; var end = last.onfinish; last.onfinish = function () { if (end) end(); if (d.last === last) after(); };
  }
  function cardOf(d) { return cards.find(function (c) { return c.dataset.id === d.dataset.id; }); }
  function show(d, card) {
    now = d; lock(true); if (!d.open) d.showModal();
    $(".one__scroll", d).scrollTop = $(".one__facts", d).scrollTop = 0; $(".one__name", d).focus({ preventScroll: true });
    /* Straight from a link there is no card to grow out of: it is simply open. */
    if (card) move(d, card === true ? null : card, true, function () {});
    if (d.dataset.state === "open") film();
  }
  function shut(d) {
    var card = cardOf(d); now = null;
    function end() {
      card.style.opacity = ""; d.close(); if (!now && !app.open) lock(false);
      $$(".one__sheet,.one__sheet *,.one__dim", d).forEach(function (el) { el.getAnimations().forEach(function (a) { a.cancel(); }); });
      if (document.activeElement === body && !now) $("a", card).focus({ preventScroll: true });
    }
    if (d.open) move(d, card, false, end); else end();
  }
  Object.keys(ones).forEach(function (id) {
    var d = ones[id];
    d.addEventListener("cancel", function (e) { if (!e.cancelable) return; e.preventDefault(); if (now === d) back(); });   // after one Escape the browser may close the next one by itself: then "close" goes back
    d.addEventListener("close", function () { if (now === d) back(); });
  });

  /* The Apply links lead to CitiStaff's real careers page until this script turns them into the application. */
  $$("[data-apply]").forEach(function (a) { a.href = "#apply" + (a.dataset.apply ? "-" + a.dataset.apply : ""); if (a.dataset.label) a.textContent = a.dataset.label; });
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var t = e.target, a = t.closest(".job__a,.one__near a,[data-apply]"), b = t.closest("[data-share]");
    if (a) {
      e.preventDefault(); var hash = a.getAttribute("href").slice(1);
      if (a.matches(".one__near a")) { history.replaceState({ on: 1 }, "", "#" + hash); sync(true); } else go(hash, a.closest(".job"));
    } else if (b) share(b);
    else if (t.closest(".one__x,.one__dim,.apply__x")) back();
  });

  /* ---- share and copy */
  function copy(text, inside) {
    function byHand() {
      var x = document.createElement("textarea"); x.value = text; x.style.cssText = "position:fixed;top:0;opacity:0"; inside.appendChild(x); x.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* told below */ } x.remove(); return ok;
    }
    return navigator.clipboard ? navigator.clipboard.writeText(text).then(function () { return true; }, byHand) : Promise.resolve(byHand());
  }
  function tell(b) {
    if (b.dataset.was) return; b.dataset.was = b.textContent; b.style.minWidth = b.offsetWidth + "px"; b.textContent = b.dataset.done; b.nextElementSibling.textContent = b.dataset.done;
    setTimeout(function () { b.textContent = b.dataset.was; b.nextElementSibling.textContent = ""; b.removeAttribute("data-was"); b.style.minWidth = ""; }, 2400);
  }
  function share(b) {
    var d = b.closest(".one"), url = location.href.replace(/[?&]job=[^#]*|#.*/g, "") + "#" + d.dataset.id;
    function link() { copy(url, d).then(function (ok) { if (ok) tell(b); else prompt("", url); }); }
    if (navigator.share) navigator.share({ title: b.dataset.share, url: url }).catch(function (e) { if (e.name !== "AbortError") link(); }); else link();
  }

  /* ---- the missing piece. One answer, one move; with the last one it is in place, and the light goes through. The film comes whole and is searched, forwards and backwards.
     It starts where all of the piece has come into the picture. Places are shares of the film, so a longer one works too. */
  var pic = $(".apply__pic"), video = $("video", pic), ready = false, asked = false, seen = .14, tick = 0;
  function stop(i, n) { var first = .14; return i === n ? 1 : first + (.70 - first) * i / (n - 1); }
  function time() { return .017 + seen * (video.duration - .034); }
  function seek() { if (ready && !video.seeking && Math.abs(video.currentTime - time()) > .012) video.currentTime = time(); }
  video.addEventListener("seeked", seek);
  function roll(to, cut) {
    cancelAnimationFrame(tick); if (cut || !ready) { seen = to; seek(); return; }
    var a = seen, t0 = performance.now(), ms = Math.min(1500, 480 + Math.abs(to - a) * 1000);
    (function next(t) { var k = Math.min(1, Math.max(0, (t - t0) / ms)); k = k < .5 ? 2 * k * k : 1 - Math.pow(2 - 2 * k, 2) / 2; seen = a + (to - a) * k; seek(); if (k < 1) tick = requestAnimationFrame(next); })(t0);
  }
  /* It is fetched when somebody opens an opening or gets to the last band, so it is there when they apply. The still picture
     has the piece in place already, so it is shown only if the film is not coming, or takes too long. */
  function still(on) { pic.classList.toggle("is-still", on); }
  function film() {
    if (asked) return; asked = true;
    if (calm.matches || (navigator.connection && navigator.connection.saveData) || !video.canPlayType("video/mp4")) { still(true); return; }
    whole(video.dataset.src).then(function (url) {
      searched(video, url, time, function () { ready = true; still(false); pic.classList.add("has-film"); seek(); });
    }).catch(function () { still(true); });
  }
  new IntersectionObserver(function (hits, eye) { if (hits[0].isIntersecting) { film(); eye.disconnect(); } }).observe($(".else"));

  /* ---- applying */
  var form = $("#form"), qs = $$(".q", form), Q = {}, steps = [], at = 0, went = 0, job = null, edit = false, agree = $("#agree"), nextB = $(".apply__next"), backB = $(".apply__back"), nextText = nextB.textContent;
  qs.forEach(function (q) { Q[q.dataset.q] = q; });
  var all = function (name) { return $$("[name=" + name + "]", form); }, on = function (name) { return all(name).filter(function (x) { return x.checked; }); };
  var val = function (name) { return form.elements[name].value.trim(); }, digits = function (s) { return s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); }, text = function (x) { return x.nextElementSibling.textContent; };

  function openApp(d) {
    job = d; form.reset(); dirty = edit = false; clear(form); agree.hidden = true;
    steps = (d ? [] : ["do"]).concat("when", "where", "before", "reach", "heard", "end");
    all("lang").forEach(function (x) { x.checked = x.value === doc.lang; });
    /* What the job itself says is ticked already. It can be changed. */
    if (d) all("when").concat(all("where")).forEach(function (x) { x.checked = x.value === d.dataset.shift || x.value === d.dataset.city; });
    $(".apply__job").textContent = d ? $(".one__name", d).textContent : $(".apply__job").dataset.none; app.dataset.at = location.hash;
    qs.forEach(function (q) { q.hidden = true; }); lock(true); app.showModal(); film(); setTimeout(function () { if (!ready) still(true); }, 1800); step(0, true);
  }
  function shutApp() {
    dirty = sure = false;
    app.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm.matches ? 1 : 200, easing: "ease-out" }).onfinish = function () { app.close(); if (!now) lock(false); };
  }
  function step(to, first) {
    var old = Q[steps[at]], q = Q[steps[to]], dir = to < at ? -1 : 1, n = steps.length - 1, end = to === n, place = $(".apply__at"), nth = to + 1 + " " + place.dataset.of + " " + n; at = to; went = performance.now();
    qs.forEach(function (x) { x.getAnimations().forEach(function (a) { a.cancel(); }); x.removeAttribute("style"); x.hidden = x !== q; });
    app.classList.toggle("is-end", end); if (end) { edit = false; sum(); }
    place.textContent = place.dataset.mark + (end ? "" : " · " + nth); if (!end) $(".q__n", q).textContent = place.dataset.q + " " + nth + ". ";
    backB.hidden = to === 0; label(); $(".apply__qs").scrollTop = 0; roll(stop(to, n), first); $(".q__h", q).focus({ preventScroll: true });
    if (first || calm.matches) return;
    /* The old question goes the way you are going, the new one follows. */
    old.hidden = false; old.style.cssText = "position:absolute;left:.5rem;right:.5rem;top:0;pointer-events:none";
    old.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(" + -24 * dir + "px)" }], { duration: 160, easing: "ease-out" }).onfinish = function () { old.hidden = true; old.removeAttribute("style"); };
    q.animate([{ opacity: 0, transform: "translateX(" + 40 * dir + "px)" }, { opacity: 1, transform: "none" }], { duration: 560, delay: 90, easing: OUT, fill: "backwards" });
  }
  function label() { var s = steps[at]; nextB.textContent = s === "before" && !val("before") ? nextB.dataset.skip : edit || s === "heard" ? nextB.dataset.last : nextText; }

  /* what is missing: [message, which wording, the field to go to] */
  var CHECK = {
    do: function () { return on("do").length || val("own") ? [] : [["e-do", 0, all("do")[0]]]; },
    when: function () { return [].concat(on("when").length ? [] : [["e-when", 0, all("when")[0]]], on("start").length ? [] : [["e-start", 0, all("start")[0]]]); },
    where: function () { return on("where").length ? [] : [["e-where", 0, all("where")[0]]]; },
    before: function () { return []; },
    heard: function () { return on("heard").length ? [] : [["e-heard", 0, all("heard")[0]]]; },
    reach: function () {
      // nobody has to say what is already clear: only an email means email, a number means a call
      if (!on("by").length && (val("phone") || val("email"))) form.elements.by.value = val("phone") ? "call" : "email";
      var out = [], f = form.elements, tel = val("phone"), mail = val("email"), by = (on("by")[0] || {}).value;
      if (!val("name")) out.push(["e-name", 0, f.name]);
      if (!tel && !mail) out.push(["e-phone", 0, f.phone]);
      else if (tel && digits(tel).length !== 10) out.push(["e-phone", 1, f.phone]);
      else if (!tel && by && by !== "email") out.push(["e-phone", 2, f.phone]);
      if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) out.push(["e-email", 0, f.email]);
      else if (!mail && tel && by === "email") out.push(["e-email", 1, f.email]);
      if (!by) out.push(["e-by", 0, all("by")[0]]);
      if (by === "text" && !f.agree.checked) out.push(["e-agree", 0, f.agree]);
      return out;
    }
  };
  function clear(where) { $$(".err", where).forEach(function (e) { e.hidden = true; }); $$("[aria-invalid]", where).forEach(function (x) { x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); }); }
  /* on a small screen the message under a field can be out of view */
  function reveal(x) { [x, $("#" + x.getAttribute("aria-describedby"))].forEach(function (y) { if (y) y.scrollIntoView({ block: "nearest" }); }); }
  form.addEventListener("submit", function (e) {
    e.preventDefault(); var q = Q[steps[at]], wrong = (CHECK[steps[at]] || function () { return []; })(); clear(q);
    wrong.forEach(function (w) { var p = $("#" + w[0]); p.textContent = p.dataset["t" + w[1]]; p.hidden = false; w[2].setAttribute("aria-invalid", "true"); w[2].setAttribute("aria-describedby", w[0]); });
    if (wrong.length) { wrong[0][2].focus(); reveal(wrong[0][2]); return; }
    step(edit ? steps.length - 1 : at + 1);
  });
  backB.addEventListener("click", function () { step(at - 1); });
  /* A double tap is one tap. The second would skip a question, or land on "Call" at the end. */
  app.addEventListener("click", function (e) { if (performance.now() - went < 500 && e.target.closest(".apply__foot,.q--end")) { e.preventDefault(); e.stopPropagation(); } }, true);
  form.elements.name.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); form.elements.phone.focus(); } });
  form.addEventListener("input", function (e) {
    var x = e.target; dirty = true; clear(x.closest(".field,.agree,.also,.q"));
    if (x.name === "email") clear(form.elements.phone.closest(".field")); /* either one is enough */
    if (x.name === "where" && x.checked) all("where").forEach(function (y) { if ((x.value === "any") !== (y.value === "any")) y.checked = false; });
    if (x.name === "by") { agree.hidden = x.value !== "text"; form.elements.agree.checked = false; clear(Q.reach); }
    label();
  });
  form.elements.phone.addEventListener("blur", function () { var d = digits(this.value); if (d.length === 10) this.value = "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6); });
  $$("[data-to]", form).forEach(function (b) { b.addEventListener("click", function () { edit = true; step(steps.indexOf(b.dataset.to)); }); });

  /* ---- the end: the answers, as one would say them */
  var small = function (s) { return /^\S\p{Ll}/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; };   // but HR stays HR
  function said() {
    var own = val("own"), what = on("do").map(text).concat(own || []);
    return {
      do: what.join(", "), when: on("when").map(text).map(function (s, i) { return i ? small(s) : s; }).join(", ") + ". " + $("[data-sum=when]").dataset.start + " " + small(on("start").map(text)[0]) + ".",
      where: on("where").map(text).join(", "), before: val("before") || $("[data-sum=before]").dataset.none,
      reach: [val("name"), val("phone"), val("email"), on("by").map(text)[0] + ", " + small(on("lang").map(text)[0])].filter(Boolean).join("\n"),
      heard: on("heard").map(text)[0]
    };
  }
  function sum() { var s = said(); $$("[data-sum]", form).forEach(function (x) { x.closest(".sum").hidden = steps.indexOf(x.dataset.sum) < 0; x.textContent = s[x.dataset.sum]; }); }
  $("#copy").addEventListener("click", function () {
    var b = this, lines = $$(".sum:not([hidden])", form).map(function (x) { return $(".sum__k", x).textContent + ": " + $(".sum__v", x).textContent.replace(/\n/g, ", "); });
    if (job) lines.unshift($("[data-share]", job).dataset.share);
    copy(lines.join("\n"), app).then(function (ok) { if (ok) tell(b); });
  });

  /* ---- leaving. Escape, Back and the close button all end up in sync(), which asks if there is something to lose. */
  app.addEventListener("cancel", function (e) { if (!e.cancelable) return; e.preventDefault(); back(); });
  app.addEventListener("close", function () { if (wanted().apply) { app.showModal(); back(); } });
  $("#stay").addEventListener("click", function () { leave.close(); });
  $("#go").addEventListener("click", function () { sure = true; leave.close(); back(); });

  /* The phone's keyboard covers half the page. Then the application keeps to the half you can see, and the picture makes room. */
  var see = window.visualViewport, inner = $(".apply__in");
  function fit(e) {
    var up = app.open && see.scale < 1.05 && innerHeight - see.height > 140;
    app.classList.toggle("is-typing", up); inner.style.setProperty("--see", up ? see.height + "px" : "100%"); inner.style.transform = up ? "translateY(" + see.offsetTop + "px)" : "";
    if (up && e.type === "resize") reveal(document.activeElement);
  }
  if (see) { see.addEventListener("resize", fit); see.addEventListener("scroll", fit); }

  /* ---- arriving. ?job=receptionist is how the home page links here. */
  (function () {
    var q = new URLSearchParams(location.search), id = q.get("job");
    picks.forEach(function (s) { s.value = q.get(s.name) || ""; if (s.selectedIndex < 0) s.value = ""; });
    if (id !== null) { q.delete("job"); history.replaceState(history.state, "", here(q) + (ones[id] ? "#" + id : location.hash)); }
    filter(true); var w = wanted(), h = location.hash;
    /* Something is open already: put the page itself under it, so Back closes it. */
    if ((w.one || w.apply) && !(history.state && history.state.on)) { history.replaceState(null, "", here(q)); if (w.one && w.apply) history.pushState({ on: 1 }, "", "#" + w.one.dataset.id); history.pushState({ on: 1 }, "", h); }
    sync();
  })();
})();
