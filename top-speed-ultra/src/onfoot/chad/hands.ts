// Wrist-local sculpt in millimetres. X runs from palm to knuckles, +Z to
// the index finger. The reflection for the right hand also reverses winding.
import { Surface, budget, type Level } from './mesh';
import { g, tau } from './sculpt';

type Ring = [x:number,y:number,z:number,depth:number,width:number,tilt?:number];
type Paint = (row:number,out:number,across:number)=>number;
import {tan} from './palette';
const palm=0xe6a481, crease=0xbc7657;
function shade(hex:number,k:number) {
  const channel=(d:number)=>Math.max(0,Math.min(255,Math.round(((hex>>d)&255)*k)));
  return channel(16)<<16 | channel(8)<<8 | channel(0);
}

// Every loft includes its two poles. The last axis is the gentle inward
// flexion of a finger. Each cross section stays normal to its phalanx.
function loft(s:Surface,name:string,sd:number,n:number,rows:Ring[],paint:Paint,parting=0,azimuth=0) {
  const index=(v:number)=>Math.round(v*(rows.length-1));
  const c=Math.cos(azimuth),h=Math.sin(azimuth);
  s.patch(name,n,rows.length-1,(u,v)=>{
    const j=index(v),[x,y,z,d,w,tilt=0]=rows[j],a=tau*u+parting;
    const side=-w*Math.sin(a),profile=d*Math.cos(a);
    const dx=profile*Math.cos(tilt);
    return [sd*(254+x+c*dx-h*side),y-profile*Math.sin(tilt),43+z+h*dx+c*side];
  },(u,v)=>paint(index(v),Math.cos(tau*u+parting),-Math.sin(tau*u+parting)),sd>0);
}

function metacarpals(s:Surface,name:string,sd:number,q:Level){
  const rows:Ring[]=[
    [0,924,0,0,0],[0,921,0,30,37],[0,892,0,27.7,34],
    [0,874,0,27,34],[1,857,0,26,38],[2,838,1,23,43],
    [4,817,1,19.5,46],[5,804,2,17,45],[4,793,3,13,42],[3,784,4,0,0]
  ];
  const high=q==='ultra',n=budget(q,14,10,8,6);
  const pick=high?[0,1,2,3,4,5,6,7,8,9]:q==='retro'?[0,1,2,4,6,8,9]:[0,1,2,5,8,9];
  const shape=pick.map(i=>rows[i]);
  // Extensor ridges fan out from the wrist. A small cool vein crosses
  // the long tendons. The palm fills out under the base of the thumb.
  const detail=(i:number,a:number)=>{
    const [,y,z,d,w]=shape[i],x=Math.cos(a),zz=z-w*Math.sin(a),fan=.4+.6*(895-y)/100;
    const ridge=(g(zz-31*fan,5)+g(zz-10*fan,5)+g(zz+12*fan,5)+g(zz+32*fan,5))*g(y-827,46);
    const vein=g(zz-(852-y)*.33+7,3.6)*g(y-850,30);
    const pad=2.8*g(zz-21,18)*g(y-845,28)+2*g(zz+21,15)*g(y-817,20);
    return {d:d+(x>0?1.9*ridge+.76*vein:pad),vein};
  };
  s.patch(name,n,shape.length-1,(u,v)=>{
    const i=Math.round(v*(shape.length-1)),a=tau*u,[x,y,z,d,w]=shape[i];
    const r=d&&high?detail(i,a).d:d;
    const arch=d?Math.max(0,818-y)*.23*(-Math.sin(a))**2:0;
    return [sd*(254+x+r*Math.cos(a)),y+arch,43+z-w*Math.sin(a)];
  },(u,v)=>{
    const i=Math.round(v*(shape.length-1)),a=tau*u,dy=shape[i][1];
    const dorsal=Math.cos(a)>0,vein=high&&dorsal?detail(i,a).vein:0;
    return shade(vein>.52?0xc78c6b:dorsal?tan:palm,1-.13*g(dy-919,12)-.06*g(dy-802,7));
  },sd>0);
}

