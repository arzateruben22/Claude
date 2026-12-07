/* Lumevina — the home page's opening photo (Dec 7 2026)
 *
 * One photo under the home page's words. As the page opens it appears through a "glass lens": the photo starts as
 * frosted glass, and a clear lens with a softly refracted, colour-split rim grows from the centre, then settles.
 * Plain WebGL (no library), once, no slideshow. Reduced motion, or no WebGL: the photo fades in (the <img>).
 * Smooth on iPhone (Dec 7 2026): nothing shows until the first frosted frame is drawn, then the glass fades up over
 * the photo's own colour; at the end the last frame is the plain photo, so the hand-over to the <img> is invisible.
 */
(function () {
  "use strict";
  var root = document.querySelector(".home-open");
  if (!root) return;
  var img = root.querySelector(".home-open-img"), canvas = root.querySelector(".home-open-canvas");
  document.documentElement.classList.add("photo-top");   /* the menu turns light while it's over the photo (css) */
  var calm = false; try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* old browser */ }
  if (!img || !canvas) return;
  /* the photo waits, unseen, for the glass; if anything goes wrong it simply fades in */
  var shown = false;
  var reveal = function () { if (shown) return; shown = true; canvas.style.display = "none"; requestAnimationFrame(function () { root.classList.remove("gl-pre", "has-gl"); }); };
  if (calm) return;
  root.classList.add("gl-pre");
  var safety = setTimeout(reveal, 3500);   /* never leave the photo hidden */

  var gl = null;
  try { gl = canvas.getContext("webgl", { antialias: false }) || canvas.getContext("experimental-webgl"); } catch (e) { gl = null; }
  if (!gl) { reveal(); return; }

  var VS = "attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
  var FS = [
    "precision mediump float;",
    "uniform sampler2D b; uniform vec2 res, sb, focus; uniform vec3 ground; uniform float t, fit, ga;",
    "varying vec2 v;",
    /* frosted glass: the photo softly blurred and a touch lifted (12 taps) */
    "vec3 frost(vec2 u){ float r = 0.018; vec3 a = texture2D(b, u).rgb * 0.16;",
    "  a += (texture2D(b, u + vec2(r, 0.0)).rgb + texture2D(b, u - vec2(r, 0.0)).rgb + texture2D(b, u + vec2(0.0, r)).rgb + texture2D(b, u - vec2(0.0, r)).rgb) * 0.09;",
    "  a += (texture2D(b, u + vec2(r, r)).rgb + texture2D(b, u - vec2(r, r)).rgb + texture2D(b, u + vec2(r, -r)).rgb + texture2D(b, u + vec2(-r, r)).rgb) * 0.07;",
    "  a += (texture2D(b, u + vec2(2.2 * r, 0.0)).rgb + texture2D(b, u - vec2(2.2 * r, 0.0)).rgb + texture2D(b, u + vec2(0.0, 2.2 * r)).rgb) * 0.0533;",
    "  return mix(a, vec3(0.92, 0.89, 0.85), 0.1); }",
    "vec2 cover(vec2 uv, vec2 s){ vec2 r = res / s; float k = mix(max(r.x, r.y), min(r.x, r.y), fit); vec2 sz = s * k; return (uv * res - (res - sz) * focus) / sz; }",
    "void main(){",
    "  vec2 ub = cover(v, sb);",
    "  float R = length(res) * 0.85 * t; vec2 px = v * res, c = res * 0.5;",
    "  float d = length(px - c), nd = d / max(R, 0.001);",
    "  float inside = smoothstep(R + 14.0, R - 4.0, d);",
    "  vec4 img = texture2D(b, ub);",
    "  if (inside > 0.0 && t < 1.0) {",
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
    "  vec4 o = mix(vec4(frost(clamp(ub, 0.0, 1.0)), 1.0), img, inside);",
    "  if (fit > 0.5 && (ub.x < 0.0 || ub.x > 1.0 || ub.y < 0.0 || ub.y > 1.0)) o = vec4(0.0);",   /* contained: outside the photo stays clear (the blurred copy shows) */
    "  gl_FragColor = o;",
    "}"
  ].join("\n");
  var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) { reveal(); return; }
  var prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { reveal(); return; }
  gl.useProgram(prog);
  var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var U = {}; ["b", "res", "sb", "focus", "ground", "t", "fit", "ga"].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
  gl.uniform1i(U.b, 0);
  gl.uniform3f(U.ground, 0.93, 0.90, 0.866);   /* the linen the frame sits on before the photo */
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  var t = 0, sized = false, done = false;
  var size = function () {
    var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.uniform2f(U.res, w, h); sized = true;
    /* frame the photo the way the page's CSS frames the <img> (object-position), so phone and computer match */
    var cs = getComputedStyle(img), contain = cs.objectFit === "contain";
    gl.uniform1f(U.fit, contain ? 1 : 0); gl.uniform1f(U.ga, contain ? 0 : 1);
    /* object-position as a fraction of the free space (a length like 4.2rem is turned into one) */
    var parts = (cs.objectPosition || "50% 50%").split(" "), rr = canvas.getBoundingClientRect();
    var frac = function (v, free) { return /%$/.test(v) ? parseFloat(v) / 100 : free ? parseFloat(v) / free : 0.5; };
    var s = contain ? Math.min(rr.width / img.naturalWidth, rr.height / img.naturalHeight) : Math.max(rr.width / img.naturalWidth, rr.height / img.naturalHeight);
    var fx = frac(parts[0] || "50%", rr.width - img.naturalWidth * s), fy = frac(parts[1] || "50%", rr.height - img.naturalHeight * s);
    gl.uniform2f(U.focus, isFinite(fx) ? fx : 0.5, 1 - (isFinite(fy) ? fy : 0.5));
  };
  var draw = function () { gl.uniform1f(U.t, t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

  var start = function () {
    var tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    /* the texture at most 2048 px wide: a full 3840 px photo is ~47 MB more memory on a phone */
    var src = img, k = Math.min(1, 2048 / img.naturalWidth, 2048 / img.naturalHeight);
    if (k < 1) { try { var cv2 = document.createElement("canvas"); cv2.width = Math.round(img.naturalWidth * k); cv2.height = Math.round(img.naturalHeight * k); cv2.getContext("2d").drawImage(img, 0, 0, cv2.width, cv2.height); src = cv2; } catch (e) { src = img; } }
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch (e) { reveal(); return; }
    src = null;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform2f(U.sb, img.naturalWidth, img.naturalHeight);
    size(); draw();
    clearTimeout(safety);
    /* the first frosted frame is on the canvas: now let it fade up (css), over the photo's own colour */
    requestAnimationFrame(function () { root.classList.add("has-gl"); });
    /* once the photo has settled, hand back to the plain <img> and free the GPU memory (pinch-zoom on a phone otherwise ran Safari out of memory) */
    var finish = function () {
      done = true; shown = true;
      /* the last frame is the plain photo: swap to the <img> in one step, then drop the canvas (no black frame) */
      img.style.transition = "none";
      root.classList.remove("gl-pre", "has-gl");
      canvas.style.transition = "none"; canvas.style.display = "none";
      gl.deleteTexture(tex);
      var lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
      canvas.width = 1; canvas.height = 1;
    };
    var t0 = performance.now(), DUR = 2400;
    var ease = function (x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
    var step = function (now) {
      var x = Math.min(1, (now - t0) / DUR);
      t = ease(x); draw();
      if (x < 1) requestAnimationFrame(step); else finish();
    };
    setTimeout(function () { t0 = performance.now(); requestAnimationFrame(step); }, 450);   /* after the glass has faded up */
  };
  if (img.complete && img.naturalWidth) start(); else { img.addEventListener("load", start, { once: true }); img.addEventListener("error", reveal, { once: true }); }
  window.addEventListener("resize", function () { if (sized && !done) { size(); draw(); } });
})();
