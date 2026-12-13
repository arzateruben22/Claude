// node views.mjs <baseline.html> <output directory> before [quality] [draw count]
// Place the second frozen build under <output directory>/after/ to shoot the pair.
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
import fs from 'node:fs';
import path from 'node:path';
const [first, dir, name, quality = 'low', count = '1'] = process.argv.slice(2);
const second = path.join(dir, 'after', 'top-speed-ultra.html');
const jobs = [[first, name]];
if (name === 'before' && fs.existsSync(second)) jobs.push([second, 'after']);
for (const [game,tag] of jobs) await shoot(game, tag);
await close();

async function shoot(game, tag) {
  console.log(tag);
  const {page, ctx, errors} = await open({landscape: true, dpr: 1, settings: {quality, style: 'standard', qualityChosen: true, adaptive: false}, game});
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true); g.attract = false; g.setPaused(true); g.setCam('chase'); g.traffic.cars.length = 0;
  });
  for (const [name, id, s, back, up, side, target, height] of [
    ['57', 9, 0, 16, -1.6, -9, -5, -1.8],
    ['r841', 841, 0, 10, -0.6, -4, -1, -1],
    ['241', 17, 17840, 5, -0.25, 16, 10, -0.15],
    ['loop', 1021, 354, 7, -2, -14, -4, -2],
  ]) {
    const {pic, ...stats} = await page.evaluate(({id,s,back,up,side,target,height,count}) => {
      const g = window.__game, m = g.net.paths[id], p = g.phys;
      g.placeCar(m, s, 0, 0);
      for (let j = 0; j < 10; j++) g.stream(500);
      g.car.update(0, 1, p, false, 0, m); g.traffic.render(1, 0, g.car.root.position, false);
      const C = m.at(s, 0), t = m.at(s, target), sn = Math.sin(C.h), cs = Math.cos(C.h);
      const ox = Math.round(p.x), oz = Math.round(p.z), c = g.camera;
      c.position.set(C.x - back * sn - side * cs - ox, C.y + up, C.z - back * cs + side * sn - oz);
      c.up.set(0, 1, 0); c.lookAt(t.x - ox, t.y + height, t.z - oz); c.fov = 60; c.updateProjectionMatrix();
      g.env.set('day', 'clear', true); g.env.follow(g.car.root.position, c, 0, 0, g.carVel.set(0, 0, 0));
      const gl = g.renderer.getContext(), buf = new Uint8Array(4), ms = [];
      for (let i = 0; i < count; i++) {
        const t0 = performance.now(); g.draw(1000, 0);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); ms.push(Math.round(performance.now() - t0));
      }
      return {quality:g.settings.quality, pending:g.roads.pending(p.x,p.z), tiles:g.terrain.left, ms, calls:g.perfCalls, tris:g.perfTris, pic:g.renderer.domElement.toDataURL('image/png')};
    }, {id,s,back,up,side,target,height,count});
    console.log(name, JSON.stringify(stats));
    fs.writeFileSync(path.join(dir, [tag, quality, name].join('-') + '.png'), Buffer.from(pic.split(',')[1], 'base64'));
  }
  console.log(errors);
  await ctx.close();
}
