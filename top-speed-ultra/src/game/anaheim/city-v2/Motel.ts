import type { Batch } from '../StreetMesh';
import { letters } from './Lettering';
import { Wall } from './Wall';

type Lot = {x:number; z:number; p:number[]; h:number};
const chalk=0xffe8c3, apricot=0xeb956e, shadow=0xad614b, tile=0xb75233, spice=0x98392c;
const teal=0x257775, lagoon=0x239799, warm=0xffc57f, saffron=0xfab438;
const coral=0xe66251, floor=.07, deck=3.31;

// Metres along, up and out of a wall. +u goes to the viewer's right.
function plane(b:Batch,x:number,z:number,a:number) {
  const wall=new Wall(b,x,z,x+Math.cos(a),z-Math.sin(a));
  const pt=(u:number,y:number,d=0)=>[wall.X(u,d),y,wall.Z(u,d)];
  const face=(l:number,r:number,y:number,h:number,color:number,d=0)=>wall.face(l,r,y,h,d,color);
  const slope=(l:number,r:number,y:number,h:number,d:number,e:number,color:number)=>wall.face(l,r,y,h,d,color,e);
  return {a,pt,face,slope,wall,box:wall.box.bind(wall)};
}
type Face=ReturnType<typeof plane>;

function marquee(b:Batch,x:number,z:number,ultra:boolean) {
  // A splayed double-skin cabinet with a sunrise on the crown.
  const {pt,face,box,a}=plane(b,x,z,-.76);
  box(0,.67,0,2.65,1.53,.82,apricot);
  b.lamps.push({x,z});
  b.glints.push({x,y:2.85,z,colour:0xffae4e,width:1.1,reach:9});
  const band=(w:number,h:number,m:number,d:number,color:number)=>{
    b.quad(color,...pt(-w,1.38+m,d),...pt(w,1.38+m,d),...pt(h,3.66-m,d),...pt(-h,3.66-m,d));
  };
  band(2.17,3.12,0,-.16,teal);
  band(2.17,3.12,0,.16,chalk);
  b.quad(shadow,...pt(-3.12,3.66,.16),...pt(3.12,3.66,.16),...pt(3.12,3.66,-.16),...pt(-3.12,3.66,-.16));
  b.quad(shadow,...pt(-2.17,1.38,.16),...pt(2.17,1.38,.16),...pt(2.17,1.38,-.16),...pt(-2.17,1.38,-.16));
  band(2.0,2.87,.14,.18,teal);
  b.code(1,2390);
  for(const k of [-1,1])
    b.quad(shadow,...pt(k*2.17,1.38,-.16),...pt(k*2.17,1.38,.16),...pt(k*3.12,3.66,.16),...pt(k*3.12,3.66,-.16));
  const [sx,,sz]=pt(0,0,.215);
  letters(b,'SOL NUEVO',sx,2.89,sz,a,4.22,.624,chalk);
  letters(b,'MOTEL',sx,1.99,sz,a,2.16,.43,chalk);
  const [bx,,bz]=pt(0,0,-.19);
  letters(b,'MOTEL',bx,2.47,bz,a+Math.PI,3.56,.86,chalk);
  const count=ultra?12:6;
  const radial=(i:number,r:number)=>pt(r*Math.cos(Math.PI*i/count),3.6+r*Math.sin(Math.PI*i/count));
  for(let i=0;i<count;i++) {
    b.triangle(-saffron,...pt(0,3.6),...radial(i,1),...radial(i+1,1));
    b.quad(saffron,...radial(i+.39,1.06),...radial(i+.45,1.89),...radial(i+.55,1.89),...radial(i+.61,1.06));
    b.code(1,9070);
  }
  if(!ultra)return;
  b.near(()=>{
    for(const [n,w,y,r,h] of [[16,-2.99,3.59,2.99,3.59],[12,-2.10,1.45,2.10,1.45],
        [6,-2.1,1.45,-2.99,3.59],[6,2.1,1.45,2.99,3.59]]) for(let i=0;i<n;i++) {
      const u=w+(r-w)*i/n,v=y+(h-y)*i/n;
      face(u-.044,u+.044,v-.044,v+.044,0xffab35,.211);b.code(1,10000);
    }
    // Aloe rosettes at the feet of the sign. Alternate deep and pale leaves.
    for(const u of [-1.6,1.48]) for(let j=-3;j<=3;j++) {
      const h=.82+.32*Math.cos(j*.89), d=.58+.13*Math.sin(j*11);
      b.triangle(j%2?0x578468:0x304e44,...pt(u-.21,-.04,.38),...pt(u+.21,-.04,.4),...pt(u+j*.24,h,d));
    }
  });
}