// Base centre, knuckle height, tip height, breadth, inward curl and spread.
// Ring and little fingers bend a little more than the two long fingers.
const digits=[
  [33,803,713,10.4,21,3],
  [11,799,704,10.9,26,1],
  [-11,802,710,10.2,30,0],
  [-31,810,730,8.7,34,1]
];
function finger(s:Surface,name:string,sd:number,q:Level,which:number) {
  const [z,top,end,r,curl,splay]=digits[which] || digits[0];
  const thumb=which===4;
  // The thumb abducts from the thenar mound and turns its nail forward.
  const thumbRows:Ring[]=[
    [-5,867,20,0,0],[-7,858,22,14,14],[-11,844,31,16,17],
    [-14,829,41,15,15,.21],[-18,815,49,12.8,13,.27],
    [-20,805,54,12.5,12.2,.24],[-23,795,57,10.5,11,.19],
    [-24,786,58,11,11,.12],[-25,779,58,8,9,.09],[-25,774,58,0,0]
  ];
  // Eight transverse loops sample the proximal, middle and distal bones,
  // retaining both the swelling at each joint and the pinch below it.
  const rows:Ring[]=thumb?thumbRows:[
    [-.08,0,.03,0,0],[.03,0,0,1.06,.01],[.15,-.03,0,1.02,.03],
    [.36,.015,.2,.90,.12],[.43,.05,.4,.99,.22],[.52,.13,.5,.88,.31],
    [.72,.39,.7,.83,.47],[.81,.57,.8,.86,.57],[.93,.82,.92,.73,.63],[1,1,1,0,.65]
  ].map(([t,bend,side,scale,tilt]):Ring=>[
    5-curl*bend,top+(end-top)*t,z+splay*side,r*scale,r*scale*1.06,tilt*curl/27
  ]);
  const pick=q==='ultra'?[0,1,2,3,4,5,6,7,8,9]:q==='retro'?[0,1,3,4,6,8,9]:[0,1,4,6,8,9];
  const az=thumb?.86:0;
  loft(s,name,sd,budget(q,6,4,4,3),pick.map(i=>rows[i]),(j,b)=>{
    const i=pick[j];
    if(b<-.3&&(i===5||i===6))return crease;
    if(i===4||i===7)return b>.2?0xd18968:0xce8161;
    return b<0?palm:tan;
  },q==='ultra'?0:Math.PI/4,az);
  if(q==='mid')return;
  const [x,y,zz,d,,tilt=0]=rows[7],a=tilt+.06;
  const length=thumb?8.4:6.9, w=thumb?6.8:r*.55;
  // A small convex nail lies flush to the pad, with a pale free edge.
  const nail=(t:number,lift:number,width:number):Ring=>{
    const offset=(d-.65+lift)*Math.cos(a)-t*Math.sin(a);
    return [x+offset*Math.cos(az),y-(d-.65+lift)*Math.sin(a)-t*Math.cos(a),zz+offset*Math.sin(az),width?1.45:0,width,a];
  };
  const profile=q==='ultra'?[nail(-length,-.4,0),nail(-length*.54,0,w),nail(length*.71,-.1,w*.94),nail(length,-.5,0)]:
    [nail(-length,-.5,0),nail(0,0,w),nail(length,-.5,0)];
  loft(s,name+' nail',sd,q==='ultra'?6:4,profile,(i,b)=>i===profile.length-1?0xf1c6a7:b>0?0xe2aa90:0xc48269,0,az);
}

function watch(s:Surface,q:Level) {
  const high=q==='ultra',far=q==='far';
  const silver=0xd7e2ed,shadow=0x727f95,bright=0xfbffff;
  const band:Ring[]=[[0,913,0,0,0],[0,911,0,32,39],[0,891,0,32,39],[0,889,0,0,0]];
  loft(s,'watchL band',1,budget(q,12,10,8,6),band,(_,x,z)=>z>.25?0xb0bbca:x>.3?bright:silver);
  if(far)return;
  if(high) {
    // Separate steel links fitted around the oval wrist, with visible gaps
    // between the polished faces and a darker continuous bracelet beneath.
    const first=s.p.length/3;
    const pt=(a:number,y:number,d:number)=>s.point([254+(31+d)*Math.cos(a),y,43+(38+d)*Math.sin(a)],d>1?y>901?bright:silver:shadow);
    for(let j=0;j<12;j++){
      const base=s.p.length/3;
      for(const d of [0,4])for(const y of [891,911])for(const t of [-.45,.45])pt(tau*(j+t)/12,y,d);
      const faces=[[0,1,3,2],[4,6,7,5],[0,2,6,4],[1,5,7,3],[0,4,5,1],[2,3,7,6]];
      for(const [a,b,c,d] of faces)s.i.push(base+a,base+b,base+c,base+a,base+c,base+d);
    }
    s.mark('watchL links',first);
  }
  const profile=high?[[281,0],[282,19],[294,20.8],[297,19],[297.5,15],[298,0]]:
    [[281,0],[282,21],[296,20],[297,14],[298,0]];
  const row=(v:number)=>Math.round(v*(profile.length-1));
  s.patch('watchL crystal',high?16:q==='retro'?8:7,profile.length-1,(u,v)=>{
    const [x,r]=profile[row(v)];
    return [x,901+r*Math.sin(tau*u),43+r*Math.cos(tau*u)];
  },(u,v)=>row(v)>=profile.length-2?(u<.32?0x445468:0x243246):row(v)<=1?shadow:bright,true);
  if(!high)return;
  // Clear, faceted stones catch the studio key and the softer sky fill.
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    s.oval('watchL stone',[297.1,901+17.45*Math.sin(a),43+17.45*Math.cos(a)],[1.7,1.8,1.8],
      u=>u<.25?bright:u<.6?0xbcd8fb:0xe9faff,3,2);
  }
  for(const [dy,dz] of [[7,6],[7,-10]]){
    const k=s.p.length/3,x=dz<0?298.3:298.55;
    const hy=-dz*.11,hz=dy*.11;
    s.point([x,901-hy,43-hz],bright);s.point([x,901+hy,43+hz],silver);
    s.point([x,901+dy,43+dz],bright);s.point([x+.9,901,43],silver);
    for(const [a,b,c] of [[0,1,2],[0,3,1],[1,3,2],[2,3,0]])s.i.push(k+a,k+b,k+c);
    s.mark('watchL pointer',k);
  }
}

export function hand(s:Surface,sd:number,q:Level) {
  const name=sd>0?'handL':'handR';
  if(q==='far'){
    const mitt:Ring[]=[[0,924,0,0,0],[0,917,0,30,38],[3,808,1,20,47],[-12,733,6,16,40],[-19,704,11,0,0]];
    loft(s,name,sd,6,mitt,()=>tan);
    loft(s,name+' thumb',sd,3,[[-4,864,22,0,0],[-10,836,34,18,20],[-21,800,54,14,14],[-24,774,58,0,0]],()=>palm);
  } else {
    metacarpals(s,name,sd,q);
    for(let i=0;i<5;i++)finger(s,name+' '+['index','middle','ring','little','thumb'][i],sd,q,i);
  }
  if(sd>0)watch(s,q);
}
