/* The first screen: one photograph of the shop, lit by hand. A lamp is on over every chair that is free at the time that
   is chosen, and the time stands in that barber's mirror. app.js keeps the choice, this shows it, and a chair that is
   pressed or swiped to is handed back. Units are the pixels of the photograph as it came, 1890 by 832. Why: NOTES.md. */
(function () {
  "use strict";

  const L = window.Layover;
  const $ = function (id) { return document.getElementById(id); };
  const stage = $("stage"), still = $("still"), words = $("words"), canvas = $("light");
  if (!L || !stage) return;
  const core = L.core, S = L.shared, make = S.make;
  const WIDE = 1890, HIGH = 832;
  const CHAIRS = [235, 707, 1181, 1662];                                      // the middle of each mirror
  const GLASS = [[112, 360], [585, 831], [1058, 1305], [1546, 1779]];         // left and right, and 199 to 509 down
  const LAMPS = [231, 705, 1181, 1657];
  const calm = function () { return L.kit.still(); };
  const clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  const mix = function (a, b, t) { return a + (b - a) * t; };
  const smooth = function (t) { return t * t * t * (t * (t * 6 - 15) + 10); };

  /* ---------- where the camera stands: the middle of the picture it looks at, and screen pixels to one of the photograph ---------- */

  let box = { w: 0, h: 0, top: 0, low: 0 };
  let cam = null, from = null, to = null, glide = 0, glideFor = 1;
  let lamps = [0, 0, 0, 0], lampsTo = [0, 0, 0, 0], lampsAt = [0, 0, 0, 0];
  let hour = 0, hourTo = 0;                       // what the clock on the wall says, in minutes
  let lean = [0, 0], leanTo = [0, 0];             // the visitor's head: the pointer, or the finger on the picture
  let dim = 1, near = 0, nearTo = 0;
  let drag = null, run = 0, last = 0, lit = false, began = false;

  function measure() {
    const r = stage.getBoundingClientRect(), bar = $("bar").getBoundingClientRect(), panel = $("panel").getBoundingClientRect();
    box = { w: r.width, h: r.height, top: bar.bottom - r.top, low: panel.top - r.top };
  }
  function wide() { return box.w / WIDE > (box.low - box.top) / 980; }

  /* The lamp, the name and the mirror fit between the bar and the controls. Everything else is what there is room for. */
  function aim(chair) {
    const room = Math.max(160, box.low - box.top);
    if (wide()) {
      const s = Math.max(box.w / WIDE, Math.min(box.w / 1810, room / 560));
      const half = box.w / 2 / s, x = clamp(mix(945, CHAIRS[chair], .14), half - 8, WIDE - half + 8);
      /* All of it when it fits, else from the lamps down. */
      return { x: x, y: Math.min(6, 420 - room / 2 / s) + (box.h / 2 - box.top) / s, s: s };
    }
    const s = Math.min(room / 540, box.w / 322);
    return { x: CHAIRS[chair], y: 262 + (box.h / 2 - (box.top + room / 2)) / s, s: s };
  }
  /* A sheet is open: closer, and beside it on a wide screen. */
  function closer(view, chair) {
    if (!near) return view;
    const side = box.w >= 960 ? Math.min(488, box.w * .5) : 0;
    const s = wide() ? Math.max(view.s, Math.min((box.w - side) / 620, box.h / 640)) : view.s * 1.14;
    const end = { s: s, x: CHAIRS[chair] - side / 2 / s, y: wide() ? 400 : view.y + 8 };
    const t = smooth(near);
    return { x: mix(view.x, end.x, t), y: mix(view.y, end.y, t), s: mix(view.s, end.s, t) };
  }

  /* ---------- what the shop says ---------- */

  let chair = 0, mirrors = [];
  function crew() { return L.crew().slice(0, 4); }

  words.replaceChildren.apply(words, GLASS.map(function (glass, i) {
    const node = make("button", "glass");
    node.type = "button";
    node.tabIndex = -1;
    node.style.left = glass[0] + "px";
    node.style.width = glass[1] - glass[0] + "px";
    node.addEventListener("click", function () { if (!drag || !drag.moved) L.mirror(crew()[i]); });
    mirrors.push(node);
    return node;
  }));

  function paint() {
    const now = L.board();                         // { chair, minute, mirrors: [{ free, top, time, half, low, label }] }
    chair = now.chair < 0 ? chair : now.chair;
    lampsTo = [0, 1, 2, 3].map(function (i) { const one = now.mirrors[i]; return !one || !one.free ? 0 : i === now.chair ? 1 : .62; });
    lampsTo.forEach(function (v, i) { if (v && !lamps[i]) lampsAt[i] = performance.now() + (i === now.chair ? 0 : 60 + Math.abs(i - chair) * 70); });
    if (now.minute !== null) hourTo = now.minute;
    if (!began && now.minute !== null) hour = hourTo - 95;
    mirrors.forEach(function (node, i) {
      const one = now.mirrors[i];
      const key = JSON.stringify(one || "");
      if (node.dataset.key === key) return;
      node.dataset.key = key;
      node.hidden = !one || !(one.time || one.low || one.top);
      if (!one) return;
      node.classList.toggle("is-on", !!one.free);
      node.classList.toggle("is-mine", i === now.chair);
      node.setAttribute("aria-label", one.label || "");
      const time = make("span", "glass__time", one.time);
      if (one.half) time.append(make("span", "glass__half", one.half));
      const parts = [];
      if (one.top) parts.push(make("span", "glass__top", one.top));
      if (one.time) parts.push(time);
      if (one.low) parts.push(make("span", "glass__low", one.low));
      node.replaceChildren.apply(node, parts);
    });
    go(aim(chair), began ? 900 : 0);
  }

  function go(view, time) {
    if (to && Math.abs(to.x - view.x) + Math.abs(to.y - view.y) + Math.abs(to.s - view.s) * 400 < .5) { wake(); return; }
    to = view;
    if (!cam || !time || calm()) { cam = view; from = view; glide = 1; } else { from = cam; glide = 0; glideFor = time + Math.min(700, Math.abs(view.x - cam.x) * .5); }
    wake();
  }

  /* ---------- drawing ---------- */

  const LIGHT = [
    "#version 300 es", "precision highp float;",
    "uniform sampler2D photo, map;",
    "uniform vec3 cam;", "uniform vec2 size, lean;", "uniform vec4 lamps;", "uniform vec3 sky;", "uniform vec2 hands;", "uniform float night, dim, grain, px;",
    "out vec4 color;",
    "const vec4 LX = vec4(231., 705., 1181., 1657.);",
    "float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }",
    "float bell(float x){ return exp(-x * x); }",
    "float hand(vec2 p, float a, float back, float tip, float w){ vec2 d = vec2(sin(a), -cos(a)); float l = dot(p, d); float s = abs(dot(p, vec2(d.y, -d.x)));",
    "  float e = max(s - w * mix(1., .72, clamp(l / tip, 0., 1.)), max(l - tip, -back - l)); return 1. - smoothstep(-px, px, e); }",
    "void main(){",
    "  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);",
    "  vec2 p = cam.xy + (at - size * .5) / cam.z;",
    "  vec2 W = vec2(1890., 832.);",
    /* What is nearer moves more: the chairs, the counter, the lamps, then the wall. */
    "  vec2 q = p;",
    "  for (int i = 0; i < 2; i++) { vec2 m = clamp(q / W, .0005, .9995); q = p - lean * (texture(map, m).g - .12); }",
    "  vec3 m = texture(map, clamp(q / W, .0005, .9995)).rgb;",
    "  float glass = m.r;",
    "  vec2 r = q + glass * vec2(lean.x * .8, lean.y * .5);",
    "  vec3 c = texture(photo, clamp(r / W, .0005, .9995)).rgb;",
    "  c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));",
    /* The clock's hands. */
    "  vec2 k = q - vec2(944., 321.);",
    "  if (dot(k, k) < 3600.) {",
    "    float s = max(hand(k - vec2(1.5, 2.5), hands.x, 9., 30., 2.6), hand(k - vec2(1.5, 2.5), hands.y, 11., 47., 1.9));",
    "    c *= 1. - s * .32;",
    "    float h = max(max(hand(k, hands.x, 9., 30., 2.5), hand(k, hands.y, 11., 47., 1.8)), 1. - smoothstep(4. - px, 4. + px, length(k)));",
    "    c = mix(c, vec3(.012, .011, .011), h); }",
    "  vec3 room = c * vec3(.62, .74, 1.) * .046;",
    "  float ball = 0., glow = 0.;",
    "  vec3 warm = vec3(0.), bulb = vec3(0.);",
    "  for (int i = 0; i < 4; i++) {",
    "    float on = lamps[i]; vec2 d = q - vec2(LX[i], 56.); float l2 = dot(d, d);",
    "    float e = pow(22500. / (l2 + 22500.), 1.05) * 1.5;",
    "    float side = exp(-(d.x * d.x) / 90000.);",
    "    e *= .3 + .7 * side;",
    "    e += bell((d.x - 4.) / 165.) * bell((q.y - 520.) / 330.) * .62;",
    "    warm += vec3(1., .78, .53) * e * on;",
    "    float l = length(d), g = 1. - smoothstep(31.8 - px, 33.4 + px, l);",
    "    vec3 b = c * .045 * vec3(.6, .75, 1.) + on * vec3(1., .8, .52) * 3.4 * (.52 + .48 * sqrt(max(0., 1. - l / 33.)));",
    "    bulb = mix(bulb, b, g); ball = max(ball, g);",
    "    glow += on * (exp(-l / 26.) * .5 + exp(-l / 95.) * .17 + .012 * exp(-l / 320.)); }",
    "  vec3 lit = room + c * warm;",
    /* In the glass is the street, not the room. */
    "  vec3 street = mix(vec3(dot(c, vec3(.25, .6, .15))), c, .58); float bright = dot(street, vec3(.33)); street = pow(street, vec3(1.15)) * sky + lit * .14;",
    /* After dark the brightest spots of the street are its lamps. */
    "  street += pow(bright, 2.4) * vec3(1., .58, .26) * .42 * night;",
    "  lit = mix(lit, street, glass);",
    /* Leather and chrome take a soft light from where the visitor stands. */
    "  float sheen = bell((q.x - cam.x - lean.x * 26.) / 90.) * m.b;",
    "  lit += c * c * sheen * vec3(1., .86, .7) * (warm.r * .9);",
    "  lit = mix(lit, bulb, ball);",
    "  lit += vec3(1., .72, .42) * glow * (1. - glass * .6);",
    /* Past the edges of the photograph the room goes dark. */
    "  float edge = smoothstep(-260., 20., q.y) * (1. - smoothstep(770., 900., q.y));",
    "  lit *= edge * dim;",
    "  lit *= 1.05; vec3 t = clamp(lit * (2.51 * lit + .03) / (lit * (2.43 * lit + .59) + .14), 0., 1.);",
    "  t = mix(t * 12.92, 1.055 * pow(t, vec3(1. / 2.4)) - .055, step(.0031308, t));",
    "  vec3 dark = vec3(14., 9., 7.) / 255.;",
    "  t = max(t, dark * (.4 + .6 * (1. - edge)));",
    "  t += (hash(at + grain) - .5) * .022;",
    "  color = vec4(t, 1.); }"
  ].join("\n");

  let gl = null, u = {}, dpr = 1;
  function shader() {
    try { gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" }); } catch (err) { gl = null; }
    if (!gl) return false;
    const part = function (kind, text) { const one = gl.createShader(kind); gl.shaderSource(one, text); gl.compileShader(one); return one; };
    const all = gl.createProgram();
    gl.attachShader(all, part(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }"));
    const light = part(gl.FRAGMENT_SHADER, LIGHT);
    gl.attachShader(all, light);
    gl.linkProgram(all);
    if (!gl.getProgramParameter(all, gl.LINK_STATUS)) { if (window.console) console.warn(gl.getShaderInfoLog(light)); gl = null; return false; }
    gl.useProgram(all);
    ["photo", "map", "cam", "size", "lean", "lamps", "sky", "hands", "night", "dim", "grain", "px"].forEach(function (name) { u[name] = gl.getUniformLocation(all, name); });
    gl.uniform1i(u.photo, 0); gl.uniform1i(u.map, 1);
    return true;
  }
  function picture(src, unit) {
    return fetch(src).then(function (answer) { return answer.ok ? answer.blob() : Promise.reject(new Error(src)); })
      .then(function (blob) { return createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" }); })
      .then(function (image) {
        if (!gl) return;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
        if (unit) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        else { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (image.close) image.close();
      });
  }

  /* What the mirrors see outside: the sun over Fullerton at the chosen time, on the chosen day. */
  function sky(minute) {
    const noon = core.time.toMs(L.choice.date, 720), day = Math.floor((noon - Date.UTC(new Date(noon).getUTCFullYear(), 0, 1)) / 864e5) + 1;
    const late = new Date(noon).getUTCHours() * 60 + new Date(noon).getUTCMinutes() - 1200;      // 0 in winter, -60 in summer
    const tilt = -.4091 * Math.cos(2 * Math.PI * (day + 10) / 365), turn = (minute + late - 712) / 720 * Math.PI, lat = .5912;
    const high = Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(turn);
    const d = clamp((high + .07) / .3, 0, 1), low = clamp(1 - Math.abs(high - .06) / .2, 0, 1) * (turn > 0 ? 1 : .5);
    const power = .03 + .12 * d;
    return [power * (.56 + .5 * low), power * (.8 + .02 * low), power * (1.02 - .3 * low), 1 - d];
  }

  function frame(now) {
    run = 0;
    const step = Math.min(120, now - last || 16); last = now;
    let busy = false;
    if (glide < 1) { glide = Math.min(1, glide + step / glideFor); const t = smooth(glide); cam = { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t), s: Math.exp(mix(Math.log(from.s), Math.log(to.s), t)) }; busy = busy || glide < 1; }
    const ease = function (v, end, rate) { const next = v + (end - v) * (calm() ? 1 : 1 - Math.exp(-step / rate)); return Math.abs(next - end) < .0008 ? end : next; };
    lamps = lamps.map(function (v, i) {
      if (v === lampsTo[i]) return v;
      busy = true;
      if (calm()) return lampsTo[i];
      if (lampsTo[i] > v) {
        const t = now - lampsAt[i];
        if (t < 0) return v;
        /* An old lamp: it catches, lets go, and comes on. */
        if (!v && t < 130 && !drag) return t < 50 ? .0001 : .22 * lampsTo[i];
        return ease(v, lampsTo[i], 170);
      }
      return ease(v, lampsTo[i], 120);
    });
    const was = [hour, lean[0], lean[1], near];
    hour = ease(hour, hourTo, 190);
    lean = [ease(lean[0], leanTo[0], 220), ease(lean[1], leanTo[1], 220)];
    near = ease(near, nearTo, 260);
    if (was[0] !== hour || was[1] !== lean[0] || was[2] !== lean[1] || was[3] !== near) busy = true;
    draw(now);
    if (busy) wake();
  }
  function wake() { if (!run) run = requestAnimationFrame(frame); }

  function draw(now) {
    if (!cam || !box.w) return;
    const view = closer(cam, chair), shift = drag ? drag.by / view.s : 0;
    const x = view.x - shift, y = view.y, s = view.s;
    const place = "translate(" + (box.w / 2 - x * s).toFixed(2) + "px," + (box.h / 2 - y * s).toFixed(2) + "px) scale(" + s.toFixed(4) + ")";
    words.style.transform = place;
    words.style.setProperty("--s", s.toFixed(4));
    if (!gl || !lit) { still.style.transform = place; return; }
    gl.uniform3f(u.cam, x, y, s * dpr);
    gl.uniform2f(u.size, canvas.width, canvas.height);
    /* The finger, the pointer, and the way the camera goes: all of it is where the visitor stands. */
    const swing = glide < 1 ? clamp((to.x - cam.x) * .03, -14, 14) * Math.sin(glide * Math.PI) : 0;
    gl.uniform2f(u.lean, lean[0] * 7 + swing + clamp(shift * .05, -12, 12), lean[1] * 3);
    gl.uniform4f(u.lamps, lamps[0], lamps[1], lamps[2], lamps[3]);
    const out = sky(hour);
    gl.uniform3f(u.sky, out[0], out[1], out[2]);
    gl.uniform1f(u.night, out[3]);
    gl.uniform2f(u.hands, hour / 720 * 2 * Math.PI, hour / 60 * 2 * Math.PI);
    gl.uniform1f(u.dim, dim);
    gl.uniform1f(u.px, .6 / (s * dpr));
    gl.uniform1f(u.grain, calm() ? 0 : Math.floor((now || 0) / 90) % 97);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function resize() {
    measure();
    dpr = Math.min(window.devicePixelRatio || 1, box.w > 900 ? 1.5 : 2.25);
    canvas.width = Math.round(box.w * dpr);
    canvas.height = Math.round(box.h * dpr);
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
    stage.classList.toggle("is-wide", wide());
    to = null;
    go(aim(chair), 0);
    wake();
  }

  /* ---------- hands ---------- */

  stage.addEventListener("pointermove", function (event) {
    if (event.pointerType !== "mouse" || calm()) return;
    leanTo = [(event.clientX / box.w - .5) * 2, (event.clientY / box.h - .5) * 2];
    wake();
  });
  /* A finger on the picture pulls the next chair in. */
  const view = $("view");
  view.addEventListener("pointerdown", function (event) {
    if (event.pointerType === "mouse" || wide() || L.seen.moving) return;
    drag = { x: event.clientX, y: event.clientY, by: 0, moved: false, id: event.pointerId };
  });
  view.addEventListener("pointermove", function (event) {
    if (!drag || drag.id !== event.pointerId) return;
    const by = event.clientX - drag.x;
    if (!drag.moved && Math.abs(by) > 8 && Math.abs(by) > Math.abs(event.clientY - drag.y)) { drag.moved = true; view.setPointerCapture(event.pointerId); }
    if (!drag.moved) return;
    const people = crew(), end = (by > 0 && chair === 0) || (by < 0 && chair === people.length - 1);
    drag.by = by * (end ? .3 : 1);
    wake();
  });
  function let_go(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const one = drag, people = crew();
    const way = one.moved && event.type !== "pointercancel" && Math.abs(one.by) > Math.min(70, box.w * .18) ? (one.by < 0 ? 1 : -1) : 0;
    if (one.moved && cam) { const s = closer(cam, chair).s; cam = { x: cam.x - one.by / s, y: cam.y, s: cam.s }; from = cam; to = null; glide = 1; }
    setTimeout(function () { if (drag === one) drag = null; }, 0);
    one.by = 0;
    const next = people[chair + way];
    if (way && next) L.mirror(next);
    if (one.moved) go(aim(chair), 480);
  }
  view.addEventListener("pointerup", let_go);
  view.addEventListener("pointercancel", let_go);

  addEventListener("scroll", function () {
    const gone = clamp(scrollY / Math.max(1, box.h), 0, 1), next = 1 - .75 * gone;
    if (Math.abs(next - dim) < .004) return;
    dim = next;
    if (gone < 1) wake();
  }, { passive: true });

  new MutationObserver(function () { nearTo = $("sheet").open ? 1 : 0; wake(); }).observe($("sheet"), { attributes: true, attributeFilter: ["open"] });
  document.addEventListener("layover:paint", paint);
  new ResizeObserver(resize).observe(stage);
  new ResizeObserver(function () { const was = box.low; measure(); if (Math.abs(was - box.low) > 1) { to = null; go(aim(chair), began ? 400 : 0); } }).observe($("panel"));

  /* ---------- the light comes in ---------- */

  resize();
  paint();
  function start() {
    began = true;
    if (!gl) still.src = "img/stage-lit.webp";
    document.documentElement.classList.add("is-lit");
    if (!calm()) {
      const end = aim(chair), s = wide() ? end.s * .9 : Math.max(box.w / 1150, end.s * .5);
      cam = { x: wide() ? 945 : mix(end.x, 945, .45), y: wide() ? end.y : mix(end.y, 330, .6), s: s };
      to = null;
      lamps = [0, 0, 0, 0];
      lampsAt = lampsAt.map(function (v, i) { return performance.now() + (i === chair ? 220 : 520 + i * 130); });
      go(end, 1500);
    }
    wake();
  }
  if (shader()) {
    Promise.all([picture("img/stage.webp", 0), picture("img/stage-map.webp", 1)]).then(function () { lit = true; draw(0); stage.classList.add("is-drawn"); start(); })
      .catch(function () { gl = null; start(); });
    canvas.addEventListener("webglcontextlost", function () { gl = null; lit = false; still.src = "img/stage-lit.webp"; stage.classList.remove("is-drawn"); wake(); });
  } else start();
})();
