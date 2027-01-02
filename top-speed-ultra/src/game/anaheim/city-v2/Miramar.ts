import { visitor } from './Forecourt';
import type { Batch } from '../StreetMesh';
import { letters } from './Lettering';
import { edge, type Lot, Wall } from './Wall';

const sand=0xe6c69d, cedar=0x995c39, brass=0xe1ad65, teal=0x245856;
function panel(w:Wall,l:number,r:number,a:number,d:number,y:number,color:number) {
  w.b.quad(color,w.X(l,a),y,w.Z(l,a),w.X(l,d),y,w.Z(l,d),w.X(r,d),y,w.Z(r,d),w.X(r,a),y,w.Z(r,a));
}

// The two short wings share a clipped corner. The new roof sits above
// the existing window heads, below the balconies. Its face points across
// the junction while the original lobby and entrance remain on Orangewood.
function veranda(b:Batch,south:Wall,east:Wall) {
  const W=south.width,D=east.width,reach=3.64,cut=1.65;
  const point=(w:Wall,u:number,d:number)=>[w.X(u,d),w.Z(u,d)];
  const rim=[point(south,.12,0),point(south,.12,reach),point(south,W-cut,reach),
    point(east,cut,reach),point(east,D-.12,reach),point(east,D-.12,0),point(east,0,0)];
  const at=(i:number,y:number)=>[rim[i][0],y,rim[i][1]];
  for(const y of [3.2,3.67]){
    const color=y===3.2?cedar:0xb69c7c;
    b.quad(color,...at(0,y),...at(1,y),...at(2,y),...at(6,y));
    b.triangle(color,...at(6,y),...at(2,y),...at(3,y));
    b.quad(color,...at(6,y),...at(3,y),...at(4,y),...at(5,y));
  }
  for(let i=0;i<5;i++) {
    const strip=(a:number,h:number,color:number)=>b.quad(color,...at(i,a),...at(i+1,a),...at(i+1,h),...at(i,h));
    strip(3.2,3.29,0x674431);
    strip(3.29,3.58,sand);
    strip(3.58,3.67,brass);
  }
  const sign=new Wall(b,rim[2][0],rim[2][1],rim[3][0],rim[3][1]);
  const m=sign.width*.5;
  sign.box(m,4.23,-.16,sign.width,1.12,.32,teal);
  sign.box(m,4.82,-.16,sign.width+.09,.08,.4,brass);
  letters(b,'MIRAMAR INN',sign.X(m,.022),4.23,sign.Z(m,.022),sign.a,sign.width-.87,.75,0xffe2aa);
  // Square piers frame a grille of vertical timber and a small opal lamp.
  for(const w of [south,east]) {
    for(const u of [w.width*.25,w.width*.75]) {
      w.box(u,1.55,2.94,.56,3.31,.54,0xd6ac83);
      w.face(u-.205,u+.205,.29,3.19,3.218,0x6e4130);
      w.box(u,2.18,3.27,.165,.56,.14,0x574338);
      w.face(u-.068,u+.068,1.96,2.4,3.352,-0xffdb98);
      b.near(()=>{
        for(const k of [-.16,.16])w.face(u+k-.027,u+k+.027,.29,3.19,3.235,cedar);
      });
    }
    for(const u of [w.width*.16,w.width*.5,w.width*.84]){
      panel(w,u-.16,u+.16,1.48,1.8,3.189,-0xffdea0);
      b.lamps.push({x:w.X(u,1.64),z:w.Z(u,1.64)});
    }
    w.face(0,w.width,3.12,3.2,.021,0x684834);
    w.face(0,w.width,3.67,5.43,.022,0xc49673);
    b.tone(.43,.43,.94,.94);
  }
}

// Fold each blue-green leaf along a raised spine, with taller leaves
// inside the rosette. Both halves share the tip and root in the bed.
function bed(w:Wall,u:number,d:number,width:number,h:number,n:number) {
  const b=w.b;
  w.box(u,h*.5-.09,d,width,h+.12,1.1,0xbe845c);
  w.box(u,h-.04,d,width+.09,.08,1.19,sand);
  panel(w,u-width/2+.09,u+width/2-.09,d-.46,d+.46,h+.009,0x634533);
  for(let i=0;i<n;i++){
    const a=u+width*((i+.5)/n-.5),x=w.X(a,d),z=w.Z(a,d),base=h+.011;
    for(let k=0;k<8;k++) {
      const ang=2.4*k+i+d,s=Math.sin(ang),c=Math.cos(ang);
      const length=.41+.11*Math.sin(ang*1.71),r=k<6?length:.22;
      const top=base+(k<6?.42:.78)+.09*Math.cos(i+ang);
      const tip=[x+s*r,top,z+c*r],fold=[x+s*.11,base+.27,z+c*.11];
      for(const side of [-1,1]){
        const p=side*.135;
        b.triangle(side===1?0x729369:0x3b6951,x+c*p,base,z-s*p,...fold,...tip);
      }
      b.triangle(0x37573e,x-c*.135,base,z+s*.135,x+c*.135,base,z-s*.135,...fold);
    }
  }
}

