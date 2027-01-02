// node tools/chad/face-test.mjs from top-speed-ultra. Geometry in memory only.
// Use the real head and real buffers. No WebGL, renderer or texture decode.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {Texture,TextureLoader} from 'three';
const bundle=await build({
  stdin:{contents:"export * from './src/onfoot/chad/head';export * from './src/onfoot/chad/face'",resolveDir:process.cwd()},
  bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'local-assets',setup(b){
    b.onResolve({filter:/^three$/},()=>({path:import.meta.resolve('three'),external:true}));
    b.onResolve({filter:/\.webp\?inline$/},a=>({path:a.path,namespace:'image'}));
    b.onLoad({filter:/.*/,namespace:'image'},()=>({contents:'export default ""'}));
  }}]
});
const {chadHead,attachFace,MOODS,VISEMES}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const original=TextureLoader.prototype.load;
TextureLoader.prototype.load=(_src,onload)=>{const t=new Texture();onload?.(t);return t};
function test(level,cap){
  const group=chadHead(level),mesh=group.getObjectByName('Portrait'),geo=mesh.geometry;
  const p=geo.attributes.position.array,c=geo.attributes.color.array,indices=geo.index.array;
  const start=p.slice(),colors=c.slice(),count=group.children.length;
  const uv=geo.attributes.uv.array,originalUV=uv.slice();
  const face=attachFace(group),ranges=geo.userData.ranges;
  const range=name=>ranges.find(r=>r.part===name);
  const lower=range('lower lip'),upper=range('upper lip'),oral=range('oral'),eye=range('eye');
  if(level==='far'){
    face.pose('laugh','ah',1,1,[1,1]);assert.deepEqual(p,start);assert(!oral);
    console.log(level,'static face, no added mouth geometry');face.dispose();return;
  }
  assert(oral&&lower&&upper&&eye,'Missing mouth or eyes in '+level);
  const width=lower.end-lower.start;
  const separation=col=>p[3*(upper.start+col)+1]-p[3*(lower.start+col)+1];
  const area=(a,b,d)=>(p[b]-p[a])*(p[d+1]-p[a+1])-(p[b+1]-p[a+1])*(p[d]-p[a]);
  const check=[];
  let triangles=0;
  const front=i=>Math.abs(p[i])<.036&&p[i+1]>.012&&p[i+1]<.070&&p[i+2]>.065;
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j]*3,b=indices[j+1]*3,d=indices[j+2]*3;
    if(indices[j]>=oral.start&&indices[j]<oral.end)triangles++;
    if(front(a)&&front(b)&&front(d)&&area(a,b,d)>1e-13)check.push([a,b,d]);
  }
  assert(triangles>0&&triangles<cap,level+' extra triangles '+triangles);
  const fingerprint=()=>Array.from(p.slice(oral.start*3,oral.end*3),v=>v.toFixed(6)).join(',');
  const sounds=new Set();
  for(const v of VISEMES){face.pose('calm',v,1);sounds.add(fingerprint())}
  // Some expressions only move the brow and eyelids. Check these too.
  assert.equal(sounds.size,VISEMES.length);
  const moods=new Set();
  for(const mood of MOODS){
    face.pose(mood);
    moods.add(fingerprint()+Array.from(p.slice(eye.start*3,eye.end*3)).join(','));
    for(const v of VISEMES) for(const blend of [.5,1]){
      face.pose(mood,v,blend);
      for(let i=0;i<width;i++) {
        assert(separation(i)>=-1e-8,level+' crossed lips '+mood+' '+v);
        for(let k=0;k<3;k++){
          const lo=Math.abs(p[(lower.start+i)*3+k]-p[(oral.start+i)*3+k]);
          const hi=Math.abs(p[(upper.start+i)*3+k]-p[(oral.end-width+i)*3+k]);
          assert(Math.max(lo,hi)<1e-7,level+' open seam '+mood+' '+v);
        }
      }
      for(const [a,b,d] of check)assert(area(a,b,d)>0,[level,'fold',mood,v,blend,a/3,b/3,d/3].join(' '));
    }
  }
  assert.equal(moods.size,MOODS.length);
  face.pose('laugh','mbp',1);assert(separation(width>>1)<.0002);
  face.pose('calm','ah',1);const gap=separation(width>>1)*1000;assert(gap>10&&gap<16);
  const aperture=()=>{let low=10,high=-10;for(let i=eye.start;i<eye.end;i++){low=Math.min(low,p[i*3+1]);high=Math.max(high,p[i*3+1])}return high-low};
  face.pose();const lifted=aperture();
  face.pose('calm','rest',0,1);assert(aperture()<lifted*.4);
  face.pose('calm','rest',0,0,[-1,0]);const left=c.slice(eye.start*3,eye.end*3);
  const version=geo.attributes.position.version,stationary=p.slice();
  face.pose('calm','rest',0,0,[1,0]);assert.notDeepEqual(c.slice(eye.start*3,eye.end*3),left);
  assert(p.every(Number.isFinite)&&c.every(Number.isFinite));
  assert.deepEqual(p,stationary,'Gaze alone moved the eyelids');
  assert.equal(geo.attributes.position.version,version,'Gaze alone requested a full position upload');
  face.pose('calm','rest',0,.6,[1,0]);
  assert(geo.attributes.position.version>version,'Blink did not request new geometry');
  assert.notDeepEqual(p,stationary,'Blink left eyes open');
  // Gaze must move both irises, without running off the reserved island.
  const eyes=ranges.filter(r=>r.part==='eye');
  assert.equal(eyes.length,2);
  for(const gaze of [[1,1],[1,-1],[-1,-1],[-1,1]]){
    for(const blink of [0,.55,1]){
      for(const mood of MOODS){
        face.pose(mood,'rest',0,blink,gaze);
        for(const eye of eyes)for(let i=eye.start;i<eye.end;i++){
          const x=2048*uv[i*2],y=1024*uv[i*2+1];
          assert(x>43&&x<213&&y>2&&y<98,'Gaze outside the eye texture');
          assert((uv[2*i]-originalUV[2*i])*gaze[0]<0,'Iris did not move');
        }
      }
    }
  }
  // Process CPU only. This excludes GL uploads, other animation and draw time.
  const gaze=[0,0];
  function animate(i){
    gaze[0]=Math.sin(i/24);gaze[1]=.35*Math.cos(i/16);
    face.pose('smirk',VISEMES[1+Math.floor(i/8)%12],.5+.5*Math.sin(i*.68),Math.max(0,1-(i%120)/5),gaze);
  }
  for(let i=0;i<60;i++)animate(i);
  const startCpu=process.cpuUsage();
  for(let i=0;i<360;i++)animate(i);
  const cpu=process.cpuUsage(startCpu);
  face.dispose();face.pose('laugh');assert.deepEqual(p,start);assert.deepEqual(c,colors);assert.deepEqual(uv,originalUV);
  assert.equal(group.children.length,count);
  console.log(level,triangles,'extra triangles,',moods.size,'moods,',sounds.size-1,'speech shapes + rest, ah',gap.toFixed(2),'mm. Blink, gaze, lip seams and disposal passed.');
  console.log(level,'mean face update CPU over 360 samples',((cpu.user+cpu.system)/360000).toFixed(3),'ms per pose (Node only)');
}
try{for(const [level,cap] of [['ultra',800],['retro',300],['mid',300],['far',0]])test(level,cap)}
finally{TextureLoader.prototype.load=original}
