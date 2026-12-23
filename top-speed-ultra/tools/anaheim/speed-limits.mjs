// Offline join for drive.mjs. Inputs are the checked-in Overture Maps 2026-09-23.1
// extracts. Street geometry is OpenStreetMap-derived (ODbL) and infrastructure
// is entirely OSM. Keep the attribution in drive.json and the source licences
// in each slice. The release has no lane counts. Missing speeds stay missing.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const lines = new Map(), signals = new Map();
const roadClasses = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street']);
for (const id of ['slice','sportsbar-slice','resort-slice','downtown-slice']) {
  const src = JSON.parse(readFileSync(new URL('../../src/data/anaheim/' + id + '.json', import.meta.url)));
  assert.match(src.attribution, /OpenStreetMap.*ODbL/);
  assert.deepEqual(Object.keys(src.licences.infrastructure), ['OpenStreetMap | ODbL-1.0']);
  for (let i=0; i<src.infra_pts.length; i+=3) {
    if (src.dict.infra[src.infra_pts[i]] !== 'transportation:traffic_signals') continue;
    const p = src.infra_pts.slice(i+1, i+3);
    signals.set(p.join(), p);
  }

  // The city-wide file omitted speed. The smaller slices retained the
  // maximum in mph from unconditional speed_limits, where present.
  for (const s of src.seg) {
    const name = src.dict.name[s.n];
    if (!name || !Number.isInteger(s.sp) || s.sp <= 0 || s.uc || !roadClasses.has(src.dict.seg[s.c])) continue;
    if (!lines.has(name)) lines.set(name, []);
    let x = s.p[0], z = s.p[1];
    for (let i=2; i<s.p.length; i+=2) {
      const dx = s.p[i], dz = s.p[i+1], len = Math.hypot(dx,dz);
      if (len) lines.get(name).push({x,z,ux:dx/len,uz:dz/len,len,mph:s.sp});
      x += dx; z += dz;
    }
  }
}

export const trafficSignals = Array.from(signals.values()); // absolute decimetres, not delta-coded

// Both endpoints of each straight piece must project onto one source piece
// of the same name. Checking both bounds the entire chord, unlike matching
// at a junction or midpoint. Allow 2 m laterally, but just 0.2 m rounding
// along the segment so we never extend a speed zone into the next block.
function covers(line, [x,z]) {
  const dx=x-line.x, dz=z-line.z;
  const along=dx*line.ux+dz*line.uz;
  const beyond=Math.max(0,-along,along-line.len), across=dx*line.uz-dz*line.ux;
  return beyond<=2 && across*across+beyond*beyond<=20*20;
}

export function speedLimit(pts, name) {
  const candidates=lines.get(name);
  if (!candidates) return;
  let mph;
  for (let i=1; i<pts.length; i++) {
    const a=pts[i-1], b=pts[i];
    if (a[0]===b[0] && a[1]===b[1]) continue;
    let found=false;
    for (const line of candidates) {
      if (!covers(line,a) || !covers(line,b)) continue;
      if (mph && mph!==line.mph) return; // mixed speed or conflicting source
      found=true;
      mph=line.mph;
    }
    if (!found) return;
  }
  return mph;
}

// Match OSM point features to real crossings, never to the nearest road tile.
// A signal can occupy the connector itself or a stop line on an approach.
// Allow at most 25 m along an incident road and 2 m across it. Do not carry
// the observation to the other side of a median or to a second junction.
function approach(road, i, step) {
  let x=road[i], z=road[i+1], length=0;
  const parts=[];
  for (let j=i+step; j>=2 && j<road.length && length<250; j+=step) {
    const dx=road[j]-x, dz=road[j+1]-z, len=Math.hypot(dx,dz);
    if (len) parts.push({x,z,ux:dx/len,uz:dz/len,len:Math.min(len,250-length)});
    length+=len;
    x=road[j]; z=road[j+1];
  }
  return parts;
}

export function observedSignals(roads, names) {
  const nodes = new Map();
  for (const road of roads) {
    for (const [i,step] of [[2,2],[road.length-2,-2]]) {
      const [x,z]=road.slice(i,i+2), key=x+1_000_000*z; // StreetGraph.junction
      const node=nodes.get(key)??{x,z,key,named:false,arms:[]};
      const arm=approach(road,i,step);
      if (!arm.length) continue;
      node.arms.push(arm);
      if (names[road[0]]) node.named=true;
      nodes.set(key,node);
    }
  }
  const crossings=[...nodes.values()].filter(({named,arms})=>named && arms.length>=3 &&
    arms.some(([a])=>arms.some(([b])=>Math.abs(a.ux*b.uz-b.ux*a.uz)>0.57)));
  const matched=new Set();
  for (const p of trafficSignals) {
    let best, nearest=Infinity;
    for (const n of crossings) {
      const d=(p[0]-n.x)**2+(p[1]-n.z)**2;
      if (d>250**2 || d>=nearest) continue;
      if (d && !n.arms.some(arm=>arm.some(part=>covers(part,p)))) continue;
      best=n.key; nearest=d;
    }
    if (best!==undefined) matched.add(best);
  }
  return [...matched].sort((a,b)=>a-b);
}
