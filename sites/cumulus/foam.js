/* The car under the foam. Two small programs on the graphics chip: one remembers where the foam is gone, the other draws
   the car, the water and the foam from above. Everything is in metres on the shop's floor: x across the car, y along it,
   the nose at the top. app.js says where the camera stands, what color the car has, and when to rinse. */
(function (root) {
  "use strict";

  const WIDE = 2.6, LONG = 5.2;                  // what the pictures cover
  const HOLD = [3.8, 6.4], GRID = [380, 640];    // the floor that remembers, and how finely

  const VERTEX = "#version 300 es\nin vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}";
  const HEAD = "#version 300 es\nprecision highp float;in vec2 v;out vec4 o;\n" +
    "float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n" +
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}\n";

  /* What is left. r: foam, 1 untouched. g: foam that was pushed aside. b: wet. */
  const WIPE = HEAD + `
uniform sampler2D uWas;uniform vec4 uFrom;uniform float uWide,uFront,uWasFront,uMelt,uFill,uEdge;uniform vec2 uHold;
void main(){
  vec2 p=(v-.5)*uHold;vec4 s=texture(uWas,v);
  float rag=noise(p*9.)*.55+noise(p*27.)*.3+noise(p*71.)*.15;
  if(uWide>0.){
    vec2 a=uFrom.xy,b=uFrom.zw,d=b-a;float l=dot(d,d),h=l>0.?clamp(dot(p-a,d)/l,0.,1.):0.;vec2 q=p-a-d*h;
    float r=length(q)/uWide+(rag-.5)*.34;
    float side=l>0.?dot(p-a,vec2(-d.y,d.x)/sqrt(l)):q.x;
    float comb=smoothstep(.60,.86,noise(vec2(side*64.,dot(p,d/max(1e-4,sqrt(l)))*5.)+3.));
    float cut=1.-smoothstep(.74,.98,r),had=s.r;
    s.r=min(s.r,mix(1.,comb*.30,cut));
    s.g=s.g*(1.-cut)+smoothstep(.80,1.02,r)*(1.-smoothstep(1.05,1.36,r))*.34*had*(1.-s.g)*(.5+rag);
    s.b=max(s.b,cut);
  }
  if(uFront>uWasFront){
    float y=p.y+(rag-.5)*.34+noise(vec2(p.x*7.,0.))*.22;
    float gone=smoothstep(uFront+.05,uFront-.10,y);
    s.r=min(s.r,1.-gone);s.g*=1.-gone;s.b=max(s.b,gone);
  }
  if(uMelt>0.){
    vec2 e=1./vec2(textureSize(uWas,0));
    float n=min(min(texture(uWas,v+vec2(e.x,0)).r,texture(uWas,v-vec2(e.x,0)).r),min(texture(uWas,v+vec2(0,e.y)).r,texture(uWas,v-vec2(0,e.y)).r));
    s.r=max(0.,s.r-uMelt*(s.r-n)*(.25+rag));s.g=max(0.,s.g-uMelt*.05);
  }
  /* the cloud rolls up the car from the tail and stops at uEdge */
  if(uFill>0.){
    float line=p.y-uEdge+(noise(p*vec2(2.1,1.5)+4.)-.5)*.62+(noise(p*5.5+9.)-.5)*.22+(rag-.5)*.10-.28*cos(p.x*1.5)+.2;
    float k=smoothstep(.0,.13,line-(1.-uFill)*(3.6-uEdge));s.r=max(s.r,k);s.b=min(s.b,1.-k*.999);s.g*=1.-k;
  }
  o=s;
}`;

  const DRAW = HEAD + `
uniform sampler2D uBase,uTint,uFoam,uGlide,uState;
uniform vec2 uSize,uHold,uCam,uTurn;uniform float uScale,uDpr,uLight,uTime,uFront,uFlow,uBeads,uOn;uniform vec3 uPaint,uFloor;uniform vec4 uBank;uniform sampler2D uIn;uniform float uOpen;
const vec2 WORLD=vec2(${WIDE},${LONG.toFixed(1)});
vec3 open3(vec3 c){c=pow(c,vec3(2.2));return c/max(1.-c,.004);}
/* light to picture: bright things roll off, colors stay */
vec3 film(vec3 c){c*=.92;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);return pow(c,vec3(1./2.2));}
vec2 at(vec2 p){return p/WORLD+.5;}
/* foam: thickness, its own light, the shade on the floor, where the car is. Four grey pictures side by side */
float tile(float n,vec2 q){q=clamp(q,.002,.998);return texture(uFoam,vec2((n+q.x)*.25,q.y)).r;}
float lies(vec2 p){
  vec2 q=at(p),m=q;m=1.-abs(1.-mod(m,2.));
  float far=max(abs(q.x-.5)*WORLD.x-1.14,abs(q.y-.5)*WORLD.y-2.44);
  return max(0.,tile(0.,m)-smoothstep(-.02,.20,far)*1.15);
}
vec3 state(vec2 p){return texture(uState,p/uHold+.5).rgb;}
float foam(vec2 p){vec3 s=state(p);float t=lies(p);return t*s.r+s.g*.75;}
/* what a straight look down sees under the ceiling, as a place across the room. Kept for the right half only */
float glide(vec2 q,out float f){
  float side=q.x<.5?-1.:1.;q.x=abs(q.x-.5)*2.;
  vec2 n=vec2(textureSize(uGlide,0)),g=q*n-.5,i=floor(g),w=g-i;ivec2 b=ivec2(i),z=ivec2(n)-1;vec4 x;vec4 y;
  for(int k=0;k<4;k++){vec3 t=texelFetch(uGlide,clamp(b+ivec2(k&1,k>>1),ivec2(0),z),0).rgb*255.;x[k]=(t.r*8.+floor(t.g/32.+.01))/2047.;y[k]=t.b/248.;}
  float near=w.y<.5?(w.x<.5?x[0]:x[1]):(w.x<.5?x[2]:x[3]);vec4 k4=vec4((1.-w.x)*(1.-w.y),w.x*(1.-w.y),(1.-w.x)*w.y,w.x*w.y)*step(abs(x-near),vec4(.07));float sum=dot(k4,vec4(1.));
  f=dot(y,k4)/sum;f*=f;return dot(x,k4)/sum*side+(side<0.?1.:0.);
}
/* beads of water: one round drop in each cell of a grid. xy: the way its surface leans, z: how much drop there is */
vec3 beads(vec2 p,float size,float seed,float want,float px){
  vec2 g=p/size,i=floor(g);vec3 best=vec3(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 c=i+vec2(x,y);float h=hash(c+seed),k=hash(c+seed+71.);if(h>want)continue;
    vec2 m=c+.5+(vec2(hash(c+seed+13.),hash(c+seed+37.))-.5)*.62;float r=mix(.17,.44,k*k);float big=smoothstep(2.0,4.2,r*size/px);if(big<=0.)continue;
    vec2 d=(g-m)/r;d*=1.+.16*vec2(sin(h*40.),-sin(h*40.));float l=dot(d,d);
    if(l<1.){float e=(1.-smoothstep(.72,1.,l))*big;if(e>best.z)best=vec3(d,e);}
  }
  return best;
}
/* the bank: billows along an edge of the screen, in CSS pixels from its middle. uBank: which way in, where it begins, how much of it */
float billow(vec2 t,float w,float seed,float deep){
  float i=floor(t.x/w),h=0.;
  for(float k=-1.;k<=1.;k++){float n=i+k,a=hash(vec2(n,seed)),b=hash(vec2(n,seed+5.));vec2 m=vec2((n+.5+(a-.5)*.6)*w,deep+(b-.3)*w*.55);float r=w*mix(.50,.78,a);vec2 d=(t-m)/r;float q=max(0.,1.-dot(d,d));h+=exp(.11*r*.92*q*(2.-q)*.62);}
  return h;
}
float bank(vec2 s){
  vec2 t=vec2(dot(s,vec2(-uBank.y,uBank.x))+900.,dot(s,uBank.xy)-uBank.z);t+=5.*vec2(noise(s*.032),noise(s*.032+9.))+1.6*vec2(noise(s*.16),noise(s*.16+4.));
  if(t.y<-60.)return 0.;
  float h=billow(t,104.,1.,46.)+billow(t,61.,2.,20.)+billow(t,33.,3.,4.)+billow(t,17.,4.,-5.)-11.;
  h=log(max(1.,h))/.11;float fill=smoothstep(4.,90.,t.y)*46.;return max(0.,log(exp(.11*h)+exp(.11*fill)-1.)/.11);
}
/* the walls between bubbles: x is how far the nearest middle is */
vec3 cells(vec2 g){vec2 i=floor(g);float d=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y);vec2 m=c+.5+(vec2(hash(c),hash(c+41.))-.5)*.8-g;d=min(d,dot(m,m));}return vec3(sqrt(d),0,0);}
void main(){
  vec2 m=(vec2(v.x,1.-v.y)-.5)*uSize;float along=dot(m,uBank.xy)-uBank.z;
  if(uBank.w>0.&&along>150.){o=vec4(uOn);return;}      // deep in the cloud: where the words stand
  vec2 c=m/uScale;vec2 p=vec2(c.x*uTurn.x+c.y*uTurn.y,-c.x*uTurn.y+c.y*uTurn.x)+uCam;
  float px=1./(uScale*uDpr);vec2 q=at(p);
  vec3 s=state(p);float car=tile(3.,q)*step(abs(q.x-.5),.5)*step(abs(q.y-.5),.5);
  /* the front of the rinse: a sheet of water that runs down the car */
  float back=uFront-p.y,sheet=uFlow*smoothstep(-.02,.06,back)*exp(-max(back,0.)*1.7);
  vec2 bend=vec2(0);
  if(sheet>.002){vec2 w=p*vec2(13.,5.)-vec2(0.,uTime*3.4);float n0=noise(w),n1=noise(w*2.1+7.);bend=vec2(noise(w+vec2(.35,0))-n0,noise(w+vec2(0,.35))-n0)+.5*vec2(noise(w*2.1+vec2(7.3,7.))-n1,noise(w*2.1+vec2(7.,7.3))-n1);bend*=sheet*.16;}
  /* the cabin, where the glass and the roof are taken away */
  float cut=0.;if(uOpen>0.){vec2 r=(q-vec2(.14,.25))/vec2(.72,.60);if(r.x>0.&&r.x<1.&&r.y>0.&&r.y<1.)cut=texture(uIn,vec2(.8+r.x*.2,r.y)).r*smoothstep(.0,.25,uOpen*1.25-r.y+(noise(p*6.)-.5)*.12);}
  /* beads, where it is wet and the foam is gone */
  float t=foam(p),wet=s.b*uBeads*(1.-smoothstep(.1,.6,cut));vec3 b1=vec3(0),b2=vec3(0);
  if(wet>.01){b1=beads(p,.078,3.,.42*wet,px);b2=beads(p,.031,9.,.60*wet,px);if(b2.z>b1.z)b1=b2*vec3(1,1,.92);b1.z*=smoothstep(.34,.12,t);}
  vec2 lens=b1.xy*b1.z;
  vec2 q2=at(p+bend-lens*.019);
  float f,g=glide(q2,f);g=(g-.5)*2.;g=g*2.4/max(1.02-abs(g),.02);
  vec3 base=open3(texture(uBase,q2).rgb),tint=open3(vec3(tile(2.,q2)*.0+texture(uTint,q2).r));
  vec3 lit=max(base*.70-.006,0.)+uPaint*tint*1.25;
  if(cut>0.){vec2 r=(q2-vec2(.14,.25))/vec2(.72,.60);lit=mix(lit,open3(texture(uIn,vec2(clamp(r.x,0.,.998)*.8,r.y)).rgb),cut);f*=1.-cut*.97;}
  /* two long tubes under the ceiling, and what the paint makes of them */
  float gx=g-lens.x*.66+bend.x*9.;
  float a1=abs(gx-uLight-1.15),a2=abs(gx-uLight+1.15),soft=.035+.02*abs(gx);
  float tube=smoothstep(.07+soft,.07-soft*.4,a1)+smoothstep(.07+soft,.07-soft*.4,a2)+.05*exp(-a1*2.2)+.05*exp(-a2*2.2);
  lit+=vec3(1.,.985,.96)*tube*f*15.;
  vec3 col=film(lit*1.12);
  /* the floor: the page's own color, darker under the car */
  float shade=tile(2.,q);vec3 ground=uFloor*mix(1.,shade*1.02,smoothstep(.5,.40,max(abs(q.x-.5),abs(q.y-.5)*1.02)));
  float flo=1.-car;vec2 k=b1.xy;
  ground*=1.+b1.z*(.10*dot(k,vec2(.6,.7)));
  col=mix(col,ground+sheet*.10,flo);
  /* each bead has a bright point, a dark rim on the far side and a soft light opposite */
  float rim=b1.z*smoothstep(.35,1.,length(k));
  col*=1.-.34*rim*clamp(dot(k,vec2(-.62,-.70))*.9+.25,0.,1.)*mix(1.,.35,flo);
  col+=b1.z*(smoothstep(.34,.12,length(k-vec2(-.34,-.40)))*.85+.20*rim*clamp(dot(k,vec2(.62,.70)),0.,1.))*mix(1.,.45,flo);
  col+=sheet*(.10+.5*smoothstep(.02,.09,bend.x+bend.y))*car;
  /* the foam lies over it: its shade first, then itself. Thin foam is a net of bubbles, and the paint shows through */
  vec2 sun=vec2(-.62,-.70);
  float over=0.;for(int i=1;i<=3;i++)over+=foam(p+sun*float(i)*.014);over=clamp(over/3.*1.35-t*.8,0.,1.);
  col*=1.-over*.40;
  if(t>.02){
    float net=1.;
    if(t<.9){vec3 n1=cells(p*52.),n2=cells(p*118.+3.);net=min(smoothstep(.30,.62,n1.x+t*.75),smoothstep(.22,.60,n2.x+t*.95));}
    float a=smoothstep(.06,.46,t)*mix(net,1.,smoothstep(.35,.85,t));
    float e=max(.0075,px*1.3);
    vec2 up=vec2(foam(p+vec2(e,0))-foam(p-vec2(e,0)),foam(p+vec2(0,e))-foam(p-vec2(0,e)))/(2.*e);
    float own=tile(1.,1.-abs(1.-mod(q,2.))),fine=noise(p*160.)*.55+noise(p*390.)*.45;
    float l=mix(.44,1.04,own)+clamp(-dot(up,sun)*.0046,-.18,.07)+(fine-.5)*.05;
    vec3 fc=mix(vec3(.56,.68,.815),vec3(1.),smoothstep(.34,1.,l));
    /* what is under it tints it a little, more where it is thin */
    fc=mix(fc,fc*(.35+.65*clamp(col*1.9,0.,1.)),(1.-smoothstep(.25,1.,t))*.55);
    col=mix(col,min(fc,1.),a);
  }
  if(uBank.w>0.){
    if(along>-130.){
      float b0=bank(m),sh=max(bank(m+vec2(-9.,-12.)),max(bank(m+vec2(-20.,-26.))*.8,bank(m+vec2(-4.,-5.))));
      col*=1.-.42*smoothstep(2.,46.,sh)*(1.-smoothstep(0.,6.,b0));
      float a=smoothstep(.0,7.,b0+(noise(m*.55)-.5)*5.*smoothstep(.0,3.,b0));
      if(a>0.){
        vec2 up=vec2(bank(m+vec2(1.5,0.))-bank(m-vec2(1.5,0.)),bank(m+vec2(0.,1.5))-bank(m-vec2(0.,1.5)))/3.;
        vec3 n=normalize(vec3(-up*.80,1.));float l=dot(n,normalize(vec3(-.50,-.62,.72)));
        float deep=smoothstep(34.,120.,along);
        l=mix(smoothstep(-.30,.84,l),1.,deep);l*=mix(mix(.90,1.,smoothstep(0.,22.,b0)),1.,deep);l+=(noise(m*.9)-.5)*.03*(1.-deep);
        col=mix(col,mix(vec3(.66,.775,.895),vec3(1.),clamp(l,0.,1.)),a);
      }
    }
  }
  col+=(hash(gl_FragCoord.xy)-.5)/255.;
  o=vec4(col*uOn,uOn);
}`;

  root.Foam = function (canvas, options) {
    const calm = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl) return null;

    let wipe, draw, was, now, tex = {}, size = { w: 0, h: 0, dpr: 1 }, frame = 0, last = 0, before = 0, took = 16, paced = 0, share = 1, running = false, ready = false, lost = false, seen = true;
    let melt = 0, front = -9, wasFront = -9, rinse = null, fill = 0, edge = -1.42, full = null, flow = 0, clock = 0, clean = options.clean ? 1 : 0, count = 0;
    let see = { x: 0, y: 0, s: 100, turn: 0 }, light = 0, lightTo = 0, paint = [.05, .01, .013], paintTo = paint.slice(), floor = [.56, .74, .9], strokes = [], beads = 1, on = 0, bank = [0, 1, 0, 0], open = 0, openTo = 0;

    function program(source) {
      const p = gl.createProgram();
      [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, source]].forEach(function (one) {
        const s = gl.createShader(one[0]); gl.shaderSource(s, one[1]); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn("foam: " + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      });
      gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
      const at = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i += 1) { const u = gl.getActiveUniform(p, i).name; at[u] = gl.getUniformLocation(p, u); }
      return { p: p, at: at };
    }
    function memory() {
      const t = gl.createTexture(), f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, GRID[0], GRID[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(clean ? 0 : 1, 0, clean ? 1 : 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      return { t: t, f: f };
    }
    function build() {
      wipe = program(WIPE); draw = program(DRAW);
      if (!gl.getProgramParameter(draw.p, gl.LINK_STATUS) || !gl.getProgramParameter(wipe.p, gl.LINK_STATUS)) return false;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 1, -1, -1, 1, 1, 1, -1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      was = memory(); now = memory(); tex = {};
      return true;
    }
    function picture(name, src, unit, exact) {
      return fetch(src).then(function (r) { return r.ok ? r.blob() : Promise.reject(new Error(src)); })
        .then(function (b) { return createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }); })
        .then(function (m) {
          tex[name] = { t: gl.createTexture(), u: unit };
          gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex[name].t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, m);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (exact) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
          else { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
          if (m.close) m.close();
        });
    }

    const rolled = function () { return 1 - Math.pow(1 - fill, 2.2); };
    /* ---------- the floor that remembers ---------- */
    function step(from, wideness) {
      gl.useProgram(wipe.p); gl.bindFramebuffer(gl.FRAMEBUFFER, now.f); gl.viewport(0, 0, GRID[0], GRID[1]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, was.t);
      const u = wipe.at; gl.uniform1i(u.uWas, 0); gl.uniform2f(u.uHold, HOLD[0], HOLD[1]);
      gl.uniform4f(u.uFrom, from ? from[0] : 0, from ? from[1] : 0, from ? from[2] : 0, from ? from[3] : 0);
      gl.uniform1f(u.uWide, from ? wideness : 0); gl.uniform1f(u.uFront, front); gl.uniform1f(u.uWasFront, wasFront);
      gl.uniform1f(u.uMelt, from ? 0 : melt); gl.uniform1f(u.uFill, from ? 0 : rolled()); gl.uniform1f(u.uEdge, edge);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); wasFront = front; const t = was; was = now; now = t;
    }

    function paintOut() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(draw.p);
      const u = draw.at;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, was.t); gl.uniform1i(u.uState, 0);
      Object.keys(tex).forEach(function (n) { gl.activeTexture(gl.TEXTURE0 + tex[n].u); gl.bindTexture(gl.TEXTURE_2D, tex[n].t); gl.uniform1i(u[n], tex[n].u); });
      gl.uniform2f(u.uSize, size.w, size.h); gl.uniform1f(u.uDpr, size.dpr); gl.uniform2f(u.uHold, HOLD[0], HOLD[1]);
      gl.uniform2f(u.uCam, see.x, see.y); gl.uniform1f(u.uScale, see.s); gl.uniform2f(u.uTurn, Math.cos(see.turn), Math.sin(see.turn));
      gl.uniform1f(u.uLight, light); gl.uniform1f(u.uTime, clock % 600); gl.uniform1f(u.uFront, front); gl.uniform1f(u.uFlow, flow); gl.uniform1f(u.uBeads, beads); gl.uniform1f(u.uOn, on);
      gl.uniform4f(u.uBank, bank[0], bank[1], bank[2], bank[3]); gl.uniform1f(u.uOpen, tex.uIn ? open : 0); gl.uniform3fv(u.uPaint, paint); gl.uniform3fv(u.uFloor, floor);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function measure() {
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      let dpr = Math.min(root.devicePixelRatio || 1, options.dpr || 2); const most = (options.most || 2.0e6) * share; if (w * h * dpr * dpr > most) dpr = Math.sqrt(most / (w * h));
      size = { w: w, h: h, dpr: dpr }; const a = Math.round(w * dpr), b = Math.round(h * dpr);
      if (canvas.width !== a) canvas.width = a; if (canvas.height !== b) canvas.height = b;
    }

    /* A slow graphics chip gets a picture with fewer pixels, until it keeps up. */
    function pace(t) {
      const d = t - before; before = t; if (!running || d > 400) { paced = 0; return; }
      took += (d - took) * .15; paced += 1;
      if (paced > 14 && took > 27 && share > .3) { share *= .68; paced = 0; took = 16; measure(); }
    }

    function tick(t) {
      frame = 0; if (!ready || lost || !seen) return;
      pace(t); running = false;
      const dt = Math.min(.1, Math.max(.001, (t - last) / 1000)); last = t; clock += dt; let more = false;
      if (options.before && options.before(dt)) more = true;
      while (strokes.length) { const one = strokes.shift(); step(one.at, one.r); melt = .5; }
      if (rinse) {
        rinse.t = Math.min(1, rinse.t + dt / rinse.for); const e = rinse.t * rinse.t * (3 - 2 * rinse.t); front = -3.4 + 7.2 * e; flow = Math.min(1, rinse.t * 8) * Math.min(1, (1 - rinse.t) * 3 + .0);
        step(null); more = true; if (rinse.t === 1) { const r = rinse; rinse = null; flow = 0; front = wasFront = -9; clean = 1; r.done(); }
      } else if (fill) { fill = Math.min(1, fill + dt / 1.9); step(null); more = true; if (fill === 1) { const f = full; fill = 0; clean = 0; full = null; if (f) f.done(); } }
      else if (melt > .004) { const keep = melt; melt = Math.min(.35, melt) * dt * 12 > .3 ? .3 : Math.min(.35, melt) * dt * 12; step(null); melt = keep * Math.exp(-dt * 2.2); more = true; }
      const k = calm ? 1 : 1 - Math.exp(-dt * 3.2); light += (lightTo - light) * k; if (Math.abs(lightTo - light) > .002) more = true;
      for (let i = 0; i < 3; i += 1) { paint[i] += (paintTo[i] - paint[i]) * (calm ? 1 : 1 - Math.exp(-dt * 5)); if (Math.abs(paintTo[i] - paint[i]) > .0006) more = true; }
      if (open !== openTo) { const d = dt / 1.1, left = openTo - open; open = calm || Math.abs(left) <= d ? openTo : open + Math.sign(left) * d; more = true; }
      if (on < 1) { on = calm ? 1 : Math.min(1, on + dt / .5); more = true; }
      paintOut(); count += 1; if (count === 1) canvas.classList.add("is-drawn");
      if (more) { running = true; ask(); }
    }
    function ask() { if (!frame && ready && !lost) { frame = root.requestAnimationFrame(tick); } }
    function wake() { if (!frame) last = root.performance.now(); ask(); }

    if (!build()) return null;
    const P = options.pictures;
    const loaded = function () { return Promise.all([picture("uBase", P.base, 1), picture("uTint", P.tint, 2), picture("uFoam", P.foam, 3), picture("uGlide", P.glide, 4, true)]).then(function () { ready = true; measure(); wake(); }); };
    let inside = false;
    const start = loaded();
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); lost = true; ready = false; canvas.classList.remove("is-drawn"); });
    canvas.addEventListener("webglcontextrestored", function () { lost = false; count = 0; if (build()) loaded(); });
    if (root.ResizeObserver) new root.ResizeObserver(function () { measure(); if (options.sized) options.sized(size); wake(); }).observe(canvas);
    if (root.IntersectionObserver) new root.IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (seen) wake(); }).observe(canvas);
    root.document.addEventListener("visibilitychange", function () { if (!root.document.hidden) wake(); });

    /* screen pixels to metres on the floor */
    function place(x, y) {
      const a = (x - size.w / 2) / see.s, b = (y - size.h / 2) / see.s, c = Math.cos(see.turn), s = Math.sin(see.turn);
      return [a * c + b * s + see.x, -a * s + b * c + see.y];
    }
    return {
      start: start, place: place, size: function () { return size; },
      wake: wake,
      look: function (to) { see = Object.assign({}, see, to); wake(); },
      view: function (to) { see = to; }, edge: function (x, y, from, much) { bank = [x, y, from, much]; },
      stroke: function (x0, y0, x1, y1, r) { const a = place(x0, y0), b = place(x1, y1); strokes.push({ at: [a[0], a[1], b[0], b[1]], r: r / see.s }); wake(); },
      mark: function (x0, y0, x1, y1, r) { strokes.push({ at: [x0, y0, x1, y1], r: r }); wake(); },   // the same, in metres on the floor
      light: function (x, now) { lightTo = x; if (now) light = x; wake(); },
      paint: function (rgb, now) { paintTo = rgb.slice(); if (now) paint = rgb.slice(); wake(); },
      bank: function (x, y, from, much) { bank = [x, y, from, much]; wake(); },
      open: function (x) { openTo = x; if (x && options.pictures.inside && !inside) { inside = true; picture("uIn", options.pictures.inside, 5).then(wake, function () {}); } wake(); },
      floor: function (rgb) { floor = rgb; wake(); },
      beads: function (x) { beads = x; wake(); },
      rinse: function (seconds) { if (calm) { clean = 1; was = memory(); now = memory(); wake(); return Promise.resolve(); } if (rinse) return rinse.end; if (full) { const f = full; full = null; f.done(); } fill = 0; const r = rinse = { t: 0, for: seconds || 1.9 }; r.end = new Promise(function (d) { r.done = d; }); front = wasFront = -3.4; wake(); return r.end; },
      cover: function () {
        if (full) return full.end;
        const f = full = {}; f.end = new Promise(function (d) { f.done = d; });
        rinse = null; flow = 0; front = wasFront = -9; fill = calm ? .9999 : .001; wake(); return f.end;
      },
      busy: function () { return !!rinse || fill > 0; }
    };
  };
})(window);