function awning(b:Batch,f:Face,u:number,y:number,w:number,color:number,office=false) {
  const n=office?13:1;
  const depth=office?1.27:.81;
  for(let i=0;i<n;i++){
    const l=u+w*(i/n-.5),r=l+w/n, cloth=i%2?chalk:color;
    f.slope(l,r,y,y+.39,depth,0,cloth);
    f.face(l,r,y-.15,y,cloth,depth);
    if(office)b.triangle(cloth,...f.pt(l,y-.15,depth),...f.pt((l+r)/2,y-.24,depth),...f.pt(r,y-.15,depth));
  }
  for(const k of [-1,1]) {
    const v=u+k*w/2;
    b.triangle(color,...f.pt(v,y,0),...f.pt(v,y,depth),...f.pt(v,y+.39,0));
  }
}

function officeFront(b:Batch,f:Face,w:number,ultra:boolean) {
  const {pt,face,slope,box}=f, half=w/2;
  const [x,,z]=pt(.34,0,2.18);
  b.lamps.push({x,z});
  face(-half,half,-.1,.86,apricot);
  face(-half,half,2.57,deck,apricot);
  face(-half,-half+.39,.86,2.57,apricot);
  face(half-.39,half,.86,2.57,apricot);
  for(const u of [-half+.39,half-.39]) b.quad(shadow,...pt(u,.86),...pt(u,.86,-.12),
    ...pt(u,2.57,-.12),...pt(u,2.57));
  slope(-half+.39,half-.39,2.57,2.57,-.12,0,shadow);
  slope(-half+.39,half-.39,.86,.86,.08,-.12,chalk);
  f.wall.pane(-half+.39,half-.39,.86,2.57,0,8,true,true);
  face(-half+.34,half-.34,.15,.86,shadow,.035);
  if(!ultra){slope(-half,half,2.77,3.18,1.2,0,coral);return}
  box(0,.865,.14,w-.55,.11,.59,chalk);
  // A hanging, enamel-backed panel keeps the clock, counter and moving
  // interior reflections from breaking the silhouette of the lettering.
  for(const u of [-.215,1.265])box(u,2.416,.061,.025,.34,.028,0x5a4030);
  box(.525,1.965,.061,2.018,.604,.071,0xe4b77d);
  face(-.454,1.504,1.69,2.24,0x154744,.103);
  b.code(1,2265);
  const [tx,,tz]=pt(.525,1.965,.116);
  letters(b,'OFFICE',tx,1.965,tz,f.a,1.62,.29,warm);
  face(-half-1.12,-half+.26,-.11,.073,shadow,2.64);
  box(-half-.435,2.374,2.61,1.39,.127,.177,chalk);
  for(const u of [-half+.31,-.82,1.91,half-.31])
    box(u,1.72,-.045,.114,1.6,.165,shadow);
  awning(b,f,0,2.65,w-.31,coral,true);
  // The upswept check-in portico, with a rolled return down to the screen wall.
  const profile=[[-half,-.11],[-half,2.3],[-half+.14,2.86],[-half+.47,3.23],[-half+1.1,3.46],
    [-1.2,3.66],[half+1.18,4.25]];
  for(let i=1;i<profile.length;i++) {
    const [l,y]=profile[i-1], [r,h]=profile[i];
    const back=(u:number,k:number)=>pt(u+.16*(k<3?1:0),k-(k>=3?.19:0),2.63);
    b.quad(chalk,...pt(l,y,2.63),...back(l,y),...back(r,h),...pt(r,h,2.63));
    b.quad(0xf7cf9c,...back(l,y),...pt(l+.16*(y<3?1:0),y-(y>=3?.19:0),0),
      ...pt(r+.16*(h<3?1:0),h-(h>=3?.19:0),0),...back(r,h));
    b.quad(spice,...pt(l,y),...pt(l,y,2.63),...pt(r,h,2.63),...pt(r,h));
  }
  // Pierced quatrefoil breeze block across the end of the portico.
  for(let j=0;j<5;j++)for(let i=0;i<3;i++){
    const u=-half-.89+i*.46,y=.26+j*.46;
    for(let k=0;k<4;k++) {
      const t=(n:number)=>pt(u+.23*Math.cos(n*Math.PI/2),y+.23*Math.sin(n*Math.PI/2),2.65);
      const s=k*Math.PI/2+Math.PI/4;
      b.triangle(chalk,...t(k),...pt(u+.326*Math.cos(s),y+.326*Math.sin(s),2.65),...t(k+1));
    }
  }
  // Mount each fitting to the actual sloping soffit. The pendant is a
  // closed opal globe, including from the drive beside the office.
  const ceiling=(u:number)=>{
    const i=profile.findIndex(([r])=>r>u);
    const [l,y]=profile[i-1], [r,h]=profile[i];
    return y+(u-l)*(h-y)/(r-l)-.19;
  };
  const hook=ceiling(2.78);
  box(2.78,(3.26+hook)/2,2.11,.029,hook-3.26+.018,.029,0x513625);
  box(2.78,3.276,2.11,.118,.076,.118,0x8b5730);
  const n=12, verts=pt(2.78,2.86,2.11), tones=[.74], ids:number[]=[];
  for(let row=0;row<5;row++){
    const angle=(row-2)*Math.PI/6, r=.21*Math.cos(angle), h=3.07+.21*Math.sin(angle);
    for(let k=0;k<n;k++){
      const t=k*2*Math.PI/n, a=1+n*row+k, c=1+n*row+(k+1)%n;
      verts.push(...pt(2.78+r*Math.cos(t),h,2.11+r*Math.sin(t)));
      tones.push(.91+.09*Math.sin(angle));
      if(!row)ids.push(0,a,c);
      if(row<4) ids.push(a,a+n,c,c,a+n,c+n);
      else ids.push(a,5*n+1,c);
    }
  }
  verts.push(...pt(2.78,3.28,2.11));tones.push(1.);
  b.patch(-0xffe5b4,ids,verts,tones);
  for(const u of [-1.65,.38]) {
    const low=ceiling(u-.112), high=ceiling(u+.112);
    box(u,(low+high)/2,2.132,.224,.056,.21,0x734a32);
    const y=(low+high)/2-.029;
    slope(u-.102,u+.102,y,y,2.23,2.04,-warm);
  }
}

