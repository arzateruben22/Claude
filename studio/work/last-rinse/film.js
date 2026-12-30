/* The film: one car, washed by scrolling.

     Film.start(section, { on(p) })  -> { to(p), end() }, or null when this browser can not draw it

   Everything is drawn by one shader from still pictures: the bay with its door shut and open, the car clean and muddy
   (one outline), and the paint from close by. `p` runs from 0 to 1 over the length of the section. BEATS says what
   happens when; app.js puts the words over it. Places are in units of the car's own picture, 590 wide, so that car and
   bay meet at the wheels whatever the screen is. */
window.Film = (function () {
  "use strict";

  const BEATS = { wash: [0.10, 0.34], near: [0.38, 0.52], paint: [0.485, 0.535], buff: [0.57, 0.68], bead: [0.69, 0.735], back: [0.775, 0.82], door: [0.80, 0.93], far: [0.79, 0.95] };
  const WIDE = [-250, -190, 1100, 580], TALL = [-60, -600, 720, 1400];

  const VERTEX = "#version 300 es\nin vec2 at;void main(){gl_Position=vec4(at,0.,1.);}";
  const PIXEL = `#version 300 es
precision highp float;
uniform sampler2D uShut,uOpen,uDoor,uClean,uDirty,uSmooth,uBead,uSwirl;
uniform vec2 uSize;uniform vec4 uRect,uView,uHas;uniform float uWash,uBuff,uPaint,uDrop,uOpenK,uTime,uNear,uWet,uTall;
out vec4 o;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float cloud(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15;}
vec4 pick(sampler2D t,vec2 q){vec2 g=smoothstep(vec2(-.002),vec2(.002),q)*smoothstep(vec2(1.002),vec2(.998),q);vec4 c=texture(t,q);c.rgb*=c.a;return c*g.x*g.y;}

vec3 bay(vec2 u){
  vec2 q=clamp((u-uRect.xy)/uRect.zw,.001,.999);
  float soft=uNear*3.2;vec3 shut=textureLod(uShut,q,soft).rgb;
  if(uHas.x<.5||uOpenK<=0.)return shut;
  vec3 open=textureLod(uOpen,q,soft).rgb;
  float h=texture(uDoor,q).r,isDoor=smoothstep(.02,.06,h);h=(h-.1)/.9;
  float up=uOpenK*1.12,out_=smoothstep(up+.012,up-.004,h);
  // the light comes in low first, and reaches the walls when the door is well up
  float lit=smoothstep(.08,.95,uOpenK);
  vec3 c=mix(shut,open,mix(lit,out_,isDoor));
  c+=vec3(1.,.5,.16)*isDoor*smoothstep(.05,.0,abs(h-up))*step(.01,uOpenK)*step(uOpenK,.97)*.55;
  return c;
}

vec3 car(vec2 u,vec3 behind,float front,float sheet){
  vec2 bend=vec2(0.);
  float past=front-u.x;                                   // how far behind the water this point is
  float wetNow=smoothstep(0.,14.,past)*exp(-past/120.)*uWet;
  float run=cloud(vec2(u.x*.55,u.y*.05-uTime*.9))-.5;
  bend+=vec2(run*5.,run*2.)*wetNow;
  bend+=sheet*vec2(9.*sin(u.y*.11+uTime*2.),5.)*(.4+noise(u*.12));
  vec2 q=((u+bend)*4.-vec2(120.,40.))/vec2(2140.,984.);
  vec4 clean=pick(uClean,q),dirty=pick(uDirty,q);
  float l=dot(clean.rgb,vec3(.3,.59,.11));
  // a light that goes over the paint as the camera comes in
  float band=exp(-pow((u.x*.8+u.y-190.-uNear*210.)/46.,2.));
  clean.rgb+=clean.rgb*band*uNear*.9;
  clean.rgb+=vec3(.75,.9,1.)*pow(max(run,0.)*2.,3.)*wetNow*1.6*clean.a;
  if(uOpenK>0.){
    float key=smoothstep(470.,40.,u.x+(u.y-120.)*.2)*uOpenK;
    vec3 warm=clean.rgb*mix(vec3(.86,.74,.68),vec3(1.5,.88,.46),key);
    warm+=vec3(1.,.42,.1)*pow(l,1.25)*key*.85*clean.a;
    warm+=vec3(1.,.38,.08)*smoothstep(.05,.0,abs(l-.10))*key*.05*clean.a;
    clean.rgb=mix(clean.rgb,warm,smoothstep(0.,.7,uOpenK));
  }
  dirty.rgb*=1.06+.2*smoothstep(230.,30.,u.y);
  vec4 c=mix(dirty,clean,smoothstep(-3.,3.,past));
  return behind*(1.-c.a)+c.rgb;
}

vec3 water(vec2 u,vec3 c,float front,float sheet){
  float d=u.x-front;
  float thread=noise(vec2(d*.9+noise(vec2(u.y*.05,uTime))*3.,u.y*.045-uTime*3.2));
  float foam=pow(noise(vec2(d*1.3,u.y*.22-uTime*7.)),2.);
  c=mix(c,c*.5+vec3(.50,.60,.66),sheet*.7);
  c+=vec3(.86,.96,1.)*sheet*(pow(thread,2.4)*1.2+foam*.7);
  c+=vec3(.9,.97,1.)*exp(-d*d/2.2)*(.25+.6*noise(vec2(u.y*.12,uTime*4.)))*step(.001,sheet);
  // what flies off it
  for(int i=0;i<2;i++){
    float k=2.6+float(i)*1.7;vec2 g=vec2(u.x-front,u.y-uTime*(70.+30.*float(i)))/k;vec2 id=floor(g);vec2 f=fract(g)-.5;
    float r=hash(id+float(i)*17.);float near=exp(-abs(d)/(16.+float(i)*10.));
    c+=vec3(.8,.93,1.)*step(1.-near*.16*uWet,r)*smoothstep(.34,.1,length(f*vec2(1.,.55)))*.75*smoothstep(3.,9.,abs(d));
  }
  return c;
}

vec3 paint(vec2 px){
  float a=uSize.x/uSize.y,b=4./3.;vec2 s=(px/uSize-.5);
  s*=a>b?vec2(1.,b/a):vec2(a/b,1.);s*=.97-.07*uBuff-.05*uDrop;
  vec2 q=s+.5;q.y+=a>b?.06:.02;
  float w=mix(-.25,1.3,uBuff),bowl=.05*sin(q.y*5.+1.)+.02*sin(q.y*13.+uTime);
  float d=q.x-w-bowl;                                    // left of it is buffed
  float lip=exp(-d*d/.0022);
  vec2 bent=q+vec2(d*2.2*lip,0.);
  vec3 c=texture(uSmooth,bent).rgb;
  c=mix(c,texture(uBead,bent).rgb,uDrop);
  vec2 lamp=vec2(.44+.05*sin(uTime*.35),.6);
  float s1=texture(uSwirl,q).r,s2=texture(uSwirl,(q-lamp)*.93*mat2(.995,.1,-.1,.995)+lamp).r;
  float seen=.55+.6*exp(-dot((q-lamp)*vec2(1.6,2.6),(q-lamp)*vec2(1.6,2.6)));
  float left=smoothstep(-.03,.03,d);
  c=mix(c,c*.72+.02,left);
  c+=vec3(.86,.93,1.)*(s1*1.05+s2*.55)*seen*left;
  float on=step(.001,uBuff)*step(uBuff,.999);
  c=mix(c,c*.35,smoothstep(.0,.045,d)*smoothstep(.12,.045,d)*on*.6);
  c+=vec3(.88,.96,1.)*on*(exp(-pow((d+.018)/.010,2.))*.9+exp(-pow((d+.055)/.03,2.))*.28+exp(-pow((d-.02)/.004,2.))*.5);
  return c;
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uSize.y-gl_FragCoord.y);
  vec2 u=uView.xy+(px-uSize*.5)*uView.z;vec3 c=vec3(0.);
  if(uPaint<1.){
    float front=uWash+5.*sin(u.y*.021+uTime*1.3)+2.5*sin(u.y*.067-uTime*2.1);
    float sheet=smoothstep(17.,4.,abs(u.x-front))*uWet;
    vec2 v=u+sheet*vec2(8.*sin(u.y*.1+uTime*3.),0.);
    c=bay(v);
    // under the car the floor is as dirty as the car is
    float spill=smoothstep(120.,0.,length((u-vec2(300.,246.))*vec2(.42,1.9)))*smoothstep(-6.,30.,u.x-front);
    c=mix(c,vec3(.17,.145,.115)*(.5+.6*cloud(u*.09)),spill*.38*step(225.-(u.x-300.)*.12,u.y));
    c=car(u,c,front,sheet);
    if(uWet>0.)c=water(u,c,front,sheet);
    // the lamps are on once they are clean
    float on=smoothstep(20.,120.,uWash-u.x+60.)*(1.-.5*uOpenK);
    c+=vec3(.75,.88,1.)*on*(.16*exp(-length((u-vec2(262.,137.))*vec2(1.,2.2))/16.)+.10*exp(-length((u-vec2(50.,122.))*vec2(1.6,1.))/12.));
    if(uOpenK>0.){
      vec2 s=u-mix(vec2(-96.,118.),vec2(16.,112.),uTall);float r=length(s);
      c+=vec3(1.,.46,.12)*uOpenK*(.85*exp(-r/70.)+.32*exp(-r/240.));c+=vec3(1.,.9,.62)*uOpenK*exp(-r*r/420.);
      c+=vec3(1.,.4,.1)*uOpenK*.22*exp(-abs(s.y)/3.2)*exp(-abs(s.x)/260.);
    }
  }
  if(uPaint>0.)c=mix(c,paint(px),uPaint);
  vec2 e=px/uSize-.5;c*=1.-dot(e,e)*.55;
  c+=(hash(px+fract(uTime))-.5)*.016;
  o=vec4(c,1.);
}`;

  const clamp = function (x) { return Math.min(1, Math.max(0, x)); };
  const ease = function (x) { return x * x * (3 - 2 * x); };
  const during = function (p, beat) { return clamp((p - beat[0]) / (beat[1] - beat[0])); };
  const mix = function (a, b, k) { return a + (b - a) * k; };

  function build(gl) {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, PIXEL]].forEach(function (one) {
      const shader = gl.createShader(one[0]);
      gl.shaderSource(shader, one[1]); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "at");
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    return program;
  }

  function start(section, opts) {
    const canvas = section.querySelector("canvas"), stage = canvas.parentNode;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) return null;
    let program;
    try { program = build(gl); } catch (err) { console.warn(err); return null; }
    const places = {}, place = function (name) { return name in places ? places[name] : (places[name] = gl.getUniformLocation(program, name)); };
    const set = function (name, ...v) { gl["uniform" + v.length + "f"](place(name), ...v); };
    const names = ["Shut", "Open", "Door", "Clean", "Dirty", "Smooth", "Bead", "Swirl"], textures = {}, has = {};
    names.forEach(function (name, i) {
      textures[name] = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, textures[name]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 12, 15, 0]));
      gl.uniform1i(place("u" + name), i);
    });

    let tall = null, asked = 0, p = 0, aim = 0, frame = 0, seen = true, wide = 0, high = 0, last = 0, ratio = 1, slow = 0, dead = false;

    function load(name, file, turn) {
      const image = new Image();
      image.decoding = "async";
      image.src = "img/film/" + file + ".webp";
      return image.decode().then(function () {
        if (turn !== asked || dead) return;
        const i = names.indexOf(name);
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, textures[name]);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        has[name] = true;
        wake();
      });
    }

    /* The first screen first, and then what comes later in the film. */
    function fetchAll() {
      const turn = ++asked, side = tall ? "-tall" : "-wide", car = tall && innerWidth < 600 ? "-1400" : "";
      const first = has.Clean ? [] : [load("Clean", "car-clean" + car, turn), load("Dirty", "car-dirty" + car, turn)];
      has.Open = has.Door = false;
      return Promise.all([load("Shut", "shut" + side, turn), ...first]).then(function () {
        if (turn !== asked) return;
        section.classList.add("is-drawn");
        return Promise.all([load("Smooth", "paint", turn), load("Bead", "bead", turn), load("Swirl", "swirls", turn), load("Open", "open" + side, turn), load("Door", "door" + side, turn)]);
      }).catch(function (err) { console.warn(err); if (!has.Shut || !has.Clean) section.classList.remove("is-film", "is-drawn"); });
    }

    function size() {
      const w = stage.clientWidth, h = stage.clientHeight, isTall = w < h;
      if (!w || !h) return;
      ratio = Math.min(devicePixelRatio || 1, slow ? 1 : 2, Math.sqrt(3.2e6 / (w * h)));
      wide = canvas.width = Math.round(w * ratio); high = canvas.height = Math.round(h * ratio);
      gl.viewport(0, 0, wide, high);
      if (isTall !== tall) { tall = isTall; fetchAll(); }
      measure(); wake();
    }

    function measure() {
      const box = section.getBoundingClientRect(), length = section.querySelector(".film-run").offsetHeight;
      aim = clamp(-box.top / Math.max(1, length));
      seen = box.bottom > 0 && box.top < innerHeight;
    }

    /* Where the camera is: the middle of the picture, and how many units one pixel is. */
    function camera() {
      const shape = wide / high, rect = tall ? TALL : WIDE;
      let w = tall ? 585 : Math.min(1060, rect[3] * 0.97 * shape, 900), x = tall ? 302 : 300, y = tall ? 175 : 126;
      const near = ease(during(p, BEATS.near)), back = ease(during(p, BEATS.back)), far = ease(during(p, BEATS.far));
      const calm = p < BEATS.near[0] ? 1.05 - 0.05 * (p / BEATS.near[0]) : 1;
      const end = 1, panel = tall ? 0 : ease(during(p, BEATS.far)) * (section.dataset.panel || 0) * w * 0.5;
      let zoom = calm, tx = x, ty = y;
      if (back === 0 && p < BEATS.back[0]) { zoom = mix(calm, tall ? 0.36 : 0.26, near); tx = mix(x, 212, near); ty = mix(y, 96, near); }
      else { zoom = mix(tall ? 0.78 : 0.66, end, far); tx = mix(tall ? 250 : 215, x, far) + panel; ty = mix(tall ? 160 : 128, y, far); }
      w *= zoom;
      // stay inside the picture of the bay
      const hUnits = w / shape;
      tx = Math.min(rect[0] + rect[2] - w / 2, Math.max(rect[0] + w / 2, tx)); ty = Math.min(rect[1] + rect[3] - hUnits / 2, Math.max(rect[1] + hUnits / 2, ty));
      return { x: tx, y: ty, unit: w / wide, near: p < BEATS.back[0] ? near : 0 };
    }

    function draw(now) {
      const view = camera(), rect = tall ? TALL : WIDE, wash = during(p, BEATS.wash);
      const back = ease(during(p, BEATS.back)), paint = has.Smooth && has.Swirl ? ease(during(p, BEATS.paint)) * (1 - back) : 0;
      set("uSize", wide, high); set("uRect", ...rect); set("uView", view.x, view.y, view.unit, 0); set("uHas", has.Open && has.Door ? 1 : 0, 0, 0, 0);
      const half = view.unit * wide / 2 + 30;
      set("uWash", mix(view.x - half, view.x + half, wash)); set("uWet", wash > 0 && wash < 1 ? Math.min(1, wash * 14, (1 - wash) * 14) : 0);
      set("uNear", view.near); set("uPaint", paint); set("uBuff", during(p, BEATS.buff)); set("uDrop", has.Bead ? ease(during(p, BEATS.bead)) : 0);
      set("uOpenK", ease(during(p, BEATS.door))); set("uTime", (now / 1000) % 600); set("uTall", tall ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      opts.on(p);
    }

    function tick(now) {
      frame = 0;
      if (dead || !seen) return;
      const gap = Math.min(100, now - last || 16); last = now;
      const step = 1 - Math.pow(0.0025, gap / 1000 * 1.6);
      // a jump (Home, a link) cuts to its place. Only scrolling is followed smoothly
      p = Math.abs(aim - p) < 0.0004 || Math.abs(aim - p) > 0.3 ? aim : p + (aim - p) * step;
      draw(now);
      // a computer that can not keep up gets a coarser picture, once
      if (!slow && p !== aim) { tick.late = gap > 40 ? (tick.late || 0) + 1 : 0; if (tick.late > 12) { slow = 1; size(); } }
      const moving = p !== aim, flowing = (p > BEATS.wash[0] && p < BEATS.wash[1]) || (p > BEATS.paint[0] && p < BEATS.back[1]);
      if (moving || flowing) wake();
    }
    function wake() { if (!frame && !dead) frame = requestAnimationFrame(tick); }

    section.classList.add("is-film");
    canvas.addEventListener("webglcontextlost", function () { dead = true; section.classList.remove("is-film", "is-drawn"); });
    addEventListener("scroll", function () { measure(); wake(); }, { passive: true });
    new ResizeObserver(size).observe(stage);
    size();
    p = aim;
    opts.on(p);

    const to = function (q, smooth) {
      const box = section.getBoundingClientRect(), length = section.querySelector(".film-run").offsetHeight;
      scrollTo({ top: Math.round(scrollY + box.top + length * q), behavior: smooth ? "smooth" : "instant" });
    };
    return { to: to, at: function () { return p; }, jump: function () { p = aim; wake(); } };
  }

  return { start: start, BEATS: BEATS };
})();
