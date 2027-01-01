// node tests/city-v2-stride.mjs [--break-return] [--src=path/to/candidate]
// Sample the shipped vertex function with WebGL2 transform feedback. No
// JS recreation of the animation, rasterisation, game clock or screenshots.
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {transform} from 'esbuild';
const base=(process.argv.find(a=>a.startsWith('--src='))?.slice(6)??'.')+'/src/game/anaheim/';
const get=path=>readFileSync(base+path+'.ts','utf8');
const shader=get('Crowd').split('const RIG = /* glsl */ `')[1].split('`;')[0];
const {code}=await transform(get('city-v2/HarborStride').replace(/^import .*$/m,'const STREETS_CLOSED=false;'),{loader:'ts',format:'cjs'});
const lib={};
new Function('module',code)(lib);
let rig=shader.replace(/\$\{(HARBOR_\w+)\}/g,(_,key)=>lib.exports[key]).replace('attribute ','in ').replace('attribute ','in ');
if(process.argv.includes('--break-return')) rig=rig.replace('stride = dist/pace','stride = walkS/pace');
if(process.argv.includes('--break-hem'))rig=rig.replace('p.z = clamp(p.z,-room,room);','');
assert(rig.includes('float reach'));
const browser=await chromium.launch({executablePath:process.env.CITY_CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-watchdog','--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage();
 const check=await page.evaluate(rig=>{
   const gl=document.createElement('canvas').getContext('webgl2'), p=gl.createProgram();
   function add(type,source){
     const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
     gl.attachShader(p,s);
   }
   add(gl.VERTEX_SHADER,`#version 300 es
precision highp float;
float urbanNight=1.,urbanRain=0.,urbanClock,urbanMotion;
vec3 position,normal=vec3(1.,0.,0.),instanceColor=vec3(0.);
vec4 kitInfo;
mat4 instanceMatrix=mat4(1.);
out vec4 xyz, angle;
${rig.replace('in vec3 cSign, cHalf; in vec2 cPart;', 'vec3 cSign=vec3(0.), cHalf=vec3(0.); vec2 cPart;')}
void main(){
  int i=gl_VertexID%8, frame=(gl_VertexID/8)%2041, pass=gl_VertexID/(8*2041);
  urbanClock=float(frame)/120.;
  urbanMotion=pass==2?0.:1.;
  instanceMatrix[3].xz=vec2(-7849.86,-8449.41);
  kitInfo=vec4(16.,pass==1?3.1:7.66,0.,0.);
  float side=float(i%2), dx=side*2.-1.;
  if(i<2) {cPart=vec2(10.,8.+side);position=vec3(dx*0.112,0.,0.);}
  else if(i<4) {cPart=vec2(7.,4.+side);position=vec3(dx*0.316,0.68,0.);}
  else if(i<6) {cPart=vec2(8.,6.+side);position=vec3(dx*0.112,0.455,0.);}
  else if(i==6) {cPart=vec2(4.,0.);position=vec3(0.,1.37,0.);}
  else {cPart=vec2(13.,0.);position=vec3(0.,0.004,0.);}
  if(pass==3){
    instanceColor.r=160.;
    cSign=vec3(1.,dx,1.);
    if(i<2){cPart=vec2(5.,0.);position=vec3(0.);}
    else if(i<4){cPart=vec2(8.,6.);position=vec3(-0.112,0.425,dx*0.112);}
    else {cPart=vec2(9.,8.);position=vec3(-0.112,i<6?0.455:0.075,dx*0.106);}
  }
  crowdApply(); xyz=vec4(crowdPos,cWalk); angle=cRot;
  gl_Position=vec4(0.);gl_PointSize=1.;
}`);
   add(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;out vec4 col;void main(){col=vec4(0.);}');
   gl.transformFeedbackVaryings(p,['xyz','angle'],gl.INTERLEAVED_ATTRIBS);
   gl.linkProgram(p);
   if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
   gl.useProgram(p);
   const data=new Float32Array(2041*8*8*4), target=gl.TRANSFORM_FEEDBACK_BUFFER;
   const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data.byteLength,gl.STREAM_READ);gl.bindBufferBase(target,0,b);
   gl.enable(gl.RASTERIZER_DISCARD);gl.beginTransformFeedback(gl.POINTS);
   gl.drawArrays(gl.POINTS,0,data.length/8);gl.endTransformFeedback();
   gl.getBufferSubData(target,0,data);if(gl.getError()||!data.every(Number.isFinite))throw Error('capture');
   const result=[];
   for(let pass=0;pass<3;pass++)for(const hz of [30,60,120]){
     const step=120/hz;
     let slide=[0,0],plants=[0,0],min=1,high=0,shift=0,shadow=0,peak=0,low=10,max=0,opp=0,total=0;
     for(let k=step;k<=2040;k+=step){
       const cur=(pass*2041+k)*64,prev=cur-step*64,s=data[cur+3];
       high=Math.max(high,s);low=Math.min(low,s);
       shadow=Math.max(shadow,Math.abs(data[cur+57]-.004),Math.abs(data[cur+58]-s));
       for(let j=0;j<8;j++){
         const i=cur+8*j,a=prev+8*j,dy=data[i+1],dz=data[i+2]-data[a+2];
         shift=Math.max(shift,Math.hypot(dz,data[i]-data[a],dy-data[a+1]));
         if(j>1)continue;
         min=Math.min(min,dy);peak=Math.max(peak,dy);
         const dir=data[i+4]>0?0:1;
         const z=data[i+2]-s;
         if(Math.abs(s-data[prev+3])*hz>1.1 && Math.abs(z)<.17 && Math.abs(data[a+2]-data[prev+3])<.17 && Math.abs(dy)<.0001 && Math.abs(data[a+1])<.0001){
           plants[dir]++;slide[dir]=Math.max(slide[dir],Math.abs(dz)*hz);
         }
       }
       const dz=data[cur+2]-data[cur+10];
       if(Math.abs(dz)>.24){total++;if((data[cur+18]-data[cur+26])*dz<0)opp++;}
       max=Math.max(max,Math.abs(data[cur+18]-data[cur+26]));
     }
     result.push({pass,hz,high,low,slide,plants,shift,min,peak,shadow,opposition:opp/total,max});
   }
   let closest=1;
   for(let k=0;k<=2040;k++){
     const start=(3*2041+k)*64;
     const v=j=>{
       const i=start+j*8;
       return {y:data[i+1],z:data[i+5]*data[i]+data[i+4]*(data[i+2]-data[i+3])};
     };
     const bottom=v(0),top=v(1);
     for(let j=2;j<6;j++){
       const {y,z}=v(j);
       if(y>=bottom.y)closest=Math.min(closest,top.z+(top.y-y)/(top.y-bottom.y)*(bottom.z-top.z)-Math.abs(z));
       if(j>=4 && y>=bottom.y){
         const foot=v(j+2);
         const atHem=z+(foot.z-z)*(y-bottom.y)/(y-foot.y);
         closest=Math.min(closest,bottom.z-Math.abs(atHem));
       }
     }
   }
   return {result,closest};
 },rig);
 console.log('Hem clearance m',check.closest);
 assert.ok(check.closest>.001,'knee through fabric');
 for(const r of check.result){
   console.log(JSON.stringify(r,(_,v)=>typeof v==='number'?Math.round(v*10000)/10000:v));
   assert.ok(r.shadow<1e-5 && r.min>-.0001,'shoe or contact shadow crosses floor');
   if(r.pass===2){assert.equal(r.shift,0);continue;}
   assert.ok(Math.abs(r.high-(r.pass===1?3.1:7.66))<.0001 && Math.abs(r.low)<.0001,'route endpoints');
   assert.ok(r.plants.every(n=>n>25) && r.slide.every(v=>v<.055),'planted shoe sliding');
   assert.ok(r.opposition>.95 && r.max>.45 && r.peak>.085,'unreadable steps');
   assert.ok(r.shift*r.hz<6.5,'limb snapped');
 }
}finally{await browser.close()}
