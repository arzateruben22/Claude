// node tests/city-v2-motel.mjs [--break-bracket]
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
