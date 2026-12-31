// node tools/motion/contacts.mjs tests/out/motion/site contacts
// Audit skinned hands and clothed torsos during the fixed contact hold.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const [site='tests/out/motion/site',tag='contacts']=process.argv.slice(2);
assert.match(tag,/^[a-z0-9-]+$/);
const folder=resolve('tests/out/motion',tag);
mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const errors=[];
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(180000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(resolve(site,'index.html')).href+'?capture=1&w=300&h=400');
  await page.waitForFunction(()=>window.__studio?.ready);
  const result=[];
  for(const id of ['danny-tran','mateo-reyes','chad','kate-morgan','marcus-bell','jas-cruz','leila-farahani']) {
    const {rows,snap}=await page.evaluate(id=>{
      const s=window.__studio;
      s.setup(id,'handshake','pair');
      const rows=[];
      let snap;
      for(let i=1;i<=102;i++){
        const shot=i===78&&id==='danny-tran';
        s.advance(1/60,shot);
        if(i>55&&i%6===0)rows.push(s.pairSections());
        if(shot)snap=document.getElementById('c').toDataURL('image/png').split(',')[1];
      }
      return {rows,snap};
    },id);
    if(snap)writeFileSync(folder+'/handshake.png',Buffer.from(snap,'base64'));
    assert(rows.every(r=>r.a.right[2]&&r.b.right[2]&&r.a.body[2]&&r.b.body[2]),'Missing weighted mesh');
    result.push({id,rows});
    writeFileSync(folder+'/contact.json',JSON.stringify(result));
    const cm=x=>(x*100).toFixed(2);
    console.log(id,'to opposite chest',cm(Math.min(...rows.map(r=>r.firstToTorso))),cm(Math.min(...rows.map(r=>r.secondToTorso))),
      'cm, hand support interval',cm(Math.min(...rows.map(r=>r.palmGap))),cm(Math.max(...rows.map(r=>r.palmGap))),'cm. Largest gap from a vertex to the other palm',cm(Math.max(...rows.map(r=>r.nearest??Infinity))));
    const feet=rows.flatMap(r=>[...r.a.sole,...r.b.sole]);
    console.log(id,'lowest part of each shoe vs floor, cm',cm(Math.min(...feet)),cm(Math.max(...feet)));
    assert.deepEqual(errors,[]);
  }
  assert(result.every(x=>x.rows.every(r=>[...r.a.sole,...r.b.sole].every(h=>Math.abs(h)<.01))),'Shoes out of contact');
  assert(result.every(x=>x.rows.every(r=>r.firstToTorso>0&&r.secondToTorso>0)),'A hand may have entered a torso');
  assert(result.every(x=>x.rows.every(r=>Number.isFinite(r.nearest)&&r.nearest<.02)),'No hand contact within 2 cm');
  assert(result.every(x=>x.rows.every(r=>r.palmGap>-.004&&r.palmGap<.02)),'Hand surfaces miss or overlap');
} finally { await browser.close(); }
