import { parked } from './Parked';
import type { Batch } from '../StreetMesh';
import { F_PARKED } from '../Kit';
import { crowdBits,dressCode,lampCode,wardrobe } from '../Crowd';

// Design estimates. The original service spines 3780, 3826 and 1457 pass
// between these terraces. Never narrow the mapped drive through the motel.
function slab(b:Batch,x:number,z:number,w:number,d:number,y:number,color:number) {
  const dx=w*.5,dz=d*.5;
  b.quad(color,x-dx,y,z-dz,x-dx,y,z+dz,x+dx,y,z+dz,x+dx,y,z-dz);
}
function bed(b:Batch,x:number,z:number,w:number,d:number,ultra:boolean) {
  b.box(x,.124,z,w,.39,d,0,0xc59267);
  b.box(x,.332,z,w+.09,.083,d+.09,0,0xefcea4);
  slab(b,x,z,w-.12,d-.12,.379,0x664633);
  const n=Math.ceil(Math.max(w,d)/.73);
  for(let i=0;i<n;i++) {
    const u=(i+.5)/n-.5,px=x+(w>d?u*w:.05),pz=z+(w>d?.05:u*d);
    for(let k=0;k<(ultra?11:5);k++){
      const a=k*2.4+i,s=Math.sin(a),c=Math.cos(a),r=.28+.24*Math.sin(a*1.441)**2;
      const y=.62+.43*Math.cos(a*2.17)**2;
      b.triangle([0x537046,0x7b8f4f,0x3e6a56,0x6b935c][(k+i)%4],
        px-.135*c,.381,pz+.135*s,px+.135*c,.381,pz-.135*s,px+r*s,y,pz+r*c);
      if(ultra&&k%4===0){
        const X=px+r*s,Z=pz+r*c;
        // Fan the petals from the actual leaf tip. All three faces
        // meet there even when seen along the first petal's edge.
        // A leaf can be edge-on. Two crossing stems still carry the
        // petals all the way down to the soil from either approach.
        b.quad(0x497143,px-.014,.379,pz,px+.014,.379,pz,X+.011,y+.026,Z,X-.011,y+.026,Z);
        b.quad(0x41613b,px,.379,pz-.014,px,.379,pz+.014,X,y+.026,Z+.011,X,y+.026,Z-.011);
        const rose=i%3?0xec7358:0xb8396b;
        b.triangle(rose,X,y,Z,X-.072,y+.083,Z+.023,X+.033,y+.111,Z-.052);
        b.triangle(0xf78968,X,y,Z,X+.033,y+.111,Z-.052,X+.081,y+.056,Z+.05);
        b.triangle(rose,X,y,Z,X+.081,y+.056,Z+.05,X-.072,y+.083,Z+.023);
      }
    }
  }
}
function parasol(b:Batch,x:number,z:number,c:number,ultra:boolean){
  b.box(x,1.34,z,.052,2.52,.052,0,0x695647);
  const pt=(i:number,y:number)=>[x+1.33*Math.cos(i*Math.PI/5),y,z+1.33*Math.sin(i*Math.PI/5)];
  for(let i=0;i<10;i++){
    const paint=i%2?c:0xf9dec0;
    b.triangle(paint,x,2.62,z,...pt(i,2.20),...pt(i+1,2.20));
    b.quad(paint,...pt(i,2.20),...pt(i,2.08),...pt(i+1,2.08),...pt(i+1,2.20));
  }
  b.box(x,.839,z,1.38,.072,.78,0,0xdaac7c);
  b.box(x,.43,z,.13,.78,.15,0,0x684736);
  for(const side of [-1,1]){
    b.box(x,.54,z+side*.68,1.35,.105,.41,0,0x98513a);
    if(ultra) for(const k of [-.49,.49])b.box(x+k,.316,z+side*.68,.093,.398,.21,0,0x553d31);
    else b.box(x,.316,z+side*.68,.76,.398,.18,0,0x553d31);
  }
  if(ultra)for(const k of [-.41,.32]){
    b.box(x+k,.947,z+.1,.092,.145,.092,0,0xeec990);
    b.box(x+k,1.026,z+.1,.11,.016,.11,0,0xfaf3cf);
  }
}
// The crowd already supplies the animated pose, shoe contact, rain gate and
// near shadow. Light in this record is measured in the visitor's own frame.
const poses={look:1,talk:2,phone:3,wait:4};
type Visit={
  pose?:keyof typeof poses; walk?:number; bag?:'pack'|'tote';
  nightOnly?:boolean; fairOnly?:boolean; lamp?:[number,number];
};
export function visitor(b:Batch,x:number,z:number,y:number,a:number,seed:number,v:Visit) {
  const random=(k:number)=>.5+.5*Math.sin(seed*217.43+k*179.71);
  const len=v.walk??0,mode=len?0:poses[v.pose??'look'];
  const prop=v.pose==='phone'?1:v.bag==='tote'?2:v.bag==='pack'?3:0;
  const clothes=wardrobe(random,seed%8,prop);
  let light=lampCode(2,1);
  if(v.lamp){
    const dx=v.lamp[0]-x,dz=v.lamp[1]-z,s=Math.sin(a),c=Math.cos(a);
    light=lampCode(dx*s+dz*c,dx*c-dz*s);
  }
  b.kit.person(1,x,y,z,.94+random(1)*.12,a,dressCode(clothes),0,0,
    crowdBits(mode,false,!v.nightOnly,!v.fairOnly,clothes),len,(seed*785)%4096,light);
}
// Preserve the original two Retro records at each forecourt.
function guest(b:Batch,x:number,z:number,y:number,a:number,seed:number,len=0) {
  visitor(b,x,z,y,a,seed,{walk:len,nightOnly:true,bag:seed%4===1?'tote':undefined});
}
function parking(b:Batch,x:number,z:number,n:number,ultra:boolean,seed:number){
  for(let k=0;k<=n;k++)slab(b,x+k*2.94,z,.095,5.17,.009,0xc7baa0);
  for(let k=0;k<n;k++){
    const X=x+(k+.5)*2.94;
    b.box(X,.075,z-2.21,1.5,.16,.23,0,0xcebeab);
    if((seed+k)%3===1)continue;
    const tone=[0x558e90,0xd9934f,0x9c3630,0xe9d9c4,0x374657][(k+seed)%5];
    if(ultra && k<5 && seed!==102) parked(b,X,z+.21,tone,seed+k);
    else b.kit.put(F_PARKED,1,X,0,z+.21,.98,1,1,(seed+k)%2?Math.PI:0,tone,0,0,seed+k);
  }
}

