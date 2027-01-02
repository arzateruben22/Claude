// node tests/chad-bounce.mjs --self-test
// Material composition only. Use tools/chad/place.mjs for a real shader draw.
import assert from 'node:assert/strict';
import {Color,Group,Mesh,MeshStandardMaterial,ShaderLib} from 'three';
import {load} from './chad-load.mjs';

const {make,dressForVenue,withFillRim,withFill}=await load(`
  export {dressForVenue} from './src/onfoot/chad/venue';
  export {withFillRim} from './src/onfoot/venues/sportsbar/look';
  export {withFill} from './src/onfoot/lot57/crowdview';`,'dataurl');
const regular=new Group(),dummy=new Mesh(undefined,new MeshStandardMaterial());
dummy.name='Tailoring';regular.add(dummy);
const stock=dummy.material.onBeforeCompile;
dressForVenue(regular,true);
assert.equal(dummy.material.onBeforeCompile,stock);
const check=(source,head)=>{
  assert.equal(source.match(/float keySide =/g)?.length,1,'missing or repeated bounce');
  assert.equal(source.includes('float satin ='),head,'hair reflection on wrong mesh');
  assert.equal(source.includes('float sweep = wave'),head,'missing or misplaced strand reflection');
  if(head)assert(source.includes('#ifdef USE_MAP')&&source.includes('step(vMapUv.x,.104)'),'lost hair mask');
  assert(source.indexOf('vec3 outgoingLight =')<source.indexOf('float keySide ='));
  assert(source.indexOf('#include <opaque_fragment>')>source.indexOf('float keySide ='));
  assert(source.includes('totalEmissiveRadiance.r / max(base.r,.015)'),'missing link to venue light');
  assert(source.includes('#include <emissivemap_fragment>'),'removed venue fill hook');
};
for(const tier of ['ultra','retro']){
  // Check actual texture coordinates at every detail level. A dark
  // eyebrow or the back of the skull must never pick up a hair glint.
  for(const lod of [0,1,2]){
    const driver=make(tier,undefined,lod);
    if(lod===2){
      // At distance the head joins the suit and has no separate shader.
      dressForVenue(driver.group,false);
      assert.equal(driver.group.getObjectByName('Portrait'),undefined);
      const shader={...ShaderLib.standard,uniforms:{}};
      driver.group.getObjectByName('Tailoring').material.onBeforeCompile(shader);
      check(shader.fragmentShader,false);
      console.log(tier,'far merged mesh excludes strand response');
      driver.dispose();
      continue;
    }
    const g=driver.group.getObjectByName('Portrait').geometry,uv=g.getAttribute('uv');
    let hair=0;
    for(const {part,start,end} of g.userData.ranges){
      for(let i=start;i<end;i++){
        const x=uv.getX(i),y=uv.getY(i);
        const inside=x<=.104&&y>=.40&&y<=.77;
        assert.equal(inside,part==='wave',tier+' '+lod+' '+part+' '+x+' '+y);
        if(inside)hair++;
      }
    }
    assert(hair>0);
    console.log(tier,'level',lod,hair,'strand vertices, other features excluded');
    driver.dispose();
  }
  const actor=make(tier).group;
  const parts=['Portrait','Tailoring'].map(n=>actor.getObjectByName(n).material);
  const before=parts.map(m=>m.map);
  dressForVenue(actor,false);
  const keys=parts.map(m=>m.customProgramCacheKey());
  for(const low of [true,false,true,false])dressForVenue(actor,low);
  for(const [i,m] of parts.entries()){
    assert.equal(m.map,before[i]);
    assert.equal(m.customProgramCacheKey(),keys[i]);
    const shader={...ShaderLib.standard,uniforms:{}};
    m.onBeforeCompile(shader);
    const f=shader.fragmentShader;
    check(f,i===0);
    if(process.argv.includes('--self-test')){
      if(i===0)assert.throws(()=>check(f.replace('step(vMapUv.x,.104)','1.'),true),/lost hair mask/);
      for(const bad of [ShaderLib.standard.fragmentShader,f+f,f.replace('totalEmissiveRadiance.r','1.'),f.replace('#include <opaque_fragment>','')]){
        assert.throws(()=>check(bad,i===0));
      }
      assert.throws(()=>check(f,i!==0));
    }
  }
  for(const wrap of [withFillRim,withFill]){
    const subject=make(tier).group;
    dressForVenue(subject,true);
    const fill={value:new Color(.11,.08,.05)};
    for(const name of ['Portrait','Tailoring']){
      const m=subject.getObjectByName(name).material;
      wrap(m,fill);
      const shader={...ShaderLib.standard,uniforms:{}};
      m.onBeforeCompile(shader);
      check(shader.fragmentShader,name==='Portrait');
      assert.equal(shader.uniforms.uFill,fill);
      assert.equal(shader.fragmentShader.match(/uniform vec3 uFill;/g)?.length,1);
      assert(shader.fragmentShader.indexOf('diffuseColor.rgb * uFill')>0);
      assert(shader.fragmentShader.indexOf('diffuseColor.rgb * uFill')<shader.fragmentShader.indexOf('float keySide ='));
    }
  }
  console.log(tier,'both venue hooks preserve the fill, rim and driver lighting in order');
  console.log(tier,'stable materials, same maps, one bounce per surface, hair limited to head');
}
if(process.argv.includes('--self-test'))console.log('Rejected missing fill, duplicate fill, disconnected light, broken insertion and lost hair mask');
