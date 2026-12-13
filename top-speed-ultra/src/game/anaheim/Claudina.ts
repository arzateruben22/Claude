// A streetside version of the cantina. Coordinates in metres from sportsbar-slice,
// building 61, its court and the frontage in onfoot/venues/sportsbar/{def,outside}.
// Keep this in the district batch so driving past doesn't load the on-foot venue.
import type { Batch } from './StreetMesh';
import { key } from './StreetGraph';

export const CLAUDINA = key(-6621.5,-9342.6);
const angle=Math.atan2(17.7,1), sn=Math.sin(angle), cs=Math.cos(angle);
const front=(along:number,out:number)=>[-6616.5+cs*along+sn*out,-9333.8-sn*along+cs*out];
// Frame (4,−16.3) on the patio side. The stone piers face the freeway and the patio.
const pylon=[-6626.906,-9320.63], rotation=Math.atan2(0.4151,-0.9098);
const outline=[[-6607.6,-9404.2],[-6665.7,-9404.7],[-6665.2,-9373.5],[-6615.5,-9351.5],
  [-6616.5,-9333.8],[-6684.6,-9365.8],[-6684.1,-9420],[-6607.4,-9421.9]];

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
  b.quad(0x5a5756,-6666,-0.092,-9405,-6666,-0.092,-9373,-6601.5,-0.092,-9366.7,-6601.5,-0.092,-9405);
  b.quad(0x635e5a,-6666,-0.092,-9374,-6616.3,-0.092,-9333.6,-6603.8,-0.092,-9359,-6601.5,-0.092,-9366.7);
  b.quad(0x635e5a,-6616.4,-0.092,-9333.7,-6614.1,-0.092,-9322.7,-6603.8,-0.092,-9359,-6615.5,-0.092,-9351.5);
  // The dark apron meets the outside edge of the sidewalk at both drives.
  b.quad(0x64615f,-6603.8,-0.091,-9359,-6614.1,-0.091,-9322.7,-6600.9,-0.091,-9322.7,-6599,-0.091,-9359);
  b.quad(0x64615f,-6601.5,-0.091,-9402,-6601.5,-0.091,-9366.7,-6599,-0.091,-9366.7,-6599,-0.091,-9402);
  // The arcade turns into the parking court along the diagonal wall.
  const heading=Math.atan2(22,-49.7);
  for (let i=0;i<7;i++) {
    const x=-6615.5-(i+0.5)*7.1,z=-9351.5-(i+0.5)*22/7;
    b.box(x+0.11,1.65,z-0.25,6.1,3.42,0.67,heading,-0x62808b,i%3===0?42:13);
    b.box(x+0.28,3.49,z-0.63,6.87,0.42,1.57,heading,trim);
    b.box(x+0.27,3.21,z-0.6,2.6,0.11,0.49,heading,-0xffd689);
    b.box(x+0.34,1.65,z-0.76,0.15,3.43,0.26,heading,trim);
    b.box(x+3.29,1.67,z+0.95,0.72,3.53,1.31,heading,stone);
  }
  // Walkway and alternating parking bays. The blue row adjoins the accessible entrance.
  b.box(-6619.5,0,-9384.8,33,0.16,1.8,0,0xcbbfa8);
  for (let i=0;i<17;i++) {
    const x=-6659.35+i*2.75;
    b.pad(x,-9399.6,0.11,5.4,0,0xe5dfcf);
    if (i>11 && i<16) b.pad(x,-9369.1,2.48,5.3,0,0x3d7196);
  }
  for (let i=0;i<7;i++) {
    const x=-6611.8-7.75*i;
    b.box(x,1.6,-9404,6.3,3.25,0.52,0,i%3===1 ? -0x574638 : 0x34424a);
    b.box(x,3.55,-9403.8,7.1,0.37,1.16,0,trim);
    b.box(x+3.49,1.24,-9403.97,0.73,2.5,1.2,0,stone);
  }
  const f=(s:number,d:number,y:number,w:number,h:number,depth:number,colour:number,glow=255)=>{
    const [x,z]=front(s,d);
    b.box(x,y,z,w,h,depth,angle,colour,glow);
  };
  f(8.86,0.12,4.41,17.94,2.02,0.7,black);
  f(8.86,0.18,5.45,18,0.13,0.73,trim);
  f(8.85,0.12,1.92,17.7,2.83,0.29,-0x849dab,28);
  f(8.85,0.18,0.39,17.7,0.91,0.53,stone);
  for(const s of [0.2,2.8,5.6,8.4,11,13.2,15.5,17.45]) f(s,0.29,1.78,0.17,3.55,0.3,black);
  for(const s of [12.12,14.34]) {
    f(s,0.36,1.54,2.11,3.02,0.18,black);
    f(s,0.47,1.64,1.79,2.54,0.09,-0x8a9fa7,45);
    f(s,0.53,2.44,1.8,0.082,0.09,black);
    f(s,0.54,0.59,1.84,0.48,0.08,trim);
    f(s+0.68,0.53,1.31,0.08,0.55,0.07,0xedc784);
  }
  f(8.8,1.49,0.005,18.1,0.18,3.2,-0xc4b69e,18);
  f(8.8,3.14,0.04,18.1,0.13,0.14,0xe9dcca);
  f(5,1.25,0.03,10,0.22,2.6,0x938675);
  f(5,1.25,3.31,10.3,0.29,2.91,black);
  f(5,2.3,0.55,10,1.04,0.48,-0xb56842,12);
  f(5,2.3,1.2,10,0.63,0.59,-0x728047,9);
  f(5,2.6,1.48,10,0.091,0.14,-0xfad299,32);
  for(const s of [1.4,3.7,6.3,8.6]) {
    f(s,0.97,2.62,0.58,0.14,0.35,-0xffce70);
    f(s,0.97,2.92,0.06,0.49,0.06,trim);
  }
  for(const s of [10.05,16.82]) {
    f(s,0.78,2.68,0.36,0.68,0.29,black);
    f(s,0.96,2.68,0.25,0.48,0.15,-0xffdc87);
    f(s,1.55,0.5,0.91,0.88,0.83,-0xb96342,15);
    f(s,1.55,0.92,0.99,0.15,0.91,0xe49c72);
    for(const j of [-1,0,1]) f(s+0.35*j,1.58,1.17,0.41,j?0.77:1.18,0.66,-0x808847,10);
  }
  for (const s of [0.2,5,9.8]) f(s,2.33,1.9,0.16,2.75,0.15,black);
  for(let i=0;i<=12;i++) f(0.27+i*0.79,2.48,3.07-0.17*Math.abs(Math.sin(i*Math.PI/6)),0.117,0.15,0.12,-0xffbc5b);
  for(const s of [11,15.5]) f(s,1.46,0.48,0.12,1.11,0.12,0xae3c22);
  // Retain the cantina's two stone pillars, shield and illuminated open board.
  const [x,z]=pylon;
  for(const side of [-1,1]) {
    const u=x+side*1.42*Math.cos(rotation), v=z-side*1.42*Math.sin(rotation);
    b.box(u,1.24,v,0.9,2.66,0.9,rotation,stone);
    b.box(u,5.55,v,0.27,6.1,0.26,rotation,black);
  }
  b.box(x,5.51,z,2.9,6.25,0.22,rotation,black);
  b.box(x,7.3,z,2.65,2.28,0.26,rotation,0xe9d3a0);
  // Across the road, the low substation wall and narrow cypress row.
  b.box(-6587.5,1.08,-9338.8,0.46,2.35,75.5,0,0xc1aa8d);
  b.box(-6587.5,2.28,-9338.8,0.6,0.14,75.5,0,0xeadabd);
  for(let i=0;i<13;i++) {
    b.box(-6587.5,1.15,-9375+i*6,0.79,2.57,0.76,0,0xdac4ab);
    const x=-6584.2,z=-9373+i*5.61,h=7.1+(i*5%7)*0.62;
    for(let j=0;j<5;j++) {
      const a=j*Math.PI*0.4,c=a+Math.PI*0.4;
      const u=x+Math.sin(a),v=z+Math.cos(a),r=x+Math.sin(c),s=z+Math.cos(c);
      const y=h*0.69;
      b.quad(j%2 ? 0x475c31 : 0x394c31,x+1.38*Math.sin(a),0,z+1.38*Math.cos(a),
        x+1.38*Math.sin(c),0,z+1.38*Math.cos(c),r,y,s,u,y,v);
      b.triangle(j%2 ? 0x607844 : 0x4d6334,u,y,v,r,y,s,x+0.18,h,z);
    }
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
  c.fillText("Vega & Vinnie’s",128,14,228);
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
  function board(x:number,z:number,a:number,y:number,w:number,h:number,u:number,pixels:number) {
    for (const i of [0,3,2,0,2,1]) {
      const right=i===1 || i===2, across=(right ? 0.5 : -0.5)*w;
      pos.push(x+across*Math.cos(a),y+(i<2 ? 0.5 : -0.5)*h,z-across*Math.sin(a));
      uv.push((u+(right ? pixels-1 : 1))/1024,1-(i<2 ? 921 : 959)/1024);
    }
  }
  const [x,z]=front(8.86,0.49);
  board(x,z,angle,4.4,12.1,1.93,512,256);
  for(const a of [rotation,rotation+Math.PI]) {
    const u=pylon[0]+0.16*Math.sin(a), v=pylon[1]+0.16*Math.cos(a);
    board(u,v,a,7.3,2.72,2.47,768,48);
    board(u,v,a,5.26,2.64,0.6,832,192);
  }
}
