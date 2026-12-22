/* The clock this site is built around, and its small copies.

     Dial.small(steps)                 a small dial for a row: the facial as a slice of the hour, starting at the 12
     const clock = Dial.clock(box)     the big one. box holds <canvas class="paint"> and <svg class="face">
       clock.go({ start, steps, reach }, ms)
                                       turns to a new time or facial from wherever the hands are now.
                                       start: minutes, any number (735 is a quarter past). steps: [["wash", 5], ...].
                                       reach: how many minutes the visitor has. What the facial leaves over is hatched
       clock.hold(minutes)             puts the long hand there at once: a finger is on it
       clock.pick("mask" | null)       lights one step
       clock.now(minute | null)        the small mark for the time it is
       clock.at(x, y)                  the minutes from the short hand to a point on the screen, and past the pin or not
       clock.strips(width, height)     { wash: canvas, ... }: a cut of every product, or null without WebGL

   A facial is kept as seven widths in minutes, one for each step in the shop's fixed order, most of them often 0.
   Going from one facial to another is then the same as moving seven numbers, and it can turn round at any point.

   The drawing is complete as SVG. The canvas under it paints what would be on your face for those minutes: foam,
   mist, gel, grain, clay, oil, cream. It is drawn in the same frame as the lines, and only when something changes. */
