/* The windshield, and the number written on it in soap marker.

     const glass = SkylarkGlass(host)     host: an empty box with a width and a height set in CSS
     glass.write(3)                       writes the 3, in about a third of a second
     glass.write(3, { now: true })        the 3 is already there
     glass.clear()

   The box is redrawn when its width changes. Nothing runs once the number is written. */
(function (root) {
  "use strict";

  const SVG = "http://www.w3.org/2000/svg";
  const POOL = "#3FC9C0", NAVY = "#14254F", DEEP = "#0E1A3A", SOAP = "#FFF6E0";
  const TIME = 320;                            // milliseconds to write one number
  const TILT = -0.61;                          // the flat tip of the marker is held at 35 degrees

  /* Each number as one stroke, in a box of 96 by 100. */
  const STROKES = {
    1: "M30 26 L48 10 L48 92",
    2: "M20 32 C20 6 74 6 74 34 C74 54 34 68 20 92 L78 92",
    3: "M22 14 L72 14 L46 46 C84 44 86 92 48 92 C32 92 22 84 18 74",
    4: "M64 92 L64 8 L14 66 L84 66"
  };

  function make(name, attributes) {
    const el = document.createElementNS(SVG, name);
    for (const key in attributes) el.setAttribute(key, attributes[key]);
    return el;
  }

  const r = function (n) { return Math.round(n * 10) / 10; };

  /* The front of a car, close: roof, glass, the cowl under it. Sizes follow the box, so no line is ever stretched. */
  function drawGlass(svg, w, h) {
    while (svg.firstChild) svg.firstChild.remove();
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    const u = h / 150;
    const top = 11 * u, foot = 127 * u, bow = 9 * u, sag = 13 * u, corner = 12 * u;
    const tl = w * 0.145, tr = w * 0.855, bl = w * 0.015, br = w * 0.985;
    const slope = (tl - bl) / (foot - top);    // how far a pillar leans, per pixel down

    function shape(grow) {
      const g = grow * u;
      return "M" + r(tl + corner) + " " + r(top - g) +
        " Q" + r(w / 2) + " " + r(top - bow - g) + " " + r(tr - corner) + " " + r(top - g) +
        " Q" + r(tr + g * 0.6) + " " + r(top - g * 0.6) + " " + r(tr + corner * slope + g) + " " + r(top + corner) +
        " L" + r(br + g) + " " + r(foot + g * 0.4) +
        " Q" + r(w / 2) + " " + r(foot + sag + g) + " " + r(bl - g) + " " + r(foot + g * 0.4) +
        " L" + r(tl - corner * slope - g) + " " + r(top + corner) +
        " Q" + r(tl - g * 0.6) + " " + r(top - g * 0.6) + " " + r(tl + corner) + " " + r(top - g) + "Z";
    }

    const id = "glass-" + Math.random().toString(36).slice(2, 8);
    const clip = make("clipPath", { id: id });
    clip.append(make("path", { d: shape(0) }));
    svg.append(make("rect", { width: w, height: h, fill: POOL }));
    // The cowl and the hood line under the glass, and the rubber round it: the same paint in shade.
    // The shade runs on past both sides, for a box that stands in wider paint.
    svg.append(make("path", { d: "M-3000 " + r(foot + 5 * u) + " H0 Q" + r(w / 2) + " " + r(foot + sag + 11 * u) + " " + w + " " + r(foot + 5 * u) + " H" + (w + 3000) + " V2000 H-3000Z", fill: NAVY, opacity: 0.16 }));
    svg.append(make("path", { d: shape(3.2), fill: NAVY, opacity: 0.32 }));
    svg.append(make("path", { d: shape(0), fill: NAVY }));

    const inside = make("g", { "clip-path": "url(#" + id + ")" });
    // Two seats and the wheel, just visible through the glass.
    const seat = function (x) {
      const box = function (half, up, down, round) {
        return "M" + r(x - half * u) + " " + r(down * u) + " V" + r((up + round) * u) + " Q" + r(x - half * u) + " " + r(up * u) + " " + r(x - (half - round) * u) + " " + r(up * u) +
          " H" + r(x + (half - round) * u) + " Q" + r(x + half * u) + " " + r(up * u) + " " + r(x + half * u) + " " + r((up + round) * u) + " V" + r(down * u) + "Z";
      };
      return box(20, 47, 68, 8) + "M" + r(x - 9 * u) + " " + r(67 * u) + "h" + r(3 * u) + "v" + r(9 * u) + "h" + r(-3 * u) + "Z M" + r(x + 6 * u) + " " + r(67 * u) + "h" + r(3 * u) + "v" + r(9 * u) + "h" + r(-3 * u) + "Z" + box(34, 74, 150, 14);
    };
    inside.append(make("path", { d: seat(w * 0.235) + seat(w * 0.765), fill: DEEP, opacity: 0.7 }));
    inside.append(make("ellipse", { cx: r(w * 0.765), cy: r(foot + 4 * u), rx: r(37 * u), ry: r(31 * u), fill: NAVY, stroke: DEEP, "stroke-width": r(5 * u), "fill-opacity": 0 }));
    // The sky, in two bands.
    const band = function (a, b) {
      const lean = 74 * u;
      return "M" + r(w * a) + " 0 H" + r(w * b) + " L" + r(w * b - lean) + " " + h + " H" + r(w * a - lean) + "Z";
    };
    inside.append(make("path", { d: band(0.575, 0.715) + band(0.745, 0.775), fill: POOL, opacity: 0.16 }));
    // The mirror on its stem.
    inside.append(make("path", { d: "M" + r(w / 2 - 4 * u) + " 0 h" + r(8 * u) + " v" + r(10 * u) + " h" + r(-8 * u) + "Z", fill: DEEP }));
    inside.append(make("rect", { x: r(w / 2 - 25 * u), y: r(7 * u), width: r(50 * u), height: r(11 * u), rx: r(4.5 * u), fill: DEEP }));

    // Two wipers at rest along the foot of the glass, each a blade that follows the edge and the arm that holds it.
    const edge = function (x) { const t = x / w; return foot + 2 * sag * t * (1 - t); };
    const wipe = function (hub, tip) {
      const a = w * (hub - (hub - tip) * 0.06), b = w * tip, mid = (a + b) / 2;
      inside.append(make("path", { d: "M" + r(a) + " " + r(edge(a) - 5 * u) + " Q" + r(mid) + " " + r(2 * (edge(mid) - 6.5 * u) - (edge(a) - 5 * u + edge(b) - 7 * u) / 2) + " " + r(b) + " " + r(edge(b) - 7 * u), stroke: DEEP, "stroke-width": r(2.6 * u), "stroke-linecap": "round", fill: "none" }));
      inside.append(make("path", { d: "M" + r(w * hub) + " " + r(edge(w * hub) + 5 * u) + " L" + r(mid) + " " + r(edge(mid) - 6 * u), stroke: DEEP, "stroke-width": r(4.5 * u), "stroke-linecap": "round", fill: "none" }));
    };
    wipe(0.46, 0.08);
    wipe(0.88, 0.5);
    svg.append(clip, inside);
  }

  /* The same number always looks the same: chance comes from a fixed start. */
  function chance(seed) {
    let s = seed;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }

  const measured = {};
  function strokeOf(n) {
    if (measured[n]) return measured[n];
    const path = make("path", { d: STROKES[n] });
    const length = path.getTotalLength();
    const points = [];
    for (let t = 0; t <= length; t += 0.45) {
      const p = path.getPointAtLength(t);
      points.push([p.x, p.y]);
    }
    // The hand slows down where the line turns.
    let clock = 0;
    const when = points.map(function (p, i) {
      const a = points[Math.max(0, i - 6)], b = points[Math.min(points.length - 1, i + 6)];
      let turn = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]);
      turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) || 0;
      clock += 1 + Math.min(turn, 2) * 2.2;
      return clock;
    });
    return (measured[n] = { points: points, when: when.map(function (t) { return t / clock; }) });
  }

  /* Measuring a stroke takes a few milliseconds. Done while nobody is waiting, the first tap does not pay for it. */
  const idle = root.requestIdleCallback || function (fn) { return root.setTimeout(fn, 600); };
  (function warm(n) { if (n <= 4) idle(function () { strokeOf(n); warm(n + 1); }); })(1);

  root.SkylarkGlass = function (host) {
    const svg = make("svg", { "aria-hidden": "true", focusable: "false" });
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    host.replaceChildren(svg, canvas);
    const pen = canvas.getContext ? canvas.getContext("2d") : null;
    let w = 0, h = 0, number = null, done = 0, frame = 0, brush = null;

    function fit() {
      const nw = Math.round(host.clientWidth), nh = Math.round(host.clientHeight);
      if (!nw || !nh || (nw === w && nh === h)) return false;
      w = nw; h = nh;
      const dense = Math.min(2, root.devicePixelRatio || 1);
      canvas.width = w * dense;
      canvas.height = h * dense;
      if (pen) pen.setTransform(dense, 0, 0, dense, 0, 0);
      drawGlass(svg, w, h);
      return true;
    }

    function newBrush() {
      const random = chance(11 + number * 7);
      const scale = h * 0.00745;
      const hairs = Math.round(15 * Math.max(1, scale / 1.12));
      const list = [];
      for (let i = 0; i < hairs; i += 1) list.push({ at: (i / (hairs - 1) * 2 - 1) * 7 * scale, ink: 0.45 + random() * 0.55, wave: random() * 9 });
      return { random: random, scale: scale, hairs: list, x: w / 2 - 49 * scale, y: h * 0.51 - 51 * scale };
    }

    /* Stamps the points from the last one drawn up to `end`. */
    function stamp(end) {
      const stroke = strokeOf(number), all = stroke.points.length, b = brush;
      pen.fillStyle = SOAP;
      for (; done < end; done += 1) {
        const p = stroke.points[done], along = done / all, t = done * 0.45;
        // Pressed harder where the marker lands, lighter as it leaves the glass.
        const press = 0.9 + 0.1 * Math.sin(t * 0.05) + (along < 0.02 ? 0.12 : 0) - (along > 0.95 ? (along - 0.95) * 3 : 0);
        const wet = 0.62 + 0.42 * (1 - along);
        for (const hair of b.hairs) {
          const wander = 0.7, jx = (b.random() - 0.5) * wander, jy = (b.random() - 0.5) * wander, size = 0.6 + b.random() * 0.5;
          const dry = Math.sin(t * 0.31 + hair.wave) * Math.sin(t * 0.11 + hair.wave * 2.3);
          if (dry > wet + hair.ink - 0.6) continue;
          pen.globalAlpha = hair.ink * 0.6;
          pen.beginPath();
          pen.arc(b.x + p[0] * b.scale + Math.cos(TILT) * hair.at * press + jx, b.y + p[1] * b.scale + Math.sin(TILT) * hair.at * press + jy, size, 0, 7);
          pen.fill();
        }
      }
    }

    /* Without a canvas the number is still there, as one plain stroke. */
    function plain() {
      const scale = h * 0.00745;
      const line = make("path", { d: STROKES[number], fill: "none", stroke: SOAP, "stroke-width": 12.5, "stroke-linejoin": "round", transform: "translate(" + r(w / 2 - 49 * scale) + " " + r(h * 0.51 - 51 * scale) + ") scale(" + scale + ")" });
      svg.append(line);
    }

    function stop() { root.cancelAnimationFrame(frame); frame = 0; }

    function begin() {
      stop();
      done = 0;
      if (pen) pen.clearRect(0, 0, w, h);
      brush = newBrush();
    }

    function finish() {
      if (number === null || !w) return;
      if (!pen) return plain();
      begin();
      stamp(strokeOf(number).points.length);
    }

    function write(n, options) {
      const still = (options && options.now) || !!(root.CoreKit && root.CoreKit.still());
      fit();
      if (number === n && done && !frame) return;                // written before: it is still on the glass
      number = n;
      if (!w) return;
      if (still || !pen) return finish();
      begin();
      const stroke = strokeOf(n), all = stroke.points.length;
      let from = null;
      stamp(Math.round(all * 0.04));                             // the marker is down on the first frame
      (function tick(now) {
        if (now !== undefined) {
          if (from === null) from = now;
          const part = Math.min(1, 0.04 + (now - from) / TIME);
          let end = done;
          while (end < all && stroke.when[end] <= part) end += 1;
          stamp(part === 1 ? all : end);
          if (part === 1) { frame = 0; return; }
        }
        frame = root.requestAnimationFrame(tick);
      })();
    }

    if (root.ResizeObserver) new root.ResizeObserver(function () { if (fit() && number !== null) { stop(); finish(); } }).observe(host);

    return {
      write: write,
      clear: function () { stop(); number = null; done = 0; if (pen) pen.clearRect(0, 0, w, h); }
    };
  };
})(window);
