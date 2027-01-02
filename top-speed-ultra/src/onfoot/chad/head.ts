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
  seal(first,[0,1.5,63],0xa56951,true);
  seal(first+(n+1)*(heights.length-1),[-3.2,238.4,-7],0x131417,false);
  if(q==='ultra')groom(s,n,heights);
  wavesOfHair(s,q);
}

function ear(s:Surface,sd:number,q:Level) {
  // One continuous auricle, sampled from the centre of the concha over
  // the rim to the skull. Both the relief and the tint use the same folds.
  const n=budget(q,32,18,14,6), m=budget(q,18,11,10,4);
  const section=(u:number,v:number)=>{
    const a=tau*u,b=v*Math.PI,r=Math.sin(b),out=Math.cos(b);
    const y=27.5*Math.sin(a)*r,z=(14.6+.063*y)*Math.cos(a)*r;
    const bowl=g(y-1,10.5)*g(z-1.7,7.2),canal=g(y+1,4.6)*g(z-3,3.3);
    const ridge=g(r-.84,.098)*step(-17,-4,y);
    const fold=g(z+5.4-.016*y*y,2.7)*g(y-5,12);
    const lip=g(z-8.2,3.4)*g(y+1,5.1);
    const relief=step(.01,.36,out)*(3.27*ridge+2.74*fold+3.31*lip-4.84*bowl-2.06*canal);
    const shadow=step(0,.41,out)*(.34*bowl+.33*canal+.27*g(r-.67,.13)*step(-9,8,y)-.09*ridge-.19*fold-.13*lip);
    return {x:73.5+9.6*out+.05*y+relief,y:91+y,z:-3+z-.205*y,shadow};
  };
  s.patch('pinna',n,m,(u,v)=>{
    const {x,y,z}=section(u,v);
    return [sd*x,y,z];
  },(u,v)=>{
    const d=section(u,v).shadow;
    return (Math.round(216-146*d)<<16)+(Math.round(142-155*d)<<8)+Math.round(108-118*d);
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
      const z=lower+(upper-lower)*v+.54+(1-t*t)*(.31+.88*4*v*(1-v));
      return [x,y,z];
    };
    const start=s.patch('eye',n,hi?12:6,socket,(u,v)=>{
      const value=Math.round(84+128*(1-sq(2*u-1))*step(1,.64,v));
      return (value<<16)+(value<<8)+value;
    },sd<0,false,(u,v)=>[irisU(sd*((2*u-1)*14.99+.62)),irisV(lidHeight(2*u-1,v)-110.8)]);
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
        [-.38,-1.7,0x66322b],[-.4,.04,0x2b1616],[-.24,.84,0x211012],[.77,1.09,0x261615],
        [1.47,1.21,0x613429],[2.43,1.14,0x955340],[3.43,.81,0x7b4836],[4.2,-1.94,0x99503e]
      ]:[
        [-.12,-1.6,0x83463c],[-.12,.02,0x965040],[.02,.46,0xad6353],[.52,.71,0xc68068],
        [1.24,.89,0xd28b69],[2.12,.61,0xd78e72],[3,.12,0xcf8564],[3.94,-1.96,0xc07961]
      ];
      const rev=(sd>0)===!!top;
      const center=(v:number)=>socket(v,top);
      const first=s.patch('lid',8,16,(u,v)=>{
        const [h,depth]=rim[Math.round(u*8)%8],p=center(v);
        const taper=.08+.92*Math.pow(Math.sin(v*Math.PI),.58);
        return [p[0],p[1]+(top?1:-1)*h*taper,p[2]+depth*taper];
      },u=>rim[Math.round(u*8)%8][2],rev);
      s.cap(first,8,center(0),0x884638,!rev);
      s.cap(first+16*9,8,center(1),0x884638,rev);
    }
  }
}

