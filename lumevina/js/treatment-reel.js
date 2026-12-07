/* Lumevina — the treatments reel under the home hero (Dec 7 2026)
 *
 * Six slides, one per thing Evelyn does, each changing to the next through a "glass bubble": the new photo grows
 * from the centre as a lens with a soft refracted, colour-split rim. Plain WebGL (no library) so nothing loads from
 * another site; the text uses the site's own GSAP when it's there.
 *
 *   Auto-advances every 6 seconds while it's on screen and the tab is visible; a pause button stops it.
 *   The titles along the bottom jump to a slide; each shows its progress while it plays.
 *   Reduced motion, or no WebGL: the photos simply swap, nothing moves on its own.
 *
 * The photos (img/reel/1-6.webp) are cropped below the eyes on purpose.
 */
(function () {
  "use strict";
  var root = document.getElementById("treatments");
  if (!root) return;

  var SLIDES = [
    { title: "Custom Facials", text: "Corrective facials built around what your skin needs that day.", href: "#lumevina-custom-facial" },
    { title: "Acne Program", text: "A clear-skin plan: treatments every two weeks and a home routine made for you.", href: "#new-client-consultation-acne" },
    { title: "ProCell", text: "Microchanneling for acne scars, fine lines and uneven texture.", href: "#procell-microchanneling" },
    { title: "Chemical Peels", text: "Brighter, smoother skin, from no downtime to medium depth.", href: "#refresh-peel" },
    { title: "Glow Membership", text: "A facial every month, with perks on the skincare you love.", href: "#membership" },
    { title: "Professional Skincare", text: "The products Evelyn uses in the treatment room, chosen for your skin.", href: "#shop" }
  ];   /* the photos are the <img>s in .reel-stack, in the same order (img/reel/*.webp) */
  var HOLD = 6000, FADE = 1900;

  var $ = function (s) { return root.querySelector(s); };
  var canvas = $(".reel-canvas"), titleEl = $(".reel-title"), textEl = $(".reel-text"), linkEl = $(".reel-link");
  var numEl = $(".reel-num"), navEl = $(".reel-nav"), pauseBtn = $(".reel-pause"), stack = $(".reel-stack");
  var calm = false; try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* old browser */ }
  var G = window.gsap || null;

  var cur = 0, busy = false, paused = false, visible = false, timer = null, tick0 = 0, spent = 0;
  var pad = function (n) { return (n < 9 ? "0" : "") + (n + 1); };
  $(".reel-total").textContent = pad(SLIDES.length - 1);

  /* ── the titles along the bottom ── */
  navEl.innerHTML = SLIDES.map(function (s, i) {
    return '<li><button type="button" data-i="' + i + '"' + (i === 0 ? ' aria-current="true"' : "") + '><span class="reel-bar"><i></i></span><span class="reel-nt">' + s.title + "</span></button></li>";
  }).join("");
  var bars = [].slice.call(navEl.querySelectorAll(".reel-bar i")), btns = [].slice.call(navEl.querySelectorAll("button"));

  /* ── text: the title rises in letter by letter ── */
  var setText = function (i, animate) {
    var s = SLIDES[i];
    var paint = function () {
      titleEl.innerHTML = s.title.split("").map(function (ch) { return '<span class="rc">' + (ch === " " ? "&nbsp;" : ch.replace(/[<>&]/g, "")) + "</span>"; }).join("");
      titleEl.setAttribute("aria-label", s.title);
      textEl.textContent = s.text; linkEl.href = s.href; linkEl.setAttribute("aria-label", "Explore " + s.title);
      numEl.textContent = pad(i);
      if (G && animate && !calm) {
        G.fromTo(titleEl.children, { yPercent: 70, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.9, stagger: 0.028, ease: "power3.out" });
        G.fromTo([textEl, linkEl], { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, delay: 0.25, stagger: 0.08, ease: "power3.out" });
      }
    };
    if (G && animate && !calm) G.to([titleEl.children, textEl, linkEl], { opacity: 0, y: -8, duration: 0.35, ease: "power2.in", onComplete: paint });
    else paint();
    btns.forEach(function (b, k) { if (k === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  };

  /* ── the photos: WebGL when it can, else stacked images ── */
  var gl = null, prog = null, uni = {}, tex = [], sizes = [], ready = false;
  var VS = "attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
  var FS = [
    "precision mediump float;",
    "uniform sampler2D a, b; uniform vec2 res, sa, sb; uniform float t;",
    "varying vec2 v;",
    "vec2 cover(vec2 uv, vec2 s){ vec2 r = res / s; float k = max(r.x, r.y); vec2 sz = s * k; return (uv * res - (res - sz) * 0.5) / sz; }",
    "void main(){",
    "  vec2 ua = cover(v, sa), ub = cover(v, sb);",
    "  float R = length(res) * 0.85 * t; vec2 px = v * res, c = res * 0.5;",
    "  float d = length(px - c), nd = d / max(R, 0.001);",
    "  float inside = smoothstep(R + 3.0, R - 3.0, d);",
    "  vec4 img = texture2D(b, ub);",
    "  if (inside > 0.0) {",
    "    vec2 dir = d > 0.0 ? (px - c) / d : vec2(0.0);",
    "    float ro = 0.08 * pow(smoothstep(0.3, 1.0, nd), 1.5);",
    "    vec2 q = ub - dir * ro;",
    "    float time = t * 5.0;",
    "    q += vec2(sin(time + nd * 10.0), cos(time * 0.8 + nd * 8.0)) * 0.015 * nd * inside;",
    "    float ca = 0.02 * pow(smoothstep(0.3, 1.0, nd), 1.2);",
    "    img = vec4(texture2D(b, q + dir * ca * 1.2).r, texture2D(b, q + dir * ca * 0.2).g, texture2D(b, q - dir * ca * 0.8).b, 1.0);",
    "    float rim = smoothstep(0.95, 1.0, nd) * (1.0 - smoothstep(1.0, 1.01, nd));",
    "    img.rgb += rim * 0.08;",
    "    if (t > 0.95) img = mix(img, texture2D(b, ub), (t - 0.95) / 0.05);",
    "  }",
    "  gl_FragColor = mix(texture2D(a, ua), img, inside);",
    "}"
  ].join("\n");

  var setupGL = function () {
    if (calm || !canvas) return false;
    try { gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false }) || canvas.getContext("experimental-webgl"); } catch (e) { gl = null; }
    if (!gl) return false;
    var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ["a", "b", "res", "sa", "sb", "t"].forEach(function (n) { uni[n] = gl.getUniformLocation(prog, n); });
    gl.uniform1i(uni.a, 0); gl.uniform1i(uni.b, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    return true;
  };
  var upload = function (img) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  var size = function () {
    if (!gl) return;
    var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.uniform2f(uni.res, w, h);
  };
  var draw = function (a, b, t) {
    if (!ready) return;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[a]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[b]);
    gl.uniform2f(uni.sa, sizes[a][0], sizes[a][1]); gl.uniform2f(uni.sb, sizes[b][0], sizes[b][1]);
    gl.uniform1f(uni.t, t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  /* the stacked images: the fallback, and what shows until WebGL has its photos */
  var imgs = [].slice.call(stack.querySelectorAll("img"));
  SLIDES.forEach(function (s, i) { s.img = imgs[i] ? imgs[i].getAttribute("src") : ""; });
  var showStack = function (i) { imgs.forEach(function (im, k) { im.classList.toggle("is-on", k === i); }); };

  var useGL = setupGL();
  if (useGL) {
    var left = SLIDES.length;
    SLIDES.forEach(function (s, i) {
      var im = new Image(); im.decoding = "async";
      im.onload = function () { tex[i] = upload(im); sizes[i] = [im.naturalWidth, im.naturalHeight]; if (--left === 0) { ready = true; size(); draw(cur, cur, 0); root.classList.add("has-gl"); } };
      im.onerror = function () { useGL = false; root.classList.remove("has-gl"); };
      im.src = s.img;
    });
    window.addEventListener("resize", function () { if (ready) { size(); draw(cur, cur, 0); } });
  }

  /* ── moving between slides ── */
  var ease = function (x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
  var go = function (to, byHand) {
    if (busy || to === cur) return;
    var from = cur; cur = to; spent = 0; tick0 = performance.now();
    bars.forEach(function (b) { b.style.transform = "scaleX(0)"; });
    setText(to, true);
    if (byHand) $(".reel-live").textContent = "Slide " + (to + 1) + " of " + SLIDES.length + ": " + SLIDES[to].title;
    if (!(useGL && ready)) { showStack(to); return; }
    busy = true;
    var t0 = performance.now();
    var step = function (now) {
      var x = Math.min(1, (now - t0) / FADE);
      draw(from, to, ease(x));
      if (x < 1) requestAnimationFrame(step); else { draw(to, to, 0); busy = false; tick0 = performance.now(); }
    };
    requestAnimationFrame(step);
  };

  /* the clock: only while on screen, visible, not paused and not mid-change */
  var running = function () { return visible && !paused && !calm && !document.hidden; };
  var loop = function (now) {
    timer = null;
    if (!running()) return;
    if (!busy) {
      var x = Math.min(1, (now - tick0 + spent) / HOLD);
      if (bars[cur]) bars[cur].style.transform = "scaleX(" + x + ")";
      if (x >= 1) { go((cur + 1) % SLIDES.length); }
    }
    timer = requestAnimationFrame(loop);
  };
  var resume = function () { if (timer == null && running()) { tick0 = performance.now(); timer = requestAnimationFrame(loop); } };
  var hold = function () { if (timer != null) { cancelAnimationFrame(timer); timer = null; spent += performance.now() - tick0; } };

  navEl.addEventListener("click", function (e) { var b = e.target.closest("button[data-i]"); if (b) go(+b.getAttribute("data-i"), true); });
  root.addEventListener("keydown", function (e) {
    if (e.target.closest(".reel-nav") && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      var n = (cur + (e.key === "ArrowRight" ? 1 : SLIDES.length - 1)) % SLIDES.length;
      go(n, true); btns[n].focus();
    }
  });
  pauseBtn.addEventListener("click", function () {
    paused = !paused;
    pauseBtn.setAttribute("aria-pressed", String(paused));
    pauseBtn.setAttribute("aria-label", paused ? "Play the slideshow" : "Pause the slideshow");
    root.classList.toggle("is-paused", paused);
    if (paused) hold(); else resume();
  });
  if (calm) { pauseBtn.hidden = true; root.classList.add("is-calm"); }
  document.addEventListener("visibilitychange", function () { if (document.hidden) hold(); else resume(); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) resume(); else hold(); }, { threshold: 0.35 }).observe(root);
  } else { visible = true; resume(); }

  setText(0, false);
})();
