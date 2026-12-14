import type { Batch } from './StreetMesh';
import { LOT57_NAME } from '../venue-names';
import { asphalt, curb, pole, stall } from './ParkingCourt';
import type { Path } from '../world/Path';

// Street-scale companion to onfoot/lot57/venue. The driveable aisle occupies
// the west of the site, so the Shed sits one bay east, with the yard wrapping
// round to the marquee. Local metres from the marquee, +z toward the driver.
const X = -5141, Z = -8394;
const brick = 0x8e4a36, cream = 0xf3e6c4, teal = 0x003652;
const gold = 0xe7b850, steel = 0x293538, lit = -cream;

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
  function board(x:number,z:number,y:number,w:number,h:number,s:number,c:number) {
    for (const i of [0,3,2,0,2,1]) {
      const right=i===1 || i===2, u=(right ? .5 : -.5)*w;
      pos.push(X+x+c*u,y+(i<2 ? .5 : -.5)*h,Z+z-s*u);
      uv.push((right ? 1022 : 514)/1024,(i<2 ? 62 : 2)/1024);
    }
  }
  board(28.5,-.31,5.13,12.9,2.1,0,-1);
  // The existing marquee core in Blocks extends 19 cm toward the aisle.
  board(0,.22,4.14,10.3,1.82,0,1);
  board(0,-.24,4.14,10.3,1.82,0,-1);
  board(28.5,52.23,5.9,12.9,1.87,0,1);
  board(14.19,26,5.78,11.7,1.72,-1,0);
}

