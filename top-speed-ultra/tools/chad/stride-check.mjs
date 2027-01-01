// GOMAXPROCS=1 nice -n 8 node tools/chad/stride-check.mjs [--self-test]
// Each line is a measured window of the opt-in Ultra actor, not a gait target.
// Body frame +Z forward, +X left. No browser, maps, input clips or output files.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {TextureLoader,Texture,Vector3} from 'three';
const pack=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {realDriver} from './src/onfoot/chad/actor';
    export {castPerson} from './src/onfoot/cast';
  `},
  platform:'node',format:'esm',bundle:true,write:false,loader:{'.glb':'empty','.webp':'empty','.png':'empty','.jpg':'empty'},
  plugins:[{name:'shared-three',setup(b){
    b.onResolve({filter:/^three(\/.*)?$/},a=>({path:import.meta.resolve(a.path),external:true}));
  }}],
});
const {realDriver,castPerson}=await import('data:text/javascript;base64,'+Buffer.from(pack.outputFiles[0].contents).toString('base64'));
TextureLoader.prototype.load=function(_,ready){const t=new Texture();ready?.(t);return t};

const deg=180/Math.PI,sides=['L','R'];
const round=x=>{assert(Number.isFinite(x));return +x.toFixed(2)};
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const range=a=>[round(Math.min(...a)),round(Math.max(...a))];
const diff=(a,f)=>a.slice(1).map((v,i)=>f(v,a[i]));
function corr(a,b){
  const x=mean(a),y=mean(b);
  const xy=mean(a.map((v,i)=>(v-x)*(b[i]-y)));
  return round(xy/Math.sqrt(mean(a.map(v=>(v-x)**2))*mean(b.map(v=>(v-y)**2))));
}
function sample(sk,root){
  root.updateMatrixWorld(true);
  const point=name=>new Vector3().setFromMatrixPosition(sk.getBoneByName(name).matrixWorld).sub(root.position);
  const shoulders=point('armL').sub(point('armR'));
  const row={lead:point('footL').z-point('footR').z,yaw:deg*Math.atan2(-shoulders.z,shoulders.x),head:point('head'),hips:point('hips')};
  for(const side of sides){
    const a=point('arm'+side),b=point('fore'+side),w=point('hand'+side);
    const upper=b.clone().sub(a),fore=w.clone().sub(b);
    row[side]={
      swing:deg*Math.atan2(upper.z,-upper.y), // sagittal pitch, positive forward
      elbow:180-deg*upper.angleTo(fore),      // included angle, straight = 180
      wrist:w,relative:w.clone().sub(a),pitch:deg*sk.getBoneByName('hand'+side).rotation.x,
    };
  }
  return row;
}
function report(hz,phase,frames,steady){
  const get=f=>frames.map(f);
  const row={hz,phase,samples:frames.length};
  if(steady){
    // Ankle lead changes sign once per step. Interpolate crossing times so the
    // observed cadence is not rounded to integer frames or inferred from speed.
    const t=[];
    for(let i=1;i<frames.length;i++){
      const a=frames[i-1].lead,b=frames[i].lead;
      if((a>0)!==(b>0))t.push((i-1+a/(a-b))/hz);
    }
    assert(t.length>=4,'No regular alternating steps');
    const intervals=diff(t,(a,b)=>a-b);
    row.spm=round(60/mean(intervals));
    row.stepMs=range(intervals.map(s=>1000*s));
    row.counter=corr(get(r=>r.lead),get(r=>r.L.wrist.z-r.R.wrist.z));
  }
  row.shoulderYaw=range(get(r=>r.yaw));
  const [lo,hi]=range(get(r=>r.head.y*1000));
  row.headBobMm=round(hi-lo);
  const d=(p,q)=>p.clone().sub(q).multiplyScalar(hz);
  const pelvis=diff(diff(get(r=>r.hips),d),d);
  row.peakHipMps2=round(Math.max(...pelvis.map(p=>p.length())));
  for(const side of sides){
    const arm=frames.map(r=>r[side]);
    const velocity=diff(arm.map(r=>r.wrist),d);
    const speeds=velocity.map(p=>p.length()),acc=diff(velocity,d).map(p=>p.length());
    const relative=diff(diff(arm.map(r=>r.relative),d),d);
    const peak=Math.max(...acc);
    row[side]={
      swing:range(arm.map(r=>r.swing)),elbow:range(arm.map(r=>r.elbow)),
      wristPitch:range(arm.map(r=>r.pitch)),wristZmm:range(arm.map(r=>1000*r.wrist.z)),
      peakMps:round(Math.max(...speeds)),p95Mps2:round([...acc].sort((a,b)=>a-b)[Math.floor(.95*acc.length)]),
      peakMps2:round(peak),peakAtS:round((acc.indexOf(peak)+1)/hz),
      hipAtPeak:round(pelvis[acc.indexOf(peak)].length()),
      peakFromShoulderMps2:round(Math.max(...relative.map(p=>p.length()))),
    };
  }
  console.log(JSON.stringify(row));
  return row;
}
// These checks describe movement visible in the real joint tracks. A
// swinging shoulder cannot disguise a frozen elbow or a locked wrist.
const span=([lo,hi])=>hi-lo;
function check([walk,jog,run,settled]){
  assert(walk.spm<jog.spm&&jog.spm<run.spm,'cadence');
  for(const r of [walk,jog,run]){
    assert(r.counter<-.7,'opposite foot');
    assert(r.peakHipMps2<30,'hip acceleration');
    assert(span(r.shoulderYaw)>8,'shoulder turn');
    for(const side of sides){
      const a=r[side];
      assert(span(a.elbow)>(r===walk?10:20),'elbow flexion');
      assert(span(a.wristPitch)>5,'wrist motion');
      if(r!==walk)assert(a.elbow[0]<90&&a.elbow[1]>90,'running arm carriage');
    }
  }
  for(const side of sides){
    assert(span(run[side].swing)>span(jog[side].swing)+4,'sprint drive');
    assert(settled[side].peakMps<.1,'stop');
  }
}
const rates=[];
for(const hz of [30,60,120]){
  const actor=realDriver({...castPerson('chad'),lod:0},'ultra');
  const root=actor.group,sk=root.getObjectByName('Tailoring')?.skeleton;
  assert(root.userData.realChad&&sk,'Expected the opt-in real driver');
  const tick=speed=>{root.position.z+=speed/hz;actor.update(1/hz)};
  actor.play('idle');
  for(let i=0;i<hz;i++)tick(0);
  actor.play('walk');
  const steady=[];
  let previous=0;
  for(const speed of [1.3,2.7,4]){
    for(let i=1;i<=hz;i++)tick(previous+(speed-previous)*i/hz);
    for(let i=0;i<hz;i++)tick(speed);
    const frames=[];
    for(let i=0;i<6*hz;i++){tick(speed);frames.push(sample(sk,root))}
    steady.push(report(hz,speed+'m/s',frames,true));
    previous=speed;
  }
  // Stop over 0.6 s and inspect the first second after stopping. Include the
  // last movement frame so the finite differences cover the transition.
  const stop=[sample(sk,root)];
  for(let i=1;i<=.6*hz;i++){tick(previous*(1-i/(.6*hz)));stop.push(sample(sk,root))}
  actor.play('idle');
  for(let i=0;i<2*hz;i++){tick(0);stop.push(sample(sk,root))}
  report(hz,'stop',stop.slice(0,1.6*hz+1),false);
  const rows=[...steady,report(hz,'settled',stop.slice(-hz),false)];
  check(rows);
  rates.push(steady.map(r=>r.spm));
  if(process.argv.includes('--self-test')){
    for(const [fault,edit] of [
      ['elbow flexion',r=>r[0].L.elbow=[159,159]],
      ['wrist motion',r=>r[1].R.wristPitch=[1,1]],
      ['opposite foot',r=>r[1].counter*=-1],
      ['hip acceleration',r=>r[2].peakHipMps2=30],
      ['sprint drive',r=>r[2].L.swing=r[1].L.swing],
      ['shoulder turn',r=>r[0].shoulderYaw=[0,0]],
      ['stop',r=>r[3].R.peakMps=1]
    ]){
      const copy=structuredClone(rows);edit(copy);
      assert.throws(()=>check(copy),e=>e.message===fault);
      console.error(hz+' Hz detected '+fault);
    }
  }
  actor.dispose();
}
for(const rate of rates)assert(rates.every(reference=>rate.every((v,i)=>Math.abs(v-reference[i])<1)),'Step rate changed with sampling rate');
