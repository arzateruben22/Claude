// Synthetic account and private loopback host only. The default invocation
// checks the frozen HTML and service, then shuts down. --play requires a
// local desktop and closes the room when the test browser closes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { fixture } from './club-authority.mjs';

export async function privateRoom(file,controlledClock=false) {
  const html = Buffer.isBuffer(file) ? file : readFileSync(file);
  assert(html.includes('Join private room') && html.includes('Drive test mile'),
    'Use a trusted VITE_CLUB_ROOMS=true local test build');
  const accounts = fixture();
  const server = await accounts.start({timedMile:true,now:controlledClock ? accounts.now : Date.now},html);
  const grant = i=>controlledClock ? accounts.grant(i) : accounts.grant(i,{iat:Date.now(),exp:Date.now()+240000});
  async function invite(page) {
    const token = grant(0);
    await page.route(/^https?:/,route=>route.request().url().startsWith(server.origin+'/') ?
      route.continue() : route.abort());
    await page.addInitScript(({token,origin})=>{
      if (window.top !== window || location.origin !== origin) return;
      window.__clubFixture = {token,code:'LOT-57',allowed13Plus:true};
      localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'standard',qualityChosen:true,v:6,
        adaptive:false,time:'day',weather:'clear',density:'light',start:'I-405 North'}));
    },{token,origin:server.origin});
    return token;
  }
  return {accounts,server,grant,invite};
}

if (import.meta.main) {
  const {accounts,server,grant,invite} = await privateRoom(process.argv[2]);
  let browser;
  try {
    assert.equal(new URL(server.origin).hostname,'127.0.0.1');
    const root = await fetch(server.origin);
    assert.equal(root.status,200);
    assert.equal(root.headers.get('cache-control'),'no-store');
    await root.body.cancel();
    const {ticket} = await accounts.join(grant(1));
    const {session,timedMile} = await accounts.call(ticket,'open');
    assert.equal(timedMile,true);
    assert(await accounts.call(session,'sync',{bay:0}));
    assert(server.revoke(accounts.members[1].subject));
    assert.equal(await accounts.call(session,'sync',{bay:0}),false);
    console.log('PASS private build, loopback host, no-store, signed admission, timed mile available and revocation effective');
    if (process.argv[3]==='--play') {
      browser = await chromium.launch({headless:false,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
      const page = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
      await invite(page);
      await page.goto(server.origin,{waitUntil:'domcontentloaded'});
      console.log('Four-minute local test. Open More → Profile → Club → Join private room → Times → Drive test mile.');
      await page.waitForEvent('close',{timeout:0});
    }
  } finally {
    await browser?.close();
    await server.close();
  }
}
