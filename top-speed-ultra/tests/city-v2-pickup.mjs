// node tests/city-v2-pickup.mjs [--self-test|--break-hatch|--break-counter]
// Cast through the actual cutouts. A painted-over opening or a shallow
// ledge must fail, even with the rest of the east wall still present.
import assert from 'node:assert/strict';
import {geometry} from '../tools/city-v2/geometry.mjs';
const {lots,draw}=await geometry(),lot=lots.find(l=>l.id===3869);
const {panes,triangles}=draw(lot,true);
const [ax,az,bx,bz]=lot.p, x=(lot.x+bx)/10, z=(lot.z+bz)/10;
const span=Math.hypot(ax-bx,az-bz),c=(ax-bx)/span,s=(bz-az)/span;
const local=([a,y,k])=>[(a-x)*c-(k-z)*s,y,(a-x)*s+(k-z)*c];
function check(mode){
  const east=triangles.map(t=>t.map(local)).filter(t=>t.every(([u,,d])=>u>-.001&&u<5.01&&d>-.21&&d<1.18));
  if(mode==='--break-hatch')east.push([[2.10,.98,0],[4.54,.98,0],[4.54,2.24,0]]);
  if(mode==='--break-counter')for(const tri of east)for(const p of tri)
    if(p[1]===.98&&p[2]>.48&&p[2]<.55)p[2]=.09;
  function hits(u,y) {
    const result=[];
    for(const [[x0,y0,d0],[x1,y1,d1],[x2,y2,d2]] of east) {
      const det=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);
      if(Math.abs(det)<1e-8)continue;
      const a=((u-x0)*(y2-y0)-(x2-x0)*(y-y0))/det, b=((x1-x0)*(y-y0)-(u-x0)*(y1-y0))/det;
      if(a<0||b<0||a+b>1)continue;
      result.push(d0+(d1-d0)*a+(d2-d0)*b);
    }
    return result;
  }
  const windows=panes.map(p=>p.map(local)).filter(p=>p.every(([u,,d])=>u>.1&&u<4.9&&Math.abs(d+.12)<.0001));
  assert.equal(windows.length,2,'east door light and service hatch');
  let n=0;
  for(const [l,r,y,h] of [[.70,1.5,1.39,2.02],[2.15,3.22,1.07,2.13],[3.33,4.46,1.07,2.13]]){
    for(let i=0;i<9;i++)for(let j=0;j<10;j++){
      const u=l+(r-l)*(i+.21)/9,v=y+(h-y)*(j+.71)/10,out=hits(u,v);
      assert(out.length===1&&Math.abs(out[0]+.12)<.0001,'blocked or unsealed hatch at '+[u,v]+' hits '+out);
      n++;
    }
  }
  const ledge=east.filter(t=>t.every(([,y])=>Math.abs(y-.98)<.0001)).flat().map(p=>p[2]);
  assert(Math.min(...ledge)<-.11&&Math.max(...ledge)>.5,'service ledge misses its reveal or does not project');
  assert(Math.max(...hits(3.25,2.80))>1,'missing folded visor');
  return n;
}
const count=check(process.argv[2]);
console.log('Cometa east wall',count,'single-surface samples, two recessed panes, counter and visor');
if(process.argv.includes('--self-test')){
  assert.throws(()=>check('--break-hatch'),/blocked or unsealed/);
  assert.throws(()=>check('--break-counter'),/service ledge/);
  console.log('Blocked glass and a shortened ledge were both rejected');
}