export function lot57(b:Batch,aisle?:Path) {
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
  const west = 14.5, east = 42.5;
  box(28.5,3.55,26,28,7.3,52,brick);
  box(28.5,6.8,26,28.18,0.35,52.18,cream);
  box(28.5,0.28,26,28.16,0.65,52.16,0x613329);
  for (let i=0;i<5;i++) {
    const z = i*10.4, v = Z+z, end = v+10.4;
    for (const edge of [X+west,X+east])
      b.triangle(0x783f31,edge,7.2,v,edge,9.4,v,edge,7.2,end);
    b.quad(0xb9b8af,X+west,9.4,v,X+west,7.2,end,X+east,7.2,end,X+east,9.4,v);
    front(28.5,7.2,z,28,2.2,steel);
    b.quad(i%2 ? -0x6c939e : 0x558293,X+west,7.38,v-.04,X+east,7.38,v-.04,
      X+east,9.22,v-.04,X+west,9.22,v-.04);
    b.glazing(28,i);
    front(28.5,9.3,z-.14,28.42,.2,steel);
    const bay = z+5.2;
    for (const x of [west,east]) {
      const dir = x===west ? -1 : 1;
      // Recessed roller doors and hoods on the yard, high windows over
      // the taproom and a deep covered entrance beside the parking bays.
      const door = x===east ? i<4 : i===2;
      const y = door ? 0.12 : 4.66, h = door ? 4.14 : 1.45;
      side(x+dir*0.1,y,bay,6.6,h,steel);
      for (let k=-1;k<=1;k++)
        side(x+dir*0.14,y+0.13,bay+2.1*k,1.95,h-0.26,k===0 || door ? -0x53737b : 0x385862);
      if (door) {
        side(x+dir*0.18,2.88,bay,6.6,0.12,steel);
        box(x+dir*0.87,4.39,bay,1.89,0.28,7,teal);
        side(x+dir*1.87,4.23,bay,6.92,.19,lit);
      }
      side(x+dir*.18,0,z+.22,.33,6.6,0x733928);
    }
  }
  box(28.5,5.13,-0.12,13,2.85,0.28,teal);
  box(14.41,5.78,26,0.31,1.9,11.9,teal);
  for (const x of [19.5,28.5,37.5]) {
    const door = x===28.5;
    const w = door ? 4.2 : 7.6, y = door ? 0.1 : 0.81;
    front(x,y,-0.09,w,3.24-y,steel);
    for (let i=0;i<4;i++) front(x+(i-1.5)*w/4,y+0.09,-0.14,w/4-0.15,3.02-y,i===1 || door ? -0x587880 : 0x3c6069);
    box(x,3.44,-0.73,w+0.55,0.22,1.54,teal);
    front(x,3.37,-1.54,w+.5,.13,cream);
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
  box(59.25,0,26,33.5,.19,52,0xba9481);
  box(61.3,.07,26,28.8,.091,42,0x739353);
  for(const z of [11,25,39]) for(const x of [50,57,64,71]) table(x,z,(x+z)%3===1);
  for(const z of [1,18,35,51]) {
    festoon(44.6,74.7,z);
    side(59.6,0,z,.16,6,steel);
    front(59.6,0,z,.16,6,steel);
    if(z===51) break;
    const v=Z+z;
    for(const i of [0,1]) {
      const u=X+44.6+i*15;
      b.triangle(i===1 ? 0x19746e : 0x244e65,u,5.45,v,u,5.95,v+16,u+15,5.6,v+16);
      if(z===18) b.triangle(0xecc98f,u,5.45,v,u+15,5.6,v+16,u+15,5.98,v);
    }

  }
  for(const x of [45.8,58.1,73.4]) palm(x,52.45,8.7);
  // South wall. Glazed roll-ups, the walk, plank benches, two parasols
  // and the long steel canopy at the same offsets as the walkable hall.
  for(const x of [18.5,25]) {
    front(x,.1,52.11,4.61,4.72,steel);
    for(const dx of [-1.47,0,1.47]) {
      front(x+dx,.12,52.16,1.36,4.44,-0x325965);
      b.uplight(28,77);
    }
    for(const y of [2.98,3.85]) front(x,y,52.2,4.64,.081,0xbbc6c8);
    box(x,4.73,52.28,4.78,.22,.58,steel);
  }
  box(28.5,5.9,52.08,13.1,1.98,.22,teal);
  box(28.5,0,56.95,28,.2,9.8,0xbfb39f);
  box(28.5,.08,58.38,28,.068,5.56,0x6c8e50);
  for(let i=0;i<6;i++) table(17.05+4.45*i,58.35,i<2||i===5);
  for(const x of [23.7,36.9]) for(const z of [55.84,60.72]) {
    front(x,0,z,.14,3.48,steel); side(x,0,z,.14,3.48,steel);
  }
  box(30.4,3.48,58.28,14.3,.21,5.52,0x344249);
  front(30.4,3.32,61.07,14.3,.09,0xdcae71);
  for(const x of [19.26,22.73,41.39]) palm(x,60.8,x===41.39?7:8.6);
  front(28.5,.11,61.46,28,1.04,0x815f46);
  front(28.5,1.15,61.46,28,.089,0xe5be7d);

  // The marquee carries the venue artwork on both sides. Setting the
  // footway back also clears the rounded driveway end.
  box(31,0,-3,90,0.21,6,0xc8bcaa);
  box(0,0,0.7,21.8,0.19,1.4,0xbdb5a7);
  // Extend the paving below the painted end bay. The curb stays beyond
  // the rounded end cap used by the driving physics.
  b.pad(X,Z+6,21.8,9.2,0,0x636667);
  box(0,4.14,-.17,10.4,1.85,.09,teal);
  box(0,5.14,0,10.8,0.22,0.78,teal);
  box(0,3.12,0,10.57,0.15,0.6,gold);
  for (const x of [-8.1,8.1]) table(x,-1.25,true);
  for (const z of [5,23,42]) festoon(-11.3,11.93,z);

  // The four rows south of the hall have the same stall widths, depths,
  // crossing, median and entrance walk as the player's on-foot lot.
  asphalt(b,X+12.35,Z+61.85,X+76,Z+100.4,-.035);
  box(13.45,0,30.6,1.88,.21,62,0xbba992);
  box(59.3,0,56.97,33.65,.21,9.9,0xbba992);
  box(44.18,.022,81,62.9,.26,1.48,0xc9bfae);
  for(let i=0;i<11;i++) box(16.54+5.52*i,.4,81,5.48,i%2?.55:.81,1.04,i%2?0x516d3c:0x648150);
  for(const x of [23,48,73]) pole(b,X+x,Z+81,9.1);
  const paint=(x:number,z:number,w:number,d:number,c=cream)=>{
    b.quad(c,X+x-w/2,-.023,Z+z-d/2,X+x-w/2,-.023,Z+z+d/2,
      X+x+w/2,-.023,Z+z+d/2,X+x+w/2,-.023,Z+z-d/2);
  };
  const cars=[[0,3,4,7,17],[2,6,11],[1,5],[4,9]];
  for(let row=0;row<4;row++) {
    const z=[64.6,77.4,84.6,97.4][row];
    for(let i=0;i<=21;i++) {
      const x=15.6+2.75*i;
      paint(x,z,.104,5.5);
      if(i===21) break;
      if(row===0 && i===14) {
        for(let k=-4;k<=4;k++) paint(x+1.375,z+.6*k,2.55,.3);
      } else {
        if(row===0 && i===13) paint(x+1.375,z,2.46,5.32,0x335f97);
        stall(b,X+x+1.375,Z+z,row%2 ? Math.PI : 0,-.034,cars[row].includes(i) ? i+row : i%4 ? -1 : -2);
      }
    }
  }
  // Follow the same stations as the stall dividers in Batch. These are
  // outside the full four-lane collision strip, including through the bend.
  if (aisle) for (let s=32;s+8<=aisle.len;s+=8) {
    for (const dir of [-1,1]) {
      for (let i=0;i<3;i++) {
        const p = aisle.at(s+1.35+2.75*i,dir*9.1);
        const u=Math.sin(p.h)*.87, v=Math.cos(p.h)*.87;
        b.quad(0xe0d9c5,p.x-u,.02,p.z-v,p.x+u,.02,p.z+v,p.x+u+dir*.16,.18,p.z+v,p.x-u+dir*.16,.18,p.z-v);
        b.tone(.6,.6,1,1);
      }
      const q = aisle.at(s+4,dir*10.95);
      const u=Math.sin(q.h)*2.8,v=Math.cos(q.h)*2.8;
      b.quad(0xaa7861,q.x-u,0,q.z-v,q.x+u,0,q.z+v,q.x+u,.5,q.z+v,q.x-u,.5,q.z-v);
      b.quad(s%16 ? 0x688649 : 0x4f694a,q.x-u,.5,q.z-v,q.x+u,.5,q.z+v,
        q.x+u+dir*.3,.91,q.z+v,q.x-u+dir*.3,.91,q.z-v);
      b.tone(.51,.51,1.21,1.21);
    }
  }
  for (const [x,w] of [[-8.5,6.8],[10.2,9.7],[20.5,10],[36.4,10],[57.5,19],[71.5,8]]) {
    front(x,0,-5,w,.93,brick);
    front(x,.93,-5,w+.1,.14,cream);
    front(x,1.07,-5,w-.25,.34,0x567546);
  }
}
