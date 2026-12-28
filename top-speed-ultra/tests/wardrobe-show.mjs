// How the Wardrobe and the case reveal show the clothes (owner-refs/briefs/better-clothes-2026-12-22.md, part 3), in the built
// game at 375 x 812: each rarity's own backdrop, the slow turn, the camera's entrance and Closer, Reduce Motion, nothing
// wider than the panel, and a case's outfit worn on the reveal card.
//   node tests/wardrobe-show.mjs [--part=wardrobe|still|reveal|older]     (after npm run build; GAME_HTML=<file>; OUT=<dir> for pictures)
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import {EACH} from './each-epic.mjs';
const part = process.argv.find(a=>a.startsWith('--part='))?.slice(7), out = process.env.OUT;
if (out) mkdirSync(out,{recursive:true});
const {outputFiles:[js]} = await build({entryPoints:['src/ultra/rules.ts'],format:'cjs',bundle:true,write:false}), mod = {};
new Function('module',js.text)(mod);
const url = pathToFileURL(resolve(process.env.GAME_HTML || 'dist/top-speed-ultra.html')).href;
const browser = await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const TIER = {coastline_tee:'common',orange_grove_tee:'common',pier_club_jacket:'rare',santa_ana_set:'epic',high_tide_set:'ultra',nightwave_bomber:'rare',prism_street_set:'epic',nightfall_tailoring:'nightfall',silverline_racing:'silverline',aurora_shift_set:'ultra'};
async function open(still, ledger) {
  const p = await browser.newPage({viewport:{width:375,height:812},deviceScaleFactor:out?2:1,reducedMotion:still?'reduce':'no-preference'});
  p.errors = []; p.on('pageerror',e=>p.errors.push(e.message)); p.setDefaultTimeout(240000);
  await p.addInitScript(l=>{
    localStorage.setItem('tsu.settings',JSON.stringify({character:'mateo-reyes',quality:'low',style:'retro',v:6,adaptive:false,qualityChosen:true}));
    localStorage.setItem('oc.ultra.sandbox.v1',JSON.stringify(l));
  },{...mod.exports.fresh(Date.now()),owned:Object.keys(TIER),...ledger});
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>{ if (!window.__game?.net || !document.querySelector('.overlay.menu')) return false; cancelAnimationFrame(window.__game.raf); return true; },null,{polling:100});
  return p;
}
const click = (p,q) => p.locator(q).first().evaluate(b=>b.click());
const S = p => p.evaluate(()=>({...window.__castStage}));
async function wardrobe(still) {
  const p = await open(still);
  await click(p,'.mp-who'); await p.waitForFunction(()=>window.__castStage?.lod===0);
  await click(p,'#wardrobe-open');
  for (const [id,tier] of Object.entries(TIER)) {
    await click(p,`[data-look="${id}"]`);
    if (still) assert.equal((await S(p)).close,0,'Reduce Motion: no camera move');
    await p.waitForFunction(()=>window.__castStage.lod===0 && window.__castStage.settled && window.__castStage.close<0.01);
    const r = await p.evaluate(()=>{ const q=s=>document.querySelector(s), panel=q('.panel.cast'), i=q('.stage-box > i'), c=q('.cast-stage canvas').getBoundingClientRect(), box=e=>e.getBoundingClientRect();
      return {tier:q('.cast-stage').dataset.tier, anim:getComputedStyle(i).display==='none'?'':getComputedStyle(i).animationName, over:panel.scrollWidth-panel.clientWidth, h:c.height, min:Math.min(...[...panel.querySelectorAll('button')].map(b=>box(b).height)), equip:box(q('#wardrobe-equip')).bottom, nav:Math.max(...[...document.querySelectorAll('.cast-stage .btn')].map(b=>box(b).bottom-c.bottom)), turn:window.__castStage.turn}; });
    assert.equal(r.tier,tier); assert(r.over<=1); assert(r.min>=44); assert(r.h>=180); assert(r.nav<=0,'buttons stay on the picture');
    assert.equal(r.anim,still||['common','rare'].includes(tier)?(still&&!['common','rare'].includes(tier)?'none':''):'stage-sweep');
    if (still) assert.equal((await S(p)).turn,0.45);
    else { const a=(await S(p)).turn; await p.waitForFunction(t=>window.__castStage.turn!==t,a); }
    if (out && !still) { await p.evaluate(()=>{window.__castStage.hold=0.4;}); await p.waitForTimeout(500); await p.screenshot({path:`${out}/wardrobe-${id}.png`}); await p.evaluate(()=>{window.__castStage.hold=null;}); }
    console.log((still?'still ':'')+tier,JSON.stringify(r));
  }
  await p.locator('.cast-stage .btn').filter({hasText:'Closer'}).evaluate(b=>b.click());
  await p.waitForFunction(()=>window.__castStage.close===1);
  if (out && !still) { await p.evaluate(()=>{window.__castStage.hold=0.4;}); await p.waitForTimeout(500); await p.screenshot({path:`${out}/wardrobe-closer.png`}); }
  await p.locator('.cast-stage .btn').filter({hasText:'Full look'}).evaluate(b=>b.click());
  await p.waitForFunction(()=>window.__castStage.close===0);
  assert.deepEqual(p.errors,[]); await p.close();
  console.log('PASS wardrobe'+(still?', Reduce Motion':'')+': ten outfits, six backdrops, turn, entrance, Closer');
}
async function reveal() {
  for (const [item,tier] of [['aurora_shift_set','ultra'],['high_tide_set','ultra'],['santa_ana_set','epic'],['coastline_tee','common'],['archive_orchid','epic']]) {
    const p = await open(false,{reveal:{tier,item,bonus:0}}), worn = item in TIER;
    if (!await p.locator('.store-open').count()) await click(p,'button[aria-label=More]');
    await click(p,'.store-open'); await click(p,'.ur-enter');
    await p.locator('.ur nav button').filter({hasText:'Cases'}).evaluate(b=>b.click());
    await p.waitForSelector('.ur-reveal');
    if (worn) {
      await p.waitForFunction(()=>window.__castStage?.lod===0 && window.__castStage.settled && window.__castStage.close<0.01 && document.querySelector('.fit-reveal.on'));
      assert.equal(await p.locator('.fit-reveal').getAttribute('data-tier'),tier);
    } else assert.equal(await p.locator('.fit-reveal').count(),0);
    if (out) { await p.waitForTimeout(700); await p.screenshot({path:`${out}/reveal-${item}.png`}); }
    assert(await p.locator('.ur').evaluate(b=>b.scrollWidth<=b.clientWidth+1));
    await p.locator('.ur-reveal button').filter({hasText:'Continue'}).evaluate(b=>b.click());
    await p.waitForFunction(()=>!document.querySelector('.ur-reveal') && !window.__castStage);
    assert.deepEqual(p.errors,[]); await p.close(); console.log('PASS reveal',item);
  }
}
async function older() {
  // a case keeps the items it was issued with: with an older one in stock, a new case's own odds are printed too
  const {POOL} = mod.exports, old = {common:['coastal_plate_frame','coastline_tee'],rare:['pacific_tide_underglow','nightwave_bomber'],epic:['prism_garage_lighting','prism_street_set','tempesta'],ultra:['aurora_wrap','aurora_shift_set']};
  // (near a guarantee the older case uses it up: the new case's table never promises it)
  for (const [pool,misses,first] of [[old,{},'3%'],[POOL,{},''],[old,{tempestaMisses:3,epicMisses:3,ultraMisses:3},'100%'],[old,{tempestaMisses:1,epicMisses:7,ultraMisses:7},'33%']]) {
    const p = await open(true,{owned:[],...misses,cases:[{id:'fixture/0',version:1,cost:0,source:'earned',pool}]});
    if (!await p.locator('.store-open').count()) await click(p,'button[aria-label=More]');
    await click(p,'.store-open'); await click(p,'.ur-enter');
    await p.locator('.ur nav button').filter({hasText:'Cases'}).evaluate(b=>b.click());
    await p.waitForSelector('.ur-odds');
    const item = await p.locator('.ur-odds .ur-item-star').allTextContents();
    assert.deepEqual(item,pool===old?['Tempesta '+first,`Tempesta ${EACH}`]:[`Tempesta ${EACH}`]);
    assert.equal(await p.locator('[data-new-case]').count(),pool===old?1:0);
    assert(await p.locator('.ur').evaluate(b=>b.scrollWidth<=b.clientWidth+1));
    if (out && first==='3%') { await p.locator('.ur-odds').screenshot({path:`${out}/odds-older-case.png`}); }
    assert.deepEqual(p.errors,[]); await p.close();
  }
  console.log('PASS odds of an older case and of a new one');
}
try {
  await Promise.all([(!part||part==='older')&&older(),(!part||part==='wardrobe')&&wardrobe(false),(!part||part==='still')&&wardrobe(true),(!part||part==='reveal')&&reveal()]);
} finally { await browser.close(); }
