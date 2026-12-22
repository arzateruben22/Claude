// Server only. Input is the reviewed game map from bake-roads.mjs, never
// client geometry, path IDs or claimed road heights. Work per snapshot is
// bounded by the indexed neighbourhood and a maximum chord length.
export type Position = {x:number; y:number; z:number};
type Ring = number[][]; // inward normals and offsets
export type RoadData = {
  version:number; strips:number[][]; plane?:number[];
  widths?:Record<number,number[]>; // half-width per sample, only on tapers
  rejoins?:(Position & {width:number;targets:(Position & {v:number;main:boolean})[]})[];
  lots?:{border:Ring; obstacles:Ring[]}[];
  walls?:number[]; // barriers with paving on both sides: x, z, x, z and height in cm for each
};
const inside = (p:Position, ring:Ring) => ring.every(([nx,nz,c])=>nx*p.x+nz*p.z>=c);
const CELL = 32, EDGE = 0.35, DECK = 1.25;
/** the furthest one message may move a car, m. The fastest car's longest honest step has to fit (tests/online-server.mjs) */
export const REACH = 120;
const cell = (x:number,z:number) => x + 8192*z;
const valid = (p:Position) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) &&
  Math.abs(p.x)<=60000 && Math.abs(p.z)<=60000 && p.y>=-200 && p.y<=1500;

export class Roads {
  private readonly index = new Map<number,number[]>();
  private readonly walls = new Map<number,number[]>();
  private readonly map: RoadData;
  constructor(map:RoadData) {
    if (map.version!==1 || !map.strips.length ||
        (map.lots && (!Array.isArray(map.lots) || map.plane?.length!==3 || !map.plane.every(Number.isFinite)))) throw new Error('Missing Free Drive road data');
    this.map=map;
    // Each strip holds left and right half-widths in m, then x,y,z in cm.
    // Insert each span into every touched tile including its paved shoulders.
    for (const [id,row] of map.strips.entries()) {
      const r = Math.max(row[0],row[1])+EDGE;
      if (row.length<8 || row.length%3!==2 || !row.every(Number.isFinite) ||
          row[0]<=0 || row[1]<=0 || r>30) throw new Error('Bad road strip');
      const profile=map.widths?.[id];
      if (profile && (profile.length!==(row.length-2)/3 ||
          !profile.every(w=>Number.isFinite(w)&&w>0&&w<=r))) throw Error('Bad road taper');
      for (let i=2; i+5<row.length; i+=3) {
        const x=row[i]/100,z=row[i+2]/100,u=row[i+3]/100,v=row[i+5]/100;
        if (Math.abs(x-u)>10 || Math.abs(z-v)>10 || Math.max(Math.abs(x),Math.abs(z),Math.abs(u),Math.abs(v))>60000)
          throw new Error('Bad road span');
        const right=Math.floor((Math.max(x,u)+r)/CELL), bottom=Math.floor((Math.max(z,v)+r)/CELL);
        for(let a=Math.floor((Math.min(x,u)-r)/CELL); a<=right; ++a)
          for(let b=Math.floor((Math.min(z,v)-r)/CELL); b<=bottom; ++b) {
            const key=cell(a,b);
            let spans=this.index.get(key);
            if (!spans) this.index.set(key,spans=[]);
            spans.push(id,i);
          }
      }
    }
    const walls=map.walls??[];
    if (walls.length%5 || !walls.every(Number.isFinite)) throw Error('Bad barrier');
    for (let i=0; i<walls.length; i+=5) {
      const [x,z,u,v]=walls.slice(i,i+4).map(w=>w/100/CELL);
      for (let a=Math.floor(Math.min(x,u)); a<=Math.max(x,u); ++a) for (let b=Math.floor(Math.min(z,v)); b<=Math.max(z,v); ++b) {
        const key=cell(a,b), here=this.walls.get(key);
        if (here) here.push(i); else this.walls.set(key,[i]);
      }
    }
  }

  /** the line from a to b leaves a road through one of the barriers in this tile. Two metres over or under one, it is not in the way */
  private blocked(at:number,a:Position,b:Position) {
    const all=this.map.walls!;
    for (const i of this.walls.get(at)??[]) {
      const x=all[i]/100, z=all[i+1]/100, dx=all[i+2]/100-x, dz=all[i+3]/100-z;
      const p=dx*(a.z-z)-dz*(a.x-x), q=dx*(b.z-z)-dz*(b.x-x);
      if (p>=0 || q<=0) continue;                  // from its own road's side only
      const t=p/(p-q), u=((a.x+t*(b.x-a.x)-x)*dx+(a.z+t*(b.z-a.z)-z)*dz)/(dx*dx+dz*dz);
      if (Math.abs(u-.5)<=.52 && Math.abs(a.y+t*(b.y-a.y)-all[i+4]/100)<=2) return true;
    }
    return false;
  }