function glasses(s:Surface,lens:Surface,q:Level) {
  const black=0x0a0a10, n=budget(q,32,18,14,8),sides=budget(q,8,6,5,4);
  const exp=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.433);
  for(const d of [-1,1]){
    const shape=(u:number,dr:number,depth:number):Point=>{
      const a=u*tau,x=exp(Math.cos(a)),y=exp(Math.sin(a));
      const t=35.7+(25.21+dr)*x+4.16*x*y;
      return [d*t,102.1+(13.8+dr*(.86+.11*y))*y+1.42*x,99.1+depth-.00265*sq(t)-2.4*sq(y)+1.35*y];
    };
    const sections=q==='ultra'?[[0,-2.7],[0,1.85],[1.29,4.15],[4.64,4.15],[5.87,2.85],[5.87,-3.55],[4.91,-4.4],[.55,-4.4],[0,-2.7]]:[[0,-3],[0,3],[5.87,3],[5.87,-3],[0,-3]];
    s.patch('frame',n,sections.length-1,(u,v)=>{
      const [a,b]=sections[Math.round(v*(sections.length-1))];return shape(u,a,b);
    },black,d>0);
    const center:Point=[35.7*d,102.1,96.3];
    const bands=q==='ultra'?5:2;
    const p=lens.patch('glass',n,bands,(u,v)=>{
      const [x,y]=shape(u,.65,.55);
      return [center[0]+v*(x-center[0]),102.1+v*(y-102.1),99.1+.55-.00265*sq(center[0]+v*(x-center[0]))+1.35*(y-102.1)/15*v-2.4*sq((y-102.1)/15*v)];
    },0x1e2430,d>0);
    lens.cap(p+bands*(n+1),n,[35.7*d,102.1,92.7],0x101419,d>0);
    const arm:Point[]=[[65*d,111,87],[70*d,111,83],[73*d,111.5,70],[76*d,113,36],[78*d,115,7],[78*d,113,-14],[77*d,106,-32]];
    if(q==='far')s.cord('arm',arm.slice(0,5),3,6,black,sides);
    else{
      // Wide carved acetate near the hinge, tapering behind the ear.
      const base=s.patch('arm',sides,arm.length-1,(u,v)=>{
        const [x,y,z]=arm[Math.round(v*(arm.length-1))];
        return [x+3.14*exp(Math.cos(u*tau)),y+(8.9-5.6*v)*exp(Math.sin(u*tau)),z];
      },black,true);
      s.cap(base,sides,arm[0],black);s.cap(base+(arm.length-1)*(sides+1),sides,arm[arm.length-1],black,true);
      s.cord('hinge',[[62.1*d,111,93.3],[66.5*d,111,91.75]],.81,1.36,0xc19a61,sides);
      s.cord('hinge',[[75.8*d,111.5,69],[76.8*d,112,58]],.94,1.24,0xb9976f,sides);
      s.oval('nose pad',[d*9.5,104,92.1],[2.1,5.6,4.8],0x19191e,sides,4);
    }
  }
  s.cord('bridge',[[-11,112,98.6],[-5,110.5,98.9],[5,110.5,98.9],[11,112,98.6]],3.86,5.73,black,sides);
}
export function chadHead(q:Level,top?:string) {
  const skin=new Surface(),rim=new Surface(),lens=new Surface(),group=new T.Group();
  group.name='Chad';
  headSurface(skin,q);
  headwear(skin,q,top);
  mouth(skin,q);
  // Keep rear skin UVs above the two swatches at the foot of the map.
  // Do this after grooming and splitting the mouth on the master grid.
  const head=skin.ranges.find(r=>r.part==='skin')!;
  for(let i=head.start;i<head.end;i++){
    const u=skin.uv[2*i];
    skin.uv[2*i+1]=Math.max(skin.uv[2*i+1],.116*step(.22,.158,u));
  }
  for(const d of [-1,1]){
    const start=skin.p.length;
    ear(skin,d,q);
    // Splay the entire auricle together, including the concha and tragus.
    const a=.44,cs=Math.cos(a),sn=Math.sin(a);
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
