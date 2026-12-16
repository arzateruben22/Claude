// Requires the driving build from npm run build. Pass its frozen HTML, optional --wide and --full (10 active minutes).
import {chromium} from 'playwright';
import {existsSync, mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const file=resolve(process.argv[2] || 'dist/top-speed-ultra.html');
assert(existsSync(file),'Run npm run build or supply a frozen driving HTML');
const full=process.argv.includes('--full'), wide=process.argv.includes('--wide'), before=process.argv.includes('--before');
const dir=process.env.DEVICE_OUT || 'tests/out/device';
mkdirSync(dir,{recursive:true});
const args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const browser=await chromium.launch({args}).catch(()=>chromium.launch({args,executablePath:'/opt/pw-browsers/chromium'}));
try{
  const page=await browser.newPage({viewport:wide?{width:1440,height:810}:{width:375,height:780},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(1200000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality:'low',style:'retro',qualityChosen:true,adaptive:false,time:'day',weather:'clear',density:'light'}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,at:'2026-11-24',rounds:[]}));
  });
  const shot=async id=>page.screenshot({type:'jpeg',quality:80,path:resolve(dir,(wide?'1440':'375')+'-'+id+'.jpg')});
  await page.goto(pathToFileURL(file).href + '?stills=1');
  await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  assert(await page.evaluate(()=>!window.__gpuMem && !window.__game.deviceRun));
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('.panel.settings').waitFor();
  const heading=page.locator('#set-graphics > .field > label').first();
  if(!await heading.isVisible()) {
    const select=page.locator('.panel.settings select[aria-label="Settings category"]');
    if(await select.isVisible())await select.selectOption('graphics');
    else await page.getByRole('button',{name:'Graphics',exact:true}).click();
  }
  await heading.waitFor();
  if(!before) assert((await heading.boundingBox()).height>=44);
  const button=page.getByRole('button',{name:'Start device test'});
  for(let i=0;i<4;i++)await heading.tap();
  assert.equal(await button.count(),0);
  await heading.tap();
  await shot(before?'before':'after');
  if(before) {
    assert.equal(await button.count(),0);
    console.log('BASELINE hidden setting absent');
  } else {
    assert((await button.boundingBox()).height>=44);
    await button.tap();
    console.log('Started from Settings');
    await page.waitForFunction(()=>window.__game?.deviceRun?.elapsed>0 && document.querySelector('.soak-meter'));
    await page.locator('.overlay.loading-screen').waitFor({state:'hidden'});
    await page.waitForFunction(()=>window.__game.deviceRun.metres>0 && window.__game.deviceRun.memory?.total>0);
    const p=await page.evaluate(()=>{
      const g=window.__game,b=g.deviceRun.minutes[0],m=document.querySelector('.soak-meter').getBoundingClientRect();
      return {route:g.path.label,moving:g.deviceRun.metres>0,traffic:b.traffic,draws:b.calls,mb:g.deviceRun.memory.total,
        fits:m.left>=0 && m.right<=innerWidth && m.bottom<=innerHeight,keep:g.settings.density,active:g.density};
    });
    console.log('Live',JSON.stringify(p));
    assert.equal(p.route,'I-405 North');
    assert(p.moving&&p.traffic>0&&p.draws>0&&p.mb>0&&p.fits);
    assert.equal(p.keep,'light');
    assert.equal(p.active,'moderate');
    await shot('drive');
    if(!full)await page.getByRole('button',{name:'Stop',exact:true}).tap();
    const summary=page.getByLabel('Device test summary');
    await summary.waitFor();
    const data=await summary.inputValue();
    console.log(data);
    assert.match(data,full?/· completed/:/INCOMPLETE/);
    assert.match(data,/Estimated WebGL MB/);
    if(full)assert.match(data,/10 \| [1-9]/);
    await page.getByRole('button',{name:'Copy report'}).tap();
    await page.getByRole('button',{name:/Copied|Use Copy/}).waitFor();
    await shot('report');
    await page.getByRole('button',{name:'Exit and reload'}).tap();
    await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
    assert(await page.evaluate(()=>!window.__gpuMem && !window.__game.deviceRun));
    console.log('PASS',full?'ten-minute browser drive':'stop with incomplete label','and clean exit');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
