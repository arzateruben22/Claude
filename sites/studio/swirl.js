/* Rainbow swirl that follows the cursor.
   Renderer and pointer plumbing ported from the library's
   prompts/animated-shader-hero.md (raw WebGL2, no dependencies):
   one full-screen triangle strip, a fragment shader, a uniform loop.
   The shader is new: thin rainbow ribbons that twist around the
   smoothed pointer, kept off the headline side on wide screens.
   - Reduced motion: one still frame.
   - Paused when the hero is off screen or the tab is hidden.
   - Touch: follows the finger; drifts on its own when idle; 30fps cap.
   - No WebGL2: the hero gets a soft CSS glow instead (.nogl). */
(function () {
  var canvas = document.querySelector(".swirl");
  if (!canvas) return;
  var hero = canvas.parentElement;
  var gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) { hero.classList.add("nogl"); return; }

  var VERT = "#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var FRAG = [
    "#version 300 es",
    "precision highp float;",
    "uniform vec2 uRes;uniform float uTime;uniform vec2 uPointer;uniform float uIntro;uniform float uMask;",
    "out vec4 o;",
    "vec3 hue(float h){return .5+.5*cos(6.28318*(h+vec3(0.,.33,.67)));}",
    "void main(){",
    "  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;",
    "  vec2 m=(uPointer-.5*uRes)/uRes.y;",
    "  vec2 d=uv-m;float r=length(d);",
    // twist strongest at the pointer, breathing slowly over time
    "  float ang=(1.5+.5*sin(uTime*.4))*exp(-r*2.4);",
    "  float c=cos(ang),s=sin(ang);",
    "  vec2 p=m+mat2(c,-s,s,c)*d;",
    "  vec3 col=vec3(0.);",
    "  for(int i=0;i<7;i++){",
    "    float fi=float(i);float t=uTime*.22+fi*1.7;",
    "    float y=.17*sin(p.x*2.1+t)+.06*sin(p.x*4.7-t*1.3+fi)+(fi-3.)*.045+.35*m.y*exp(-abs(p.x-m.x)*1.5);",
    "    float dist=abs(p.y-y);",
    "    float w=.0022+.0012*sin(t+p.x*3.);",
    "    col+=hue(p.x*.22+fi*.11+uTime*.04)*(w/(dist+.0025))*.32;",
    "  }",
    "  col*=.75+.9*exp(-r*3.5);",
    // keep the left (headline) side dark on wide screens
    "  float x=gl_FragCoord.x/uRes.x;",
    "  float yv=gl_FragCoord.y/uRes.y;",
    // phones: text sits on top, the phone below; dim the top instead
    "  col*=mix(mix(.22,1.,smoothstep(.58,.3,yv)),smoothstep(.38,.66,x),uMask);",
    "  col*=uIntro;",
    "  col=1.-exp(-col*1.1);",
    "  o=vec4(col,1.);",
    "}"
  ].join("\n");

  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  var vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) { hero.classList.add("nogl"); return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { hero.classList.add("nogl"); return; }
  gl.useProgram(prog);
  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 1, -1, -1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var U = {};
  ["uRes", "uTime", "uPointer", "uIntro", "uMask"].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var coarse = matchMedia("(pointer: coarse)").matches;
  var dpr = 1, W = 0, H = 0;
  // pointer in canvas pixels, origin bottom-left (as gl_FragCoord)
  var target = [0, 0], cur = [0, 0], lastMove = -1e9, started = performance.now();

  function home() { return [W * (W < 720 ? 0.5 : 0.74), H * (W < 720 ? 0.35 : 0.5)]; }
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var r = hero.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }
    if (performance.now() - lastMove > 4000) { target = home(); }
  }
  function onMove(e) {
    var r = hero.getBoundingClientRect();
    target = [(e.clientX - r.left) * dpr, (r.bottom - e.clientY) * dpr];
    lastMove = performance.now();
  }
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });

  function draw(now) {
    var t = (now - started) / 1000;
    var idle = now - lastMove > 2500;
    if (idle && !still.matches) {
      // slow drift around the resting point so a phone still sees motion
      var h = home();
      target = [h[0] + Math.sin(t * 0.35) * W * 0.12, h[1] + Math.sin(t * 0.5) * H * 0.1];
    }
    var k = still.matches ? 1 : 0.075;
    cur[0] += (target[0] - cur[0]) * k; cur[1] += (target[1] - cur[1]) * k;
    gl.uniform2f(U.uRes, W, H);
    gl.uniform1f(U.uTime, still.matches ? 6.0 : t);
    gl.uniform2f(U.uPointer, cur[0], cur[1]);
    gl.uniform1f(U.uIntro, still.matches ? 1 : Math.min(1, t / 1.4));
    gl.uniform1f(U.uMask, W / dpr >= 720 ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  var raf = 0, visible = true, last = 0;
  function loop(now) {
    raf = 0;
    if (!visible || document.hidden || still.matches) return;
    if (!coarse || now - last >= 33) { last = now; draw(now); }
    raf = requestAnimationFrame(loop);
  }
  function kick() {
    if (still.matches) { size(); cur = target.slice(); draw(performance.now()); return; }
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
  }

  size(); cur = target = home(); cur = cur.slice();
  new ResizeObserver(function () { size(); if (still.matches) kick(); }).observe(hero);
  new IntersectionObserver(function (es) { visible = es[0].isIntersecting; kick(); }).observe(hero);
  document.addEventListener("visibilitychange", kick);
  if (still.addEventListener) still.addEventListener("change", kick);
  canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; hero.classList.add("nogl"); });
  requestAnimationFrame(function () { canvas.classList.add("on"); kick(); });
})();