function court(w:Wall) {
  const u=2.23,d=4.95,b=w.b;
  // A café table on the Harbor side. Let the low garden wall double
  // as a seat back. Leave a clear aisle inside the colonnade.
  w.box(u,.75,d,1.2,.08,.81,cedar);
  w.box(u,.37,d,.17,.81,.17,0x654a3c);
  w.box(u,1.7,d,.053,1.86,.053,0x82624a);
  for(const side of [-1,1]) {
    w.box(u,.195,d+.86*side,1.03,.46,.29,0x84604b);
    w.box(u,.465,d+.86*side,1.56,.107,.43,0xe2ac76);
  }
  const x=w.X(u,d),z=w.Z(u,d);
  const brim=(i:number,y:number)=>[x+1.19*Math.cos(i*Math.PI/4),y,z+1.19*Math.sin(i*Math.PI/4)];
  for(let i=0;i<8;i++) {
    const cloth=i%2?0xf1d7ad:0xb45535;
    b.triangle(cloth,x,2.61,z,...brim(i,2.24),...brim(i+1,2.24));
    b.quad(cloth,...brim(i,2.24),...brim(i,2.13),...brim(i+1,2.13),...brim(i+1,2.24));
  }
}

// The prepared shell is static. Put these records on the destination tile
// exactly once, whether the hotel was built in advance or on arrival.
export function miramarGuests(b:Batch,lot:Lot) {
  const east=edge(b,lot,8),south=edge(b,lot,9),lobby=edge(b,lot,lot.front);
  const lamp:[number,number]=[east.X(east.width*.16,1.64),east.Z(east.width*.16,1.64)];
  // A conversation just inside the corner canopy and a guest following
  // the southern colonnade. The posts are at 2.94 m and the walk at 1.5 m.
  visitor(b,east.X(.76,1.89),east.Z(.76,1.89),-.012,east.a+1.25,43,{pose:'talk',lamp});
  visitor(b,east.X(2.09,2.21),east.Z(2.09,2.21),-.012,east.a-1.72,30,{pose:'look',lamp});
  visitor(b,south.X(1.36,1.5),south.Z(1.36,1.5),-.012,south.a+Math.PI/2,25,
    {walk:9.85,bag:'tote',lamp:[south.X(south.width*.5,1.64),south.Z(south.width*.5,1.64)]});
  // Off to one side of reception, leaving the path to the doors open.
  const u=lobby.width*.5+2.53;
  visitor(b,lobby.X(u,1.77),lobby.Z(u,1.77),-.02,lobby.a-.58,46,
    {pose:'phone',lamp:[lobby.X(lobby.width*.5,1.4),lobby.Z(lobby.width*.5,1.4)]});
}

export function miramar(b:Batch,lot:Lot,ultra:boolean) {
  if(!ultra)return;
  const south=edge(b,lot,9),east=edge(b,lot,8),lobby=edge(b,lot,lot.front);
  veranda(b,south,east);
  // Estimated sand-coloured paving on the inside of the existing verge.
  // At the south lobby the path meets the gap between the planted beds.
  const span=south.width+7.36;
  south.box(span*.5,-.074,3.25,span,.1,6.5,0xccad86);
  east.box(east.width*.5,-.074,3.68,east.width,.1,7.36,0xccad86);
  // Resolve the slight change of bearing where the two slabs meet.
  b.triangle(0xccad86,east.x,-.024,east.z,east.X(0,7.36),-.024,east.Z(0,7.36),south.X(span,0),-.024,south.Z(span,0));
  south.box(south.width-6.72,-.085,9.49,3.07,.1,5.98,0xd8be99);
  lobby.box(lobby.width*.5-.01,-.074,1.73,lobby.width-.02,.1,3.46,0xb99a76);
  lobby.box(lobby.width*.5,-.085,8.26,3.35,.1,9.6,0xd8be99);
  for(const w of [south,east]){
    panel(w,0,w.width,0,3.35,-.016,0xba9770);
    b.tone(.43,.91,.91,.43);
  }
  court(east);
  bed(east,3.62,6.68,4.74,.68,4);
  bed(east,7.96,6.68,3.76,.41,3);
  bed(south,11.52,5.32,3.8,.51,3);
  for(const side of [-1,1])bed(lobby,lobby.width*.5+side*2.64,3.92,1.24,.56,1);
  b.near(()=>{
    for(let i=1;i<7;i++){
      const d=3.46+i*1.37;
      panel(lobby,lobby.width*.5-1.65,lobby.width*.5+1.65,d-.012,d+.012,-.028,0x917452);
    }
    for(const w of [south,east])for(let i=1;i<10;i++){
      const x=w.width*i/10;
      panel(w,x-.013,x+.013,.01,6.49,-.012,0x917452);
    }
  });
}
