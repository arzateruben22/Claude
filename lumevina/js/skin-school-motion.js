/* Lumevina Skin School: motion figures (docs/skin-school/figures/motion/README.md). Private working copy.
 *
 * Plain ES2017, no dependencies, nothing fetched, nothing stored. It upgrades every <figure class="sk-motion"> on the
 * page, written by scripts/skin-school-motion.mjs. Without this script the figure is already whole: a still frame
 * (the poster), its stages as a numbered list, a caption.
 *
 * What it adds to a figure:
 *   a Play / Pause / Replay button · a slider the student drags (a real <input type="range">) · the stage names as buttons ·
 *   the sentence for the stage on show, in a polite live region.
 * How the drawing moves: every animation inside the SVG is paused and reads one custom property, --t, from 0 to 1.
 * This script only ever sets --t on the <figure>. Dragging on the drawing itself does nothing, so a thumb scrolling
 * the page over a figure scrolls the page.
 * By itself a figure plays through once, the first time half of the drawing is in view, and comes to rest on its
 * poster. It never loops. With "reduce motion" set it does not play by itself and the stage buttons jump; the slider
 * and the Play button still work, because then the student is the one moving it.
 * A figure whose data says "drive": "scroll" follows its own place in the window instead, until the student takes a
 * control; with "reduce motion" set it is an ordinary figure with a slider.
 *
 * window.SkinSchoolMotion
 *   mount(figure)     upgrade one <figure class="sk-motion">; returns its controller, or null if it has no stage data.
 *                     Safe to call twice. Controller: play() pause() seek(t) stage(i) t() playing() data
 *   mountAll(root)    upgrade every figure inside root (the document, by default); called once at load
 */
