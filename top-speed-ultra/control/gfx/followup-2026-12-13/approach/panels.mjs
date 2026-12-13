// Look at one real freeway sign at the same projected size on the phone.
// Warm a dense junction then leave, counting shared sign texture disposals.
import {open,close} from '../../freeway-pass4/scripts/lib.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [game,tag]=process.argv.slice(2);
try {
  const {page,errors}=await open({game,landscape:true,dpr:1,settings:{quality:'low',style:'standard'}});
  const {png,...info} = await page.evaluate(()=>{
    const g=window.__game;
    g.hold(true);g.attract=false;g.mode='free';g.setPaused(true);
    g.leaveCity();g.setCam('chase');
    const r=g.net.paths[124];
    g.placeCar(r,r.end-175,0,0);
    for (let i=0;i<10;i++) g.stream(600);
    const textures=new Set(), released=new Map();
    let sign, faces=0;
    g.scene.updateMatrixWorld(true);
    g.roads.group.traverse(o=>{
      if(!o.userData.ownMat || !o.material?.map)return;
      const t=o.material.map;
      if(t.image.width!==2*t.image.height)return;
      sign??=o; faces++; textures.add(t);
    });
    for(const t of textures) t.addEventListener('dispose',()=>released.set(t,(released.get(t)??0)+1));
    const c=g.camera, pos=sign.getWorldPosition(c.position.clone());
    const n=sign.getWorldDirection(c.position.clone());
    c.position.copy(pos).addScaledVector(n,19); c.position.y-=6.3; c.up.set(0,1,0);
    c.lookAt(pos); c.fov=38;c.updateProjectionMatrix();
    g.env.set('day','clear',true);g.env.flushEnv();g.env.follow(pos,c,0,0,g.carVel.set(0,0,0));
    g.draw(1000,0);
    const png=g.renderer.domElement.toDataURL('image/png');
    const width=sign.material.map.image.width;
    g.roads.clear();
    return {pos:pos.toArray(),width,faces,distinct:textures.size,released:released.size,
      maxReleases:Math.max(0,...released.values()),png};
  });
  console.log(info);
  writeFileSync('tests/out/followup/'+tag+'-gantry.png',Buffer.from(png.split(',')[1],'base64'));
  assert.deepEqual(errors,[]);
  assert(info.faces>0);
  if (tag!=='before') {
    assert.equal(info.released,info.distinct);
    assert.equal(info.maxReleases,1);
  }
}finally{await close();}