function balcony(b:Batch,f:Face,w:number,ultra:boolean) {
  const l=-w/2,r=w/2;
  f.slope(l,r,deck,deck,1.51,0,0xdec0a7);
  f.face(l,r,deck-.18,deck,chalk,1.51);
  f.face(l,r,deck+(ultra?.89:0),deck+.972,chalk,1.5);
  if(!ultra)return;
  f.slope(l,r,deck-.18,deck-.18,0,1.51,shadow);
  f.face(l,r,deck+.106,deck+.16,chalk,1.528);
  // Thin shadow line along the exposed edge of the soffit.
  f.face(l,r,deck-.227,deck-.177,shadow,1.49);
  b.near(()=>{
    for(const u of [l,r]){
      b.quad(chalk,...f.pt(u,deck,1.5),...f.pt(u,deck,1.439),
        ...f.pt(u,deck+.972,1.439),...f.pt(u,deck+.972,1.5));
      b.quad(chalk,...f.pt(u,deck+.89,1.5),...f.pt(u,deck+.89),
        ...f.pt(u,deck+.972),...f.pt(u,deck+.972,1.5));
    }
    const n=Math.round(w/(w>20?.84:.55));
    for(let i=0;i<n;i++) {
      const u=l+(i+.5)*w/n;
      f.face(u-.026,u+.026,deck,deck+.91,chalk,1.47);
    }
  });
}

