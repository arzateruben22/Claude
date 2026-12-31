// Shared real-game boot for camera, drive and soak checks. Neither switch is
// written to a build. Playwright creates a new mobile context for every run.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {gpuMemInit} from '../../tests/gpu-mem.mjs';
export const openBrowser=()=> chromium.launch({executablePath:process.env.CITY_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-precise-memory-info','--disable-gpu-watchdog']});

export async function launch(browser,game,viewport,quality,errors,log=console.log) {
  const ctx=await browser.newContext({viewport,deviceScaleFactor:3,hasTouch:true,isMobile:true});
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript(()=>{
    globalThis.__allStreets=true;
    let seed=0x6a31;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    localStorage.setItem('tsu.settings',JSON.stringify({v:9,quality:'low',style:'retro',adaptive:false,qualityChosen:true,
      start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:'clear'}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,rounds:[]}));
  });
  const page=await ctx.newPage();page.setDefaultTimeout(600000);
  function error(e){errors.push(String(e));log('ERROR',String(e).slice(0,500))}
  page.on('pageerror',error);page.on('console',m=>{if(m.type()==='error'&&/WebGL|shader|context lost/i.test(m.text()))error(m.text())});
  await page.goto(pathToFileURL(game).href+'?device=phone');
  await page.waitForFunction(()=>window.__game?.net&&document.querySelector('.overlay.menu')&&!document.querySelector('.overlay.loading-screen'));
  await page.evaluate(async()=>{const g=window.__game;g.hold(true);await g.warmIdle()});
  log('menu',quality);
  log('starting Free Drive',viewport);
  await page.getByRole('radio',{name:/Free Drive/}).click();
  await page.getByRole('button',{name:'Start run',exact:true}).click();
  await page.waitForFunction(()=>!window.__game.inAttract&&!document.querySelector('.overlay.menu,.loadbar'));
  log('warming',quality);
  log('drive',await page.evaluate(async q=>{
    const g=window.__game;await g.warmIdle();g.hold(true);
    const ultra=q==='ultra';
    g.updateSettings({...g.settings,quality:ultra?'ultra':'low',style:ultra?'standard':'retro',
      look:ultra?'hd':'retro',adaptive:false,qualityChosen:true,density:'moderate'});
    await g.warmIdle();g.hold(true);
    if(!g.city)g.enterCity({x:-7871,z:-8380,h:Math.PI});
    const gl=g.renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
    return [g.settings.quality,g.settings.style,g.dev.phone,g.city.graph.links[13].closed,ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)];
  },quality));
  return {ctx,page};
}
