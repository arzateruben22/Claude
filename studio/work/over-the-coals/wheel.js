/* The pit after sundown, further down the page. Whoever turns the wheel lifts the grate.
   Everything that stands still, and the grate with the meat on it, are pictures of a model (tools/night.py), each taken
   twice: by the last daylight, and by the coals alone. The fire here flickers between the two. The wheel and the two
   cables are drawn, because they turn and change length. Pictures and script start when the section comes near. The still picture
   stays where there is no graphics chip, and the wheel is then no control but a part of the picture. */
(function () {
  "use strict";

  const place = document.getElementById("night"), wheel = document.getElementById("wheel"), says = document.getElementById("heat");
  if (!place || !wheel || !window.CoreKit || !CoreKit.gl) return;

  /* The picture, in millimetres on a plane that faces the camera, as night.py took it. */
  const LEFT = -2000, TOP = 1130, WIDE = 2780, HIGH = 1890, UNDER = 1910, SHEET = 2450;     // UNDER, SHEET: the grate lies under the scene on the same sheet
  const LOW = 70, TALL = 440, TURNS = 1.15;                                                  // how far the grate goes, and how often the wheel goes round for it
  const PAGE = [23, 18, 13].map(function (v) { return Math.pow((v / 255 + 0.055) / 1.055, 2.4); });   // the black of the page, as light
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const WORDS = [[0.12, "Right down on the coals, for the crust"], [0.42, "Hot, while the outside browns"], [0.78, "A foot over the fire, for most of the 45 minutes"], [2, "Up high. It rests and stays warm"]];

  const FRAGMENT = `
uniform sampler2D uDusk,uFire;uniform vec3 uView;uniform float uUp,uTime,uTurn,uWave,uPuff;uniform vec3 uPage;
const vec2 HUB=vec2(300.,553.3);const float C=.95106,S=.30902;
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(.41667))-.055,step(.0031308,c));}
vec3 blaze(vec2 u,float mip){return pow(textureLod(uFire,u,mip).rgb,vec3(2.2))*3.;}
vec2 scene(vec2 p){return vec2((p.x-(${LEFT}.))/${WIDE}.,(${TOP}.-p.y)/${SHEET}.);}
vec2 lift(vec2 p){return vec2((p.x+1760.)/${WIDE}.,(${UNDER}.+480.-p.y)/${SHEET}.);}
float inside(vec2 p,vec2 a,vec2 b){vec2 q=step(a,p)*step(p,b);return q.x*q.y;}
/* A bent pipe: how much of the point it covers, and which way it faces there. d: distance from its middle, -1 to 1. */
vec4 pipe(float d,vec2 away,float soft){return vec4(away*d,sqrt(max(1.-d*d,0.)),smoothstep(1.+soft,1.-soft,abs(d)));}
void over(inout vec4 a,vec4 b){a=vec4(mix(a.xyz,b.xyz,b.a),max(a.a,b.a));}
vec4 wheel(vec2 p,float px,out float knob){
 vec2 q=(p-HUB)*vec2(1.,1./C);float r=length(q),a=uTurn;vec2 w=mat2(cos(a),-sin(a),sin(a),cos(a))*q;vec4 n=vec4(0,0,1,0);
 for(int i=0;i<4;i++){
  float t=float(i)*1.5708;vec2 e=vec2(cos(t),sin(t)),f=vec2(-e.y,e.x);float d=dot(w,f)/9.,l=dot(w,e);
  vec2 g=mat2(cos(a),sin(a),-sin(a),cos(a))*f;vec4 s=pipe(d,g,px/9.);s.a*=step(0.,l)*step(l,212.);over(n,s);
 }
 over(n,pipe((r-214.)/16.,q/max(r,1.),px/16.));
 float h=r/44.;vec4 c=vec4(q/44.*.75,sqrt(max(1.-h*h*.56,0.)),smoothstep(1.+px/44.,1.-px/44.,h));over(n,c);
 h=length(w)/15.;over(n,vec4(q/15.*.9,.5,smoothstep(1.2,1.,h)));
 vec2 k=q-mat2(cos(a),sin(a),-sin(a),cos(a))*vec2(214.*.7071,214.*.7071);h=length(k)/25.;knob=smoothstep(1.+px/25.,1.-px/25.,h);
 over(n,vec4(k/25.*.95,sqrt(max(1.-h*h*.9,0.)),knob));
 return n;
}
void main(){
 vec2 px=uv*uSize,p=vec2(uView.x+px.x*uView.z,uView.y-px.y*uView.z);float dot_=uView.z/uDpr;
 float hot=1.+uWave*(.50*(noise(vec2(p.x/420.,uTime*2.3))-.5)+.30*(noise(vec2(uTime*7.1,3.))-.5)+.35*(noise(vec2(uTime*1.1,9.))-.5))+.35*uPuff;
 vec2 u=scene(p);float on=inside(p,vec2(${LEFT}.,${TOP - HIGH}.),vec2(${LEFT + WIDE}.,${TOP}.));
 vec4 d=textureLod(uDusk,u,0.)*on;
 vec3 c=uPage*(1.-d.a)+lin(d.rgb/max(d.a,.002))*d.a;
 c+=(blaze(u,0.)*1.35*hot+blaze(u,5.)*.30*hot+blaze(u,6.5)*.22*hot)*on;
 /* cables */
 for(int i=0;i<2;i++){
  float x=i==0?-1500.:-260.,l=abs(p.x-x)/3.6,eye=uUp*C+414.;
  c=mix(c,vec3(.020,.017,.016)+vec3(1.,.30,.05)*.16*hot*exp(-(p.y-90.)/420.),smoothstep(1.+dot_/3.6,1.-dot_/3.6,l)*step(eye,p.y)*step(p.y,958.));
 }
 /* the grate */
 vec2 q=p-vec2(0.,uUp*C);on=inside(q,vec2(-1760.,-58.),vec2(0.,478.));u=lift(q);
 vec4 m=textureLod(uDusk,u,0.)*on;float near=pow(160./(uUp+100.),1.15);
 c=mix(c,lin(m.rgb/max(m.a,.002))+blaze(u,0.)*1.5*hot*near,m.a);
 /* the wheel */
 float knob;vec4 n=wheel(p,dot_*1.4,knob);
 if(n.a>0.){
  vec2 g=(p-HUB);float rust=fbm(g/38.+vec2(uTurn*.0,4.)),k=max(dot(n.xyz,normalize(vec3(.30,.55,.78))),0.),b=max(dot(n.xyz,normalize(vec3(.25,.90,.10))),0.),e=max(dot(n.xyz,normalize(vec3(-.66,-.74,.12)))*.85+.15,0.);
  vec3 base=mix(mix(vec3(.060,.046,.038),vec3(.115,.080,.058),smoothstep(.35,.65,rust)),vec3(.30,.020,.012),knob);
  vec3 t=base*(k*vec3(1.05,.84,.62)*1.5+b*vec3(.40,.55,.85)*1.1+.10)+pow(max(dot(n.xyz,normalize(vec3(.18,.34,.92))),0.),38.)*vec3(.34,.29,.24)+vec3(1.,.30,.05)*(e*e*.42+.02)*hot;
  c=mix(c,t,n.a);
 }
 /* smoke, and sparks when something moves */
 float h=(p.y-uTime*80.)/430.,j=fbm(vec2(p.x/380.+3.,h*.9)),s=noise(vec2(p.x/120.+3.2*j,h*1.2+4.)),rise=clamp((p.y-uUp-60.)/900.,0.,1.);
 s=pow(1.-abs(2.*s-1.),2.6)*smoothstep(.44,.72,fbm(vec2(p.x/300.+9.,h*.55)))*smoothstep(0.,.10,rise)*pow(1.-rise,1.5)*smoothstep(-1760.,-1380.,p.x)*smoothstep(-40.,-330.,p.x);
 c+=s*(vec3(.13,.115,.11)+vec3(1.,.34,.08)*.34*hot*exp(-max(p.y,0.)/300.))*(.4+.6*uWave)*.42;
 for(float i=0.;i<16.;i++){
  float t=uTime/(2.2+2.*hash(vec2(i,1.)))+hash(vec2(i,2.)),z=floor(t);t-=z;if(hash(vec2(i,z+3.))>.22+uPuff)continue;
  vec2 at=vec2(-1650.+1540.*hash(vec2(i,z))+sin(t*7.+i)*34.+(hash(vec2(z,i+5.))-.5)*260.*t,60.+t*(1.7-.7*t)*900.*(.5+.5*hash(vec2(z,i+8.))));
  c+=vec3(1.,.44,.10)*smoothstep(max(5.5,dot_*1.6),1.,length((p-at)*vec2(1.,.6)))*(1.-t)*(1.-t)*2.6*uWave;
 }
 float top=max(max(c.r,c.g),c.b),keep=top>.72?.72+.28*(1.-exp(-(top-.72)/.6)):top;c=c*keep/max(top,1e-4)+clamp(top-1.,0.,3.)*vec3(0.,.055,.022);
 o=vec4(srgb(c)+(hash(gl_FragCoord.xy)-.5)/255.,1.);
}`;

  let surface = null, up = 0.36, goal = 0.36, stop = null, rest = 0, wave = 0, puff = 0, last = 0, shown = false, held = null;

  function view() {
    const k = HIGH / Math.max(1, place.clientHeight);                                         // millimetres for each pixel: the section is exactly as high as the picture
    return { k: k, left: parseFloat(getComputedStyle(place).getPropertyValue("--right")) - place.clientWidth * k, top: TOP };
  }

  function values() {
    const v = view();
    return { uView: [v.left, v.top, v.k], uUp: LOW + up * TALL, uTurn: -up * TURNS * Math.PI * 2, uTime: 20, uWave: wave, uPuff: puff, uPage: PAGE };
  }

  function say() {
    const words = WORDS.find(function (one) { return goal <= one[0]; })[1];
    if (says.textContent !== words) says.textContent = words;
    wheel.setAttribute("aria-valuenow", String(Math.round(goal * 100)));
    wheel.setAttribute("aria-valuetext", words);
  }

  function wake() {
    if (!surface) return;
    if (calm) { up = goal; surface.set(values()); return; }
    clearTimeout(rest);
    rest = setTimeout(function () { rest = 0; }, 7000);
    if (stop) return;
    last = 0;
    stop = surface.run(function (seconds) {
      const past = last ? Math.min(0.1, seconds - last) : 0, before = up;
      last = seconds;
      wave += ((rest ? 1 : 0) - wave) * Math.min(1, past * (rest ? 3 : 1.4));
      up += (goal - up) * Math.min(1, past * (held ? 16 : 5));
      puff = Math.max(puff * Math.exp(-past * 2.2), Math.min(1, Math.abs(up - before) / Math.max(past, 0.01) * 0.7));
      if (!rest && wave < 0.02 && Math.abs(goal - up) < 0.002 && stop) { wave = 0; puff = 0; stop(); stop = null; }
      return { uTime: 20 + seconds, uWave: wave, uPuff: puff, uUp: LOW + up * TALL, uTurn: -up * TURNS * Math.PI * 2 };
    });
  }

  function turn(next) { goal = Math.min(1, Math.max(0, next)); say(); wake(); }

  function start() {
    const load = function (name) { const one = new Image(); one.src = "img/" + name + ".webp"; return one.decode().then(function () { return one; }); };
    Promise.all([load("night"), load("night-fire")]).then(function (got) {
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      place.prepend(canvas);
      surface = CoreKit.gl(canvas, { fragment: FRAGMENT, pictures: { uDusk: got[0], uFire: got[1] }, values: values(), dpr: 2, mips: true });
      if (!surface) { canvas.remove(); return; }
      canvas.addEventListener("webglcontextlost", function () { place.classList.remove("is-live"); });
      place.classList.add("is-live");
      wheel.hidden = false;
      say();
      new ResizeObserver(function () { surface.set(values()); }).observe(place);
      new IntersectionObserver(function (seen) {
        if (!seen[0].isIntersecting) return;
        wake();
        if (!shown && !calm && goal === 0.36) turn(0.62);                                      // once, so that it is seen to move
        shown = true;
      }, { threshold: 0.45 }).observe(place);
    }).catch(function () { /* the still picture stays */ });
  }

  /* ---------- turning it ---------- */

  function angle(event) {
    const box = wheel.getBoundingClientRect();
    return Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2);
  }

  wheel.addEventListener("pointerdown", function (event) {
    if (event.button) return;
    wheel.setPointerCapture(event.pointerId);
    held = { at: angle(event), from: goal, sum: 0, x: event.clientX, y: event.clientY };
    wheel.classList.add("is-held");
    wake();
  });
  wheel.addEventListener("pointermove", function (event) {
    if (!held) return;
    const now = angle(event);
    let by = now - held.at;
    if (by > Math.PI) by -= 2 * Math.PI; else if (by < -Math.PI) by += 2 * Math.PI;
    held.at = now;
    held.sum += by;
    const next = held.from + held.sum / (TURNS * Math.PI * 2);
    if (next < 0 || next > 1) { held.from = next < 0 ? 0 : 1; held.sum = 0; }                  // at the stop it stays there, and comes back at once
    turn(next);
  });
  ["pointerup", "pointercancel"].forEach(function (name) {
    wheel.addEventListener(name, function (event) {
      if (!held) return;
      if (name === "pointerup" && Math.hypot(event.clientX - held.x, event.clientY - held.y) < 6) turn(goal > 0.9 ? 0 : goal + 0.25);   // a tap is a quarter
      held = null;
      wheel.classList.remove("is-held");
    });
  });
  wheel.addEventListener("keydown", function (event) {
    const by = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1, PageUp: 0.25, PageDown: -0.25 }[event.key];
    if (by) turn(goal + by);
    else if (event.key === "Home") turn(0);
    else if (event.key === "End") turn(1);
    else return;
    event.preventDefault();
  });

  if (new URLSearchParams(location.search).get("show") === "plain") return;
  new IntersectionObserver(function (seen, watcher) {
    if (!seen[0].isIntersecting) return;
    watcher.disconnect();
    start();
  }, { rootMargin: "900px" }).observe(place);
})();