// The wall anchors the bronze housing. Reuse the street material's soft
// light ramp on the faces directly beside it, so an entry stays legible
// with bloom turned off. No extra light, texture, pass or billboard.
function sconce(b:Batch,f:Face,u:number,y:number,shine:boolean) {
  const [x,,z]=f.pt(u,y,.152);
  f.box(u,y,.070,.206,.403,.154,0x704c35);
  f.face(u-.078,u+.078,y-.157,y+.157,0xffd49a,.152);
  b.code(1,8192+940);
  if(shine)b.glints.push({x,z,y,colour:0xffb65e,width:.26,reach:14});
}

function latch(f:Face,a:number,m:number,y:number) {
  // Set the plate and lever just proud of the inset leaf. Their shadow
  // edges are part of the reveal, clear of the jamb in oblique views.
  const {face}=f;
  face(m-.149,m-.076,y+.82,y+1.085,0xa17642,-.113);
  face(m-.23,m-.091,y+.938,y+.971,0xffdaa0,-.094);
  face(a+.02,m-.02,y+.027,y+.182,0x9f876b,-.11);
  face(a+.057,a+.32,y+1.989,y+2.063,0x62686c,-.108);
}

// Each room has a pair of sliding panes behind a powder coated frame.
function slider(f:Face,l:number,r:number,y:number,h:number) {
  const {face}=f,mid=(l+r)/2;
  face(mid-.021,mid+.021,y,h,0x775c49,-.081);
  face(l,r,h-.066,h,0x6c4d39,-.068);
  face(l-.041,r+.041,y-.077,y,0xf8ce9f,.055);
}

// A recessed pair of openings. The two jambs, head and sill span the 12 cm
// return to the glazing. Keep the upper walk clear in front of every door.
function room(b:Batch,f:Face,l:number,r:number,y:number,seed:number) {
  const {pt,face,slope}=f, d=-.12, h=y+2.16, a=l+.27, m=a+.94, v=m+.34, e=r-.27;
  const lit=seed%3===1;
  face(l,a,y,h,apricot);
  face(m,v,y,y+1.72,apricot);b.code(1,2050,2050,2740,2740);
  face(m,v,y+1.72,h,apricot);b.code(1,2740,2740,2200,2200);
  face(e,r,y,h,apricot);face(v,e,y,y+.55,apricot);
  sconce(b,f,m+.17,y+1.76,y===floor);
  face(a,m,y,h,seed%7?teal:lagoon,d);
  f.wall.pane(v,e,y+.55,h,0,seed,lit);
  for(const edge of [a,m,v,e]) {
    const lo=edge<m+.1?y:y+.55;
    b.quad(0xefbe8c,...pt(edge,lo,d),...pt(edge,lo),...pt(edge,h),...pt(edge,h,d));
    b.tone(.37,.92,.78,.26);
  }
  slope(v-.04,e+.04,y+.55,y+.55,.079,d,chalk);
  slope(a,m,y,y,.13,d,chalk);
  slope(a,m,h,h,d,0,shadow);slope(v,e,h,h,d,0,shadow);
  b.near(()=>{
    const t=(v+e)/2;
    slider(f,v,e,y+.55,h);
    latch(f,a,m,y);
    if(seed%4===1)awning(b,f,t,h+.36,e-v+.21,[lagoon,coral,saffron][seed%3]);
  });
}

