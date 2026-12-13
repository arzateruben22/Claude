// From the game root, node <this script> <frozen HTML> <output folder> before|after
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const [game, dir, tag] = process.argv.slice(2);
const source = readFileSync('tests/regression.mjs', 'utf8');
const scan = source.match(/const LANES_SCAN = ([\s\S]*?\n});/)[1];
const {page, errors} = await open({game, dpr:1, landscape:true, settings:{quality:'low', style:'standard', adaptive:false}});
try {
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true); g.attract = false; g.setPaused(true); g.setCam('chase'); g.traffic.cars.length = 0;
  });
  const lanes = await page.evaluate(`(${scan})([794])`);
  console.log(tag, 'lane scan', JSON.stringify(lanes));
  const stats = await page.evaluate(() => {
    const p = window.__game.net.paths[794], q = p.next, j = p.out.find(j => j.to === q);
    let grade = 0, mismatch = 0, crest = 0;
    for (let s = 660; s <= p.len; s += 2) {
      const y = p.height(s);
      grade = Math.max(grade, Math.abs(y - p.height(s - 10)) / 10);
      if (s + 10 < p.len) crest = Math.max(crest, (2 * y - p.height(s - 10) - p.height(s + 10)) / 100);
      if (s < 912) continue;
      const a = p.at(s, 0), b = q.project(a.x, a.z, j.toS + s - p.len);
      mismatch = Math.max(mismatch, Math.abs(q.height(b.s) - y));
    }
    return {grade, mismatch, crestSpeed:Math.sqrt(9.81 / crest), junction:Math.abs(p.height(p.len) - q.height(j.toS))};
  });
  console.log(tag, 'profile', JSON.stringify(stats));
  for (const [name, s, back, side, up, ahead] of [
    ['approach', 878, 12, 1, 3.5, 32],
    ['profile', 892, 25, 50, 8, 8],
    ['merge', 914, 8, 1.1, 1.8, 16],
  ]) {
    const {pic,...metrics} = await page.evaluate(({s,back,side,up,ahead}) => {
      const g = window.__game, m = g.net.paths[794], p = g.phys;
      g.placeCar(m, s, 0, 0);
      for (let j = 0; j < 10; j++) g.stream(500);
      g.car.update(0, 1, p, false, 0, m); g.traffic.render(1, 0, g.car.root.position, false);
      const C = m.at(s, 0), t = m.at(s+ahead, 0), sn = Math.sin(C.h), cs = Math.cos(C.h);
      const ox = Math.round(p.x), oz = Math.round(p.z), c = g.camera;
      c.position.set(C.x-back*sn-side*cs-ox, C.y+up, C.z-back*cs+side*sn-oz);
      c.up.set(0,1,0); c.lookAt(t.x-ox,t.y,t.z-oz); c.fov = 60; c.updateProjectionMatrix();
      g.env.set('day','clear',true); g.env.follow(g.car.root.position,c,0,0,g.carVel.set(0,0,0));
      g.draw(1000, 0);
      return {pending:g.roads.pending(p.x,p.z),tiles:g.terrain.left,calls:g.perfCalls,tris:g.perfTris,pic:g.renderer.domElement.toDataURL('image/png')};
    }, {s,back,side,up,ahead});
    console.log(tag, name, JSON.stringify(metrics));
    writeFileSync(path.join(dir, tag + '-' + name + '.png'), Buffer.from(pic.split(',')[1], 'base64'));
  }
  console.log('page errors', errors);
} finally { await close(); }