(function () {
  "use strict";
  var win = window, doc = document;
  if (win.SkinSchoolMotion) return;

  var WORDS = { play: "Play", pause: "Pause", again: "Replay", slider: "Move through the drawing", stages: "Stages", stage: "Stage {n} of {N}: {label}", controls: "Controls for the drawing: {title}" };
  var media = win.matchMedia ? win.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var mounted = [], uid = 0;

  function still() { return !!(media && media.matches); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function ease(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function make(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fill(s, o) { return s.replace(/\{(\w+)\}/g, function (m, k) { return o[k] == null ? "" : o[k]; }); }

  /* the stage data the builder wrote inside the drawing: <metadata class="skm-data">{…}</metadata> */
  function readData(fig) {
    var m = fig.querySelector("metadata.skm-data"), d = null;
    try { d = JSON.parse(m.textContent); } catch (e) { return null; }
    if (!d || !Array.isArray(d.stages)) return null;
    var stages = d.stages.filter(function (s) { return s && typeof s.t === "number" && s.label && s.say; })
      .map(function (s) { return { t: clamp(s.t, 0, 1), label: String(s.label), say: String(s.say) }; })
      .sort(function (a, b) { return a.t - b.t; });
    if (stages.length < 2) return null;
    return {
      name: String(d.name || fig.getAttribute("data-motion") || ""), title: String(d.title || ""),
      seconds: clamp(typeof d.seconds === "number" ? d.seconds : 6, 2, 12),
      poster: clamp(typeof d.poster === "number" ? d.poster : 1, 0, 1),
      drive: d.drive === "scroll" ? "scroll" : "scrub", autoplay: d.autoplay !== false, stages: stages
    };
  }

  function mount(fig) {
    if (!fig || fig.nodeType !== 1) return null;
    if (fig.__skMotion) return fig.__skMotion;
    var stage = fig.querySelector(".sk-motion-stage"), data = readData(fig);
    if (!stage || !data) return null;
    var stages = data.stages, N = stages.length, id = "sk-motion-" + (++uid);

    /* ── the controls ── */
    var ui = make("div", "sk-motion-ui");
    ui.setAttribute("role", "group");
    ui.setAttribute("aria-label", fill(WORDS.controls, { title: data.title }));
    var bar = make("div", "sk-motion-bar");
    var playBtn = make("button", "sk-motion-play", WORDS.play);
    playBtn.type = "button";
    var range = make("input", "sk-motion-scrub");
    range.type = "range"; range.id = id + "-t"; range.min = "0"; range.max = "1000"; range.step = "1";
    range.setAttribute("aria-label", WORDS.slider);
    bar.appendChild(playBtn); bar.appendChild(range);
    var list = make("ol", "sk-motion-stages");
    list.setAttribute("aria-label", WORDS.stages);
    list.setAttribute("data-n", String(N));
    list.style.setProperty("--sk-motion-n", String(N));
    var goBtns = stages.map(function (s, i) {
      var li = make("li"), b = make("button", "sk-motion-go");
      b.type = "button";
      b.appendChild(make("span", "sk-motion-n", String(i + 1)));
      b.appendChild(doc.createTextNode(" "));
      b.appendChild(make("span", "sk-motion-l", s.label));
      b.addEventListener("click", function () { take(); go(i); });
      li.appendChild(b); list.appendChild(li);
      return b;
    });
    var says = make("div", "sk-motion-says");
    stages.forEach(function (s) { var g = make("p", "", s.say); g.setAttribute("aria-hidden", "true"); says.appendChild(g); });
    var say = make("p", "sk-motion-say");
    say.setAttribute("aria-live", "off"); say.setAttribute("aria-atomic", "true");
    says.appendChild(say);
    ui.appendChild(bar); ui.appendChild(list); ui.appendChild(says);
    stage.parentNode.insertBefore(ui, stage.nextSibling);
    fig.classList.add("sk-motion--live");

    /* ── state ── */
    var t = data.poster, cur = -1, playing = false, raf = 0, last = 0, tween = null;
    var mine = false;        // the student has taken a control
    var played = false;      // it has been played at least once, so the button at the last frame reads Replay
    var auto = "no";         // "wait": will play once when seen · "run": playing by itself · "no": done, or never
    var timer = 0, seen = null, scrolling = false, scrollRaf = 0, onScreen = false;

    function nearest(v) {
      var best = 0, i;
      for (i = 1; i < N; i++) if (v >= (stages[i - 1].t + stages[i].t) / 2) best = i;
      return best;
    }
    function draw(v, fromSlider) {
      t = clamp(v, 0, 1);
      fig.style.setProperty("--t", String(Math.round(t * 10000) / 10000));
      if (!fromSlider) range.value = String(Math.round(t * 1000));
      var i = nearest(t);
      if (i !== cur) {
        cur = i;
        goBtns.forEach(function (b, k) { if (k === i) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
        say.textContent = stages[i].say;
        range.setAttribute("aria-valuetext", fill(WORDS.stage, { n: i + 1, N: N, label: stages[i].label }));
      }
      face();
    }
    function face() { var w = playing ? WORDS.pause : t >= 0.999 && played ? WORDS.again : WORDS.play; if (playBtn.textContent !== w) playBtn.textContent = w; }
    function halt() {
      playing = false; tween = null; last = 0;
      if (raf) { win.cancelAnimationFrame(raf); raf = 0; }
      if (timer) { win.clearTimeout(timer); timer = 0; }
      face();
    }
    /* the student's own hand: from here on nothing moves unless they move it, and the sentence is announced */
    function take() {
      auto = "no"; scrolling = false;
      if (seen) { seen.disconnect(); seen = null; }
      if (!mine) { mine = true; fig.classList.add("sk-motion--driven"); say.setAttribute("aria-live", "polite"); }
    }
    function frame(now) {
      raf = 0;
      if (tween) {
        var p = clamp((now - tween.t0) / tween.ms, 0, 1);
        draw(tween.from + (tween.to - tween.from) * ease(p));
        if (p >= 1) { var done = tween.done; tween = null; if (done) done(); return; }
      } else if (playing) {
        if (last) draw(t + Math.min(now - last, 80) / (data.seconds * 1000));
        last = now;
        if (t >= 1) { playing = false; last = 0; face(); ended(); return; }
      } else return;
      raf = win.requestAnimationFrame(frame);
    }
    function play() {
      halt();
      if (t >= 0.999) draw(0);
      playing = true; played = true; face();
      raf = win.requestAnimationFrame(frame);
    }
    function glide(to, ms, done) {
      halt();
      if (Math.abs(to - t) < 0.0005) { draw(to); if (done) done(); return; }
      tween = { from: t, to: to, ms: ms, t0: win.performance.now(), done: done || null };
      raf = win.requestAnimationFrame(frame);
    }
    function go(i) {
      var to = stages[clamp(i, 0, N - 1)].t;
      if (still()) { halt(); draw(to); return; }
      glide(to, clamp(Math.abs(to - t) * data.seconds * 600, 280, 1500));
    }
    /* after the one play-through that starts by itself: come to rest on the poster */
    function ended() {
      if (auto !== "run") return;
      auto = "no";
      if (Math.abs(data.poster - 1) < 0.005) return;
      timer = win.setTimeout(function () { timer = 0; if (!mine) glide(data.poster, 700); }, 500);
    }

    /* ── the student's controls ── */
    playBtn.addEventListener("click", function () { take(); if (playing) halt(); else play(); });
    range.addEventListener("input", function () { take(); halt(); draw(+range.value / 1000, true); });
    range.addEventListener("keydown", function (e) {
      // arrow keys move two hundredths of the way; Page Up and Page Down move a stage; Home and End are the browser's own
      var k = e.key, step = k === "ArrowRight" || k === "ArrowUp" ? 0.02 : k === "ArrowLeft" || k === "ArrowDown" ? -0.02 : 0;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (step) { e.preventDefault(); take(); halt(); draw(Math.round((t + step) * 50) / 50); }
      else if (k === "PageUp" || k === "PageDown") {
        e.preventDefault(); take(); halt();
        var i = nearest(t), at = stages[i].t;
        if (k === "PageUp") draw(stages[at > t + 0.0005 ? i : Math.min(i + 1, N - 1)].t);
        else draw(stages[at < t - 0.0005 ? i : Math.max(i - 1, 0)].t);
      }
    });

    /* ── by itself: once, when half of the drawing is first in view ── */
    function half(entry) {
      if (!entry.isIntersecting) return false;
      var view = entry.rootBounds ? entry.rootBounds.height : (win.innerHeight || 0);
      return entry.intersectionRatio >= 0.5 || (view > 0 && entry.intersectionRect.height >= view * 0.5);
    }
    function scrollT() {
      var r = stage.getBoundingClientRect(), view = win.innerHeight || doc.documentElement.clientHeight || 1;
      return clamp((view * 0.85 - (r.top + r.height / 2)) / (view * 0.5), 0, 1);
    }
    function onScroll() {
      if (!scrolling || !onScreen || scrollRaf) return;
      scrollRaf = win.requestAnimationFrame(function () { scrollRaf = 0; if (scrolling && onScreen && !still()) draw(scrollT()); });
    }
    function begin() {
      if (!("IntersectionObserver" in win) || still()) return;
      if (data.drive === "scroll") {
        scrolling = true;
        seen = new win.IntersectionObserver(function (es) { onScreen = es[es.length - 1].isIntersecting; onScroll(); }, { threshold: 0 });
        seen.observe(stage);
        win.addEventListener("scroll", onScroll, { passive: true });
        win.addEventListener("resize", onScroll, { passive: true });
        draw(scrollT());
        return;
      }
      if (!data.autoplay) return;
      auto = "wait";
      draw(0);               // wait on the first frame, so the play-through does not open with a jump
      var inView = false;
      seen = new win.IntersectionObserver(function (es) {
        inView = half(es[es.length - 1]);
        if (auto !== "wait" || !inView || timer) return;
        // half a second in view before it starts: a figure scrolled straight past keeps its one play-through
        timer = win.setTimeout(function () {
          timer = 0;
          if (auto !== "wait" || mine || !inView) return;
          if (seen) { seen.disconnect(); seen = null; }
          if (still() || doc.hidden) { auto = "no"; draw(data.poster); return; }
          auto = "run"; play();
        }, 500);
      }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
      seen.observe(stage);
    }

    var api = {
      data: data, figure: fig,
      play: function () { take(); play(); },
      pause: function () { halt(); },
      seek: function (v) { take(); halt(); draw(+v || 0); },
      stage: function (i) { take(); go(i); },
      t: function () { return t; },
      playing: function () { return playing; },
      /* for the page: stop whatever is moving. toPoster also puts an untouched figure back on its poster. */
      rest: function (toPoster) { halt(); auto = "no"; scrolling = false; if (seen) { seen.disconnect(); seen = null; } if (toPoster && !mine) draw(data.poster); }
    };
    fig.__skMotion = api;
    mounted.push(api);
    draw(data.poster);
    begin();
    return api;
  }

  function mountAll(root) {
    var out = [], list = (root || doc).querySelectorAll(".sk-motion"), i;
    for (i = 0; i < list.length; i++) { var c = mount(list[i]); if (c) out.push(c); }
    return out;
  }

  /* "reduce motion" switched on while the page is open, or the page is about to be printed: everything stops */
  function restAll(toPoster) { mounted.forEach(function (c) { c.rest(toPoster); }); }
  if (media) {
    var onMedia = function () { if (media.matches) restAll(true); };
    if (media.addEventListener) media.addEventListener("change", onMedia); else if (media.addListener) media.addListener(onMedia);
  }
  win.addEventListener("beforeprint", function () { mounted.forEach(function (c) { c.pause(); }); });

  win.SkinSchoolMotion = { mount: mount, mountAll: mountAll };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", function () { mountAll(doc); });
  else mountAll(doc);
})();