// The court has wider, paired rooms and a shared rebate for the door
// and its sidelight. Both openings are 120 mm back from the stucco.
function* courtFront(b:Batch,f:Face,w:number,eave:number,office:boolean,seed:number,idle:boolean) {
  const half=w/2, count=Math.round(w/(office?3.9:5.8)), step=w/count;
  const {pt,face,slope}=f;
  if(!office)face(-half,half,-.10,floor,shadow);
  const jamb=(u:number,lo:number,hi:number)=>{
    b.quad(0xecbb8a,...pt(u,lo,-.12),...pt(u,lo),...pt(u,hi),...pt(u,hi,-.12));
    b.tone(.36,.89,.72,.32);
  };
  for(const y of office?[deck]:[floor,deck]) {
    // Long courts have up to eight furnished bays on each floor.
    if(idle && !office && y===deck)yield;
    const head=y+2.1;
    face(-half,half,head,y===deck?eave:deck,apricot);
    b.tone(.93,.93,.58,.58);
    slope(-half,half,head,head,-.12,0,shadow);
    for(let i=0;i<count;i++) {
      const left=-half+i*step, l=left+.34,r=left+step-.34,v=office?l:l+.9;
      if(!office){face(l,v,y,head,teal,-.12);jamb(v,y,y+.55);slope(l,v,y,y,.075,-.12,chalk);}
      f.wall.pane(v,r,y+.55,head,0,seed+i+(y===deck?2:0),(seed+i)%3===1);
      face(v,r,y,y+.55,apricot);
      slope(v,r,y+.55,y+.55,.055,-.12,chalk);
      const pier=i?left-.34:left;
      face(pier,l,y,head,apricot);b.code(1,2052,2052,2470,2470);
      sconce(b,f,(pier+l)*.5,y+1.77,false);
      b.near(()=>{
        slider(f,v,r,y+.55,head);
        if(!office){
          face(v-.031,v+.036,y,head,0x62483b,-.074);
          latch(f,l,v,y);
        }
      });
      jamb(l,y,head); jamb(r,y+.55,head);
    }
    face(half-.34,half,y,head,apricot);
  }
}

// Ridges between the three wings follow the centre of each run. In
// particular the hip cannot roof over the courtyard or the notched returns.
function roof(b:Batch,p:number[][],eave:number,high:number) {
  const hip=(i:number,j:number)=>{
    return [(p[i][0]+p[j][0])/2,high,(p[i][1]+p[j][1])/2];
  };
  const south=hip(0,3), east=hip(8,42), ne=hip(9,41), nw=hip(14,40),
    centre=hip(15,29), office=hip(21,23);
  // Match each jog in the footprint to the nearest run of the west ridge.
  // Collinear points on the long runs let the opposing roof planes meet.
  const along=(a:number[],c:number[],t:number)=>[a[0]+(c[0]-a[0])*t,high,a[2]+(c[2]-a[2])*t];
  const middle=along(nw,centre,.91), outer=along(nw,middle,.54);
  const bridge=along(middle,office,.46), end=along(middle,office,.74);
  const ridge=(i:number)=>i<5?south:i<9?east:i<14?ne:i===14?nw:i<17?middle:i<20?bridge:
    i===20?end:i<24?office:i<26?end:i<28?bridge:i<32?middle:i<36?outer:i<41?nw:i===41?ne:east;
  for(let i=0;i<p.length;i++){
    const j=(i+1)%p.length, a=p[i], c=p[j], v=ridge(i), w=ridge(j);
    b.triangle(tile,a[0],eave,a[1],...v,c[0],eave,c[1]);
    if(v!==w)b.triangle(tile,...v,...w,c[0],eave,c[1]);
  }
}

