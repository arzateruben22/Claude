import {headwear} from './outfit';
import {wavesOfHair} from './waves';
import {mouth} from './face';
import {groom} from './groom';
import * as T from 'three';
import {Surface,budget,type Level} from './mesh';
import {g,step,irisU,irisV,lidHeight,portrait,tau,sq,type Point} from './sculpt';
import {maps,prepared} from './maps';

function complexion(q:Level){
  const loader=new T.TextureLoader();
  const state=globalThis as typeof globalThis & {__chadMaps?:number};
  state.__chadMaps=(state.__chadMaps||0)+2;
  const ready=()=>{state.__chadMaps=Math.max(0,(state.__chadMaps??1)-1)};
  const load=(index:number)=>{
    const url=maps[index],img=prepared.get(url);
    if(!img)return loader.load(url,ready);
    const tex=new T.Texture(img);tex.needsUpdate=true;ready();return tex;
  };
  const map=load(q==='ultra'?0:2);
  map.colorSpace=T.SRGBColorSpace;
  const bake=load(q==='ultra'?1:3);
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.98,roughnessMap:bake,
    bumpMap:q==='ultra'?bake:null,bumpScale:.000049});
  mat.addEventListener('dispose',()=>{map.dispose();bake.dispose()});
  return mat;
}

function headSurface(s:Surface,q:Level) {
  const n=budget(q,108,64,50,23);
  // Additional angular samples across mouth and nose and contour rows at the
  // vermilion borders, orbital margin and nostrils.
  const rows=[0,2,5,9,14,19,24,28,31,34,36,38,40,42,43.5,44.5,46,48,50,52,55,59,63,65,67,69,71,73,76,79,82,86,91,96,100,104,108,112,116,120,124,128,133,139,147,155,161,166,170,174,178,183,188,193,198,203,208,213,217,220,222.5,224,225.4,225.96];
  // Eight stations beneath the layered crown can share the surrounding
  // spans. Keep every sample along the lids, nose, mouth and hairline.
  const heights=q==='ultra'?rows.filter(y=>![178,183,193,203,208,217,222.5,225.4].includes(y)):rows.filter((_,i)=>i===rows.length-1||i%budget(q,1,2,2,4)===0);
  const theta=(u:number)=>tau*(u-.5)+.54*Math.sin(tau*u);
  const y=(v:number)=>heights[Math.round(v*(heights.length-1))];
  const first=s.patch('skin',n,heights.length-1,(u,v)=>portrait(theta(u),y(v)),0xffffff,false,true,(u,v)=>[theta(u)/tau+.5,y(v)/226]);
  // Seal both circular rims with their own UV island. Mixing the longitudes
  // with the fittings' white pixel interpolates across the entire face.
  const seal=(base:number,center:Point,color:number,flip:boolean)=>{
    const rim=s.p.length/3;
    for(let i=base;i<=base+n;i++){
      s.point([s.p[3*i]*1000,s.p[3*i+1]*1000,s.p[3*i+2]*1000],color);
    }
    s.cap(rim,n,center,color,flip);
  };
  seal(first,[0,1.56,68],0x89513c,true);
  seal(first+(n+1)*(heights.length-1),[-3.2,238.4,-7],0x131417,false);
  if(q==='ultra')groom(s,n,heights);
  wavesOfHair(s,q);
}

