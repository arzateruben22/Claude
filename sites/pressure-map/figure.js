/* The figure that gives under a finger.

     const body = window.pressable(box, view, marks);     box: the element with the canvas and the outlines in it
     body.set({ neck: "firm", feet: "avoid" });           what is marked. Moves there from wherever it is now
     body.press("neck", x, y, "firm", 0.7);               a finger is on it, at x, y in the drawing, with 0.7 of the full
                                                          push. Call again as it moves
     body.release();                                      the finger is gone
     body.fit();                                          after the box was shown or changed its size

     window.drawSpot(spot, mark);                         the therapist's sign itself, on its own color
     window.smallMap(question, marks);                    the marked sides as a small still drawing with its names, or null

   The canvas lies under the outlines, which are SVG and stay sharp. It holds the white of the body, the yellow round a
   mark and the contour lines. Pressing moves the lines and nothing else, so it draws only the shapes that are moving,
   and nothing at all while everything is at rest. Under reduced motion every change is one drawing. */
(function (root) {
  "use strict";

  const WIDTH = 390, HEIGHT = 500;
  const INK = "#1B1D1F", WHITE = "#FBFCFD";
  const STEP = 3.6;             // from one contour line to the next. Drawn small, every other line is left out
  const BOW = 4;                // how round a part looks

  // The spring of the lines: there in 260 ms, six percent too far, then still. Letting go is quicker and does not swing.
  const DOWN = { pull: 16.5, damp: 0.667 }, UP = { pull: 26, damp: 1 }, FOLLOW = { pull: 60, damp: 1 }, HOME = { pull: 20, damp: 1 };

  function still() {
    return !!(root.CoreKit && root.CoreKit.still && root.CoreKit.still());
  }

  /* "#F6D568" -> [246, 213, 104] */
  function numbers(hex) {
    return [1, 3, 5].map(function (at) { return parseInt(hex.slice(at, at + 2), 16); });
  }

  /* Every closed outline of a part is a shape of its own: a left arm is two of them. */
  function shapesOf(part) {
    return part.d.split("Z").filter(Boolean).map(function (d) {
      const all = d.match(/[\d.]+/g).map(Number);
      const xs = all.filter(function (n, i) { return i % 2 === 0; });
      const ys = all.filter(function (n, i) { return i % 2 === 1; });
      const left = Math.min.apply(null, xs), right = Math.max.apply(null, xs);
      const top = Math.min.apply(null, ys), bottom = Math.max.apply(null, ys);
      const at = part.at.find(function (p) { return p[0] > left && p[0] < right && p[1] > top && p[1] < bottom; }) || null;
      return {
        part: part.id, path: new root.Path2D(d + "Z"), at: at, give: part.give,
        left: left, right: right, top: top, bottom: bottom, middle: (left + right) / 2, half: (right - left) / 2,
        // where it is now
        push: 0, pushSpeed: 0, x: at ? at[0] : 0, xSpeed: 0, y: at ? at[1] : 0, ySpeed: 0, glow: 0, rgb: [246, 213, 104], hatch: 0,
        // where it is going
        want: { push: 0, x: at ? at[0] : 0, y: at ? at[1] : 0, glow: 0, rgb: null, hatch: 0 }, held: false
      };
    });
  }

  function spring(shape, name, speed, want, kind, dt) {
    const force = kind.pull * kind.pull * (want - shape[name]) - 2 * kind.damp * kind.pull * shape[speed];
    shape[speed] += force * dt;
    shape[name] += shape[speed] * dt;
  }

  root.pressable = function (box, view, marks) {
    const canvas = box.querySelector("canvas");
    let gap = STEP;
    const pen = canvas.getContext ? canvas.getContext("2d") : null;
    const info = {};
    marks.forEach(function (mark) { info[mark.id] = { push: mark.push, rgb: mark.fill ? numbers(mark.fill) : null, hatch: mark.cross ? 1 : 0 }; });
    let shapes = [], now = {}, touch = null, frame = 0, last = 0, scale = 0, stale = false;
    if (pen) view.parts.forEach(function (part) { shapes = shapes.concat(shapesOf(part)); });

    /* ---------- where every shape should be ---------- */

    function aim() {
      shapes.forEach(function (shape) {
        const mark = info[now[shape.part]] || null;
        const want = shape.want;
        want.hatch = mark ? mark.hatch : 0;
        if (!shape.at) return;
        // Small parts give less: a hand is not a back.
        const less = Math.min(1, shape.give / 13);
        want.push = mark ? mark.push * less : 0;
        want.glow = mark && mark.rgb ? 1 : 0;
        if (mark && mark.rgb) want.rgb = mark.rgb;
        want.x = shape.at[0];
        want.y = shape.at[1];
        shape.held = !!touch && touch.part === shape.part && touch.push > 0;
        if (!shape.held) return;
        // A pair answers on both sides, the other one mirrored.
        const mirrored = shape.at.length && (touch.x > WIDTH / 2) !== (shape.at[0] > WIDTH / 2) && shape.at[0] !== WIDTH / 2;
        want.x = Math.max(shape.left, Math.min(shape.right, mirrored ? WIDTH - touch.x : touch.x));
        want.y = Math.max(shape.top, Math.min(shape.bottom, touch.y));
        want.push = Math.max(want.push * 0.8, touch.push * less);
        if (shape.push < 0.6) { shape.x = want.x; shape.y = want.y; shape.xSpeed = shape.ySpeed = 0; }
      });
    }

    function resting(shape) {
      const want = shape.want;
      return Math.abs(shape.push - want.push) < 0.03 && Math.abs(shape.pushSpeed) < 0.3 &&
             (shape.push < 0.03 || (Math.abs(shape.x - want.x) < 0.05 && Math.abs(shape.y - want.y) < 0.05)) &&
             Math.abs(shape.glow - want.glow) < 0.01 && Math.abs(shape.hatch - want.hatch) < 0.01 &&
             (!want.rgb || !want.glow || shape.rgb.every(function (n, i) { return Math.abs(n - want.rgb[i]) < 1; }));
    }

    function settle(shape) {
      const want = shape.want;
      shape.push = want.push; shape.x = want.x; shape.y = want.y; shape.glow = want.glow; shape.hatch = want.hatch;
      shape.pushSpeed = shape.xSpeed = shape.ySpeed = 0;
      if (want.rgb) shape.rgb = want.rgb.slice();
    }

    function step(shape, seconds) {
      const want = shape.want;
      const times = Math.max(1, Math.ceil(seconds / 0.006));
      const dt = seconds / times;
      for (let i = 0; i < times; i += 1) {
        spring(shape, "push", "pushSpeed", want.push, want.push < shape.push && !want.push ? UP : DOWN, dt);
        spring(shape, "x", "xSpeed", want.x, shape.held ? FOLLOW : HOME, dt);
        spring(shape, "y", "ySpeed", want.y, shape.held ? FOLLOW : HOME, dt);
      }
      const near = 1 - Math.exp(-seconds / 0.06);
      if (want.rgb) shape.rgb = shape.glow < 0.05 ? want.rgb.slice() : shape.rgb.map(function (n, i) { return n + (want.rgb[i] - n) * near; });
      shape.glow += (want.glow - shape.glow) * near;
      shape.hatch += (want.hatch - shape.hatch) * near;
      if (resting(shape)) settle(shape);
    }

    /* ---------- drawing one shape ---------- */

    function draw(shape) {
      pen.save();
      pen.clip(shape.path);
      pen.fillStyle = WHITE;
      pen.fillRect(shape.left - 1, shape.top - 1, shape.right - shape.left + 2, shape.bottom - shape.top + 2);
      if (shape.glow > 0.004) {
        const reach = shape.give * 3.4;
        const warm = pen.createRadialGradient(shape.x, shape.y, 0, shape.x, shape.y, reach);
        [[0, 1], [0.35, 0.95], [0.7, 0.45], [1, 0]].forEach(function (stop) {
          warm.addColorStop(stop[0], "rgba(" + shape.rgb.map(Math.round).join(",") + "," + (stop[1] * shape.glow).toFixed(3) + ")");
        });
        pen.fillStyle = warm;
        pen.fillRect(shape.x - reach, shape.y - reach, reach * 2, reach * 2);
      }
      if (shape.hatch < 0.99) contours(shape);
      if (shape.hatch > 0.01) hatching(shape);
      pen.restore();
    }

    /* Each line is a thin ribbon, so that it can be heavier on the side away from the light and where lines are pushed together. */
    function contours(shape) {
      const wide = shape.give * shape.give * 2;
      const bow = BOW * Math.min(1, shape.half / 24);
      const from = shape.middle - shape.half - 2, to = shape.middle + shape.half + 2;
      const count = Math.ceil((to - from) / 1.6);
      pen.beginPath();
      for (let base = Math.floor((shape.top - 24) / gap) * gap; base < shape.bottom + 2; base += gap) {
        const under = [];
        for (let i = 0; i <= count; i += 1) {
          const x = from + (to - from) * i / count;
          const across = (x - shape.middle) / shape.half;
          let y = base + bow * (1 - across * across), near = 0;
          if (shape.push > 0.01) {
            const dx = x - shape.x, dy = y - shape.y;
            const bell = Math.exp(-(dx * dx + dy * dy) / wide);
            y += shape.push * bell;
            near = shape.push * bell / 14;
          }
          const shade = Math.max(0, across * 0.7 + 0.15);
          const thick = (0.26 + 0.5 * shade * shade + near * 0.55) / 2;
          if (i) pen.lineTo(x, y - thick); else pen.moveTo(x, y - thick);
          under.push(x, y + thick);
        }
        for (let i = under.length - 2; i >= 0; i -= 2) pen.lineTo(under[i], under[i + 1]);
        pen.closePath();
      }
      pen.globalAlpha = 1 - shape.hatch;
      pen.fillStyle = INK;
      pen.fill();
      pen.globalAlpha = 1;
    }

    function hatching(shape) {
      const tall = shape.bottom - shape.top;
      pen.beginPath();
      for (let x = Math.floor((shape.left - tall) / 6) * 6; x < shape.right; x += 6) {
        pen.moveTo(x, shape.top);
        pen.lineTo(x + tall, shape.bottom);
      }
      pen.lineWidth = 1.1 * shape.hatch;
      pen.strokeStyle = INK;
      pen.stroke();
    }

    /* ---------- time ---------- */

    function run() {
      aim();
      if (!pen || !scale) return;
      if (!box.clientWidth) {     // the other side is showing: nothing to draw until fit()
        shapes.forEach(settle);
        stale = true;
        return;
      }
      if (still()) {
        shapes.forEach(function (shape) { if (!resting(shape)) { settle(shape); draw(shape); } });
        return;
      }
      if (frame) return;
      last = root.performance.now();
      tick(last + 16);          // the first answer is on this frame, not on the next one
    }

    function tick(time) {
      const seconds = Math.min(0.032, Math.max(0.001, (time - last) / 1000));
      last = time;
      let busy = false;
      shapes.forEach(function (shape) {
        if (resting(shape) && !shape.pushSpeed) return;
        step(shape, seconds);
        draw(shape);
        busy = true;
      });
      frame = busy ? root.requestAnimationFrame(tick) : 0;
    }

    function fit() {
      const width = box.clientWidth;
      if (!pen || !width) return;
      const next = width / WIDTH * Math.max(1, Math.min(2, root.devicePixelRatio || 1));
      if (next === scale && !stale) return;
      scale = next;
      gap = width < WIDTH * 0.6 ? STEP * 2 : STEP;
      stale = false;
      canvas.width = Math.round(WIDTH * scale);
      canvas.height = Math.round(HEIGHT * scale);
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      if (!frame) shapes.forEach(settle);
      shapes.forEach(draw);
      box.classList.add("is-drawn");
    }

    if (pen && root.ResizeObserver) new root.ResizeObserver(fit).observe(box);
    fit();

    return {
      fit: fit,
      set: function (next) { now = Object.assign({}, next); run(); },
      press: function (part, x, y, brush, share) {
        const mark = info[brush];
        if (still() || !mark) return;
        touch = { part: part, x: x, y: y, push: mark.push * share };
        run();
      },
      release: function () { if (touch) { touch = null; run(); } }
    };
  };

  /* ---------- the marks ---------- */

  const SVG = "http://www.w3.org/2000/svg";

  function drawn(tag, set, inside) {
    const node = root.document.createElementNS(SVG, tag);
    Object.keys(set || {}).forEach(function (key) { node.setAttribute(key, set[key]); });
    (inside || []).forEach(function (one) { node.append(one); });
    return node;
  }

  /* Drawn a little larger than in the key and on its own color, so that no line runs through it. */
  root.drawSpot = function (spot, mark) {
    const widest = mark.cross ? 7 : Math.max.apply(null, mark.rings) + 1;
    const inside = [drawn("circle", { "class": "ground", r: widest, fill: mark.fill || WHITE })];
    if (mark.dot) inside.push(drawn("circle", { "class": "full", r: mark.dot }));
    mark.rings.forEach(function (r) { inside.push(drawn("circle", { r: r })); });
    if (mark.cross) inside.push(drawn("path", { d: "M-4.5 -4.5L4.5 4.5M4.5 -4.5L-4.5 4.5" }));
    spot.replaceChildren.apply(spot, inside);
  };

  /* Arms, hands and feet are on both sides. A side shows only when it has a mark the other one has not. */
  function sidesOf(figure, chosen) {
    const seen = [];
    return figure.views.filter(function (view) {
      const fresh = view.parts.filter(function (part) { return chosen[part.id] && !seen.includes(part.id); });
      fresh.forEach(function (part) { seen.push(part.id); });
      return fresh.length;
    });
  }

  /* The marked sides next to each other, with the lines pressed the way they were when it was booked. */
  root.smallMap = function (question, given) {
    const figure = question.figure, chosen = given || {};
    const sides = sidesOf(figure, chosen);
    if (!sides.length) return null;
    const box = root.document.createElement("div");
    box.className = "map";
    sides.forEach(function (view) {
      const crop = root.document.createElement("div"), body = root.document.createElement("div"), shapes = drawn("svg", { "class": "shapes", viewBox: view.viewBox });
      crop.className = "map-side";
      crop.setAttribute("aria-hidden", "true");      // the names beside it say the same
      body.className = "body-box";
      view.parts.forEach(function (part) { shapes.append(drawn("path", { "class": "part", d: part.d })); });
      shapes.append(drawn("path", { "class": "detail", d: view.outline }));
      view.parts.forEach(function (part) {
        const mark = figure.marks.find(function (one) { return one.id === chosen[part.id]; });
        if (mark) part.at.forEach(function (at) {
          const spot = drawn("g", { "class": "spot on" });
          root.drawSpot(spot, mark);
          shapes.append(drawn("g", { transform: "translate(" + at[0] + " " + at[1] + ")" }, [spot]));
        });
      });
      body.append(root.document.createElement("canvas"), shapes);
      crop.append(body);
      box.append(crop);
      root.pressable(body, view, figure.marks).set(chosen);
    });
    box.append(namesOf(question, chosen));
    return box;
  };

  function namesOf(question, chosen) {
    const list = root.document.createElement("ul");
    list.className = "map-names";
    question.parts.forEach(function (part) {
      const mark = question.figure.marks.find(function (one) { return one.id === chosen[part.id]; });
      if (!mark) return;
      const item = root.document.createElement("li"), name = root.document.createElement("b"), word = root.document.createElement("span");
      name.textContent = part.name;
      word.append(drawn("svg", { "class": "mk", width: 20, height: 20, viewBox: "-10 -10 20 20", "aria-hidden": "true" }, sign(mark)), mark.id);
      item.append(name, word);
      list.append(item);
    });
    return list;
  }

  /* The same sign as in the key. Its rings are a little wider there than on the body. */
  function sign(mark) {
    if (mark.cross) return [drawn("path", { d: "M-6 -6l12 12M6 -6L-6 6" })];
    return (mark.dot ? [drawn("circle", { "class": "dot", r: 2 })] : []).concat(mark.rings.map(function (r) { return drawn("circle", { r: r }); }));
  }

  /* "Neck, shoulders firm. Hips deep" */
  root.marksInWords = function (question, chosen) {
    return question.figure.marks.map(function (mark) {
      const names = question.parts.filter(function (part) { return chosen[part.id] === mark.id; }).map(function (part) { return part.name.toLowerCase(); });
      const words = names.length ? names.join(", ") + " " + mark.id : "";
      return words && words[0].toUpperCase() + words.slice(1);
    }).filter(Boolean).join(". ");
  };
})(typeof window !== "undefined" ? window : globalThis);