export function dinerWalk(b:Batch,ultra:boolean) {
  // Concrete, joints and the warm shadow beneath the overhang. Keep the
  // sill exposed. Skip the lawn border at the two public entries.
  slab(b,-7854.45,-8438.8,15.3,21.2,-.024,0x9b8f80);
  slab(b,-7858.69,-8440.51,6.78,18.77,-.021,0xc9ac86);
  slab(b,-7856.42,-8430.56,11.37,2.09,-.023,0xb89a7b);
  if(ultra)b.near(()=>{
    for(let i=1;i<14;i++)slab(b,-7858.69,-8449.8+i*1.36,6.76,.022,-.018,0x907a64);
    for(let i=1;i<5;i++)slab(b,-7862.1+i*1.35,-8440.51,.019,18.68,-.017,0x967f66);
  });
  // Hold the south edge. The angled apron on 3780 passes the north corner.
  b.box(-7850.6,-.039,-8440.11,6.03,.22,21.22,0,0xc4a585);
  b.box(-7835.2,-.034,-8426.25,24.58,.19,4.09,0,0xc7ac8e);
  slab(b,-7849.05,-8440.07,2.87,21.16,.075,0x937662);
  slab(b,-7835.16,-8427.43,24.55,1.71,.065,0x9b755e);
  if(ultra)b.near(()=>{
    for(let i=1;i<16;i++)slab(b,-7850.6,-8451+i*1.34,6.01,.022,.079,0x78604d);
    for(let i=1;i<18;i++)slab(b,-7847.5+i*1.365,-8426.25,.024,4.06,.067,0x806752);
  });
  if(!ultra) {
    guest(b,-7849.8,-8436.1,.078,-1.17,15);
    guest(b,-7840.2,-8425.69,.067,1.56,7,3.1);
    bed(b,-7852.65,-8432.83,1.2,3.76,false);
    return;
  }
  bed(b,-7852.65,-8432.83,1.2,3.76,ultra);
  bed(b,-7852.65,-8447.87,1.2,4.87,ultra);
  bed(b,-7843.3,-8424.84,4.6,1.1,ultra);
  bed(b,-7828.52,-8424.87,4.73,1.12,ultra);
  parasol(b,-7851.5,-8442.94,0xa33827,ultra);
  parasol(b,-7834.76,-8425.71,0x2a7268,ultra);
  // A low waiting bench, a stainless bin and an enamel sandwich board.
  b.box(-7852.12,.494,-8438.48,.44,.105,1.9,0,0x9c613d);
  for(const z of [-8439.24,-8437.72])b.box(-7852.12,.25,z,.33,.383,.089,0,0x52473e);
  b.box(-7852.5,.51,-8430.18,.54,.9,.53,0,0x797d78);
  b.box(-7852.5,.986,-8430.18,.61,.064,.59,0,0x394740);
  b.box(-7851.12,.64,-8433.34,.64,1.16,.13,-.73,0x93643d);
  // Catch up outside the entrance. One guest waits past the teal
  // parasol. Keep the two walks on opposite faces, outside the V supports.
  const door:[number,number]=[-7848.2,-8436.1],south:[number,number]=[-7832.3,-8427.35];
  visitor(b,-7849.8,-8436.1,.078,-1.17,15,{pose:'talk',lamp:door});
  visitor(b,-7850.92,-8435.47,.074,1.93,22,{pose:'look',lamp:door});
  visitor(b,-7852.84,-8440.67,.074,2.19,51,{pose:'phone',nightOnly:true,lamp:door});
  visitor(b,-7849.86,-8449.41,.078,0,45,{walk:7.66,bag:'tote',lamp:[-7848.48,-8445.96]});
  visitor(b,-7840.2,-8425.69,.065,Math.PI/2,7,{walk:3.1,fairOnly:true,lamp:[-7838.12,-8427.35]});
  visitor(b,-7832.94,-8426.48,.068,-2.82,34,{pose:'wait',fairOnly:true,lamp:south});
  // The apron is 84 mm below datum. Leave the whole service door and
  // the southern approach open. Keep this guest in the same crowd batch.
  visitor(b,-7821.73,-8432.11,-.084,-1.07,20,{pose:'talk',fairOnly:true,lamp:[-7821.99,-8431.46]});
}