function ear(s:Surface,sd:number,q:Level) {
  // The inner rim and the perimeter take different paths. Start at the
  // canal, circle the tragus, then turn up into the fork of the antihelix,
  // around the bowl and down across the notch above the lobe.
  const n=budget(q,32,18,14,6), m=budget(q,18,11,10,4);
  // Inner z, y, relief and outer z, y, relief in mm, before the ear splays.
  const stations=[
    [ 9,-1, 7,  13,-1, 2], [ 9, 4, 6,  15, 7, 5],
    [ 6, 8, 4,  14,16, 6], [ 2,10, 5,   9,23, 7],
    [-2,10, 5,   1,27.6,8],[-6, 8, 6, -9,26, 7],
    [-8, 6, 7, -15,19, 7], [-9, 2, 7, -16,10, 7],
    [-8,-2, 7, -15, 0, 6], [-7,-6, 7, -12,-10,5],
    [-4,-9, 6,  -8,-17,4], [-1,-10,7,  -4.5,-23,3],
    [ 2,-9, 6,   2,-25.1,2.2], [ 5,-10,4,   8,-22.6,2.6],
    [ 6,-8, 4,  11,-17,2], [ 8,-5, 6,  13,-9, 2]
  ];
  const columns=Array.from({length:n},(_,i)=>{
    const a=i*16/n,k=Math.floor(a),t=a-k;
    const at=(col:number)=>{
      const A=stations[(k+15)%16][col],B=stations[k%16][col];
      const C=stations[(k+1)%16][col],D=stations[(k+2)%16][col];
      return B+.5*t*((C-A)+t*((2*A-5*B+4*C-D)+t*(3*(B-C)+D-A)));
    };
    const lobe=step(-7,-22,at(4)),roll=step(1,12,at(4)-.86*at(3));
    const lip=at(2),helix=at(5);
    // The contour is denser along the thin inner lip and outer roll.
    // Each band holds the fractional radius, elevation and local shade.
    const bands=[
      [0,2.68,.597],[.29,2.68,.554],[.54,2.85,.445],[.75,3.37,.37],
      [.91,.71*lip+.8,.17],[1,lip+.15,.052],[1.13,.86*lip+.91,.081],
      [1.24,4.32,.24],[1.4,3.57,.39],[1.58,3.51,.51],
      [1.71,helix+.21,.16],[1.83,helix+1.03,.012],[1.95,helix,.022],
      [2,1,.06],[1.88,-2,.14],[1.7,-4,.2],[1.4,-6,.24],[.8,-8,.25],[0,-9,.25]
    ];
    return (v:number)=>{
      const j=Math.min(17,Math.floor(18*v)),f=18*v-j;
      const mix=(i:number)=>bands[j][i]*(1-f)+bands[j+1][i]*f;
      const r=mix(0),inner=Math.min(1,r),outer=Math.max(0,r-1);
      const z=3*(1-inner)+at(0)*(inner-outer)+at(3)*outer;
      const y=-2*(1-inner)+at(1)*(inner-outer)+at(4)*outer;
      const face=step(.76,.68,v),smooth=face*step(.33,.44,v)*(1-roll);
      // The lower and upper branches diverge around the triangular fossa.
      // Keep the intervening valley visible as the head turns.
      const branch=g(y-10.29-.43*z+.17*sd,2.33)*g(z,8.9)*face;
      const fork=g(z+8.25-.29*(y-8),2.34)*g(y-13.11,7.36)*face;
      const hollow=g(z+.56,5.29)*g(y-15.7-.26*z,2.94)*face;
      // The root of the helix splits the concha and tucks behind
      // the tragus. A separate rise under the canal turns into the lobe.
      const root=g(y-1.56-.37*z,2.07)*g(z-4.43,6.19)*face;
      const canal=g(y+2.8,3.58)*g(z-3.41,4.31)*face;
      const tragus=g(z-8.13,2.54)*g(y+2.13,3.37)*face;
      const lower=g(z+.21,2.84)*g(y+8.79,2.92)*face;
      const notch=g(y+6.31,2.86)*g(z-5.33,2.96)*face;
      const attach=step(6,14,z)*step(12,1,y)+step(-15,-26,y)*.38;
      const join=step(1.1,1.9,r)*step(.81,.68,v);
      const heel=step(-17,-26,y)*step(1.5,1.99,r);
      const x=mix(1)*(1-smooth)+(6.83-2.49*lobe-3.16*sq(r-1.34))*smooth
        +3.91*fork+2.74*branch-1.46*hollow+3.49*root+2.92*tragus+1.07*lower
        -1.21*notch+.053*canal-4.4*attach*join-1.47*heel;
      const shadow=mix(2)*(1-smooth)+.071*smooth-.234*fork-.183*branch+.32*hollow
        -.219*root-.071*tragus-.046*lower+.224*notch+.138*canal+.035*attach;
      const flush=face*(.53*g(y+6,14)+.48*g(r-1.84,.17));
      // Leave enough tissue between the canal floor and the skull.
      const floor=face*step(2.97,6.9,z)*g(y+5,4.51);
      return {x:73.37+x+floor,y:91+.974*y+sd*.49,z:-4.85+1.06*z-.146*y,shadow,flush};
    };
  });
  const section=(u:number,v:number)=>columns[Math.round(u*n)%n](v);
  s.patch('pinna',n,m,(u,v)=>{
    const {x,y,z}=section(u,v);
    return [sd*x,y,z];
  },(u,v)=>{
    const {shadow,flush}=section(u,v),d=Math.min(.93,Math.max(-.14,shadow));
    return (Math.round(220-153*d+4*flush)<<16)+(Math.round(146-127*d-7*flush)<<8)+Math.round(111-98*d-6*flush);
  },sd<0);
}
function features(s:Surface,sd:number,q:Level) {
  const hi=q==='ultra';
  if(q!=='far'){
    const n=hi?32:12;
    // A curved exposed sclera bounded by the actual upper and lower lid margins.
    const socket=(u:number,v:number):Point=>{
      const t=2*u-1,x=sd*(30.65+14.99*t);
      const y=lidHeight(t,v);
      const a=Math.asin(x/73);
      const lower=portrait(a,lidHeight(t,0))[2],upper=portrait(a,lidHeight(t,1))[2];
      const z=lower+(upper-lower)*v+.21+(1-t*t)*(.19+1.29*4*v*(1-v)+.51*v);
      return [x,y,z];
    };
    const start=s.patch('eye',n,hi?12:6,socket,(u,v)=>{
      const value=Math.round(84+128*(1-sq(2*u-1))*step(1,.64,v));
      return (value<<16)+(value<<8)+value;
    },sd<0,false,(u,v)=>[irisU(sd*((2*u-1)*14.99+.62)),irisV(lidHeight(2*u-1,v)-110.62)]);
    // Both lid rims share their corner points. Join the sclera behind
    // them in the orbit, using the moving edge vertices directly.
    const back=s.point([sd*31,110,59],0x75493a);
    s.mark('socket',back);
    const end=start+(hi?12:6)*(n+1);
    for(let i=0;i<n;i++){
      if(sd>0)s.i.push(back,start+i+1,start+i,back,end+i,end+i+1);
      else s.i.push(back,start+i,start+i+1,back,end+i+1,end+i);
    }
    if(hi)for(const top of [0,1]){
      // Rounded lash margin, lid plane and fold. The hidden return sits
      // behind the cheek, so the whole lid can travel across the globe.
      const rim=top?[
        [-.38,-1.7,0x66322b],[-.41,.04,0x231319],[-.28,.61,0x29151a],[.96,1.46,0x211318],
        [1.56,1.27,0x59291f],[2.54,.85,0x965740],[3.32,.61,0x683525],[4.2,-1.94,0x99503e]
      ]:[
        [-.12,-1.6,0x83463c],[-.12,.02,0x9f5c48],[.02,.31,0xb36b59],[.64,.51,0xc77d62],
        [1.36,.63,0xd69370],[2.42,.31,0xd28c67],[3,.12,0xc17b5f],[3.94,-1.96,0xc07961]
      ];
      const rev=(sd>0)===!!top;
      const center=(v:number)=>socket(v,top);
      const first=s.patch('lid',8,16,(u,v)=>{
        const [h,depth]=rim[Math.round(u*8)%8],p=center(v);
        const taper=.08+.92*Math.pow(Math.sin(v*Math.PI),.8);
        return [p[0],p[1]+(top?1:-1)*h*taper,p[2]+depth*taper];
      },u=>rim[Math.round(u*8)%8][2],rev);
      s.cap(first,8,center(0),0x884638,!rev);
      s.cap(first+16*9,8,center(1),0x884638,rev);
    }
  }
}

