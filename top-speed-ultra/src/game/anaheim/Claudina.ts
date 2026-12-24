// A streetside version of the cantina. Coordinates in metres from sportsbar-slice,
// building 61, its court and the frontage in onfoot/venues/sportsbar/{def,outside}.
// Keep this in the district batch so driving past doesn't load the on-foot venue.
import type { Batch } from './StreetMesh';
import { BAR_SIGN } from '../../onfoot/venues/sportsbar/brand';
import { SCRIPT_NIB, scriptLines } from '../../onfoot/venues/sportsbar/tex';
import { PATIO_TABLES } from '../../onfoot/venues/sportsbar/layout';
import { asphalt, curb, pole, stall } from './ParkingCourt';
import { key } from './StreetGraph';

import { BAR_FRAME, BAR_POLES, BAR_POINT, BAR_RING as outline, BAR_ROWS, barGame as arm, barX, carAt, PYLON_AT } from './VenueLots';

export const CLAUDINA = key(...BAR_POINT);
// The court, patio and parking rows this file draws (x0, z0, x1, z1): Vega & Vinnie's own ground, which stays dry
// under the futuristic district's wet night look (no streak lies on it: StreetMesh.tile).
export const CANTINA_GROUND = [-6666, -9405, -6599, -9322];
const [fx,fz]=outline[4], angle=Math.atan2(fz-outline[3][1],outline[3][0]-fx), sn=Math.sin(angle), cs=Math.cos(angle);
const front=(along:number,out:number)=>[fx+cs*along+sn*out,fz-sn*along+cs*out];
const pylon=arm(...PYLON_AT), rotation=BAR_FRAME.rot;