// Connector 1457 passes under the upper floor, from edge 25 to edges
// 18 and 19. An uninterrupted wall or foundation here blocks the court.
function passage(b:Batch,p:number[][],ultra:boolean) {
  const P=(i:number,y:number)=>[p[i][0],y,p[i][1]], soffit=deck-.19;
  // The side returns (20 to 21 and 24 to 25) already carry stucco.
  // Finish at the inner corners. Overlapping the returns led to a
  // flickering seam across both walls beside the service entrance.
  for(const [i,j] of [[24,21],[17,27]]) {
    if(!ultra) {
      b.quad(shadow,...P(i,-.1),...P(j,-.1),...P(j,soffit),...P(i,soffit));
      b.tone(.5,.5,.82,.82);
      continue;
    }
    // Read the direction of the drive from the street, even at a grazing
    // angle. Follow both surveyed returns, including the angled north wall.
    // The lamp pair already hanging overhead lights the painted upper band.
    const at=(x:number,y:number)=>[x,y,p[i][1]+(p[j][1]-p[i][1])*(x-p[i][0])/(p[j][0]-p[i][0])];
    const band=(lo:number,hi:number,paint:number)=>{
      b.quad(paint,...P(i,lo),...P(j,lo),...P(j,hi),...P(i,hi));
    };
    band(-.1,.26,0x583d33);
    band(.26,.87,teal);
    band(.87,.959,saffron);
    const [left,right]=p[i][0]<p[j][0]?[-7850.14,-7845.36]:[-7845.36,-7850.14];
    const xs=[p[i][0],left,-7847.75,right,p[j][0]];
    const edge=[2110,2425,2240,2425,2110];
    for(let k=1;k<xs.length;k++){
      const a=xs[k-1],c=xs[k];
      b.quad(0xf8cc9d,...at(a,.959),...at(c,.959),...at(c,soffit),...at(a,soffit));
      b.tone(.75,.75,.99,.99);
      b.code(1,2060,2060,edge[k],edge[k-1]);
    }
  }
  b.quad(0xba896a,...P(25,soffit),...P(26,soffit),...P(18,soffit),...P(20,soffit));
  if(!ultra){
    b.quad(0x706456,-7855,-.016,-8478.7,-7839,-.016,-8478.7,-7839,-.016,-8491,-7855,-.016,-8491);
    return;
  }
  // The drive joins the forecourt to the service aisle under the rooms.
  // Stop the gallery slabs at the actual opening rather than laying a
  // whole rectangle across the service entrance.
  const flat=(left:number,right:number,at:number,until:number,y:number,paint:number)=>
    b.quad(paint,left,y,at,left,y,until,right,y,until,right,y,at);
  flat(-7854.78,-7840.91,p[26][1],p[25][1],-.012,0x76695d);
  flat(-7852.01,-7842.78,p[26][1]+.018,p[25][1]-.018,-.009,0x554c46);
  for(const [start,end,edge] of [[p[25][1],p[23][1],-7851.16],[p[38][1],p[26][1],-7851.36]]){
    flat(-7854.8,edge,start,end,-.011,0xc0a683);
    const count=Math.round((end-start)/1.39);
    for(let j=1;j<count;j++) {
      const z=start+j*(end-start)/count;
      flat(-7854.79,edge,z-.011,z+.011,-.007,0x7d6351);
    }
  }
  // Continuous wall wash and two lamps fitted flush above the drive.
  for(const u of [-7845.36,-7850.14]){
    b.box(u,soffit-.019,-8484.9,.267,.034,1.37,0,0x664334);
    flat(u-.091,u+.091,-8485.51,-8484.29,soffit-.039,-0xffdda7);
    b.lamps.push({x:u,z:-8484.9});
  }
}

