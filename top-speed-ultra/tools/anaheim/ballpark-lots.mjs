// node tools/anaheim/ballpark-lots.mjs — derive the parking by the stadium.
// Offline Overture 2026-09-23.1 / OpenStreetMap contributors, ODbL 1.0.
// Coordinates in decimetres as in drive.mjs, +x east, +z south.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {ShapeUtils,Vector2} from 'three';

const file = name => new URL('../../src/data/anaheim/'+name+'.json',import.meta.url);
const data = JSON.parse(readFileSync(file('slice')));
const drive = JSON.parse(readFileSync(file('drive')));
const size = 1600, tiles = {};
function unpack(flat) {
  const points = [];
  for (let i=0,x=0,z=0;i<flat.length;i+=2) points.push([x+=flat[i],z+=flat[i+1]]);
  return points;
}
function inside([x,z],poly) {
  let odd = false;
  for (let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const [a,b]=poly[i], [c,d]=poly[j];
    if ((b>z)!==(d>z) && x<a+(z-b)*(c-a)/(d-b)) odd=!odd;
  }
  return odd;
}
// Clip before triangulation so the ground never depends on an adjacent tile
// having streamed. Intersections snap to the same centimetre from either side.
function clip(poly,axis,edge,sign) {
  const out = [];
  for (let i=0;i<poly.length;i++) {
    const a=poly[i], b=poly[(i+1)%poly.length];
    const from=(a[axis]-edge)*sign, to=(b[axis]-edge)*sign;
    if (from>=0) out.push(a);
    if (from*to<0) out.push(a.map((n,k)=>k===axis ? edge : n+(b[k]-n)*from/(from-to)));
  }
  return out;
}
const lots = [155,159,160,363].map(index=>{
  const row=data.infra[index];
  assert.equal(data.dict.infra[row.c],'transit:parking');
  return unpack(row.p);
});
const vec = points => points.map(([x,z])=>new Vector2(x,z));
const area = points => Math.abs(ShapeUtils.area(vec(points)));
for (const poly of lots) {
  const xs=poly.map(p=>Math.floor(p[0]/size)), zs=poly.map(p=>Math.floor(p[1]/size));
  let paved=0;
  for (let i=Math.min(...xs);i<=Math.max(...xs);i++) for (let j=Math.min(...zs);j<=Math.max(...zs);j++) {
    let part=poly;
    for (const [axis,tile] of [i,j].entries()) {
      part=clip(clip(part,axis,tile*size,1),axis,(tile+1)*size,-1);
    }
    if (part.length<3) continue;
    for (const face of ShapeUtils.triangulateShape(vec(part),[])) {
      const tri=face.map(k=>part[k]);
      const mid=[0,1].map(k=>(tri[0][k]+tri[1][k]+tri[2][k])/3);
      assert(inside(mid,poly));
      paved+=area(tri);
      const tile=tiles[i+1000*j]??=[[],[]];
      tile[0].push(...tri.reverse().flat().map(n=>Math.round(n*10)/10));
    }
  }
  assert(Math.abs(paved-area(poly))<0.001,'Parking boundary changed');
}
console.log(Object.keys(tiles).length, 'tiles', Object.values(tiles).reduce((a,t)=>a+t[0].length/6,0), 'ground triangles');

// Pick representative runs on real parking aisle segments. The extract has
// no painted stalls or lot lamp inventory. The six tower:lighting points are
// on the bowl itself. Planters, their lamps and stall stripes are scenery.
function distance(x,z,[ax,az],[bx,bz]) {
  const u=bx-ax, v=bz-az;
  const t=Math.max(0,Math.min(1,((x-ax)*u+(z-az)*v)/(u*u+v*v || 1)));
  return Math.hypot(x-ax-t*u,z-az-t*v);
}
function edgeDistance(x,z,poly) {
  return Math.min(...poly.map((p,k)=>distance(x,z,p,poly[(k+1)%poly.length])));
}
const roads=[];
for (const r of drive.roads) {
  for (let k=2;k+3<r.length;k+=2) {
    const a=r.slice(k,k+2), b=r.slice(k+2,k+4);
    if (Math.max(a[0],b[0]) < -55500 || Math.min(a[0],b[0]) > -44000 ||
        Math.max(a[1],b[1]) < -94000 || Math.min(a[1],b[1]) > -83000) continue;
    roads.push([a,b]);
  }
}
const candidates=[];
for (const row of data.seg) {
  if (data.dict.sub[row.s]!=='parking_aisle') continue;
  const p=unpack(row.p);
  for (let k=1;k<p.length;k++) {
    const [u,v]=p[k-1], dx=p[k][0]-u, dz=p[k][1]-v, len=Math.hypot(dx,dz);
    if (len<300) continue;
    const x=Math.round(u+dx/2), z=Math.round(v+dz/2);
    const poly=lots.find(lot=>inside([x,z],lot));
    if (!poly) continue;
    const i=Math.floor(x/size), j=Math.floor(z/size);
    const edge=size/2-Math.max(Math.abs(x-i*size-size/2),Math.abs(z-j*size-size/2));
    // Keep both verges on this tile and inside the actual lot. Leave 20.5 m
    // from street centrelines. No aisle centres within 155 m of the bowl centre.
    const gap=Math.min(...roads.map(([a,b])=>distance(x,z,a,b)));
    const radius=Math.min(edge,edgeDistance(x,z,poly),gap-205,560);
    if (radius<155 || Math.hypot(x+48668.5,z+88745.5)<1550) continue;
    const half=Math.floor(Math.min(len/2,Math.sqrt(radius*radius-32*32)));
    candidates.push({x,z,key:i+1000*j,angle:Math.round(Math.atan2(dx,dz)*1000),gap,half});
  }
}
// Prefer rows closest to the driver's view. Leave room between rows
// for full-length strips, with a sparser rhythm for the light standards.
const rows=[], islands=[];
for (const p of candidates.sort((a,b)=>a.gap-b.gap)) {
  const {x,z,key,angle,half}=p;
  if (rows.some(q=>Math.hypot(q.x-x,q.z-z)<1150)) continue;
  const light=islands.every(q=>Math.hypot(q.x-x,q.z-z)>2440);
  tiles[key][1].push(x,z,angle,half,+light);
  rows.push(p);
  if (light) islands.push(p);
}
console.log(rows.length,'aisles',islands.length,'light standards');
const out=JSON.stringify(tiles);
console.log(out.length,'bytes');
writeFileSync(file('ballpark-lots'),out+'\n');
