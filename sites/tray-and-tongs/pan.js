/* The bread, drawn as small lit surfaces: a height for every point of a piece, and one strip light from the upper left.

   Pan.light(done)   draws six different pieces of every kind, one kind at a time while the page is idle, into a single
                     picture, and gives its address to done(). The graphics chip is let go straight after.
                     Without WebGL done() is never called, and the flat drawings in the page stay.

   The picture is a grid: one row per kind (`drawing` in shop.js), one column per piece. style.css cuts it up. */
(function (root) {
  "use strict";

  const KINDS = 17, FACES = 6;

  const BREAD = `
uniform float uKind;float sd;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ell(vec2 p,vec2 r){return (length(p/r)-1.)*min(r.x,r.y);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.));}
float puff(float d,float w){float t=clamp(-d/w,0.,1.);return sqrt(1.-(1.-t)*(1.-t));}
float bump(float x){return exp(-x*x);}
bool is(float k){return abs(uKind-k)<.5;}
float roll(vec2 p){float e=.50*pow(max(0.,1.-pow(abs(p.x)/.95,2.3)),.72);return smin(max(abs(p.y)-e,abs(p.x)-.95),length(vec2(abs(p.x)-.90,p.y))-.075,.05);}
vec2 split(vec2 p){float yc=.09+.05*sin(p.x*2.4+sd*3.);float w=.145*pow(max(0.,1.-pow(p.x/.70,2.)),.55)+.05*(noise(vec2(p.x*8.,sd*40.))-.5);return vec2(p.y-yc,w);}
float wedge(vec2 q){return max(length(q)-1.72,abs(q.y)*.89-q.x*.453)-.015;}
float hat(vec2 p,out float d,out float m){ // the height at p. d: how far outside the piece. m: which material
  float w=fbm(p*2.2+sd*9.)-.5,h=0.;m=0.;d=1.;
  if(uKind<2.5){ // concha: a sugar shell, cut in a fan from one point near the edge
    d=length(p*vec2(1.,1.03))-.93-.05*w;h=.55*puff(d,.92);
    float s=smoothstep(.02,-.03,length(p-vec2(.0,.02))-.82-.08*(fbm(p*4.+sd*4.)-.5));
    vec2 q=p-vec2(-.66,-.46);float a=atan(q.y,q.x),r=length(q);
    float k=(a+.10-.20*r*sin(1.4*(a-.7)))/.285+fract(sd*7.)*.25;float f=.142*r-abs(fract(k)-.5)*.285*r;
    float cut=smoothstep(.010,.045,f+.012*(noise(p*13.+sd)-.5));cut=mix(1.,cut,smoothstep(.05,.30,r));
    m=s*cut;h+=.055*m+.012*fbm(p*15.+sd*5.)*m+.006*fbm(p*8.);
  }else if(is(3.)){ // oreja: one sheet rolled from both sides
    vec2 q=vec2(abs(p.x+.03*w),p.y),a=vec2(.43,.26),e=vec2(-.40,-.92),v=q-a;float t=clamp(dot(v,e)/dot(e,e),0.,1.);
    d=length(v-e*t)-mix(.47,.13,pow(t,.8))-.03*w;v=rot(.4)*v;float s=(1.+d/.47)*2.75-atan(v.x,-v.y)/6.2832*smoothstep(1.,.2,t)+.08*w;
    float l=.5+.5*cos(6.2832*s);h=.20*puff(d,.10)+.055*l*smoothstep(0.,-.05,d)+.014*fbm(p*20.+sd);m=1.-l;
  }else if(is(4.)){ // cuernito: a crescent of wraps
    vec2 q=p-vec2(0.,-.36);float r=length(q),a=atan(q.x,q.y),t=min(1.,abs(a)/1.72);float th=mix(.075,.375,pow(1.-t*t,.80));
    float R=.60;d=length(vec2(max(0.,abs(a)-1.72)*R,r-R))-th-.02*w;
    float u=abs(a)*2.15-.42*(r-R)+.10*w;float f=fract(u+.5);float b=sqrt(max(0.,1.-pow(2.*f-1.,2.)));
    h=.40*puff(d,th)*mix(.84,1.,b)+.035*b+.006*fbm(p*18.);m=smoothstep(.22,.02,min(f,1.-f));
  }else if(is(5.)){ // puerquito: a blunt cookie cutter
    p*=.95;p.y+=.02;float b=ell(p-vec2(.06,.05),vec2(.63,.37)),hd=ell(p-vec2(-.60,.09),vec2(.27,.25)),sn=box(p-vec2(-.87,.02),vec2(.09,.10),.05);
    float ear=box(rot(.6)*(p-vec2(-.52,.37)),vec2(.085,.13),.06),l1=box(p-vec2(-.32,-.32),vec2(.155,.20),.07),l2=box(p-vec2(.42,-.32),vec2(.165,.20),.07);
    float tl=box(rot(-.7)*(p-vec2(.72,.23)),vec2(.11,.05),.045);
    d=smin(b,hd,.12);d=smin(d,sn,.06);d=smin(d,ear,.07);d=smin(d,l1,.09);d=smin(d,l2,.09);d=smin(d,tl,.06)-.018*w;
    h=.18*puff(d,.15)+.022*fbm(p*6.+sd*3.)+.012*fbm(p*22.);m=smoothstep(-.15,0.,d);
  }else if(is(6.)){ // ojo de buey: a pastry ring round yellow cake
    d=length(p)-.90-.04*w;float r=length(p)+.03*w,g=smoothstep(.60,.65,r);
    h=mix(.22+.18*puff(r-.58,.5),.34*puff(d,.27)+.028*sin(atan(p.y,p.x)*15.+r*11.),g)+.016*fbm(p*16.+sd)*(1.-g);m=1.-smoothstep(.57,.61,r);
  }else if(is(7.)||is(12.)){ // bolillo: a crust torn open along the top
    d=roll(p)-.02*w;h=.42*puff(d,.46);vec2 s=split(p);float in1=smoothstep(.02,-.025,abs(s.x)-s.y);float on=smoothstep(.70,.56,abs(p.x));
    if(is(7.)){m=in1;h+=.014*fbm(p*9.+sd)-.045*in1+.06*in1*fbm(p*vec2(9.,17.)+sd*9.)+.075*on*bump((s.x-s.y-.035)/.045)+.045*on*bump((s.x+s.y+.03)/.04);}
    else{float ch=smoothstep(.04,-.04,abs(s.x)-s.y*1.05-.05-.10*(noise(p*7.+sd*9.)-.5))*on;m=ch;h+=.012*fbm(p*9.+sd)+.055*ch+.06*ch*fbm(p*9.+sd*3.);
      for(float i=0.;i<5.;i++){vec2 c=vec2(-.50+i*.25+.05*sin(i*7.+sd*9.),.10+.075*sin(i*2.6+sd*20.));float a=i*1.9+sd*6.;vec2 v=vec2(cos(a),sin(a))*.065;
        float g=smoothstep(.055,.025,seg(p,c-v,c+v));m=mix(m,2.,g);h+=.035*g;}}
  }else if(is(8.)){ // telera: a soft slab with two grooves
    d=mix(box(p,vec2(.92,.64),.50),ell(p,vec2(.95,.70)),.45)-.025*w;float y=abs(p.y+.02*sin(p.x*3.+sd*6.))-.225;float g=bump(y/.050)*smoothstep(0.,-.12,d);
    h=.36*puff(d,.42)-.115*g-.03*bump(y/.12)+.008*fbm(p*12.);m=g;
  }else if(is(9.)){ // empanada: folded, and closed with a fork
    vec2 q=p-vec2(0.,-.40);float r=length(q*vec2(.96,1.08));d=smin(r-.93,.0-q.y,-.06)-.012*w;float cr=smoothstep(.72,.765,r),a=atan(q.y,q.x);
    h=.42*puff(max(r-.76,-q.y-.02),.52)*(1.-cr)+cr*(.10+.032*sin(a*44.));h*=smoothstep(.06,-.05,-q.y);
    for(float i=-1.;i<=1.;i++){vec2 v=rot(i*.42)*(q-vec2(i*.25,.42));m=max(m,smoothstep(.030,.006,abs(v.x))*smoothstep(.13,.09,abs(v.y)));}
    h+=.010*fbm(p*14.+sd)-.06*m;m=max(m,cr*.4*smoothstep(0.,-1.,sin(a*44.)));
  }else if(is(10.)){ // polvoron: a flat disc in three colors
    d=length(p)-.91-.045*w;h=.20*puff(d,.13)+.030*fbm(p*5.+sd*7.)+.016*fbm(p*24.);float b=p.x+.07*sin(p.y*3.+sd*6.)+.05*w;
    m=smoothstep(-.32,-.28,b)+smoothstep(.28,.32,b);
    float k1=abs(p.y-.42*p.x-.30-.16*(noise(vec2(p.x*5.,sd*30.))-.5)),k2=abs(p.y+.50*p.x+.34-.16*(noise(vec2(p.x*6.,sd*50.))-.5));
    h-=.10*smoothstep(.024,.0,k1)*smoothstep(-.10,.45,p.x)+.10*smoothstep(.024,.0,k2)*smoothstep(.15,-.35,p.x);
  }else if(is(11.)){ // mantecada: a cupcake in a fluted paper
    float r=length(p)+.012*w,a=atan(p.y,p.x),fl=cos(a*26.);d=r-.92-.018*fl;float c=smoothstep(.735,.715,r+.03*w);
    h=mix(.40*smoothstep(.95,.70,r)+.034*fl*smoothstep(.70,.80,r),.42+.30*puff(r-.74,.74),c);m=c;
    float k=abs(p.y-.10*sin(p.x*5.+sd*9.)-.10*(noise(p*6.+sd*20.)-.5));h+=c*(.016*fbm(p*13.+sd)-.045*smoothstep(.05,.0,k)*smoothstep(.40,.15,abs(p.x)));
  }else if(is(13.)){ // a slice of tres leches: cream on top, the cut side toward you
    d=box(p-vec2(0.,-.02),vec2(.80,.78),.07)-.008*w;float e=-.36+.022*sin(p.x*7.+sd*9.)+.02*w;float top=smoothstep(e-.012,e+.012,p.y);
    h=.34*puff(d,.09)+top*(.10+.014*sin(p.y*10.+1.6*sin(p.x*2.6+sd*6.)))-(1.-top)*(e-p.y)*.55+(1.-top)*.022*fbm(p*18.+sd);m=top;
  }else if(is(14.)){ // a slice of flan: caramel on top, the side toward you
    vec2 q=p-vec2(-.86,.12);float t=wedge(q);d=wedge(q+vec2(0.,clamp(-q.x*.509-q.y,0.,.30)));
    float top=smoothstep(.012,-.012,t);h=.10*puff(d,.07)+top*(.16+.05*puff(t,.12))-(1.-top)*.5*max(0.,t);m=top;
  }else{ // a clay cup
    float r=length(p-vec2(-.10,.10));float hn=abs(length((p-vec2(.70,.02))*vec2(1.,1.15))-.19)-.065,bd=length(p-vec2(-.10,-.10))-.66;
    d=min(min(r-.76,bd),max(hn,-(r-.70)));float in1=smoothstep(.635,.615,r);
    h=mix(mix(.34+.10*sqrt(max(0.,1.-pow((r-.695)/.075,2.))),.30*puff(min(bd,hn),.14),smoothstep(.74,.80,r)),.20+.012*fbm(p*7.+sd*5.),in1);m=in1;
  }
  return h;
}
float lean(){return uKind<2.5?(sd-.5)*.9:uKind>12.5?(sd-.5)*.16:(sd-.5)*.30;}
vec4 piece(vec2 p,float px){
  float an=lean();p=rot(an)*p*(1.+.07*(hash(vec2(sd,9.))-.5));
  float d,m,x,e=.012,h=hat(p,d,m),hx=hat(p+vec2(e,0.),x,x),hy=hat(p+vec2(0.,e),x,x);
  vec2 g=vec2(h-hx,h-hy)/e*.75;vec3 N=normalize(vec3(g*rot(an),1.)),L=normalize(vec3(-.5,.62,.72));float df=max(0.,dot(N,L));
  float n1=fbm(p*3.+sd*20.),n2=fbm(p*17.+sd*3.),tone=hash(vec2(sd,4.));
  float bake=clamp(.30+.50*smoothstep(.45,.0,-d)+.45*(n1-.5)+.22*(tone-.5),0.,1.);
  vec3 lt=vec3(.95,.75,.45),md=vec3(.85,.56,.27),dk=vec3(.62,.34,.14),c=mix(mix(lt,md,smoothstep(0.,.55,bake)),dk,smoothstep(.55,1.,bake));float gl=.1,sh=24.;
  if(uKind<2.5){vec3 t=is(0.)?vec3(1.,.955,.875):is(1.)?vec3(.43,.235,.145):vec3(.93,.45,.55);c=mix(mix(vec3(.90,.64,.33),vec3(.70,.41,.17),bake),t*(.93+.12*n2),m);gl=mix(.05,.02,m);sh=12.;}
  else if(is(3.)){c=mix(vec3(.98,.83,.55),vec3(.64,.34,.12),clamp(m*.85+.45*smoothstep(.10,.0,-d)-.08+.40*(n1-.5),0.,1.));c+=.10*step(.76,noise(p*34.+sd*7.));gl=.09;sh=20.;}
  else if(is(4.)){c=mix(mix(vec3(.93,.64,.30),vec3(.70,.38,.14),clamp(bake*.95,0.,1.)),vec3(.50,.25,.09),m*.38);gl=.13;sh=14.;}
  else if(is(5.)){c=mix(vec3(.76,.46,.25),vec3(.50,.27,.12),m*.9)*(.88+.24*n2);gl=.035;sh=9.;}
  else if(is(6.)){c=mix(c,vec3(.95,.72,.28)*(.84+.30*n2)*(1.-.16*smoothstep(.35,.0,length(p))),m);gl=mix(.17,.03,m);}
  else if(is(7.)||is(12.)){vec3 cr=mix(vec3(.93,.72,.44),vec3(.68,.40,.17),clamp(bake*.85+.05,0.,1.));cr=mix(cr,vec3(.97,.88,.72),.34*smoothstep(.45,.70,n2)*smoothstep(-.03,-.2,d));
    c=is(7.)?mix(cr,vec3(.99,.93,.79)*(.90+.16*n2),m*.94):mix(cr,mix(vec3(.97,.72,.27),vec3(.66,.32,.09),smoothstep(.42,.66,n1*.6+n2*.5)),min(m,1.));
    if(m>1.02)c=mix(c,vec3(.36,.47,.13),smoothstep(1.,1.7,m));gl=is(7.)?.015:.07*min(m,1.);sh=14.;}
  else if(is(8.)){c=mix(vec3(.95,.80,.56),vec3(.80,.55,.28),bake)*mix(1.,.93,m);c=mix(c,vec3(.99,.94,.84),.38*smoothstep(.38,.62,n2)*smoothstep(-.06,-.3,d));gl=.02;}
  else if(is(9.)){c=mix(vec3(.94,.68,.35),vec3(.72,.42,.17),bake);c=mix(c,vec3(.45,.20,.06),m*.75);c+=.07*step(.78,noise(p*30.+sd*5.));gl=.09;sh=16.;}
  else if(is(10.)){vec3 a=vec3(.93,.52,.60),b=vec3(.99,.92,.77),k=vec3(.58,.36,.24);c=(m<1.?mix(a,b,m):mix(b,k,m-1.))*(.84+.30*n2)*mix(.86,1.,smoothstep(0.,.2,-d));gl=0.;}
  else if(is(11.)){c=mix(vec3(.74,.10,.13)*(.92+.16*n1),mix(vec3(.96,.74,.40),vec3(.78,.47,.19),clamp(.75-length(p)*.9+(n1-.5)*.9,0.,1.)),m);gl=.03;}
  else if(is(13.)){float y=(p.y+.80)/.44;vec3 s=mix(vec3(1.,.86,.60)*(.92+.24*n2),vec3(1.,.98,.94),smoothstep(.075,.05,abs(y-.52)))*1.32;s*=mix(.84,1.,smoothstep(0.,.45,y));
    vec3 t=mix(vec3(1.05,1.01,.95),vec3(.66,.37,.19),.55*smoothstep(.40,.72,fbm(p*19.+sd*9.))*smoothstep(.60,.10,length((p-vec2(.04,.20))*vec2(.8,1.1))));c=mix(s,t,m);gl=.03;}
  else if(is(14.)){c=mix(vec3(1.62,1.34,.84)*(.95+.08*n2),mix(vec3(.80,.40,.10),vec3(.45,.17,.04),clamp(.35+.7*smoothstep(.22,.0,-d)+.6*(n1-.5),0.,1.)),m);gl=mix(.10,.38,m);sh=40.;}
  else{vec2 v=p-vec2(-.10,.10);float r=length(v),y=atan(v.y,v.x);float foam=smoothstep(.47,.60,r+.12*(n1-.5));
    vec3 q=is(15.)?mix(vec3(.20,.095,.05),vec3(.50,.27,.14),foam):mix(vec3(.56,.33,.22),vec3(.86,.66,.51),max(foam,.8*smoothstep(.55,.95,.5+.5*sin(r*17.+y*1.+sd*9.+3.*n1))*smoothstep(.05,.2,r)));
    q+=vec3(.30,.26,.22)*bump((r-.40)/.045)*smoothstep(.55,.15,abs(y-2.3));
    c=mix(vec3(.74,.37,.21)*(.90+.18*n2),q,m);gl=mix(.20,.0,m);sh=26.;}
  c=pow(c,vec3(1.05))*(.56+.62*df)*mix(.70,1.,smoothstep(0.,.22,-d))+vec3(1.,.93,.80)*gl*pow(max(0.,dot(N,normalize(L+vec3(0.,0.,1.)))),sh);
  float al=smoothstep(px,-px,d);return vec4(c*al,al);
}
void main(){
  vec2 q=vec2(uv.x*6.,uv.y);float f=floor(q.x);vec2 p=(vec2(fract(q.x),q.y)-.5)*2.26;p.y=-p.y;
  sd=hash(vec2(f*3.1+.7,uKind+3.7));vec4 t=piece(p,2.26/uSize.y/uDpr);
  float s=0.;if(t.a<1.){float d,m;hat(rot(lean())*(p-vec2(.03,-.08)),d,m);s=.34*smoothstep(.16,-.10,d);}
  o=vec4(t.rgb+vec3(.216,.098,.06)*s*(1.-t.a),t.a+s*(1.-t.a));
}`;

  function light(done) {
    const doc = root.document;
    if (!root.CoreKit || !root.CoreKit.gl) return;
    const cell = (root.devicePixelRatio || 1) > 1.4 ? 144 : 112;
    const strip = doc.createElement("canvas");
    strip.style.cssText = "position:fixed;left:-9999px;top:0;width:" + FACES * cell + "px;height:" + cell + "px";
    doc.body.append(strip);
    const chip = root.CoreKit.gl(strip, { fragment: BREAD, values: { uKind: 0 }, dpr: 1 });
    if (!chip) { strip.remove(); return; }
    const sheet = doc.createElement("canvas");
    sheet.width = FACES * cell;
    sheet.height = KINDS * cell;
    const pen = sheet.getContext("2d");
    let kind = 0;
    // One kind a frame. The chip draws in its own frame callback, and ours runs right behind it, while the picture is
    // still there. A slow chip gets a rest between kinds, so that a tap never waits for the whole sheet.
    (function next() {
      chip.set({ uKind: kind });
      root.requestAnimationFrame(function () {
        const began = root.performance.now();
        pen.drawImage(strip, 0, kind * cell);
        kind += 1;
        if (kind === KINDS) return finish();
        if (root.performance.now() - began > 60) root.setTimeout(next, 120);
        else next();
      });
    })();
    function finish() {
      chip.destroy();
      strip.remove();
      sheet.toBlob(function (blob) { if (blob) done(root.URL.createObjectURL(blob), sheet); });
    }
  }

  root.Pan = { light: light, KINDS: KINDS, FACES: FACES };
})(window);