export function cantina(b:Batch) {
  const wall=0xcfae84, trim=0x44352d, black=0x222426, stone=0x95755b;
  // Preserve the U-shaped strip and the opening onto South Claudina Way.
  for (let i=0;i<8;i++) {
    const [x,z]=outline[i], [u,v]=outline[(i+1)%8];
    b.quad(i===3 ? black : wall,x,-0.1,z,u,-0.1,v,u,4.3,v,x,4.3,z);
    b.quad(0xe9d6b7,x,4.3,z,u,4.3,v,u,4.58,v,x,4.58,z);
  }
  for(const [a,c,d,e] of [[0,1,6,7],[1,2,5,6],[2,3,4,5]]) {
    const [x,z]=outline[a],[u,v]=outline[c],[r,s]=outline[d],[j,k]=outline[e];
    b.quad(0x968d7b,x,4.28,z,u,4.28,v,r,4.28,s,j,4.28,k);
  }
  // Match the four on-foot rows along aisle 415, down to the reserved bay,
  // central island and the gap at aisle 416. Keep the drives open to Claudina.
  asphalt(b,-6640,-9404,-6601.5,-9366.3,-.035);
  b.quad(0x494c51,-6639,-.061,-9374,-6616.3,-.061,-9333.6,-6603.8,-.061,-9359,-6601.5,-.061,-9366.7);
  b.quad(0x494c51,-6616.4,-.065,-9333.7,-6614.1,-.065,-9322.7,-6603.8,-.065,-9359,-6615.5,-.065,-9351.5);
  b.quad(0x494c51,-6603.8,-.04,-9359,-6614.1,-.04,-9322.7,-6600.9,-.04,-9322.7,-6599,-.04,-9359);
  b.quad(0x494c51,-6601.5,-.041,-9402,-6601.5,-.041,-9366.7,-6599,-.041,-9366.7,-6599,-.041,-9402);
  b.quad(0x788453,-6666,-.067,-9405,-6666,-.067,-9373,-6639.85,-.067,-9360,-6639.85,-.067,-9405);
  curb(b,-6640,0,-9384,1.34,.3,38,0,0xc5b8a3);
  for(let i=0;i<7;i++) {
    panel(-6639.55,-9399+i*5,Math.PI/2,.14,4.98,1.2+(i%3)*.24,i%2?0x586244:0x4a5a31);
    b.tone(.46,.5,1.18,1);
  }
  curb(b,-6619.5,0,-9384.8,33,0.16,1.8,0,0xcbbfa8);
  const paint=(x:number,z:number,w:number,d:number,c=0xe5dfcf)=>{
    b.quad(c,x-w/2,-.024,z-d/2,x-w/2,-.024,z+d/2,x+w/2,-.024,z+d/2,x+w/2,-.024,z-d/2);
    b.tone(.61,.99,.87,.65);
  };
  BAR_ROWS.forEach((z,row)=>{
    const n=row<2?13:12;
    paint(-6603,z,.095,5.5);
    for(let i=0;i<n;i++) {
      if (row===3 && i>=2 && i<=4) continue;
      const x=barX(i);
      if(row===3 && i===5) paint(x+1.375,z,.095,5.5);
      paint(x-1.375,z,.095,5.5);
      if(row===3 && (i===5||i===7)) paint(x,z,2.52,5.3,0x356aa5);
      if(row===2 && i===3) for (let k=-2;k<=2;k++) paint(x,z+k*1.1,.5,.13,0xc3f23a);
      const car=carAt('stoppage',row,i);
      stall(b,x,z,car?.face??(row%2?Math.PI:0),-.034,car??(i%3 ? -1 : -2));
    }
  });
  for(const [x,z] of BAR_POLES) pole(b,x,z,6,z===-9383.5);
  // A single glazed plane in an inset bay, flanked by stone piers and
  // shaded by a projecting valance. No hidden faces inside the strip.
  function panel(x:number,z:number,a:number,y:number,w:number,h:number,color:number) {
    const u=Math.cos(a)*w/2,v=-Math.sin(a)*w/2;
    b.quad(color,x-u,y,z-v,x+u,y,z+v,x+u,y+h,z+v,x-u,y+h,z-v);
  }
  function shop(x:number,z:number,a:number,i:number) {
    const s=Math.sin(a), c=Math.cos(a);
    panel(x+s*.15,z+c*.15,a,.04,6.55,3.16,i%3===1 ? -0x8f6644:0x425862);
    b.glazing(6.55,i);
    const cloth=[0x19565a,0x954b2a,0xbf873d,trim][i%4];
    // The canopy's outside face, sloped roof and pier are visible from the drive.
    b.quad(cloth,x-3.5*c,3.84,z+3.5*s,x+3.5*c,3.84,z-3.5*s,
      x+3.5*c+1.49*s,3.43,z-3.5*s+1.49*c,x-3.5*c+1.49*s,3.43,z+3.5*s+1.49*c);
    panel(x+s*1.49,z+c*1.49,a,3.229,7,.201,cloth);
    panel(x+s*1.49,z+c*1.49,a,3.16,6.95,.069,0xf2c190);
    panel(x+3.54*c+.91*s,z-3.54*s+.91*c,a,-.1,.72,3.75,stone);
    panel(x+3.19*c+.46*s,z-3.19*s+.46*c,a+Math.PI/2,-.1,.9,3.75,trim);
  }
  // the name as strokes of light, the walking page's hand (sportsbar/tex.ts), sharp at any distance
  function script(at:(u:number,y:number)=>number[],cap:number) {
    const [nx,ny]=SCRIPT_NIB;
    for(const l of scriptLines(BAR_SIGN)) for(let i=0;i+3<l.length;i+=2) {
      const p=(k:number,s:number)=>at(cap*(l[k]+s*nx*.68),cap*(l[k+1]+s*ny*.68));
      b.quad(-0xfff6e2,...p(i,-1),...p(i,1),...p(i+2,1),...p(i+2,-1));
    }
  }
  for(let i=0;i<7;i++) shop(-6611.8-7.75*i,-9404.2-.06*i,0,i);
  for(let i=3;i<7;i++) shop(-6615.5-(i+.5)*7.1,-9351.5-(i+.5)*22/7,rotation,i+2);

  // The on-foot venue wraps around the tip of the strip. The two doors
  // open onto its north parking court and south patio, not onto Claudina.
  const face=(u:number,v:number,y:number,w:number,h:number,color:number)=>{
    const [x,z]=arm(u,v);
    panel(x,z,rotation,y,w,h,color);
  };
  const piece=(u:number,v:number,y:number,w:number,h:number,d:number,color:number)=>{
    const [x,z]=arm(u,v);
    curb(b,x,y,z,w,h,d,rotation,color);
  };
  face(18.24,16.61,0,23.5,5.4,0x17151b); b.clear(4);
  // the walking page's courtyard wall: ledgestone to the knee, the timber slats, and the lit board (a cream line round
  // it, the arrow to the door on the left, the name in our own script on the right)
  for(const [u,w] of [[6.65,.8],[19.45,21]]) { face(u,16.68,0,w,.9,0x8d7961); b.uplight(16,5); }
  for(const u of [10.05,24.82,26.2]) for(let i=0;i<5;i++) face(u+i*.22,16.74,.99,.122,3.08,i%2?0x875338:0xa06a43);
  face(15,-.48,0,30,5.4,black);
  face(5.1,-.54,.39,9.55,2.62,-0x52737a);
  b.glazing(9.55,4);
  face(21,-.54,.39,16.2,2.62,-0x685444);
  b.glazing(16.2,1);
  for(const [u,v] of [[7.75,16.7],[10.9,-.65]]) {
    face(u,v,0,2.12,2.8,0x121415);
    for(const side of [-1,1]) {
      const sign=Math.sign(v);
      face(u+side*.455,v+sign*.034,.43,.82,2.19,-0x547987);
      b.uplight(9,42);
      face(u+side*.12,v+sign*.06,.91,.06,.58,0xecba69);
      face(u+side*1.28,v+sign*.12,2.21,.19,.51,-0xffdd96);
    }
  }
  piece(7.75,17.23,3.09,3.22,.22,1.33,black);
  face(7.75,17.9,2.94,2.77,.082,-0xffcb86);
  piece(18,16.74,3.8,10.2,3.12,.18,0x141315);
  for(const [y,w,h,u] of [[2.3,9.86,.05,18],[5.25,9.86,.05,18],[2.3,.05,3,13.09],[2.3,.05,3,22.91],[2.7,.03,2.2,16.22]]) face(u,16.86,y,w,h,-0xb9ab90);
  face(14.72,16.87,4.03,1.76,.19,-0xf3e9d2);
  for(const s of [-1,1]) {
    const at=(u:number,y:number)=>{const [x,z]=arm(u,16.87);return [x,y,z];};
    b.quad(-0xf3e9d2,...at(13.72,4.125),...at(13.98,4.125),...at(14.36,4.125+s*.56),...at(14.18,4.125+s*.7));
  }
  script((u,y)=>{const [x,z]=arm(19.54+u,16.9);return [x,3.71+y,z];},.775);
  piece(11.3,-3.84,0,2.4,.25,7.5,0xcdbfab);
  piece(21.2,-2.96,0,17.4,.25,5.37,0x9e7f6b);
  face(22.29,-5.5,0,15.34,1.17,0x74482f);
  face(22.29,-5.5,1.17,15.34,.09,0x201d21);
  for(const u of [12.5,19.8,29.9]) face(u,-5.45,0,.14,3.18,black);
  for(const [u,v] of PATIO_TABLES) {
    const top=(i:number,j:number)=>{const [x,z]=arm(u+i*.53,v+j*.53);return [x,.86,z];};
    b.quad(0xae773b,...top(-1,-1),...top(-1,1),...top(1,1),...top(1,-1));
    face(u,v,.12,.19,.68,black);
    for(const side of [-1,1]) face(u+side*.5,v-.68,.52,.42,.58,black);
  }
  for(let i=0;i<=20;i++) face(12.7+i*.84,-5.46,3.11-.24*Math.abs(Math.sin(i*Math.PI/10)),.13,.16,-0xffcf70);

  const f=(s:number,d:number,y:number,w:number,h:number,colour:number)=>{
    const [x,z]=front(s,d);
    panel(x,z,angle,y,w,h,colour);
  };
  f(8.86,.08,0,17.93,5.4,black);
  f(8.86,.14,5.37,18,.12,trim);
  script((s,y)=>{const [x,z]=front(8.86+s,.24);return [x,4.34+y,z];},.786);
  f(4.99,.11,.49,9.7,2.82,-0x627785);
  b.glazing(9.7,1);
  for (const s of [0.16,2.51,4.96,7.41,9.86]) f(s,.16,0,.16,3.48,black);
  f(13.92,.17,.7,6.1,2.49,0x38353a);
  f(13.92,.22,1.89,4.76,.114,-0xecba69);
  curb(b,-6614.34,.005,-9342.45,18.1,.18,3.27,angle,0xc4b69e);
  for(const s of [3.1,17.0]) {
    const [x,z]=front(s,2.4);
    curb(b,x,.47,z,1.2,.84,.66,angle,0xb96342);
    curb(b,x,1.07,z,1.28,.53,.74,angle,0x758445);
  }
  // Retain the cantina's two stone pillars, shield and illuminated open board.
  const [x,z]=pylon;
  for(const side of [-1,1]) {
    const u=x+side*1.42*Math.cos(rotation), v=z-side*1.42*Math.sin(rotation);
    curb(b,u,1.24,v,0.9,2.66,0.9,rotation,stone);
    curb(b,u,5.55,v,0.27,6.1,0.26,rotation,black);
  }
  curb(b,x,5.51,z,2.9,6.25,0.22,rotation,black);
  curb(b,x,7.3,z,2.65,2.28,0.26,rotation,0xe9d3a0);
  // Across the road, the low substation wall and narrow cypress row.
  curb(b,-6587.5,1.08,-9338.8,0.46,2.35,75.5,0,0xc1aa8d);
  curb(b,-6587.5,2.28,-9338.8,0.6,0.14,75.5,0,0xeadabd);
  for(let i=0;i<13;i++) {
    panel(-6587.93,-9375+i*6,-Math.PI/2,-.1,.76,2.54,0xdac4ab);
    b.tone(.6,.6,1.01,1.01);
    const x=-6584.2,z=-9373+i*5.61,h=7.1+(i*5%7)*0.62;
    const ring=(y:number,r:number)=>Array.from({length:4},(_,j)=>
      [x+r*Math.sin(j*Math.PI*.5),y,z+r*Math.cos(j*Math.PI*.5)]).flat();
    const faces:number[]=[];
    for(let j=0;j<4;j++) {
      const k=(j+1)%4;
      faces.push(j,k,k+4,j,k+4,j+4,j+4,k+4,8);
    }
    b.patch(i%2 ? 0x536337 : 0x475632,faces,[...ring(0,1.38),...ring(.69*h,1),x+.18,h,z],
      [.38,.47,.56,.41,.91,1,.86,.97,1.31]);
  }
}

