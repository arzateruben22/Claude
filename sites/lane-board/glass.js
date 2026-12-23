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
  const TIP = { half: 7.2, thick: 2.7 };       // half as wide and half as thick as the tip, in the box of 96 by 100
  /* The tip seen from above: a rectangle with worn corners, turned the way it is held. */
  const FOOT = Array.from({ length: 16 }, function (_, i) {
    const a = (i + 0.5) / 16 * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), round = function (n) { return Math.sign(n) * Math.pow(Math.abs(n), 0.42); };
    const u = round(c) * TIP.half, v = round(d) * TIP.thick;
    return [u * Math.cos(TILT) - v * Math.sin(TILT), u * Math.sin(TILT) + v * Math.cos(TILT)];
  });
  /* The picture, and where the glass is on it: the middle of the glass, and how tall a number on it is. style.css
     covers the box with the picture and keeps the point FOCUS in view. */
  const CAR = { w: 1680, h: 1050, middle: 456, tall: 520 }, FOCUS = 0.47;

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
    car.width = CAR.w;
    car.height = CAR.h;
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

    /* The soap goes on solid. Where the tip runs dry it leaves streaks along the way it went: those are kept on a
       sheet of their own and taken away from the solid stroke, more of them toward the end of the number. */
    function sheet() {
      const el = document.createElement("canvas"), ink = el.getContext("2d");
      el.width = canvas.width;
      el.height = canvas.height;
      const dense = canvas.width / w * spot.scale;
      ink.setTransform(dense, 0, 0, dense, spot.x * canvas.width / w, spot.y * canvas.width / w);
      ink.fillStyle = ink.strokeStyle = SOAP;
      ink.lineJoin = "round";
      return { el: el, ink: ink };
    }

    function newBrush() {
      const random = chance(11 + number * 7), all = strokeOf(number).points.length, streaks = [];
      for (let i = Math.round(16 * Math.max(1, Math.pow(spot.scale, 0.75))); i > 0; i -= 1) {
        const u = (random() * 2 - 1) * TIP.half * 1.02, v = (random() * 2 - 1) * TIP.thick * 0.8, edge = Math.pow(Math.abs(u) / TIP.half, 5);
        for (let at = random() * 60; at < all;) {
          const long = 14 + random() * 90, along = at / all, dry = 0.12 + 0.75 * along * along + 0.35 * edge;
          if (random() < dry) streaks.push({ from: Math.round(at), to: Math.min(all - 1, Math.round(at + long)), u: u, v: v, ink: Math.min(0.9, (0.25 + random() * 0.6) * (0.55 + 0.6 * along)), wide: 0.16 + random() * random() * 0.75 });
          at += long * (0.7 + random());
        }
      }
      return { solid: sheet(), streaks: sheet(), list: streaks };
    }

    /* Draws the stroke from the last point drawn up to `end`. */
    function stamp(end) {
      const points = strokeOf(number).points, all = points.length, solid = brush.solid.ink, dry = brush.streaks.ink;
      const from = done;
      if (end <= from) return;
      solid.beginPath();
      for (; done < end; done += 1) {
        const p = points[done], along = done / all;
        // Pressed harder where the marker lands, lighter as it leaves the glass. A hand is never quite even.
        const press = 0.97 + 0.03 * Math.sin(done * 0.031) + (along < 0.03 ? 0.05 : 0) - (along > 0.96 ? (along - 0.96) * 2 : 0);
        FOOT.forEach(function (f, i) { solid[i ? "lineTo" : "moveTo"](p[0] + f[0] * press, p[1] + f[1] * press); });
        solid.closePath();
      }
      solid.fill();
      for (const one of brush.list) {
        const a = Math.max(one.from, from - 1), b = Math.min(one.to, end - 1);
        if (b <= a) continue;
        const x = one.u * Math.cos(TILT) - one.v * Math.sin(TILT), y = one.u * Math.sin(TILT) + one.v * Math.cos(TILT);
        dry.globalAlpha = one.ink;
        dry.lineWidth = one.wide;
        dry.beginPath();
        dry.moveTo(points[a][0] + x, points[a][1] + y);
        for (let i = a + 1; i <= b; i += 1) dry.lineTo(points[i][0] + x, points[i][1] + y);
        dry.stroke();
      }
      pen.clearRect(0, 0, w, h);
      pen.globalCompositeOperation = "source-over";
      pen.drawImage(brush.solid.el, 0, 0, w, h);
      pen.globalCompositeOperation = "destination-out";
      pen.drawImage(brush.streaks.el, 0, 0, w, h);
      pen.globalCompositeOperation = "source-over";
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
