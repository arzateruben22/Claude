// npx vite build --config src/onfoot/vite.sportsbar.config.ts
// node tools/motion/conversation.mjs
// Speak through the page's regular bubble and caption paths. Inspect
// the body cursor, never substituting a pose or driving the mouth.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const site=resolve(process.env.MOTION_VENUE_PAGE||'dist/sportsbar/sportsbar.html');
const out=resolve('tests/out/motion/conversation');
mkdirSync(out,{recursive:true});
const errors=[];
const browser=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try {
  const page=await browser.newPage({viewport:{width:640,height:360},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  page.setDefaultTimeout(900000);
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  await page.addInitScript(()=>{let seed=99173;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)});
  await page.goto(pathToFileURL(site).href+'?quality=low&day=Sat&hour=21&hint=0');
  console.log(new Date(),'Venue loading');
  await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,null,{polling:500});
  console.log(new Date(),'Venue ready');
  const actor=await page.evaluate(()=>{
    if(window.__onfootError)throw Error(window.__onfootError);
    const o=window.__onfoot;
    if(!o.guestSpeech)throw Error("Stale venue build. Rebuild the standalone page.");
    o.freeze(true);o.hint(false);o.speechHold(true);o.view('first');
    // The front door opens the wallet and suppresses every line. The
    // open patio supports normal gameplay even when the interior is shut.
    const spot='patio';
    o.pose(spot);o.view('first');
    for(let pass=0;pass<4;pass++) {
      if(pass===2)o.view('third');
      o.stepFrames(12,1/15,null,13);
      const candidates=o.npcs().filter(n=>n.kind==='guest'&&n.mode==='live'&&o.guestSpeech(n.id)!==null);
      const ids=o.talkHeads().shown.map(n=>n.id);
      // headAt only knows about active speech. Talk icons cover silent guests.
      const available=candidates.filter(n=>ids.includes(n.id)||o.headAt(n.id));
      const body=available.find(n=>!n.walking&&n.draw==='lod1')||
        available.find(n=>!n.walking)||available[0];
      if(body)return {id:body.id,name:body.name,spot,draw:body.draw};
    }
    throw Error('No guest with a visible animated face');
  });
  console.log(actor);
  const takes=[];
  for(const caption of [false,true]){
    const line=caption?'A very good night.':'Move it, fall back.';
    const take=await page.evaluate(({id,line,caption,broken})=>{
      const o=window.__onfoot;
      if(!broken&&!o.guestSay(id,line,caption))throw Error('Guest missing');
      const shapes=[];
      for(let i=0;i<10;i++){o.stepFrames(1,1/15,null,2);shapes.push(o.guestSpeech(id))}
      return {line,caption,shapes,shown:o.speech().shown};
    },{id:actor.id,line,caption,broken:process.argv.includes('--break')});
    console.log(take);
    await page.screenshot({path:out+'/'+(caption?'caption':'bubble')+'.png'});
    take.shapes.push(...await page.evaluate(id=>{
      const o=window.__onfoot,shapes=[];
      for(let i=0;i<25;i++){o.stepFrames(1,1/15,null,2);shapes.push(o.guestSpeech(id))}
      return shapes;
    },actor.id));
    takes.push(take);
    writeFileSync(out+'/observed.json',JSON.stringify({actor,takes,errors},null,2));
    assert(take.shown.some(b=>b.text===line),'No line over the guest');
    assert(!take.shapes.includes(null),'Guest lost their drawn body');
    assert(new Set(take.shapes.filter(Boolean)).size>=3,'Fewer than three distinct speaking poses');
    assert.equal(take.shapes.at(-1),0,'Mouth stayed active');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS two live venue lines, displayed text, motion and return to rest');
} finally {await browser.close()}
