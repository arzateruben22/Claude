// Route confirmation after a crossing, on the driver's right. These panels share
// the existing junction atlas and draw. Speeds come only from the matched road.
import { STREETS_CLOSED } from '../streets-open';
import { key, type Link, type StreetGraph } from './StreetGraph';
import type { Path } from '../world/Path';

const arterial = /^(?:(?:East|West|North|South) )?(?:(?:La Palma|Lincoln|Katella|Orangewood) Avenue|Ball Road|(?:Euclid|Brookhurst) Street|(?:Harbor|Anaheim|State College) Boulevard)$/;
// The long shopping streets outside the resort and downtown: lined at night like the four corridors (signs, gates, lit shops).
export const strip = (name:string) => /La Palma Avenue|Ball Road|Euclid Street|Brookhurst Street/.test(name);
export const onGrid = (name:string) => arterial.test(name);
const PANEL0 = 38, PANEL = 350;
// A route panel has a regular station and a physical mounting point.
// Keep the route spacing. The first northbound post after Orangewood goes
// 9 m beyond its station to clear the shared driveway near Cometa.
const mountStart = (road:Link,back:boolean) =>
  !STREETS_CLOSED && !back && road.id===13 && road.label==='South Harbor Boulevard' ? PANEL0+9 : PANEL0;
export const atPanel = (road:Link, s:number) => {
  if(!onGrid(road.label))return false;
  const len=road.path().len;
  const near=(v:number,back:boolean)=>len>=94 && v<len-46 &&
    Math.abs((v-mountStart(road,back)+2.5)%PANEL-2.5)<2.5;
  return near(s,false) || road.twoWay && near(len-s,true);
};
export type GridPanel = { path:Path; s:number; mount:number; offset:number; label:string; mph?:number };
// The graph already indexes every link into the tiles within 24 m of its
// centre line. Find candidates there, then give the actual post to one tile.
export function gridPanels(graph:StreetGraph, id:number) {
  const panels:GridPanel[] = [];
  const roads=graph.cells.get(id);
  if (!roads) return panels;
  for (const road of roads) {
    if (road.arrival || road.departure || !onGrid(road.label)) continue;
    const length = road.path().len;
    if (length < 94) continue;
    for (const back of road.twoWay ? [false,true] : [false]) {
      const path=road.path(back);
      // Leave room for the stop line and the approach to the next intersection.
      for (let s=PANEL0; s<length-48; s+=PANEL) {
        // Measure the setback from the paved edge, including a lane taper.
        const mount=s===PANEL0?mountStart(road,back):s;
        const offset=road.halfWidth(back ? length-mount : mount)+.92;
        const pos=path.at(mount,offset);
        if (key(pos.x,pos.z)!==id || roads.some(r=>r!==road && r.gap(pos.x,pos.z,true)<1.45)) continue;
        panels.push({path,s,mount,offset,label:road.label,mph:road.speedLimit});
      }
    }
  }
  return panels;
}

// Reserve the pair of rows immediately above the venue art for the posted
// limits. No separate material, font, texture allocation or shader variant.
const y=800, w=56, h=76;
export function paintLimits(c:CanvasRenderingContext2D,speeds:StreetGraph['data']['speedLimits']) {
  const slots = new Map<number,number>();
  c.save();
  c.fillStyle='#808783'; c.fillRect(1000,y,24,h);
  for(const mph of Object.values(speeds)) {
    if(!mph || slots.has(mph)) continue;
    const x=slots.size*w;
    if (x+w>1000) throw Error('Speed plates exceed the shared street sheet');
    slots.set(mph,x);
    c.fillStyle='#fafbf6'; c.fillRect(x,y,w,h);
    c.strokeStyle='#10171b'; c.lineWidth=2;
    c.beginPath(); c.roundRect(x+3,y+3,w-6,h-6,4); c.stroke();
    c.textAlign='center'; c.textBaseline='alphabetic'; c.fillStyle='#10171b';
    c.font='bold 12px Arial, sans-serif';
    c.fillText('SPEED',x+28,y+18,43); c.fillText('LIMIT',x+28,y+30,43);
    c.font='bold 36px Arial, sans-serif'; c.fillText(String(mph),x+28,y+64,42);
  }
  c.restore();
  return slots;
}

type Slot = {u:number;v:number;width:number};
const front=[0,2,1,0,3,2], back=[0,1,2,0,2,3];
export function gridPanelMesh(row:GridPanel[],names:Map<string,Slot>,limits:Map<number,number>,pos:number[],uv:number[]) {
  for(const {path,mount,offset,label,mph} of row) {
    const name=names.get(label);
    if (!name) continue;
    const p=path.at(mount,offset), sn=Math.sin(p.h), cs=Math.cos(p.h);
    function panel(half:number,low:number,high:number,u:number,v:number,du:number,dv:number) {
      // The reverse is unlettered galvanised sheet. Keep the support visible
      // from either direction and behind the face, including at night.
      for (const side of [front,back]) for (const i of side) {
        const r=i===1||i===2, bottom=i>1, d=r ? half : -half;
        pos.push(p.x+d*cs,bottom ? low : high,p.z-d*sn);
        if (side===front && du) uv.push(u+(r ? du : 0),v-(bottom ? dv : 0));
        else uv.push(1012/1024,1-838/1024);
      }
    }
    const speed=mph && limits.get(mph);
    panel(.055,0,3.13,0,0,0,0);
    panel(1.42,3.13,3.7,name.u+.001,name.v-.001,name.width-.002,38/1024);
    if (speed!==undefined) {
      const from=pos.length;
      panel(.49,1.63,2.96,(speed+1)/1024,1-(y+1)/1024,(w-2)/1024,(h-2)/1024);
      for(let i=from;i<pos.length;i+=3){pos[i]-=.045*sn;pos[i+2]-=.045*cs;}
    }
  }
}
