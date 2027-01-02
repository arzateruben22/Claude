/* Hire. A number, a field of places that shows it, and a request that writes itself. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var es = document.documentElement.lang === "es", calm = matchMedia("(prefers-reduced-motion: reduce)");
  var MOST = 200, clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

  /* ---- the field. One piece, again and again on a dark table, and a camera that rises as the number grows.
     The places never move, only the camera does. A place is dark until somebody is in it. */
  var field = (function () {
    var canvas = $(".many__field"), room = $(".many__room"), g = canvas.getContext("2d", { alpha: false });
    /* In widths of the picture: how the rows run on the table as the camera of the render sees it, and the edges of the piece. */
    var U = [.495, .192], V = [.548, -.396], L = -.45, R = .38, T = -.29, B = .30, DIM = .85, K = U[1] / U[0], M = V[1] - V[0] * K;
    var lit, dark, W = 0, H = 0, D = 1, area, place, boxes, glow = new Float32Array(MOST), on = 0, want = 1, cam = null, tick = 0, last = 0;

    /* Each half the size of the one before, so that small ones stay clean while they move. */
    function shrink(img) { var out = [], s = img.naturalWidth, from = img, c; for (; s >= 24; s = s >> 1) { c = document.createElement("canvas"); c.width = c.height = s; c.getContext("2d").drawImage(from, 0, 0, s, s); out.push(c); from = c; } return out; }
    function pick(set, px) { var i = 0; while (i < set.length - 1 && set[i + 1].width >= px) i++; return set[i]; }

    /* Which place is filled next: the one that lets the camera stay closest, then the one nearest the middle. */
    function plan(ratio) {
      var seen = { "0,0": 1 }, edge = [[0, 0]], x0 = 9, x1 = -9, y0 = 9, y1 = -9; place = {}; boxes = [];
      for (var n = 0; n < MOST; n++) {
        var best = 0, low = Infinity, cx = n ? (x0 + x1) / 2 : 0, cy = n ? (y0 + y1) / 2 : 0;
        edge.forEach(function (e, k) {
          var x = e[0] * U[0] + e[1] * V[0], y = e[0] * U[1] + e[1] * V[1];
          var size = Math.max((Math.max(x1, x + R) - Math.min(x0, x + L)) / ratio, Math.max(y1, y + B) - Math.min(y0, y + T));
          var s = Math.round(size * 1e4) * 1e3 + Math.hypot((x - cx) / ratio, y - cy); if (s < low - 1e-6) { low = s; best = k; }
        });
        var e = edge.splice(best, 1)[0], x = e[0] * U[0] + e[1] * V[0], y = e[0] * U[1] + e[1] * V[1];
        x0 = Math.min(x0, x + L); x1 = Math.max(x1, x + R); y0 = Math.min(y0, y + T); y1 = Math.max(y1, y + B);
        place[e[0] + "," + e[1]] = n; boxes.push([(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0]);
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var i = e[0] + d[0], j = e[1] + d[1], k = i + "," + j; if (!seen[k]) { seen[k] = 1; edge.push([i, j]); } });
      }
    }
    /* Where the camera wants to be for v people. v can be 2.4: the camera moves with the thumb, not with the number. */
    function aim(v) {
      var i = clamp(Math.floor(v), 1, MOST), f = v - i, a = boxes[i - 1], b = boxes[Math.min(i, MOST - 1)];
      var z = function (q) { return Math.log(Math.min(area.w * .94 / q[2], area.h / q[3], 1000)); };
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z(a) + (z(b) - z(a)) * f];
    }
    function draw() {
      var s = Math.exp(cam[2].at), px = s * D, a = pick(dark, px), b = pick(lit, px), X = (area.x - cam[0].at * s) * D, Y = (area.y - cam[1].at * s) * D;
      var half = area.h / 2 / s, wide = W / 2 / s + .5, mid = Math.round((cam[1].at - cam[0].at * K) / M), rows = Math.ceil((half + wide * K + 1) / -M);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.fillStyle = "#070B10"; g.fillRect(0, 0, canvas.width, canvas.height); g.globalCompositeOperation = "lighter";
      for (var j = mid - rows; j <= mid + rows; j++) {
        for (var i = Math.ceil((cam[0].at - wide - j * V[0]) / U[0]), end = (cam[0].at + wide - j * V[0]) / U[0]; i <= end; i++) {
          var x = i * U[0] + j * V[0], y = i * U[1] + j * V[1], out = Math.max(cam[1].at - half - y - T, y + B - cam[1].at - half) / (B - T); if (out > .8) continue;
          var n = place[i + "," + j], k = n === undefined ? 0 : glow[n], d = DIM * (1 - k) * clamp(1 - out / .8, 0, 1), sx = X + (x - .5) * px, sy = Y + (y - .5) * px;
          if (d > .01) { g.globalAlpha = d; g.drawImage(a, sx, sy, px, px); }
          if (k > .01) { g.globalAlpha = k; g.drawImage(b, sx, sy, px, px); }
        }
      }
    }
    function step(now) {
      var dt = clamp((now - last) / 1000, .001, .034), goal = Math.round(want), far = goal - on, busy = false; last = now;
      /* The lights come on one after the other, faster when there are many to go. */
      if (far) { var d = (far > 0 ? Math.max(16, far * 4.5) : Math.min(-60, far * 12)) * dt; on = Math.abs(d) >= Math.abs(far) ? goal : on + d; busy = true; }
      for (var n = 0; n < MOST; n++) { var to = n < on ? 1 : 0, k = glow[n]; if (k !== to) { k += (to - k) * (1 - Math.exp(-dt / (to ? .16 : .07))); glow[n] = Math.abs(k - to) < .008 ? to : k; busy = true; } }
      var t = aim(want); cam.forEach(function (c, i) { c.v += ((t[i] - c.at) * 170 - c.v * 26) * dt; c.at += c.v * dt; if (Math.abs(t[i] - c.at) + Math.abs(c.v) * .05 > 4e-4) busy = true; });
      draw(); tick = busy ? requestAnimationFrame(step) : 0;
    }
    function there() { cam = aim(want).map(function (v) { return { at: v, v: 0 }; }); }
    function wake() {
      if (!lit || !W) return;
      if (calm.matches) { on = Math.round(want); for (var n = 0; n < MOST; n++) glow[n] = n < on ? 1 : 0; there(); draw(); return; }
      if (!tick) { last = performance.now() - 16; tick = requestAnimationFrame(step); }
    }
    function size() {
      var r = canvas.getBoundingClientRect(), q = room.getBoundingClientRect(); if (r.width < 9 || q.height < 9) return;   // a window on its way to another size
      W = r.width; H = r.height; D = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(W * D); canvas.height = Math.round(H * D);
      area = { x: W / 2, y: q.top - r.top + q.height / 2, w: W, h: q.height }; plan(W * .94 / q.height); if (!cam) there(); draw(); wake();
    }
    function get(name) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = $('link[data-pic="' + name + '"]').href; }); }
    Promise.all([get("one-lit"), get("one-dark")]).then(function (pics) {
      function make() { lit = shrink(pics[0]); dark = shrink(pics[1]); }
      make(); var eye = new ResizeObserver(size); eye.observe(canvas); eye.observe(room);
      canvas.addEventListener("contextrestored", function () { make(); wake(); });   // a phone short of memory throws its pictures away
    }, function () { /* the number works without its picture */ });
    return function (v) { want = v; wake(); };
  })();

  /* ---- the number. The slider runs by proportion, so one, two and three are as easy to hit as a hundred. */
  var slider = $("#n"), num = $("[data-n]"), word = $("[data-word]"), told = $("[data-say]"), n = 0, TOP = Math.log(MOST), talk = 0;
  function people(k) { return k >= MOST ? [MOST, es ? "o más" : "or more"] : [k, k === 1 ? (es ? "persona" : "person") : (es ? "personas" : "people")]; }
  function set(v, exact) {
    v = clamp(v, 1, MOST); if (exact) { v = Math.round(v); slider.value = Math.log(v) / TOP * 1000; }
    slider.style.setProperty("--p", slider.value / 1000); field(v); if (Math.round(v) === n) return;
    n = Math.round(v); var s = people(n); num.textContent = s[0]; word.textContent = s[1]; slider.setAttribute("aria-valuetext", s.join(" "));
    less.setAttribute("aria-disabled", n === 1); more.setAttribute("aria-disabled", n === MOST); tell();
  }
  function slide() { set(Math.exp(slider.value / 1000 * TOP)); }
  function rest() { set(n, true); save(); }
  slider.addEventListener("input", slide); slider.addEventListener("change", rest);
  slider.addEventListener("keydown", function (e) {
    var by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -MOST, End: MOST }[e.key]; if (by) { e.preventDefault(); set(n + by, true); save(); }
  });
  var less = $('[data-by="-1"]'), more = $('[data-by="1"]');
  [less, more].forEach(function (b) { b.addEventListener("click", function () { set(n + +b.dataset.by, true); save(); clearTimeout(talk); talk = setTimeout(function () { told.textContent = people(n).join(" "); }, 500); }); });

  /* The picture is a control too: drag across it. */
  var room = $(".many__room"), held = null;
  room.addEventListener("pointerdown", function (e) { if (!e.button) held = { x: e.clientX, at: slider.value / 1000 }; });
  room.addEventListener("pointermove", function (e) {
    if (!held) return; var dx = e.clientX - held.x; if (!held.on) { if (Math.abs(dx) < 6) return; held.on = true; room.setPointerCapture(e.pointerId); }
    slider.value = clamp(held.at + dx / Math.min(room.clientWidth, 720), 0, 1) * 1000; slide();
  });
  ["pointerup", "pointercancel"].forEach(function (k) { room.addEventListener(k, function () { if (held && held.on) rest(); held = null; }); });

  /* ---- the answers */
  var form = $(".ask"), line = $(".sum__line"), date = $(".date");
  function on(name) { return $$('[name="' + name + '"]:checked', form); }
  function values(name) { return on(name).map(function (i) { return i.value; }); }
  function words(name) { return on(name).map(function (i) { return i.nextElementSibling.textContent; }); }
  function typed(name) { return form.elements[name].value.trim().replace(/\s+/g, " "); }
  function low(s) { return /^\S\p{Ll}/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }   // but HR stays HR
  function list(a) { var z = a[a.length - 1]; return a.length < 2 ? z || "" : a.slice(0, -1).join(", ") + (es ? (/^h?i(?!e)/i.test(z) ? " e " : " y ") : " and ") + z; }
  function plural(job) { return es || /service$/.test(job) ? job : /person$/.test(job) ? job.replace(/person$/, "people") : job + "s"; }
  function day(d, named) { var s = new Intl.DateTimeFormat(es ? "es-MX" : "en-US", { weekday: named ? "long" : undefined, month: "long", day: "numeric" }).format(d); return es ? s.replace(",", "") : s; }
  function ahead(days) { var d = new Date(); d.setDate(d.getDate() + days); return d; }
  function first() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 1); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function picked() { return date.value ? new Date(date.value + "T12:00") : null; }

  /* The request in one line, and the question that changes with the number. */
  function tell() {
    var jobs = words("job").map(n > 1 ? plural : String).concat(typed("other") || []), start = values("start")[0], b = document.createElement("b");
    b.textContent = people(n).join(" ") + (n === MOST ? (es ? " personas" : " people") : "");
    line.textContent = "";
    line.append(b, [
      jobs[0] && jobs[0] + (jobs.length > 1 ? " +" + (jobs.length - 1) : ""), on("how")[0].dataset.short || words("how")[0], typed("city"), start === "date" ? picked() && day(picked()) : low(words("start")[0])
    ].filter(Boolean).map(function (x) { return "\u00a0· " + x; }).join(""));
    if (values("shift").join() !== "day") { b = document.createElement("span"); b.textContent = values("shift").length ? "\u00a0· " + list(words("shift").map(low)) : ""; line.append(b); }   // left out on phones
    $$("[data-one]").forEach(function (e) { e.textContent = n === 1 ? e.dataset.one : e.dataset.many; });
  }

  /* ---- the letter. What is missing is marked, and the mark leads back to its field. */
  var COUNT = (es ? " una dos tres cuatro cinco seis siete ocho nueve diez" : " one two three four five six seven eight nine ten").split(" ");
  function gap(field, text) { return typed(field) || "\u0001" + field + "|[" + text + "]\u0002"; }
  function letter() {
    var jobs = words("job").concat(typed("other") || []).map(low).map(function (j) { return es ? j : j.replace(/customer service$/, "$& representative"); }), city = typed("city"), one = n === 1, count = n === MOST ? people(n).join(" ") : COUNT[n] || n;
    var start = values("start")[0], shifts = values("shift").filter(function (s) { return s !== "weekend"; }), weekend = values("shift").length > shifts.length, checks = values("check"), mail = /@/.test(typed("reach")), what;
    if (es) {
      what = "Necesitamos " + count + (one ? " persona" : " personas") + (jobs.length === 1 ? (one ? " para el puesto de " : " para puestos de ") + jobs[0] : "") + (city && " en " + city);
      if (shifts.length) what += (shifts.length > 1 ? ", en los turnos " : ", en el turno ") + list(shifts.map(function (s) { return { day: "de día", evening: "de la tarde", night: "de noche" }[s]; }));
      if (weekend) what += (shifts.length ? " y" : ",") + " los fines de semana";
      what += { tomorrow: ", a partir de mañana, " + day(ahead(1), 1), week: ", a partir de esta semana", month: ", a partir de " + day(first()).replace(/^.* /, ""), date: picked() ? ", a partir del " + day(picked(), 1) : "" }[start] + ".";
      if (jobs.length > 1) what += (one ? " El puesto combina " : " Los puestos son ") + list(jobs) + ".";
      if (!jobs.length) what += " El puesto es " + gap("other", "nombre del puesto") + ".";
      return ["Hola, CitiStaff:", what, {
        contract: "Sería trabajo por temporada o proyecto.",
        tohire: "Queremos que " + (one ? "empiece de forma temporal, y quizá después le" : "empiecen de forma temporal, y quizá después les") + " ofrezcamos un puesto de planta.",
        direct: "Queremos " + (one ? "contratar a esta persona" : "contratarlas") + " directamente, de planta, desde el primer día."
      }[values("how")[0]] + " " + (checks.length ? "Por favor, hagan " + list(checks.map(function (k) { return { background: "la verificación de antecedentes", skill: "la revisión de referencias", drug: "la prueba de drogas" }[k]; })) + "." : "No necesitamos antecedentes, referencias ni prueba de drogas."),
      (mail ? "Me pueden escribir a " : "Me pueden llamar al ") + gap("reach", "tu teléfono") + ".",
      "Gracias,\n" + gap("name", "tu nombre") + "\n" + gap("company", "tu empresa")];
    }
    var job = jobs.length === 1 && !typed("other") && jobs[0];
    what = "We need " + (job && one ? (/^([aeio]|HR )/.test(job) ? "an " : "a ") + job : count + " " + (job ? plural(job) : one ? "person" : "people")) + (city && " in " + city);
    if (shifts.length) what += " for the " + list(shifts) + (shifts.length > 1 ? " shifts" : " shift");
    if (weekend) what += shifts.length ? " and weekends" : " for weekends";
    what += { tomorrow: ", starting tomorrow, " + day(ahead(1), 1), week: ", starting this week", month: ", starting in " + day(first()).replace(/ .*/, ""), date: picked() ? ", starting " + day(picked(), 1) : "" }[start] + ".";
    if (!job) what += jobs.length < 2 ? " The job: " + (jobs[0] || gap("other", "job title")) + "." : one ? " The job is " + list(jobs.map(function (j) { return "part " + j; })) + "." : " The jobs are " + list(jobs) + ".";
    return ["Hello CitiStaff,", what, {
      contract: "This would be seasonal or project work.",
      tohire: "We’d like to start " + (one ? "this person as a temporary and may offer them a full-time job" : "them as temporaries and may offer them full-time jobs") + " afterward.",
      direct: "We want to hire " + (one ? "this person ourselves from the first day, as a direct hire." : "them ourselves from the first day, as direct hires.")
    }[values("how")[0]] + " " + (checks.length ? "Please run " + list(checks.map(function (k) { return { background: "a background check", skill: "a reference check", drug: "a drug test" }[k]; })) + "." : "We don’t need a background check, a reference check or a drug test."),
    (mail ? "You can write to me at " : "You can call me at ") + gap("reach", "your phone number") + ".",
    "Thank you,\n" + gap("name", "your name") + "\n" + gap("company", "your company")];
  }

  /* ---- somebody who does the job you just chose. The photo loads when it is asked for. */
  var who = $(".q__who"), photos = { warehouse: who.firstElementChild }, shown = "warehouse", folder = who.firstElementChild.src.replace(/[^/]+$/, "");
  function show(job) {
    var name = job && job.dataset.who, im = photos[name]; if (!name || name === shown) return; shown = name;
    if (!im) { im = photos[name] = new Image(1200, 1200); im.alt = ""; im.src = folder + name + ".webp"; who.append(im); }
    im.decode().catch(function () {}).then(function () { if (shown === name) $$("img", who).forEach(function (x) { x.classList.toggle("is-on", x === im); }); });
  }

  /* ---- what follows from an answer */
  function follow() {
    var own = form.elements.other, jobs = on("job").length, full = jobs + !!own.value.trim() > 2;
    form.elements.job.forEach(function (i) { i.disabled = full && !i.checked; }); own.disabled = full && !own.value;
    $(".how").style.setProperty("--at", ["contract", "tohire", "direct"].indexOf(values("how")[0]));
    var dated = values("start")[0] === "date"; if (dated && date.hidden && !date.value) date.value = iso(first()); date.hidden = !dated;
    tell();
  }
  form.addEventListener("change", function (e) { if (e.target.name === "job") show(e.target.checked ? e.target : on("job").pop()); follow(); keep(); });
  form.addEventListener("input", function (e) { if (e.target.type === "text") follow(); });
  form.elements.reach.addEventListener("change", function () { var d = this.value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); if (d.length === 10 && !/@/.test(this.value)) this.value = "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6); });

  /* The answers go into the address, so that the other language and a shared link have them. Company, name and phone never do. */
  var LISTS = ["job", "how", "start", "shift", "check"], FREE = ["other", "city", "date"], usual, later;
  function state() { var s = { people: "" + n }; LISTS.forEach(function (k) { s[k] = values(k).join(); }); FREE.forEach(function (k) { s[k] = form.elements[k].hidden ? "" : typed(k); }); return s; }
  function keep() {
    var s = state(), q = new URLSearchParams(); clearTimeout(later); Object.keys(s).forEach(function (k) { if (s[k] !== usual[k]) q.set(k, s[k]); });
    q = q.toString(); history.replaceState(history.state, "", location.pathname + (q && "?" + q) + location.hash);
  }
  function save() { clearTimeout(later); later = setTimeout(keep, 250); }   // a key held down asks many times a second
  (function () {
    var q = new URLSearchParams(location.search); set(1, true); follow(); usual = state(); date.min = iso(ahead(0));
    LISTS.forEach(function (k) {
      if (!q.has(k)) return; var want = q.get(k).split(",").slice(0, k === "job" ? 3 : 9), all = [].slice.call(form.elements[k]), hit = all.filter(function (i) { return want.indexOf(i.value) > -1; });
      if (hit.length || (!q.get(k) && all[0].type === "checkbox")) all.forEach(function (i) { i.checked = hit.indexOf(i) > -1; });
    });
    FREE.forEach(function (k) { if (q.has(k)) form.elements[k].value = q.get(k); });
    if (+q.get("people")) set(+q.get("people"), true); show(on("job")[0]); follow();
  })();

  /* ---- the letter on its sheet. Escape, the close button and the phone's Back button all close it, and focus goes back. */
  var sheet = $(".letter"), page = $(".letter__t"), copy = $("[data-copy]"), copied = $("[data-copied]"), mail = $('.letter__foot [href^="mailto"]'), label = copy.textContent, pushed = false, from = null;
  function plain() { return letter().join("\n\n").replace(/\u0001\w+\||\u0002/g, ""); }
  form.addEventListener("submit", function (e) {
    e.preventDefault(); from = document.activeElement; page.textContent = "";
    letter().forEach(function (text) {
      var p = document.createElement("p");
      text.split(/\u0001([^\u0002]*)\u0002/).forEach(function (x, i) { if (i % 2 === 0) return p.append(x); var b = document.createElement("button"), s = x.split("|"); b.type = "button"; b.dataset.go = s[0]; b.textContent = s[1]; p.append(b); });
      page.append(p);
    });
    mail.href = mail.href.split("?")[0] + "?subject=" + encodeURIComponent(es ? "Solicitud de personal" : "Staffing request") + "&body=" + encodeURIComponent(plain().replace(/\n/g, "\r\n"));
    copy.textContent = label; copied.textContent = ""; sheet.showModal(); sheet.scrollTop = 0; $("#letter-h").focus();
    document.documentElement.style.overflow = "hidden"; history.pushState({ letter: 1 }, ""); pushed = true;
  });
  /* The browser puts the page back where it was on the way back, so focus has to wait for that. */
  function leave() { requestAnimationFrame(function () { if (from) from.focus({ preventScroll: from.type === "submit" }); from = null; }); }
  sheet.addEventListener("close", function () { document.documentElement.style.overflow = ""; if (pushed) { pushed = false; history.back(); } else leave(); });
  addEventListener("popstate", function () { if (sheet.open) { pushed = false; sheet.close(); } else leave(); });
  sheet.addEventListener("click", function (e) {
    var go = e.target.dataset.go; if (go) from = form.elements[go];
    if (go || e.target === sheet || e.target.closest("[data-close]")) sheet.close();
  });
  copy.addEventListener("click", function () {
    var text = plain(), done = function () { copy.textContent = copied.textContent = copy.dataset.done; };
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(done, function () { getSelection().selectAllChildren(page); if (document.execCommand("copy")) done(); });
  });

  /* The way down to the questions, without a jump. */
  $('.many a[href="#request"]').addEventListener("click", function (e) { e.preventDefault(); form.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" }); form.focus({ preventScroll: true }); });
})();