(function (root) {
  "use strict";

  const STEPS = ["wash", "steam", "extract", "peel", "mask", "massage", "spf"];
  const NS = "http://www.w3.org/2000/svg";
  const PHONE = 128, DESK = 318;                        // the two radii the line weights were drawn for

  const round = function (n) { return Math.round(n * 100) / 100; };

  /* A point on the clock: r from the centre, at a minute. */
  function point(r, minute) {
    const a = (minute * 6 - 90) * Math.PI / 180;
    return [round(r * Math.cos(a)), round(r * Math.sin(a))];
  }

  function slice(r, from, to) {
    const width = Math.min(59.999, to - from);
    const a = point(r, from), b = point(r, from + width);
    return "M0 0L" + a.join(" ") + "A" + r + " " + r + " 0 " + (width > 30 ? 1 : 0) + " 1 " + b.join(" ") + "Z";
  }

  function ticks(r, length, every) {
    let d = "";
    for (let m = 0; m < 60; m += 1) {
      if ((m % 5 === 0) === every) d += "M" + point(r, m).join(" ") + "L" + point(r + length, m).join(" ");
    }
    return d;
  }

  function widths(steps) {
    return STEPS.map(function (id) {
      const found = (steps || []).find(function (step) { return step[0] === id; });
      return found ? found[1] : 0;
    });
  }

  const total = function (list) { return list.reduce(function (sum, n) { return sum + n; }, 0); };

  function make(tag, attributes, inside) {
    const node = root.document.createElementNS(NS, tag);
    Object.keys(attributes || {}).forEach(function (name) { node.setAttribute(name, attributes[name]); });
    if (inside) node.append.apply(node, inside);
    return node;
  }

  /* The slices of a small dial, as path data. */
  function smallPaths(steps, r) {
    let at = 0;
    return steps.map(function (step) { const d = slice(r, at, at + step[1]); at += step[1]; return d; });
  }

  function small(steps) {
    return make("svg", { "class": "small", viewBox: "-26 -26 52 52", "aria-hidden": "true" },
      smallPaths(steps, 24).map(function (d) { return make("path", { d: d }); }).concat(make("circle", { r: 24 })));
  }

  // ---------------------------------------------------------------- the products

  /* One light, from the upper left. One colour: Cream, at most a shade or two under it. h() is how high the product
     stands at a point; the light does the rest. The pattern turns with the facial (uTurn), the light does not. */
  const PRODUCTS = `
uniform vec2 uMid;uniform float uR,uTurn;uniform vec4 uEdge0,uEdge1;uniform float uPick;
float edge(int i){return i<4?uEdge0[i]:uEdge1[i-4];}
vec2 cell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 g=vec2(x,y),q=g+vec2(hash(i+g),hash(i+g+7.3))-f;float d=dot(q,q);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}
float soft(vec2 p){return .66*noise(p)+.34*noise(p*1.9+5.);}
float h(int k,vec2 p){
  float r=length(p),a=atan(p.y,p.x);
  if(k==0){vec2 c=cell(p/9.);float big=1.-smoothstep(0.,.75,c.x);vec2 d=cell(p/4.3+3.);
    return .8*sqrt(max(0.,big))+.25*(1.-smoothstep(0.,.7,d.x));}                                   // wash: foam
  if(k==1)return 1.5*soft(p/24.+1.2*soft(p/36.));                                                    // steam: mist
  if(k==2){float t=(p.x*.42-p.y*.9)/8.+4.2*soft(p/47.);return 1.25*sin(t)+.9*soft(p/33.);}           // extract: gel, in thick waves
  if(k==3)return .8*(1.-smoothstep(.05,.75,cell(p/3.3).x))+.5*noise(p/7.);                           // peel: fine grain
  if(k==4){float w=r+3.*noise(vec2(a*7.,r/15.));
    return .75*noise(vec2(w/1.9,a*3.))+.45*noise(vec2(w/5.,a*2.))+.5*sin(w/9.);}                     // mask: clay, brushed
  if(k==5)return 2.4*soft(p/34.+1.3*soft(p/42.));                                                    // massage: oil
  float t=(p.y*.86+p.x*.4)/12.+3.4*soft(p/60.),fold=fract(t/6.2832);                                 // SPF: cream, in soft folds
  return 3.*smoothstep(0.,.8,fold)*(1.-smoothstep(.86,1.,fold))+.6*soft(p/16.);
}
void main(){
  vec2 q=uv*uSize-uMid;float r=length(q);if(r>uR){o=vec4(0);return;}
  float a=mod(degrees(atan(q.y,q.x))+450.,360.);int s=-1;
  for(int i=0;i<7;i++){float f=edge(i),t=edge(i+1);if(t>f&&mod(a-f+1080.,360.)<t-f)s=i;}
  if(s<0){o=vec4(0);return;}
  float c=cos(uTurn),n=sin(uTurn);mat2 turn=mat2(c,-n,n,c);const float e=.7;
  float big=clamp(sqrt(uR/128.),.9,1.5);                                                            // a larger clock, a closer look
  q/=big;float z=h(s,turn*q);
  vec2 g=vec2(h(s,turn*(q+vec2(e,0)))-z,h(s,turn*(q+vec2(0,e)))-z)/e;
  float lift=s==0?2.6:s==1?5.6:s==2?3.:s==3?1.3:s==4?1.5:s==5?8.:3.;
  float gloss=s==0?.25:s==1?0.:s==2?1.:s==3?.1:s==4?0.:s==5?1.:.4;
  vec3 up=normalize(vec3(-g*lift,1.)),l=normalize(vec3(-.55,-.65,.8));
  float shine=pow(max(0.,dot(up,normalize(l+vec3(0,0,1)))),s==2?60.:s==5?46.:22.)*gloss;
  float m=(dot(up,l)/l.z-1.)*.42;m=m<0.?-.17*(1.-exp(m/.17)):m*.35;
  bool lit=float(s)==uPick;
  vec3 base=lit?vec3(.933,.486,.573):vec3(1.,.957,.902),shade=lit?vec3(.88,.43,.54):vec3(.93,.76,.62);
  vec3 col=mix(base,shade,clamp(-m*3.6,0.,1.))+max(m,0.)*.25+shine*.12;
  o=vec4(dither(clamp(col,0.,1.)),1.);
}`;

  // ---------------------------------------------------------------- the big clock

  function clock(box, options) {
    const opts = options || {};
    const names = opts.names || STEPS;                  // what stands on each slice
    const svg = box.querySelector(".face"), canvas = box.querySelector(".paint");
    const pose = { start: 0, reach: 30, w: widths(null) };
    let from = null, to = null, began = 0, lasts = 0;   // the move under way
    let picked = -1, minute = null, r = 0, moving = false, frame = 0, stop = null;
    let surface = null, slow = false, late = 0, seen = 0;

    const parts = {
      rim: make("circle", { "class": "rim" }), minor: make("path", { "class": "tick" }), major: make("path", { "class": "tick tick-5" }),
      spare: make("path", { "class": "spare" }),
      slices: STEPS.map(function (id) { return make("path", { "class": "slice", "data-step": id }); }),
      lit: make("path", { "class": "lit" }),
      names: STEPS.map(function (id, i) { return make("text", { "class": "word" }, [names[i]]); }),
      numbers: STEPS.map(function () { return make("text", { "class": "number" }); }),
      first: make("path", { "class": "hand" }), last: make("path", { "class": "hand" }), pin: make("circle", { "class": "pin" }),
      knob: make("circle", { "class": "pin" }), eye: make("circle", { "class": "eye" }), now: make("path", { "class": "now" })
    };
    const stripes = make("pattern", { id: "stripes", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
      [make("path", { d: "M0 3.5H7", "class": "stripe" })]);
    svg.replaceChildren(make("defs", {}, [stripes]), parts.spare, make("g", { "class": "slices" }, parts.slices), parts.minor, parts.major,
      parts.rim, parts.lit, make("g", {}, parts.names), make("g", {}, parts.numbers), parts.now, parts.first, parts.last, parts.pin, parts.knob, parts.eye);

    function put(node, attributes) { Object.keys(attributes).forEach(function (name) { node.setAttribute(name, attributes[name]); }); }

    /* What does not move: size, ticks, rim. Runs when the box changes size. */
    function measure() {
      const wide = svg.getBoundingClientRect().width;
      if (!wide || Math.abs(wide / 2 - r) < .25) return;
      r = round(wide / 2);
      const big = Math.max(0, Math.min(1.2, (r - PHONE) / (DESK - PHONE)));
      const hand = 7 + 7 * big;
      svg.setAttribute("viewBox", [-r, -r, 2 * r, 2 * r].join(" "));
      put(parts.rim, { r: r });
      put(parts.minor, { d: ticks(r, 5 + 5 * big, false) });
      put(parts.major, { d: ticks(r, 10 + 10 * big, true) });
      put(parts.first, { "stroke-width": round(hand * .55) });
      put(parts.last, { "stroke-width": hand });
      put(parts.pin, { r: round(hand * 1.4) });
      put(parts.knob, { r: round(hand * 2.2) });
      put(parts.eye, { r: round(hand * .9) });
      put(parts.now, { d: "M0 " + (-r - 12 - 10 * big) + "l5.5 -9.5h-11z" });
      drawNow();
      paint();
    }

    function edges() {
      let at = pose.start;
      return pose.w.reduce(function (list, w) { at += w; list.push(at); return list; }, [pose.start]);
    }

    /* Everything that moves, from the pose, in one go. Gives back what the canvas needs for the same moment. */
    function lines() {
      const e = edges(), end = pose.start + pose.reach, done = e[7];
      let count = 0;
      STEPS.forEach(function (id, i) {
        const w = pose.w[i], shown = w > .05, mid = point(r * .72, e[i] + w / 2);
        if (shown) count += 1;
        parts.slices[i].style.display = shown ? "" : "none";
        if (shown) parts.slices[i].setAttribute("d", slice(r, e[i], e[i + 1]));
        [parts.names[i], parts.numbers[i]].forEach(function (word) {
          put(word, { x: mid[0], y: mid[1], opacity: round(Math.max(0, Math.min(1, (w - 2.5) / 2))) });
        });
        if (shown) parts.numbers[i].textContent = count;
      });
      const lit = picked >= 0 && pose.w[picked] > .05;
      parts.lit.style.display = lit ? "" : "none";
      if (lit) parts.lit.setAttribute("d", slice(r, e[picked], e[picked + 1]));
      const over = end - done;
      parts.spare.style.display = over > .05 ? "" : "none";
      if (over > .05) parts.spare.setAttribute("d", slice(r, done, end));
      const a = point(r, pose.start), b = point(r, end);
      parts.first.setAttribute("d", "M0 0L" + a.join(" "));
      parts.last.setAttribute("d", "M0 0L" + b.join(" "));
      put(parts.knob, { cx: b[0], cy: b[1] });
      put(parts.eye, { cx: b[0], cy: b[1] });
      if (opts.onHand) opts.onHand(b[0], b[1]);
      const deg = e.map(function (m) { return (m - pose.start) * 6 + ((pose.start * 6) % 360 + 360) % 360; });
      return { uMid: [r, r], uR: r, uTurn: pose.start * 6 * Math.PI / 180, uEdge0: deg.slice(0, 4), uEdge1: deg.slice(4, 8), uPick: picked };
    }

    function paint() {
      if (!r) return;
      const values = lines();
      if (surface && !(slow && moving)) surface.set(values);
    }

    /* The pose at this moment of the move. True while there is more to come. */
    function advance() {
      const part = lasts ? Math.min(1, (root.performance.now() - began) / lasts) : 1;
      const t = part === 1 ? 1 : 1 - Math.pow(1 - part, 3);
      if (to) {
        pose.start = from.start + (to.start - from.start) * t;
        if (to.reach !== null) pose.reach = from.reach + (to.reach - from.reach) * t;
        pose.w = to.w.map(function (w, i) { return from.w[i] + (w - from.w[i]) * t; });
        if (part === 1) to = null;
      }
      return !!to;
    }

    function rest() {
      moving = false;
      if (stop) { stop(); stop = null; }
      if (slow) { paint(); root.requestAnimationFrame(function () { if (!moving) box.classList.remove("is-flat"); }); }
    }

    /* A phone that can not keep up twice in a row moves in flat cream from then on, and gets its surface back at rest. */
    function keepUp() {
      const t = root.performance.now(), gap = t - seen;
      seen = t;
      late = gap > 40 && gap < 400 ? late + 1 : 0;
      if (late < 2 || slow) return;
      slow = true;
      box.classList.add("is-flat");
      if (stop) { stop(); stop = null; }
      frame = root.requestAnimationFrame(flat);
    }

    function flat() {
      frame = 0;
      if (advance()) frame = root.requestAnimationFrame(flat); else moving = false;
      paint();
      if (!moving) rest();
    }

    function move() {
      if (moving) return;
      moving = true;
      late = 0;
      seen = root.performance.now();
      if (!surface || slow) {
        if (slow) box.classList.add("is-flat");
        return flat();
      }
      // The surface calls this on each of its own frames, so lines and paint can never be a frame apart.
      stop = surface.run(function () {
        const more = advance(), values = lines();
        if (!more) rest(); else keepUp();
        return values;
      });
      if (!moving && stop) { stop(); stop = null; }
    }

    function go(next, ms) {
      const start = next.start === undefined ? (to ? to.start : pose.start) : next.start;
      // The short way round, from wherever the hands are.
      const turn = ((start - pose.start) % 60 + 90) % 60 - 30;
      to = {
        start: pose.start + turn,
        w: next.steps ? widths(next.steps) : (to ? to.w : pose.w.slice()),
        reach: next.reach === undefined ? (to ? to.reach : pose.reach) : next.reach
      };
      from = { start: pose.start, reach: pose.reach, w: pose.w.slice() };
      const same = Math.abs(turn) < .001 && (to.reach === null || Math.abs(to.reach - pose.reach) < .001)
        && to.w.every(function (w, i) { return Math.abs(w - pose.w[i]) < .001; });
      if (same && !moving) { to = null; return; }
      const still = root.CoreKit && root.CoreKit.still && root.CoreKit.still();
      began = root.performance.now();
      lasts = still || !r ? 0 : ms === undefined ? 320 : ms;
      if (lasts) return move();
      advance();
      paint();
    }

    function hold(minutes) {
      pose.reach = minutes;
      if (to) to.reach = null;                          // the facial may still be on its way; the hand is the finger's
      if (!moving) paint();
    }

    function drawNow() {
      parts.now.style.display = minute === null ? "none" : "";
      if (minute !== null) parts.now.setAttribute("transform", "rotate(" + minute * 6 + ")");
    }

    function at(x, y) {
      const place = svg.getBoundingClientRect();
      const dx = x - place.left - place.width / 2, dy = y - place.top - place.height / 2;
      const m = (Math.atan2(dy, dx) * 180 / Math.PI + 90) / 6 - pose.start;
      return { minutes: (m % 60 + 60) % 60, far: Math.hypot(dx, dy) > r * .18 };
    }

    /* Cuts of the seven products for the list of steps. The clock's own surface paints them, then goes back to the clock,
       all before the screen is next drawn. */
    function strips(width, height) {
      if (!surface || !r) return null;
      const dense = canvas.width / (2 * r), out = {};
      const w = Math.min(width, r * 1.2), high = Math.min(height, r * 1.2);
      STEPS.forEach(function (id, i) {
        const full = STEPS.map(function (x, n) { return n <= i ? 0 : 360; }).concat(360);
        surface.set({ uEdge0: full.slice(0, 4), uEdge1: full.slice(4, 8), uTurn: 0, uPick: -1 });
        const whole = surface.copy(), cut = root.document.createElement("canvas");
        cut.width = Math.round(w * dense);
        cut.height = Math.round(high * dense);
        const left = Math.min(r + r * .2, r + Math.sqrt(r * r - high * high / 4) - w - 2);
        cut.getContext("2d").drawImage(whole, left * dense, (r - high / 2) * dense, cut.width, cut.height, 0, 0, cut.width, cut.height);
        out[id] = cut;
      });
      surface.set(lines());
      surface.draw();
      return out;
    }

    measure();
    if (root.CoreKit && root.CoreKit.gl) {
      surface = root.CoreKit.gl(canvas, { fragment: PRODUCTS, values: Object.assign({ uPick: -1 }, r ? lines() : {}) });
      canvas.addEventListener("webglcontextlost", function () { if (stop) { stop(); stop = null; } surface = null; moving = false; go({}, 0); });
    }
    if (root.ResizeObserver) new root.ResizeObserver(measure).observe(svg);

    return {
      go: go, hold: hold, at: at, strips: strips,
      painted: function () { return !!surface; },
      pick: function (id) { picked = id ? STEPS.indexOf(id) : -1; if (!moving) paint(); },
      now: function (m) { minute = m; drawNow(); }
    };
  }

  root.Dial = { STEPS: STEPS, small: small, smallPaths: smallPaths, slice: slice, ticks: ticks, point: point, clock: clock };
})(typeof globalThis !== "undefined" ? globalThis : this);
