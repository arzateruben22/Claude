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

   A facial is kept as seven widths in minutes, one for each step in the shop's fixed order, most of them often 0.
   Going from one facial to another is then the same as moving seven numbers, and it can turn round at any point.

   The clock is a dish (img/dish.webp, set in style.css). In it lies what is on your face for those minutes: foam, a steamed
   glass, cotton, fruit jelly, clay, oil, sunscreen. The canvas lays them in from two sheets of tiles, one with their color and
   one with which way they face, and lights them there: the tiles turn with the facial, the light stays where it is.
   The SVG over it carries the words. Until the sheets are there, or without WebGL, it draws the slices and the hands as well.
   The big clock prints the small ones too, each when it comes near the screen: any <span class="small" data-steps="wash 5 peel 10
   spf 5"> with its drawing in it, on the page or made by Dial.small. data-left="5" is five minutes with nothing in them.
   The printed picture of a facial is kept, so the same one is never drawn twice.
   tools/ makes the pictures. */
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
    const box = root.document.createElement("span");
    box.className = "small";
    box.dataset.steps = steps.map(function (step) { return step.join(" "); }).join(" ");
    box.append(make("svg", { viewBox: "-26 -26 52 52", "aria-hidden": "true" },
      smallPaths(steps, 24).map(function (d, i) { return make("path", { d: d, "data-step": steps[i][0] }); }).concat(make("circle", { r: 24 }))));
    if (near) near.observe(box);
    return box;
  }

  // ---------------------------------------------------------------- printing the small dials

  const INSIDE = .835;                                  // how much of a little dish's width its floor takes: tools/steps.py
  const prints = {}, queue = [];
  let press = null, working = false;                    // press(steps, left, pixels, zoom) -> canvas, once the big clock has its surface
  const near = root.IntersectionObserver ? new root.IntersectionObserver(function (list) {
    list.forEach(function (one) {
      if (!one.isIntersecting) return;
      near.unobserve(one.target);
      queue.push(one.target);
    });
    work();
  }, { rootMargin: "500px" }) : null;

  /* One a frame, and none while the clock itself is turning. */
  function work() {
    if (working || !press || !queue.length) return;
    working = true;
    root.requestAnimationFrame(function () {
      working = false;
      if (press && !press.busy()) print(queue.shift());
      work();
    });
  }

  function print(box) {
    const wide = box.getBoundingClientRect().width * INSIDE;
    if (!wide || box.querySelector("canvas")) return;
    const words = (box.dataset.steps || "").split(" "), left = +box.dataset.left || 0, steps = [];
    for (let i = 0; i + 1 < words.length; i += 2) steps.push([words[i], +words[i + 1]]);
    const pixels = Math.round(wide * Math.min(2, root.devicePixelRatio || 1) * 1.25), key = [words, left, pixels].join();
    if (!prints[key]) prints[key] = press(steps, left, pixels, Math.max(.5, Math.min(1, .4 + wide / 500)));
    const own = root.document.createElement("canvas");
    own.width = own.height = prints[key].width;
    own.getContext("2d").drawImage(prints[key], 0, 0);
    box.prepend(own);
    box.classList.add("is-printed");
  }

  // ---------------------------------------------------------------- what the canvas draws

  const REACH = 1.32;                                   // the canvas and the dish's picture go this far out, in radii
  const SCENE = `
uniform sampler2D uSheet,uLean;uniform vec2 uMid;uniform float uR,uStart,uEnd,uHand,uPick,uDown,uZoom;uniform vec4 uEdge0,uEdge1;
const vec3 L=vec3(-.4603,-.5604,.6885);                                                           // to the light, from the upper left
const vec2 SHEET=vec2(2.9571,3.2357);                                                             // printed by tools/finish.py: the sheet, and for
const vec3 TILE[7]=vec3[7](vec3(1.4571,3.1964,.3),vec3(.5589,3.1964,.5196),vec3(.9196,1.0393,.8804),vec3(2.3982,2.1179,.5196),
  vec3(2.3982,1.0393,.5196),vec3(.9196,2.1179,.8804),vec3(2.1357,3.1964,.3));                     // each step the pin's place and half its width
const float SOFT[7]=float[7](.27,-.36,.42,-.32,.72,-.36,.34);                                     // how strongly a slope shades. Below 0: clear, bright on its far side
const float GLASS[7]=float[7](0.,.9,0.,.95,0.,1.,0.),SHEEN[7]=float[7](.28,0.,0.,0.,.09,0.,.5),TIGHT[7]=float[7](54.,1.,54.,1.,84.,1.,150.);
const vec3 APRICOT=vec3(1.,.423,.171);const float RIM=.976;
float edge(int i){return i<4?uEdge0[i]:uEdge1[i-4];}
vec2 way(float deg){float a=radians(deg);return vec2(sin(a),-cos(a));}
vec3 lin(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}
float pane(vec3 n){vec2 r=2.*n.z*n.xy-vec2(-.52,-.60);float a=clamp((.21-max(abs(r.x),abs(r.y)))*9.,0.,1.);return a*(1.-.75*smoothstep(.03,.012,abs(r.x)));}

/* The hands: two round bars, the pin, and the ring to hold the long one by. x: how far outside, below 0 inside. y: how high. */
float bow(float d,float w){float k=clamp(-d/w,0.,1.);return w*sqrt(k*(2.-k));}
vec2 rod(vec2 q,vec2 d,float w,float far){float a=dot(q,d),x=abs(dot(q,vec2(-d.y,d.x))),out_=length(vec2(max(0.,max(-a,a-far)),x))-w;return vec2(out_,bow(out_,w));}
vec2 hands(vec2 q){
  float w=uHand*.5,R=uHand*1.56,m=uHand*.66;vec2 b=way(uEnd);
  vec2 k=rod(q,way(uStart),w*.6,.955),c=rod(q,b,w,1.-R);k=vec2(min(k.x,c.x),max(k.y,c.y));
  float d=abs(length(q-b)-R)-m;k=vec2(min(k.x,d),max(k.y,bow(d,m)));
  d=length(q)-uHand*1.4;return vec2(min(k.x,d),max(k.y,d<0.?w+bow(d,uHand*1.4)*.5:0.));}

void main(){
  vec2 q=(uv*uSize-uMid)/uR;float r=length(q),px=1./(uR*uDpr);
  o=vec4(0);if(r>1.32)return;
  float a=mod(degrees(atan(q.x,-q.y))+360.,360.);int s=-1;float turn=0.;
  for(int i=0;i<7;i++){float f=edge(i),t=edge(i+1);if(t-f>.05&&mod(a-f+1080.,360.)<t-f){s=i;turn=(f+t)*.5;}}

  // The walls between the steps: how near the nearest one is, and what they and the rim keep the light from.
  float near=9.,side=0.,dark=0.,wall=max(.0072,1.1/uR);vec2 over=vec2(0);
  if(r<RIM+.01)for(int i=0;i<8;i++){
    if(i>0&&edge(i)-edge(i-1)<.3)continue;
    if(edge(7)-edge(0)<.05)break;
    vec2 d=way(edge(i)),n=vec2(-d.y,d.x);float along=dot(q,d),x=dot(q,n);if(along<0.)continue;
    if(abs(x)<near){near=abs(x);side=x/wall;over=n;}
    float k=x/(-dot(n,L.xy)*.062+1e-5);if(k>0.)dark=max(dark,smoothstep(1.15,.35,k)*min(1.,along*9.));}
  float in_=s<0?0.:smoothstep(RIM+px,RIM-px,r);
  float rim=smoothstep(.962,1.03,length(q+L.xy*.085));

  bool bare=uHand<=0.;vec2 low=hands(q+L.xy*(uDown>.5?.030:.052));float hand=bare?0.:smoothstep(.022,-.014,low.x)*.62+smoothstep(.060,-.05,hands(q+L.xy*.075).x)*.20;
  vec3 c=vec3(0);float solid=0.;

  if(in_>0.){
    vec2 up=way(turn),right=vec2(-up.y,up.x),p=vec2(dot(q,right),dot(q,up))*uZoom;vec3 at=TILE[s];p.x=clamp(p.x,-at.z-.03,at.z+.03);
    vec2 on=vec2(at.x+p.x,at.y-p.y)/SHEET,dx=vec2(1.3*uZoom/(uR*uDpr))/SHEET;
    float lod=log2(max(1.,float(textureSize(uSheet,0).x)*dx.x)),lod2=log2(max(1.,float(textureSize(uLean,0).x)*.5*dx.x));
    c=lin(textureLod(uSheet,on,lod).rgb);
    vec2 lean=(vec2(textureLod(uLean,vec2(on.x*.5,on.y),lod2).r,textureLod(uLean,vec2(on.x*.5+.5,on.y),lod2).r)*255.-128.)/127.;
    vec3 n;n.xy=lean.x*right+lean.y*up;n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));
    float d=dot(n,L)/L.z-1.,k=SOFT[s];d=k>0.?(d<0.?max(d*k,-.75):d*k*.8):d*k;d=tanh(d*1.2)/1.2;
    c*=1.+d;c+=GLASS[s]*pane(n)*.85+SHEEN[s]*pow(max(0.,dot(n,normalize(L+vec3(0,0,1)))),TIGHT[s])*.5;
    c*=1.-.34*exp(-max(0.,near-wall)/.013)-.26*exp(-max(0.,RIM-r)/.022);
    c*=1.-.46*max(dark,rim);
    if(uPick>-.5&&float(s)!=uPick)c=mix(c,APRICOT*(1.-.4*max(dark,rim)),.62);
    solid=in_;c*=solid;
  }else{
    float k=.46*dark*step(r,RIM),over_=mod(a-edge(7)+1080.,360.),left=uEnd-edge(7);                // minutes left over: fine lines on the bare dish, a stain on a small one
    if(left>.5&&over_<left&&r<RIM-.012){float l=bare?0.:abs(fract((q.x+q.y)*uR*.7071/6.5)-.5)*6.5;k=max(k,.62*smoothstep(1.15,.35,l)*smoothstep(RIM-.012,RIM-.03,r));}
    c=vec3(.13,.02,.02)*k;solid=k;}

  // The walls themselves, molded with the dish.
  float w=smoothstep(wall+px,wall-px,near)*smoothstep(RIM+.004,RIM-.004,r);
  if(w>0.){vec3 n=normalize(vec3(over*clamp(side,-1.,1.)*.85,.8));float d=dot(n,L)/L.z;vec3 k=APRICOT*(.50+.52*d)*(1.-.4*rim)+.18*pow(max(0.,dot(n,normalize(L+vec3(0,0,1)))),40.);c=mix(c,k,w);solid=mix(solid,1.,w);}

  // What the hands keep dark, then the hands.
  hand=min(.72,hand)*smoothstep(1.32,1.2,r);c=c*(1.-hand)+vec3(.13,.018,.03)*hand*(1.-solid)*.55;solid=solid+(1.-solid)*hand*.75;
  vec2 h=hands(q);
  if(h.x<px&&!bare){
    const float e=.0012;vec3 n=normalize(vec3(hands(q-vec2(e,0)).y-hands(q+vec2(e,0)).y,hands(q-vec2(0,e)).y-hands(q+vec2(0,e)).y,2.*e*1.25));
    float d=dot(n,L),k=smoothstep(px,-px,h.x);
    vec3 plum=vec3(.045,.0075,.031)*(.45+1.25*max(0.,d))+vec3(.10,.055,.06)*pow(1.-n.z,2.)*max(0.,.3+d)+smoothstep(.34,.06,length(2.*n.z*n.xy-vec2(-.50,-.58)))*.42;
    c=mix(c,plum,k);solid=mix(solid,1.,k);}
  float eye=length(q-way(uEnd))-uHand*.92;                                                         // the button in the ring
  if(eye<px&&!bare){float k=smoothstep(px,-px,eye),b=clamp(1.+eye/(uHand*.92),0.,1.);vec3 n=normalize(vec3((q-way(uEnd))/uHand*.42,1.));
    vec3 cream=mix(vec3(1.,.90,.79),vec3(.045,.0075,.031),uDown)*(.35+.65*dot(n,L)/L.z)*(1.-.45*smoothstep(.55,1.,b));
    c=mix(c,cream,k);solid=mix(solid,1.,k);}

  c=clamp(c/max(solid,1e-4),0.,1.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  o=vec4(clamp(dither(c),0.,1.)*solid,solid);
}`;

  // ---------------------------------------------------------------- the big clock

  function clock(box, options) {
    const opts = options || {};
    const names = opts.names || STEPS;                  // what stands on each slice
    const svg = box.querySelector(".face"), canvas = box.querySelector(".paint");
    const pose = { start: 0, reach: 30, w: widths(null) };
    let from = null, to = null, began = 0, lasts = 0;   // the move under way
    let picked = -1, minute = null, r = 0, hand = 7, moving = false, frame = 0, stop = null;
    let surface = null, slow = false, late = 0, seen = 0;

    const parts = {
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
    svg.replaceChildren(make("defs", {}, [stripes]), parts.spare, make("g", { "class": "slices" }, parts.slices), parts.lit, make("g", {}, parts.names), make("g", {}, parts.numbers), parts.now, parts.first, parts.last, parts.pin, parts.knob, parts.eye);

    function put(node, attributes) { Object.keys(attributes).forEach(function (name) { node.setAttribute(name, attributes[name]); }); }

    /* What does not move. Runs when the box changes size. */
    function measure() {
      const wide = svg.getBoundingClientRect().width;
      if (!wide || Math.abs(wide / 2 - r) < .25) return;
      r = round(wide / 2);
      const big = Math.max(0, Math.min(1.2, (r - PHONE) / (DESK - PHONE)));
      hand = 7 + 7 * big;
      svg.setAttribute("viewBox", [-r, -r, 2 * r, 2 * r].join(" "));
      put(parts.first, { "stroke-width": round(hand * .55) });
      put(parts.last, { "stroke-width": hand });
      put(parts.pin, { r: round(hand * 1.4) });
      put(parts.knob, { r: round(hand * 2.2) });
      put(parts.eye, { r: round(hand * .9) });
      put(parts.now, { d: "M0 " + round(-r * 1.17) + "l5.5 -9.5h-11z" });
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
        const w = pose.w[i], shown = w > .05, mid = point(r * (.79 - .07 * Math.min(1, Math.max(0, (w - 5) / 5))), e[i] + w / 2);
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
      return { uMid: [r * REACH, r * REACH], uR: r, uStart: deg[0], uEnd: deg[0] + pose.reach * 6, uHand: hand / r, uEdge0: deg.slice(0, 4), uEdge1: deg.slice(4, 8), uPick: lit ? picked : -1, uDown: box.closest(".is-held") ? 1 : 0, uZoom: 1 };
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

    /* A phone that can not keep up twice in a row moves in flat colors from then on, and gets its surface back at rest. */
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

    /* A small dial, off the same surface. It goes back to the clock before the screen is next drawn. */
    function off(steps, left, pixels, zoom) {
      let at = 0;
      const deg = [0].concat(widths(steps).map(function (w) { at += w * 6; return at; }));
      surface.set({ uMid: [r * REACH, r * REACH], uR: r, uStart: 0, uEnd: at + left * 6, uHand: 0, uEdge0: deg.slice(0, 4), uEdge1: deg.slice(4, 8), uPick: -1, uDown: 0, uZoom: zoom });
      const whole = surface.copy(), side = whole.width / REACH, out = root.document.createElement("canvas"), g = out.getContext("2d");
      out.width = out.height = Math.min(pixels, Math.round(side));
      g.imageSmoothingQuality = "high";
      g.drawImage(whole, (whole.width - side) / 2, (whole.height - side) / 2, side, side, 0, 0, out.width, out.height);
      surface.set(lines());
      surface.draw();
      return out;
    }
    off.busy = function () { return moving || !r; };

    measure();
    root.document.querySelectorAll(".small").forEach(function (one) { if (near) near.observe(one); });
    if (root.CoreKit && root.CoreKit.gl) {
      const small = Math.min(root.innerWidth, root.innerHeight) < 700 ? "-s" : "";
      Promise.all(["products", "lean"].map(function (name) { const img = new Image(); img.src = "img/" + name + small + ".webp"; return img.decode().then(function () { return img; }); })).then(function (sheets) {
        surface = root.CoreKit.gl(canvas, { fragment: SCENE, mips: true, pictures: { uSheet: sheets[0], uLean: sheets[1] }, values: lines() });
        if (!surface) return;
        press = off;
        work();
        canvas.addEventListener("webglcontextlost", function () { press = null; if (stop) { stop(); stop = null; } surface = null; moving = false; go({}, 0); });
      }).catch(function () { /* the SVG stays */ });
    }
    if (root.ResizeObserver) new root.ResizeObserver(measure).observe(svg);

    return {
      go: go, hold: hold, at: at,
      pick: function (id) { picked = id ? STEPS.indexOf(id) : -1; if (!moving) paint(); },
      now: function (m) { minute = m; drawNow(); }
    };
  }

  root.Dial = { STEPS: STEPS, small: small, smallPaths: smallPaths, slice: slice, point: point, clock: clock };
})(typeof globalThis !== "undefined" ? globalThis : this);