// Two reserved cells on the same 1024 px texture as the street names.
// The side posts and door geometry stay in the vertex-colour batch.
export function paintCantina(c:CanvasRenderingContext2D) {
  c.save();
  c.translate(512,920);
  c.textAlign='center'; c.textBaseline='middle';
  c.fillStyle='#1b1c20'; c.fillRect(0,0,512,40);
  c.fillStyle='#fff1cf'; c.font='italic bold 25px Georgia, serif';
  c.fillText(BAR_SIGN,128,14,228);
  c.font='bold 9px sans-serif'; c.fillText('S P O R T S   B A R   &   C A N T I N A',128,31,225);
  c.translate(256,0);
  c.fillStyle='#ffedc8';
  c.beginPath();c.moveTo(5,6);c.lineTo(24,2);c.lineTo(43,6);c.lineTo(43,33);
  c.lineTo(24,38);c.lineTo(5,33);c.closePath();c.fill();
  c.fillStyle='#27212a';c.font='italic bold 12px Georgia, serif';
  c.fillText('Vega &',24,12,33); c.fillText('Vinnie’s',24,23,33);
  c.font='bold 5px sans-serif'; c.fillText('CANTINA',24,31);
  c.fillStyle='#ffde9c'; c.fillRect(64,0,192,40);
  c.fillStyle='#24201d'; c.font='bold 30px sans-serif';c.fillText('OPEN',160,21);
  c.restore();
}

