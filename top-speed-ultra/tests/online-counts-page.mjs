// node tests/online-counts-page.mjs [picture folder] — the owner's counts page in a real browser at 390 and 1440 px, with
// numbers from a made-up fortnight run through the real directory. No server: the browser's requests are answered here.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { Directory } from '../server/drive/directory.ts';
import { countsPage } from '../server/rooms/src/counts-page.ts';
import { venueBrowser } from './venue-browser.mjs';

let now=Date.UTC(2026,11,8,20);
const dir=new Directory(()=>now,128);
for(let day=0;day<14;day++,now+=86_400_000) {
  const crowd=[30,44,41,52,60,75,71,66,80,92,97,88,95,104][day], rooms=new Map();
  for(let i=0,code;i<crowd;i++) {
    const r=dir.reserve('p'+i,i%8?code:undefined);
    assert(r.ok,r.reason);
    ({code}=dir.claim(r.ticket));
    rooms.set(code,[...rooms.get(code)??[],'p'+i]);
    dir.report({code,owner:'x',uids:rooms.get(code),gone:[],removed:[],live:rooms.get(code).length,waitMs:0,used:{requests:0,messages:40000,awakeS:600},errors:0});
  }
  if(day<13) for(const code of rooms.keys()) dir.report({code,owner:'x',uids:[],gone:[],removed:[],live:0,waitMs:0,used:{requests:0,messages:0,awakeS:0},errors:0});
}
now-=86_400_000;
const counts={step:'testers',on:true,...dir.counts()}, key='the right key, twenty-four long';
assert.equal(counts.players,104);

const browser=await venueBrowser();
try {
  for(const width of [390,1440]) {
    const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:2}), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if(/Content Security/.test(m.text())) errors.push(m.text()); });
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.pathname==='/drive/counts') { const r=countsPage(); return route.fulfill({status:200,headers:Object.fromEntries(r.headers),body:await r.text()}); }
      if(url.pathname!=='/drive/counts.json') return route.fulfill({status:404,body:''});
      const ok=route.request().headers().authorization==='Bearer '+key;
      return route.fulfill({status:ok?200:401,contentType:'application/json',body:JSON.stringify(ok?counts:{ok:false})});
    });
    await page.goto('https://rooms.invalid/drive/counts');
    const enter=async k=>{ await page.getByLabel('Counts key').fill(k); await page.getByRole('button',{name:'Show the counts'}).click(); };
    await enter('wrong');
    await page.getByText('That key is not right.').waitFor();
    await enter(key);
    await page.getByText('104 players online').waitFor();
    await page.getByText(/Time to raise the ceiling/).waitFor();
    assert(!(await page.content()).includes(key) && !page.url().includes(key));
    const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
    assert(fits,'the page scrolls sideways at '+width);
    assert(await page.evaluate(()=>{const b=document.querySelector('.wide');return b.scrollWidth<=b.clientWidth;}),'the table is cut off at '+width);
    assert.deepEqual(errors,[]);
    if(process.argv[2]) await page.screenshot({path:join(process.argv[2],`counts-page-${width}.png`),fullPage:true});
    await page.close();
  }
  console.log('PASS the counts page at 390 and 1440 px');
} finally { await browser.close(); }
