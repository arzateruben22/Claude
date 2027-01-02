// Exercise the actual bundled review page by touch in both orientations.
// --settled also waits for visible movement. This can take much longer on
// a headless software renderer, where a single frame lasts several seconds.
// --seat checks settled shoe clearance in portrait and landscape, then
// returns to Idle to verify that the camera comes up with him.
// --face checks the standalone close-up, glasses and expression controls.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const seat=process.argv.includes('--seat'),settled=seat||process.argv.includes('--settled');
const face=process.argv.includes('--face');
assert(!(face&&settled),'Run the close-up separately from the movement checks');
const root=resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--')) || (face?'tests/out/chad/face-viewer':'tests/out/chad/turntable'));
mkdirSync(root,{recursive:true});
await studio(root,false,'studio.ts',face);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const page=await ctx.newPage(),errors=[],seen=[];
  page.setDefaultTimeout(180000);
  page.on('pageerror',e=>{console.error(String(e).slice(0,300));errors.push(String(e))});
  if(face)page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url().slice(0,100))});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,260));errors.push(m.text())}});
  await page.goto(pathToFileURL(root+'/index.html').href);
  await page.waitForFunction(()=>window.__turntable&&window.__chadMaps===0);
  const shot=async name=>{
    await page.waitForFunction(()=>window.__chadMaps===0);
    const metric=await page.evaluate(()=>({width:innerWidth,height:innerHeight,info:document.querySelector('small').textContent,
      canvas:document.querySelector('canvas').getBoundingClientRect().toJSON(),overflow:document.documentElement.scrollWidth-innerWidth}));
    assert(metric.canvas.height>130&&metric.overflow<2);assert.deepEqual(errors,[]);
    console.log(name,metric.info);
    const image=await page.screenshot({path:root+'/'+name+'.png',timeout:180000});
    if(name==='sit'||name==='wide-sit'||name==='rise'){
      const gap=png=>page.evaluate(async({png,box})=>{
        const img=new Image();
        img.src='data:image/png;base64,'+png;
        await img.decode();
        const canvas=document.createElement('canvas'),w=canvas.width=img.width,h=canvas.height=img.height;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(img,0,0);
        const bottom=Math.floor(box.bottom),top=Math.ceil(box.top),rgba=ctx.getImageData(0,0,w,h).data;
        const start=Math.ceil(box.left),end=Math.floor(box.right);
        for(let y=bottom-1;y>=top;y--){
          const offset=y*w*4,background=rgba[offset+4*start];
          for(let x=start;x<end;x++)if(Math.abs(rgba[offset+4*x]-background)>24)return bottom-1-y;
        }
        throw Error('Seated silhouette is missing');
      },{png:png.toString('base64'),box:metric.canvas});
      const before=process.argv.find(a=>a.startsWith('--before='))?.slice(9);
      if(name==='sit'&&before){
        const previous=await gap(readFileSync(before));
        assert.equal(previous,0,'Expected the original cropped shoe');
        console.log('Previous shoe clearance',previous,'pixels');
      }
      metric.shoeMargin=await gap(image);
      console.log(name,'shoe clearance',metric.shoeMargin,'pixels');
      assert(metric.shoeMargin>=4,'Insufficient clearance at the bottom of the frame');
    }
    seen.push({name,...metric});
    writeFileSync(root+'/review.json',JSON.stringify(seen,null,1));
  };
  const tap=async name=>{await page.getByRole('button',{name,exact:true}).tap();await page.waitForTimeout(320)};
  // The studio caps one motion frame at 50 ms. A fixed wall-clock delay
  // can otherwise capture a sprint after the user has just tapped Wave.
  // Wait on real frames and the same capped time as the page under test.
  const allowMotion=async name=>{
    if(!settled)return;
    const wanted={Walk:.84,Jog:.68,Run:.68,Wave:1.57,Talk:.85,Sit:1.68,Idle:1.36}[name];
    const observed=await page.evaluate(async wanted=>{
      let clock=0,frames=0;
      let last=await new Promise(requestAnimationFrame);
      while(clock<wanted){
        const now=await new Promise(requestAnimationFrame);
        clock+=Math.min(.05,(now-last)/1000);
        last=now;frames++;
      }
      return {clock,frames};
    },wanted);
    assert(observed.clock>=wanted&&observed.frames>=Math.ceil(wanted/.05));
    console.log(name,'additional rendered frames',observed.frames);
  };
  if(face){
    const button=name=>page.getByRole('button',{name,exact:true});
    const expectGlasses=async on=>assert.equal(await button('Glasses').getAttribute('aria-pressed'),String(on));
    await expectGlasses(false);
    assert(await button('smirk').isVisible());
    await shot('portrait');
    await tap('Glasses');await expectGlasses(true);await shot('frames');
    assert.notEqual(seen[0].info,seen[1].info,'The visible mesh count must change');
    await page.emulateMedia({reducedMotion:'reduce'});
    await tap('Night');await shot('night-frames');
    await tap('Glasses');await expectGlasses(false);await shot('night-portrait');
    await tap('Sunset');await page.emulateMedia({reducedMotion:'no-preference'});
    await page.setViewportSize({width:667,height:375});
    await shot('landscape');
    assert.equal(seen[0].info,seen.at(-1).info);
    const pressed=async name=>await button(name).getAttribute('aria-pressed')==='true';
    assert(await pressed('Sunset')&&!await pressed('Ink'));
    await tap('Sunset');assert(!await pressed('Sunset'));await shot('studio');
    await tap('Night');assert(await pressed('Night')&&!await pressed('Sunset'));
    await shot('street');
    await page.evaluate(async()=>{for(let i=0;i<12;i++)await new Promise(requestAnimationFrame)});
    await shot('sweep');
    assert.notDeepEqual(readFileSync(root+'/street.png'),readFileSync(root+'/sweep.png'));
    await tap('Night');await shot('return');
    assert.deepEqual(readFileSync(root+'/studio.png'),readFileSync(root+'/return.png'));
    await tap('Ink');assert(await pressed('Sunset')&&await pressed('Ink'));await shot('ink');
    for(const sample of seen.slice(3))assert.equal(seen[0].info,sample.info);
    assert.notDeepEqual(readFileSync(root+'/ink.png'),readFileSync(root+'/landscape.png'));
    await tap('Ink');assert(!await pressed('Ink'));
    await tap('smirk');assert(await button('laugh').isVisible());await shot('expression');
    await tap('Mouth · rest');assert(await button('Mouth · mbp').isVisible());await shot('mouth');
    await tap('Full body');assert(await button('Face').isVisible());await shot('full');
  }else if(seat){
    await tap('Sit');await allowMotion('Sit');await shot('sit');
    await page.setViewportSize({width:844,height:390});
    await shot('wide-sit');
    await tap('Idle');await allowMotion('Idle');await shot('rise');
  }else{
    await shot('stand');
    for(const m of ['Walk','Jog','Run','Wave','Talk','Sit']){
      await tap(m);await Promise.all([page.waitForTimeout(600),allowMotion(m)]);await shot(m.toLowerCase());
    }
    await tap('Idle');await tap('Ultra');
    await tap('Glasses');await shot('bare-body');await tap('Glasses');await tap('Face');await shot('face');
    await tap('Glasses');await tap('calm');await shot('smirk');
    await tap('smirk');await shot('laugh');
    await tap('Mouth · rest');await shot('mbp');
    await tap('Retro');await shot('retro');
    await page.setViewportSize({width:844,height:390});
    for(const m of ['Mid','Far','Ultra']){await tap(m);await shot('wide-'+m.toLowerCase())}
    for(const m of ['Walk','Jog','Run']){
      await tap(m);await allowMotion(m);await shot('wide-'+m.toLowerCase());
    }
    await page.goto(pathToFileURL(root+'/index.html').href+'?capture=1&body=1&match=1');
    await page.waitForFunction(()=>window.__chad&&window.__chadMaps===0);
    const shotA=await page.evaluate(()=>window.__chad.frame(480,560,true,0,0));
    assert.equal(shotA.info.distance,.4*3.36);
    writeFileSync(root+'/head-match.png',Buffer.from(shotA.png,'base64'));
    execFileSync('magick',['-limit','thread','1','../before/head-front.png','head-match.png','+append','Head-comparison.png'],{cwd:root});
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
