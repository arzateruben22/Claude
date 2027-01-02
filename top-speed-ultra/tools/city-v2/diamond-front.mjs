// First Diamond frontage. Run from top-speed-ultra. The project map is
// the reference, not a claim that the fictional storefronts exist in OC.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {area,data,dist,drive,edges,gap,round,unpack,xy} from './survey-source.mjs';
import {oldBox} from './survey-runtime.mjs';
import {geometry} from './geometry.mjs';
const {graph,pavedGap}=await geometry();
const slice=data('anaheim/slice');
const rows=[
  {name:'Galería Prisma',id:1590,box:1413,colour:'#5aa3ac'},
  {name:'Café Azahar',id:1592,box:1414,colour:'#d7904d'}
];
function sample(poly,fn){
  const out=[];
  for(const [a,b] of edges(poly)){
    const n=Math.ceil(dist(a,b)*10);
    for(let j=0;j<n;j++)out.push(fn(a.map((x,k)=>x+(b[k]-x)*j/n)));
  }
  return out;
}
function compare(p,q){
  return Math.max(...sample(p,a=>Math.min(...edges(q).map(e=>gap(a,e)))));
}
function sameSite(p,q){
  assert(compare(p,q)<15&&compare(q,p)<15,'mismatched box');
}
for(const row of rows){
  const building=slice.bld[row.id],p=unpack(building.p),q=oldBox(drive.buildings[row.box]);
  assert(!building.hl?.length&&p.length>=4&&Math.abs(area(p))>400);
  const [a,b]=edges(p).find(([a,b])=>b[1]-a[1]>10&&Math.abs(a[0]-b[0])<.25);
  const clear=sample(p,([x,z])=>pavedGap(graph,x,z));
  // Reject a neighbouring parcel before assigning either fictional name.
  sameSite(p,q);
  assert(Math.min(...clear)>.5&&clear.every(Number.isFinite),'street clearance');
  Object.assign(row,{p,q,front:round(dist(a,b)),tolerance:round(Math.max(compare(p,q),compare(q,p))),
    area:round(Math.abs(area(p))),height:building.h,source:building.lid?'Lidar':'Mapped',
    gap:round(Math.min(...clear)),samples:clear.length});
}
assert.throws(()=>sameSite(rows[0].p,rows[1].q),/mismatched box/);
const point=([x,z])=>[round((x+5240)*4+30),round((z+8406)*4+100)].join(',');
const points=p=>p.map(point).join(' ');
const lanes=[630,631,880].map(id=>xy(drive.roads[id].slice(2)));
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="760" viewBox="0 0 1080 760">
<rect width="1080" height="760" fill="#10202b"/>
<g fill="#eff4f4" font-family="sans-serif">
<text x="32" y="46" font-size="27" font-weight="bold">Diamond Boulevard  /  west frontage</text>
<text x="32" y="76" font-size="16">Game map • north up • fictional businesses • 4 pixels per metre</text>
<clipPath id="panel"><rect x="30" y="104" width="461" height="580"/></clipPath>
<g clip-path="url(#panel)">
<rect x="30" y="104" width="461" height="580" fill="#223745"/>
${lanes.map(p=>`<polyline points="${points(p)}" stroke="#98b0bf" stroke-width="3" fill="none"/>`).join('\n')}
${rows.map((r,i)=>`<polygon points="${points(r.p)}" fill="${r.colour}"/><polygon points="${points(r.q)}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 4"/><text x="${i?212:146}" y="${i?585:330}" font-size="26" fill="#07151e">${i+1}</text>`).join('\n')}
</g>
<g transform="translate(536 119)">
<text y="0" font-size="17">Solid fill shows the source outlines.</text>
<text y="28" font-size="17">Dashed lines show the fitted boxes in the game.</text>
<text y="56" font-size="17">Grey lines show road centrelines.</text>
${rows.map((r,i)=>`<g transform="translate(0 ${119+220*i})">
<text font-size="25" font-weight="bold" fill="${r.colour}">${i+1}   ${r.name}</text>
<text y="34" font-size="18">Street face  ${r.front} m     /     Area  ${r.area} m²</text>
<text y="64" font-size="18">${r.source} height  ${r.height} m</text>
<text y="94" font-size="18">Maximum edge mismatch  ${r.tolerance} m</text>
<text y="124" font-size="18">Minimum gap to game paving  ${r.gap} m</text>
<text y="157" font-size="15" fill="#adc0c9">Slice ${r.id}   /   Game ${r.box}   /   ${r.samples} boundary samples</text></g>`).join('\n')}
</g>
<text x="32" y="731" font-size="15">© OpenStreetMap contributors via Overture • ODbL 1.0 • USGS 3DEP • See SOURCES.md for attribution.</text>
</g></svg>
`;
const path='docs/city-v2/overlay/diamond-west.svg';
if(process.argv.includes('--check'))assert.equal(readFileSync(path,'utf8'),svg);
else writeFileSync(path,svg);
for(const {p,q,...r} of rows)console.log(JSON.stringify(r));
