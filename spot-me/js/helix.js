/* Spot Me: the "This week's PRs" helix at the top of the Feed.
   A vanilla port of the liquid-glass helix carousel's CSS path: glass-rimmed sheets lift off a pile, open into a
   spiral, then tour once around and rest. Drag or swipe to turn it; arrows and keys step; Play / Pause / Replay
   controls the tour; tapping the front sheet (or Enter) opens the workout. The sheets are real new bests from the feed
   (no stock photos). Frames run only while something moves. Reduced motion (read live) snaps every move and never
   tours on its own. */

const wrap = (n, m) => ((n % m) + m) % m;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const svg = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  prev: svg("m14 6-6 6 6 6"), next: svg("m10 6 6 6-6 6"),
  play: svg("m8 5 11 7-11 7Z", 1.6), pause: svg("M8 5v14M16 5v14", 1.6), replay: svg("M4 10a8 8 0 1 1 1.3 7M4 4v6h6", 1.6),
  go: svg("M7 17 17 7M8 7h9v9", 2.4),
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6"/></svg>`,
};
const DWELL = 2600;   // ms each sheet rests in front during the tour

/** box: an empty element. items: [{ wid, who, title, pr, when, sample?, more? }]. Returns { destroy }. */
export function mountHelix(box, items, { esc, label = "This week's PRs" } = {}) {
  const n = items.length;
  box.innerHTML = `<div class="hx-head"><h2 class="hx-label">${esc(label)}</h2>
      <span class="small muted hx-hint"><span class="hx-hint-fine">Drag or arrow keys · click to open</span><span class="hx-hint-coarse">Swipe · tap to open</span></span></div>
    <div class="hx-scene" tabindex="0" role="group" aria-roledescription="carousel" aria-label="${esc(label)}">
      <div class="hx-floor" aria-hidden="true"></div>
      ${items.map((it, i) => `<figure class="hx-sheet" data-i="${i}" data-wid="${esc(it.wid)}">
        <p class="hx-pr">${ICON.trophy}<b>PR</b>${it.more > 0 ? `<span class="hx-more">+${Number(it.more)} more</span>` : ""}${it.sample ? `<span class="pill pill-xs">Sample</span>` : ""}</p>
        <p class="hx-big">${esc(it.pr)}</p>
        <p class="hx-who"><b>${esc(it.who)}</b> · ${esc(it.when)}</p>
        <p class="hx-title">${esc(it.title)}</p>
        <span class="hx-go" aria-hidden="true">${ICON.go}</span>
        <button type="button" class="hx-open" data-wact="open" tabindex="-1"><span class="sr-only">Open ${esc(it.who)}'s ${esc(it.title)}</span></button>
      </figure>`).join("")}
    </div>
    <p class="sr-only hx-status" aria-live="polite"></p>
    <div class="hx-controls" role="group" aria-label="PR controls">
      <button type="button" data-hx="-1" aria-label="Previous PR" title="Previous PR">${ICON.prev}</button>
      <span class="hx-count"></span>
      <button type="button" data-hx="1" aria-label="Next PR" title="Next PR">${ICON.next}</button>
      ${n > 1 ? `<button type="button" class="hx-play" data-hx-play></button>` : ""}
    </div>`;
  const $ = (s) => box.querySelector(s);
  const scene = $(".hx-scene"), sheets = [...box.querySelectorAll(".hx-sheet")], count = $(".hx-count"), status = $(".hx-status"), play = $(".hx-play");
  const mq = matchMedia("(prefers-reduced-motion: reduce)");
  let reduce = mq.matches;

  // pose: position (which sheet is in front, fractional while turning), lift (off the pile), open (spiral spread)
  const pose = { position: 0, lift: reduce ? 1 : 0, open: reduce ? 1 : 0 };
  let target = 0, opened = reduce, seen = reduce, introT = 0, frame = 0, last = 0, visible = false, active = -1, drag = null;
  let mode = "ready", tourTimer = 0, toured = 0, hover = false, cardW = 0, liftShown = -1;   // mode: ready | playing | paused | complete

  function setMode(m) {
    mode = m; box.dataset.mode = m;
    clearTimeout(tourTimer); tourTimer = 0;
    if (play) {
      const name = m === "playing" ? "Pause the tour" : m === "complete" ? "Replay the tour" : "Play the tour";
      play.innerHTML = ICON[m === "playing" ? "pause" : m === "complete" ? "replay" : "play"];
      play.setAttribute("aria-label", name); play.title = name;
    }
    if (m === "playing") queue();
  }
  const queue = (ms = DWELL) => { clearTimeout(tourTimer); tourTimer = setTimeout(advance, ms); };
  const held = () => hover || !!drag || document.activeElement === scene;   // someone is reading it: the tour waits
  function advance() {
    tourTimer = 0;
    if (mode !== "playing" || !visible || document.hidden) return;          // wake() queues it again
    if (held()) return queue(800);
    goTo(Math.round(target) + 1, false);
    if (++toured >= n) { toured = 0; setMode("complete"); } else queue();   // one lap, then rest on the first sheet
  }
  /** the one way the helix moves: snaps under reduced motion, eases otherwise; user moves are read out */
  function goTo(v, user) {
    target = v;
    if (user) announce();
    if (reduce) { pose.position = target; render(); } else wake();
  }
  const pause = () => { if (mode === "playing" || mode === "ready") setMode("paused"); };
  const step = (d) => { pause(); goTo(Math.round(target) + d, true); };
  function announce() {
    const i = wrap(Math.round(target), n), it = items[i];
    status.textContent = `PR ${i + 1} of ${n}: ${it.who}, ${it.pr}, ${it.when}`;
  }

  function render() {
    const w = scene.clientWidth, h = scene.clientHeight;
    const card = Math.min(w * (w < 300 ? 0.7 : 0.62), 280), turn = 0.9;
    if (card !== cardW) { cardW = card; scene.style.setProperty("--hx-w", card + "px"); }   // one write per size change, not 8 a frame
    const front = wrap(Math.round(pose.position), n);
    if (front !== active) {
      active = front;
      count.textContent = `${String(front + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`;
      count.setAttribute("aria-label", `PR ${front + 1} of ${n}`);
      sheets.forEach((el, i) => { if (i === front) el.removeAttribute("aria-hidden"); else el.setAttribute("aria-hidden", "true"); });   // one slide for screen readers
    }
    const { lift, open } = pose;
    sheets.forEach((el, i) => {
      const slot = wrap(i - pose.position + n / 2, n) - n / 2;
      const angle = slot * turn, depth = Math.cos(angle);
      const rank = wrap(i - front, n);
      // the resting pile → lifted sheaf → a spiral turning around a drum
      const x = (1 - open) * (1 - lift) * w * 0.08 + open * Math.sin(angle) * card * 0.72;
      const y = (1 - open) * ((1 - lift) * h * 0.16 + rank * 1.4) - open * slot * 16;
      el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) rotateX(${(1 - lift) * 62}deg) rotateY(${Math.sin(angle) * open * 58}deg) scale(${0.84 + open * depth * 0.14})`;
      el.style.zIndex = String(1000 + Math.round(depth * 800 * open) - rank);
      const outside = Math.min(2.4, n / 2);
      el.style.opacity = String(1 - open * smooth(Math.max(0.55, outside - 0.9), outside, Math.abs(slot)));
      el.classList.toggle("is-front", i === front && open > 0.9);
      el.style.setProperty("--hx-far", String(open * smooth(0.4, 2, Math.abs(slot))));
    });
    if (lift !== liftShown) { liftShown = lift; box.style.setProperty("--hx-lift", String(lift)); }
  }
  function tick(now) {
    frame = 0;
    const dt = last ? Math.min(0.09, (now - last) / 1000) : 0; last = now;
    let moving = false;
    if (!opened && seen) {                                                    // lift off the pile, only once it can be seen
      introT += dt; moving = true;
      pose.lift = smooth(0, 0.35, introT); pose.open = smooth(0.12, 0.7, introT);
      if (introT >= 0.7) { opened = true; pose.lift = pose.open = 1; if (mode === "ready" && n > 1) setMode("playing"); }
    } else if (!drag?.moved) {
      const d = target - pose.position;
      if (Math.abs(d) > 0.0005) { pose.position += d * (1 - Math.exp(-dt * 9)); moving = true; }
      else pose.position = target;
    }
    render();
    if (moving && visible) frame = requestAnimationFrame(tick); else last = 0;   // nothing moving: no frames
  }
  const wake = () => {
    if (!visible || document.hidden) return;
    if (!frame && !(opened && pose.position === target)) frame = requestAnimationFrame(tick);
    if (mode === "playing" && !tourTimer) queue();
  };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; last = 0; clearTimeout(tourTimer); tourTimer = 0; };

  box.querySelector(".hx-controls").addEventListener("click", (e) => {
    const b = e.target.closest("[data-hx]"); if (b) return step(Number(b.dataset.hx));
    if (!e.target.closest("[data-hx-play]")) return;
    if (mode === "playing") return setMode("paused");
    toured = 0; setMode("playing"); queue(350);                               // play / replay answers right away
  });
  scene.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    // preventDefault: otherwise the same key press lands on the opened sheet's Close button and shuts it again
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (e.repeat) return; pause(); sheets[active]?.querySelector(".hx-open").click(); }
  });
  scene.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hover = true; });   // mouse only: iOS hover sticks
  scene.addEventListener("pointerleave", () => { hover = false; });
  scene.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pose.position, moved: false };
  });
  scene.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) { if (Math.abs(dy) > 10) drag = null; return; }   // vertical: let the page scroll
      drag.moved = true; pause(); scene.setPointerCapture(e.pointerId);
    }
    pose.position = drag.from + dx / Math.max(90, Math.min(cardW * 0.56, 220));   // the sheet stays under the finger at every width
    target = pose.position; render();
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved; drag = null;
    if (moved) return goTo(Math.round(pose.position), true);
    const hit = e.target.closest(".hx-sheet");                                // a tap
    if (!hit) return;
    const i = Number(hit.dataset.i);
    pause();
    if (i === active) hit.querySelector(".hx-open").click();                  // front sheet: open the workout
    else goTo(Math.round(target) + (wrap(i - active + n / 2, n) - n / 2), true);
  };
  scene.addEventListener("pointerup", end);
  scene.addEventListener("pointercancel", (e) => { if (drag && e.pointerId === drag.id) { drag = null; goTo(Math.round(pose.position), false); } });
  scene.addEventListener("click", (e) => { if (!e.target.closest(".hx-open")) e.stopPropagation(); }, true);   // only real opens reach the feed

  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (en.intersectionRatio >= 0.6) seen = true;
    if (visible) wake(); else stop();
  }, { threshold: [0, 0.6], rootMargin: "0px 0px -64px 0px" });             // the phone's bottom bar covers the last 64px
  io.observe(scene);
  const ro = new ResizeObserver(render); ro.observe(scene);
  const vis = () => { if (document.hidden) stop(); else wake(); };
  document.addEventListener("visibilitychange", vis);
  const onMq = () => {                                                        // the setting can change while the app is open
    reduce = mq.matches; if (!reduce) return;
    stop(); opened = seen = true; pose.lift = pose.open = 1; pose.position = target = Math.round(target);
    if (mode === "playing") setMode("paused");
    render();
  };
  mq.addEventListener("change", onMq);
  setMode("ready"); render();
  return { destroy() { stop(); io.disconnect(); ro.disconnect(); mq.removeEventListener("change", onMq); document.removeEventListener("visibilitychange", vis); box.innerHTML = ""; } };
}
