// node tools/chad/stance.mjs [--self-test] [--trace]
// Follow both actual outsole surfaces at 30, 60 and 120 Hz through the same motion as walk.mjs.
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
const deg=180/Math.PI,sides=['L','R'];
const round=x=>{assert(Number.isFinite(x));return +x.toFixed(2)};
for(const hz of [30,60,120]){
// Keep the original 60 Hz trace labels for matching windows at each rate.
console.log(hz,'Hz');
const previous=TextureLoader.prototype.load;
let actor;
try{
  TextureLoader.prototype.load=(_,ready)=>{const t=new Texture();ready?.(t);return t};
  actor=realDriver({...castPerson('chad'),lod:0},'ultra');
}finally{TextureLoader.prototype.load=previous}
const root=actor.group,coat=root.getObjectByName('Tailoring'),sk=coat.skeleton,geo=coat.geometry;
const at=name=>new Vector3().setFromMatrixPosition(sk.getBoneByName(name).matrixWorld);
const mm=x=>round(1000*x);
const pitch=(from,to)=>round(deg*Math.atan2(to.z-from.z,to.y-from.y));
const sole=side=>{
  const {start,end}=geo.userData.ranges.find(r=>r.part==='shoe'+side);
  const ids=Array.from({length:end-start},(_,i)=>start+i).filter(i=>geo.attributes.position.getY(i)<.004);
  assert(ids.length>10);
  const probe=()=>ids.map(i=>coat.getVertexPosition(i,new Vector3()).applyMatrix4(coat.matrixWorld));
  return {probe,side};
};
function fixed(a,b){
  const d=Math.hypot(a.x-b.x,a.z-b.z);
  assert(d<.01,'Flat sole moved '+mm(d)+' mm');
  return d;
}
const feet=sides.map(sole);
let t=0,worst=0;
const ease=(s,d)=>{const x=Math.max(0,Math.min(1,(t-s)/d));return x*x*(3-2*x)};
const trace=process.argv.includes('--trace'),track=[];
let contactSamples=0,peakContact=0,worstTick=0;
const frame=tick=>Math.round(tick*24/hz)-1;
const active=foot=>{
  const seq=foot.stance;
  if(!seq?.length)return;
  const mid=seq[Math.floor(seq.length/2)];
  if(mid.tick*60/hz>=280&&mid.tick*60/hz<575){
    const start=seq[0],end=seq.at(-1);
    const group={side:foot.side,n:seq.length,frame:[frame(start.tick),frame(end.tick)],hipY:mid.hipY,
      hipLead:[start.hipLead,mid.hipLead,end.hipLead],ankleLean:mid.ankleLean,backLean:mid.backLean,
      knee:mid.knee,flatDrift:mm(foot.max)};
    console.log(JSON.stringify(group));
    track.push(group);
  }
  foot.stance=null;
};
for(let tick=1;tick<=12*hz;tick++){
  t+=1/hz;
  const ref=tick*60/hz;
  const speed=(1.3*ease(.35,.53)+1.4*ease(3.72,.71)+1.4*ease(6.67,.85))*(1-ease(9.78,1.16));
  actor.play(speed?'walk':'idle');
  root.position.z+=speed/hz;
  actor.update(1/hz);root.updateMatrixWorld(true);sk.update();
  const hips=at('hips'),shoulders=at('armL').lerp(at('armR'),.5);
  for(const foot of feet){
    const d=foot.side,ankle=at('foot'+d),knee=at('shin'+d),hip=at('thigh'+d);
    if(trace&&ref>=464&&ref<524&&d==='L'){
      const ear=at('head');
      const detail={tick,earAhead:mm(ear.z-shoulders.z),hipHeight:mm(hips.y),shoulderHeight:mm(shoulders.y)};
      for(const side of sides){
        const shin=at('shin'+side),ankle=at('foot'+side);
        detail[side]={kneeLead:mm(shin.z-hips.z),heelLead:mm(ankle.z-hips.z),
          heelY:mm(ankle.y),kneeY:mm(shin.y),shinPitch:pitch(ankle,shin)};
      }
      console.log('Cycle',JSON.stringify(detail));
    }
    const points=foot.probe(),heights=points.map(p=>p.y),lo=Math.min(...heights);
    // A short shoe roll can have real contact without the full sole
    // being flat. Track every point within 1 mm of the plane on two
    // successive ticks, including its displacement during toe-off.
    if(foot.previous&&ref>=464&&ref<524){
      points.forEach((p,i)=>{
        const prior=foot.previous[i];
        if(Math.max(p.y,prior.y)>.001)return;
        const d=Math.hypot(p.x-prior.x,p.z-prior.z);
        contactSamples++;
        if(d>peakContact){peakContact=d;worstTick=tick}
      });
    }
    foot.previous=points;
    const flat=Math.max(...heights)<.005;
    if(lo>=.005){active(foot);foot.start=null;continue}
    const row={tick,side:d,hipY:mm(hips.y),hipLead:mm(hips.z-ankle.z),ankleLean:pitch(ankle,shoulders),backLean:pitch(hips,shoulders),
      knee:round(180-deg*hip.clone().sub(knee).angleTo(ankle.clone().sub(knee))),flat,low:mm(lo)};
    if(!foot.stance){foot.stance=[];foot.max=0}
    foot.stance.push(row);
    if(flat){
      if(foot.start){
        for(const [i,p] of points.entries()){
          const delta=fixed(p,foot.start[i]);
          foot.max=Math.max(foot.max,delta);worst=Math.max(worst,delta);
        }
      }else foot.start=points;
    }else foot.start=null;
    if(tick===Math.round(191*hz/24)||trace&&ref>=462&&ref<=497)console.log('Detail',JSON.stringify({...row,slip:mm(foot.max)}));
  }
}
console.log('Maximum flat-outsole vertex travel from first flat contact',mm(worst),'mm');
assert(track.length>=9);
console.log('Cycle 464–523, consecutive 1 mm contact samples',contactSamples,
  'largest horizontal change',mm(peakContact),'mm on tick',worstTick);
assert(contactSamples>0,'Missing outsole samples at sprint');
assert(peakContact<.01,'Ground contact travelled 10 mm between samples');
if(process.argv.includes('--self-test')){
  assert.throws(()=>fixed(new Vector3(),new Vector3(.01,0,.01)),/Flat sole moved/);
  console.log('Detected an induced 14.1 mm slide');
}
actor.dispose();
}
