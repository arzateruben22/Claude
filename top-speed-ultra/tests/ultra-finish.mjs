// Standalone fixture. Uses the game's car, parked lot and showroom modules, no built game or on-foot build.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {venueBrowser} from './venue-browser.mjs';

const result = await build({
  stdin:{contents:`
    export * from './src/ultra/finish';
    export {installUltra,refreshUltra} from './src/ultra/bridge';
    export {ITEMS} from './src/ultra/rules';
    export {PlayerCar} from './src/game/vehicle/PlayerCar';
    export {lookFor} from './src/game/drivers';
    export {SPEC} from './src/game/vehicle/Physics';
    export {CAR_IDS} from './src/preview/car-shape';
    export {yourCar} from './src/onfoot/lot57/lot';
    export {buildReveal} from './src/preview/reveal';
    export {restyleCar} from './src/preview/car';
    export {WebGLRenderer,ACESFilmicToneMapping} from 'three';
  `,resolveDir:process.cwd()},
  bundle:true,write:false,format:'iife',globalName:'fixture',define:{'import.meta.env':'{}'},
  loader:{'.webp':'dataurl','.png':'dataurl','.jpg':'dataurl'},   // (the OC Halo's body asks for the drivers' faces)
});
const browser = await venueBrowser();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,180)); });
  await page.route('https://local.invalid/', r => r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.goto('https://local.invalid/');
  await page.addScriptTag({content:result.outputFiles[0].text});
  console.log(await page.evaluate(() => {
    const {installUltra,refreshUltra,watchFinish,carFinish,plateText,selectTag,PlayerCar,lookFor,SPEC,CAR_IDS,yourCar,ITEMS} = fixture;
    const check = (b,msg) => { if (!b) throw new Error(msg); };
    const spec = JSON.stringify(SPEC);
    const state = {owned:[],equipped:{paint:'midnight_chrome',plate:'custom_plate',light:'pacific_tide_underglow',garage:'prism_garage_lighting'}};
    installUltra(() => state);
    const unworn = carFinish();
    check(!unworn.paint && !unworn.tag && !unworn.tide && !unworn.prism, 'equipped without owning');
    const paints = ITEMS.filter(i => i.slot === 'paint' && i.id !== 'aurora_wrap');
    for (const i of paints) check(carFinish(i.id).paint.hex === parseInt(i.hex.slice(1),16), i.id);
    check(!carFinish('aurora_wrap').paint && !carFinish().paint && !state.owned.length,'try-on leaked');
    let refits = 0;
    const off = watchFinish(() => refits++);
    refreshUltra(); check(refits === 0,'unrelated progress refitted car');
    state.owned = Object.values(state.equipped); refreshUltra();
    check(refits === 1,'missing equip refresh');
    selectTag('SUNSET'); selectTag('UNAPPROVED');
    check(refits === 2 && plateText() === 'SUNSET','tag text or missing refresh');
    off();
    const owned = state.owned, player = new PlayerCar();
    for (const car of CAR_IDS) {
      const cfg = {car,paint:0x784822,quality:'phone',mirrors:'env',look:lookFor('closer','m',0),presentation:'m',nails:null};
      state.owned = []; player.configure(cfg);
      const body = player.exterior, original = player.mats.paint, mirrors = player.mats.mirrorPaint;
      const lacquer = player.mats.rearPaint;
      const panel = lacquer && body.children.find(m => m.material === lacquer);
      const rearGeometry = panel?.geometry;
      if (car === 'rossini-scarlatta') check(panel?.name === 'paint',car+' rear paint');
      const unchanged = body.children.filter(m => !['paint','mirrorPaint','plate'].includes(m.name)).map(m=>[m,m.material,m.geometry]);
      const own = b => b.children.find(n => n.name === 'plate');      // (not the door frame's part of that name)
      const factoryPlate = own(body)?.material;
      state.owned = owned; player.configure(cfg);
      check(body === player.exterior && original !== player.mats.paint && mirrors !== player.mats.mirrorPaint,car+' paint');
      check(player.mats.paint.metalness > 0.9 && player.mats.paint.roughness < 0.15,car+' chrome');
      if (panel) check(panel.geometry === rearGeometry && panel.material !== lacquer &&
        panel.material === player.mats.rearPaint && panel.material.color.equals(player.mats.paint.color) &&
        panel.material.metalness === player.mats.paint.metalness &&
        panel.material.roughness === player.mats.paint.roughness,car+' rear chrome');
      check(unchanged.every(([m,mat,g])=>m.material===mat && m.geometry===g),car+' non-paint parts');
      check(body.userData.ultraTag === 'SUNSET' && !body.getObjectByName('pacific-tide'),car+' trim in motion');
      check(factoryPlate ? own(body).material !== factoryPlate : !!body.getObjectByName('ultra-plate'),car+' plate');
      state.owned = []; player.configure(cfg);
      if (panel) check(panel.material === lacquer && panel.geometry === rearGeometry,car+' rear restore');
      check(player.mats.paint === original && player.mats.mirrorPaint === mirrors && !body.getObjectByName('ultra-plate') &&
        own(body)?.material === factoryPlate,car+' restore');
    }
    const parked = () => yourCar({x:8,z:10,face:0.5},'rossini-gt',0x784822,'phone');
    const base = parked(); state.owned = owned; const styled = parked();
    check(JSON.stringify({...base.collider,id:base.collider.id+1}) === JSON.stringify(styled.collider) && base.group.position.equals(styled.group.position),'parking collision changed');
    check(!base.group.getObjectByName('pacific-tide') && styled.group.getObjectByName('pacific-tide')?.castShadow === false,'parking glow');
    check(styled.group.userData.materials.paint.metalness > 0.9 && styled.group.userData.ultraTag === 'SUNSET','parking chrome and plate');
    check(spec === JSON.stringify(SPEC),'physics changed');
    return CAR_IDS.length+' cars, '+paints.length+' wraps, ownership, restoration, parked lighting and collision passed';
  }));
  const counts = await page.evaluate((inspect) => {
    const {WebGLRenderer,ACESFilmicToneMapping,buildReveal,restyleCar,carFinish,installUltra} = fixture;
    installUltra(()=>({owned:[],equipped:{}}));
    const renderer = new WebGLRenderer({antialias:true});
    renderer.setSize(480,270); renderer.toneMapping = ACESFilmicToneMapping;
    const render = id => {
      const trim = carFinish(id);
      const stage = buildReveal(renderer,'phone','rossini-gt',{},trim);
      if (trim.paint) restyleCar(stage.car,'phone','rossini-gt',{paint:trim.paint.hex,finish:trim.paint.finish});
      const pose = stage.pose(1.7,'wake');
      renderer.toneMappingExposure = pose.exposure;
      renderer.render(stage.scene,stage.camera);
      const c = document.createElement('canvas'); c.width=480; c.height=270;
      const ctx = c.getContext('2d'); ctx.drawImage(renderer.domElement,0,0);
      if (inspect) document.body.appendChild(c);
      stage.dispose();
      return ctx.getImageData(0,0,480,270).data;
    };
    const stock = render(), counts={};
    const delta = (a,b) => {
      let n=0;
      for(let k=0;k<a.length;k+=4) if (Math.abs(a[k]-b[k])+Math.abs(a[k+1]-b[k+1])+Math.abs(a[k+2]-b[k+2]) > 32) n++;
      return n;
    };
    for(const id of ['starter_wrap','midnight_chrome','pacific_tide_underglow','prism_garage_lighting']) counts[id]=delta(stock,render(id));
    counts.plates=delta(render('coastal_plate_frame'),render('custom_plate'));
    renderer.dispose();
    return counts;
  },process.argv.includes('--inspect'));
  if(process.argv.includes('--inspect')) await page.screenshot({path:'tests/out/r8-finishes.jpg',quality:80,fullPage:true});
  console.log('Changed pixels at 480x270',counts);
  for (const [id,n] of Object.entries(counts)) assert.ok(n>100,id+' failed to render');
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