function glasses(s:Surface,lens:Surface,q:Level) {
  // Keep the lens, its rear cap and the bevel concentric.
  const cx=35.7,cy=100.27;
  const black=0x0a0a10, n=budget(q,32,18,14,8),sides=budget(q,8,6,5,4);
  const exp=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.433);
  for(const d of [-1,1]){
    const shape=(u:number,dr:number,depth:number):Point=>{
      const a=u*tau,x=exp(Math.cos(a)),y=exp(Math.sin(a));
      const t=cx+(24.82+dr)*x+3.64*x*y;
      return [d*t,cy+(13.44+dr*(.86+.11*y))*y+.84*x,99.1+depth-.00265*sq(t)-2.4*sq(y)+1.35*y];
    };
    const sections=q==='ultra'?[[0,-2.7],[0,1.85],[1.29,4.15],[4.64,4.15],[5.87,2.85],[5.87,-3.55],[4.91,-4.4],[.55,-4.4],[0,-2.7]]:[[0,-3],[0,3],[5.87,3],[5.87,-3],[0,-3]];
    s.patch('frame',n,sections.length-1,(u,v)=>{
      const [a,b]=sections[Math.round(v*(sections.length-1))];return shape(u,a,b);
    },black,d>0);
    const center:Point=[cx*d,cy,96.3];
    const bands=q==='ultra'?5:2;
    const p=lens.patch('glass',n,bands,(u,v)=>{
      const [x,y]=shape(u,.65,.55);
      return [center[0]+v*(x-center[0]),cy+v*(y-cy),99.1+.55-.00265*sq(center[0]+v*(x-center[0]))+1.35*(y-cy)/15*v-2.4*sq((y-cy)/15*v)];
    },0x1e2430,d>0);
    lens.cap(p+bands*(n+1),n,[cx*d,cy,92.7],0x101419,d>0);
    const arm:Point[]=[[65*d,111,87],[70*d,111,83],[73*d,111.5,70],[76*d,113,36],[78*d,115,7],[78*d,113,-14],[77*d,106,-32]];
    if(q==='far')s.cord('arm',arm.slice(0,5),3,6,black,sides);
    else{
      // Wide carved acetate near the hinge, tapering behind the ear.
      const base=s.patch('arm',sides,arm.length-1,(u,v)=>{
        const [x,y,z]=arm[Math.round(v*(arm.length-1))];
        return [x+3.14*exp(Math.cos(u*tau)),y+(8.9-5.6*v)*exp(Math.sin(u*tau)),z];
      },black,true);
      s.cap(base,sides,arm[0],black);s.cap(base+(arm.length-1)*(sides+1),sides,arm[arm.length-1],black,true);
      s.cord('hinge',[[62.1*d,109.8,93.3],[66.5*d,109.8,91.75]],.81,1.36,0xc19a61,sides);
      s.cord('hinge',[[75.8*d,111.5,69],[76.8*d,112,58]],.94,1.24,0xb9976f,sides);
      s.oval('nose pad',[d*9.5,104,92.1],[2.1,5.6,4.8],0x19191e,sides,4);
    }
  }
  s.cord('bridge',[[-11,110.3,98.6],[-5,108.7,98.9],[5,108.7,98.9],[11,110.3,98.6]],3.86,5.73,black,sides);
}
export function chadHead(q:Level,top?:string) {
  const skin=new Surface(),rim=new Surface(),lens=new Surface(),group=new T.Group();
  group.name='Chad';
  headSurface(skin,q);
  headwear(skin,q,top);
  mouth(skin,q);
  // The stroke texture and eye occupy their own UV islands. Remap
  // only the back of the head, after the last anatomical projection.
  // The pixel bounds here match pack() in tools/chad/bake.py.
  const head=skin.ranges.find(r=>r.part==='skin')!;
  for(let i=head.start;i<head.end;i++){
    const u=skin.uv[2*i];
    if(u<562/2048)skin.uv[2*i]=216/2048+u*(346/562);
    else if(u>1486/2048)skin.uv[2*i]=1486/2048+(u-1486/2048)*(328/562);
  }
  for(const d of [-1,1]){
    const start=skin.p.length;
    ear(skin,d,q);
    // Splay the entire auricle together, including the concha and tragus.
    const a=.367,cs=Math.cos(a),sn=Math.sin(a);
    for(let k=start;k<skin.p.length;k+=3){
      const x=d*skin.p[k]-.075,z=skin.p[k+2]+.003;
      skin.p[k]=d*(.074+x*cs-z*sn);
      skin.p[k+2]=.001+x*sn+z*cs;
    }
    features(skin,d,q);
  }
  const far=q!=='ultra';
  glasses(far?skin:rim,q==='ultra'?lens:far?skin:rim,q);
  group.add(skin.finish('Portrait',complexion(q)));
  if(!far)group.add(rim.finish('Acetate',new T.MeshStandardMaterial({vertexColors:true,roughness:.26,metalness:.18})));
  if(q==='ultra')group.add(lens.finish('Lenses',new T.MeshStandardMaterial({vertexColors:true,roughness:.30,metalness:.18,transparent:true,opacity:.966})));
  return group;
}
