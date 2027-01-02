/* The page: one picture from above that the scroll moves through (foam.js draws it), the visitor's own car, and the booking.
   Every fact comes from the core, every price from its quote. */
(function () {
  "use strict";

  const $ = function (q, from) { return (from || document).querySelector(q); };
  const $$ = function (q, from) { return Array.from((from || document).querySelectorAll(q)); };
  const core = window.Core.init(window.SHOP), Kit = window.CoreKit, site = core.shop.site;
  const clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); }, mix = function (a, b, t) { return a + (b - a) * t; };
  const ease = function (t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
  const calm = function () { return Kit.still(); };

  /* ---------- the visitor's car, and what a wash costs for it ---------- */

  const kept = core.recall("car") || {};
  const car = { size: kept.size || "coupe", paint: kept.paint || "oxblood", known: !!kept.size };
  let wash = "outside", next = null;
  const sizes = function () { return core.shop.variants[0].choices; };
  const sizeName = function (id) { const one = sizes().find(function (s) { return s.id === id; }); return one.id === "suv" ? "SUV" : one.name.toLowerCase(); };
  const paint = function () { return site.paints.find(function (p) { return p.id === car.paint; }) || site.paints[0]; };
  const service = function (id) { return core.shop.services.find(function (one) { return one.id === id; }); };
  const lines = function (id) { return [{ id: id || wash, qty: 1, options: [], variants: { size: car.size } }]; };
  const quote = function (id) { return core.local.quote({ kind: "booking", lines: lines(id) }); };
  const a = function (word) { return (/^[AEIOU]|^SUV/i.test(word) ? "an " : "a ") + word; };
  function long(minutes) {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return [h ? h + (h === 1 ? " hour" : " hours") : "", m ? m + " minutes" : ""].filter(Boolean).join(" ");
  }

  function paintCar() {
    document.documentElement.style.setProperty("--paint", paint().css);
    $$("[name=size]").forEach(function (one) { one.checked = one.value === car.size; });
    $$("[name=paint]").forEach(function (one) { one.checked = one.value === car.paint; });
    $$("[name=wash]").forEach(function (one) { one.checked = one.value === wash; });
    core.shop.services.forEach(function (one) {
      const q = quote(one.id);
      $$('[data-price="' + one.id + '"]').forEach(function (e) { e.textContent = core.money(q.totalCents); });
      $$('[data-long="' + one.id + '"]').forEach(function (e) { e.textContent = long(q.minutes); });
    });
    const cheap = core.shop.services.map(function (one) { return quote(one.id).totalCents; });
    $$("[data-from]").forEach(function (e) { e.textContent = core.money(Math.min.apply(null, core.shop.services.map(function (one) { return one.priceCents; }))); });
    $("#now").replaceChildren(paint().name + " " + sizeName(car.size) + ". ", "Outside ", bold(cheap[0]), ", inside and out ", bold(cheap[1]), ", the coat ", bold(cheap[2]), ".");
    $("#car-words").textContent = "Prices are for " + a(sizeName(car.size)) + ".";
    $("#plan-car use").setAttribute("href", "#car-" + car.size);
    if (foam) foam.paint(paint().mix);
  }
  function bold(cents) { const b = document.createElement("b"); b.textContent = core.money(cents); return b; }

  $("#yours").addEventListener("change", function (event) {
    const was = car.size;
    car[event.target.name] = event.target.value; car.known = true;
    core.remember("car", { size: car.size, paint: car.paint });
    paintCar();
    if (car.size !== was) book.fresh();
  });
  $("#washes").addEventListener("change", function (event) { pickWash(event.target.value); });
  function pickWash(id) { if (id === wash) return; wash = id; paintCar(); book.fresh(); }
  $$("[data-book]").forEach(function (link) { link.addEventListener("click", function () { pickWash(link.dataset.book); }); });

  /* The words of a step stick to the screen, so a link to them goes to where the step stands still. */
  function goStep(name) {
    const i = steps.findIndex(function (one) { return one.dataset.step === name; });
    window.scrollTo({ top: (frame.at[i][0] + frame.at[i][1]) / 2, behavior: calm() ? "auto" : "smooth" });
  }
  $("#other-car").addEventListener("click", function (event) { event.preventDefault(); goStep("yours"); $("[name=size]:checked").focus({ preventScroll: true }); });

  /* ---------- booking ---------- */

  const book = Kit.book($("#when"), {
    core: core, lines: function () { return lines(); }, level: 2,
    recap: function () { const q = quote(); return [service(wash).name, paint().name + " " + sizeName(car.size), core.money(q.totalCents)]; },
    ask: function () { return [{ id: "car", type: "text", label: "Make and model", required: true }]; },
    extra: function (args, typed) {
      const words = String(typed.car || "").trim().split(/\s+/);
      args.vehicle = { make: words[0], color: paint().name, size: car.size };
      if (words.length > 1) args.vehicle.model = words.slice(1).join(" ");
      delete args.answers;
      return args;
    },
    words: { who: "Whose car is it?", done: "See you then", go_card: "Continue to the card", mail_demo: "On the live site we email you the details. In this demo, here is the page that email links to:" },
    calendar: { title: "Car wash at Cumulus", note: "Stop at the white line and leave the key in the car." },
    on: function (what) { if (what === "done" && foam) foam.rinse(1.9); }
  });

  /* ---------- the next opening ---------- */

  async function lookNext() {
    const got = await core.next({ lines: lines("outside"), count: 1, scan: 30 });
    const says = $("#next"), take = $("#take");
    if (!got.ok || !got.slots.length) { says.textContent = core.open().label || "Open Tuesday to Sunday."; return; }
    next = got.slots[0];
    const at = core.time.label(next.start, "time"), today = core.time.today(), date = core.time.parts(next.start).date;
    const day = date === today ? "today" : date === core.time.addDays(today, 1) ? "tomorrow" : core.time.label(next.start, "day").split(",")[0];
    says.textContent = "Next opening " + day + " at " + at + ".";
    take.firstElementChild.textContent = "Book " + (day === "today" ? at.replace(/\s.*/, "") + " today" : day + " " + at.replace(/\s.*/, ""));
    say(at.replace(/\s.*/, ""));
  }
  $("#take").addEventListener("click", function () { if (next) { wash = "outside"; paintCar(); book.show(next); } });

  /* ---------- the picture from above ---------- */

  const stage = $("#stage"), scene = $(".scene"), canvas = $("#foam"), steps = $$(".step");
  const wide = window.matchMedia("(min-width: 40em) and (min-aspect-ratio: 5/4)");
  const NOSE = -2.25, TAIL = 2.23;
  let foam = null, frame = { W: 0, H: 0, wide: false, at: [] }, now = null, want = null, clean = true, touched = false, lamp = 0, here = 0, met = false, away = false;

  /* One look for each step: the point of the car, where on the screen it lies, and how close we are (pixels to a metre). */
  function looks(W, H, banks) {
    return steps.map(function (step, i) {
      const edge = banks[i], name = step.dataset.step;
      if (frame.wide) {
        const mid = (edge + W) / 2, room = W - edge;
        if (name === "open") { const s = Math.max(H / 2.72, room / 2.9); return { p: [0, NOSE], a: [W - Math.max(70, W * .085), H / 2 + 14], s: s, b: edge }; }
        if (name === "yours") return { p: [0, 0], a: [mid, H / 2 + 14], s: Math.min((room - 40) / 4.75, H / 2.6), b: edge };
        if (name === "outside") return { p: [.30, -1.32], a: [mid, H / 2], s: H / 1.75, b: edge };
        if (name === "inside-out") return { p: [0, .02], a: [mid, H / 2], s: Math.min(H / 1.62, room / 2.5), b: edge };
        return { p: [-.46, -1.42], a: [mid, H / 2], s: H / 1.02, b: edge };
      }
      const top = 52, mid = (top + edge) / 2, room = edge - top;
      if (name === "open") return { p: [0, NOSE], a: [W / 2, top + 6], s: Math.min(W / 2.26, 300), b: edge };
      if (name === "yours") return { p: [0, 0], a: [W / 2, mid + 6], s: Math.min(W / 2.5, (room + 14) / 4.65), b: edge };
      if (name === "outside") return { p: [.24, -1.34], a: [W / 2, mid], s: W / 1.42, b: edge };
      if (name === "inside-out") return { p: [0, .02], a: [W / 2, mid], s: Math.max(W / 1.9, room / 2.3), b: edge };
      return { p: [-.48, -1.42], a: [W / 2, mid], s: W / .92, b: edge };
    });
  }

  function measure() {
    const W = scene.clientWidth, H = window.innerHeight, top = stage.getBoundingClientRect().top + window.scrollY;
    frame.W = W; frame.H = H; frame.wide = wide.matches;
    const words = steps.map(function (step) { return $(".words", step); });
    stage.classList.toggle("is-tall", words.some(function (one) { return one.offsetHeight > H * (frame.wide ? 1.02 : .74); }));
    const banks = words.map(function (one) { return frame.wide ? clamp(W * .45, one.offsetWidth + 50, W * .6) : Math.max(150, H - one.offsetHeight - 44); });
    frame.at = steps.map(function (step, i) {
      const t = step.offsetTop + top, h = step.offsetHeight, w = words[i].offsetHeight;
      return frame.wide ? [t, t + h - w] : [t + w - H, t + h - H];
    });
    frame.at[0][0] = -1e6;
    frame.at.forEach(function (one) { one[1] = Math.max(one[0], one[1]); });
    frame.looks = looks(W, H, banks);
    scroll(true);
  }

  function scroll(jump) {
    if (!frame.looks) return;
    const y = window.scrollY, at = frame.at;
    let i = 0;
    while (i < at.length - 1 && y > at[i][1]) i += 1;
    const from = Math.max(0, i - (y < at[i][0] ? 1 : 0)), t = from === i ? 0 : ease((y - at[from][1]) / Math.max(1, at[i][0] - at[from][1]));
    const A = frame.looks[from], B = frame.looks[i];
    want = { p: [mix(A.p[0], B.p[0], t), mix(A.p[1], B.p[1], t)], a: [mix(A.a[0], B.a[0], t), mix(A.a[1], B.a[1], t)], s: Math.exp(mix(Math.log(A.s), Math.log(B.s), t)), b: mix(A.b, B.b, t) };
    if (jump || !now || calm()) now = want;
    here = from + t;
    steps.forEach(function (step, n) {
      const seen = Math.min(n ? clamp(1 - (at[n][0] - y) / 130, 0, 1) : 1, n < at.length - 1 ? clamp(1 - (y - at[n][1]) / 110, 0, 1) : 1);
      step.style.setProperty("--here", seen.toFixed(3));
    });
    if (!foam) { scene.style.setProperty("--bank", (frame.wide ? want.b : want.b - 24) + "px"); return; }
    if (here > .3) { away = true; if (!clean) { clean = true; foam.rinse(1.5); } }
    if (away && here < .06 && y < 40) { away = false; if (clean) { touched = false; foamUp(); } }
    foam.open(steps[Math.round(here)].dataset.step === "inside-out" && Math.abs(here - Math.round(here)) < .22 ? 1 : 0);
    foam.light(lamp + clamp(y / Math.max(1, stage.offsetHeight), 0, 1) * 1.5 - .1);
    foam.wake();
  }

  function camera(dt) {
    if (!want) return false;
    const k = calm() ? 1 : 1 - Math.exp(-dt * 11), go = function (x, y) { return Math.abs(y - x) < .0004 * (1 + Math.abs(y)) ? y : mix(x, y, k); };
    now = { p: [go(now.p[0], want.p[0]), go(now.p[1], want.p[1])], a: [go(now.a[0], want.a[0]), go(now.a[1], want.a[1])], s: go(now.s, want.s), b: go(now.b, want.b) };
    place();
    return now.s !== want.s || now.p[1] !== want.p[1] || now.b !== want.b || now.a[1] !== want.a[1];
  }
  function place() {
    const turn = frame.wide ? Math.PI / 2 : 0, c = Math.cos(turn), s = Math.sin(turn), H = canvas.clientHeight;
    const dx = (now.a[0] - frame.W / 2) / now.s, dy = (now.a[1] - H / 2) / now.s;
    foam.view({ x: now.p[0] - (dx * c + dy * s), y: now.p[1] - (-dx * s + dy * c), s: now.s, turn: turn });
    if (frame.wide) foam.edge(-1, 0, frame.W / 2 - now.b, 1); else foam.edge(0, 1, now.b - H / 2, 1);
  }

  /* ---------- a finger in the foam ---------- */

  const arc = function (x, y, rx, ry, from, to, n) { const out = []; for (let i = 0; i <= (n || 14); i += 1) { const t = (from + (to - from) * i / (n || 14)) * Math.PI / 180; out.push([x + rx * Math.cos(t), y + ry * Math.sin(t)]); } return out; };
  const DIGITS = {
    0: [.58, [arc(.29, .5, .25, .46, -90, 270, 24)]], 1: [.34, [[[.03, .22], [.22, .05], [.22, .96]]]],
    2: [.58, [arc(.29, .28, .23, .24, -165, 35).concat([[.40, .52], [.05, .95], [.55, .95]])]],
    3: [.56, [arc(.27, .26, .21, .22, -150, 90).concat(arc(.27, .71, .24, .25, -90, 145))]],
    4: [.60, [[[.40, .04], [.04, .66], [.57, .66]], [[.42, .42], [.42, .96]]]],
    5: [.58, [[[.49, .05], [.14, .05], [.10, .46]].concat(arc(.28, .67, .24, .28, -125, 140, 18))]],
    6: [.58, [[[.42, .04], [.18, .34], [.07, .58]].concat(arc(.29, .69, .23, .26, 200, -160, 24))]],
    7: [.54, [[[.04, .05], [.50, .05], [.20, .96]]]],
    8: [.58, [arc(.29, .26, .19, .21, 90, 450, 20).concat(arc(.29, .71, .24, .25, -90, 270, 22))]],
    9: [.58, [arc(.29, .30, .23, .25, 20, 380, 24).concat([[.50, .46], [.40, .70], [.20, .96]])]],
    ":": [.26, [[[.11, .34], [.115, .34]], [[.11, .74], [.115, .74]]]]
  };
  let writing = 0;
  /* written with one finger, on the car itself: it stays where it is when the page moves */
  function write(text) {
    if (!foam || touched || clean || window.scrollY > 30) return;
    const gap = .15, all = text.split("").map(function (one) { return DIGITS[one]; }).filter(Boolean);
    const width = all.reduce(function (sum, one) { return sum + one[0] + gap; }, -gap), look = frame.looks[0];
    /* between the bank and the clean nose */
    const edge = .62 * look.s, far = frame.wide ? look.a[0] - edge : look.a[1] + edge;
    const tall = frame.wide ? Math.min((far - look.b) * .74 / width, frame.H * .24) : Math.min(frame.W * .62 / width, (look.b - far) * .44);
    let x = (frame.wide ? (far + look.b) / 2 - 14 : frame.W / 2) - width * tall / 2; const y = (frame.wide ? frame.H / 2 + 14 : mix(far, look.b, .50)) - tall / 2;
    const path = [];
    now = want; place();
    all.forEach(function (one) {
      one[1].forEach(function (line) { line.forEach(function (p, i) { const at = foam.place(x + p[0] * tall, y + p[1] * tall); if (i) path.push([line.last[0], line.last[1], at[0], at[1]]); line.last = at; }); });
      x += (one[0] + gap) * tall;
    });
    const r = clamp(tall * .085, 7.5, 19) / look.s, mine = writing += 1, began = window.performance.now(), lasts = calm() ? 1 : 400 * all.length;
    let n = 0;
    (function draw() {
      if (mine !== writing || touched || clean) return;
      const end = Math.min(path.length, Math.ceil(path.length * (window.performance.now() - began) / lasts));
      for (; n < end; n += 1) foam.mark(path[n][0], path[n][1], path[n][2], path[n][3], r);
      if (n < path.length) window.requestAnimationFrame(draw);
    })();
  }
  let said = "";
  function say(text) { if (text) said = text; if (said && met) write(said); }
  /* The car first, clean. Then the cloud rolls over it, and somebody writes the next free time in it. */
  function greet() {
    if (window.scrollY > 30) { met = true; return; }
    window.setTimeout(function () { if (here < .05 && !touched) foamUp(); else met = true; }, calm() ? 0 : 800);
  }
  function foamUp() { clean = false; paintRinse(); return foam.cover().then(function () { met = true; say(); }); }

  let last = null;
  function wipe(event) {
    const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    if (event.pointerType === "mouse") { lamp = (x / box.width - .5) * .7; foam.light(lamp + clamp(window.scrollY / stage.offsetHeight, 0, 1) * 1.5 - .1); }
    const isDown = event.pointerType === "mouse" || event.buttons > 0;
    if (isDown && last && Math.hypot(x - last[0], y - last[1]) < 260) { foam.stroke(last[0], last[1], x, y, event.pointerType === "mouse" ? 40 : 31); if (!touched && here < .05) { touched = true; paintRinse(); } }
    last = isDown ? [x, y] : null;
  }
  function paintRinse() { $("#rinse").textContent = clean ? "Put the foam on" : "Rinse it off"; $("#hint").textContent = clean ? "Clean." : touched ? "Keep going, or" : "Go on, wipe the foam."; }
  $("#rinse").addEventListener("click", function () {
    touched = true;
    if (clean) { foamUp(); } else { clean = true; foam.rinse(1.9); paintRinse(); }
  });

  function startFoam() {
    if (!window.Foam) return;
    const img = "img/";
    foam = window.Foam(canvas, { most: 1.7e6, clean: true, pictures: { base: img + "base.webp", tint: img + "tint.webp", foam: img + "foam.webp", glide: img + "glide.webp", inside: img + "inside.webp" }, before: camera, sized: measure });
    if (!foam) { $(".hint").hidden = true; return; }
    foam.paint(paint().mix, true); foam.light(-.1, true);
    measure();
    foam.start.then(function () {
      foam.ready = true; stage.classList.add("is-live"); paintRinse(); greet();
    }, function () { foam = null; $(".hint").hidden = true; });
    canvas.addEventListener("pointermove", wipe);
    canvas.addEventListener("pointerdown", function (event) { last = null; wipe(event); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (name) { canvas.addEventListener(name, function () { last = null; }); });
  }

  /* ---------- hours ---------- */

  const dow = core.time.parts(core.time.now()).dow, row = $('[data-dow="' + (dow === 1 ? 1 : dow === 0 ? 0 : 2) + '"]');
  if (row) row.classList.add("is-today");

  startFoam();
  paintCar();
  measure();
  window.addEventListener("scroll", function () { scroll(); }, { passive: true });
  window.addEventListener("resize", measure);
  if (window.ResizeObserver) { const seen = new ResizeObserver(function () { window.requestAnimationFrame(measure); }); $$(".words").forEach(function (one) { seen.observe(one); }); }
  if (document.fonts) document.fonts.ready.then(measure);
  core.on("catalog", function () { paintCar(); book.fresh(); });
  core.ready().then(async function () {
    lookNext();
    const back = await book.resume(), again = core.recall("again");
    core.forget("again");
    if (!back && again && service(again.service)) { wash = again.service; paintCar(); }
    /* somebody who was told about one time gets that one, if it is still free */
    const got = !back && again && again.start ? await core.slots({ lines: lines(), date: core.time.parts(again.start).date }) : null;
    const slot = got && got.ok && got.slots.find(function (one) { return one.start === again.start; });
    if (!back) { book.show(); if (slot) book.show(slot); }
    if (back || again) { clean = touched = met = true; $("#book").scrollIntoView(); }
  });
})();
