/* The drawing on the first screen: the coast, and the road beside it.

   Both are one list of points each, tied to the rows of the week, joined into a smooth line. Opening a row gives its
   stretch seven points of its own. Choosing a date moves those seven to a straight line: the place becomes the day.

   Across, a point is counted in map units: 390 of them are the width of a phone. The style sheet decides how wide a
   unit is on a bigger screen. Down, a point is in pixels, measured from the real rows, so the drawing always fits them. */
(function (root) {
  "use strict";

  const REST = {
    phone: {
      coast: { ask: [26, 30, 38, 44], 1: [60, 72, 86, 90], 2: [90, 93, 95, 96], 3: [96, 92, 80, 70], 4: [46, 22, 20, 46], 5: [64, 74, 100, 140] },
      road: { ask: [44, 48, 56, 62], 1: [70, 84, 102, 108], 2: [108, 110, 112, 113], 3: [113, 108, 100, 94], 4: [86, 78, 80, 88], 5: [92, 99, 110, 118] }
    },
    // Wide rows are low, so the peninsula takes parts of three of them. That keeps it broad, the way it is.
    wide: {
      coast: { ask: [25, 29, 40, 56], 1: [70, 80, 87, 91], 2: [93, 95, 97, 97], 3: [95, 86, 68, 44], 4: [28, 21, 20, 28], 5: [44, 66, 94, 128] },
      road: { ask: [44, 50, 64, 82], 1: [95, 103, 109, 112], 2: [113, 114, 115, 115], 3: [113, 108, 100, 92], 4: [86, 83, 84, 89], 5: [96, 104, 112, 120] }
    }
  };
  const PARTS = [1 / 8, 3 / 8, 5 / 8, 7 / 8];

  /* The close-up of each stretch, in its own shape: the beach runs nearly straight past Manhattan Beach, King Harbor
     bites into Redondo, the peninsula pushes out west, and the harbor turns the shore east at San Pedro. */
  const NEAR = {
    phone: {
      1: { coast: [92, 96, 108, 118, 126, 126, 104], road: [111, 118, 160, 184, 194, 184, 122] },
      2: { coast: [97, 98, 112, 132, 122, 134, 108], road: [114, 120, 166, 194, 198, 192, 124] },
      3: { coast: [96, 96, 112, 126, 132, 122, 84], road: [113, 118, 162, 192, 200, 186, 112] },
      4: { coast: [44, 60, 92, 74, 66, 96, 74], road: [90, 112, 162, 176, 168, 176, 104] },
      5: { coast: [104, 98, 106, 116, 124, 140, 118], road: [118, 118, 158, 184, 194, 196, 128] },
      6: { coast: [70, 88, 106, 110, 84, 60, 96], road: [98, 112, 146, 168, 170, 142, 124] }
    },
    wide: {
      1: { coast: [92, 94, 96, 99, 101, 101, 96], road: [110, 112, 116, 121, 124, 122, 113] },
      2: { coast: [97, 98, 101, 106, 98, 103, 99], road: [114, 115, 119, 124, 125, 122, 116] },
      3: { coast: [95, 98, 102, 103, 97, 90, 78], road: [112, 115, 120, 123, 121, 114, 102] },
      4: { coast: [40, 58, 72, 44, 38, 62, 64], road: [90, 98, 110, 104, 100, 106, 98] },
      5: { coast: [104, 90, 92, 96, 100, 106, 108], road: [118, 116, 118, 122, 124, 124, 121] },
      6: { coast: [60, 78, 92, 90, 58, 46, 74], road: [104, 108, 116, 116, 98, 92, 104] }
    }
  };
  /* The day: where the straight coast and the straight road run. The first two points carry each over from the row above. */
  const DAY = { phone: { coast: 9, road: 24, coastOut: 30, roadOut: 48 }, wide: { coast: 66, road: 127, coastOut: 70, roadOut: 123 } };

  /* Where a town's name goes: in the water beside its beach, the way a chart does it. "at" is a share of the row, or of
     the close-up when the stretch is open. A pier is three pixels of ink standing out from the sand. */
  const TOWNS = [
    { day: 1, name: "El Segundo", at: 0.2, near: 0.24 },
    { day: 1, name: "Manhattan Beach", at: 0.68, near: 0.62, pier: true },
    { day: 2, name: "Hermosa Beach", at: 0.2, near: 0.26, pier: true },
    { day: 2, name: "Redondo Beach", at: 0.72, near: 0.74, pier: true },
    { day: 3, name: "Torrance Beach", at: 0.42, near: 0.46 },
    { day: 4, name: "Palos Verdes", at: 0.5, near: 0.52, land: true },
    { day: 5, name: "San Pedro", at: 0.44, near: 0.42 },
    { day: 6, name: "El Segundo", near: 0.2 },
    { day: 6, name: "Redondo", near: 0.44 },
    { day: 6, name: "San Pedro", near: 0.76 }
  ];

  const MS = 320;
  const round = function (n) { return Math.round(n * 10) / 10; };

  /* A smooth line led by the points (a cubic B-spline). It never overshoots and never kinks, and points that share one
     distance from the edge give a line that is truly straight. The ends are held in place. */
  function segments(points) {
    const p = [points[0], points[0]].concat(points, [points[points.length - 1], points[points.length - 1]]), out = [];
    for (let i = 1; i < p.length - 2; i += 1) {
      const a = p[i - 1], b = p[i], c = p[i + 1], d = p[i + 2];
      const at = function (k) { return [(a[k] + 4 * b[k] + c[k]) / 6, (2 * b[k] + c[k]) / 3, (b[k] + 2 * c[k]) / 3, (b[k] + 4 * c[k] + d[k]) / 6]; };
      const x = at(0), y = at(1);
      out.push([[x[0], y[0]], [x[1], y[1]], [x[2], y[2]], [x[3], y[3]]]);
    }
    return out;
  }

  function write(parts) {
    if (!parts.length) return "M0 0";
    return "M" + round(parts[0][0][0]) + " " + round(parts[0][0][1]) + parts.map(function (s) {
      return "C" + [s[1][0], s[1][1], s[2][0], s[2][1], s[3][0], s[3][1]].map(round).join(" ");
    }).join("");
  }

  /* How far across the line is at one height. */
  function across(parts, y) {
    if (!parts.length) return 0;
    let s = parts[parts.length - 1];
    for (let i = 0; i < parts.length; i += 1) if (y <= parts[i][3][1]) { s = parts[i]; break; }
    let low = 0, high = 1;
    const at = function (t, k) {
      const u = 1 - t;
      return u * u * u * s[0][k] + 3 * u * u * t * s[1][k] + 3 * u * t * t * s[2][k] + t * t * t * s[3][k];
    };
    for (let i = 0; i < 14; i += 1) { const m = (low + high) / 2; if (at(m, 1) < y) low = m; else high = m; }
    return at((low + high) / 2, 0);
  }

  function make(options) {
    const box = options.box, svg = options.svg, list = options.list, ask = options.ask, names = options.names;
    const $ = function (id) { return svg.querySelector("#" + id); };
    const shoreLines = Array.from(svg.querySelectorAll(".lines .c1")), sandLines = Array.from(svg.querySelectorAll(".lines .c2"));
    const writeAll = function (all, d) { all.forEach(function (one) { one.setAttribute("d", d); }); };
    const paths = { land: $("land"), land2: $("land2"), piers: $("piers"), edge: $("edge"), road: $("road") };
    const stops = Array.from(list.children).map(function (li) {
      return { li: li, day: Number(li.dataset.day), row: li.querySelector(".row"), lot: li.querySelector(".lot") };
    });
    const tags = TOWNS.map(function (town) {
      const tag = document.createElement("span");
      tag.textContent = town.name;
      names.append(tag);
      return tag;
    });

    let size = null;                     // what was measured last
    let open = 0, mode = "rest";         // which row is open, and whether it shows the place ("near") or the day ("day")
    let from = null, part = 1, stop = null, opening = false;

    function measure() {
      const top = box.getBoundingClientRect().top;
      const line = function (el) { const r = el.getBoundingClientRect(); return { top: r.top - top, high: r.height }; };
      const unit = svg.getBoundingClientRect().width / 390;
      size = { unit: unit, wide: root.matchMedia("(min-width: 64rem)").matches, high: box.offsetHeight, ask: line(ask).high + line(ask).top, rows: {}, block: null };
      stops.forEach(function (one) {
        size.rows[one.day] = line(one.row);
        if (one.day === open) {
          const block = one.li.querySelector(".open");
          if (block) {
            size.block = line(block);
            const dates = block.querySelector(".dates");
            size.block.dates = dates ? dates.getBoundingClientRect().height : 0;
          }
        }
      });
    }

    /* The seven points of the open stretch: [across, down from the top of the block]. */
    function stretch(which) {
      const b = size.block, look = size.wide ? "wide" : "phone";
      const d = b.dates, left = b.high - d;
      if (which === "day") {
        const downs = [d * 0.35, d * 0.86, d + 40, d + 86, d + left * 0.5, b.high - 74, b.high - 12];
        if (size.wide) { downs[2] = d + 6; downs[3] = d + 50; }
        const rest = REST[look], day = DAY[look], line = function (first, goal, out) {
          return [first + (goal - first) * (size.wide ? 0.45 : 0.1), first + (goal - first) * (size.wide ? 0.85 : 0.52), goal, goal, goal, goal, out].map(function (x, i) { return [x, downs[i]]; });
        };
        return { coast: line(open === 6 ? 84 : rest.coast[open][0], day.coast, day.coastOut), road: line(open === 6 ? 118 : rest.road[open][0], day.road, day.roadOut) };
      }
      const downs = [d * 0.35, d * 0.86, d + left * 0.18, d + left * 0.38, d + left * 0.58, d + left * 0.78, d + left * 0.97];
      const shape = NEAR[look][open];
      return { coast: shape.coast.map(function (x, i) { return [x, downs[i]]; }), road: shape.road.map(function (x, i) { return [x, downs[i]]; }) };
    }

    /* Before a row opens, its stretch is just the line between its neighbours. */
    function plain() {
      const next = open < 5 ? open + 1 : 0, full = stretch("near"), rest = REST[size.wide ? "wide" : "phone"];
      const ease = function (set, i) { return set[open] ? set[open][3] + ((next ? set[next][0] : set[open][3]) - set[open][3]) * (i + 1) / 8 : 118; };
      return {
        coast: full.coast.map(function (p, i) { return [open === 6 ? 60 : ease(rest.coast, i), p[1]]; }),
        road: full.road.map(function (p, i) { return [ease(rest.road, i), p[1]]; })
      };
    }

    function between(a, b, t) {
      const line = function (key) {
        return a[key].map(function (p, i) { const q = b[key][i]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; });
      };
      return { coast: line("coast"), road: line("road") };
    }

    function now() {
      if (!open || !size.block) return null;
      const goal = stretch(mode);
      return from && part < 1 ? between(from, goal, part) : goal;
    }

    /* 0 while a row is still closed, 1 once its stretch is open. */
    function settled() { return opening ? part : 1; }

    function draw() {
      if (!size || !size.unit) return;
      const mine = now(), rows = size.rows, band = rows[6], rest = REST[size.wide ? "wide" : "phone"];
      const coast = [[rest.coast.ask[0], -60]], road = [[rest.road.ask[0], -60]];
      PARTS.forEach(function (f, i) {
        coast.push([rest.coast.ask[i], size.ask * f]);
        road.push([rest.road.ask[i], size.ask * f]);
      });
      for (let day = 1; day <= 5; day += 1) {
        PARTS.forEach(function (f, i) {
          // The row above an open stretch stops turning toward the next town: that is what the close-up is for now.
          const y = rows[day].top + rows[day].high * f, hold = mine && open === day ? 1 - 0.85 * settled() : 1;
          coast.push([rest.coast[day][0] + (rest.coast[day][i] - rest.coast[day][0]) * hold, y]);
          road.push([rest.road[day][0] + (rest.road[day][i] - rest.road[day][0]) * hold, y]);
        });
        if (mine && open === day) {
          mine.coast.forEach(function (p) { coast.push([p[0], size.block.top + p[1]]); });
          mine.road.forEach(function (p) { road.push([p[0], size.block.top + p[1]]); });
        }
      }
      const shore = band.top;
      if (open === 5 && mine) { coast.pop(); coast.push([132, shore - 16]); }
      coast.push([Math.max(200, coast[coast.length - 1][0] + 46), shore - 3], [420, shore]);
      const shoreLine = segments(coast);
      const c1 = write(shoreLine);
      writeAll(shoreLines, c1 + "L6000 " + round(shore));
      paths.land.setAttribute("d", c1 + "L6000 " + round(shore) + "V-60Z");

      // Saturday goes anywhere, so its road carries on across the water to a second piece of land.
      const beach = [];
      if (open === 6 && mine) {
        const t = size.block.top;
        beach.push([420, t], [240, t], [mine.coast[0][0] + 70, t + 3], [mine.coast[0][0] + 14, t + 8]);
        mine.coast.forEach(function (p) { beach.push([p[0], t + p[1]]); });
        beach.push([beach[beach.length - 1][0] - 40, t + size.block.high], [-60, t + size.block.high + 14]);
        road.push([118, band.top + band.high * 0.5]);
        mine.road.slice(0, -1).forEach(function (p) { road.push([p[0], t + p[1]]); });
        const c2 = write(segments(beach));
        writeAll(sandLines, c2);
        paths.land2.setAttribute("d", c2 + "V" + round(size.high + 80) + "H6000V" + round(t) + "Z");
      } else {
        writeAll(sandLines, "M0 0");
        paths.land2.setAttribute("d", "M0 0");
      }
      const way = segments(road), line = write(way);
      paths.edge.setAttribute("d", line);
      paths.road.setAttribute("d", line);

      // The lots: ink squares on the land, against the edge of the road, level with the name of the day.
      const half = size.wide ? 8.5 : 5.5;
      stops.forEach(function (one) {
        if (!one.lot) return;
        const y = rows[one.day].top + (size.wide ? rows[one.day].high / 2 : 25);
        one.lot.style.transform = "translate(" + round(across(way, y) * size.unit + half) + "px," + round(y - rows[one.day].top - (size.wide ? 8 : 6)) + "px)";
      });

      const water = open === 6 && beach.length ? segments(beach) : [];
      let piers = "";
      TOWNS.forEach(function (town, i) {
        const isOpen = open === town.day && mine && mode === "near";
        const show = isOpen || (size.wide && town.at !== undefined && open !== town.day);
        const tag = tags[i];
        tag.className = show ? (isOpen ? "is-near" : "") + (town.land ? " is-land" : "") : "is-off";
        if (!show) return;
        const place = isOpen ? size.block : rows[town.day];
        const y = isOpen ? place.top + place.dates + (place.high - place.dates) * town.near : place.top + place.high * town.at;
        const x = across(town.day === 6 ? water : shoreLine, y) * size.unit;
        const out = town.pier ? (size.wide ? 58 : 38) : 0;
        if (town.pier) piers += "M" + round((x + 8) / size.unit) + " " + round(y) + "H" + round((x - out) / size.unit);
        // A name sits on top of its pier when there is no room beyond the end of it.
        const beyond = size.wide ? x - out - 12 : x - 10;
        tag.style.transform = town.land
          ? "translate(" + round(x + (size.wide ? 26 : 10)) + "px," + round(y) + "px) translateY(-50%)"
          : "translate(" + round(beyond) + "px," + round(y - (town.pier && !size.wide ? 5 : 0)) + "px) translate(-100%," + (town.pier && !size.wide ? "-100%" : "-50%") + ")";
      });
      paths.piers.setAttribute("d", piers || "M0 0");
    }

    function fit() {
      svg.setAttribute("viewBox", "0 0 390 " + round(size.high));
    }

    /* The page has already changed when this is called: the words are where they will stay, and only the open stretch moves. */
    function show(day, how) {
      const same = day === open && day, was = same && size && size.block ? now() : null;
      const moves = day && (!same || how !== mode);
      if (stop) stop();
      stop = null;
      open = day;
      mode = day ? how : "rest";
      measure();
      fit();
      if (!moves || !size.block) { from = null; part = 1; draw(); return; }
      from = was || plain();
      opening = !was;
      part = 0;
      draw();
      stop = root.CoreKit.ease(MS, function (t) {
        part = t;
        if (t === 1) { from = null; stop = null; }
        draw();
      }, root.CoreKit.curve(0.2, 0.7, 0.2, 1));
    }

    const watch = new ResizeObserver(function () { measure(); fit(); draw(); });
    watch.observe(box);
    stops.forEach(function (one) { watch.observe(one.row); });
    show(0, "rest");
    return { show: show, redraw: function () { measure(); fit(); draw(); } };
  }

  root.Coast = { make: make };
})(window);
