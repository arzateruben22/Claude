// OC Vespera. A replacement exterior in the Tempesta's local coordinates.
// The game owns the original steering pivots, spring animation, lights, brakes,
// displacements, glass and seat cameras. No new car, physics or economy entry.
import * as T from 'three';
import { Kit, curve, mat } from '../preview/car-kit';
import { shapeFor } from '../preview/car-shape';
import { box, cabin, enamel, led, line, point, range, skin, solid } from './coachGeometry';

export const DONOR = 'rossini-corsa';
export const VESPERA = 'oc_vespera';
const P = shapeFor(DONOR), A = P.axle;
const width = curve(P.WP);
const crest = curve([[-2.42,.26],[-2.17,.48],[-1.73,.724],[-1.33,.808],[-.85,.78],
  [-.3,.74],[.44,.785],[1.31,.933],[1.82,.885],[2.36,.91]]);
const deck = curve([[-2.42,.198],[-2.13,.383],[-1.45,.56],[-1,.696],[-.4,.76],[.6,.73],[1.2,.724],[2.36,.778]]);
const belt = curve([[-1.06,.7],[-.38,.754],[.34,.766],[1.31,.765]]);
const roof = curve([[-1.06,.718],[-.67,.967],[-.29,1.208],[.04,1.281],[.43,1.263],[.77,1.175],[1.55,.79]]);
const glassW = curve([[-1.06,.59],[-.74,.737],[.12,.79],[.76,.708],[1.55,.391]]);
const satin = solid(0xe4bc82,.77,.23);
const ruby = solid(0x500c1a,.14,.40), ivory=solid(0xecd6af,.08,.44);
const glass = new T.MeshPhysicalMaterial({color:0x142338,roughness:.108,metalness:.32,transparent:true,
  opacity:.56,side:T.DoubleSide,depthWrite:false,clearcoat:.86});
const cherry = enamel(0x710b21);
cherry.sheen=.36; cherry.sheenColor.setHex(0xfa1846); cherry.sheenRoughness=.28;
const mats = {cherry,satin,ruby,ivory,glass,carbon:solid(0x11111a,.44,.29),air:solid(0x040509,.07,.62),
  ice:led(0xe2f8ff,2.1),tyre:solid(0x13151a,.15,.66),tail:led(0xff183c,1.24)};
export const cabinPalette:Record<string,T.Material> = {tan:ivory,tanPerf:ivory,alc:ruby,stitch:satin};
const SLOTS = [-1,1] as const;
const BUCK = [-.781,.625]; // hinges are clear of both wheel arches

