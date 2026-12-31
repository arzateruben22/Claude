// Optional real-page lifecycle diagnostic. Run separately from timing checks.
// Standard boot and quality settings, held game loop. Never loads a second
// renderer itself. Only Game.walkAhead can create or drop the staged scene.
import {contextInit} from './contexts.mjs';
import {openBrowser,launch} from '../boot.mjs';
import {stations,sizes} from '../points.mjs';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
const option=(key,def)=>process.argv.find(a=>a.startsWith('--'+key+'='))?.slice(key.length+3)??def;
const game=resolve(option('game','dist/top-speed-ultra.html'));
if(!existsSync(game))throw Error('Missing --game=<built HTML>');
const wait=Number(option('preload','6000')),cycles=Number(option('cycles','2'));
if(!Number.isFinite(wait)||wait<0||!Number.isInteger(cycles)||cycles<1)throw Error('Invalid --preload or --cycles');
const errors=[],[width,height]=sizes.tall;
const browser=await openBrowser();
try{
  const observed={async newContext(settings){
    const ctx=await browser.newContext(settings);
    await ctx.addInitScript(contextInit); // boot.mjs still adds its own stock init
    return ctx;
  }};
  const {ctx,page}=await launch(observed,game,{width,height},'ultra',errors,console.error);
  async function snap(label){
    const data=await page.evaluate(()=>{
      const g=window.__game;
      return {staged:g.staged?.id??null,driveTex:g.renderer.info.memory.textures,
        driveLost:g.renderer.getContext().isContextLost(),...window.__gpuOwners.snap(4)};
    });
    console.log(JSON.stringify({label,...data}));
    if(errors.length||data.driveLost||data.errors)throw Error('Invalid diagnostic sample at '+label+' '+errors.join(' '));
    return data;
  }
  async function move(point){
    const v=stations.find(r=>r.point===point);
    return page.evaluate(v=>{
      const g=window.__game;
      if(g.mode!=='free'||!g.city||g.settings.quality!=='ultra')throw Error('Wrong game state');
      g.hold(true);
      const link=g.city.graph.links[v.id],path=link.path(v.reverse);
      if(link.closed||(!link.twoWay&&v.reverse)||v.s>path.len)throw Error('Bad station '+v.point);
      g.placeCar(path,v.s,v.lane??path.lanes-1,0);
      g.walkAhead(); // real preload/retirement conditions, no forced disposal
      return g.staged?.id??null;
    },v);
  }
  const far='harbor-12',near='diamond-01';
  await move(far);
  await page.waitForTimeout(1500);
  await snap('baseline');
  for(let i=1;i<=cycles;i++){
    const staged=await move(near);
    if(staged!=='lot57')throw Error('Venue did not stage at '+near+' (check game, settings and unlock state)');
    await page.waitForFunction(()=>window.__gpuOwners.snap().active.some(r=>r.attached&&r.role==='venue'&&r.nTex>=4),
      undefined,{timeout:60000,polling:250});
    await snap('cycle '+i+' first venue allocation');
    await page.waitForTimeout(wait);
    await snap('cycle '+i+' before departure');
    if(await move(far))throw Error('Still staged after departure');
    await snap('cycle '+i+' immediately after departure');
    await page.waitForTimeout(1700);
    const after=await snap('cycle '+i+' after delayed release');
    if(after.active.some(r=>r.role==='venue')) {
      await page.waitForTimeout(4000);
      await snap('cycle '+i+' extended wait');
    }
  }
  await ctx.close();
}finally{await browser.close()}
