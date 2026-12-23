/* The windshield of the yellow car, and the number written on it in soap marker.

     const glass = SkylarkGlass(host)     host: an empty box with a width and a height set in CSS
     glass.write(3)                       writes the 3, in about a third of a second
     glass.write(3, { now: true })        the 3 is already there
     glass.clear()

   The car is a picture, img/glass.webp. The number is drawn here, again whenever the width of the box changes.
   Nothing runs once the number is written. */
(function (root) {
  "use strict";

  const SVG = "http://www.w3.org/2000/svg";
  const SOAP = "#FFF9EA";
  const TIME = 420;                            // milliseconds to write one number
  const TILT = -0.61;                          // the flat tip of the marker is held at 35 degrees
  /* The picture, and where the glass is on it: the middle of the glass, and how tall a number on it is. style.css
     covers the box with the picture and keeps the point FOCUS in view. */
  const CAR = { w: 1680, h: 1050, middle: 482, tall: 480 }, FOCUS = 0.47;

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
    const car = document.createElement("img"), canvas = document.createElement("canvas");
    car.src = "img/glass.webp";
    car.alt = "";
    car.width = 1680;
    car.height = 1050;
    car.decoding = "async";
    canvas.setAttribute("aria-hidden", "true");
    host.replaceChildren(car, canvas);
    const pen = canvas.getContext ? canvas.getContext("2d") : null;
    let w = 0, h = 0, spot = null, number = null, done = 0, frame = 0, brush = null;

    function fit() {
      const nw = Math.round(host.clientWidth), nh = Math.round(host.clientHeight);
      if (!nw || !nh || (nw === w && nh === h)) return false;
      w = nw; h = nh;
      const dense = Math.min(2, root.devicePixelRatio || 1);
      canvas.width = w * dense;
      canvas.height = h * dense;
      if (pen) pen.setTransform(dense, 0, 0, dense, 0, 0);
      const zoom = Math.max(w / CAR.w, h / CAR.h), scale = Math.min(CAR.tall / 100 * zoom, h * 0.0078);
      const middle = (h - CAR.h * zoom) * FOCUS + CAR.middle * zoom;
      spot = { scale: scale, x: w / 2 - 49 * scale, y: Math.min(Math.max(middle, 54 * scale), h - 54 * scale) - 51 * scale };
      return true;
    }

    function newBrush() {
      const random = chance(11 + number * 7);
      const scale = spot.scale;
      const hairs = Math.round(15 * Math.max(1, scale / 1.12));
      const list = [];
      for (let i = 0; i < hairs; i += 1) list.push({ at: (i / (hairs - 1) * 2 - 1) * 7 * scale, ink: 0.45 + random() * 0.55, wave: random() * 9 });
      return { random: random, scale: scale, hairs: list, x: spot.x, y: spot.y };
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
      const line = make("path", { d: STROKES[number], fill: "none", stroke: SOAP, "stroke-width": 12.5, "stroke-linejoin": "round", transform: "translate(" + r(spot.x) + " " + r(spot.y) + ") scale(" + spot.scale + ")" });
      const svg = make("svg", { "aria-hidden": "true", focusable: "false", viewBox: "0 0 " + w + " " + h });
      svg.append(line);
      host.replaceChildren(car, svg);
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
