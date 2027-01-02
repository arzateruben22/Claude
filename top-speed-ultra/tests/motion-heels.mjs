// node tests/motion-heels.mjs [--break]
// Probe vertices of the actual default shoes, including toe bending, at all
// three draw levels. Each sample covers the last second of a steady phase.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const SRC=path.resolve('src'),file=path.resolve('tests/out/motion/shoes.cjs');
await build({
  stdin:{contents:`export * as THREE from 'three';
    export {buildPerson} from './onfoot/people';
    export {castPerson} from './onfoot/cast';`,resolveDir:SRC,loader:'ts'},
  outfile: file, bundle: true, format: 'cjs', platform: 'node', target: 'es2022', logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta.url': '"http://x/"' },
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl' },
  plugins: [{ name: 'game', setup(b) { b.onResolve({ filter: /^@game\// }, (a) => b.resolve('./' + a.path.slice(6), { resolveDir: SRC, kind: 'import-statement' })); b.onResolve({ filter: /\?url$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.slice(0, -4)) })); } }],
});
const {THREE,buildPerson,castPerson}=(await import(pathToFileURL(file).href)).default;
const meshOf = (p) => { let m = null; p.group.traverse((o) => { if (o.isSkinnedMesh && o.parent.visible) m = o; }); return m; };
for(const lod of [0,1,2]){
 const p=buildPerson({...castPerson('luna'),quality:'high',lod}),g=p.group,dt=1/60;
 g.userData.floor=0;g.userData.footHeight=()=>0;
 p.play('idle');p.update(dt);
 const m=meshOf(p),P=m.geometry.attributes.position,pts=[];
 for(let i=0;i<P.count;i++)if(P.getY(i)<.026)pts.push(i);
 assert(pts.length>50);
 console.log(lod,pts.length,'low shoe vertices');
 const v=new THREE.Vector3();
 for(const [phase,speed,duration] of [['stand',0,2],['walk',1.24,3],['jog',3,3],['stop',0,2],['stool',0,4],['stand again',0,4]]){
   if(phase==='stool'){
     g.userData.seatKind='stool';
     g.position.set(0,.31,g.position.z-.55);
   }
   if(phase==='stand again'){
     g.userData.seatKind=undefined;
     g.position.set(0,0,g.position.z+.55);
   }
   p.play(speed?'walk':phase==='stool'?'sit':'idle');
   const hi=[-100,-100],lo=[100,100],overall=[];
   for(let k=0;k<duration*60;k++){
     g.position.z+=speed*dt;p.update(dt);
     if(k<duration*60-60)continue;
     g.updateMatrixWorld(true);
     const y=[1,1];
     for(const i of pts){
       v.fromBufferAttribute(P,i);
       const side=v.x>0?0:1;
       m.applyBoneTransform(i,v).applyMatrix4(m.matrixWorld);
       if(process.argv.includes('--break')&&phase==='stool'&&side===1)v.y-=.03;
       y[side]=Math.min(y[side],v.y-(phase==='stool'?.465:0));
     }
     for(const j of [0,1]){
       hi[j]=Math.max(hi[j],y[j]);lo[j]=Math.min(lo[j],y[j]);
     }
     overall.push(Math.min(...y));
   }
   assert(Math.min(...lo)>-.005,'Shoe penetrated the support by more than 5 mm');
   if(!speed)assert(Math.max(...hi)<.005,'Shoe left the support');
   if(phase==='walk')assert(Math.max(...overall)<.005,'Both shoes left the ground on a walk');
   if(phase==='jog')assert(Math.max(...overall)>.005,'No airborne phase during jog');
   console.log(lod,phase,'mm min/max',lo.concat(hi).map(n=>(n*1000).toFixed(2)).join(' '),'worst air gap',(1000*Math.max(...overall)).toFixed(2));
 }
 p.dispose();
}