export function cantinaSigns(pos:number[],uv:number[]) {
  function board(x:number,z:number,a:number,y:number,w:number,h:number,u:number,pixels:number,top=921) {
    for (const i of [0,3,2,0,2,1]) {
      const right=i===1 || i===2, across=(right ? 0.5 : -0.5)*w;
      pos.push(x+across*Math.cos(a),y+(i<2 ? 0.5 : -0.5)*h,z-across*Math.sin(a));
      uv.push((u+(right ? pixels-1 : 1))/1024,1-(i<2 ? top : 959)/1024);
    }
  }
  // (under each script name, its line only: the name itself is built of light in cantina())
  const [courtX,courtZ]=arm(19.54,16.88);
  board(courtX,courtZ,rotation,2.84,5.7,.42,512,256,945);
  const [x,z]=front(8.86,0.22);
  board(x,z,angle,3.92,6.6,.48,512,256,945);
  for(const a of [rotation,rotation+Math.PI]) {
    const u=pylon[0]+0.16*Math.sin(a), v=pylon[1]+0.16*Math.cos(a);
    board(u,v,a,7.3,2.72,2.47,768,48);
    board(u,v,a,5.26,2.64,0.6,832,192);
  }
}

// Fixed kerb positions, facing the driver on Katella, Anaheim Way, then
// either approach on Claudina. Use the cantina's existing sign lettering.
// The post and reflective arrow stay in the road draw, the face in the
// street-name draw. No per-marker texture, mesh or update loop.
export const COURT_GUIDES = [
  { x:-6548.64, z:-9232.85, approach:-1.580, turn: 1 },
  { x:-6579.88, z:-9251.20, approach:-2.399, turn: 1 },
  { x:-6590.52, z:-9335.07, approach:-3.058, turn:-1 },
  { x:-6600.76, z:-9392.04, approach: 0.013, turn: 1 },
];

