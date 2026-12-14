// node tests/venue-sound.mjs
import { build } from 'esbuild';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const { outputFiles } = await build({
  entryPoints: ['src/onfoot/lot57/ambience.ts'], bundle:true, format:'iife', globalName:'room', write:false,
});
const b = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await b.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addScriptTag({ content:outputFiles[0].text });
  const [hall,patio,lot,road,closed] = await page.evaluate(() => {
    window.sound = new room.PatioSound();
    return [[-38,-25],[-43,11],[6,27],[-42,-55],[-38,-25]].map(([x,z],i)=>room.roomMix(x,z,i!==4,.9,0));
  });
  assert.ok(hall.music > patio.music && patio.music > lot.music);
  assert.ok(hall.cutoff > patio.cutoff && patio.cutoff > lot.cutoff);
  assert.ok(road.street > lot.street && lot.street > hall.street);
  assert.equal(closed.music + closed.voices, 0);
  assert.ok(closed.street > 0);
  console.log('PASS door spill, street distance and closing time');
  await page.mouse.click(110,110);
  await page.waitForFunction(() => sound.stats().state === 'running');
  const [start,stop,done] = await page.evaluate(() => {
    sound.update(-38,-25,true,.9,0,false);
    const a = sound.stats(); sound.update(-38,-25,false,0,1,false);
    const b = sound.stats(); sound.dispose();
    return [a,b,sound.stats()];
  });
  assert.ok(start.playing && !stop.playing && !done.state);
  await page.mouse.click(90,120);
  assert.equal(await page.evaluate(() => sound.stats().state), undefined);
  assert.deepEqual(errors,[]);
  console.log('PASS first gesture, station stop, dispose and no restart');
} finally { await b.close(); }