export function motel(b:Batch,lot:Lot,ultra:boolean) {
  motelParts(b,lot,ultra,false).next();
}
export function* motelParts(b:Batch,lot:Lot,ultra:boolean,idle:boolean) {
  const p:number[][]=[];
  for(let i=0;i<lot.p.length;i+=2)p.push([(lot.x+lot.p[i])/10,(lot.z+lot.p[i+1])/10]);
  const high=lot.h/10,eave=high-1.31;
  roof(b,p,eave,high);
  passage(b,p,ultra);
  for(let i=0;i<p.length;i++){
    // Separate long courts, the reception and the gallery returns.
    // Leave the many tiny back-wall jogs together.
    if(idle && (i===0 || i===8 || i===13 || i===14 || i===22 || (i>=23 && i<=37 && i%2===1)))yield;
    const [ax,az]=p[i],[cx,cz]=p[(i+1)%p.length];
    const w=Math.hypot(cx-ax,cz-az),half=w/2;
    const f=plane(b,(cx+ax)/2,(cz+az)/2,Math.atan2(cz-az,ax-cx));
    const west=i>=23&&i<=37 && i%2===1;
    const court=i===8||i===13||i===14, office=i===22;
    const bridge=i===25||i===18||i===19;
    const base=bridge?deck-.19:-.105;
    // Shared masonry wall with the arcade. No projecting panes or fascia.
    if(i===40){f.face(-half,half,base,eave,apricot);continue;}
    if(!ultra) {
      // Retain every mapped jog, the portal and the painted room line.
      // The edge strips deliberately share a broad gallery instead of
      // building railings, lamp housings and trim separately per room.
      if(office) {
        officeFront(b,f,w,false);
        f.face(-half,half,deck,eave,apricot);
      } else f.face(-half,half,base,eave,apricot);
      if(w>=3.5 && (west||office||court)){
        for(const y of bridge||office?[deck]:[floor,deck]){
          const n=Math.max(1,Math.round(w/6.0));
          for(let k=0;k<n;k++){
            const l=w*k/n-half,r=l+w/n;
            f.face(l+.14,l+1.06,y,y+2.13,teal,.041);
            f.wall.pane(l+1.24,r-.28,y+.59,y+2.13,.169,i+k+4,(i+k)%3===0);
          }
        }
        f.slope(-half,half,deck,deck,1.51,0,0xe3b691);
        f.face(-half,half,deck-.16,deck+.86,chalk,1.51);
      }
      continue;
    }
    if(office)officeFront(b,f,w,ultra);
    if(ultra && (office||court))yield* courtFront(b,f,w,eave,office,i,idle);
    else if(ultra && west) {
      f.face(-half,half,base,bridge?deck:floor,shadow);
      for(const y of bridge?[deck]:[floor,deck]){
        const n=Math.floor(w/3.54);
        f.face(-half,half,y+2.16,y===deck?eave:deck,apricot);
        b.tone(.95,.95,.46,.46);
        for(let k=0;k<n;k++) room(b,f,(k/n-.5)*w,((k+1)/n-.5)*w,y,2*i+k+(y===deck?3:0));
      }
    } else {
      f.face(-half,half,office?deck:base,eave,apricot);
      b.tone(.61,.61,.91,.91);
      if(w<4)continue;
      const n=Math.max(1,Math.round(w/(ultra?4.6:9.4)));
      for(const y of bridge||office?[deck]:[floor,deck])for(let k=0;k<n;k++){
        const u=((k+.5)/n-.5)*w,span=w/n;
        const door=(court||west)&&span>3.3, l=u-span*.39, r=u+span*.39;
        if(door)f.face(l,l+.91,y,y+2.1,teal,.062);
        f.wall.pane(l+(door?1.22:0),r,y+.56,y+2.14,.175,i*3+k,(i*3+k+(y===deck?1:0))%4===0);
      }
    }
    if(west||court)balcony(b,f,w,ultra);
    if(!ultra)continue;
    const rolled=office||west;
    f.face(-half,half,eave-.19,eave,chalk,rolled?.29:.062);
    f.face(-half,half,eave,eave+.08,spice,.062);
    if(!bridge&&!office)f.face(-half,half,-.1,.06,shadow,.019);
    if(rolled) {
      f.slope(-half,half,eave-.19,eave-.19,0,.29,shadow);
      f.slope(-half,half,eave,eave+.056,.29,-.03,spice);
      for(const u of [-half,half]){
        b.quad(chalk,...f.pt(u,eave-.19),...f.pt(u,eave-.19,.29),
          ...f.pt(u,eave,.29),...f.pt(u,eave));
      }
    }
    if(rolled)b.near(()=>{
      // Rolled barrel ends throw small shadows onto the eave at the check-in corner.
      const n=Math.round(w/.31);
      for(let j=0;j<n;j++) {
        const l=(j/n-.5)*w,r=l+w/n, mid=(l+r)/2;
        const crown=f.pt(mid,eave+.139,.29), end=f.pt(mid,eave+.184,-.3);
        b.triangle(j%4?tile:spice,...f.pt(l,eave,.29),...crown,...end);
        b.triangle(j%3?0x6e291d:0x843425,...f.pt(l,eave,.29),...f.pt(r,eave,.29),...crown);
        b.triangle(0xde7749,...crown,...f.pt(r,eave,.29),...end);
      }
    });
  }
  if(idle)yield;
  marquee(b,p[23][0]+5.66,p[23][1]+7.38,ultra);
}
