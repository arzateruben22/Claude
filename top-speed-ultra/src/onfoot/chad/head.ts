import * as T from 'three';
import {Surface,budget,type Level} from './mesh';
import {portrait,tau,sq,type Point} from './sculpt';
import color from './portrait.webp?inline';
import colorSmall from './portrait-lite.webp?inline';
import surface from './surface.webp?inline';
import surfaceSmall from './surface-lite.webp?inline';

function complexion(q:Level){
  const loader=new T.TextureLoader();
  const state=globalThis as typeof globalThis & {__chadMaps?:number};
  state.__chadMaps=(state.__chadMaps||0)+2;
  const ready=()=>{state.__chadMaps!--};
  const map=loader.load(q==='ultra'?color:colorSmall,ready);
  map.colorSpace=T.SRGBColorSpace;
  const bake=loader.load(q==='ultra'?surface:surfaceSmall,ready);
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.98,roughnessMap:bake,
    bumpMap:q==='ultra'?bake:null,bumpScale:.00012});
  mat.addEventListener('dispose',()=>{map.dispose();bake.dispose()});
  return mat;
}

function headSurface(s:Surface,q:Level) {
  const n=budget(q,108,64,50,28);
  // Additional angular samples across mouth and nose and contour rows at the
  // vermilion borders, orbital margin and nostrils.
  const rows=[0,2,5,9,14,19,24,28,31,34,36,38,40,42,43.5,44.5,46,48,50,52,55,59,63,65,67,69,71,73,76,79,82,86,91,96,100,104,108,112,116,120,124,128,133,139,147,155,161,166,170,174,178,183,188,193,198,203,208,213,217,220,222.5,224,225.4,225.96];
  const heights=q==='ultra'?rows:rows.filter((_,i)=>i===rows.length-1||i%budget(q,1,2,2,4)===0);
  const theta=(u:number)=>tau*(u-.5)+.54*Math.sin(tau*u);
  const y=(v:number)=>heights[Math.round(v*(heights.length-1))];
  const first=s.patch('skin',n,heights.length-1,(u,v)=>portrait(theta(u),y(v)),0xffffff,false,true,(u,v)=>[theta(u)/tau+.5,y(v)/226]);
  s.cap(first,n,[0,24,53],0xc58464);
  s.cap(first+(n+1)*(heights.length-1),n,[-2.4,240,-7],0x15161a,true);
}

function ear(s:Surface,sd:number,q:Level) {
  const n=budget(q,24,12,10,6);
  s.oval('pinna',[sd*73,91,-3],[10,29,16],0xcb805e,n,Math.floor(n*.65),-.19);
  if(q==='far')return;
  // Concha, helix, antihelix, tragus.
  s.oval('concha',[sd*81.3,92,-3],[2.3,16,9],0x984c34,n,Math.floor(n/2),-.25);
  const helix:Point[]=[];
  for(let i=0;i<=n;i++){
    const t=tau*(.9*i/n-.16),h=25*Math.sin(t);
    helix.push([sd*(78+2*Math.sin(t)),92+h,-4+(12.1+3*Math.sin(t))*Math.cos(t)-.2*h]);
  }
  s.cord('helix',helix,2.8,3,0xdf9471,budget(q,8,5,4,3));
  s.cord('fold',[[sd*81,78,-5],[sd*84,86,-9],[sd*85,95,-9],[sd*84,103,-3],[sd*82,105,3]],2,2,0xd3805c,6);
  s.oval('tragus',[sd*82,89,5],[3.6,5,3.6],0xde946c,8,5);
  s.oval('lobe',[sd*75,71,1],[6,8.8,7],0xdb8b68,8,5);
}
function features(s:Surface,sd:number,q:Level) {
  const hi=q==='ultra';
  if(q!=='far'){
    s.oval('naris',[sd*9.8,67.9,96.7],[4.9,1.65,2.3],0x472119,hi?12:7,hi?6:4,-.48);
    const eye:Point=[sd*31,110,67];
    s.oval('eye',eye,[14,11.4,13],0xe9d8c8,hi?16:8,hi?10:5);
    s.oval('iris',[sd*31,110,79.25],[5.8,5.8,1.22],0x583422,hi?16:8,hi?7:4);
    s.oval('pupil',[sd*31,110,80.33],[2.55,2.55,.6],0x120f0a,hi?10:7,hi?6:4);
    if(hi)s.oval('glint',[sd*31+1.6,111.6,80.9],[.69,.69,.14],0xfff8f3,6,4);
  }
}

function glasses(s:Surface,lens:Surface,q:Level) {
  const black=0x111216, n=budget(q,32,18,14,8),sides=budget(q,8,6,5,4);
  const exp=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.33);
  for(const d of [-1,1]){
    const shape=(u:number,dr:number,depth:number):Point=>{
      const a=u*tau,x=exp(Math.cos(a)),y=exp(Math.sin(a));
      const t=37+(26+dr)*x+2.35*x*y;
      return [d*t,108+(14.3+dr)*y+1.5*x,99.1+depth-.00265*sq(t)-2.4*sq(y)+1.35*y];
    };
    const sections=q==='ultra'?[[0,-2],[0,2],[.9,3],[3.7,3],[4.65,2.2],[4.65,-2],[3.9,-2.75],[.45,-2.7],[0,-2]]:[[0,-2],[0,2],[4.5,2],[4.5,-2],[0,-2]];
    s.patch('frame',n,sections.length-1,(u,v)=>{
      const [a,b]=sections[Math.round(v*(sections.length-1))];return shape(u,a,b);
    },black,d<0);
    const center:Point=[37*d,108,96.3];
    const p=lens.patch('glass',n,2,(u,v)=>{
      const [x,y,z]=shape(u,.65,.55);
      return [center[0]+v*(x-center[0]),108+v*(y-108),center[2]+(z-center[2])*v*v];
    },0x161b23,d>0);
    lens.cap(p+2*(n+1),n,[37*d,108,92.7],0x101419,d>0);
    s.cord('arm',[[64*d,117,86],[71*d,117,84],[75*d,117,65],[77*d,116,12],[78*d,114,-14],[77*d,108,-32]],2.35,3.85,black,sides);
    if(q!=='far'){
      s.cord('hinge',[[77.15*d,117,56],[77.7*d,117,43]],1.1,1.65,0x9198a1,sides);
      s.oval('nose pad',[d*9.5,104,92.1],[2.1,5.6,4.8],0x19191e,sides,4);
    }
  }
  s.cord('bridge',[[-12,116,98.6],[-5,117,99.2],[5,117,99.2],[12,116,98.6]],2.9,3.5,black,sides);
}
export function chadHead(q:Level) {
  const skin=new Surface(),rim=new Surface(),lens=new Surface(),group=new T.Group();
  group.name='Chad';
  headSurface(skin,q);
  for(const d of [-1,1]){ear(skin,d,q);features(skin,d,q)}
  const far=q==='far';
  glasses(far?skin:rim,q==='ultra'?lens:far?skin:rim,q);
  group.add(skin.finish('Portrait',complexion(q)));
  if(!far)group.add(rim.finish('Acetate',new T.MeshStandardMaterial({vertexColors:true,roughness:.26,metalness:.18})));
  if(q==='ultra')group.add(lens.finish('Lenses',new T.MeshStandardMaterial({vertexColors:true,roughness:.15,metalness:.35,transparent:true,opacity:.94})));
  return group;
}
