import assert from 'node:assert/strict';
import { open, close } from '../freeway-pass4/scripts/lib.mjs';
const out = 'tests/out/finish/';
try {
  const {page,errors} = await open({game:process.argv[2] ?? 'dist/top-speed-ultra.html',dpr:1,settings:{tile:'free', quality:'low',style:'retro'}});
  page.setDefaultTimeout(220000);
  await page.setViewportSize({width:375,height:812});
  await page.evaluate(()=>window.__game.hold(true));
  await page.getByRole('radio',{name:/Free Drive/}).click();
  await page.getByRole('button',{name:/^Start on/}).click();
  await page.waitForSelector('button.gcell');
  await page.screenshot({path:out+'menu-375.png'});
  const starts = await page.locator('button.gcell').filter({hasText:'Anaheim: '}).evaluateAll(buttons=>buttons.map(b=>({name:b.textContent,width:b.offsetWidth,height:b.offsetHeight})));
  console.log('Starts',starts);
  assert(starts.length >= 3 && starts.every(b=>b.width>=44 && b.height>=44));
  await page.getByRole('button',{name:/Anaheim: Harbor Blvd/}).click();
  await page.getByRole('button',{name:'Start run',exact:true}).click();
  await page.waitForFunction(()=>window.__game.inAnaheim&&!document.querySelector('.loadbar'),null,{polling:250});
  const before=await page.evaluate(()=>{ const g=window.__game;g.hold(false); return g.frames; });
  await page.waitForFunction(before=>window.__game.frames>=before+3,before,{polling:250});
  const result = await page.evaluate(()=>{const g=window.__game;g.hold(true);return {route:g.path.label,city:g.inAnaheim,cars:g.traffic.cars.length,tiles:g.city.active.size,settings:[g.settings.style,g.settings.quality],calls:g.perfCalls,triangles:g.perfTris}});
  const sign=await page.locator('.hud-roadname span:last-child').evaluate(e=>[e.getAttribute('aria-label'),e.dataset.street,e.clientWidth,e.scrollWidth]); console.log('sign',sign);assert(/Harbor/.test(sign[1]||'') && sign[2]>=sign[3]);
  await page.screenshot({path:out+'run-375.png'});
  console.log(result,errors);assert.deepEqual(errors,[]);assert(result.city && result.tiles===25 && /Harbor/.test(result.route));
} finally { await close(); }
