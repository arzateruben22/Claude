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
  permits(a:Position,b:Position):boolean {
    if (!valid(a) || !valid(b)) return false;
    const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z, length=Math.hypot(dx,dz);
    if (length>REACH || Math.abs(dy)>1+length*.35) return false;
    const n=Math.max(1,Math.ceil(length));
    for (let i=0; i<=n; ++i) {
      const t=i/n;
      if (!this.covers({x:a.x+t*dx,y:a.y+t*dy,z:a.z+t*dz})) return false;
    }
    return true;
  }
}
