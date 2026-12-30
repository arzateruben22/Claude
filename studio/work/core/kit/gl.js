/* One small drawing surface on the graphics chip, for a site's one great moment: paint under a lamp,
   light on a floor, water on glass. Optional. A site that does not need it does not load it.

     <script defer src="../core/kit/gl.js"></script>

     const s = CoreKit.gl(canvas, { fragment: SOURCE, values: { uLamp: [0.5, 0.5] }, pictures: { uPhoto: img } });
     if (!s) return;                 // no WebGL here: the SVG or picture that was already there stays

     s.set({ uLamp: [x, y] })        changes values and draws once, on the next frame
     s.to({ uLight: 1 }, 500, ease)  eases numbers there over that many milliseconds, then stops drawing.
                                     Jumps when the visitor asked for less motion. -> Promise
     s.run(fn) -> stop()             draws on every frame while it is on screen. fn(seconds) returns values to set.
                                     One still frame when the visitor asked for less motion
     s.picture("uDirt", source)      an <img>, <canvas> or ImageBitmap. Give it again after it changed
     s.copy(width, height)           a 2D canvas with the picture as it is now
     s.destroy()                     lets the graphics memory go

   Two more options: dpr, the most canvas pixels for each CSS pixel (2), and mips: true for photographs that are
   larger than the canvas, so that fine detail stays calm when it is drawn small. Read them with textureLod.

   The fragment source is only the body: your own uniforms and functions, then void main() that writes `o`.
   Already declared for you:

     in vec2 uv                      0 to 1 across the canvas, 0,0 at the TOP left, like CSS
     uniform vec2 uSize              the canvas in CSS pixels
     uniform float uDpr              canvas pixels per CSS pixel
     out vec4 o                      the colour, with premultiplied alpha
     float hash(vec2) noise(vec2) fbm(vec2)
     vec3 dither(vec3)               hides the steps in a dark gradient. Put it round the last colour

   Rules: one surface on a page. The page is complete without it, and prices are on screen before it starts.
   The canvas gets the class "is-drawn" with its first frame, and loses it if the graphics chip is taken away,
   so a style like  .paint canvas:not(.is-drawn) { opacity: 0 }  always shows the still picture instead. */
