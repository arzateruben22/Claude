/* The car under the lamp: its paint is worked out live, taped down the middle, and the visitor moves the lamp.

     const panel = LacquerPanel(element, { color, left, right, onMove });
     panel.color(color)            a new paint color, wiped on from the left
     panel.sides(left, right)      what each half shows: [marks, haze, gloss, problem]
     panel.lamp(x, y)              0 to 1 across and down
     panel.rest(y)                 back over the tape, where both halves are lit

   img/hood.webp is the car in plain gray, img/paint.webp says where its paint is. The rest happens here: for every point of
   the paint the program finds where on the metal it lies (body() is the formula the model in tools/hood.py is built from),
   which way the metal faces, and what it mirrors: the honeycomb of light tubes on the ceiling, the walls, and the lamp.
   Swirl marks are thousands of straight, fine scratches. Each one lights up only where it runs across the light, so
   together they close round the lamp the way they do on a real hood.

   Nothing is drawn unless something changed. Until the pictures are there, and where there is no WebGL2, the style sheet
   shows the same car from three pictures: the gray car, the color over its paint, and the reflections on top. */
(function (root) {
  "use strict";

  const FRAGMENT = `
uniform sampler2D uPic, uMask; uniform vec2 uLamp; uniform vec3 uBase, uNext; uniform float uFlake, uVis, uWipe, uFlakeNext, uVisNext, uZoom, uSun; uniform vec2 uAim; uniform vec4 uLeft, uRight;
/* The front of the car as one height over the ground: x across, y towards the windshield (0 at its foot), z up, in metres.
   It is the same formula the model in tools/hood.py is built from, so every reflection sits where the metal is. */
const vec3 EYE=vec3(0.,-3.414,2.47), AIM=vec3(0.,-.47,.825); const float TALL=1.40, AWAY=3.4, ACROSS=2.4, CEIL=3.35;
const vec3 LAMP=vec3(.655,-1.115,.778), FACE=vec3(.07,-.72,.69)/.99975;
float soft(float x,float k){ float q=x/k; return q>30.?x:k*log(1.+exp(q)); }
float body(vec2 p){
  float a=sqrt(p.x*p.x+1e-6), t=-p.y, xc=.735-.05*smoothstep(.2,1.2,t)-.012*t, hw=.905+.012*exp(-pow((t-.62)/.34,2.))-.115*pow(max(0.,t-.35)/.95,2.4);
  float h=.862-.135*t-.115*t*t, c=.897-.012*t-.052*t*t-1.1*soft(t-1.075,.034), g=max(.012,c-h), z;
  if(a<xc){ float k=.27/((hw-xc)*(hw-xc)), w=(a-xc)/sqrt(2.*g/k); z=h-.045*a*a+(g+.045*a*a)*exp(-w*w); }
  else { float q=min((a-xc)/(hw-xc),.9995); z=c-.27*(1.-sqrt(1.-q*q)); }
  vec2 q=vec2(a,p.y)-LAMP.xy; float dz=-(FACE.x*q.x+FACE.y*q.y)/FACE.z, l=LAMP.z+dz-2.6*soft(length(vec3(q,dz))-.119,.010);
  return max(z,l)+.022*log(1.+exp(-abs(z-l)/.022)); }
float halfWide(float t){ return .905+.012*exp(-pow((t-.62)/.34,2.))-.115*pow(max(0.,t-.35)/.95,2.4); }
float corner(float p,float q,float r){ return length(max(vec2(p,q)+r,0.))+min(max(p,q)+r,0.)-r; }
float lid(vec2 p){ float a=abs(p.x), t=-p.y, d1=(a-.6+.135*smoothstep(0.,1.15,t))*.985; return max(corner(d1,(t-1.225+.16*a*a)*.97,.1),corner(d1,.058-t,.035)); }

vec2 place(vec2 u){ return (u-.5)*vec2(uSize.x/uSize.y/ACROSS,1.)/uZoom+uAim; }
vec3 look(vec2 at){ vec3 f=normalize(AIM-EYE), u=cross(vec3(1.,0.,0.),f); vec2 s=vec2((at.x-.5)*ACROSS,.5-at.y)*TALL/AWAY; return normalize(f+vec3(s.x,0.,0.)+u*s.y); }
/* Where a line of sight meets the metal. */
vec3 meet(vec3 d){ float a=(.98-EYE.z)/d.z, b=(.30-EYE.z)/d.z, s=(.82-EYE.z)/d.z; 
  for(int i=0;i<4;i++){ vec3 P=EYE+d*s; float e=P.z-body(P.xy); if(e>0.) a=s; else b=s; s=clamp(s+e*1.5,a+.02*(b-a),b-.02*(b-a)); }
  float s0=s, e0; vec3 P=EYE+d*s; e0=P.z-body(P.xy); s+=e0*1.2;
  for(int i=0;i<4;i++){ P=EYE+d*s; float e=P.z-body(P.xy), k=(s-s0)/(e-e0); if(abs(e-e0)<1e-7) break; s0=s; e0=e; s=clamp(s-e*k,a,b); }
  return EYE+d*s; }
vec3 facing(vec2 p){ const float e=.003; return normalize(vec3(body(p-vec2(e,0.))-body(p+vec2(e,0.)),body(p-vec2(0.,e))-body(p+vec2(0.,e)),2.*e)); }

/* The ceiling: a honeycomb of light tubes on black, over grey walls. With uSun, for the five close-ups, it is the open sky. */
float comb(vec2 p){ p/=.78; const vec2 s=vec2(1.,1.7320508); vec2 a=mod(p,s)-s*.5, b=mod(p-s*.5,s)-s*.5, g=abs(dot(a,a)<dot(b,b)?a:b); return (.5-max(dot(g,s*.5),g.x))*.78; }
vec3 room(vec3 P,vec3 r,float haze,float px){
  if(uSun>.5) return mix(vec3(.55,.58,.62),vec3(.12,.16,.24),smoothstep(.1,.95,r.z));
  float sz=r.z>0.?(CEIL-P.z)/r.z:1e3, sx=(sign(r.x)*4.4-P.x)/r.x, sy=(sign(r.y)*4.8-.2-P.y)/r.y, s=min(sz,min(sx,sy)); vec3 H=P+r*s;
  if(s<sz){ float up=H.z/CEIL; return mix(vec3(.20,.205,.20),mix(vec3(.30,.31,.305),vec3(.03),smoothstep(.50,.80,up))*(.55+.6*max(0.,up)),smoothstep(-.12,.12,up)); }
  float d=comb(H.xy+vec2(0.,.2)), on=smoothstep(3.0,2.7,abs(H.x))*smoothstep(4.1,3.8,abs(H.y)), w=.016+.045*haze, blur=.004+.075*haze+px, k=.016/(w*.5+blur*.5+.0001);
  float tube=smoothstep(w+blur,w-min(blur,w),d)*min(1.,k*1.05);
  return vec3(.010,.011,.012)+vec3(.95,.98,1.03)*on*(17.*tube+(.10+.75*haze)*exp(-d/.07)+(.04+.60*haze)*exp(-d/.20)); }

/* Swirl marks: straight, very fine scratches lying every way. One lights up only where it runs across the light, so together they close round the lamp. */
float swirls(vec2 p,vec3 n,vec3 ht,vec2 px,vec2 py){
  float far=length(ht), light=1.25*exp(-far/.062)+.34*exp(-far/.17); if(light<.02) return 0.;
  vec3 h=ht/max(far,.004); vec2 slope=-n.xy/n.z; float sum=0.; for(int k=0;k<6;k++){ float s=.0135*pow(1.42,float(k)); vec2 g=floor(p/s);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 c=g+vec2(x,y); float a=hash(c+float(k)*71.)*3.14159; vec2 d=vec2(cos(a),sin(a)); vec3 t=normalize(vec3(d,dot(slope,d)));
      float across=1.-smoothstep(.04,.34,abs(dot(h,t))); if(across<=0.) continue;
      vec2 m=(c+.5+.8*(vec2(hash(c+3.7),hash(c+9.1))-.5))*s, q=p-m, e=vec2(-d.y,d.x); float along=abs(dot(q,d))/s, off=abs(dot(q,e)+.05*s*(along*along-.3))/length(vec2(dot(px,e),dot(py,e)));
      sum+=smoothstep(.95,.15,off)*smoothstep(1.05,.55,along)*across*(.25+.75*hash(c+21.)); } }
  return min(1.5,sum)*light; }
float spots(vec2 p,float mm){ float s=.047, sum=0.; vec2 g=floor(p/s);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=g+vec2(x,y); if(hash(c+5.)<.42) continue; vec2 m=(c+.5+.7*(vec2(hash(c),hash(c+8.))-.5))*s; float r=.005+.009*hash(c+2.), d=length((p-m)*vec2(1.,1.+.2*hash(c+4.)));
    sum+=smoothstep(mm*1.1+.0008,mm*.2,abs(d-r))*.9+smoothstep(r,0.,d)*.16; }
  return min(1.2,sum); }
vec3 shoulder(vec3 c){ return mix(c,.62+.38*(1.-exp(-(c-.62)/.38)),step(.62,c)); }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }

void main(){
  vec2 at=place(uv); vec3 pic=lin(texture(uPic,at).rgb); vec4 mask=texture(uMask,at); float paint=mask.r, post=clamp((mask.a-mask.r)/max(1.-mask.r,.004),0.,1.); vec3 d=look(at), e=look(place(uLamp));
  vec3 Q=meet(e); if(abs(Q.x)>halfWide(-Q.y)-.004) Q=EYE-e*EYE.z/e.z; bool floored=Q.z<.01; vec3 nq=floored?vec3(0.,0.,1.):facing(Q.xy), L=Q+reflect(e,nq)*1.6;
  vec3 P=meet(d); bool car=abs(P.x)<=halfWide(-P.y); if(!car) P=EYE-d*EYE.z/d.z;
  float near=length(P-Q), pool=.95*exp(-near*near/.075)+.32*exp(-near/.34);
  bool fresh=uv.x<uWipe; vec3 base=lin(fresh?uNext:uBase), raw=pic; pic=mix(pic,pic*base*2.,post);
  if(!car||(paint<.004&&abs(P.x)>.03)){ o=vec4(dither(pow(shoulder(pic*(1.+(car?.35:.75)*pool)),vec3(1./2.2))),1.); return; }
  if(paint<.004){ o=vec4(dither(pow(shoulder(pic*(.84+.55*pool)),vec3(1./2.2))),1.); return; }
  float flake=fresh?uFlakeNext:uFlake, vis=fresh?uVisNext:uVis; vec4 st=P.x<0.?uLeft:uRight;
  vec3 n=facing(P.xy); vec2 px=dFdx(P.xy), py=dFdy(P.xy); float mm=length(vec4(px,py))*.7;
  float g=lid(P.xy); if(abs(g)<.016){ vec2 s=vec2(lid(P.xy+vec2(.002,0.)),lid(P.xy+vec2(0.,.002)))-g; float k=smoothstep(.013,.002,abs(g)); n=normalize(n-vec3(s*500.*sign(g)*-.55*k*k,0.)); }
  vec2 w=P.xy*42.; n=normalize(n+vec3(noise(w+vec2(1.,0.))-noise(w-vec2(1.,0.)),noise(w+vec2(0.,1.))-noise(w-vec2(0.,1.)),0.)*(.0011+.0026*st.y));
  vec3 r=reflect(d,n), v=-d, l=normalize(L-P), h=normalize(l+v), ht=h-n*dot(h,n); float haze=st.y, gloss=st.z, face=max(0.,dot(n,v)), F=.042+.958*pow(1.-face,5.);
  vec3 H=P+r*((CEIL-P.z)/max(r.z,.08)); float foot=min(.2,length(fwidth(H.xy))*.55);
  float lum=dot(base,vec3(.3,.55,.15)); vec3 light=raw*mix(2.,1.5,smoothstep(.35,.9,lum)); base=mix(base,vec3(lum*.8+.055),.42*haze*haze);
  float flop=mix(.55,1.25,smoothstep(.0,1.,r.z)); vec3 c=base*light*mix(1.,flop,flake*.8)*(1.+(1.5-.75*sqrt(lum))*pool*max(0.,dot(n,l)));
  c+=base*flake*(2.2*exp(-dot(ht,ht)/.012)+.6*exp(-dot(ht,ht)/.05))*.55;
  c+=room(P,r,min(1.,haze+.16*st.x*step(st.w,.5)),foot)*F*mix(.35,1.,min(1.,gloss))*(1.+.4*max(0.,gloss-1.));
  float x=acos(clamp(dot(r,l),-1.,1.)), disc=(.052+.055*haze)*(1.-.62*uSun), edge=max(.004,mm*2.2/1.6)+.05*haze+.010*st.x*step(st.w,.5);
  c+=vec3(1.,.985,.94)*gloss*(2.6*smoothstep(disc+edge,disc-edge*.6,x)/(1.+9.*haze)+.34*exp(-x/.030)+.16*exp(-x/.10)*(1.+3.*haze));
  c+=vec3(1.)*haze*.20*exp(-length(ht)/.12);
  if(st.w<.5){ if(st.x*vis>.015) c+=vec3(1.,.97,.93)*st.x*vis*1.25*swirls(P.xy,n,ht,px,py); }
  else if(st.w<1.5) c+=vec3(.95,.97,1.)*st.x*max(vis,.40)*spots(P.xy,mm)*(.10+.85*exp(-length(ht)/.085)+.25*exp(-near/.4));
  if(st.w>2.5){ vec2 a=vec2(-.52,-.30), b=vec2(.52,-.83); float u=dot(P.xy-a,normalize(b-a)), q=abs(dot(P.xy-a,normalize(vec2(-(b-a).y,(b-a).x)))+.018*sin(u*5.)+.0012*(noise(vec2(u*160.,2.))-.5)), on=step(-.1,u);
    c=mix(c,vec3(.72,.71,.69)*light,st.x*.85*smoothstep(mm*.95+.0006,mm*.25,q)*on); c+=st.x*.10*smoothstep(.010,0.,q)*(1.+3.*exp(-length(ht)/.1)); }
  vec3 under=abs(g)<.03?pic*base*2.:pic*(1.+.6*pool); c=shoulder(mix(under,c,paint)); o=vec4(dither(pow(clamp(c,0.,1.),vec3(1./2.2))),1.); }`;

  const REST = [0.5, 0.5];

  function rgb(hex) {
    return [1, 3, 5].map(function (at) { return parseInt(hex.slice(at, at + 2), 16) / 255; });
  }

  function clamp(n, low, high) { return Math.min(high, Math.max(low, n)); }

  function load(name) {
    return new Promise(function (done, fail) {
      const picture = new Image();
      picture.onload = function () { done(picture); };
      picture.onerror = fail;
      picture.src = name;
    });
  }

  /* ---------- without WebGL2: the three pictures, a glow that follows the lamp, and a layer for each kind of mark ---------- */

  function plainSurface(element, first) {
    const halves = ["left", "right"].map(function (name) {
      const half = document.createElement("i");
      half.className = "half half-" + name;
      element.querySelector(".hood").append(half);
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
          halves[i].style.setProperty("--marks", state[0]);
          halves[i].style.setProperty("--haze", state[1]);
          halves[i].dataset.problem = state[3];
        });
      }
    };
    plain.color(first.color);
    plain.sides(first.left, first.right);
    return plain;
  }

  /* ---------- on the graphics chip ---------- */

  function litSurface(element, first, fail) {
    if (!root.CoreKit || !root.CoreKit.gl) return null;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    element.querySelector(".hood").after(canvas);
    const now = rgb(first.color.hex);
    const goal = { uWipe: 0, uLeft: first.left, uRight: first.right };
    const values = {
      uLamp: REST, uBase: now, uNext: now, uFlake: first.color.flake, uFlakeNext: first.color.flake,
      uVis: first.color.show, uVisNext: first.color.show, uWipe: 0, uLeft: first.left, uRight: first.right, uZoom: 1, uAim: [0.5, 0.5], uSun: 0
    };
    let s = null;
    // What is asked for before the pictures are there is kept, and drawn with the first frame.
    function set(next) { if (s) s.set(next); else Object.assign(values, next); }
    function ease(next, ms, curve) { if (s) s.to(next, ms, curve); else Object.assign(values, next); }

    const size = element.clientHeight * Math.min(root.devicePixelRatio || 1, 2) > 640 ? "" : "-s";
    Promise.all([load("img/hood" + size + ".webp"), load("img/paint" + size + ".webp")]).then(function (pictures) {
      s = root.CoreKit.gl(canvas, { fragment: FRAGMENT, values: values, mips: true, pictures: { uPic: pictures[0], uMask: pictures[1] } });
      if (!s) fail();
    }, fail);

    let shown = first.color;
    return {
      lamp: function (x, y) { set({ uLamp: [x, y] }); },
      color: function (color) {
        set({ uBase: rgb(shown.hex), uFlake: shown.flake, uVis: shown.show,
          uNext: rgb(color.hex), uFlakeNext: color.flake, uVisNext: color.show, uWipe: 0 });
        shown = color;
        goal.uWipe = 1;
        ease(Object.assign({}, goal), 520, root.CoreKit.curve(0.4, 0.1, 0.3, 1));
      },
      sides: function (left, right) {
        // The kind of problem changes at once. How strong it is follows within a quarter of a second.
        if (left[3] !== goal.uLeft[3]) set({ uLeft: left.slice(0, 3).map(function (n) { return n * 0.4; }).concat(left[3]) });
        if (right[3] !== goal.uRight[3]) set({ uRight: right });
        goal.uLeft = left;
        goal.uRight = right;
        ease(Object.assign({}, goal), 240);
      }
    };
  }

  /* ---------- the panel ---------- */

  root.LacquerPanel = function (element, first) {
    const range = element.querySelector("input[type=range]");
    let at = REST.slice();
    let last = { color: first.color, left: first.left, right: first.right };
    let surface = null;
    function plainly() {
      element.querySelectorAll("canvas").forEach(function (one) { one.remove(); });
      surface = plainSurface(element, last);
      surface.lamp(at[0], at[1]);
    }
    if (!first.plain) surface = litSurface(element, first, plainly);
    if (!surface) plainly();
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
      color: function (color) { last.color = color; surface.color(color); },
      sides: function (left, right) { last.left = left; last.right = right; surface.sides(left, right); },
      lamp: function (x, y) { halt(); put(x, y); },
      rest: function (y) { glide(REST[0], y || REST[1], 260); },
      at: function () { return at.slice(); }
    };
  };
})(window);
