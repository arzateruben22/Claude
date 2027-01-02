// node tests/city-v2-service.mjs --self-test
// Optional --frames=serve52 compares the real hatch camera to --before=guest50.
// Local visitor x,z and heading are measured relative to the surveyed wall.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {geometry} from '../tools/city-v2/geometry.mjs';

const {values:v}=parseArgs({options:{
  'self-test':{type:'boolean'},frames:{type:'string'},before:{type:'string'}
}});
const {draw,lots}=await geometry();
const lot=lots.find(l=>l.id===3869);
const [ax,az,bx,bz]=lot.p, span=Math.hypot(ax-bx,az-bz);
const c=(ax-bx)/span, s=(bz-az)/span;
function guestRecords(ultra){
  let records;
  draw(lot,ultra,b=>{records=b.kit.rec[2][1]});
  return Array.from({length:records.length/23},(_,i)=>{
    const m=records.slice(i*23,(i+1)*23);
    const dx=m[12]-(lot.x+bx)*.1,dz=m[14]-(lot.z+bz)*.1;
    return {u:c*dx-s*dz,d:s*dx+c*dz,y:m[13],bits:m[19],walk:m[20],
      lookU:(m[8]*c-m[10]*s)/m[5],lookD:(m[8]*s+m[10]*c)/m[5]};
  });
}
const guests=guestRecords(true);
assert.equal(guests.length,7,'no additional guest on the surveyed parcel');
assert.equal(guestRecords(false).length,2,'Retro count');
function check(people){
  const east=people.filter(r=>r.d>0&&r.d<=2.23&&r.u>-.2&&r.u<4.93);
  assert.equal(east.length,1,'missing customer or occupied aisle');
  const r=east[0];
  assert(Math.abs(r.y+.084)<.003,'shoes above the landing');
  assert(r.u>2.55&&r.u<4.09,'door or end support blocked');
  assert(r.d>=.51+.45 && r.d+.31+.8<=2.23,'shelf collision or path blocked');
  assert.equal(r.walk,0,'walking into counter');
  assert.equal(r.bits&7,2,'customer gesture');
  assert(r.lookD<-.82,'customer facing away from window');
  const at=r.u-r.d*r.lookU/r.lookD;
  assert(at>2.1&&at<3.24,'customer looking past attendant');
  return r;
}
const guest=check(guests);
console.log('Customer in east wall frame',JSON.stringify(guest));
if(v['self-test']){
  for(const [patch,pattern] of [[{y:0},/shoes/],[{d:.80},/shelf/],[{u:1.4},/door/],[{lookD:.92},/facing/]]){
    assert.throws(()=>check(guests.map(g=>g===guest?{...g,...patch}:g)),pattern);
  }
  console.log('Caught raised shoes, shortened clearance, blocked door and reversed heading.');
}
if(v.frames){
  // Measure the live StreetMesh studies at their fixed 1080 by 540 camera.
  // The reference uses the same canopy and outdoor customer with no server.
  const read=(folder,light)=>{
    const buf=execFileSync('ffmpeg',['-threads','1','-loglevel','error','-i',
      resolve('tests/out/city-v2',folder,'hatch-'+light+'.png'),
      '-filter_threads','1','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
      {maxBuffer:2<<20});
    assert.equal(buf.length,1080*540*3);
    return buf;
  };
  function moved(a,b,l,t,r,d){
    let n=0;
    for(let y=t;y<d;y++)for(let x=l;x<r;x++){
      const i=(1080*y+x)*3;
      if(Math.max(...[0,1,2].map(k=>Math.abs(a[i+k]-b[i+k])))>=9)n++;
    }
    return n;
  }
  function verify(a,b){
    const server=moved(a,b,515,246,606,331),joints=moved(a,b,513,476,647,535);
    assert(server>420,'attendant invisible');
    assert(joints>120,'apron detail missing');
    return {server,joints};
  }
  for(const light of ['night','noon']){
    const before=read(v.before??'guest50',light),after=read(v.frames,light);
    console.log(light,verify(before,after));
    if(v['self-test'])assert.throws(()=>verify(before,before),/invisible/);
  }
}
