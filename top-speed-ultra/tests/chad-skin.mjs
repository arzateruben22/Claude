// node tests/chad-skin.mjs [--self-test]
// Compare the portrait's decoded forehead with vertex albedo on both
// knuckles, the arm material and the sill mesh under three fixed illuminants.
// This isolates skin continuity without conflating a shadow with a new dye.
import {Color,Matrix4,Vector3} from 'three';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {load} from './chad-load.mjs';
const api=await load("export {armLookOf,buildBlockyArms} from './src/onfoot/blocky/arms'");
const ids=['luna','mateo-reyes','danny-tran','marcus-bell','jas-cruz','kate-morgan','leila-farahani','chadaline'];
const arm=id=>api.armLookOf(id,{scale:1});
const stock=arm('chad'),others=ids.map(arm);
const self=process.argv.includes('--self-test');
const readings={
  day:[1,.99,.97],
  sunset:[1.03,.64,.39],
  night:[.17,.23,.41]
};
const median=a=>a.sort((a,b)=>a-b)[a.length>>1];
const rgb=c=>c.clone().convertLinearToSRGB().toArray().map(x=>Math.round(255*x));
function face(file){
  // The UV collar, hairline, glints, brow and beard are deliberately excluded.
  const sample=execFileSync('python3',['-c',`
from PIL import Image
from statistics import median
import sys
im=Image.open(sys.argv[1]).convert('RGB')
w,h=im.size
a=[im.getpixel((x,y)) for y in range(int(.35*h),int(.40*h)) for x in range(int(.42*w),int(.58*w))]
print(*[int(median(c)) for c in zip(*a)])`,file]);
  return new Color().setRGB(...String(sample).trim().split(/ +/).map(x=>Number(x)/255)).convertSRGBToLinear();
}
function compare(a,b,light,what){
  const lit=c=>rgb(c.clone().multiply(new Color(...readings[light])));
  const A=lit(a),B=lit(b);
  const worst=Math.max(...A.map((v,i)=>Math.abs(v-B[i])));
  assert(worst<18,what+' '+light+' mismatch '+A+' vs '+B);
  return worst;
}
for(const tier of ['ultra','retro']){
  globalThis.__realChad=tier;globalThis.__chadState='ready';
  assert.deepEqual(ids.map(arm),others,'Changed another driver');
  const look=arm('chad');
  assert.equal(look.watch.side,'L');assert(look.watch.diamonds);
  assert.equal(look.sleeve.cuff,0xf5f4f1);assert.equal(look.sleeve.color,0x242634);
  const actor=api.make(tier),suit=actor.group.getObjectByName('Tailoring').geometry;
  const baked=face(actor.group.getObjectByName('Portrait').material.map.name);
  const hands=[];
  for(const side of ['L','R']){
    const {start,end}=suit.userData.ranges.find(r=>r.part==='hand'+side);
    const values=[[],[],[]];
    for(let i=start;i<end;i++){
      const p=suit.attributes.position;
      if(Math.abs(p.getX(i))<.26||p.getY(i)>.87||p.getY(i)<.8)continue;
      new Color().fromBufferAttribute(suit.attributes.color,i).toArray().forEach((v,j)=>values[j].push(v));
    }
    assert(values[0].length>=2,'No knuckle samples '+side);
    hands.push(new Color(...values.map(median)));
  }
  const arms=api.buildBlockyArms({look,quality:tier==='ultra'?'high':'phone'});
  const at={turn:.57,back:false,eye:new Vector3(-.33,1.05,0),moved:new Vector3(-.28,.2,0),yaw:1.04,
    leaf:new Matrix4(),pull:new Vector3(-.7,.6,-.25),sill:new Vector3(-.84,.3,-.05),
    flat:{up:.03,len:new Vector3(-.2,-.04,-.97)},view:new Matrix4()};
  for(const [name,step,angle] of [['wheel',null,0],['left',null,-.55],['right',null,.55],['sill',at,0],['return',{...at,back:true},0]]){
    arms.leave(step);arms.setWheelAngle(angle,1/60);
    const skin=arms.group.children.find(m=>m.material?.userData?.bareSkin);
    assert(skin,'No actual hand material '+name);
    for(const light of Object.keys(readings)){
      for(const hand of hands)compare(baked,hand,light,'body');
      compare(baked,skin.material.color,light,name);
      if(self)assert.throws(()=>compare(baked,new Color(0xc9c9c9),light,name),/mismatch/);
    }
  }
  console.log('PASS',tier,'face',rgb(baked),'hands',hands.map(rgb),'wheel and sill',rgb(new Color(look.skin)));
  actor.dispose();globalThis.__chadState='failed';
  assert.deepEqual(arm('chad'),stock,'Fallback kept the new skin');
}
if(self)console.log('PASS deliberate grey material rejected in all 30 checks');
