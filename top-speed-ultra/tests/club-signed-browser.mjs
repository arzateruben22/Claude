// node tests/club-signed-browser.mjs path/to/private/top-speed-ultra.html
// Consumer and racer are separate synthetic accounts. No fixture score.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { fixture } from './club-authority.mjs';
import { runMile } from './club-driver.mjs';

const html = readFileSync(process.argv[2]);
assert(html.includes('Join private room'), 'Build the private test variant first');
const out = 'tests/out/followup';
mkdirSync(out,{recursive:true});
const accounts = fixture();
const server = await accounts.start({timedMile:true},html);
const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  page.setDefaultTimeout(180000);
  const token = accounts.grant(0);
  const errors = [];
  let requests = 0;
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('request',req=>{
    if (req.url().startsWith(server.origin+'/__club/')) requests++;
    else if (/^https?:/.test(req.url()) && !req.url().startsWith(server.origin+'/')) errors.push('Unexpected origin');
  });
  await page.addInitScript(token=>{
    window.__clubFixture = {token,code:'LOT-57',allowed13Plus:true};
    localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'standard',qualityChosen:true,v:6,
      adaptive:false,time:'day',weather:'clear',density:'light',start:'I-405 North'}));
  },token);
  await page.goto(server.origin,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  await page.evaluate(()=>window.__game.hold(true));
  for (const selector of ['button[aria-label="More"]','.mp-more button:text("Profile")','.club-tab'])
    await page.locator(selector).first().evaluate(b=>b.click());
  const panel = page.locator('.private-club');
  const tap = name=>panel.getByRole('button',{name,exact:true}).tap();
  await panel.waitFor();
  assert.equal(requests,0);
  await tap('Join private room');
  await tap('Times');
  await panel.getByText('No results yet.').waitFor();
  const capture = async tag=>{
    await panel.evaluate(el=>el.scrollIntoView({block:'end',behavior:'instant'}));
    await page.screenshot({path:out+'/signed-'+tag+'.png',animations:'disabled'});
  };
  await capture('before');
  const time = await runMile(accounts,await accounts.enter(1),1000);
  const result = panel.getByText('Sunflare · #1 · '+(time/1000).toFixed(3)+' s');
  await result.waitFor();
  await capture('after');
  for (const name of ['Report','Block']) {
    const {width,height} = await panel.getByRole('button',{name,exact:true}).boundingBox();
    assert(width>=44 && height>=44);
  }
  await tap('Report');
  await tap('Send report');
  await panel.getByText('Report saved',{exact:false}).waitFor();
  assert.equal(server.reports.size,1);
  const [caseId] = server.reports.keys();
  assert(server.review(caseId,'suspend'));
  await panel.getByText('No results yet.').waitFor();
  assert.equal(await result.count(),0);
  assert.equal(await page.evaluate(t=>JSON.stringify(localStorage).includes(t),token),false);
  assert.deepEqual(errors,[]);
  console.log('PASS signed synthetic viewer in the 375 px private build saw a verified',time,'ms mile, then the suspension removed it');
  console.log('PASS no room activity before join, no credential in local storage, 44 px report and block, no page errors or offsite requests');
} finally {
  await browser.close();
  await server.close();
}