export function* motelCourt(b:Batch,ultra:boolean,idle:boolean) {
  slab(b,-7821.15,-8491,39.6,70.22,-.018,0x6e6460);
  // Bridge the old grass seam under the shared driveway. Both slabs
  // end at the diner terrace, keeping their original north edges.
  slab(b,-7846.42,-8460.6,14.88,22.42,-.021,0xa4917b);
  slab(b,-7856.97,-8460.52,9.08,22.29,-.025,0x8e8277);
  slab(b,-7858.57,-8497.12,7.75,50.93,-.024,0x857d72);
  slab(b,-7844.31,-8465.39,19.96,2.22,-.012,0xba9879);
  if(ultra)b.near(()=>{
    for(let i=0;i<14;i++)slab(b,-7853.96+i*1.46,-8465.39,.028,2.206,-.006,0x876850);
  });
  if(!ultra){
    guest(b,-7848.17,-8469.89,-.016,.5,14);
    guest(b,-7847.56,-8468.61,-.016,-2.55,3);
    for(const [x,z,tone] of [[-7831.42,-8461.19,0xe59549],[-7825.41,-8461.19,0xefdbbf],[-7822.38,-8475.26,0x456f88]]){
      b.kit.put(F_PARKED,1,x,0,z,.98,1,1,0,tone,0,0,7);
    }
    return;
  }
  // Wall-wash sconces on the side of each long span. Leave the covered
  // service passage free across its full width, including the light cones.
  for(const z of [-8476.6,-8493.3,-8500.0,-8508.2,-8516.1,-8524.3]){
    const x=-7851.15+(z+8473)*.053;
    b.lamps.push({x:x-1.66,z});
  }
  b.box(-7849.5,-.027,-8469.95,8.51,.16,5.61,0,0xc29972);
  for(let i=0;i<5;i++)slab(b,-7853.35+1.48*i,-8469.95,.022,5.58,.058,0x886d56);
  bed(b,-7853.16,-8469.76,1.02,3.89,ultra);
  bed(b,-7843.25,-8463.88,5.42,1.1,ultra);
  bed(b,-7835.03,-8470.42,1.41,6.91,ultra);
  // Check in at the awning and gather on the terrace. The gallery walk
  // stays on concrete, away from the service drive and parked cars.
  const office:[number,number]=[-7846.88,-8470.66];
  visitor(b,-7849.22,-8471.72,.056,3.07,37,{bag:'tote',lamp:office});
  visitor(b,-7850.42,-8470.94,.056,2.12,16,{pose:'talk',bag:'pack',lamp:office});
  visitor(b,-7851.67,-8469.12,.056,1.09,14,{pose:'look',fairOnly:true,lamp:office});
  visitor(b,-7850.32,-8468.42,.056,-2.05,3,{pose:'talk',fairOnly:true,lamp:office});
  visitor(b,-7854.15,-8516.28,-.007,0,12,{walk:8.65,bag:'pack',lamp:[-7854.67,-8508.2]});
  if(idle)yield;
  parking(b,-7833.58,-8475.47,6,ultra,34);
  parking(b,-7838.62,-8522.42,10,ultra,102);
  if(idle)yield;
  parking(b,-7832.89,-8461.4,7,ultra,21);
}
