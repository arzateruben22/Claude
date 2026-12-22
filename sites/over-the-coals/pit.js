/* The loaded grate: roasts on a black bar, coals under it.

     const pit = Pit.make(host, canvas, row);   row: the plain shapes that stand there until the canvas is drawn
     pit.load(count)                            puts that many roasts on the grate, moving only the ones that change
     pit.light()                                starts the canvas, once
     pit.fit()                                  after the page changed size

   The count is real: one roast for every so many pounds. With no graphics chip the plain shapes stay and are
   counted the same way. Nothing here moves by itself. */
(function (root) {
  "use strict";

  const LAND = 320;            // ms: a roast is set down, the coals under it rise and settle

  /* The outline of one roast is worked out the same way here, for the plain shapes, and in the fragment, for the
     drawn ones: a thick end, a high point off the middle and a thin end. Four outlines, turned by their number. */
  const FRAGMENT = `
uniform float uN,uW,uStep,uPad,uHead,uMeat,uBar,uFrom,uTo,uKick;
float outline(float x,float id){
 float k=mod(id*3.,7.);
 if(mod(id*5.,3.)<1.)x=1.-x;
 float a=.32+.025*k;
 float u=clamp(x<a?x/a:(1.-x)/(1.-a),0.,1.);
 float e=x<a?sqrt(1.-pow(1.-u,2.6)):pow(1.-pow(1.-u,1.9),.66);
 return min(.97,e*(.76+.19*fract(id*.37+.4))*(1.+.07*sin(x*8.+id*2.1)*u));
}
float specks(vec2 p,float size){
 vec2 i=floor(p),f=fract(p)-.5;vec2 at=(vec2(hash(i+3.),hash(i+9.))-.5)*.6;
 return smoothstep(size,size*.45,length(f-at));
}
vec4 roasts(vec2 px){
 vec4 r=vec4(0.);float up=uMeat-px.y;
 float first=floor((px.x-uPad-uW)/uStep);
 for(float j=0.;j<14.;j++){
  float id=first+j;if(id<0.||id>=ceil(uN))continue;
  float on=clamp(uN-id,0.,1.);
  vec2 q=vec2((px.x-uPad-id*uStep)/uW,(up-(1.-on)*16.)/uMeat);
  if(q.x<=-.1||q.x>=1.||q.y<0.)continue;
  float edge=outline(max(q.x,.001),id);float h=(edge-q.y)*uMeat;
  if(h<=0.||q.x<=0.){r.rgb*=mix(1.,smoothstep(0.,uMeat*.2,min(-h,1e3)+max(0.,-q.x)*uW),.72*on);continue;}
  float slope=(outline(min(q.x+.05,1.),id)-outline(max(q.x-.05,0.),id))/.10*uMeat/uW;
  float t=clamp(q.y/max(edge,.05),0.,1.);
  vec2 g=q*vec2(uW,uMeat)/uMeat+id*3.7;
  float bump=fbm(g*vec2(3.2,4.6)),fine=noise(g*19.);
  float side=clamp((q.x-.5)*1.9,-1.,1.);
  vec3 N=normalize(vec3(-slope*t*.7+side*.55+(bump-.5)*.8,t*1.2-.12+(bump-.5)*.7+(fine-.5)*.34,sqrt(max(.04,1.-t*t*.96))));
  float day=max(0.,dot(N,normalize(vec3(-.42,.86,.42))));
  vec3 bark=mix(vec3(.135,.052,.034),vec3(.385,.165,.085),smoothstep(.30,.72,bump+.12*day));
  bark=mix(bark,vec3(.060,.032,.026),smoothstep(.50,.70,fbm(g*vec2(2.3,3.6)+31.))*.80);
  vec3 c=bark*(.24+1.32*day*day);
  c+=vec3(1.,.80,.60)*pow(max(0.,dot(N,normalize(vec3(-.30,.66,.70)))),11.)*smoothstep(.42,.66,bump)*.34;
  float pepper=specks(g*13.,.30)*step(.45,hash(floor(g*13.)+5.));
  float garlic=specks(g*10.+4.,.24)*step(.80,hash(floor(g*10.+4.)));
  c=mix(c,c*.22,pepper*.8);c=mix(c,vec3(.86,.62,.36)*(.25+.95*day),garlic*.85);
  float low=clamp(1.-up/(uMeat*.46),0.,1.);
  float under=uKick*smoothstep(uFrom-uW,uFrom+uW,px.x)*smoothstep(uTo+uW,uTo-uW,px.x);
  c+=vec3(1.,.27,.04)*low*low*(.46+.8*under)*(.45+.8*bump);
  c*=mix(.5,1.,smoothstep(0.,uMeat*.05,h));
  float a=smoothstep(0.,1.5/uDpr,h)*on;
  r=vec4(mix(r.rgb,c,a),max(r.a,a));
 }
 return r;
}
/* One layer of coals: broken lumps in loose rows, nearest on top. rgb and how much of it covers. */
vec4 lumps(vec2 p,float seed,float heat,float end){
 vec4 r=vec4(0.);float best=-1.;vec2 i=floor(p);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 c=i+vec2(x,y);float a=hash(c+seed),b=hash(c+seed+17.),z=hash(c+seed+41.);
  vec2 at=c+.5+.34*(vec2(a,b)*2.-1.);
  if(at.y+.55*z>end||z<best)continue;
  vec2 d=p-at;float an=(a-.5)*2.4;d=mat2(cos(an),-sin(an),sin(an),cos(an))*d;
  vec2 s=vec2(.50+.20*b,.34+.14*z);
  vec2 k=d/s;
  float rough=noise(p*3.1+c*5.)*.34+noise(p*8.+c)*.12;
  float f=pow(pow(abs(k.x+k.y*(a-.5)*.8),2.6)+pow(abs(k.y),2.6),.385)+rough-.2;
  if(f>1.)continue;
  best=z;
  float n=fbm(p*5.+c*3.);
  float top=clamp(.5-k.y*.42+(n-.5)*1.3-abs(k.x)*.12,0.,1.);
  vec3 char_=mix(vec3(.050,.026,.022),vec3(.17,.085,.066),n);
  float ash=smoothstep(.55,.92,top)*(.35+.65*noise(c*3.3+7.));
  vec3 col=mix(char_,vec3(.60,.51,.45),ash*.62);
  float face=smoothstep(.45,1.,f)*smoothstep(.75,.1,top);
  col+=vec3(1.,.34,.05)*face*(.35+1.1*heat);
  float split=smoothstep(.045,.0,abs(noise(p*vec2(2.1,3.6)+c*9.)-.5))*smoothstep(1.,.6,f)*smoothstep(.42,.62,noise(p*1.7+c*4.));
  col=mix(col,vec3(1.,.55,.16)*(.35+heat),split*clamp(heat*1.3-.15,0.,.95));
  col*=mix(.55,1.,smoothstep(1.,.86,f));
  r=vec4(col,1.);
 }
 return r;
}
void main(){
 vec2 px=uv*uSize;px.y-=uHead;
 if(px.y<uMeat){o=roasts(px);return;}
 float y=px.y-uMeat-uBar;
 float kick=uKick*smoothstep(uFrom-uW,uFrom+uW*.6,px.x)*smoothstep(uTo+uW,uTo-uW*.6,px.x);
 if(y<0.){
  float t=1.+y/uBar;vec3 c=mix(vec3(.118,.092,.066),vec3(.075,.050,.036),t);
  float lit=smoothstep(uBar-2.6,uBar-.6,y+uBar);
  c=mix(c,vec3(.93,.36,.08),lit*(.42+.35*noise(vec2(px.x/46.,3.))+.35*kick));
  o=vec4(c,1.);return;
 }
 float H=uSize.y-uHead-uMeat-uBar;float v=y/H;float cell=H/3.05;
 vec2 p=vec2(px.x/cell,y/cell);
 float patchy=noise(vec2(px.x/(cell*4.6),v*1.4+2.))*.65+noise(vec2(px.x/(cell*1.7),v*3.+8.))*.35;
 float heat=clamp(smoothstep(.30,.74,patchy)*(1.-.45*v)+.75*kick,0.,1.5);
 vec3 red=vec3(.6392,.0863,.0588);
 float flick=fbm(p*3.+4.);
 vec3 bed=mix(vec3(.40,.050,.022),vec3(1.,.36,.055),clamp(heat*.95+flick*.35-.12,0.,1.));
 bed=mix(bed,vec3(1.,.80,.40),smoothstep(.80,1.25,heat*.8+flick*.62));
 bed=mix(bed,red,smoothstep(.26,.68,v+.14*(flick-.5)));
 vec4 back=lumps(p*1.22+vec2(3.7,.35),5.,heat*1.1,2.55);
 vec4 front=lumps(p+vec2(0.,.20),0.,heat*.8,2.20);
 vec3 c=mix(bed,back.rgb*mix(vec3(1.),vec3(1.05,.72,.6),.5),back.a);
 c=mix(c,front.rgb,front.a);
 c*=mix(.62,1.,smoothstep(0.,cell*.35,y));
 o=vec4(dither(c),1.);
}`;

  /* The same outline in numbers, for the plain shapes. x and the answer run from 0 to 1. */
  function outline(x, id) {
    if ((id * 5) % 3 < 1) x = 1 - x;
    const top = 0.32 + 0.025 * ((id * 3) % 7);
    const u = Math.min(1, Math.max(0, x < top ? x / top : (1 - x) / (1 - top)));
    const e = x < top ? Math.sqrt(1 - Math.pow(1 - u, 2.6)) : Math.pow(1 - Math.pow(1 - u, 1.9), 0.66);
    return Math.min(0.97, e * (0.76 + 0.19 * ((id * 0.37 + 0.4) % 1)) * (1 + 0.07 * Math.sin(x * 8 + id * 2.1) * u));
  }

  /* One roast as an SVG path in a box of 100 by 100. */
  function path(id) {
    const at = [0, 0.02, 0.06, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.94, 0.98, 1];
    return "M" + at.map(function (x) { return Math.round(x * 100) + " " + (100 - Math.round(outline(x, id) * 100)); }).join("L") + "Z";
  }

  function still() {
    return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /* host carries the sizes as custom properties, so the style sheet decides them: --head (room to land in), --meat, --bar, --roast, --gap, --edge. */
  function make(host, canvas, row) {
    const Kit = root.CoreKit;
    let count = 0, size = null, surface = null, tried = false;

    function measure() {
      const style = root.getComputedStyle(host);
      const read = function (name) { return parseFloat(style.getPropertyValue(name)) || 0; };
      return { wide: host.clientWidth, head: read("--head"), meat: read("--meat"), bar: read("--bar"), roast: read("--roast"), gap: read("--gap"), edge: row.getBoundingClientRect().left - host.getBoundingClientRect().left };
    }

    /* Side by side while there is room, then lapped like shingles, so the last one always ends inside the page. */
    function step(n) {
      const room = size.wide - 2 * size.edge - size.roast;
      return Math.max(1, Math.min(size.roast + size.gap, n > 1 ? room / (n - 1) : Infinity));
    }

    function values(n) {
      return { uN: n, uStep: step(n) };
    }

    function plain(n) {
      const svg = "http://www.w3.org/2000/svg";
      while (row.childElementCount > n) row.lastElementChild.remove();
      for (let id = row.childElementCount; id < n; id += 1) {
        const one = document.createElementNS(svg, "svg"), shape = document.createElementNS(svg, "path");
        one.setAttribute("viewBox", "0 0 100 100");
        one.setAttribute("preserveAspectRatio", "none");
        shape.setAttribute("d", path(id));
        one.append(shape);
        row.append(one);
      }
      row.style.setProperty("--lap", (step(n) - size.roast).toFixed(2) + "px");
    }

    function load(n, quiet) {
      const before = count;
      count = n;
      if (!size) size = measure();
      if (!surface || !canvas.classList.contains("is-drawn")) plain(n);
      if (!surface) return;
      const next = values(n);
      if (quiet || before === n || still()) { surface.to(Object.assign({ uKick: 0 }, next), 0); return; }
      const low = Math.min(before, n), high = Math.max(before, n);
      surface.set({ uFrom: size.edge + low * next.uStep, uTo: size.edge + (high - 1) * next.uStep + size.roast, uKick: 1 });
      surface.to(Object.assign({ uKick: 0 }, next), LAND);
    }

    function fit() {
      size = measure();
      if (surface) surface.set({ uW: size.roast, uPad: size.edge, uHead: size.head, uMeat: size.meat, uBar: size.bar });
      load(count, true);
    }

    /* The canvas starts once, after the words are right. Until then, and without it, the plain shapes stand there. */
    function light() {
      if (tried || !Kit || !Kit.gl) return;
      tried = true;
      size = measure();
      surface = Kit.gl(canvas, {
        fragment: FRAGMENT, dpr: 2,
        values: Object.assign({ uW: size.roast, uPad: size.edge, uHead: size.head, uMeat: size.meat, uBar: size.bar, uFrom: 0, uTo: 0, uKick: 0 }, values(count))
      });
      // The graphics chip can be taken away at any time: then the plain shapes stand there again, counted as they should be.
      if (surface) canvas.addEventListener("webglcontextlost", function () { plain(count); });
    }

    return { load: load, fit: fit, light: light };
  }

  root.Pit = { make: make, path: path, FRAGMENT: FRAGMENT };
})(typeof window !== "undefined" ? window : globalThis);
