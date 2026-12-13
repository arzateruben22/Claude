// Compare the same map-space camera as the I-5 north off-ramp changes layers.
// Both builds use the ramp's direction and camera height relative to the street.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';

const [game,tag] = process.argv.slice(2);
const out = 'tests/out/second';
mkdirSync(out,{recursive:true});
try {
  const {page,errors} = await open({game,dpr:1,settings:{quality:'low',style:'standard'}});
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true); g.attract = false; g.setPaused(true); g.mode = 'free'; g.setCam('chase');
    const r = g.net.paths[124], at = r.at(r.end-30,0);
    g.placeCar(r,r.end-30,0,10);
    g.enterCity(at,124);
  });
  for (const width of [375,1440]) {
    await page.setViewportSize({width,height:width===375 ? 812 : 810});
    for (const time of ['day','night']) {
      const {image,...info} = await page.evaluate(time => {
        const g = window.__game, p = g.phys, r = g.net.paths[124];
        const at = r.at(r.end-30,0), sn = Math.sin(at.h), cs = Math.cos(at.h);
        g.resize(); g.env.set(time,'clear',true); g.env.flushEnv(); g.stream(500);
        g.car.update(0,1,p,false,0,g.path); g.traffic.render(1,0,g.car.root.position,false);
        g.city.group.updateMatrixWorld(true);
        const c = g.camera;
        const x = at.x + g.city.group.matrix.elements[12], z = at.z + g.city.group.matrix.elements[14];
        const m = g.city.group.matrix.elements;
        const y = m[1]*at.x + m[9]*at.z + m[13];
        c.position.set(x-sn*5.5,y+3.2,z-cs*5.5); c.up.set(0,1,0);
        c.lookAt(x+sn*29,y+0.6,z+cs*29); c.fov=58; c.updateProjectionMatrix();
        g.env.follow(g.car.root.position,c,0,0,g.carVel.set(0,0,0)); g.draw(1000,0);
        const gl = g.renderer.getContext();
        if (gl.isContextLost()) throw Error('Lost context');
        return {cameraX:at.x-sn*5.5,cameraZ:at.z-cs*5.5,x:p.x,z:p.z,y:p.y,
          calls:g.perfCalls,tris:g.perfTris,image:gl.canvas.toDataURL('image/png')};
      },time);
      const file = out+'/'+tag+'-join-'+width+'-'+time+'.png';
      writeFileSync(file,Buffer.from(image.split(',')[1],'base64'));
      console.log(file,JSON.stringify(info));
    }
  }
  assert.deepEqual(errors,[]);
} finally { await close(); }
