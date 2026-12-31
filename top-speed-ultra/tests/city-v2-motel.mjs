// node tests/city-v2-motel.mjs [--break-bracket] [--break-globe]
// Probe the actual brackets against both tiers of the offset motel wall.
// The survey ring alone cannot rule out a light floating in a window.
import assert from 'node:assert/strict';
import {geometry} from '../tools/city-v2/geometry.mjs';

const {draw,lots}=await geometry(process.argv.includes('--staging'));
const motel=lots.find(l=>l.id===3868);
const {boxes,triangles}=draw(motel,true);
const lamps=boxes.filter(b=>b.color===0x704c35);
assert(lamps.length>=56,'Missing room lights');
assert(!draw(motel,false).boxes.some(b=>b.color===0x704c35),'Added Retro housings');
if(process.argv.includes('--break-bracket')){
  const l=lamps[0];
  l.x+=.12*Math.sin(l.a);l.z+=.12*Math.cos(l.a);
}
const probes=[-.38,0,.38];
let rays=0, worst=-Infinity,low=0,high=0;
for(const {x,y,z,w,h,d,a} of lamps){
  if(y>3)high++;else low++;
  const c=Math.cos(a),s=Math.sin(a);
  // In the local frame the housing extends to -d/2. Test only parallel
  // wall triangles, skipping the box itself and stopping on the stucco.
  const planes=[];
  for(const tri of triangles){
    if(tri.every(q=>q[1]<y-h/2)||tri.every(q=>q[1]>y+h/2))continue;
    // The glass and the metal back of the old housing are smaller
    // than the supporting masonry. Exclude both on a displaced fixture.
    const heights=tri.map(q=>q[1]);
    if(Math.max(...heights)-Math.min(...heights)<h+.01) continue;
    const uv=tri.map(([X,Y,Z])=>[(X-x)*c-(Z-z)*s,Y-y,(X-x)*s+(Z-z)*c]);
    const depth=uv[0][2];
    if(depth>-.001 || depth<-.30 || Math.abs(depth+d*.5)<1e-5 ||
       uv.some(q=>Math.abs(q[2]-depth)>1e-5))continue;
    planes.push(uv);
  }
  for(const u of probes)for(const v of probes){
    let gap=Infinity;
    for(const tri of planes){
      const sign=tri.map(([a,b],i)=>{
        const [r,t]=tri[(i+1)%3];
        return (r-a)*(v*h-b)-(t-b)*(u*w-a);
      });
      if(Math.min(...sign)>=-1e-7||Math.max(...sign)<=1e-7)
        gap=Math.min(gap,-tri[0][2]-d/2);
    }
    assert(gap<=.001 && gap>=-.021,'Bracket at '+[x,y,z].map(v=>v.toFixed(2))+' has gap '+gap.toFixed(4)+' m');
    worst=Math.max(gap,worst);
    rays++;
  }
}
assert(low>=23&&high>=low,'Check both landings');
console.log('PASS',low,'lower and',high,'upper housings,',rays,'rays. Minimum embed',(-worst*1000).toFixed(2),'mm.');

// The office pendant has to retain its profile from beside the carport.
// Select the actual triangles near the centre of the fixture and project
// its silhouette with each of 16 level viewing directions.
const x=-7847.25,z=-8472.85;
const span=Math.hypot(7.9,.1), cs=7.9/span, sn=.1/span;
const centre=[x+2.78*cs+2.11*sn,3.07,z-2.78*sn+2.11*cs];
const local=triangles.map(t=>t.map(p=>p.map((v,i)=>v-centre[i])));
const globe=local.filter(t=>t.every(p=>Math.abs(Math.hypot(...p)-.21)<.001));
assert(globe.length>0,'Missing opal globe');
const surface=globe.flat();
if(process.argv.includes('--break-globe'))for(const v of surface)v[2]=0;
const ext=a=>Math.max(...a)-Math.min(...a);
for(let i=0;i<16;i++){
  const theta=Math.PI*i/16;
  const width=ext(surface.map(([u,,v])=>u*Math.cos(theta)+v*Math.sin(theta)));
  assert(width>.40&&width<.421,'Pendant width '+width.toFixed(3)+' m at direction '+i);
}
const stem=boxes.find(b=>b.color===0x513625&&b.w<.04);
assert(stem && Math.hypot(stem.x-centre[0],stem.z-centre[2])<.001,'Missing pendant stem');
const cap=boxes.find(b=>b.color===0x8b5730);
assert(cap&&cap.y-cap.h/2<centre[1]+.21 && stem.y-stem.h/2<cap.y+cap.h/2,'Gap below stem');
const soffit=3.66+(.59*3.98)/(1.2+span/2+1.18)-.19;
assert(Math.abs(stem.y+stem.h/2-soffit)<.012 && stem.y+stem.h/2>=soffit,'Stem misses the sloped ceiling');
console.log('PASS solid pendant across 16 directions and both attachments');
