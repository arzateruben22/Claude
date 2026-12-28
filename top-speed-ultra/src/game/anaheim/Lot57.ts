import type { Batch } from './StreetMesh';
import { LOT57_NAME } from '../venue-names';
import { carAt, MEDIAN_POLES } from './VenueLots';
import { asphalt, curb, pole, stall } from './ParkingCourt';
import { ORIGIN, PARKING, PLAN } from '../../onfoot/lot57/coords';

// Use the walkable venue's metres, right down to the individual parking
// bays. All the driving geometry stays in the existing street batch.
const { x:X, z:Z } = ORIGIN;
const { shed, frontage, sign, southFence, lot } = PLAN;
const entrance = (frontage.gate[0]+frontage.gate[1])/2;
const lotGate = (southFence.gate[0]+southFence.gate[1])/2;
const brick = 0x8e4a36, cream = 0xf3e6c4, teal = 0x003652;
const steel = 0x293538, lit = -cream;

// The south, street and Orangewood faces share the spare strip below the
// cantina's atlas cells. No extra texture or dependence on the interior.
export function paintTaproom(c:CanvasRenderingContext2D) {
  c.save();
  c.translate(512,960);
  c.fillStyle='#003652'; c.fillRect(0,0,512,64);
  c.fillStyle=c.strokeStyle='#ffce70';
  c.lineWidth=3; c.lineJoin='round';
  c.beginPath();
  c.moveTo(12,26);c.lineTo(22,14);c.lineTo(54,14);c.lineTo(64,26);
  c.lineTo(38,53);c.closePath();
  c.lineTo(64,26); c.moveTo(22,14); c.lineTo(29,26);c.lineTo(38,53);
  c.lineTo(47,26);c.lineTo(54,14); c.stroke();
  c.font='bold 42px sans-serif'; c.textAlign='center'; c.textBaseline='middle';
  c.fillText(LOT57_NAME.toUpperCase(),288,34,423);
  c.restore();
}

export function taproomSigns(pos:number[],uv:number[]) {
  function board(x:number,z:number,y:number,w:number,h:number,s:number,c:number,u0=514,u1=1022) {
    for (const i of [0,3,2,0,2,1]) {
      const right=i===1 || i===2, u=(right ? .5 : -.5)*w;
      pos.push(X+x+c*u,y+(i<2 ? .5 : -.5)*h,Z+z-s*u);
      uv.push((right ? u1 : u0)/1024,(i<2 ? 62 : 2)/1024);
    }
  }
  board(-31.5,shed.z0-.19,5.1,10.5,1.9,0,-1);
  board(entrance,frontage.z-.16,3.72,4.2,1.02,0,-1);
  board(lotGate,southFence.z+.06,2.95,2.4,.56,0,1);
  // The corner cabinet is almost square. Stack the glyph above the
  // lettering on each face, using two crops from the same atlas strip.
  for (const n of [Math.SQRT1_2,-Math.SQRT1_2]) {
    const x=sign.x+n*.31,z=sign.z-n*.31;
    board(x,z,4.93,4.2,.84,n,-n,582,1022);
    board(x,z,6.09,1.8,1.66,n,-n,514,582);
  }
}