  covers(p:Position):boolean {
    if (!valid(p)) return false;
    const {lots,plane}=this.map;
    if (lots && plane && Math.abs(p.y-plane[0]-plane[1]*p.x-plane[2]*p.z)<=DECK) {
      for (const lot of lots) {
        if (inside(p,lot.border)) return !lot.obstacles.some(box=>inside(p,box));
      }
    }
    const spans=this.index.get(cell(Math.floor(p.x/CELL),Math.floor(p.z/CELL)));
    if (!spans) return false;
    for (let j=0; j<spans.length; j+=2) {
      const row=this.map.strips[spans[j]], i=spans[j+1];
      const dx=row[i+3]-row[i], dz=row[i+5]-row[i+2], len2=dx*dx+dz*dz;
      if (!len2) continue;
      const x=p.x*100-row[i], z=p.z*100-row[i+2];
      const t=Math.max(0,Math.min(1,(dx*x+dz*z)/len2));
      if (Math.abs(p.y*100-row[i+1]-t*(row[i+4]-row[i+1]))>DECK*100) continue;
      const widths=this.map.widths?.[spans[j]], k=(i-2)/3;
      const width=((widths ? widths[k]+t*(widths[k+1]-widths[k]) : row[dx*z-dz*x>0 ? 1 : 0])+EDGE)*100;
      const ex=x-t*dx, ez=z-t*dz;
      if (ex*ex+ez*ez<=width*width) return true;
    }
    return false;
  }

  // A Reset moves 5 m onto the nearest lane on the same paved strip.
  // One snapshot of travel may have elapsed since the last trusted pose.
  // An automatic rejoin can go further, but only from a baked terminal to
  // one of its own landing points, with the game's exact placement speed.
  reset(a:Position & {v?:number}, b:Position & {v?:number}):boolean {
    if (!this.covers(a) || !this.covers(b)) return false;
    const speed=Math.abs(a.v??0), restart=b.v??0;
    if (!Number.isFinite(speed+restart) || restart<0 || restart>25) return false;
    const distance=Math.hypot(a.x-b.x,a.z-b.z);
    if (restart<=3.5 && distance<=Math.min(24,9+.11*speed) && this.permits(a,b)) return true;
    for (const gate of this.map.rejoins??[]) {
      if (Math.hypot(gate.x-a.x,gate.z-a.z)>gate.width+2+Math.min(17,speed*.11) ||
          Math.abs(gate.y-a.y)>2) continue;
      for (const target of gate.targets) {
        const tolerance=target.main?gate.width+3:3;
        if (Math.hypot(target.x-b.x,target.z-b.z)<=tolerance && Math.abs(target.y-b.y)<=1 &&
            (target.v===25 || Math.abs(target.v-restart)<=3.5)) return true;
      }
    }
    return false;
  }

  // The session additionally enforces elapsed time, acceleration and speed.
  // Even two plausible endpoints cannot jump a gap between carriageways,
  // cut a corner across the infield, or change decks at an overpass.
  // The whole line is measured, not points along it: the stretches each strip covers have to join up from one end to the
  // other, so nothing is too thin to stop it (the median's barrier, a planted divider half a metre thick).
  permits(a:Position,b:Position):boolean {
    if (!valid(a) || !valid(b)) return false;
    const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z, length=Math.hypot(dx,dz);
    if (length>REACH || Math.abs(dy)>1+length*.35 || !this.covers(a) || !this.covers(b)) return false;
    const found:number[]=[];                       // start, end, start, end: shares of the line that are paved
    const {lots,plane}=this.map;
    if (lots && plane) {
      const over=(p:Position)=>p.y-plane[0]-plane[1]*p.x-plane[2]*p.z, up=over(a), down=over(b);
      for (const lot of lots) {
        const pad=new Stretch();
        pad.above(up+DECK,down+DECK); pad.above(DECK-up,DECK-down);
        pad.within(lot.border,a,b);
        if (pad.empty) continue;
        for (const box of lot.obstacles) {
          const hit=new Stretch(pad).within(box,a,b);
          if (hit.to>hit.from) return false;
        }
        found.push(pad.from,pad.to);
      }
    }
    // Every tile the line passes over, a column at a time.
    const first=Math.floor(Math.min(a.x,b.x)/CELL), last=Math.floor(Math.max(a.x,b.x)/CELL);
    for (let i=first;i<=last;i++) {
      const t0=dx ? clamp((i*CELL-a.x)/dx) : 0, t1=dx ? clamp(((i+1)*CELL-a.x)/dx) : 1, z0=a.z+t0*dz, z1=a.z+t1*dz;
      const far=Math.floor((Math.max(z0,z1)+1e-6)/CELL);
      for (let j=Math.floor((Math.min(z0,z1)-1e-6)/CELL);j<=far;j++) {
        const spans=this.index.get(cell(i,j));
        if (this.blocked(cell(i,j),a,b)) return false;
        if (spans) for (let k=0;k<spans.length;k+=2) this.paved(spans[k],spans[k+1],a,b,found);
      }
    }
    return joined(found,length);
  }

