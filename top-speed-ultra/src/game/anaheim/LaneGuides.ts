// Overture gives us junctions, carriageway direction and separation, but no
// turn-lane tags in this release. Mark a shared left pocket in the existing
// inner lane only where the directed driving graph supports that movement.
// Never widen a road, close a through lane or add collision geometry here.
import type { Path } from '../world/Path';
import { onGrid } from './GridSigns';
import { STOP, type Approach } from './Signals';
import { key, type Link, type StreetGraph } from './StreetGraph';
import type { Batch } from './StreetMesh';

const ivory = 0xf2efe5;

// A short connector across a divided road must lead out on the far side.
// The near half alone can point against the flow of the intended turn.
function pocket(graph:StreetGraph, road:Link, path:Path) {
  if (path.len < 54 || road.lanes < (road.twoWay ? 4 : 2) || graph.returns.has(path)) return;
  const node=path===road.path() ? road.to : road.from;
  const h=path.heading(path.len);
  let left=false, through=false;
  for (const edge of graph.nodes.get(node) ?? []) {
    if (edge===road || edge.arrival || (edge.from!==node && !edge.twoWay)) continue;
    const turn=edge.path(edge.from!==node), angle=turn.heading(0)-h;
    if (Math.cos(angle)>0.85) through=true;
    if (!edge.label || Math.sin(angle)<0.76 || Math.cos(angle)<-0.58 || graph.returns.has(turn)) continue;
    if (turn.len>=25) { left=true; continue; }
    const next=edge.from===node ? edge.to : edge.from;
    if (graph.nodes.get(next)?.some(out => out!==edge && (out.from===next || out.twoWay) &&
      Math.cos(out.path(out.from!==next).heading(0)-turn.heading(turn.len))>0.85)) left=true;
  }
  return left ? (through ? 'shared' : 'left') : undefined;
}

function arrow(b:Batch, p:Path, d:number, shared:boolean) {
  // Lane coordinates follow even the gentle bends on La Palma. Leave a
  // metre between the arrow and the stop bar and space for the crosswalk.
  const at=(u:number,v:number) => {
    const q=p.at(p.len-STOP-8+u,d+v);
    return [q.x,0.018,q.z];
  };
  b.quad(ivory,...at(0,0.15),...at(2.3,0.15),...at(2.3,0.51),...at(0,0.51));
  b.quad(ivory,...at(2.3,0.15),...at(3,-0.52),...at(3.48,-0.52),...at(2.3,0.51));
  b.triangle(ivory,...at(2.24,-0.52),...at(3.24,-1.39),...at(4.24,-0.52));
  if (shared) {
    b.quad(ivory,...at(2.3,0.51),...at(2.76,0.15),...at(4.48,0.15),...at(4.48,0.51));
    b.triangle(ivory,...at(4.48,-0.36),...at(6.4,0.33),...at(4.48,1.02));
  }
}

// Taper the end of the existing landscaped divider, leaving the crossing
// open. The mouth must be between matching, opposing one-way centrelines.
function nose(b:Batch, graph:StreetGraph, road:Link) {
  const p=road.path(), s=p.len-16, edge=p.at(s,-road.width);
  const paired=graph.near(edge.x,edge.z).find(other => {
    if (other===road || other.twoWay || other.arrival || other.departure || other.label!==road.label) return false;
    const back=other.path(), q=back.project(edge.x,edge.z,back.len/2);
    const gap=-q.d-other.width;
    return gap>1.3 && gap<9 && q.s>4 && q.s<back.len-4 && Math.cos(back.heading(q.s)-edge.h)<-0.94;
  });
  if (!paired) return;
  const width=Math.min(1.75,paired.gap(edge.x,edge.z)*0.45);
  const centre=p.at(s,-road.width-width/2-0.1);
  // Bound all four corners, including where a ramp peels away at a skew.
  if (graph.onReturn(centre.x,centre.z,3) ||
      graph.near(centre.x,centre.z).some(other=>other!==road && other!==paired && other.gap(centre.x,centre.z,true)<3)) return;
  const at=(u:number,v:number,y:number) => {
    const q=p.at(s+u,-road.width-0.1-width*v);
    return [q.x,y,q.z];
  };
  const rim=[at(-2,1,0.026),at(2,0.53,0.026),at(2,0,0.026),at(-2,0,0.026)];
  if (rim.some(([x,,z])=>paired.gap(x,z)<0.12 || road.gap(x,z)<0.04)) return;
  b.quad(0xf8be40,...rim.flat());
  b.quad(0xbab2a2,...at(-2,0.86,0.036),...at(1.65,0.42,0.036),...at(1.65,0.13,0.036),...at(-2,0.13,0.036));
}

// Where the map has only one centreline there is no physical gap to
// plant. Hatched, flush double yellow paint stays centred on d=0. The
// lane boundaries and usable width on both sides remain unchanged.
export function medianLine(road:Link) {
  return road.twoWay && road.lanes>=4 && onGrid(road.label) ? 0.27 : 0.15;
}

export function medianHatch(b:Batch, graph:StreetGraph, road:Link, s:number, line:number) {
  const p=road.path(), mid=p.sample(s);
  if (graph.onReturn(mid.x,mid.z,1) ||
      graph.near(mid.x,mid.z).some(other=>other!==road && other.gap(mid.x,mid.z,true)<1)) return;
  const d=line-0.07, a=p.at(s-0.42,-d), c=p.at(s+0.42,d);
  const u=p.at(s-0.18,-d), v=p.at(s+0.18,d);
  b.near(()=>b.quad(0xf4c251,a.x,0.014,a.z,u.x,0.014,u.z,c.x,0.014,c.z,v.x,0.014,v.z));
}

// Near trim shares the tile's material, lamp lighting, mesh and draw call.
// The bit mask tells the existing stripe pass which dashes to extend.
export function laneGuides(b:Batch, graph:StreetGraph, road:Link, id:number, arms:Approach[]) {
  if (!arms.length || road.arrival || road.departure || !onGrid(road.label)) return 0;
  let mask=0;
  for (const {path:p,stopLeft} of arms) {
    if (p.len<54) continue;
    const tip=p.at(p.len-16,-road.width);
    if (!road.twoWay && key(tip.x,tip.z)===id) b.near(()=>nose(b,graph,road));
    const kind=pocket(graph,road,p);
    if (!kind) continue;
    const d=stopLeft+p.laneWidth/2, q=p.at(p.len-STOP-5,d);
    if (graph.onReturn(q.x,q.z,4) || graph.near(q.x,q.z).some(other=>other!==road && other.gap(q.x,q.z,true)<4)) continue;
    mask|=road.path()===p ? 1 : 2;
    if (key(q.x,q.z)===id) b.near(()=>arrow(b,p,d,kind==='shared'));
  }
  return mask;
}
