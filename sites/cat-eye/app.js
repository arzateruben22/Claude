/* The front page. One plain object, `choice`, says what the set is (set.js has its shape). change() is the only way to alter it,
   and paint() draws everything from it: the price first, on the same frame, then the nails, then the openings. */
(function (root) {
  "use strict";

  const doc = document, $ = function (id) { return doc.getElementById(id); };
  const core = root.Core.init(root.SHOP), S = root.SetOf, N = root.Nails;
  const less = root.matchMedia("(prefers-reduced-motion: reduce)"), wide = root.matchMedia("(min-width: 60em)"), mouse = root.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const html = doc.documentElement, set = $("set"), stage = $("stage");
  const TONES = ["#efcdb4", "#dcab86", "#bd8460", "#7b4730", "#5a3222", "#3c2118"];
  const LENGTH = { own: 84, short: 128, medium: 172, long: 216 };

  let shop = core.shop;
  let choice = S.kept(shop) || S.first(shop);
  let hand = { kind: "pearls", both: true, side: "l" };           // what a tap does. Not part of the set
  let tone = 4, times = null;

  const make = function (tag, props, kids) {
    const e = doc.createElement(tag);
    Object.keys(props || {}).forEach(function (k) { if (k in e) e[k] = props[k]; else e.setAttribute(k, props[k]); });
    [].concat(kids || []).forEach(function (k) { if (k !== null && k !== undefined) e.append(k); });
    return e;
  };
  const say = function (id, words) { const e = $(id); if (e.textContent !== words) e.textContent = words; };
  const byId = function (list, id) { return list.find(function (one) { return one.id === id; }); };
  const money = function (cents) { return core.money(cents); };
  if (parseFloat(getComputedStyle(html).fontSize) > 22) html.classList.add("big");

  // ---------------------------------------------------------------- the price

  function quoteOf(c) { return core.local.quote({ kind: "booking", lines: S.linesOf(shop, c).lines }); }
  function difference(a, b) {                        // what one choice adds to another, in words. Never typed, always two quotes
    const x = quoteOf(a), y = quoteOf(b), cents = y.totalCents - x.totalCents, minutes = y.minutes - x.minutes;
    return [cents ? money(Math.abs(cents)) + (cents > 0 ? " more" : " less") : "", minutes ? S.time(Math.abs(minutes)) + (minutes > 0 ? " more" : " less") : ""].filter(Boolean).join(", ");
  }
  function artCents(quote) { return quote.lines.filter(function (l) { return l.id === "art"; }).reduce(function (sum, l) { return sum + l.totalCents; }, 0); }

  let speaking = 0;
  function change(patch, how) {
    Object.assign(choice, patch);
    if (!how || !how.keepLead) choice.lead = null;
    S.keep(choice);
    paint();
    root.clearTimeout(speaking);                     // spoken once it has rested, not at every step of a drag
    speaking = root.setTimeout(function () { say("spoken", $("answer").textContent + " " + S.sentence(shop, choice)); }, 500);
  }

  function paint() {
    const quote = quoteOf(choice), color = S.colorOf(shop, choice.color), fill = choice.today === "ours" && choice.fill, own = choice.length === "own";
    say("lead", choice.lead || (fill ? "This fill is" : "This set is"));
    say("price", money(quote.totalCents));
    say("time", S.time(quote.minutes));
    set.classList.toggle("wordy", !!choice.lead);
    set.classList.toggle("lasting", S.time(quote.minutes).length > 11);
    set.dataset.length = choice.length;
    set.dataset.finish = color.family;
    set.style.setProperty("--at", LENGTH[choice.length]);

    $("lengths").elements.length && Array.from($("lengths").elements).forEach(function (r) { r.checked = r.value === choice.length; });
    Array.from($("finishes").elements).forEach(function (r) { r.checked = r.value === color.family; });
    say("color", color.name);
    $("color").classList.toggle("long-name", color.name.length > 10);

    $("own").hidden = !own || fill;
    if (own) say("own-words", "Nails that split? Builder gel under it is " + difference(Object.assign({}, choice, { builder: false }), Object.assign({}, choice, { builder: true })) + ".");
    $("builder").checked = choice.builder;

    paintToday(fill);
    paintArt(quote);
    say("shape-word", byId(shapes(), choice.shape).name);
    $("shape").value = choice.shape;

    if (!times || times.first) paintHow(quote);
    drawRack(color);
    drawHand();
    askTimes();
  }

  // ---------------------------------------------------------------- what is on her nails today

  const SHORT = { extensions: "Extensions" };        // the word in the row. The list has the whole name
  function paintToday(fill) {
    const answer = byId(shop.today.answers, choice.today), nothing = Object.assign({}, choice, { today: "nothing", fill: false });
    say("today-word", SHORT[answer.id] || answer.name);
    $("today").value = choice.today;
    const adds = choice.today === "nothing" ? "" : difference(nothing, Object.assign({}, choice, { fill: false }));
    let note = "";
    if (choice.today === "gel") note = "It comes off first: " + adds + ".";
    else if (choice.today === "extensions") note = "They come off first: " + adds + ".";
    else if (fill) note = "New gel at the base, new color. " + money(byId(shop.services, "fill").priceCents) + " plus the finish and the art. A fill keeps the length you have.";
    else if (choice.today === "ours") note = "Ours comes off free, " + adds + ".";
    say("today-note", note);
    $("today-note").hidden = !note;
    $("fill-box").hidden = choice.today !== "ours";
    Array.from($("fill-box").elements).forEach(function (r) { r.checked = (r.value === "fill") === choice.fill; });
  }

  // ---------------------------------------------------------------- art

  function kinds() { return S.kindsOf(shop); }
  function kindCents(kind) { return byId(shop.services, "art").priceCents + (kind.addCents || 0); }
  function shapes() { return byId(byId(shop.services, "own-gel").questions, "shape").choices; }

  function paintArt(quote) {
    const words = S.artWords(shop, choice.nails), cents = artCents(quote);
    say("art-words", words ? words + ", " + money(cents) : "Tap a nail for art");
    $("art-off").hidden = !words;
    Array.from($("kinds").elements).forEach(function (r) { r.checked = r.value === hand.kind; });
    $("both").checked = hand.both;
    $("side-box").hidden = hand.both || wide.matches;
    fingers.forEach(function (b) {
      const id = b.dataset.nail, kind = byId(kinds(), choice.nails[id]), name = byId(S.nailsList(shop), id).name;
      b.setAttribute("aria-pressed", String(!!kind));
      b.setAttribute("aria-label", name + ", " + (kind ? kind.name.toLowerCase() + ", " + money(kindCents(kind)) : "no art"));
    });
  }
  /* A tap: the same kind comes off, another kind takes its place. With both hands on, the other hand follows. */
  function tap(id) {
    const nails = Object.assign({}, choice.nails), off = nails[id] === hand.kind;
    (hand.both ? ["l" + id.slice(1), "r" + id.slice(1)] : [id]).forEach(function (one) { if (off) delete nails[one]; else nails[one] = hand.kind; });
    openArt(true);
    change({ nails: nails });
  }
  function openArt(open) {
    if (wide.matches) return;
    $("art-panel").hidden = !open;
    $("art-words").setAttribute("aria-expanded", String(open));
  }

  // ---------------------------------------------------------------- the hand and the light

  const finger = { x: 0, y: 0 };                     // the magnet, in pixels of the stage
  let nails = [], live = null, flat = false, frame = 0, last = 0, tilt = [0, 0], fingers = [], sharp = [2, 1.5, 1], slow = [], arriving = 0, touched = false;

  /* The two pictures of a hand are placed by the style sheet. Where they lie is where the nails are drawn, so the two can not come apart. */
  function layout() {
    const box = stage.getBoundingClientRect(), before = new Map(nails.map(function (n) { return [n.id, n]; }));
    const sides = wide.matches ? [["l", $("hand-left")], ["r", $("hand-right")]] : [[hand.side, $("hand-left")]];
    nails = [];
    sides.forEach(function (s) {
      const r = s[1].getBoundingClientRect(), unit = r.width / 390;
      N.nailsOf(choice, { side: s[0], unit: unit, x: r.left - box.left, y: r.top - box.top }).forEach(function (n, i) {
        const was = before.get(n.id) || (before.size && !wide.matches ? before.get((n.id[0] === "l" ? "r" : "l") + n.id.slice(1)) : null);
        n.goal = n.L; n.f = i; n.shift = (i - 2) * 0.05; n.speed = 0;
        if (was && was.w === n.w) { n.L = less.matches ? n.goal : was.L; n.speed = was.speed; n.turn = was.turn; } else n.turn = null;
        nails.push(n);
      });
    });
  }
  function rest() {                                  // where the light lies before anybody touches it. The still pictures have it there too
    const box = stage.getBoundingClientRect(), r = $("hand-left").getBoundingClientRect(), unit = r.width / 390, at = wide.matches ? [455, 215] : [262, 96];
    finger.x = r.left - box.left + at[0] * unit; finger.y = r.top - box.top + at[1] * unit;
  }

  const half = function (a) { while (a > Math.PI / 2) a -= Math.PI; while (a < -Math.PI / 2) a += Math.PI; return a; };     // a line has no front
  function step(now) {
    frame = 0;
    const dt = Math.min(0.034, (now - last) / 1000 || 0.016), gap = now - last;
    last = now;
    let busy = false;
    nails.forEach(function (n) {
      const m = n.L / 2, dx = finger.x - n.x - Math.sin(n.lean) * m, dy = finger.y - n.y + Math.cos(n.lean) * m, c = Math.cos(n.lean), s = Math.sin(n.lean);
      const u = c * dx + s * dy, v = s * dx - c * dy, away = Math.hypot(u, v) / n.w, goal = Math.atan2(v, u);
      if (n.turn === null || less.matches) { n.turn = goal; n.speed = 0; }
      const error = half(goal - n.turn), pull = Math.min(1, Math.max(0.06, (away - 0.15) / 1.1)), near = Math.max(0, 1 - away / 6);
      // the nearer the finger, the harder it pulls: near nails answer at once, far ones come after
      n.speed += (error * (62 + 90 * near) * pull - n.speed * (10 + 5 * near)) * dt;
      n.turn += n.speed * dt;
      n.power = 1 + 0.42 * near; n.bend = 0.05 + 0.05 * Math.sin(n.turn * 2);
      n.L += (n.goal - n.L) * (less.matches ? 1 : Math.min(1, dt * 14));
      if (Math.abs(n.speed) > 0.01 || Math.abs(error * pull) > 0.006 || Math.abs(n.goal - n.L) > 0.2) busy = true; else n.L = n.goal;
    });
    // the hand tips a little toward the finger, so the gloss slides on every finish
    const w = stage.clientWidth, h = stage.clientHeight, lean = [(finger.x / w - (wide.matches ? 0.5 : 0.67)) * -0.34, (finger.y / h - 0.21) * 0.30], ease = less.matches ? 1 : Math.min(1, dt * 11);
    [0, 1].forEach(function (i) { tilt[i] += (lean[i] - tilt[i]) * ease; if (Math.abs(lean[i] - tilt[i]) > 0.003) busy = true; });
    show();
    if (busy) { again(); watch(gap); }
  }
  function again() { if (!frame && live) frame = root.requestAnimationFrame(step); }
  function move() { if (live) { if (!frame) last = root.performance.now() - 16; again(); } else if (flat) drawFlat(); }

  let shaded = "";
  function show() {
    const ground = TONES[tone - 1];
    live.show(nails, ground, tilt);
    const key = ground + nails.map(function (n) { return n.L.toFixed(1) + n.shape + n.x.toFixed(1); }).join();
    if (key !== shaded) { shaded = key; N.shadow($("shade"), nails, { w: stage.clientWidth, h: $("shade").clientHeight, ground: ground }); }
  }
  /* A phone that can not keep up gets fewer pixels, never fewer frames. */
  function watch(gap) {
    if (gap > 200) { slow = []; return; }
    slow.push(gap);
    if (slow.length < 14) return;
    const mean = slow.reduce(function (a, b) { return a + b; }) / slow.length;
    slow = [];
    if (mean > 27 && sharp.length > 1) { sharp.shift(); start(); }
  }

  function start() {
    let canvas = $("nails");
    if (live) { const fresh = canvas.cloneNode(false); fresh.classList.remove("is-drawn"); canvas.replaceWith(fresh); live.destroy(); canvas = fresh; }
    live = N.surface(canvas, wide.matches ? Math.min(1.5, sharp[0]) : sharp[0]);
    listen(canvas);
    if (!live) return false;
    step(root.performance.now());
    live.now();
    return true;
  }
  function drawHand() {
    if (!nails.length) return;
    layout();
    placeFingers();
    if (live) move();
    else if (html.classList.contains("live") || flat || !sameAsFirst()) { flat = true; drawFlat(); }
  }
  function sameAsFirst() { const f = shop.first; return choice.length === f.length && choice.color === f.color && choice.shape === f.shape && JSON.stringify(choice.nails) === JSON.stringify(f.nails) && hand.side === "l"; }
  let drawing = 0;
  function drawFlat() {                              // no graphics chip: the pictures of the lacquer, cut to the same outline
    if (!gave) return;
    const mine = ++drawing, canvas = $("shade");
    nails.forEach(function (n) { n.L = n.goal; });
    const spare = doc.createElement("canvas");
    N.lay(spare, nails, { w: stage.clientWidth, h: $("shade").clientHeight, ground: TONES[tone - 1], dpr: Math.min(2, root.devicePixelRatio || 1), tilt: [0, 0] }).then(function () {
      if (mine !== drawing) return;
      canvas.width = spare.width; canvas.height = spare.height;
      canvas.getContext("2d").drawImage(spare, 0, 0);
      html.classList.add("live");
    }).catch(function () { /* the picture that is there stays */ });
  }
  let gave = false;                                  // true once it is known that there is no WebGL

  /* Real buttons over the drawing, for the keyboard and for screen readers. A finger goes through them to the canvas. */
  function placeFingers() {
    const box = $("fingers"), ids = nails.map(function (n) { return n.id; }).join();
    if (box.dataset.ids !== ids) {
      box.dataset.ids = ids;
      fingers = nails.map(function (n) {
        const b = make("button", { type: "button" });
        b.dataset.nail = n.id;
        b.addEventListener("click", function () { tap(n.id); });
        b.addEventListener("focus", function () { if (b.matches(":focus-visible")) { const m = nails.find(function (o) { return o.id === n.id; }); finger.x = m.x + Math.sin(m.lean) * m.L * 1.2 + 20; finger.y = m.y - Math.cos(m.lean) * m.L * 1.1; touched = true; move(); } });
        return b;
      });
      box.replaceChildren.apply(box, fingers);
      paintArt(quoteOf(choice));
    }
    nails.forEach(function (n, i) {
      const st = fingers[i].style;
      st.left = n.x - n.w + "px"; st.top = n.y - n.goal + "px"; st.width = n.w * 2 + "px"; st.height = n.goal + "px"; st.transform = "rotate(" + n.lean + "rad)";
    });
  }

  // ---- the finger. A drag is the magnet, a tap is art, and up or down is the page

  function used() {
    if (html.classList.contains("done")) return;
    html.classList.add("done");
    core.remember("magnet", true);
  }
  let press = null;
  function pull(e) {
    const r = stage.getBoundingClientRect();
    touched = true;
    finger.x = e.clientX - r.left; finger.y = e.clientY - r.top;
    move();
  }
  function listen(canvas) {
    canvas.addEventListener("pointerdown", function (e) {
      if (!e.isPrimary || e.button) { press = null; return; }
      press = { x: e.clientX, y: e.clientY, at: e.timeStamp, far: 0 };
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      pull(e);
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!e.isPrimary || (e.pointerType !== "mouse" && !press)) return;
      if (e.pointerType === "mouse" && !e.movementX && !e.movementY) return;
      if (press) press.far = Math.max(press.far, Math.hypot(e.clientX - press.x, e.clientY - press.y));
      if (!press || press.far > 8) used();
      pull(e);
      if (!press) canvas.style.cursor = over(e) ? "pointer" : "";
    });
    canvas.addEventListener("pointerup", function (e) {
      const p = press;
      press = null;
      if (!p || !e.isPrimary || p.far >= 8 || e.timeStamp - p.at > 300) return;
      const n = over(e);
      if (n) tap(n.id);
    });
    canvas.addEventListener("pointercancel", function () { press = null; });
  }
  function over(e) { const r = stage.getBoundingClientRect(); return N.hit(nails, e.clientX - r.left, e.clientY - r.top, 3); }
  // a drag that begins on a length pulls the metal too. A tap there still picks the length
  $("lengths").addEventListener("pointermove", function (e) { if (e.isPrimary && (e.pointerType === "mouse" || e.buttons)) { pull(e); if (e.pointerType !== "mouse" || e.buttons) used(); } });

  /* The magnet by keyboard: the arrows turn the light ten degrees, on every nail alike. */
  let angle = 45;
  $("magnet").addEventListener("keydown", function (e) {
    const d = { ArrowRight: -10, ArrowUp: -10, ArrowLeft: 10, ArrowDown: 10 }[e.key];
    if (!d) return;
    e.preventDefault(); used(); touched = true;
    angle = (angle + d + 180) % 180;
    const w = stage.clientWidth, r = Math.max(w, 900), a = angle * Math.PI / 180, y = $("hand-left").offsetTop + $("hand-left").offsetHeight * 0.55;
    finger.x = w / 2 + Math.cos(a) * r; finger.y = y - Math.sin(a) * r;
    const words = angle <= 22 || angle >= 158 ? "Line across the nail" : angle < 68 ? "Line leaning right" : angle <= 112 ? "Line from base to tip" : "Line leaning left";
    this.setAttribute("aria-valuenow", angle); this.setAttribute("aria-valuetext", words);
    move();
  });

  /* Once, on arrival: the magnet passes over the hand by itself and comes back to where it was. */
  function arrive() {
    if (less.matches || touched || html.classList.contains("done")) return;
    const from = { x: finger.x, y: finger.y }, w = stage.clientWidth, h = stage.clientHeight, began = root.performance.now();
    const go = function (now) {
      if (touched) return;
      const k = Math.min(1, (now - began) / 1500), out = Math.sin(Math.PI * (k * k * (3 - 2 * k)));
      finger.x = from.x - out * w * (wide.matches ? 0.42 : 0.62); finger.y = from.y + out * h * 0.42 * (1 - k * 0.4);
      move();
      if (k < 1) root.requestAnimationFrame(go);
    };
    root.requestAnimationFrame(go);
  }

  // ---------------------------------------------------------------- the rack

  const tips = new Image();
  let tipsReady = false, at = 0, goal = 0, rackFrame = 0, grip = null;
  const many = shop.colors.length, rackCanvas = $("rack");
  const pad = function () { return wide.matches ? Math.min(64, rackCanvas.clientWidth * 0.045) : 14; };
  function indexOf(name) { return shop.colors.findIndex(function (c) { return c.name === name; }); }
  function drawRack(color) {
    const i = indexOf(color.name);
    if (!grip) goal = i + 0.5;
    rackCanvas.setAttribute("aria-valuenow", i + 1);
    rackCanvas.setAttribute("aria-valuetext", color.name + ", " + byId(shop.finishes, color.family).name.toLowerCase());
    turnRack();
  }
  function turnRack() { if (!rackFrame && tipsReady) rackFrame = root.requestAnimationFrame(rackStep); }
  function rackStep() {
    rackFrame = 0;
    const e = goal - at;
    at += less.matches || Math.abs(e) < 0.01 ? e : e * 0.34;
    N.rack(rackCanvas, tips, Math.min(many - 0.001, Math.max(0, at)), { pad: pad(), spread: wide.matches ? 4.2 : 3.4, swell: wide.matches ? 3.6 : 6.2, many: many });
    html.classList.add("live-rack");
    if (at !== goal) turnRack();
  }
  function rackAt(e) { const r = rackCanvas.getBoundingClientRect(), p = pad(); return Math.max(0, Math.min(many - 0.01, (e.clientX - r.left - p) / (r.width - 2 * p) * many)); }
  function pick(i) {
    const c = shop.colors[Math.max(0, Math.min(many - 1, i))];
    if (c.name !== choice.color) change({ color: c.name });
  }
  function slide(e) { goal = rackAt(e); pick(Math.floor(goal)); turnRack(); }
  rackCanvas.addEventListener("pointerdown", function (e) {
    if (!e.isPrimary || e.button) return;
    grip = { x: e.clientX, y: e.clientY, was: choice.color, on: e.pointerType === "mouse" };
    rackCanvas.setPointerCapture(e.pointerId);
    if (grip.on) slide(e);
  });
  rackCanvas.addEventListener("pointermove", function (e) {
    if (!e.isPrimary) return;
    if (!grip) { if (e.pointerType === "mouse") { goal = rackAt(e); turnRack(); } return; }      // a mouse only looks through the tips until it is pressed
    if (!grip.on && Math.abs(e.clientX - grip.x) > 4 && Math.abs(e.clientX - grip.x) >= Math.abs(e.clientY - grip.y)) grip.on = true;
    if (grip.on) slide(e);
  });
  rackCanvas.addEventListener("pointerup", function (e) { if (!grip) return; if (!grip.on) slide(e); grip = null; settleRack(); });
  rackCanvas.addEventListener("pointercancel", function () { const g = grip; grip = null; if (g && g.was !== choice.color) change({ color: g.was }); settleRack(); });   // she was scrolling the page
  rackCanvas.addEventListener("pointerleave", function () { if (!grip) settleRack(); });
  function settleRack() { goal = indexOf(choice.color) + 0.5; turnRack(); }
  rackCanvas.addEventListener("keydown", function (e) {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key], i = indexOf(choice.color);
    if (d) pick(i + d); else if (e.key === "Home") pick(0); else if (e.key === "End") pick(many - 1); else return;
    e.preventDefault();
  });

  // ---------------------------------------------------------------- the openings

  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DAY = DAYS.map(function (d) { return d.slice(0, 3); }), MONTH = MONTHS.map(function (m) { return m.slice(0, 3); });
  function who(id) { const p = byId(shop.resources, id); return p ? p.name : ""; }
  function clock(ms) { return core.time.label(ms, "time").replace(":00", ""); }
  function dayWord(ms) {
    const p = core.time.parts(ms), today = core.time.today();
    if (p.date === today) return "today";
    if (p.date === core.time.addDays(today, 1)) return "tomorrow";
    return p.date <= core.time.addDays(today, 6) ? DAY[p.dow] : DAY[p.dow] + ", " + MONTH[p.m - 1] + " " + p.d + ",";
  }
  const zoneDiffers = Intl.DateTimeFormat().resolvedOptions().timeZone !== shop.tz && new Date().getTimezoneOffset() !== zoneOffset();
  function zoneOffset() { const now = Date.now(), p = core.time.parts(now); return Math.round((now - Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm)) / 60000); }

  let asking = 0, asked = "", open = false;
  function askTimes(force) {
    const key = JSON.stringify([S.linesOf(shop, choice).lines, choice.person]);
    if (!open || (key === asked && !force)) return;
    asked = key;
    $("go").classList.add("wait");                   // the last time stays, dimmed, until the new one is here
    root.clearTimeout(asking);
    asking = root.setTimeout(function () {
      S.timesFor(core, S.linesOf(shop, choice).lines, choice.person).then(function (got) {
        if (key !== asked) return;                   // an answer to an older question
        times = got; paintTimes();
        loaded.then(later);
      });
    }, 250);
  }
  function paintTimes() {
    const now = quoteOf(choice), one = times.first, go = $("go"), others = $("others"), trouble = $("trouble");
    go.classList.remove("wait");
    others.replaceChildren();
    trouble.hidden = true;
    if (!one) {
      const lost = times.problem && times.problem.code;
      say("go-when", lost ? "Try again" : "Tell me if something opens");
      $("go-how").replaceChildren();
      trouble.textContent = lost ? (root.navigator.onLine === false ? "You’re offline. Your set is still here." : times.problem.message + " Your set is still here.")
        : choice.person ? "Nothing open with " + who(choice.person) + " for a set this long." : "Nothing open for a set this long.";
      trouble.hidden = false;
      if (choice.person && !lost) others.append(button("Ask anyone", function () { change({ person: null }, { keepLead: true }); }));
      others.hidden = !others.childNodes.length;
      return;
    }
    say("go-when", "Book " + dayWord(one.start) + " " + clock(one.start));
    go.classList.toggle("wordy-go", $("go-when").textContent.length > 19);
    paintHow(now);
    const first = core.time.parts(one.start).date, next = times.others[0];
    others.append(make("span", { className: "or", textContent: wide.matches ? "or" : "Or " + who(one.resourceId) + (next && core.time.parts(next.start).date === first ? " at" : "") }));
    times.others.forEach(function (slot) {
      const same = core.time.parts(slot.start).date === first, t = clock(slot.start).replace(/(:\d+)\s(AM|PM)$/, "$1");     // 4:45 is clear without PM, a bare 3 is not
      others.append(button(same ? t : dayWord(slot.start).replace(/,$/, "") + " " + t, function () { startBooking(choice, slot); }, "Book " + dayWord(slot.start) + " " + clock(slot.start) + " with " + who(slot.resourceId)));
    });
    others.append(button("more", openTimes, "More times"));
    if (zoneDiffers) others.append(make("span", { className: "zone", textContent: shop.address.city + " time" }));
    others.hidden = false;
  }
  function paintHow(quote) {                         // "$30 now, with Linh", and never a line that ends in "with"
    const name = times && times.first ? who(times.first.resourceId) : "";
    $("go-how").replaceChildren(make("span", { className: "nb", textContent: money(quote.dueNowCents) + " now" + (name ? "," : "") }), name ? " " : "", name ? make("span", { className: "nb", textContent: "with " + name }) : "");
  }
  function button(words, fn, label) {
    const b = make("button", { type: "button", className: "link", textContent: words });
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", fn);
    return b;
  }

  // ---------------------------------------------------------------- the sheet

  const sheet = $("sheet");
  let opener = null;
  function openSheet(title, fill) {                  // fill(body): puts the step into the sheet. The phone's Back button closes it
    const body = $("sheet-body"), h = make("h2", { id: "sheet-title", textContent: title, tabIndex: -1 });
    body.replaceChildren(h);
    fill(body, h);
    if (!sheet.open) { opener = doc.activeElement; sheet.showModal(); root.history.pushState({ sheet: true }, ""); }
    sheet.scrollTop = 0;
    h.focus({ preventScroll: true });
    return body;
  }
  function closeSheet() { if (sheet.open) sheet.close(); }
  sheet.addEventListener("close", function () {
    if (root.history.state && root.history.state.sheet) root.history.back();
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
  root.addEventListener("popstate", function () { if (sheet.open) sheet.close(); });
  $("sheet-close").addEventListener("click", closeSheet);

  function openTimes() {
    openSheet("Another time", function (body) {
      body.append(make("p", { textContent: S.sentence(shop, choice) + " " + S.time(quoteOf(choice).minutes) + "." }));
      const people = make("fieldset", { className: "either" }, make("legend", { className: "visually-hidden", textContent: "With" })), box = make("div");
      let part = null;
      const show = function () {
        if (part) part.destroy();
        part = core.parts.times(box, { lines: S.linesOf(shop, choice).lines, resourceId: choice.person || undefined },
          { level: 3, focus: false, short: true, onPick: function (slot) { startBooking(choice, slot); }, onWait: function (date, until) { startWait(choice, date, until); } });
      };
      [{ id: "", name: "Anyone" }].concat(shop.resources).forEach(function (p) {
        const r = make("input", { type: "radio", name: "with", value: p.id, checked: (choice.person || "") === p.id });
        r.addEventListener("change", function () { change({ person: p.id || null }, { keepLead: true }); show(); });
        people.append(make("label", {}, [r, make("span", { textContent: p.name })]));
      });
      body.append(people, box);
      show();
    });
  }

  /* The eighty colors as a list, for whoever would rather read than slide. The nail behind the sheet changes with it. */
  function openColors() {
    openSheet("All colors by name", function (body) {
      shop.finishes.forEach(function (f) {
        const option = f.option && byId(shop.options, f.option), group = make("fieldset", { className: "names" }, make("legend", { textContent: f.name + (option ? ", " + money(option.priceCents) : "") }));
        shop.colors.forEach(function (c, i) {
          if (c.family !== f.id) return;
          const r = make("input", { type: "radio", name: "color", value: c.name, checked: c.name === choice.color }), tip = make("i");
          tip.style.backgroundPosition = (i % 20) / 19 * 100 + "% " + Math.floor(i / 20) / (Math.ceil(many / 20) - 1) * 100 + "%";
          r.addEventListener("change", function () { change({ color: c.name }); });
          group.append(make("label", {}, [r, tip, make("span", { textContent: c.name })]));
        });
        body.append(group);
      });
    });
    const on = $("sheet-body").querySelector(":checked");
    if (on) on.closest("label").scrollIntoView({ block: "center" });
  }
  $("by-name").addEventListener("click", openColors);

  /* ---- Where the booking begins.
     startBooking(choice, slot) is called by the main button, by the other times and by "more". It gets the set as it is on the page and the opening
     as the core gave it, and opens the sheet with what she is about to book. The step with her name, the terms and the deposit goes into the element
     it hands to SlowMagnet.steps.booking(box, { choice, slot, lines, answers, quote }). */
  const steps = {};
  function startBooking(c, slot) {
    const made = S.linesOf(shop, c), quote = core.local.quote({ kind: "booking", lines: made.lines, slot: slot });
    const p = core.time.parts(slot.start), later = quote.dueLaterCents;
    return openSheet(DAYS[p.dow] + ", " + MONTHS[p.m - 1] + "\u00a0" + p.d + " at\u00a0" + clock(slot.start).replace(/\s/, "\u00a0"), function (body) {
      const picture = make("canvas", { ariaHidden: "true" }), box = make("div", { className: "step" });
      body.append(make("p", { className: "with", textContent: "With " + who(slot.resourceId) + ", " + S.time(quote.minutes) + "." }), picture, make("p", { textContent: S.sentence(shop, c) }),
        make("p", { className: "money", textContent: money(quote.totalCents) + " in all. " + (quote.dueNowCents ? money(quote.dueNowCents) + " now, " + money(later) + " at the table." : "Nothing to pay now.") }), box);
      root.requestAnimationFrame(function () { N.draw(picture, c, { ground: TONES[tone - 1] }); });
      if (steps.booking) steps.booking(box, { choice: c, slot: slot, lines: made.lines, answers: made.answers, quote: quote });
      else box.append(make("p", { className: "terms", textContent: Object.values(quote.policy.sentences).filter(Boolean).join(" ") }));
    });
  }
  function startWait(c, date, until) {               // nothing open: tell her when something is
    const made = S.linesOf(shop, c);
    return openSheet("We’ll email you if something opens", function (body) {
      const box = make("div", { className: "step" });
      body.append(make("p", { textContent: S.sentence(shop, c) }), box);
      if (steps.wait) steps.wait(box, { choice: c, lines: made.lines, date: date || core.time.today(), until: until || null, resourceId: c.person });
    });
  }
  function startService(id) {                        // a repair, a pedicure, taking off: the visits without a set
    const service = byId(shop.services, id), lines = [{ id: id, qty: 1, options: [], variants: Object.fromEntries((service.variants || []).map(function (v) { const t = byId(shop.variants, v.id || v); return [t.id, t.choices[0].id]; })) }];
    return openSheet(service.name, function (body) {
      const box = make("div", { className: "step" });
      body.append(make("p", { textContent: service.desc }), box);
      if (steps.service) { steps.service(box, { id: id, lines: lines }); return; }
      core.parts.times(box, { lines: lines }, { level: 3, focus: false, short: true, onPick: function () {} });
    });
  }
  function startGift(order) {                        // { amountCents, design }
    return openSheet("Gift card, " + money(order.amountCents), function (body) { const box = make("div", { className: "step" }); body.append(box); if (steps.gift) steps.gift(box, order); });
  }
  $("go").addEventListener("click", function () {
    if (!times) return;
    if (times.first) startBooking(choice, times.first);
    else if (times.problem && times.problem.code) askTimes(true);
    else startWait(choice);
  });

  // ---------------------------------------------------------------- the small controls

  $("lengths").addEventListener("change", function (e) {
    const id = e.target.value, was = byId(shop.lengths, choice.length), next = byId(shop.lengths, id);
    const patch = { length: id };
    if (choice.shape === was.shape && was.shape !== next.shape) patch.shape = next.shape;     // the usual shape goes with the length, until she picks her own
    change(patch);
  });
  $("finishes").addEventListener("change", function (e) { change({ color: byId(shop.finishes, e.target.value).start }); });
  $("builder").addEventListener("change", function () { change({ builder: this.checked }); });
  $("today").addEventListener("change", function () { change({ today: this.value, fill: this.value === "ours" }); });
  $("fill-box").addEventListener("change", function (e) { change({ fill: e.target.value === "fill" }); });
  $("shape").addEventListener("change", function () { change({ shape: this.value }); });
  $("kinds").addEventListener("change", function (e) { hand.kind = e.target.value; });
  $("both").addEventListener("change", function () {
    hand.both = this.checked;
    if (hand.both && hand.side === "r") { hand.side = "l"; $("side-box").elements[0].checked = true; }
    drawHand(); paintArt(quoteOf(choice));
  });
  $("side-box").addEventListener("change", function (e) { hand.side = e.target.value; drawHand(); });
  $("art-words").addEventListener("click", function () { openArt($("art-panel").hidden); });
  $("art-off").addEventListener("click", function () { change({ nails: {} }); (wide.matches ? $("both") : $("art-words")).focus(); });

  function paintTone(kept) {
    html.dataset.tone = tone;
    doc.querySelector("meta[name=theme-color]").content = TONES[tone - 1];
    Array.from($("skin").querySelectorAll(".strip i")).forEach(function (i, n) { i.classList.toggle("on", n === tone - 1); });
    $("tone-list").querySelectorAll("input").forEach(function (r) { r.checked = Number(r.value) === tone; });
    const here = mouse ? "computer" : "phone";
    say("keep-skin", kept ? "Forget it on this " + here : "Remember on this " + here);
  }
  function pickTone(n) {
    if (n === tone) return;
    tone = n;
    paintTone(core.recall("skin") === tone);
    $("keep-skin").hidden = false;
    drawHand(); below();
  }
  TONES.forEach(function (hex, i) {
    const r = make("input", { type: "radio", name: "tone", value: i + 1 }), chip = make("i");
    r.setAttribute("aria-label", "Tone " + (i + 1) + " of 6");
    chip.style.setProperty("--c", hex);
    $("tone-list").append(make("label", {}, [r, chip]));
  });
  $("tone-list").addEventListener("change", function (e) { pickTone(Number(e.target.value)); });
  $("tone-list").addEventListener("pointermove", function (e) {      // a thumb can slide along it, like the rack
    if (!e.buttons) return;
    const r = this.getBoundingClientRect(), n = Math.max(1, Math.min(6, Math.floor((e.clientX - r.left) / r.width * 6) + 1));
    pickTone(n);
  });
  $("skin").addEventListener("click", function () { const open = $("tones").hidden; $("tones").hidden = !open; this.setAttribute("aria-expanded", String(open)); });
  $("keep-skin").addEventListener("click", function () {
    if (core.recall("skin") === tone) { core.forget("skin"); paintTone(false); } else { core.remember("skin", tone); paintTone(true); }
  });

  // ---------------------------------------------------------------- everything that is written from shop.js

  function paintFacts() {
    shop = core.shop;
    const gel = byId(shop.services, "soft-gel"), table = byId(shop.variants, "length"), own = byId(shop.services, "own-gel");
    const row = function (l) { const c = l.choice && byId(table.choices, l.choice), s = byId(shop.services, l.service); return { cents: s.priceCents + (c ? c.addCents : 0), minutes: s.minutes + (c ? c.addMinutes : 0), mm: c ? c.mm : 0 }; };
    Array.from($("lengths").querySelectorAll("label")).forEach(function (label) {
      const l = byId(shop.lengths, label.querySelector("input").value), r = row(l), b = label.querySelector("b"), s = label.querySelector("span");
      if (r.mm) { b.textContent = l.name + ", " + money(r.cents); s.firstChild.textContent = r.mm + " mm"; } else s.textContent = money(r.cents);
    });
    Array.from($("lengths-list").children).forEach(function (li, i) {
      const l = shop.lengths[i], r = row(l);
      li.querySelector("b").textContent = money(r.cents);
      li.querySelector("small").replaceChildren(r.mm ? r.mm + " mm past the fingertip " : "gel on your own nails ", make("span", { textContent: S.time(r.minutes) }));
    });
    Array.from($("finishes").querySelectorAll("label")).forEach(function (label) {
      const f = byId(shop.finishes, label.querySelector("input").value), o = f.option && byId(shop.options, f.option);
      label.querySelector("span").textContent = f.name + (o ? " " + money(o.priceCents) : "");
    });
    const today = $("today"), shape = $("shape");
    say("today-ask", shop.today.ask);
    today.replaceChildren.apply(today, shop.today.answers.map(function (a) { return make("option", { value: a.id, textContent: a.name }); }));
    shape.replaceChildren.apply(shape, shapes().map(function (s) { return make("option", { value: s.id, textContent: s.name }); }));
    Array.from($("kinds").querySelectorAll("label")).forEach(function (l) { l.remove(); });
    kinds().forEach(function (k) {
      const r = make("input", { type: "radio", name: "kind", value: k.id });
      r.setAttribute("aria-label", k.name + ", " + money(kindCents(k)) + " a nail");
      $("kinds").append(make("label", {}, [r, make("span", { textContent: k.name + " " + money(kindCents(k)) })]));
    });

    const lists = $("price-lists");
    lists.querySelectorAll("li[data-service]").forEach(function (li) {
      const s = byId(shop.services, li.dataset.service);
      li.hidden = !s;
      if (!s) return;
      li.querySelector("b").textContent = money(s.priceCents);
      if (!li.querySelector("button")) {
        const go = button("Book", function () { bookRow(s.id); }, "Book: " + s.name);
        go.classList.add("row-go");
        li.querySelector(".foot").append(go);
      }
    });
    lists.querySelectorAll("li[data-option]").forEach(function (li) { const o = byId(shop.options, li.dataset.option); li.hidden = !o; if (o) li.querySelector("b").textContent = money(o.priceCents); });
    lists.querySelectorAll("li[data-art]").forEach(function (li) { const k = byId(kinds(), li.dataset.art); li.hidden = !k; if (k) li.querySelector("b").textContent = money(kindCents(k)); });

    $("people").querySelectorAll("li").forEach(function (li) {
      const p = byId(shop.resources, li.dataset.person);
      li.hidden = !p;
      if (p && !li.querySelector("button")) li.append(button("Ask for " + p.name, function () { change({ person: p.id }, { keepLead: true }); up(); }));
    });

    const open = core.open(), now = core.time.parts(core.time.now());
    $("hours").querySelectorAll("tr").forEach(function (tr) { tr.classList.toggle("now", Number(tr.dataset.dow) === now.dow); });
    say("open-now", open.label + "."); $("open-now").hidden = !open.label;
    paint();
  }
  function up() { root.scrollTo({ top: 0, behavior: less.matches ? "auto" : "smooth" }); $("go").focus({ preventScroll: true }); }
  /* Book in the price list. A set goes onto the hand; the small visits have a sheet of their own. */
  function bookRow(id) {
    const on = { "soft-gel": { length: choice.length === "own" ? "medium" : choice.length, builder: false, fill: false, today: choice.fill ? "nothing" : choice.today },
      fill: { today: "ours", fill: true }, "own-gel": { length: "own", shape: "oval", builder: false, fill: false }, "own-builder": { length: "own", shape: "oval", builder: true, fill: false } }[id];
    if (!on) return startService(id);
    change(on); up();
  }

  // ---- the drawings further down. Each is drawn when it is about to be seen, and again in another skin tone

  const seen = new Set();
  function below() { seen.forEach(function (fn) { fn(); }); }
  function soon(element, fn) {
    if (!root.IntersectionObserver) { fn(); return; }
    const o = new root.IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { o.disconnect(); seen.add(fn); fn(); } }, { rootMargin: "400px" });
    o.observe(element);
  }
  const PEOPLE = {                                   // three nails of what each of them is asked for
    linh: { length: "medium", shape: "almond", color: "Oxblood", nails: {} }, an: { length: "medium", shape: "almond", color: "Bare", nails: { "l-ring": "french", "l-middle": "french", "l-index": "french" } },
    paz: { length: "short", shape: "square", color: "Tomato", nails: {} }, colette: { length: "long", shape: "coffin", color: "Champagne", nails: {} } };
  function drawPeople() {
    $("people").querySelectorAll("li").forEach(function (li) {
      const c = li.querySelector("canvas"), w = c.clientWidth, h = c.clientHeight, p = PEOPLE[li.dataset.person], u = Math.min(w / 250, h / 285);
      const list = N.nailsOf(p, { side: "l", unit: u, x: -74 * u, y: h - 372 * u }).slice(1, 4);
      list.forEach(function (n, i) { n.turn = [0.75, 1.0, 1.4][i]; });
      N.lay(c, list, { w: w, h: h, ground: TONES[tone - 1], dpr: Math.min(2, root.devicePixelRatio || 1), tilt: [0.02, 0] });
    });
  }
  function drawLengths() {
    const c = $("lengths-live"), w = c.clientWidth, h = c.clientHeight, u = Math.min(1.05 * w / 390, h / 255);
    const list = shop.lengths.map(function (l, i) {
      const n = N.nailsOf({ length: l.id, shape: l.shape, color: choice.color }, { side: "l", unit: u })[2];
      return Object.assign(n, { x: w * (0.125 + 0.25 * i), y: h - 24 * u, turn: 0.5 + 0.18 * i });
    });
    N.lay(c, list, { w: w, h: h, ground: TONES[tone - 1], dpr: Math.min(2, root.devicePixelRatio || 1), tilt: [0, 0] }).then(function () { c.classList.add("on"); });
  }

  // ---------------------------------------------------------------- the gift card: one nail lying on its side

  const gift = { cents: 8000, design: "peacock", own: false };
  function paintGift() {
    const g = shop.gift, design = byId(g.designs, gift.design), c = $("card-live"), color = S.colorOf(shop, design.name);
    say("card-amount", gift.cents ? money(gift.cents) : "$");
    say("gift-go", "Write the card" + (gift.cents ? ", " + money(gift.cents) : ""));
    $("card").dataset.ink = color.name === "Champagne" ? "dark" : "light";
    const w = c.clientWidth, h = c.clientHeight, size = h * 0.42;
    const n = { x: w * 0.055, y: h * 0.48, lean: Math.PI / 2, w: size, L: w * 0.88, shape: "almond", paint: N.paint(color.name), art: 0, grown: 0, turn: 1.25, shift: 0.1, bend: 0.03, power: 1.05, id: "card" };
    const lean = color.name === "Champagne" ? [0, 0.6] : [0, 0];      // the mirror is tipped so its dark horizon lies under the words
    N.lay(c, [n], { w: w, h: h, ground: TONES[tone - 1], dpr: Math.min(2, root.devicePixelRatio || 1), tilt: lean }).then(function () { c.classList.add("on"); });
  }
  (function giftForm() {
    const g = shop.gift, amounts = $("gift-amounts"), colors = $("gift-colors");
    g.amountsCents.map(function (c) { return { id: c, name: money(c) }; }).concat({ id: "own", name: "Another amount" }).forEach(function (a) {
      const r = make("input", { type: "radio", name: "gift-amount", value: a.id, checked: a.id === gift.cents });
      amounts.append(make("label", {}, [r, make("span", { textContent: a.name })]));
    });
    g.designs.forEach(function (d) { const r = make("input", { type: "radio", name: "gift-color", value: d.id, checked: d.id === gift.design }); colors.append(make("label", {}, [r, make("span", { textContent: d.name })])); });
    const read = function () { const n = Number($("gift-cents").value.replace(/[^\d.]/g, "")); return n ? Math.round(n) * 100 : 0; };
    amounts.addEventListener("change", function (e) {
      gift.own = e.target.value === "own"; gift.cents = gift.own ? read() : Number(e.target.value);
      $("gift-own").hidden = !gift.own; $("gift-trouble").hidden = true;
      if (gift.own) $("gift-cents").focus();
      paintGift();
    });
    colors.addEventListener("change", function (e) { gift.design = e.target.value; paintGift(); });
    $("gift-cents").addEventListener("input", function () { gift.cents = read(); $("gift-trouble").hidden = true; paintGift(); });
    $("gift-form").addEventListener("submit", function (e) {
      e.preventDefault();
      const ok = gift.cents >= g.minCents && gift.cents <= g.maxCents, t = $("gift-trouble");
      t.hidden = ok;
      if (!ok) { t.textContent = "Pick an amount from " + money(g.minCents) + " to " + money(g.maxCents) + "."; $("gift-cents").focus(); return; }
      startGift({ amountCents: gift.cents, design: gift.design });
    });
  })();

  // ---------------------------------------------------------------- begin

  if (mouse) say("say-who", "Your cursor");
  if (core.recall("magnet")) html.classList.add("done");
  const keptTone = core.recall("skin");
  if (keptTone >= 1 && keptTone <= 6) { tone = keptTone; $("keep-skin").hidden = false; }
  paintTone(!!keptTone);
  function fit() {                                   // two hands have room for the kinds of art, so there is nothing to open
    $("art-words").disabled = wide.matches;
    if (wide.matches) $("art-panel").hidden = false; else openArt(false);
  }
  fit();
  at = goal = indexOf(choice.color) + 0.5;
  rest(); layout(); placeFingers();
  paintFacts();

  tips.src = "img/tips.webp";
  tips.decode().then(function () { tipsReady = true; turnRack(); }).catch(function () { /* the still picture of the rack stays */ });
  soon($("lengths-still"), drawLengths);
  soon($("people"), drawPeople);
  soon($("card"), paintGift);

  /* The light starts when the page has settled: prices and the button never wait for it. */
  function wake() {
    if (start()) { html.classList.add("live"); arrive(); }
    else { gave = true; if (!sameAsFirst() || tone !== 4) { flat = true; drawFlat(); } }
  }
  let woken = false;
  function later() {
    if (woken || doc.readyState !== "complete") return;
    woken = true;
    (root.requestIdleCallback || function (fn) { root.setTimeout(fn, 60); })(wake, { timeout: 700 });
  }
  const loaded = new Promise(function (done) { if (doc.readyState === "complete") done(); else root.addEventListener("load", done); });
  loaded.then(function () { root.setTimeout(later, 2500); });

  core.ready().then(function () { open = true; askTimes(true); }, function (e) { times = { first: null, others: [], problem: { code: "server", message: e.message } }; paintTimes(); });
  core.on("catalog", paintFacts);
  root.addEventListener("online", function () { askTimes(true); });

  let sized = root.innerWidth;
  new root.ResizeObserver(function () {
    if (frame && Math.abs(root.innerWidth - sized) < 1) return;
    sized = root.innerWidth;
    fit(); if (!touched) rest();
    shaded = ""; nails = []; layout(); placeFingers();
    if (live) move(); else if (flat) drawFlat();
    turnRack();
  }).observe(stage);

  /* For the next step of the site, and for the page with her sets. */
  root.SlowMagnet = { core: core, steps: steps, startBooking: startBooking, startWait: startWait, startService: startService, startGift: startGift,
    openSheet: openSheet, closeSheet: closeSheet, change: change, choice: function () { return Object.assign({}, choice, { nails: Object.assign({}, choice.nails) }); },
    drawSet: function (canvas, s) { return N.draw(canvas, s, { ground: TONES[tone - 1] }); } };
})(window);
