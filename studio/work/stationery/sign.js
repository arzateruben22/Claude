/* A signature, written with a finger and kept as strokes: the way it was made, not a picture of it.

     const pad = Marchbank.sign.pad(canvas, onFirst)     draws while the finger moves -> { strokes(), clear(), isEmpty() }
     Marchbank.sign.draw(svg, strokes)                   puts it on a card -> { write(), whole(), stop() }

   strokes: [[[x, y], ...], ...], whole numbers from 0 to 1000 across and down the pad. That is the shape the core keeps
   (at most 40 strokes and 800 points). The points are taken at even steps of time, so how far apart they lie says how
   fast the hand went there, and the line can be as thin or as wide as it was, wherever it is drawn. */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank = root.Marchbank || {};
  const WIDE = 270, TALL = 120;          // the pad, in its own units
  const THICK = 3.2, THIN = 1.4;
  const GOAL = 160, MOST = 800, STROKES = 40;
  const NS = "http://www.w3.org/2000/svg";

  /* px per millisecond -> how wide the line is there. */
  function widthAt(speed) { return Math.max(THIN, Math.min(THICK, THICK - speed * 1.9)); }

  function between(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }

  /* ---------- writing ---------- */

  function pad(canvas, onFirst) {
    const ink = canvas.getContext("2d");
    let strokes = [], now = null, wide = THICK * .75, scale = 1;

    function fit() {
      const box = canvas.getBoundingClientRect(), dense = Math.min(3, root.devicePixelRatio || 1);
      if (!box.width) return;
      canvas.width = Math.round(box.width * dense);
      canvas.height = Math.round(box.height * dense);
      scale = canvas.width / WIDE;
      ink.setTransform(scale, 0, 0, scale, 0, 0);
      ink.lineCap = ink.lineJoin = "round";
      ink.strokeStyle = ink.fillStyle = getComputedStyle(canvas).color;
      strokes.forEach(redraw);
    }

    function redraw(stroke) {
      wide = THICK * .75;
      if (stroke.length === 1) dot(stroke[0]);
      for (let i = 1; i < stroke.length; i += 1) piece(stroke, i);
    }
    function dot(p) { ink.beginPath(); ink.arc(p.x, p.y, 1.5, 0, 7); ink.fill(); }

    /* From the middle of the last piece to the middle of this one, bent at the point between them. */
    function piece(stroke, i) {
      const a = stroke[Math.max(0, i - 2)], b = stroke[i - 1], c = stroke[i];
      const from = i === 1 ? b : between(a, b), to = between(b, c);
      const speed = Math.hypot(c.x - b.x, c.y - b.y) / Math.max(1, c.t - b.t);
      wide += (widthAt(speed) - wide) * .35;
      ink.lineWidth = wide;
      ink.beginPath();
      ink.moveTo(from.x, from.y);
      ink.quadraticCurveTo(b.x, b.y, to.x, to.y);
      ink.stroke();
    }

    function place(event) {
      const box = canvas.getBoundingClientRect();
      return { x: Math.max(0, Math.min(WIDE, (event.clientX - box.left) / box.width * WIDE)),
        y: Math.max(0, Math.min(TALL, (event.clientY - box.top) / box.height * TALL)), t: event.timeStamp };
    }

    // A quick last stroke counts as a flick for the browser, and it then swallows the tap on "Use this" that follows.
    canvas.addEventListener("touchstart", function (event) { event.preventDefault(); }, { passive: false });
    canvas.addEventListener("pointerdown", function (event) {
      if (event.button || now || strokes.length >= STROKES) return;
      event.preventDefault();
      try { canvas.setPointerCapture(event.pointerId); } catch (none) { /* a pointer made by a script */ }
      if (!strokes.length && onFirst) onFirst();
      now = { id: event.pointerId, points: [place(event)] };
      wide = THICK * .75;
      strokes.push(now.points);
      dot(now.points[0]);
    });
    canvas.addEventListener("pointermove", function (event) {
      if (!now || event.pointerId !== now.id) return;
      const all = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
      (all.length ? all : [event]).forEach(function (one) {
        const p = place(one), last = now.points[now.points.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) < .6) return;
        now.points.push(p);
        piece(now.points, now.points.length - 1);
      });
    });
    function lift(event) { if (now && event.pointerId === now.id) now = null; }
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);

    const watch = new ResizeObserver(fit);
    watch.observe(canvas);
    fit();

    return {
      isEmpty: function () { return !strokes.length; },
      clear: function () { strokes = []; now = null; ink.clearRect(0, 0, WIDE, TALL); },
      strokes: function () { return thin(strokes); },
      end: function () { watch.disconnect(); }
    };
  }

  /* Points at even steps of time, about GOAL of them for the whole signature. */
  function thin(strokes) {
    const length = strokes.reduce(function (sum, s) { return sum + s[s.length - 1].t - s[0].t; }, 0);
    const goal = Math.min(MOST - STROKES * 2, GOAL);
    const step = Math.max(12, length / goal);
    return strokes.map(function (stroke) {
      const out = [stroke[0]], last = stroke[stroke.length - 1];
      let i = 1;
      for (let t = stroke[0].t + step; t < last.t; t += step) {
        while (i < stroke.length - 1 && stroke[i].t < t) i += 1;
        const a = stroke[i - 1], b = stroke[i], part = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
        out.push({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });
      }
      if (stroke.length > 1) out.push(last);
      return out.map(function (p) { return [Math.round(p.x / WIDE * 1000), Math.round(p.y / TALL * 1000)]; });
    });
  }

  /* ---------- on a card ---------- */

  function draw(svg, strokes) {
    svg.setAttribute("viewBox", "0 0 " + WIDE + " " + TALL);
    svg.setAttribute("class", "ink");
    svg.replaceChildren();
    const lines = (Array.isArray(strokes) ? strokes : []).map(function (stroke) {
      return stroke.map(function (p) { return { x: p[0] / 1000 * WIDE, y: p[1] / 1000 * TALL }; });
    });
    // The usual gap between two points stands for the usual speed of this hand.
    const gaps = lines.flatMap(function (s) { return s.slice(1).map(function (p, i) { return Math.hypot(p.x - s[i].x, p.y - s[i].y); }); });
    const usual = gaps.length ? gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length : 1;
    const pieces = [];
    lines.forEach(function (stroke) {
      let wide = THICK * .75;
      if (stroke.length === 1) return add("M" + spot(stroke[0]) + "l.01 0", 3, 0);
      for (let i = 1; i < stroke.length; i += 1) {
        const b = stroke[i - 1], c = stroke[i], last = i === stroke.length - 1;
        const from = i === 1 ? b : between(stroke[i - 2], b), to = last ? c : between(b, c);
        const gap = Math.hypot(c.x - b.x, c.y - b.y);
        wide += (widthAt(gap / Math.max(.5, usual) * .5) - wide) * .4;
        add("M" + spot(from) + "Q" + spot(b) + " " + spot(to), wide, gap);
      }
    });
    function spot(p) { return p.x.toFixed(1) + " " + p.y.toFixed(1); }
    function add(d, wide, gap) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke-width", wide.toFixed(2));
      path.setAttribute("pathLength", "1");
      svg.appendChild(path);
      pieces.push({ path: path, gap: gap });
    }

    let stop = function () {};
    function show(upTo) {                              // the first upTo pieces, the last of them in part
      pieces.forEach(function (one, i) {
        const part = Math.max(0, Math.min(1, upTo - i));
        one.path.style.visibility = part ? "" : "hidden";
        one.path.style.strokeDasharray = part && part < 1 ? "1 1" : "";
        one.path.style.strokeDashoffset = part && part < 1 ? String(1 - part) : "";
      });
    }
    return {
      /* Once, in the order it was made. */
      write: function () {
        stop();
        const ms = Math.min(1400, 350 + pieces.length * 9);
        stop = root.CoreKit ? root.CoreKit.ease(ms, function (t) { show(t * pieces.length); }, function (t) { return t; }) : function () {};
        if (!root.CoreKit) show(pieces.length);
      },
      whole: function () { stop(); show(pieces.length); },
      blank: function () { stop(); show(0); }
    };
  }

  Marchbank.sign = { pad: pad, draw: draw };
})(window);