export function courtGuidePosts(b:Batch,id:number) {
  for (const {x,z,approach,turn} of COURT_GUIDES) {
    if (id!==key(x,z)) continue;
    const a=approach+Math.PI, c=Math.cos(a), s=Math.sin(a);
    b.box(x,1.82,z,.115,3.86,.115,a,0x7d7e79);
    b.box(x,3.36,z,5.4,1,.14,a,0x242732);
    const pt=(u:number,v:number)=>[x+c*u+s*.085,3.36+v,z-s*u+c*.085];
    b.quad(-0xffdea6,...pt(-2.67,-.46),...pt(2.67,-.46),...pt(2.67,-.40),...pt(-2.67,-.40));
    const tip=2.12+turn*.41, base=2.12-turn*.015;
    b.quad(-0xffdea6,...pt(1.78,-.085),...pt(2.46,-.085),...pt(2.46,.085),...pt(1.78,.085));
    b.triangle(-0xffdea6,...pt(base,-turn*.33),...pt(tip,0),...pt(base,turn*.33));
  }
}

export function courtGuideNames(active:Map<number,unknown>,pos:number[],uv:number[]) {
  for (const {x,z,approach} of COURT_GUIDES) {
    if (!active.has(key(x,z))) continue;
    const a=approach+Math.PI,c=Math.cos(a),s=Math.sin(a);
    for (const i of [0,3,2,0,2,1]) {
      const right=i===1 || i===2,u=right ? 1.6 : -2.6;
      pos.push(x+c*u+s*.085,i<2 ? 3.75 : 3.01,z-s*u+c*.085);
      uv.push((right ? 767 : 513)/1024,1-(i<2 ? 921 : 945)/1024);
    }
  }
}