export function lot57(b:Batch) {
  function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number) {
    curb(b,X+x,y,Z+z,w,h,d,0,c);
  }
  function front(x:number,y:number,z:number,w:number,h:number,c:number) {
    const a = X+x-w/2, d = a+w, t = y+h, v = Z+z;
    b.quad(c,a,y,v,a,t,v,d,t,v,d,y,v);
  }
  function side(x:number,y:number,z:number,w:number,h:number,c:number) {
    const a = Z+z-w/2, d = a+w, t = y+h, u = X+x;
    b.quad(c,u,y,a,u,y,d,u,t,d,u,t,a);
  }
  // Five north-light teeth. Dark reveals, individually glazed clerestories
  // and cream coping break up the roofline from the low driving camera.
  const {x0:west,x1:east,z0:north,z1:south,eave,peak}=shed;
  const centre=(west+east)/2, depth=south-north, step=depth/5;
  box(centre,3.55,north+depth/2,east-west,7.3,depth,brick);
  box(centre,6.8,north+depth/2,28.18,.35,52.18,cream);
  box(centre,.28,north+depth/2,28.16,.65,52.16,0x613329);
  for (let i=0;i<5;i++) {
    const z=north+i*step, v=Z+z, end=v+step;
    for (const edge of [X+west,X+east])
      b.triangle(0x783f31,edge,eave,v,edge,peak,v,edge,eave,end);
    b.quad(0xb9b8af,X+west,peak,v,X+west,eave,end,X+east,eave,end,X+east,peak,v);
    front(centre,eave,z,28,peak-eave,steel);
    b.quad(i%2 ? -0x6c939e : 0x558293,X+west,7.38,v-.04,X+east,7.38,v-.04,
      X+east,9.22,v-.04,X+west,9.22,v-.04);
    b.glazing(28,i);
    front(centre,9.3,z-.14,28.42,.2,steel);
  }
  // The west wall has three high windows. Only the yard side has a
  // pedestrian door between the roll-ups.
  side(west-.1,0,north+depth/2,depth,6.62,0x104665);
  for (const z of [-39,-13,-5]) {
    side(west-.13,4.9,z,5,1.4,steel);
    for (const d of [-1.2,1.2]) side(west-.15,5,z+d,2.22,1.2,-0x53737b);
  }
  for (const z of [-38.2,-29.2,-20.2,-11.2]) {
    side(east+.1,.08,z,4.2,4.14,steel);
    for (let k=-1;k<=1;k++) side(east+.14,.18,z+1.36*k,1.25,3.96,-0x53737b);
    side(east+.18,2.88,z,4.2,.12,steel);
    box(east+.37,4.55,z,.5,.6,4.6,teal);
    side(east+.64,4.25,z,4.5,.1,lit);
  }
  side(east+.14,0,PLAN.backDoor.z,PLAN.backDoor.width,2.8,steel);
  for (const d of [-.52,.52]) side(east+.16,.1,PLAN.backDoor.z+d,.96,2.6,-0x53737b);
  box(-31.5,5.1,north-.09,10.6,3.28,.16,teal);
  // Window and door spans face the same openings in the planter wall.
  for (const [x,w] of [[-42.7,7],[-35,2.8],[-26.2,8.8]]) {
    const door=x===-35,y=door ? .1 : .9, h=(door ? 2.8 : 3.4)-y;
    front(x,y,north-.09,w,h,steel);
    const n=door ? 2 : 4;
    for(let i=0;i<n;i++) front(x+(i-(n-1)/2)*w/n,y+.09,north-.14,w/n-.15,h-.2,i===1||door ? -0x587880 : 0x3c6069);
    if(door) {
      box(x,3.04,north-.73,w+.55,.22,1.54,teal);
      front(x,2.97,north-1.54,w+.5,.13,cream);
    }
  }

  // Sagging festoon cables with pendant lamps, using the same night
  // channel as street lamps. Over the parking aisle keep at least 5 m clear.
  function festoon(left:number,right:number,z:number) {
    const v = Z+z, count = 7;
    for (const x of [left,right]) {
      side(x,0,z,.16,6.65,steel); front(x,0,z,.16,6.65,steel);
      front(x,0,z,.53,1.21,0xb9ac96); side(x,0,z,.53,1.21,0xb9ac96);
      b.lamps.push({x:X+x,z:v});
    }
    const height = (t:number) => 6.5-4.6*t*(1-t);
    for (let i=0;i<count;i++) {
      const x = left+(right-left)*i/count, a = X+x, d = a+(right-left)/count;
      const h = height(i/count), t = height((i+1)/count);
      b.quad(steel,a,h,v,d,t,v,d,t+0.055,v,a,h+0.055,v);
      if (i>0) {
        front(x,h-0.25,z,0.2,0.25,lit);

      }
    }
  }
  function table(x:number,z:number,shade:boolean) {
    const u=X+x,v=Z+z;
    b.quad(0xc4945f,u-.53,.8,v-1.58,u-.53,.8,v+1.58,u+.53,.8,v+1.58,u+.53,.8,v-1.58);
    for(const dx of [-.77,.77]) {
      side(x+dx,.37,z,3,.13,0xab754b);
      front(x+dx,.05,z+1.13,.22,.37,steel);
      front(x+dx,.05,z-1.13,.22,.37,steel);
    }
    if (!shade) {
      side(x,.05,z,.31,.74,steel);
      return;
    }
    side(x,.05,z,.13,2.83,steel);
    front(x,.05,z,.13,2.83,steel);
    for(let i=0;i<4;i++) {
      const a=i*Math.PI/2+.785, d=a+Math.PI/2;
      const ax=u+2.14*Math.cos(a), az=v+2.14*Math.sin(a);
      const dx=u+2.14*Math.cos(d), dz=v+2.14*Math.sin(d);
      b.triangle(i%2 ? 0x20586b : 0x277477,u,3.03,v,dx,2.48,dz,ax,2.48,az);
      b.quad(0xecc98f,ax,2.48,az,dx,2.48,dz,dx,2.32,dz,ax,2.32,az);
    }
  }
  function palm(x:number,z:number,h:number) {
    const u=X+x,v=Z+z;
    front(x,0,z,.37,h,0x8f7255); side(x,0,z,.37,h,0x7d6047);
    for(let i=0;i<9;i++) {
      const a=i*2.4,s=Math.sin(a),c=Math.cos(a);
      const y=h+.27+(i%3)*.43;
      b.patch(i%2 ? 0x466339 : 0x587940,[0,1,2,1,3,2],[u,h,v,
        u+1.25*s+.65*c,y,v+1.25*c-.65*s,u+1.25*s-.65*c,y,v+1.25*c+.65*s,
        u+2.65*s,y-1.55,v+2.65*c],[.4,.79,1,.55]);
    }
  }
  // Yard paving, tables on turf and peaked sails suspended between
  // light posts. Leave the paver walk clear from the roll-ups to the gate.
  box(1,0,-17,42,.19,54,0xba9481);
  box(1.75,.07,-19.5,33.5,.091,41,0x739353);
  for(const [i,z] of [-33,-19,-5].entries()) {
    for(const [j,x] of [-12,-3,6,15].entries()) table(x,z,(i+j)%3===1);
  }
  for(const z of [-43,-26,-9,7]) {
    festoon(-14.8,18.2,z);
    side(1.7,0,z,.16,6,steel);
    front(1.7,0,z,.16,6,steel);
    if(z===7) break;
    const v=Z+z;
    for(const i of [0,1]) {
      const u=X-14.8+i*16.5;
      b.triangle(i===1 ? 0x19746e : 0x244e65,u,5.45,v,u,5.95,v+16,u+16.5,5.6,v+16);
      if(z===-26) b.triangle(0xecc98f,u,5.45,v,u+16.5,5.6,v+16,u+16.5,5.98,v);
    }
  }
  for(const [x,h] of [[-14.8,9.4],[1.55,8.3],[10,10.2],[20.1,8.8]]) palm(x,8.6,h);
  // South wall, sectional doors and the canopy over the six patio tables.
  for(const x of [-44,-37.5]) {
    front(x,.1,south+.11,4.61,4.72,steel);
    for(const dx of [-1.47,0,1.47]) {
      front(x+dx,.12,south+.16,1.36,4.44,-0x325965);
      b.uplight(28,77);
    }
    for(const y of [2.98,3.85]) front(x,y,south+.2,4.64,.081,0xbbc6c8);
    box(x,4.73,south+.28,4.78,.22,.58,steel);
  }
  box(centre,0,12.95,28,.2,9.8,0xbfb39f);
  box(centre,.08,14.38,28,.068,5.56,0x6c8e50);
  for(let i=0;i<6;i++) table(-45.45+4.45*i,14.35,i<2||i===5);
  for(const x of [-38.8,-29.88,-25.43]) for(const z of [11.84,16.72]) {
    front(x,0,z,.14,3.48,steel); side(x,0,z,.14,3.48,steel);
  }
  box(-32.1,3.48,14.28,14.3,.21,5.52,0x344249);
  front(-32.1,3.32,17.07,14.3,.09,0xdcae71);
  for(const x of [-43.24,-39.77,-21.11]) palm(x,16.8,x< -40?8.6:7);
  front(centre,.11,PLAN.patio.z1,28,1.04,0x815f46);
  front(centre,1.15,PLAN.patio.z1,28,.089,0xe5be7d);

  // Both gates, the diagonal pylon and the forecourt share the on-foot
  // positions. Leave a second break in the planter at the hall entrance.
  const f=frontage.z;
  box(0,0,-47.5,106,.21,7,0xc8bcaa);
  for(const [a,d] of [[west,-36.4],[-33.6,frontage.gate[0]],[frontage.gate[1],frontage.x1]]) {
    const x=(a+d)/2,w=d-a;
    front(x,0,f,w,.93,brick);
    front(x,.93,f,w+.1,.14,cream);
    front(x,1.07,f,w-.25,.34,0x567546);
  }
  for(const x of [-4.2,4.2]) box(x,2.3,f,.3,4.6,.3,steel);
  box(entrance,4.45,f,8.7,.42,.28,steel);
  box(entrance,3.72,f,4.3,1.1,.24,teal);
  for(const d of [-1.45,1.45]) {
    const v=d*Math.SQRT1_2;
    box(sign.x+v,2.1,sign.z+v,.3,4.2,.3,teal);
  }
  curb(b,X+sign.x,5.6,Z+sign.z,.6,3.06,4.36,Math.PI/4,teal);
  curb(b,X+sign.x,7.18,Z+sign.z,.66,.1,4.46,Math.PI/4,cream);

  b.lamps.push({x:X+sign.x,z:Z+sign.z},{x:X+entrance,z:Z+f});

  const g=southFence.z;
  b.lamps.push({x:X+lotGate,z:Z+g});
  for(const x of southFence.gate) box(x,1.33,g,.12,2.66,.12,steel);
  box(lotGate,2.65,g,6.2,.1,.1,steel);
  box(lotGate,2.95,g,2.5,.62,.1,teal);
  for(const [a,d] of [[east,southFence.gate[0]],[southFence.gate[1],southFence.x1]]) {
    // the walking page's cedar: boards with a dark gap between, under a black cap (onfoot/lot57/venue.ts, `run`)
    front((a+d)/2,0,g,d-a,1.8,0x2b1d15); b.clear(4);
    for(let k=0;k<4;k++) {
      const y=.12+.44*k, z=Z+g+.075; b.quad(k%2?0x7d5236:0x8a5e3e,X+a,y,z,X+d,y,z,X+d,y+.41,z,X+a,y+.41,z); b.clear(4);
    }
    front((a+d)/2,1.8,g,d-a,.1,0x1b1c1e);
  }

  // Use the same four rows as the foot build. The first few spaces are
  // kept clear where the Dupont apron bends into the north aisle.
  const {westEdge,eastEdge,median,rows,gap,n,x0,crossX}=PARKING;
  asphalt(b,X+westEdge,Z+lot.z0,X+eastEdge,Z+lot.z1,-.035);
  box(west-1.05,0,-13.4,1.88,.21,62,0xbba992);
  box((east+eastEdge)/2,0,13.925,eastEdge-east,.21,7.85,0xbba992);
  const mid=(median.z0+median.z1)/2;
  box(5.5,.022,mid,100,.26,1.48,0xc9bfae);
  // the bed as you find it on foot (onfoot/lot57/lot.ts): dark mulch, and low clumps of folded leaves
  b.quad(0x3e2f24,X-44.3,.157,Z+mid-.56,X-44.3,.157,Z+mid+.56,X+55.3,.157,Z+mid+.56,X+55.3,.157,Z+mid-.56); b.clear(4);
  for(let i=0;i<24;i++) {
    // (three broad leaves on one foot, six corners)
    const x=X-42.5+4.1*i, h=.62+.2*Math.sin(i*4.7), v:number[]=[];
    for(const [r,y] of [[.24,.155],[.5,.155+h]]) for(let k=0;k<3;k++) {
      const a=i*1.9+(k+(r>.3?.5:0))*Math.PI/1.5; v.push(x+r*Math.cos(a),y-(r>.3?.14*k:0),Z+mid+r*.9*Math.sin(a));
    }
    b.patch([0x608b6c,0x789452,0x96ac70,0x51816b][(i*7)%4],[0,1,3,1,2,4,2,0,5],v,[.5,.5,.5,1.2,1.1,1]); b.clear(6);
  }
  for(const x of MEDIAN_POLES) pole(b,X+x,Z+mid,9.1,true,true);
  const paint=(x:number,z:number,w:number,d:number,c=cream)=>{
    b.quad(c,X+x-w/2,-.023,Z+z-d/2,X+x-w/2,-.023,Z+z+d/2,
      X+x+w/2,-.023,Z+z+d/2,X+x+w/2,-.023,Z+z-d/2);
  };
  const w=lot.stallW;
  for(const [row,{z0,z1,face}] of rows.entries()) {
    const z=(z0+z1)/2;
    for(let i=row===1?6:0;i<=n;i++) {
      const x=x0+i*w;
      paint(x,z,.104,lot.stallD);
      if(i===n) break;
      if(row===0 && i===gap) {
        for(let k=-4;k<=4;k++) paint(crossX,z+.6*k,2.55,.3);
        continue;
      }
      if(row===0 && i===gap-1) paint(x+w/2,z,2.46,5.32,0x335f97);
      const car=carAt('lot57',row,i);
      const own=row===0 && i===gap+1;   // (your bay: no stop, as in src/onfoot/lot57/lot.ts)
      if(own ? !(i%4) : car || row<2) stall(b,X+x+w/2,Z+z,face,-.034,own ? -3 : car??(i%4 ? -1 : -2));
    }
  }
}
