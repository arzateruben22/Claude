/* The room at the top. The sun throws the name on the window across the floor, so the hour is something you can see:
   the picture is one day in Fullerton, a frame every five minutes. The rail under it is that same day. It only stops
   where a chair is open, and whoever has the chair gets the lamp over it. app.js keeps the choice; this shows and sets it. */
(function () {
  "use strict";

  const L = window.Layover;
  const $ = function (id) { return document.getElementById(id); };
  if (!L || !$("shop")) return;
  const S = L.shared, core = L.core, make = S.make, person = S.person;
  const shop = $("shop"), film = $("film"), still = $("still"), rail = $("rail");
  const FROM = 480, TO = 1140, EVERY = 5, FPS = 30;              // the film: 8:00 to 19:00
  const MINUTE = 60000;
  /* Where the name lies, as a share of the picture's width, every half hour from 8:00. Then the street lamp's place. */
  const NAME = [-0.11, 0.03, 0.13, 0.21, 0.27, 0.33, 0.39, 0.44, 0.49, 0.54, 0.59, 0.65, 0.71, 0.79, 0.89, 1.01];
  const LAMPLIGHT = 0.36;
  const CHAIRS = [[19, 30], [35.5, 46.3], [51.8, 62.6], [68.1, 79]];
  const calm = function () { return L.kit.still(); };

  let who = "";            // the barber asked for, "" is anyone
  let at = FROM;           // the minute in the picture
  let run = 0;             // the glide that is on
  let ready = false;       // the film can be searched
  let started = false;     // the light has come in once
  let held = false;        // a finger is on the rail
  let opens = [];          // [{ minute, slot }] on the rail
  let hours = [FROM, TO];
  let drawn = "";

  function minuteOf(ms) { return core.time.parts(ms).minutes; }
  function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }

  /* ---------- the picture ---------- */

  function draw() {
    $("hand-hour").setAttribute("transform", "rotate(" + (at / 2).toFixed(2) + ")");
    $("hand-minute").setAttribute("transform", "rotate(" + (at * 6 % 360).toFixed(2) + ")");
    shop.classList.toggle("is-evening", at > 975);
    pan();
    seek();
  }

  /* A phone sees half of the room: it looks where the name is, and at the chair that was asked for. A wide screen stands still. */
  function pan() {
    const wide = shop.clientWidth, high = shop.clientHeight;
    const part = Math.min(1, wide / (1.875 * Math.max(high, Math.min(wide / 1.5, high * 1.36), wide / 1.875)));
    if (part > .74) { shop.style.setProperty("--pan", ".5"); return; }
    const i = clamp((at - FROM) / 30, 0, NAME.length - 1), low = Math.floor(i), high_ = Math.min(low + 1, NAME.length - 1);
    let middle = NAME[low] + (NAME[high_] - NAME[low]) * (i - low);
    const dark = clamp((at - 960) / 60, 0, 1);
    middle = middle * (1 - dark) + LAMPLIGHT * dark;
    const mine = L.crew().findIndex(function (one) { return one.id === who; });
    if (mine >= 0 && CHAIRS[mine]) {
      const chair = (CHAIRS[mine][0] + CHAIRS[mine][1]) / 200, room = part / 2 - .06;
      middle = clamp(middle, chair - room, chair + room);
    }
    shop.style.setProperty("--pan", clamp((middle - part / 2) / (1 - part), 0, 1).toFixed(4));
  }

  function seek() {
    if (!ready || film.seeking) return;
    const time = ((clamp(at, FROM, TO) - FROM) / EVERY + .5) / FPS;
    if (Math.abs(film.currentTime - time) > .4 / FPS) film.currentTime = time;
  }
  film.addEventListener("seeked", seek);

  /* The film comes whole, so that any hour of it is there at once. Until then, and where it can not play, a picture for each hour. */
  let nearest = "0800";
  function picture() {
    const hour = clamp(Math.round(at / 60), 8, 18), name = String(hour).padStart(2, "0") + "00";
    if (ready || name === nearest) return;
    nearest = name;
    const next = new Image();
    next.onload = function () { if (!ready && nearest === name) still.src = next.src; };
    next.src = "img/shop-" + name + ".webp";
  }
  const saving = navigator.connection && navigator.connection.saveData;
  if (!saving && window.fetch && film.canPlayType("video/mp4")) {
    fetch("img/day.mp4").then(function (answer) { return answer.ok ? answer.blob() : Promise.reject(answer.status); }).then(function (blob) {
      film.addEventListener("loadeddata", function () {
        const first = function () {
          ready = true;
          film.classList.add("is-on");
          if (started) draw(); else arrive();
        };
        film.currentTime = ((at - FROM) / EVERY + .5) / FPS;
        film.addEventListener("seeked", first, { once: true });
      }, { once: true });
      film.src = URL.createObjectURL(blob);
      film.load();
    }).catch(function () { /* the pictures do */ });
  }

  function glide(to, time) {
    cancelAnimationFrame(run);
    const from = at, far = to - from;
    if (!far || calm() || document.hidden) { at = to; draw(); picture(); return; }
    const all = time || clamp(260 + Math.abs(far) * 1.6, 320, 900);
    let begin = 0;
    const step = function (now) {
      begin = begin || now;
      const t = Math.min(1, (now - begin) / all);
      at = from + far * (1 - Math.pow(1 - t, 3));
      draw();
      if (t < 1) run = requestAnimationFrame(step); else { at = to; draw(); picture(); }
    };
    run = requestAnimationFrame(step);
  }

  /* The first time: the light comes in with the morning and stops at the next open chair. */
  function arrive() {
    const to = target();
    if (started || to === null) return;
    started = true;
    glide(to, 1900);
  }

  /* ---------- the choice ---------- */

  function slot() { return !L.showsMine() && L.seen.state === "ready" ? L.choice.slot : null; }
  function target() {
    if (L.showsMine()) return minuteOf(L.seen.mine.start);
    if (slot()) return minuteOf(slot().start);
    if (L.seen.state === "checking") return null;
    return minuteOf(core.time.now());
  }

  /* The day on the rail: from opening to closing, thick where someone has time. */
  function measure() {
    const shifts = L.crew().map(function (one) { return L.shift(one, L.choice.date); }).filter(Boolean);
    hours = shifts.length ? [Math.min.apply(null, shifts.map(function (one) { return minuteOf(one[0]); })), Math.max.apply(null, shifts.map(function (one) { return minuteOf(one[1]) || 1440; }))] : [FROM, TO];
    const seen = {};
    opens = [];
    if (L.seen.state !== "ready") return;
    L.seen.slots.forEach(function (one) {
      if (who && one.resourceId !== who) return;
      const minute = minuteOf(one.start);
      if (seen[minute] === undefined) { seen[minute] = opens.length; opens.push({ minute: minute, slot: one }); }
      else if (L.choice.slot && one.resourceId === L.choice.slot.resourceId) opens[seen[minute]].slot = one;
    });
    opens.sort(function (a, b) { return a.minute - b.minute; });
  }
  function place(minute) { return (minute - hours[0]) / (hours[1] - hours[0]) * 100; }

  function paintRail() {
    const step = core.shop.booking.slotMinutes;
    const key = [hours.join(), who, opens.map(function (one) { return one.minute; }).join()].join("/");
    if (key !== drawn) {
      drawn = key;
      const line = $("rail-line"), parts = [];
      for (let hour = Math.ceil(hours[0] / 60); hour * 60 <= hours[1]; hour += 1) {
        const mark = make("span", "rail__hour" + (hour * 60 !== hours[0] && hour * 60 !== hours[1] && (hour % 2 || hour * 60 === hours[0] + 60 || hour * 60 === hours[1] - 60) ? " is-odd" : ""), String(hour % 12 || 12));
        mark.style.left = place(hour * 60) + "%";
        if (hour * 60 === hours[0]) mark.append(make("span", "rail__half", " AM"));
        if (hour * 60 === hours[1] || (hour === 12 && hours[0] < 720)) mark.append(make("span", "rail__half", " PM"));
        parts.push(mark);
      }
      let from = null, last = null;
      const close = function () { if (from === null) return; const bar = make("span", "rail__open"); bar.style.left = place(from) + "%"; bar.style.width = place(last + step) - place(from) + "%"; parts.push(bar); };
      opens.forEach(function (one) { if (last !== null && one.minute - last > step) { close(); from = null; } if (from === null) from = one.minute; last = one.minute; });
      close();
      line.replaceChildren.apply(line, parts);
    }
    const now = slot() ? minuteOf(slot().start) : null;
    rail.classList.toggle("is-empty", now === null);
    if (!held && now !== null) $("rail-stop").style.left = place(now) + "%";
    rail.setAttribute("aria-valuemin", hours[0]);
    rail.setAttribute("aria-valuemax", hours[1]);
    if (now !== null) { rail.setAttribute("aria-valuenow", now); rail.setAttribute("aria-valuetext", S.full(slot().start) + " with " + person(slot().resourceId).name); }
    rail.setAttribute("aria-disabled", String(!opens.length));
  }

  function near(minute) {
    return opens.reduce(function (best, one) { return !best || Math.abs(one.minute - minute) < Math.abs(best.minute - minute) ? one : best; }, null);
  }
  function take(one) { if (one && one.slot !== L.choice.slot) L.choose(one.slot, true); }

  function follow(event) {
    const box = $("rail-line").getBoundingClientRect();
    const minute = clamp(hours[0] + (event.clientX - box.left) / box.width * (hours[1] - hours[0]), hours[0], hours[1]);
    $("rail-stop").style.left = place(minute) + "%";
    cancelAnimationFrame(run);
    started = true;
    at = minute;
    draw();
    picture();
    take(near(minute));
  }
  rail.addEventListener("pointerdown", function (event) {
    if (!opens.length || event.button) return;
    held = true;
    rail.classList.add("is-held");
    rail.setPointerCapture(event.pointerId);
    follow(event);
  });
  rail.addEventListener("pointermove", function (event) { if (held) follow(event); });
  const letGo = function () {
    if (!held) return;
    held = false;
    rail.classList.remove("is-held");
    sync();
  };
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (name) { rail.addEventListener(name, letGo); });
  rail.addEventListener("keydown", function (event) {
    const now = opens.findIndex(function (one) { return slot() && one.minute === minuteOf(slot().start); });
    const to = { ArrowRight: now + 1, ArrowUp: now + 1, ArrowLeft: now - 1, ArrowDown: now - 1, PageUp: now + 3, PageDown: now - 3, Home: 0, End: opens.length - 1 }[event.key];
    if (to === undefined || !opens.length) return;
    event.preventDefault();
    take(opens[clamp(to, 0, opens.length - 1)]);
  });

  /* Someone: their opening nearest to the time that is chosen, or their next day in. */
  function ask(id) {
    who = who === id ? "" : id;
    measure();
    const now = slot() ? minuteOf(slot().start) : at;
    if (!who) { if (!L.choice.picked || !slot()) take(opens[0]); else sync(); return; }
    if (opens.length) { const one = near(now); if (one.slot === L.choice.slot) sync(); else take(one); return; }
    L.pickNext(who, function (found) { return found ? person(id).name + "’s next open chair:" : ""; });
    sync();
  }

  /* Each chair in the picture is its barber's. */
  L.crew().forEach(function (one, i) {
    const lamp = make("img", "lamp");
    lamp.dataset.who = one.id;
    lamp.alt = "";
    lamp.decoding = "async";
    $("lamps").append(lamp);
    if (!CHAIRS[i]) return;
    const chair = make("button", "chair");
    chair.type = "button";
    chair.dataset.who = one.id;
    chair.style.left = CHAIRS[i][0] + "%";
    chair.style.width = CHAIRS[i][1] - CHAIRS[i][0] + "%";
    chair.append(make("span", "vh", one.name + "’s chair"));
    chair.addEventListener("click", function () { ask(one.id); });
    chair.addEventListener("pointerenter", function (event) { if (event.pointerType === "mouse") lamp.classList.add("is-near"); });
    chair.addEventListener("pointerleave", function () { lamp.classList.remove("is-near"); });
    $("chairs").append(chair);
  });
  setTimeout(function () { document.querySelectorAll(".lamp").forEach(function (lamp, i) { lamp.src = "img/lamp-" + i + ".webp"; }); }, 300);

  const names = [["", "Anyone"]].concat(L.crew().map(function (one) { return [one.id, one.name]; })).map(function (one) {
    const button = make("button", "crew__one", one[1]);
    button.type = "button";
    button.setAttribute("role", "radio");
    button.dataset.who = one[0];
    button.addEventListener("click", function () { if (who !== one[0]) ask(one[0] || who); });
    $("crew").append(button);
    return button;
  });
  $("crew").addEventListener("keydown", function (event) {
    const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!way) return;
    event.preventDefault();
    const now = names.indexOf(document.activeElement), next = names[(now + way + names.length) % names.length];
    next.focus();
    next.click();
  });

  /* ---------- the same words as the block below ---------- */

  let color = "";
  function sync() {
    if (who && slot() && slot().resourceId !== who) who = "";          // chosen below, with someone else
    measure();
    paintRail();
    const lit = L.shownWho();
    if (color !== L.color()) { color = L.color(); $("top").style.setProperty("--c", color); }
    document.querySelectorAll(".lamp").forEach(function (lamp) { lamp.classList.toggle("is-on", lamp.dataset.who === lit); });
    names.forEach(function (one) {
      const is = one.dataset.who === who;
      one.setAttribute("aria-checked", String(is));
      one.tabIndex = is ? 0 : -1;
      one.classList.toggle("is-off", !!one.dataset.who && L.seen.state === "ready" && !L.seen.slots.some(function (open) { return open.resourceId === one.dataset.who; }));
    });
    $("desk-when").textContent = $("when").textContent;
    $("desk-who").textContent = $("who").textContent;
    $("desk-for").textContent = $("for-what").textContent;
    $("desk-take").textContent = $("take").textContent;
    $("desk-take").setAttribute("aria-disabled", $("take").getAttribute("aria-disabled") || "false");
    $("desk-take").classList.toggle("is-wanted", $("take").classList.contains("is-wanted"));
    $("desk-time").replaceChildren.apply($("desk-time"), Array.from($("time").cloneNode(true).childNodes));
    $("day-h").textContent = "Every chair, " + S.dayWord(L.choice.date);
    if (held) return;
    const to = target();
    if (to === null) return;
    if (!started) { if (ready || saving || calm()) arrive(); else wait(); return; }
    if (Math.abs(to - at) > .01) glide(to);
  }
  /* The times are there and the film is not: after a moment the picture of that hour does. */
  let waiting = 0;
  function wait() {
    if (waiting) return;
    waiting = setTimeout(function () { if (!started) { started = true; at = target() || 660; draw(); picture(); } }, 2600);
  }

  $("desk-take").addEventListener("click", function () { $("take").click(); });
  $("desk-for").addEventListener("click", function () { $("for").click(); });
  document.addEventListener("layover:paint", sync);
  new ResizeObserver(function () { pan(); }).observe(shop);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) draw(); });
  draw();
  sync();
})();
