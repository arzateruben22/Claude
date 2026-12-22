/* The lacquered panel: one square of paint, taped down the middle, under a lamp the visitor moves.

     const panel = LacquerPanel(element, { color, left, right, onMove });
     panel.color(color)            a new paint color, wiped on from the left
     panel.sides(left, right)      what each half shows: [marks, haze, gloss, problem]
     panel.lamp(x, y)              0 to 1 across and down
     panel.rest(y)                 back behind the tape, where both halves are lit

   Swirl marks are drawn as four sizes of short arcs. An arc only lights up where it runs across the light, and it is
   bent to the circle it lies on, so the marks close round the lamp the way they do on a real hood.
   Nothing is drawn unless something changed. Without WebGL2 the same panel is made of two gradients and an SVG. */
(function (root) {
  "use strict";

  const FRAGMENT = `
uniform vec2 uLamp; uniform vec3 uBase; uniform float uFlake, uVis, uWipe, uFlakeNext, uVisNext; uniform vec3 uNext;
uniform vec4 uLeft, uRight;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float swirls(vec2 p, vec2 lamp){
  float far=length(p-lamp), light=1.05*exp(-far/58.)+.16*exp(-far/150.);
  if(light<.012) return 0.;
  float sum=0.; vec4 cell=vec4(4.,6.5,10.,17.);
  for(int k=0;k<4;k++){ float s=cell[k]; vec2 g=floor(p/s);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 c=g+vec2(x,y); float a=hash(c+float(k)*71.)*3.14159;
      vec2 m=(c+.5+.8*(vec2(hash(c+3.7),hash(c+9.1))-.5))*s, d=vec2(cos(a),sin(a)), to=lamp-m;
      float R=max(length(to),6.); vec2 l=to/R;
      float across=1.-smoothstep(.05,.34,abs(dot(d,l)));
      if(across<=0.) continue;
      vec2 n=vec2(-d.y,d.x); n*=sign(dot(n,l)); float t=dot(p-m,d);
      vec2 q=p-n*t*t/(2.*R);
      float line=smoothstep(.58,.08,seg(q,m-d*s*1.05,m+d*s*1.05));
      sum+=line*across*(.25+.75*hash(c+21.)); } }
  return min(1.2,sum)*light; }
float spots(vec2 p, vec2 lamp){ float s=26., sum=0.; vec2 g=floor(p/s);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=g+vec2(x,y); if(hash(c+5.)<.45) continue;
    vec2 m=(c+.5+.7*(vec2(hash(c),hash(c+8.))-.5))*s; float r=3.+4.5*hash(c+2.); float d=length((p-m)*vec2(1.,1.+.2*hash(c+4.)));
    sum+=smoothstep(1.3,.2,abs(d-r))*.9+smoothstep(r,0.,d)*.10; }
  return sum*exp(-length(p-lamp)/95.); }
vec3 side(vec2 p, vec2 box, vec4 st, vec3 base, float flake, float vis){
  vec2 lamp=uLamp*box, q=p;
  q+=6.*st.x*vec2(noise(p*.045)-.5,noise(p*.045+31.)-.5);
  float d=length(q-lamp), gloss=st.z;
  float shade=1.-.34*smoothstep(0.,1.,p.y/box.y);
  float sp=64.*(1.+1.2*st.y), glow=exp(-d*d/(2.*sp*sp))*.72+.22*exp(-d/150.)+.14*exp(-d/340.);
  float pale=smoothstep(.35,.95,dot(base,vec3(.34)));                 // light paint gives back more of the room and less of the lamp
  vec3 c=base*mix(shade,1.,pale*.6)*(mix(.36,.66,pale)+mix(.72+.38*max(0.,gloss-.7),.30,pale)*glow);
  c+=vec3(1.,.98,.95)*(.10+.16*st.y)*(1.-.45*pale)*exp(-d*d/(2.*sp*sp*.36));
  float disc=17.+15.*st.y;
  c+=vec3(1.,.985,.95)*gloss*exp(-pow(d/disc,mix(14.,3.,clamp(st.y*3.+st.x*.35,0.,1.))));
  c+=vec3(1.,.97,.93)*mix(.30,-.10,pale)*gloss*(1.-min(1.,st.y*2.+st.x*.5))*exp(-abs(d-disc-7.)/2.2);
  c+=vec3(1.)*st.y*.13*exp(-d/130.);
  c+=flake*(.35+base)*smoothstep(.90,1.,hash(floor(p*1.1)))*.26*exp(-d/95.);
  float prob=st.w;
  if(prob<.5){ if(st.x*vis>.015) c+=vec3(1.,.97,.93)*st.x*vis*swirls(p,lamp); }
  else if(prob<1.5) c+=vec3(1.)*st.x*max(vis,.45)*spots(p,lamp);
  if(prob>2.5){ float l=seg(p,vec2(-20.,box.y*.83),vec2(box.x+20.,box.y*.83-box.x*.33)); c+=vec3(1.)*st.x*(.85*smoothstep(1.1,.3,l)+.18*smoothstep(4.,0.,l))*(.25+.75*exp(-d/120.)); }
  return c; }
void main(){
  float k=clamp(uSize.x/640.,1.,2.); vec2 box=uSize/k, p=uv*box; float mid=box.x*.5;
  bool fresh=uv.x<uWipe; vec3 base=fresh?uNext:uBase; float fl=fresh?uFlakeNext:uFlake, vis=fresh?uVisNext:uVis;
  vec3 c=side(p,box,p.x<mid?uLeft:uRight,base,fl,vis);
  float e=9.+.5*(noise(vec2(p.y*.35,1.))-.5), t=abs(p.x-mid);
  c*=1.-.45*smoothstep(4.,0.,p.x-mid-e)*step(e,p.x-mid);
  if(t<e){ float f=noise(vec2(p.x*.9,p.y*.10))*.09+noise(p*1.7)*.05; float lit=.82+.35*exp(-length(p-uLamp*box)/120.);
    c=vec3(.851,.769,.561)*(lit+f-.07); c*=1.-.14*smoothstep(e-1.2,e,t); }
  o=vec4(dither(clamp(c,0.,1.)),1.); }`;

  const REST = [0.5, 0.44];
  const SVG = "http://www.w3.org/2000/svg";

  function rgb(hex) {
    return [1, 3, 5].map(function (at) { return parseInt(hex.slice(at, at + 2), 16) / 255; });
  }

  function clamp(n, low, high) { return Math.min(high, Math.max(low, n)); }

  /* ---------- without WebGL2 ---------- */

  /* The same numbers every time, so the drawing is the same drawing on every visit. */
  function seeded(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  }

  function shape(name, more) {
    const node = document.createElementNS(SVG, name);
    Object.keys(more).forEach(function (key) { node.setAttribute(key, more[key]); });
    return node;
  }

  function cobweb() {
    const random = seeded(41);
    const svg = shape("svg", { viewBox: "-120 -120 240 240", class: "web web-swirls" });
    for (let ring = 0; ring < 14; ring += 1) {
      const r = 16 + ring * 7.2;
      for (let i = 0; i < 6 + (ring % 3); i += 1) {
        const from = random() * 6.283, to = from + 0.18 + random() * 0.5;
        svg.append(shape("path", {
          d: "M" + (r * Math.cos(from)).toFixed(1) + " " + (r * Math.sin(from)).toFixed(1) +
            "A" + r + " " + r + " 0 0 1 " + (r * Math.cos(to)).toFixed(1) + " " + (r * Math.sin(to)).toFixed(1),
          fill: "none", stroke: "#fff", "stroke-width": 0.6, opacity: (0.35 + random() * 0.6) * (1 - ring / 18)
        }));
      }
    }
    return svg;
  }

  function rings() {
    const random = seeded(17);
    const svg = shape("svg", { viewBox: "-120 -120 240 240", class: "web web-spots" });
    for (let i = 0; i < 26; i += 1) {
      const a = random() * 6.283, far = 18 + random() * 92;
      svg.append(shape("circle", {
        cx: (far * Math.cos(a)).toFixed(1), cy: (far * Math.sin(a)).toFixed(1), r: (3 + random() * 4.5).toFixed(1),
        fill: "#fff", "fill-opacity": 0.06, stroke: "#fff", "stroke-width": 0.9, opacity: 1 - far / 150
      }));
    }
    return svg;
  }

  function plainSurface(element, first) {
    const halves = ["left", "right"].map(function (name) {
      const half = document.createElement("div");
      half.className = "half half-" + name;
      const shine = document.createElement("div");
      shine.className = "shine";
      const scratch = shape("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", class: "scratch" });
      scratch.append(shape("path", { d: name === "left" ? "M0 83L100 66" : "M0 66L100 49", stroke: "#fff", "stroke-width": 1.4, "vector-effect": "non-scaling-stroke" }));
      half.append(shine, cobweb(), rings(), scratch);
      element.prepend(half);
      return half;
    });
    element.classList.add("is-plain");
    const plain = {
      lamp: function (x, y) {
        element.style.setProperty("--lx", x);
        element.style.setProperty("--ly", y);
      },
      color: function (color) { element.style.setProperty("--paint", color.hex); element.style.setProperty("--show", color.show); },
      sides: function (left, right) {
        [left, right].forEach(function (state, i) {
          const css = halves[i].style;
          css.setProperty("--marks", state[0]);
          css.setProperty("--haze", state[1]);
          css.setProperty("--gloss", Math.min(1, state[2]));
          halves[i].dataset.problem = state[3];
        });
      }
    };
    plain.color(first.color);
    plain.sides(first.left, first.right);
    return plain;
  }

  /* ---------- on the graphics chip ---------- */

  function litSurface(element, first) {
    if (!root.CoreKit || !root.CoreKit.gl) return null;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    element.prepend(canvas);
    const now = rgb(first.color.hex);
    const goal = { uWipe: 0, uLeft: first.left, uRight: first.right };
    const s = root.CoreKit.gl(canvas, { fragment: FRAGMENT, values: {
      uLamp: REST, uBase: now, uNext: now, uFlake: first.color.flake, uFlakeNext: first.color.flake,
      uVis: first.color.show, uVisNext: first.color.show, uWipe: 0, uLeft: first.left, uRight: first.right
    } });
    if (!s) { canvas.remove(); return null; }

    let shown = first.color;
    let still = null;
    // A phone may take the graphics memory back while the page is hidden. The last picture stays underneath.
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "hidden" || !canvas.classList.contains("is-drawn")) return;
      const picture = s.copy();
      if (still) still.replaceWith(picture); else element.prepend(picture);
      picture.className = "still";
      picture.setAttribute("aria-hidden", "true");
      still = picture;
    });

    return {
      lamp: function (x, y) { s.set({ uLamp: [x, y] }); },
      color: function (color) {
        s.set({ uBase: rgb(shown.hex), uFlake: shown.flake, uVis: shown.show,
          uNext: rgb(color.hex), uFlakeNext: color.flake, uVisNext: color.show, uWipe: 0 });
        shown = color;
        goal.uWipe = 1;
        s.to(Object.assign({}, goal), 280, root.CoreKit.curve(0.4, 0.1, 0.3, 1));
      },
      sides: function (left, right) {
        // The kind of problem changes at once. How strong it is follows within a quarter of a second.
        if (left[3] !== goal.uLeft[3]) s.set({ uLeft: left.slice(0, 3).map(function (n) { return n * 0.4; }).concat(left[3]) });
        if (right[3] !== goal.uRight[3]) s.set({ uRight: right });
        goal.uLeft = left;
        goal.uRight = right;
        s.to(Object.assign({}, goal), 240);
      }
    };
  }

  /* ---------- the panel ---------- */

  root.LacquerPanel = function (element, first) {
    const surface = (first.plain ? null : litSurface(element, first)) || plainSurface(element, first);
    const range = element.querySelector("input[type=range]");
    let at = REST.slice();
    let stop = null;

    function put(x, y) {
      at = [clamp(x, 0.015, 0.985), clamp(y, 0.06, 0.94)];
      surface.lamp(at[0], at[1]);
      if (range) range.value = Math.round(at[0] * 100);
      if (first.onMove) first.onMove(at[0]);
    }

    function halt() { if (stop) { stop(); stop = null; } }

    function glide(x, y, ms) {
      halt();
      const from = at.slice();
      if (!root.CoreKit || !root.CoreKit.ease) { put(x, y); return; }
      stop = root.CoreKit.ease(ms, function (part) { put(from[0] + (x - from[0]) * part, from[1] + (y - from[1]) * part); });
    }

    function where(event, lift) {
      const box = element.getBoundingClientRect();
      return [(event.clientX - box.left) / box.width, (event.clientY - box.top - lift) / box.height];
    }

    /* The lamp comes to the hand and then stays with it. The distance it still has to go shrinks to nothing while the
       hand moves, so it never lags and never jumps. */
    let goal = null, gap = [0, 0];
    function follow(point) {
      goal = point;
      put(goal[0] + gap[0], goal[1] + gap[1]);
    }
    function take(point) {
      halt();
      const first = [at[0] - point[0], at[1] - point[1]];
      gap = first.slice();
      goal = point;
      if (!root.CoreKit || !root.CoreKit.ease) { gap = [0, 0]; follow(point); return; }
      stop = root.CoreKit.ease(150, function (part) {
        gap = [first[0] * (1 - part), first[1] * (1 - part)];
        follow(goal);
      });
    }

    /* A finger would hide the lamp, so the lamp stands a little above it. A mouse sits right on it. */
    let finger = null, over = false;
    element.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse") return;
      finger = { id: event.pointerId, x: event.clientX, y: event.clientY, holds: false };
    });
    element.addEventListener("pointermove", function (event) {
      if (event.pointerType === "mouse") {
        if (over) follow(where(event, 0)); else { over = true; take(where(event, 0)); }
        return;
      }
      if (!finger || finger.id !== event.pointerId) return;
      if (finger.holds) { follow(where(event, 26)); return; }
      if (Math.abs(event.clientX - finger.x) < 8) return;
      finger.holds = true;
      element.setPointerCapture(event.pointerId);
      take(where(event, 26));
    });
    element.addEventListener("pointerup", function (event) {
      if (!finger || finger.id !== event.pointerId) return;
      if (!finger.holds && Math.abs(event.clientY - finger.y) < 8) glide.apply(null, where(event, 0).concat(180));
      finger = null;
    });
    element.addEventListener("pointercancel", function () { finger = null; });
    // A mouse that only crossed the panel on its way down the page leaves the lamp where both halves can be compared.
    element.addEventListener("pointerleave", function (event) {
      if (event.pointerType !== "mouse") return;
      over = false;
      glide(REST[0], REST[1], 420);
    });

    if (range) range.addEventListener("input", function () { halt(); put(Number(range.value) / 100, at[1]); });

    put(at[0], at[1]);

    return {
      color: surface.color,
      sides: surface.sides,
      lamp: function (x, y) { halt(); put(x, y); },
      rest: function (y) { glide(REST[0], y || REST[1], 260); },
      at: function () { return at.slice(); }
    };
  };
})(window);
