// Two isolated 375 px Chromium contexts. No arguments renders the real Club tree
// alone. Pass a frozen VITE_CLUB_ROOMS=true HTML build for the full game.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { startClub } from '../server/club/local.mjs';

const file = process.argv[2], out = 'tests/out/second/';
mkdirSync(out,{recursive:true});
async function component(flag,env={}) {
  const {outputFiles} = await build({
    stdin:{ contents:[
      "import { createRoot } from 'react-dom/client';",
      "import './src/ui/styles.css';",
      "import { Club } from './src/ui/Club';",
      "const game = { carId:'rossini-gt',profile:{p:{achievements:[]}} };",
      "createRoot(document.querySelector('main')).render(<Club game={game}/>);",
    ].join('\n'),loader:'tsx',resolveDir:process.cwd()},
    jsx:'automatic',bundle:true,minify:true,write:false,outfile:'test.js',
    loader:{'.webp':'dataurl','.png':'dataurl','.woff2':'dataurl'},
    define:{'import.meta.env':JSON.stringify({VITE_CLUB_ROOMS:String(flag),VITE_PAYMENTS_LIVE:'false',VITE_PUBLIC_BUILD:'false',...env}),'__IOS_APP__':'false'},
  });
  const content = ext=>outputFiles.find(f=>f.path.endsWith(ext)).text;
  return '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8">' +
    '<style>'+content('.css')+'</style><main class="panel profile" style="overflow:auto;height:100dvh"></main><script>'+
    content('.js').replaceAll('</script>','<\\/script>')+'</script>';
}

const errors = [], code = 'LOT-57';
const club = await startClub(file ? readFileSync(file) : await component(true));
const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const room = p=>p.locator('.private-club');
const button = (p,name)=>room(p).getByRole('button',{name,exact:typeof name === 'string'});
const tap = (p,name)=>button(p,name).tap();
const shown = (p,line)=>room(p).getByText(line,{exact:false}).first().waitFor({state:'visible'});
const gone = (p,line)=>room(p).getByText(line,{exact:false}).first().waitFor({state:'hidden'});
const inspect = async (p,surface)=>{
  const row = room(p).locator('.club-person').first();
  await row.waitFor();
  assert.equal(await row.getByText('Block').count(),1);
  assert.equal(await row.getByText('Report').count(),1);
  const bad = await room(p).locator('button,select').evaluateAll(nodes=>nodes.filter(n=>{
    const r=n.getBoundingClientRect();
    return r.width <44 || r.height <44 || r.left <0 || r.right>innerWidth;
  }).map(n=>n.textContent));
  assert.deepEqual(bad,[]);
  await room(p).evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
  await p.screenshot({path:out+(file?'game-':'panel-')+surface+'.png',animations:'disabled'});
};
async function open(alias,verifiedMileMs,server=club) {
  const page = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  page.setDefaultTimeout(file ? 180000 : 90000);
  const token = server.provision({alias,code,allowed13Plus:true,verifiedMileMs});
  let calls = 0;
  page.on('pageerror',e=>{errors.push(String(e));console.error('Page error',String(e));});
  page.on('websocket',()=>errors.push('Unexpected socket'));
  page.on('request',r=>{
    if (r.url().startsWith(server.origin+'/__club/')) calls++;
    else if (/^https?:/.test(r.url()) && !r.url().startsWith(server.origin+'/')) errors.push('Offsite request');
  });
  await page.addInitScript(auth=>{
    window.__clubFixture = auth;
    localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'standard',qualityChosen:true,v:6,
      adaptive:false,time:'day',weather:'clear',density:'light',start:'I-405 North'}));
  },{token,code,allowed13Plus:true});
  await page.goto(server.origin,{waitUntil:'domcontentloaded'});
  if (file) {
    await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
    await page.evaluate(()=>window.__game.hold(true));
    for (const selector of ['button[aria-label="More"]','.mp-more button:text("Profile")','.club-tab'])
      await page.locator(selector).first().evaluate(b=>b.click());
  }
  await page.locator('.club-roadmap').getByText('Coming soon').waitFor();
  assert.equal(calls,0);
  return page;
}
try {
  if (!file) {
    for (const guard of ['', 'VITE_PUBLIC_BUILD', 'VITE_IOS_APP', 'VITE_PAYMENTS_LIVE']) {
      const off = await startClub(await component(Boolean(guard),guard ? {[guard]:'true'} : {}));
      try {
        const page = await open(0,undefined,off);
        assert.equal(await room(page).count(),0);
        await page.locator('.club-roadmap').scrollIntoViewIfNeeded();
        if (!guard) await page.screenshot({path:out+'panel-off.png',animations:'disabled'});
        await page.close();
      } finally {await off.close();}
    }
    console.log('PASS default, public, iOS and live-payment tabs stay offline even with an invite');
  }
  const a = await open(0);
  const b = await open(1,45210);
  await tap(a,'Join private room');
  await shown(a,'Waiting for invited drivers.');
  await tap(b,'Join private room');
  await shown(a,'Sunflare');
  await shown(b,'Slipstream');
  await inspect(a,'drivers');
  await tap(a,'Add friend');
  await tap(b,/Friends \(1\)/);
  await shown(b,'Friend request');
  await inspect(b,'request');
  await tap(b,'Accept');
  await tap(a,'Friends');
  await button(a,'Remove friend').waitFor();
  await inspect(a,'friends');
  console.log('PASS two invited contexts, no requests before join, mutual acceptance and moderation beside drivers and friends');
  await tap(a,'Chat'); await tap(b,'Chat');
  await tap(a,'Send phrase');
  await shown(b,'· Hello!');
  await inspect(b,'chat');
  await room(a).getByLabel('Parking spot').selectOption('2');
  await shown(b,'0 nearby');
  assert.ok(await button(b,'Send phrase').isDisabled());
  await tap(a,'Times');
  await shown(a,'45.210 s');
  await inspect(a,'times');
  await tap(a,'Report');
  await tap(a,'Send report');
  await shown(a,'Report saved');
  assert.equal(club.reports.size,1);
  await tap(a,'Block');
  await gone(b,'· Hello!');
  await gone(a,'45.210 s');
  await tap(b,'Friends');
  await shown(b,'Both players must agree.');
  console.log('PASS proximity, verified fixture time, report and block on lines and standings, queued text and friend removal');
  await tap(b,'Leave room');
  await tap(b,'Join private room');
  await shown(b,'Waiting for invited drivers.');
  assert.ok(club.review(club.reports.keys().next().value,'suspend'));
  await shown(b,'Room unavailable.');
  const denial = b.waitForResponse(r=>r.url().endsWith('/__club/join') && r.status() === 403);
  await tap(b,'Join private room');
  await denial;
  await shown(b,'Room unavailable.');
  await tap(a,'Leave room');
  assert.equal(await a.evaluate(()=>JSON.stringify(localStorage).includes(window.__clubFixture.token)),false);
  assert.deepEqual(errors,[]);
  console.log('PASS blocked reconnect, suspension and refusal, leave, no browser errors or offsite requests, 375 px and 44 px controls');
} finally {
  await browser.close();
  await club.close();
}
