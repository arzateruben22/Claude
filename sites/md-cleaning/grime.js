/* The wash: dirt drawn over the photo, and a squeegee the visitor pulls across it.

     Grime.make(w, h, seed)     the dirt, on a canvas of its own. Drawn by code, the same every visit
     Grime.wash(figure, opts)   the squeegee -> { again, redraw }
                                opts.on(isClean): the last of the dirt is gone, or it is back

   The photo itself is never touched. The canvas over it is transparent behind the blade, so what is clean is the
   photo as it is. Three things move the blade: a hand on the photo, the slider for the keyboard, and, until one of
   those is used, the first stretch of scrolling. */
window.Grime = (function () {
  "use strict";

  const SEED = 11;
  const REST = 0.34;            // where the blade waits: the nose of the car clean, the rest not
  const OVER = 1.07;            // far enough past the edge for the blade and its water to leave the picture
  const SCROLL = 260;           // pixels of scrolling that finish the wash
  const SLANT = -Math.tan(8 * Math.PI / 180);   // at rest the blade leans like the type does. Upright it reads as a gap between two photos
  const PULL = Math.tan(7 * Math.PI / 180);     // and this much more or less while it is pulled
  const DRAIN = 900;            // milliseconds until the water has run off

  // ---------------------------------------------------------------- the dirt

  function dice(seed) {
    let s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  }

  function make(w, h, seed) {
    const sheet = document.createElement("canvas");
    sheet.width = w; sheet.height = h;
    const g = sheet.getContext("2d"), r = dice(seed || SEED), k = Math.max(w, h) / 1000;

    // The film: road dust, lighter than dark paint and darker than light paint. Uneven, thicker low down.
    const cloud = document.createElement("canvas"), cw = 48, ch = Math.max(8, Math.round(48 * h / w));
    cloud.width = cw; cloud.height = ch;
    const c = cloud.getContext("2d");
    for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) {
      c.fillStyle = "rgba(128,110,84," + (0.44 + 0.24 * (y / ch) + (r() - 0.5) * 0.26) + ")";
      c.fillRect(x, y, 1, 1);
    }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(cloud, 0, 0, w, h);

    // Runs: where an old rain went down and took some of it along, with a darker foot where it dried.
    g.lineCap = "round";
    for (let i = 0; i < 90; i += 1) {
      const x = r() * w, top = h * (r() * 0.7 - 0.1), long = (40 + r() * 190) * k, wide = (1 + r() * 4) * k;
      const light = r() < 0.45, tone = light ? "176,160,132," : "62,49,34,";
      const run = g.createLinearGradient(0, top, 0, top + long);
      run.addColorStop(0, "rgba(" + tone + "0)");
      run.addColorStop(0.75, "rgba(" + tone + (0.12 + r() * 0.16) + ")");
      run.addColorStop(1, "rgba(" + tone + "0)");
      g.strokeStyle = run; g.lineWidth = wide;
      g.beginPath(); g.moveTo(x, top);
      g.quadraticCurveTo(x + (r() - 0.5) * 8 * k, top + long / 2, x + (r() - 0.5) * 6 * k, top + long);
      g.stroke();
    }

    // Grit.
    for (let i = 0, n = Math.round(w * h / 200); i < n; i += 1) {
      const a = 0.08 + r() * 0.26, size = (0.6 + r() * 1.5) * k;
      g.fillStyle = r() < 0.62 ? "rgba(52,41,28," + a + ")" : "rgba(196,180,150," + a * 0.8 + ")";
      g.fillRect(r() * w, r() * h, size, size);
    }

    // Mud thrown up by the wheels: fine spray, a few drops that ran, thickest at the bottom edge.
    for (let i = 0; i < 60; i += 1) {
      const cx = r() * w, cy = h * (0.62 + r() * 0.42), reach = (30 + r() * 110) * k, away = -Math.PI / 2 + (r() - 0.5) * 2.2;
      for (let j = 0, n = 26 + Math.floor(r() * 50); j < n; j += 1) {
        const far = r() * r() * reach, turn = away + (r() - 0.5) * 1.3;
        const x = cx + Math.cos(turn) * far * 1.8, y = cy + Math.sin(turn) * far;
        const size = (0.5 + Math.pow(r(), 6) * 3.8) * k, a = 0.3 + r() * 0.4;
        g.fillStyle = "rgba(" + (r() < 0.7 ? "60,46,31," : "88,71,49,") + a + ")";
        g.beginPath(); g.arc(x, y, size, 0, 6.2832); g.fill();
        if (size < 2 * k || r() < 0.6) continue;
        const long = size * (3 + r() * 14), ran = g.createLinearGradient(0, y, 0, y + long);
        ran.addColorStop(0, "rgba(60,46,31," + a * 0.8 + ")"); ran.addColorStop(1, "rgba(60,46,31,0)");
        g.fillStyle = ran;
        g.beginPath(); g.moveTo(x - size * 0.7, y); g.lineTo(x + size * 0.7, y); g.lineTo(x + size * 0.15, y + long); g.lineTo(x - size * 0.15, y + long); g.fill();
      }
    }

    // Rain that dried: small pale patches, no two alike.
    for (let i = 0; i < 420; i += 1) {
      const x = r() * w, y = r() * h, size = (1 + r() * r() * 4.5) * k;
      g.fillStyle = "rgba(205,192,166," + (0.05 + r() * 0.13) + ")";
      g.beginPath(); g.ellipse(x, y, size, size * (0.7 + r() * 0.5), r() * 3, 0, 6.2832); g.fill();
    }
    return sheet;
  }

  // ---------------------------------------------------------------- the blade, two ways to draw it

  /* On the graphics chip. d is the distance to the blade: above zero is wiped. Water bends the photo and drains. */
  const WATER = `
uniform sampler2D uPhoto,uDirt;uniform float uX,uLean,uWet,uRun;uniform vec4 uCrop;
vec3 photo(vec2 p){return texture(uPhoto,uCrop.xy+clamp(p/uSize,0.,1.)*uCrop.zw).rgb;}
float film(vec2 p){p.y-=uRun*70.;return noise(p*vec2(.09,.022))*.7+noise(p*vec2(.21,.07)+9.)*.3;}
void main(){
  vec2 p=uv*uSize;
  float d=uX+(p.y-uSize.y*.5)*uLean-p.x;
  if(d<0.){
    vec4 g=texture(uDirt,uv);
    float push=uWet*smoothstep(-20.,-3.,d+9.*noise(vec2(p.y*.09,uRun*5.)));
    o=mix(g,vec4(.18,.14,.09,1.),push*.72);
  }else{
    float reach=uWet*min(1.,uSize.x/560.)*(24.+62.*noise(vec2(p.y*.022,uRun*1.4))+12.*noise(vec2(p.y*.055,3.)));
    float a=smoothstep(0.,7.,reach-d);
    vec2 e=vec2(1.5,0.);
    float h=film(p);
    vec2 slope=vec2(film(p+e.xy)-h,film(p+e.yx)-h)/1.5;
    vec3 c=photo(p+clamp(slope*110.,-6.,6.));
    float lit=smoothstep(.015,.07,slope.x-slope.y*.6);
    float rim=smoothstep(3.5,0.,abs(reach-d-4.))*smoothstep(.45,.8,noise(vec2(p.y*.035,uRun*2.+4.)));
    c=c*1.05+vec3(.80,.93,1.)*(lit*.30+rim*.42+.05);
    vec2 cell=floor(p/15.),q=fract(p/15.)-.5;
    float die=hash(cell+3.);
    q-=(vec2(hash(cell),hash(cell+17.))-.5)*.5;
    float size=(.10+.20*hash(cell+31.))*smoothstep(0.,.4,uWet)*step(d,reach+95.*uWet)*step(.62,die);
    float drop=smoothstep(size,size-.07,length(q))*step(.03,size);
    vec3 bead=photo(p-q*52.)*mix(1.,.72,smoothstep(.3,1.,length(q)/max(size,.01)))+smoothstep(.09,.02,length(q+size*.35))*.8;
    c=mix(c,bead,drop*(1.-a));
    a=max(a,drop);
    o=vec4(min(c,1.),1.)*a;
  }
  float rubber=1.-smoothstep(3.,4.,abs(d)),edge=smoothstep(3.,4.,d)*(1.-smoothstep(5.5,6.5,d));
  o=mix(o,vec4(.043,.051,.063,1.),rubber);
  o=mix(o,vec4(.659,.902,1.,1.),edge);
}`;

  function onChip(canvas, img, dirt) {
    if (!window.CoreKit || !window.CoreKit.gl) return null;
    const s = window.CoreKit.gl(canvas, { fragment: WATER, pictures: { uPhoto: img, uDirt: dirt }, values: { uX: 0, uLean: 0, uWet: 0, uRun: 0, uCrop: [0, 0, 1, 1] } });
    if (!s) return null;
    return {
      size: function (w, h, dirty) { s.picture("uDirt", dirty); s.set({ uCrop: cropOf(img, w, h) }); },
      show: function (b) { s.set({ uX: b.x, uLean: b.lean, uWet: b.wet, uRun: b.run }); },
      /* every frame, for as long as step() says so */
      play: function (step) {
        let last = null, stop = null;
        stop = s.run(function (seconds) {
          const b = step(last === null ? 0 : (seconds - last) * 1000);
          last = seconds;
          if (b.done && stop) stop();
          return { uX: b.x, uLean: b.lean, uWet: b.wet, uRun: b.run };
        });
      }
    };
  }

  /* The same crop of the photo as the picture under the canvas shows: object-fit cover, at its object-position. */
  function cropOf(img, w, h) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const part = [w / scale / img.naturalWidth, h / scale / img.naturalHeight];
    const at = getComputedStyle(img).objectPosition.split(" ").map(function (n) { return parseFloat(n) / 100; });
    return [(1 - part[0]) * at[0], (1 - part[1]) * at[1], part[0], part[1]];
  }

  /* No WebGL: the same blade, without the water. */
  function onPaper(canvas) {
    const g = canvas.getContext("2d");
    if (!g) return null;
    let dirt = null, scale = 1;
    /* What lies between two lines along the blade, from and to pixels away from it. */
    function strip(b, from, to) {
      const top = (b.x - canvas.height / scale / 2 * SLANT) * scale, foot = (b.x + canvas.height / scale / 2 * SLANT) * scale;
      g.beginPath();
      g.moveTo(top + from * scale, 0); g.lineTo(top + to * scale, 0);
      g.lineTo(foot + to * scale, canvas.height); g.lineTo(foot + from * scale, canvas.height);
      g.fill();
    }
    function show(b) {
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.drawImage(dirt, 0, 0);
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "#000";
      strip(b, -1e5, 0);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "#A8E6FF"; strip(b, -5.5, -3.5);
      g.fillStyle = "#0B0D10"; strip(b, -3.5, 3.5);
      canvas.classList.add("is-drawn");
    }
    return {
      size: function (w, h, dirty) { dirt = dirty; canvas.width = dirty.width; canvas.height = dirty.height; scale = dirty.width / w; },
      show: show,
      play: function (step) {
        let last = 0;
        requestAnimationFrame(function tick(now) {
          const b = step(last ? Math.min(100, now - last) : 16);
          last = now;
          show(b);
          if (!b.done) requestAnimationFrame(tick);
        });
      }
    };
  }

  // ---------------------------------------------------------------- the hand

  function wash(figure, opts) {
    const img = figure.querySelector("img"), canvas = figure.querySelector("canvas"), slider = figure.querySelector("input");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, draw = null, playing = false, isClean = null, touched = false;
    let aim = still ? 0.5 : REST;     // where the blade belongs, 0 to 1
    let lag = 0;                      // how far behind it still is after a jump. Goes to nothing in a moment
    let ease = 45;                    // how fast lag goes, in milliseconds
    let at = aim, lean = SLANT, wet = 0, run = 0, pull = 0;

    function blade(done) { return { x: at * w, lean: lean, wet: wet, run: run, done: done }; }

    function settle() {
      const p = Math.round(Math.min(1, Math.max(0, aim)) * 100);
      if (slider.value !== String(p)) slider.value = p;
      slider.setAttribute("aria-valuetext", p >= 100 ? "Clean" : p + " percent clean");
      if ((p >= 100) !== isClean) { isClean = p >= 100; opts.on(isClean); }
    }

    /* One frame: the blade catches up, leans the way it is pulled, and the water it left runs off. */
    function step(ms) {
      const before = at;
      lag = Math.abs(lag) < 0.0008 ? 0 : lag * Math.exp(-ms / ease);
      at = aim + lag;
      if (ms > 0) {
        const speed = (at - before) * w / ms;                     // pixels a millisecond
        pull += (speed - pull) * (1 - Math.exp(-ms / 40));
        lean += (SLANT + Math.max(-PULL, Math.min(PULL, pull * 0.16)) - lean) * (1 - Math.exp(-ms / 55));
        if (Math.abs(speed) > 0.01) wet = Math.min(1, wet + ms / 90);
        else wet = Math.max(0, wet - ms / DRAIN);
        run += ms / 1000;
      }
      const done = ms > 0 && !lag && wet === 0 && Math.abs(lean - SLANT) < 0.002;
      if (done) { lean = SLANT; pull = 0; playing = false; canvas.hidden = aim > 1; }
      return blade(done);
    }

    function go(next, jump) {
      const to = next >= 0.985 ? OVER : Math.max(0, next);
      const from = at;
      aim = to;
      settle();
      if (!draw) { at = to; return; }
      canvas.hidden = false;
      if (still) { at = to; canvas.hidden = to > 1; draw.show(blade(true)); return; }
      if (jump) { lag = from - to; ease = jump; }
      if (!playing) { playing = true; draw.play(step); }
    }

    function fit() {
      const box = figure.querySelector(".car-view").getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!box.width || !box.height || (Math.round(box.width) === w && Math.round(box.height) === h)) return;
      w = Math.round(box.width); h = Math.round(box.height);
      const dirt = make(Math.round(w * dpr), Math.round(h * dpr), SEED);
      if (!draw) draw = onChip(canvas, img, dirt) || onPaper(canvas);
      if (!draw) return;
      draw.size(w, h, dirt);
      draw.show(blade(true));
    }

    function start() {
      canvas.hidden = false;
      fit();
      if (!draw) { canvas.hidden = true; return; }
      figure.classList.add("is-washable");
      let waiting = 0;
      new ResizeObserver(function () { clearTimeout(waiting); waiting = setTimeout(fit, 120); }).observe(figure);
      byHand(); bySlider();
      if (still) { go(aim); return; }
      byScroll();
      if (!touched && scrollY < 40) { at = 0.02; go(REST, 170); }        // the first pull, once
    }

    function byScroll() {
      function follow() {
        if (touched) return removeEventListener("scroll", follow);
        go(REST + (1 - REST) * Math.min(1, Math.max(0, scrollY) / SCROLL));
      }
      addEventListener("scroll", follow, { passive: true });
      if (scrollY > 40) follow();
    }

    function byHand() {
      const view = figure.querySelector(".car-view");
      let hold = null;
      function part(event) { return (event.clientX - view.getBoundingClientRect().left) / w; }
      view.addEventListener("pointerdown", function (event) {
        if (event.button || hold) return;
        hold = { id: event.pointerId, x: event.clientX, y: event.clientY, has: false };
      });
      view.addEventListener("pointermove", function (event) {
        if (!hold || event.pointerId !== hold.id) return;
        if (!hold.has) {
          const dx = Math.abs(event.clientX - hold.x), dy = Math.abs(event.clientY - hold.y);
          if (dx < 8 || dx < dy) return;                          // an upright swipe is the page's
          hold.has = touched = true;
          view.setPointerCapture(event.pointerId);
          figure.classList.add("is-held");
          go(part(event), 45);
          return;
        }
        go(part(event));
      });
      function release(event) {
        if (!hold || event.pointerId !== hold.id) return;
        const was = hold;
        hold = null;
        figure.classList.remove("is-held");
        if (event.type === "pointercancel") return;
        if (!was.has) { touched = true; go(part(event), 90); }      // a tap
        else if (aim > 0.94 && aim < 1) go(1, 70);                  // near enough: the last bit goes by itself
      }
      view.addEventListener("pointerup", release);
      view.addEventListener("pointercancel", release);
    }

    function bySlider() {
      slider.disabled = false;
      slider.addEventListener("input", function () { touched = true; go(Number(slider.value) / 100, 60); });
    }

    if (img.complete && img.naturalWidth) start();
    else img.addEventListener("load", start, { once: true });

    return { again: function () { touched = true; go(still ? 0 : REST * 0.35, 170); } };
  }

  return { make: make, wash: wash };
})();
