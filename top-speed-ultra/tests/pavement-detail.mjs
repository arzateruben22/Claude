import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

// Export the private material hook only in this in-memory test bundle.
const module=await build({stdin:{contents:`
    export {pavementVariation} from './src/game/world/Roads';
    export * from './src/game/textures'; export {ShaderLib} from 'three';`,
    resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',
    plugins:[{name:'test-hook',setup(b) {
      b.onLoad({filter:/\/Roads\.ts$/},({path})=>({
        contents:readFileSync(path,'utf8')+'\nexport {pavementVariation};',loader:'ts'
      }));
    }}]});
const api=await import('data:text/javascript;base64,'+Buffer.from(module.outputFiles[0].contents).toString('base64'));
function shader(kind,detail,style='standard') {
  const m={},sh={fragmentShader:api.ShaderLib[style].fragmentShader};
  api.pavementVariation(m,kind,detail);
  m.onBeforeCompile(sh);
  return sh.fragmentShader;
}
// Read the game's generated base coat before decorative strokes, averaged
// down to 16x16 texels as seen in a distant mip. No canvas or WebGL needed.
globalThis.document={createElement:()=>({getContext(){return {
  createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),
  putImageData:im=>this.pixels=im.data, beginPath(){}, moveTo(){}, lineTo(){}, stroke(){}
}}})};
api.configureTextures(512,1);
const n=16;
function field(kind) {
  const {width:w,pixels:data}=(kind==='slab'?api.pcc():api.asphalt()).map.image;
  const mip=new Float64Array(n*n), mean=new Float64Array(n);
  for(let j=0;j<w;j++) for(let i=0;i<w;i++) {
    const x=Math.floor(i*n/w), y=Math.floor((w-j-1)*n/w);
    const val=(data[4*(i+j*w)+1]/255)**2.2*(n/w)**2;
    mip[x+y*n]+=val;mean[x]+=val/n;
  }
  // Ignore the continuous wheel paths. Compare only local variation along a lane.
  const at=(x,y)=>mip[x%n+(y%n)*n]-mean[x%n];
  return (u,v)=>{
    const a=fract(u)*n+n-0.5,b=fract(v)*n+n-0.5;
    const x=Math.floor(a),y=Math.floor(b),f=a-x,g=b-y;
    return (1-g)*((1-f)*at(x,y)+f*at(x+1,y))+g*((1-f)*at(x,y+1)+f*at(x+1,y+1));
  };
}
const fract=x=>x-Math.floor(x);
function hash(i,j,period) {
  const x=fract(i%period*0.1031), y=fract(j%period*0.1031);
  const t=x*(y+33.33)+y*(x+33.33)+x*(x+33.33);
  return fract((x+y+2*t)*(x+t));
}
for(const kind of ['slab','patch']) {
  assert.equal(shader(kind,true,'toon'),api.ShaderLib.toon.fragmentShader);
  assert(!/pvPhase|pvUv/.test(shader(kind,false)),'High shader changed');
  const gl=shader(kind,true);
  for(const name of ['map','normalMap','roughnessMap'])
    assert(gl.includes('texture2D( '+name+', pvUv )'),name+' coordinates no longer match');
  const [,du,dv,jitter]=gl.match(/dot\( id, vec2\( ([.\d]+), ([.\d]+) \) \) \+ ([.\d]+) \* pvH/);
  const gain=Number(gl.match(/pvUv\.y \+= ([.\d]+) \* pvMask/)[1]);
  const phase=(i,j)=>fract(du*i+dv*(j%250)+jitter*hash(i,j,250))-.5;
  // Compare the generated detail settings to the ca925f5 UV displacement.
  function coord(u,v,old) {
    const x=fract(u),t=v+(kind==='slab' ? 0.06*x : 0),y=fract(t);
    const i=Math.floor(u),j=Math.floor(t),a=(4*x*(1-x))**2,b=(4*y*(1-y))**2;
    if(old) return v+(hash(i,j,251)-.5)*.52*a*b;
    const s=phase(i,j),f=y*y*(3-2*y);
    const shift=kind==='slab'?s*b:s*(1-f)+phase(i,j+1)*f;
    return v+gain*a*(2-a)*shift;
  }
  for(let i=0;i<100;i++) {
    const x=i/100;
    assert.equal(coord(2,x),x);
    if(kind==='slab') assert.equal(coord(x,3-.06*x),3-.06*x);
    else assert(Math.abs(coord(x,1000+x)-coord(x,x)-1000)<1e-8);
  }
  const sample=field(kind);
  function similarity(old) {
    let aa=0,bb=0,ab=0;
    for(let i=0;i<5;i++) for(let j=2;j<41;j++) {
      for(let p=0;p<32;p++) for(let q=0;q<32;q++) {
        const x=(p+.5)/32,y=(q+.5)/32;
        const u=i+x,v=j+y-(kind==='slab' ? 0.06*x : 0);
        const t=coord(u,v,old);
        assert((coord(u,v+1e-5,old)-t)/1e-5>.19,'folded pavement');
        // Exclude the joints. Their alignment should survive the shift.
        if(x<.08||x>.92||(kind==='slab'&&(y<.085||y>.915))) continue;
        const a=sample(u,t),b=sample(u+1,coord(u+1,v,old));
        aa+=a*a;bb+=b*b;ab+=a*b;
      }
    }
    return ab/Math.sqrt(aa*bb);
  }
  const prior=similarity(true),current=similarity(false);
  console.log(kind,'adjacent-lane similarity',prior.toFixed(4),'->',current.toFixed(4));
  assert(current<prior*.8,'excessive repeated detail on '+kind);
}
