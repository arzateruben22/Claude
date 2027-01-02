import {headwear} from './outfit';
import {wavesOfHair} from './waves';
import {mouth} from './face';
import {groom} from './groom';
import * as T from 'three';
import {Surface,budget,type Level} from './mesh';
import {lidHeight,portrait,tau,sq,type Point} from './sculpt';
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
  // Four stations beneath the layered crown can share the surrounding
  // spans. Keep every sample along the lids, nose, mouth and hairline.
  const heights=q==='ultra'?rows.filter(y=>y!==183&&y!==193&&y!==208&&y!==222.5):rows.filter((_,i)=>i===rows.length-1||i%budget(q,1,2,2,4)===0);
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
  const n=budget(q,24,12,10,6);
  s.oval('pinna',[sd*75,91,-3],[11,28,15],0xd99172,n,Math.floor(n*.65),-.19);
  if(q==='far')return;
  // Concha, helix, antihelix, tragus.
  s.oval('concha',[sd*82.25,92,-1],[3.5,15.4,8.6],0xa4513b,n,Math.floor(n/2),-.25);
  const helix:Point[]=[];
  for(let i=0;i<=n;i++){
    const t=tau*(.78*i/n-.075),h=22*Math.sin(t);
    helix.push([sd*(80+1.97*Math.sin(t)+2.5*Math.cos(t)),92+h,-3+(11.9+3.6*Math.sin(t))*Math.cos(t)-.2*h]);
  }
  s.cord('helix',helix,2.2,2.36,0xd98f6e,budget(q,8,5,4,3));
  s.cord('fold',[[sd*80,78,-5],[sd*83,86,-9],[sd*84,95,-9],[sd*84,103,-3],[sd*83,105,3]],2,2,0xd78c69,6);
  if(q==='ultra'){
    s.oval('canal',[sd*85,91,2],[1.35,4.8,4.1],0x672e21,9,6);
    s.cord('crus',[[sd*85,94,3],[sd*85.5,95,-4],[sd*85.5,100,-6],[sd*83,109,-7]],1.15,1.95,0xd38968,7);
  }
  s.oval('tragus' ,[sd*83,89,7],[3.3,5,3.6],0xcb7d58,8,5);
  s.oval('lobe',[sd*75,71,1],[6,7.4,7],0xdb8b68,8,5);
}
function features(s:Surface,sd:number,q:Level) {
  const hi=q==='ultra';
  if(q!=='far'){
    // The nostril is recessed into the facial surface above the philtrum.
    const n=hi?24:12;
    // A curved exposed sclera bounded by the actual upper and lower lid margins.
    const socket=(u:number,v:number):Point=>{
      const t=2*u-1,x=sd*(30.65+14.99*t);
      const y=lidHeight(t,v);
      const z=portrait(Math.asin(x/73),y)[2]+.44+2.64*(1-t*t)*Math.sin(Math.PI*v);
      return [x,y,z];
    };
    const start=s.patch('eye',n,hi?10:6,socket,(u,v)=>{
      const r=Math.hypot((u-.5)*28,(v-.5)*10.6);
      return r<2.55?0x16110b:r<5.85?0x365571:0xd5c0ad;
    },sd<0,false);
    // Both lid rims share their corner points. Join the sclera behind
    // them in the orbit, using the moving edge vertices directly.
    const back=s.point([sd*31,110,59],0x75493a);
    s.mark('socket',back);
    const end=start+(hi?10:6)*(n+1);
    for(let i=0;i<n;i++){
      if(sd>0)s.i.push(back,start+i+1,start+i,back,end+i,end+i+1);
      else s.i.push(back,start+i,start+i+1,back,end+i+1,end+i);
    }
    if(hi)for(const top of [0,1]){
      const edge:Point[]=[];
      for(let i=0;i<=12;i++)edge.push(socket(i/12,top));
      s.cord('lid',edge,top?1.2:.46,top?1.05:.49,top?0x1d0f12:0x894e3e,5);
    }
  }
}

function glasses(s:Surface,lens:Surface,q:Level) {
  const black=0x0a0a10, n=budget(q,32,18,14,8),sides=budget(q,8,6,5,4);
  const exp=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.38);
  for(const d of [-1,1]){
    const shape=(u:number,dr:number,depth:number):Point=>{
      const a=u*tau,x=exp(Math.cos(a)),y=exp(Math.sin(a));
      const t=35.7+(23+dr)*x+3.1*x*y;
      return [d*t,105.8+(12.85+dr)*y+2.17*x,99.1+depth-.00265*sq(t)-2.4*sq(y)+1.35*y];
    };
    const sections=q==='ultra'?[[0,-2.7],[0,1.85],[1.85,4.15],[6.55,4.15],[7.78,2.85],[7.78,-3.55],[6.84,-4.4],[.55,-4.4],[0,-2.7]]:[[0,-3],[0,3],[7.7,3],[7.7,-3],[0,-3]];
    s.patch('frame',n,sections.length-1,(u,v)=>{
      const [a,b]=sections[Math.round(v*(sections.length-1))];return shape(u,a,b);
    },black,d>0);
    const center:Point=[35.7*d,105.8,96.3];
    const bands=q==='ultra'?5:2;
    const p=lens.patch('glass',n,bands,(u,v)=>{
      const [x,y]=shape(u,.65,.55);
      return [center[0]+v*(x-center[0]),105.8+v*(y-105.8),99.1+.55-.00265*sq(center[0]+v*(x-center[0]))+1.35*(y-105.8)/15*v-2.4*sq((y-105.8)/15*v)];
    },0x1e2430,d>0);
    lens.cap(p+bands*(n+1),n,[35.7*d,105.8,92.7],0x101419,d>0);
    const arm:Point[]=[[65*d,115,87],[70*d,115,83],[73*d,115,70],[76*d,116,36],[78*d,116,7],[78*d,113,-14],[77*d,106,-32]];
    if(q==='far')s.cord('arm',arm.slice(0,5),3,6,black,sides);
    else{
      // Wide carved acetate near the hinge, tapering behind the ear.
      const base=s.patch('arm',sides,arm.length-1,(u,v)=>{
        const [x,y,z]=arm[Math.round(v*(arm.length-1))];
        return [x+3.14*exp(Math.cos(u*tau)),y+(8.9-5.6*v)*exp(Math.sin(u*tau)),z];
      },black,true);
      s.cap(base,sides,arm[0],black);s.cap(base+(arm.length-1)*(sides+1),sides,arm[arm.length-1],black,true);
      s.cord('hinge',[[62.4*d,115,93.1],[67.5*d,115,91.25]],.81,1.36,0xc19a61,sides);
      s.cord('hinge',[[75.8*d,115,69],[76.8*d,115,58]],.94,1.24,0xb9976f,sides);
      s.oval('nose pad',[d*9.5,104,92.1],[2.1,5.6,4.8],0x19191e,sides,4);
    }
  }
  s.cord('bridge',[[-11,116,98.6],[-5,114.8,98.9],[5,114.8,98.9],[11,116,98.6]],4.1,6.4,black,sides);
}
export function chadHead(q:Level,top?:string) {
  const skin=new Surface(),rim=new Surface(),lens=new Surface(),group=new T.Group();
  group.name='Chad';
  headSurface(skin,q);
  headwear(skin,q,top);
  mouth(skin,q);
  for(const d of [-1,1]){
    const start=skin.p.length;
    ear(skin,d,q);
    // Splay the entire auricle together, including the concha and tragus.
    const a=.59,cs=Math.cos(a),sn=Math.sin(a);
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