(function (root) {
  "use strict";

  const Kit = root.CoreKit = root.CoreKit || {};
  const MOST_PIXELS = 2.2e6;         // a large desktop panel is drawn a little softer, not slower

  const VERTEX = "#version 300 es\n" +
    "in vec2 aAt;out vec2 uv;void main(){uv=vec2(aAt.x*.5+.5,.5-aAt.y*.5);gl_Position=vec4(aAt,0.,1.);}";

  const BEFORE = "#version 300 es\n" +
    "precision highp float;precision highp int;\n" +
    "in vec2 uv;out vec4 o;uniform vec2 uSize;uniform float uDpr;\n" +
    "float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n" +
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);" +
    "return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}\n" +
    "float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+17.;a*=.5;}return v;}\n" +
    "vec3 dither(vec3 c){return c+(hash(gl_FragCoord.xy)-.5)/255.;}\n" +
    "#line 1\n";

  function lessMotion() {
    return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  Kit.gl = function (canvas, options) {
    const opts = options || {};
    const gl = canvas && canvas.getContext && canvas.getContext("webgl2", {
      alpha: opts.alpha !== false, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      powerPreference: "low-power", preserveDrawingBuffer: false
    });
    if (!gl) return null;

    const values = Object.assign({}, opts.values);
    const pictures = {};               // name -> { source, texture, unit, stale }
    let program = null, places = {}, frame = 0, gone = false, lost = false, drawn = false;
    let width = 0, height = 0, dpr = 1, onScreen = true;
    let running = null, began = 0, spent = 0, easing = null;

    // ---- the program

    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
      if (!gl.isContextLost()) console.warn("CoreKit.gl: " + gl.getShaderInfoLog(shader));
      return null;
    }

    function build() {
      const vertex = compile(gl.VERTEX_SHADER, VERTEX);
      const fragment = vertex && compile(gl.FRAGMENT_SHADER, BEFORE + opts.fragment);
      if (!fragment) return false;
      program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.bindAttribLocation(program, 0, "aAt");
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        if (!gl.isContextLost()) console.warn("CoreKit.gl: " + gl.getProgramInfoLog(program));
        return false;
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 1, -1, -1, 1, 1, 1, -1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      places = {};
      const many = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < many; i += 1) {
        const info = gl.getActiveUniform(program, i);
        const name = info.name.replace(/\[0\]$/, "");
        places[name] = { at: gl.getUniformLocation(program, info.name), type: info.type, list: info.size > 1 };
      }
      Object.keys(pictures).forEach(function (name) { pictures[name].texture = null; pictures[name].stale = true; });
      return true;
    }

    // ---- values

    function send(name, value) {
      const place = places[name];
      if (!place || value === undefined || value === null) return;
      const list = typeof value === "number" || typeof value === "boolean" ? [Number(value)] : value;
      if (place.type === gl.FLOAT) gl.uniform1fv(place.at, list);
      else if (place.type === gl.FLOAT_VEC2) gl.uniform2fv(place.at, list);
      else if (place.type === gl.FLOAT_VEC3) gl.uniform3fv(place.at, list);
      else if (place.type === gl.FLOAT_VEC4) gl.uniform4fv(place.at, list);
      else if (place.type === gl.INT || place.type === gl.BOOL) gl.uniform1iv(place.at, list);
    }

    function sendPictures() {
      Object.keys(pictures).forEach(function (name) {
        const picture = pictures[name];
        if (!places[name]) return;
        gl.activeTexture(gl.TEXTURE0 + picture.unit);
        if (!picture.texture) picture.texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, picture.texture);
        if (picture.stale) {
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture.source);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (opts.mips) gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opts.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          picture.stale = false;
        }
        gl.uniform1i(places[name].at, picture.unit);
      });
    }

    // ---- size and frames

    function measure() {
      width = canvas.clientWidth || canvas.width;
      height = canvas.clientHeight || canvas.height;
      dpr = Math.min(root.devicePixelRatio || 1, opts.dpr || 2);
      const pixels = width * height * dpr * dpr;
      if (pixels > MOST_PIXELS) dpr *= Math.sqrt(MOST_PIXELS / pixels);
      const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    }

    function draw() {
      if (gone || lost || !program || !width || !height) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      send("uSize", [width, height]);
      send("uDpr", dpr);
      Object.keys(values).forEach(function (name) { send(name, values[name]); });
      sendPictures();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!drawn) { drawn = true; canvas.classList.add("is-drawn"); }
    }

    function ask() {
      if (!frame && !gone && !lost) frame = root.requestAnimationFrame(tick);
    }

    function tick(now) {
      frame = 0;
      let again = false;
      if (easing) {
        const part = Math.min(1, Math.max(0, (now - easing.from) / easing.ms));
        const curved = part === 1 ? 1 : easing.curve(part);
        Object.keys(easing.end).forEach(function (name) {
          const a = easing.start[name], b = easing.end[name];
          values[name] = Array.isArray(b) ? b.map(function (v, i) { return a[i] + (v - a[i]) * curved; }) : a + (b - a) * curved;
        });
        if (part < 1) again = true;
        else { const done = easing.done; easing = null; done(true); }
      }
      if (running && onScreen && !lessMotion()) {
        spent += Math.min(100, now - began);
        began = now;
        Object.assign(values, running(spent / 1000) || {});
        again = true;
      }
      draw();
      if (again) ask();
    }

    // ---- what a site calls

    const surface = {
      set: function (next) { Object.assign(values, next); ask(); return surface; },

      to: function (next, ms, curve) {
        if (easing) { const stop = easing.done; easing = null; stop(false); }
        if (!ms || lessMotion() || gone) { surface.set(next); return Promise.resolve(true); }
        return new Promise(function (done) {
          const start = {};
          Object.keys(next).forEach(function (name) {
            const have = values[name];
            start[name] = Array.isArray(have) ? have.slice() : have === undefined ? next[name] : have;
          });
          easing = {
            from: root.performance.now(), ms: ms, start: start, end: next, done: done,
            curve: curve || function (t) { return 1 - Math.pow(1 - t, 3); }
          };
          ask();
        });
      },

      run: function (fn) {
        running = fn;
        began = root.performance.now();
        Object.assign(values, fn(spent / 1000) || {});
        ask();
        return function () { if (running === fn) running = null; };
      },

      picture: function (name, source) {
        if (!pictures[name]) pictures[name] = { unit: Object.keys(pictures).length, texture: null };
        pictures[name].source = source;
        pictures[name].stale = true;
        ask();
        return surface;
      },

      copy: function (w, h) {
        const out = root.document.createElement("canvas");
        out.width = w || canvas.width;
        out.height = h || canvas.height;
        draw();                                   // the picture is only sure to be there right after drawing
        out.getContext("2d").drawImage(canvas, 0, 0, out.width, out.height);
        return out;
      },

      draw: draw,

      destroy: function () {
        if (gone) return;
        gone = true;
        root.cancelAnimationFrame(frame);
        if (easing) { easing.done(false); easing = null; }
        running = null;
        watching.forEach(function (stop) { stop(); });
        const ext = gl.getExtension("WEBGL_lose_context");
        if (ext && !gl.isContextLost()) ext.loseContext();
      }
    };

    // ---- the page around it

    const watching = [];
    function listen(target, name, fn) {
      target.addEventListener(name, fn);
      watching.push(function () { target.removeEventListener(name, fn); });
    }
    listen(canvas, "webglcontextlost", function (event) {
      if (gone) return;
      event.preventDefault();
      lost = true;
      drawn = false;
      canvas.classList.remove("is-drawn");
    });
    listen(canvas, "webglcontextrestored", function () {
      lost = false;
      if (build()) ask();
    });
    if (root.ResizeObserver) {
      const sizes = new root.ResizeObserver(function () { measure(); ask(); });
      sizes.observe(canvas);
      watching.push(function () { sizes.disconnect(); });
    }
    if (root.IntersectionObserver) {
      const sight = new root.IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        began = root.performance.now();
        if (onScreen && running) ask();
      });
      sight.observe(canvas);
      watching.push(function () { sight.disconnect(); });
    }

    Object.keys(opts.pictures || {}).forEach(function (name) { surface.picture(name, opts.pictures[name]); });
    if (!build()) { surface.destroy(); return null; }
    measure();
    ask();
    return surface;
  };
})(typeof window !== "undefined" ? window : globalThis);