  /** the stretches of the line from a to b that one span of a strip covers, by the same measure as covers() */
  private paved(id:number,i:number,a:Position,b:Position,found:number[]) {
    const row=this.map.strips[id], widths=this.map.widths?.[id], k=(i-2)/3;
    const x=row[i]/100, z=row[i+2]/100, dx=row[i+3]/100-x, dz=row[i+5]/100-z, len=Math.hypot(dx,dz);
    if (!len) return;
    const ux=dx/len, uz=dz/len, ax=a.x-x, az=a.z-z, bx=b.x-x, bz=b.z-z;
    // Along the span and across it, at both ends of the line. Most spans in a tile are nowhere near.
    const s0=ax*ux+az*uz, s1=bx*ux+bz*uz, c0=az*ux-ax*uz, c1=bz*ux-bx*uz;
    const reach=Math.max(row[0],row[1])+EDGE;
    if (Math.min(c0,c1)>reach || Math.max(c0,c1)<-reach || Math.min(s0,s1)>len+reach || Math.max(s0,s1)<-reach) return;
    const y0=row[i+1]/100, y1=row[i+4]/100;
    for (const side of [0,1]) {
      const from=(widths?.[k] ?? row[side])+EDGE, to=(widths?.[k+1] ?? row[side])+EDGE, sign=side ? 1 : -1;
      const half=new Stretch().above(sign*c0,sign*c1);
      if (half.empty) continue;
      // Between the two points the edge runs straight from one width to the other.
      const lane=new Stretch(half).above(s0,s1).above(len-s0,len-s1);
      const edge=(s:number,c:number)=>from+(to-from)*s/len-sign*c, deck=(s:number,y:number)=>y-y0-(y1-y0)*s/len;
      lane.above(edge(s0,c0),edge(s1,c1)).above(DECK+deck(s0,a.y),DECK+deck(s1,b.y)).above(DECK-deck(s0,a.y),DECK-deck(s1,b.y));
      if (!lane.empty) found.push(lane.from,lane.to);
      // Past either point the paving is round.
      for (const [w,s,t,y] of [[from,-s0,-s1,y0],[to,s0-len,s1-len,y1]]) {
        const cap=new Stretch(half).above(s,t).above(DECK+a.y-y,DECK+b.y-y).above(DECK-a.y+y,DECK-b.y+y).round(s,c0,t,c1,w);
        if (!cap.empty) found.push(cap.from,cap.to);
      }
    }
  }
}

const clamp=(t:number)=>Math.max(0,Math.min(1,t));
/** a part of a line, as shares of its length. Every condition is straight along the line, so each one only cuts an end off */
class Stretch {
  from:number; to:number;
  constructor(of?:Stretch) { this.from=of?.from??0; this.to=of?.to??1; }
  get empty() { return this.from>this.to; }
  /** where a value that goes evenly from p to q is not below zero */
  above(p:number,q:number) {
    if (p<0 && q<0) this.to=-1;
    else if (p<0) this.from=Math.max(this.from,p/(p-q));
    else if (q<0) this.to=Math.min(this.to,p/(p-q));
    return this;
  }
  within(ring:Ring,a:Position,b:Position) {
    for (const [nx,nz,c] of ring) this.above(nx*a.x+nz*a.z-c,nx*b.x+nz*b.z-c);
    return this;
  }
  /** inside a circle of radius r round 0,0, going from (p,q) to (u,v) */
  round(p:number,q:number,u:number,v:number,r:number) {
    const e=u-p, f=v-q, A=e*e+f*f, B=p*e+q*f, C=p*p+q*q-r*r;
    if (A<1e-12) { if (C>0) this.to=-1; return this; }
    const D=B*B-A*C;
    if (D<0) this.to=-1;
    else { this.from=Math.max(this.from,(-B-Math.sqrt(D))/A); this.to=Math.min(this.to,(-B+Math.sqrt(D))/A); }
    return this;
  }
}
/** the stretches reach from one end to the other. A millimetre is arithmetic, not a gap */
function joined(found:number[],length:number) {
  const slack=.001/Math.max(length,.001);
  let end=0;
  for (let more=true; more && end<1-slack;) {
    more=false;
    for (let i=0;i<found.length;i+=2) if (found[i]<=end+slack && found[i+1]>end) { end=found[i+1]; more=true; }
  }
  return end>=1-slack;
}
