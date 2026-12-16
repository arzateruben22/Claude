// Rebuild with node build-crown.mjs. glTF coordinates, +Y up, +Z forward.
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { crownPose } from './black-crown.mjs';

const P = Math.PI, sin = Math.sin, cos = Math.cos;
const seated = crownPose({scene:'wardrobe',camera:'preview',equipped:true,enabled:true,
  competitive:false,labelsClear:true,heightAvailable:0.31,radiusAvailable:0.57}).plates;
assert.equal(seated.length,4);
const model = {
  asset:{version:'2.0',generator:'OC Ultra / Black Crown'}, scene:0,
  scenes:[{nodes:seated.map(p=>p.index)}],
  nodes:seated.map(({index,yaw,offset})=>({name:'Plate_'+index,mesh:0,
    translation:offset,rotation:[0,sin(yaw/2),0,cos(yaw/2)]})),
  meshes:[{name:'Black Crown Quarter',primitives:[]}],
  materials:[],accessors:[],bufferViews:[],buffers:[]
};
const groups=[];
function material(name,color,metallicFactor,roughnessFactor,glow=0){
  model.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],
    metallicFactor,roughnessFactor},emissiveFactor:color.map(c=>c*glow)});
  const group={positions:[],normals:[]};
  groups.push(group);
  return group;
}
const onyx=material('Onyx',[.012,.013,.017],.38,.24);
const steel=material('Black steel',[.056,.06,.073],.65,.27);
const trim=material('Platinum',[.87,.84,.81],.8,.19);
const white=material('Brilliant',[1,.99,.97],.12,.13,.24);
const ice=material('Crystal facets',[.60,.71,.84],.32,.17,.12);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
function tri(mat,a,b,c){
  const n=cross(sub(b,a),sub(c,a)), len=Math.hypot(...n);
  assert(len>1e-10);
  for(const v of [a,b,c]){
    assert(Math.hypot(v[0],v[2])<=seated[0].radius && v[1]>=0 && v[1]<=.21);
    mat.positions.push(...v);
    mat.normals.push(...n.map(w=>w/len));
  }
}
function quad(m,a,b,c,d){tri(m,a,b,c);tri(m,a,c,d)}
const polar=(t,r,y,x=0)=>[sin(t)*r+cos(t)*x,y,cos(t)*r-sin(t)*x];
// A continuous stepped section under the two kites. The end sections are identical.
const steps=16;
const angle=i=>(i/steps-.5)*P/2;
function section(i){
  const h=[.065,.066,.082,.107,.126,.107,.082,.066][i%8];
  return [[.302,0],[.330,0],[.335,.004],[.335,.009],[.334,.011],
    [.334,.031],[.335,.033],[.335,.038],[.330,.042],[.326,h-.004],
    [.326,h],[.299,h],[.299,.004]].map(([r,y])=>polar(angle(i),r,y));
}
const edge=[onyx,trim,trim,trim,steel,trim,trim,trim,onyx,trim,steel,onyx,steel];
for(let i=0;i<steps;i++){
  const a=section(i), b=section(i+1);
  edge.forEach((m,k)=>{const j=(k+1)%a.length;quad(m,a[k],b[k],b[j],a[j])});
}
for(const i of [0,steps]){
  const ring=section(i), mid=polar(angle(i),.316,.022);
  if(i===steps) ring.reverse();
  ring.forEach((a,k)=>tri(onyx,mid,a,ring[(k+1)%ring.length]));
}
// Match all four joins after float32 conversion and placement.
for(const p of seated) for(const [i,a] of section(steps).entries()){
  const place=(v,t)=>polar(t,Math.fround(v[2]),Math.fround(v[1]),Math.fround(v[0]));
  const left=place(a,p.yaw), right=place(section(0)[i],seated[(p.index+1)%4].yaw);
  assert(Math.hypot(...sub(left,right))<1e-7);
}
for(const t of [-P/8,P/8]){
  // Rings run bottom, right, tip, left in the plane tangent to the band.
  const kite=(w,b,y,h,r)=>[[0,b],[w,y],[0,h],[-w,y]].map(([x,z])=>polar(t,r,z,x));
  const back=kite(.070,.050,.124,.209,.313);
  const rim=kite(.070,.050,.124,.209,.335);
  const bevel=kite(.064,.056,.124,.200,.341);
  const seat=kite(.036,.065,.107,.150,.360);
  const lip=kite(.029,.073,.107,.142,.362);
  const stone=kite(.025,.078,.107,.136,.366);
  const table=kite(.011,.095,.107,.120,.378);
  quad(onyx,...[...back].reverse());
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    const connect=(m,a,b)=>quad(m,a[i],a[j],b[j],b[i]);
    connect(steel,back,rim); connect(trim,rim,bevel);
    connect(onyx,bevel,seat); connect(trim,seat,lip); connect(steel,lip,stone);
    const mid=polar(t,.374,(stone[i][1]+stone[j][1])/2,
      (i<2?1:-1)*.010);
    tri(i%2?white:ice,stone[i],stone[j],mid);
    tri(white,stone[i],mid,table[i]); tri(ice,mid,stone[j],table[j]);
    tri(i%2?ice:white,table[i],mid,table[j]);
  }
  quad(white,...table);
}
// One shared flat-shaded mesh with embedded attribute data.
const chunks=[];
let size=0;
function attribute(data,position){
  const buf=Buffer.from(new Float32Array(data).buffer);
  const id=model.accessors.length;
  const a={bufferView:id,componentType:5126,count:data.length/3,type:'VEC3'};
  if(position){
    const columns=[0,1,2].map(i=>data.filter((_,k)=>k%3===i).map(Math.fround));
    a.min=columns.map(c=>Math.min(...c));a.max=columns.map(c=>Math.max(...c));
  }
  model.accessors.push(a);
  model.bufferViews.push({buffer:0,byteOffset:size,byteLength:buf.length,target:34962});
  chunks.push(buf);size+=buf.length;
  return id;
}
groups.forEach(({positions,normals},material)=>model.meshes[0].primitives.push({
  material,attributes:{POSITION:attribute(positions,true),NORMAL:attribute(normals,false)}
}));
model.buffers.push({byteLength:size});
const json=Buffer.from(JSON.stringify(model));
const pad=Buffer.alloc((4-json.length%4)%4,32);
const header=(...words)=>Buffer.from(new Uint32Array(words).buffer);
const output=Buffer.concat([header(0x46546c67,2,28+json.length+pad.length+size),
  header(json.length+pad.length,0x4e4f534a),json,pad,header(size,0x004e4942),...chunks]);
writeFileSync(new URL('./black-crown.glb',import.meta.url),output);
console.log('Black Crown:',output.length,'bytes,',size/72*4,'triangles across 4 plates.');
