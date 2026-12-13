// Run the private game on loopback with a synthetic signed driver. A clocked
// Playwright pilot steers by the visible dot. Browser and host advance in step.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { component } from './club-component.mjs';
import { privateRoom } from './club-launch.mjs';

const out = 'tests/out/return';
mkdirSync(out,{recursive:true});
const file = process.argv[2];
const {accounts,server,grant,invite} = await privateRoom(file || Buffer.from(await component(true)),true);
const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  page.setDefaultTimeout(180000);
  const errors = [], controls = [];
  let starts = 0, cancels = 0;
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('request',req=>{
    const url = req.url();
    if (/^https?:/.test(url) && !url.startsWith(server.origin+'/')) errors.push('Unexpected origin');
    if (url.endsWith('/mile-start')) starts++;
    if (url.endsWith('/mile-cancel')) cancels++;
    if (url.endsWith('/mile-input')) {
      const body = req.postDataJSON();
      if (Object.keys(body).sort().join()!=='first,moves,run') errors.push('Unexpected control body');
      controls.push(...body.moves);
    }
  });
  const token = await invite(page);
  await page.goto(server.origin,{waitUntil:'domcontentloaded'});
  if (file) {
    await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
    await page.evaluate(()=>window.__game.hold(true));
    for (const selector of ['button[aria-label="More"]','.mp-more button:text("Profile")','.club-tab'])
      await page.locator(selector).first().evaluate(b=>b.click());
  }
  const panel = page.locator('.private-club');
  const button = name=>panel.getByRole('button',{name,exact:true});
  const tap = name=>button(name).tap();
  await tap('Join private room');
  await tap('Times');
  await tap('Drive test mile');
  const capture = tag=>page.screenshot({path:out+(file?'/club-':'/club-component-')+tag+'.png',animations:'disabled'});
  for (const name of ['Gas','Brake','Left','Right','Close test mile']) {
    const {x,y,width,height} = await button(name).boundingBox();
    assert(width>=44 && height>=44 && x>=0 && x+width<=375 && y>=0 && y+height<=812,name);
  }
  await capture('ready');
  // Only the integration test pairs the browser and test host clocks.
  // Host-side timing still rejects early, duplicate and late controls.
  await page.clock.install({time:accounts.now()});
  await page.clock.pauseAt(accounts.now()+2500);
  const advance = async ms=>{
    accounts.advance(ms);
    await page.clock.runFor(ms);
  };
  const start = async fire=>{
    const [response] = await Promise.all([page.waitForResponse(r=>r.url().endsWith('/mile-start')),fire()]);
    assert.equal(response.status(),200);
    await response.finished();
    await page.waitForTimeout(30);
  };
  assert.equal(starts,0);
  await start(()=>page.keyboard.down('ArrowUp'));
  await advance(100);
  await panel.locator('svg circle').waitFor();
  await page.keyboard.down('ArrowDown');
  await advance(50);
  await panel.getByText('0.100 s').waitFor();
  await page.keyboard.up('ArrowDown');
  await page.keyboard.up('ArrowUp');
  await tap('Close test mile');
  await panel.getByText('Test mile closed.').waitFor();
  assert.equal(starts,1);
  assert.equal(cancels,1);
  assert(controls.some(([,brake])=>brake===1000));
  await advance(2100);
  console.log('PASS private controls fit 375 px, explicit gas start, brake and clean cancellation');
  await tap('Drive test mile');
  const {x,y,width,height} = await button('Gas').boundingBox();
  const touch = await page.context().newCDPSession(page);
  const gas = [{x:x+width/2,y:y+height/2}];
  await start(()=>touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:gas}));
  // Each decision reads only the steering marker currently drawn on screen.
  let turn = '';
  for(let i=0;i<300;i++) {
    const display = panel.locator('.mile-times b:last-child');
    const last = await display.innerText();
    await advance(100);
    await display.filter({hasNotText:last}).or(panel.getByText(/Your test mile|Run ended/)).waitFor();
    const dot = panel.locator('svg circle');
    if (!await dot.count()) break;
    const x = Number(await dot.getAttribute('cx'))-150;
    const next = x < -12 ? 'ArrowLeft' : x > 12 ? 'ArrowRight' : '';
    if (next!==turn) {
      if (turn) await page.keyboard.up(turn);
      if (next) await page.keyboard.down(next);
      turn = next;
    }
    if (i===91) await capture('driving');
  }
  if (turn) await page.keyboard.up(turn);
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const text = await panel.innerText();
  assert.match(text,/Your test mile/,text);
  await capture('finish');
  assert.equal(starts,2);
  assert.equal(cancels,1);
  for (const side of [-450,450]) assert(controls.some(([gas,,steer])=>gas===1000 && steer===side));
  const {ticket} = await accounts.join(grant(1));
  const {session} = await accounts.call(ticket,'open');
  const {rows} = await accounts.call(session,'sync',{bay:0});
  const {mileMs} = rows.find(r=>r.alias===0);
  assert(text.includes((mileMs/1000).toFixed(3)+' s'));
  assert.equal(await page.evaluate(t=>JSON.stringify(localStorage).includes(t),token),false);
  assert.deepEqual(errors,[]);
  console.log('PASS touch gas, keyboard turns both ways, signed session, server time matches second viewer',mileMs,'ms');
  console.log('PASS no offsite requests, page errors or saved grant');
} finally {
  await browser.close();
  await server.close();
}