function arch(z:number) {
  const dz=Math.min(Math.abs(z-A.zF),Math.abs(z-A.zR));
  return dz<.405?A.r+Math.sqrt(.405**2-dz**2):P.YSILL;
}
function upper(k:Kit,s:number,z0:number,z1:number,tess:number,door=false) {
  const along=(t:number)=>z0+(z1-z0)*t;
  // The front corners turn back to expose the dark channels under the fender lips.
  skin(k,'cherry',tess,t=>{
    const z=along(t), w=width(z),f=crest(z),c=deck(z), j=Math.max(0,(-z-1.77)/.65)**2;
    const tuck=Math.max(0,(z-1.77)/.59)**2;
    const cut=door?.775:.0001;
    const edge=(x:number,y:number)=>point(s*w*x, y, z+j*(x**1.65)*.265-tuck*(x**2)*.095);
    return [edge(cut,c),edge(door?.836:.28,c+.009),edge(door?.896:.58,c+.013),
      edge(door?.941:.766,f-.037),edge(.968,f),edge(.998,f-.041)];
  },s===1,11);
  const count=Math.max(tess,door?12:42);
  skin(k,'cherry',count,t=>{
    const z=along(t),w=width(z), f=crest(z),bottom=arch(z);
    const j=Math.max(0,(-z-1.77)/.65)**2, tuck=Math.max(0,(z-1.77)/.59)**2;
    const rel=Math.sin(Math.PI*t);
    const scoop=door?rel*(.16+.11*t):0;
    const side=(x:number,y:number)=>point(s*w*x,y,z+j*.265-tuck*.095);
    return [side(.998,f-.041),side(.994,.85*(f-.04)+.15*bottom),side(.955-scoop,.64*(f-.04)+.36*bottom),
      side(.95-scoop,.29*(f-.04)+.71*bottom),side(.942,bottom),side(.812,bottom+.003)];
  },s===1,11);
}
function windscreen(k:Kit,s:number,z0:number,z1:number,windowOnly:boolean){
  skin(k,'glass',16,t=>{
    const z=z0+(z1-z0)*t, w=glassW(z),a=belt(z),b=roof(z);
    if(windowOnly)return [point(s*w*.76,b-(b-a)*.055,z),point(s*w*.891,b-(b-a)*.36,z),point(s*w,a,z)];
    return [point(0,b,z),point(s*w*.41,b-(b-a)*.01,z),point(s*w*.76,b-(b-a)*.055,z),
      point(s*w*.891,b-(b-a)*.36,z),point(s*w,a,z)];
  },s===1,12);
}
function sculpt(k:Kit,d:Kit,s:number,high:boolean){
  const n=high?40:23;
  upper(k,s,P.ZF,BUCK[0],n);upper(k,s,BUCK[1],P.ZR,n);
  upper(d,s,BUCK[0]+.003,BUCK[1]-.004,n,true);
  windscreen(k,s,-1.06,BUCK[0],false);windscreen(d,s,BUCK[0],BUCK[1],true);
  windscreen(k,s,BUCK[1],1.55,false);
  for(const [material,start,end] of [['glass',BUCK[0],-.233],['carbon',-.233,BUCK[1]]] as const){
    skin(k,material,Math.ceil(n/2),t=>{
      const z=start+t*(end-start),h=roof(z);
      return [point(0,h,z),point(s*glassW(z)*.41,h-(h-belt(z))*.01,z),point(s*glassW(z)*.76,h-(h-belt(z))*.055,z)];
    },s===1,7);
  }
  // Swept buttress across the rear shoulder, with daylight between it and the canopy.
  line(k,'cherry',[[s*.52,1.221,.40],[s*.65,1.177,.86],[s*.79,1.106,1.38],[s*.87,.963,1.748],[s*.91,.877,1.931]],.039,.061);
  line(k,'satin',[[s*.49,1.183,.59],[s*.62,1.133,.97],[s*.756,1.052,1.42],[s*.815,.943,1.73]],.005);
  line(k,'cherry',[[s*.745,.702,-1.03],[s*.639,.95,-.67],[s*.568,1.175,-.29],[s*.526,1.245,.13],[s*.52,1.221,.40]],.022,.037);
  line(d,'satin',[[s*.742,.741,-.775],[s*.78,.758,-.25],[s*.79,.754,.21],[s*.735,.768,.62]],.005);
  line(d,'ruby',[[s*.743,.681,-.765],[s*.72,.638,-.25],[s*.72,.636,.33],[s*.708,.675,.61]],.043);
  box(d,'cherry',.131,.072,.152,[s*.956,.862,-.591],.033,0,s*.15);
  line(d,'carbon',[[s*.816,.748,-.635],[s*.886,.793,-.601],[s*.949,.861,-.591]],.016);
  line(k,'satin',[[s*.951,.131,-.81],[s*.947,.152,-.165],[s*.947,.196,.41],[s*.94,.293,.73]],.009);
  box(k,'air',.115,.51,.117,[s*.823,.417,.702],.051,.24,s*.27);
  // Deep air channels with a rounded champagne lip, white crescent and pointed nose.
  skin(k,'air',19,t=>{
    const w=.055+.79*t,z=P.ZF+.259*t**1.42;
    return [point(s*w,.124,z+.028),point(s*w,.19,z+.16),point(s*w,.245+t*.19,z+.102),
      point(s*w,.255+t*.226,z)];
  },s===1,8);
  line(k,'cherry',[[s*.004,.19,-2.414],[s*.185,.296,-2.378],[s*.51,.408,-2.3],[s*.787,.512,-2.21],[s*.934,.578,-1.975]],.022,.049);
  line(k,'ice',[[s*.196,.298,-2.405],[s*.55,.405,-2.342],[s*.768,.478,-2.272],[s*.865,.555,-2.155]],.005,.017);
  line(k,'ice',[[s*.812,.496,-2.235],[s*.807,.411,-2.235],[s*.715,.256,-2.273],[s*.592,.179,-2.32]],.01,.004);
  line(k,'carbon',[[0,.109,-2.388],[s*.574,.112,-2.367],[s*.865,.108,-2.231],[s*.897,.129,-1.895]],.036,.024);
  line(k,'satin',[[s*.05,.121,-2.417],[s*.618,.136,-2.378],[s*.838,.137,-2.286]],.005);
  // Split rear ruby arcs. A separate strip carries the parked reveal, never a brake.
  const loop:[number,number,number][]=[[s*.074,.752,2.359],[s*.419,.834,2.35],[s*.799,.849,2.301],
    [s*.926,.761,2.265],[s*.93,.611,2.257],[s*.814,.47,2.289]];
  line(k,'tail',loop,.009,.015);
  line(k,'carbon',[[s*.017,.476,2.339],[s*.591,.475,2.329],[s*.832,.432,2.272],[s*.934,.329,2.219]],.029);
  line(k,'satin',[[s*.018,.47,2.368],[s*.586,.477,2.356],[s*.874,.405,2.297]],.007);
  skin(k,'air',16,t=>{
    const x=.017+.91*t,dz=.113*t**2;
    return [point(s*x,.153,2.15-dz),point(s*x,.44,2.282-dz),point(s*x,.535,2.305-dz),
      point(s*x,.743+.107*Math.sin(2*t),2.304-dz)];
  },s===-1,9);
  for(const x of [.18,.39,.598])box(k,'carbon',.021,.189,.365,[s*x,.273,2.147],.01,-.13);
  k.add('satin',new T.TorusGeometry(.068,.009,6,18),mat(s*.344,.59,2.335));
  k.add('air',new T.CylinderGeometry(.062,.059,.091,18),mat(s*.344,.59,2.293,Math.PI/2));
  box(k,'satin',.126,.013,.012,[s*.75,.648,2.277],.005);
}
function turbine(k:Kit,s:number,offset:number,y=0,z=0){
  k.add('satin',new T.TorusGeometry(.246,.011,7,32),mat(s*offset,y,z,0,Math.PI/2));
  k.add('satin',new T.CylinderGeometry(.062,.066,.049,16),mat(s*(offset-.019),y,z,0,0,Math.PI/2));
  k.add('ruby',new T.CylinderGeometry(.038,.039,.009,12),mat(s*(offset+.007),y,z,0,0,Math.PI/2));
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6;
    skin(k,'satin',6,t=>{
      const p=a+t*.281, r=.044+t*.199;
      return range(3).map(u=>point(s*(offset+.012*Math.sin(t*Math.PI)-.022*u),
        y+r*Math.cos(p+u*.214),z+r*Math.sin(p+u*.214)));
    },s<0,4);
  }
}
export function turbineWheel(spin:T.Group,s:number,front:boolean){
  const k=new Kit();
  turbine(k,s,(front?A.wF:A.wR)*.5+.006);
  k.build(mats,spin);
}
export function buildVespera(high:boolean, drive=false, parked=false){
  const group=new T.Group(); group.name=VESPERA;
  const k=new Kit(), hinges:T.Group[]=[];
  const tail=parked?mats.tail:mats.tail.clone();
  let last=-1;
  if (!drive){
    cabin(k,'coupe');
    box(k,'carbon',1.5,.392,.121,[0,.394,.585],.056);
    for(const s of SLOTS){
      box(k,'carbon',.479,.171,.489,[s*.37,.253,.16],.038);
      box(k,'ruby',.119,.12,1.52,[s*.825,.182,-.03],.044);
      line(k,'satin',[[s*.861,.236,-.678],[s*.861,.236,-.012],[s*.861,.236,.552]],.006);
    }
  }
  box(k,'carbon',1.74,.104,2.01,[0,.165,0],.047);
  line(k,'cherry',[[0,.897,2.062],[0,.766,2.349],[0,.698,2.363],[0,.453,2.345]],.026,.014);
  for(const s of SLOTS){
    const d=new Kit();
    sculpt(k,d,s,high);
    if(drive||parked){
      d.build(mats,group);
    }else{
      const leaf=new T.Group(), hinge=new T.Group();
      hinge.position.set(s*.795,.737,BUCK[0]);
      leaf.position.copy(hinge.position).negate();
      hinge.add(leaf); group.add(hinge); d.build(mats,leaf);
      hinge.name=s<0?'left-butterfly':'right-butterfly'; hinges.push(hinge);
    }
    if(!drive){
      for(const [z,track,w] of [[A.zF,A.trackF,A.wF],[A.zR,A.trackR,A.wR]]){
        k.add('tyre',new T.TorusGeometry(.292,.053,10,high?52:27),mat(s*track,A.r,z,0,Math.PI/2,0,point(1,1,w/.123)));
        k.add('carbon',new T.CylinderGeometry(.255,.253,w*.86,24),mat(s*track,A.r,z,0,0,Math.PI/2));
        turbine(k,s,track+w*.5,A.r,z);
      }
    }
  }
  const built=k.build({...mats,tail},group,{shadow:id=>id==='cherry'||id==='tyre'});
  // Direction indicators and reverse lights live separately from the decorative sweep.
  const signals=parked?[]:SLOTS.map(s=>{
    const indicator=new T.Mesh(new T.BoxGeometry(.135,.024,.026),led(0xffaa20,2.1));
    indicator.position.set(s*.735,.685,2.281);indicator.visible=false;group.add(indicator);return indicator;
  });
  const reverse=new T.Mesh(new T.BoxGeometry(.24,.017,.016),mats.ice);
  reverse.position.set(0,.41,2.313);reverse.visible=false;group.add(reverse);
  const poly=built.tail.geometry.getAttribute('position');
  const rgb=new T.BufferAttribute(new Float32Array(poly.count*3).fill(1),3);
  built.tail.geometry.setAttribute('color',rgb);
  if(!parked)tail.vertexColors=true;
  return {group,
    doors(up:number) {
      hinges.forEach((h,i)=>{h.rotation.set(-up*1.165,(i===0?-1:1)*up*.324,(i===0?1:-1)*up*.211);});
    },
    lamps(brake:boolean,blink:number,rev:boolean,elapsed=Infinity){
      if(parked)return;
      reverse.visible=rev;signals[0].visible=blink<0;signals[1].visible=blink>0;
      tail.color.copy(mats.tail.color).multiplyScalar(brake?2.9:1);
      const t=brake||blink||rev||elapsed<0||elapsed>=900?-1:elapsed/900;
      if(t===last)return;
      last=t;
      for(let i=0;i<poly.count;i++){
        const flash=t<0?0:Math.max(0,1-Math.abs(Math.abs(poly.getX(i))-t)/.225)*Math.sin(t*Math.PI);
        rgb.setXYZ(i,1+flash,1+flash*28,1+flash*10);
      }
      rgb.needsUpdate=true;
    },
    dispose(){if(!parked)tail.dispose();for(const s of signals)s.material.dispose();},
  };
}
