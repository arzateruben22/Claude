// The roadblocks across the closed streets (streets-open.ts): a row of striped barricades and cones, and an orange sign over the
// middle one. They are baked into the street's own tile and its sign mesh, so they cost no draw call and no program.
import type { Link, StreetGraph } from './StreetGraph';
import { key } from './StreetGraph';
import type { Batch } from './StreetMesh';

export interface Gate { road:Link; /** metres along the road, and the way you look at it (+1: up the road) */ s:number; way:1|-1; half:number }
export const CLOSED_SIGN = ['ROAD CLOSED', 'UNDER CONSTRUCTION'];
const ORANGE = 0xf26a12, WHITE = 0xf1efe8, STEEL = 0x8b9094;

/** where each closed street is shut: past the open streets' own pavement, so a car can turn and never meets it by surprise */
export function placeGates(graph:StreetGraph):Gate[] {
  const out:Gate[] = [];
  for (const joins of graph.nodes.values()) {
    if (!joins.some(r => !r.closed)) continue;
    for (const road of joins) if (road.closed) for (const way of [1,-1] as const) {
      const node = way === 1 ? road.from : road.to;
      if (graph.nodes.get(node) !== joins) continue;
      const p = road.path(), at = (d:number) => way === 1 ? d : p.len-d;
      let d = 6;
      for (const most = Math.min(48, p.len*.6); d < most; d++) {
        const hw = road.halfWidth(at(d));
        if ([-hw,-hw/2,0,hw/2,hw].every(o => { const q = p.at(at(d),o); return graph.near(q.x,q.z).every(r => r.closed || r.gap(q.x,q.z,true) > 1.6); })) break;
      }
      d = Math.min(d, p.len*.6);
      const gate = { road, s:at(d), way, half:road.halfWidth(at(d)) };
      road.gates.push(gate); out.push(gate);
    }
  }
  return out;
}

const spot = (g:Gate, back:number, o:number) => g.road.path().at(g.s+g.way*back, o);
const heading = (g:Gate) => g.road.path().heading(g.s);

export function roadblocks(b:Batch, graph:StreetGraph, id:number) {
  for (const g of graph.gates) {
    const mid = spot(g,0,0);
    if (key(mid.x,mid.z) !== id) continue;
    const h = heading(g), n = Math.max(1, Math.round(2*g.half/2.7)), wide = 2*g.half/n, w = wide-.35;
    for (let i=0; i<n; i++) {
      const c = -g.half+wide*(i+.5);
      for (const y of [.55,1.05]) for (let k=0; k<6; k++) {
        const q = spot(g,.9,c+w*((k+.5)/6-.5));
        b.box(q.x,y,q.z,w/6,.3,.05,h,(k+(y>1?1:0))%2 ? WHITE : ORANGE);
      }
      for (const o of [-w*.42,w*.42]) { const q = spot(g,.95,c+o); b.box(q.x,.65,q.z,.07,1.3,.07,h,STEEL); b.box(q.x,.05,q.z,.1,.08,.9,h,STEEL); }
      const cone = spot(g,.1,c-wide/2+(i ? 0 : .3));
      b.box(cone.x,.03,cone.z,.42,.06,.42,h,ORANGE); b.box(cone.x,.24,cone.z,.26,.36,.26,h,ORANGE); b.box(cone.x,.5,cone.z,.18,.16,.18,h,WHITE); b.box(cone.x,.66,cone.z,.11,.16,.11,h,ORANGE);
    }
    const s = signWidth(g);
    for (const o of [-s*.36,s*.36]) { const q = spot(g,1.15,o); b.box(q.x,1.3,q.z,.09,2.6,.09,h,STEEL); }
    // (no board behind it: seen from the back it is only its posts, or it would fill the camera of a car that stands just before it)
  }
}
const signWidth = (g:Gate) => Math.min(4, 2*g.half-.4);

/** the two lines of the sign, on the street signs' own sheet */
export function roadblockSigns(graph:StreetGraph, has:(tile:number)=>boolean, slots:ReadonlyMap<string,{u:number;v:number;width:number}>, pos:number[], uv:number[]) {
  for (const g of graph.gates) {
    const mid = spot(g,0,0); if (!has(key(mid.x,mid.z))) continue;
    CLOSED_SIGN.forEach((line,row) => {
      const slot = slots.get(line); if (!slot) return;
      const w = signWidth(g)/2, top = 2.72-row*.62;
      for (const i of [0,2,1,0,3,2]) {
        const right = i === 1 || i === 2, bottom = i > 1, q = spot(g,1.04,(right ? 1 : -1)*g.way*w);
        pos.push(q.x, bottom ? top-.62 : top, q.z);
        uv.push(slot.u+(right ? slot.width-.001 : .001), slot.v-(bottom ? 39.5 : .5)/1024);
      }
    });
  }
}
export function paintClosed(c:CanvasRenderingContext2D, line:string, x:number, y:number) {
  c.fillStyle = '#f7841d'; c.fillRect(x,y,256,40);
  c.fillStyle = '#14100c'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = (line.length > 12 ? 'bold 22px' : 'bold 34px')+' Arial, sans-serif'; c.fillText(line,x+128,y+21,244);
  c.textAlign = 'left';
}
