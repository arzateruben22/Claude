// CPU contract and mesh tests. No browser or standalone venue build required.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const {outputFiles:[js]} = await build({
  bundle:true,write:false,platform:'node',format:'cjs',loader:{'.webp':'dataurl','.glb':'dataurl','.css':'empty'},
  stdin:{resolveDir:process.cwd(),contents:`
    export * from './src/ultra/wardrobe/outfits';
    export * from './src/ultra/wardrobe/fit';
    export {pose} from './src/ultra/wardrobe/signature';
    export {LOOKS as base} from './src/onfoot/blocky/spec';
    export {B} from './src/onfoot/people/body';
    export {armLookOf} from './src/onfoot/blocky/arms';
    export {buildBlocky} from './src/onfoot/blocky/person';
    export {buildPerson} from './src/onfoot/people';
    export {castPerson} from './src/onfoot/cast';
    export * as THREE from 'three';
    export {clothClock,calmCloth,clothMaterial} from './src/ultra/wardrobe/cloth';
    export {rankOf} from './src/ultra/Rarity';
    export {sleeveTrims} from './src/ultra/wardrobe/sleeves';
    export {installUltra} from './src/ultra/bridge';
  `},
});
const store = new Map();
globalThis.matchMedia = () => ({matches:false});
globalThis.localStorage = {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
const mod = {};
new Function('module',js.text)(mod);
const {IDS,CROWN,RIGS,SLOTS,LOOKS,MUSE,base,B,change,defaults,resolve,equip,saved,firstFit,fitsOf,TIERS,fitted,buildBlocky,buildPerson,castPerson,armLookOf,pose,installUltra} = mod.exports;
assert.equal(IDS.length,10);
{
  // each set's backdrop is its case rarity's; a mix takes its highest piece's; every top has its own trims at the wheel
  const {tierOf,rankOf,sleeveTrims} = mod.exports;
  for (const k of IDS) assert.equal(TIERS[k], rankOf(k) ?? {nightfall_tailoring:'nightfall',silverline_racing:'silverline'}[k]);
  assert.equal(tierOf(change(change(defaults(),'coastline_tee','classic'),CROWN,'classic','shoes')),'ultra');
  assert.equal(tierOf(defaults()),undefined);
  for (const top of [...IDS.filter(k=>!/_tee$/.test(k)).flatMap(k=>[LOOKS[k].panels.top,MUSE[k]?.top].filter(Boolean))]) for (const t of sleeveTrims(top)) assert(t.grow<=0.007 && t.from<0.13);
  {
    // Retro runs the outfit's patch over the toon shader and turns down one that names the physical shader's own values
    // (src/game/render/style.ts hookFits, onfoot/lot57/retro.ts): it must pass, and the physical one must get the finish
    const {THREE,clothMaterial,clothClock,calmCloth,buildBlocky,castPerson} = mod.exports;
    const PBR = eval((await import('node:fs')).readFileSync('src/game/render/style.ts','utf8').match(/const PBR_ONLY = (\/.+\/);/)[1]);
    const patched = lib => { const p = buildBlocky({...castPerson('mateo-reyes'),lod:1,quality:'phone',wardrobe:change(defaults(),CROWN,'classic')},'mateo-reyes'); let m; p.group.traverse(o=>{ if(o.name==='lod1') m=o.material; });
      const sh={vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader,uniforms:{...lib.uniforms},defines:{}}; m.onBeforeCompile(sh,null); p.dispose(); return sh; };
    const toon = patched(THREE.ShaderLib.toon), std = patched(THREE.ShaderLib.standard);
    assert(!PBR.test(toon.fragmentShader) && !PBR.test(toon.vertexShader) && toon.fragmentShader.includes('uCloth'));
    assert(std.fragmentShader.includes('isFab( 14.0 ) ) { float w'));
    // the venues' own Motion: Reduced stills every outfit, and lets it go again
    const c = clothClock(true), at = new THREE.Vector3(); c.tick(0.1,at,0); at.x=0.2; c.tick(0.1,at,0); const t=c.u.value.x; assert(c.u.value.y>0);
    calmCloth(true); c.tick(0.1,at,0); assert.deepEqual(c.u.value.toArray(),[t,0,0,0]); calmCloth(false); c.tick(0.1,at,0); assert(c.u.value.w===1 && c.u.value.z===1 && c.u.value.x>t);
    console.log('PASS Retro takes the outfits, the venues\' Reduced Motion stills them');
  }
  console.log('PASS backdrops match the rarities, trims at the wheel stay within 7 mm of the sleeve');
}
// (Luna, 2026-12-22, is sculpted, not one of the blocks: her own checks are at the end of the fitted looks)
assert.deepEqual(Object.keys(RIGS).sort(),[...Object.keys(base),'luna'].sort());
assert.equal(Object.keys(base).length,8);
let owned = [];
installUltra(()=>({owned,equipped:{}}));
const legacy = 'oc.wardrobe.v1', id='jas-cruz', old = {slots:{top:CROWN}};
store.set(legacy,JSON.stringify({[id]:old,untouched:{x:2}}));
const missing = change(defaults(),CROWN,'muse');
assert(resolve(id,missing,true));
assert(!resolve(id,missing));
assert(!await equip(id,missing));
assert.deepEqual(saved(id),defaults());
owned = [CROWN];
assert.equal(firstFit(id),'muse');
assert.equal(saved(id).fits.top,'classic');
assert.equal(JSON.parse(store.get(legacy))[id].fits.top,'classic');
const mixed = change(missing,CROWN,'classic','bottom');
assert(await equip(id,mixed));
assert.equal(saved(id).fits.bottom,'classic');
assert.deepEqual(JSON.parse(store.get(legacy)).untouched,{x:2});
assert.equal(resolve(id,mixed).top,'muse_ivory_jacket');
assert.equal(resolve(id,mixed).bottom,'onyx_trousers');
for (const bad of [{slots:{gloves:CROWN},fits:{gloves:'muse'}},{slots:{top:CROWN},fits:{top:'unknown'}},{slots:{},fits:{top:'muse'}},{slots:{top:'fake'},fits:{}}]) assert(!await equip(id,bad));
assert(!await equip('unknown',mixed));
owned = [];
assert(!await equip(id,mixed));
owned = IDS;
assert.deepEqual(saved(id),mixed);
const original = globalThis.localStorage.setItem;
globalThis.localStorage.setItem=()=>{throw Error('out of space');};
assert(!await equip(id,defaults()));
assert.deepEqual(saved(id),mixed);
globalThis.localStorage.setItem=original;
assert(await equip(id,defaults()));
assert.deepEqual(saved(id),defaults());
console.log('PASS private preview, stale ledger, invalid slot/fit/id, mixed fits, v0 Classic migration, failed write, reset');
{
  // Muse is the women's only: never previewed, equipped or kept on a man; one saved before the rule becomes Classic
  const muse = change(defaults(),CROWN,'muse'), kept = store.get(legacy);
  for (const who of Object.keys(RIGS)) {
    // (Chadaline is retired: cast.ts builds nobody by her id)
    const woman = who === 'chadaline' || castPerson(who).body.sex === 'f';
    assert.deepEqual([...fitsOf(who)],woman?['classic','muse']:['classic']);
    assert(fitsOf(who).includes(firstFit(who)));
    assert.equal(!!resolve(who,muse,true),woman);
    store.set(legacy,JSON.stringify({[who]:muse}));
    for (const s of ['top','bottom','shoes']) assert.equal(saved(who).fits[s],woman?'muse':'classic');
    assert.equal(JSON.parse(store.get(legacy))[who].fits.top,woman?'muse':'classic');
    assert.equal(await equip(who,muse),woman);
  }
  assert.equal(Object.keys(RIGS).filter(k=>fitsOf(k).length===2).length,5);
  store.set(legacy,kept);
  console.log('PASS Muse on the five women only, an old one on a man becomes Classic');
}
assert.equal(pose(0).spread,0.18);
assert.equal(pose(840).spread,0);
assert.equal(pose(840).crown,0);
assert.equal(pose(1020).crown,0.32);
assert.equal(pose(420).pin,0);
assert.equal(pose(600).pin,1);
assert.equal(pose(780).pin,0);
assert.equal(pose(600).lift,1);
assert.deepEqual(pose(1200),pose(4000));
console.log('PASS one-shot crown and bow timing');
const before = JSON.stringify(base);
// Resolve every legal per-rig mix, including empty slots, opposite fits,
// a top without any other Crown piece, and the glove-only Silverline look.
let combinations = 0;
function mix(id,look,pieces,index=0) {
  const slot = SLOTS[index];
  if (!slot) {
    const expected = Object.keys(pieces).length ? pieces : undefined;
    assert.deepEqual(resolve(id,look),pieces);
    assert.deepEqual(fitted(base[id],look).pieces,expected);
    combinations++;
    return;
  }
  mix(id,look,pieces,index+1);
  for (const item of IDS) {
    const piece = LOOKS[item].panels[slot];
    if (piece) mix(id,change(look,item,'classic',slot),{...pieces,[slot]:piece},index+1);
    if (MUSE[item]?.[slot] && fitsOf(id).includes('muse')) mix(id,change(look,item,'muse',slot),{...pieces,[slot]:MUSE[item][slot]},index+1);
  }
}
for(const id of Object.keys(base)) mix(id,defaults(),{});
// (tops, bottoms, shoes, gloves, each with an empty place: the women with both fits, the men with Classic only)
assert.equal(combinations,4*16*10*10*3+4*11*7*7*3);
console.log('PASS',combinations,'slot configurations including defaults on 8 rigs');
let levels=0, fits=0, maxTris=[0,0,0];
for(const id of Object.keys(base)) {
  for (const key of IDS) for (const fit of MUSE[key]?fitsOf(id):['classic']) {
    const selection=change(defaults(),key,fit);
    assert(await equip(id,selection));
    const style=fitted(base[id],saved(id));
    assert.deepEqual(style.pieces,resolve(id,selection));
    assert.equal(style.id,id);
    assert.equal(style.skin,base[id].skin);
    assert.equal(style.hair,base[id].hair);
    assert.equal(style.build,base[id].build);
    const arms = armLookOf(id,{scale:1},saved(id));
    assert.equal(arms.sleeve.color,style.outer?.sleeves ?? style.outer?.color ?? style.top.color);
    assert.equal(arms.gloves,style.gloves??null);
    // The retired pack character has no picker entry. Fit her actual blocks
    // and use her own height on the common animation skeleton.
    const opts=castPerson(id);
    opts.body.height=base[id].build.H;
    const p=buildBlocky({...opts,wardrobe:saved(id),wardrobePreview:true},id);
    for (const lod of [2,1,0]) {
      p.setLod(lod);
      const mesh=p.group.getObjectByName('lod'+lod);
      const g=mesh.geometry, a=g.attributes;
      assert.equal(p.stats().calls,1);
      // Original CAST_BUDGET from tests/regression.mjs, including the prop.
      assert(p.stats().tris <= [90000,14000,2500][lod],id+' '+key+' '+fit+' LOD '+lod+' over budget: '+p.stats().tris);
      assert(mesh.userData.faceDecal>0);
      assert(a.position.array.every(Number.isFinite));
      assert(a.skinIndex.array.includes(B.head));
      assert(a.skinIndex.array.includes(B.footL));
      assert(a.skinIndex.array.includes(B.handR));
      assert(g.index.array.every(i=>i<a.position.count));
      maxTris[lod]=Math.max(maxTris[lod],p.stats().tris);
      if(TIERS[key]==='ultra') {
        assert.equal(p.group.userData.signature,fit);
        const pos=a.position.array.slice(), col=a.color.array.slice();
        p.signature(true,key!==CROWN||fit==='classic'?0:600);
        assert.notDeepEqual(a.position.array,pos);
        p.signature(true,key!==CROWN?600:fit==='classic'?1020:600);
        assert.notDeepEqual(a.color.array,col);
        p.signature(true,1200);
        assert.deepEqual(a.position.array,pos);
        assert.deepEqual(a.color.array,col);
        p.signature(false);
        assert(g.drawRange.count<g.index.count);
      } else assert.equal(p.group.userData.signature,undefined);
      for (const anim of ['walk','sit','idle']) {
        p.play(anim); p.update(0.05); p.group.updateMatrixWorld(true);
        assert(mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)));
      }
      levels++;
    }
    p.dispose();
    fits++;
  }
  const pants = change(change(defaults(),CROWN,fitsOf(id).at(-1)),'coastline_tee','classic','top');
  assert.equal(resolve(id,pants).top,'ivory_tee_steel_wave');
  assert.equal(resolve(id,pants).bottom,fitsOf(id).includes('muse')?'muse_wrap_skirt_tights':'onyx_trousers');
  assert.equal(fitted(base[id],defaults()),base[id]);
}
assert.equal(JSON.stringify(base),before);
{
  // High Tide's cape gathers in when its wearer sits (clear of a chair's back) and hangs again when they stand; no other set has one
  const at = {x:0,y:0,z:0}, c = mod.exports.clothClock(true,{top:1.3,long:1.2,back:-0.2});
  c.tick(0.05,at,1,0); assert.equal(c.u.seat.value.x,0);
  c.tick(0.05,at,1,1); assert.equal(c.u.seat.value.x,1);
  c.tick(0.05,at,0,0); assert.equal(c.u.seat.value.x,0);
  for (const [key,cape] of [['high_tide_set',true],['santa_ana_set',false],[CROWN,false]]) {
    const o=castPerson('kate-morgan'); o.body.height=base['kate-morgan'].build.H;
    const p=buildBlocky({...o,wardrobe:change(defaults(),key,'muse'),wardrobePreview:true},'kate-morgan'); p.setLod(0);
    const a=p.group.getObjectByName('lod0').geometry.attributes.aCloth; let n=0; for(let i=0;i<a.count;i++) if(a.getY(i)>=10) n++;
    assert.equal(n>0,cape,key); p.dispose();
  }
  console.log('PASS the cape gathers in on a seat, only High Tide has one');
}
assert.equal(levels,3*(4*(10+5)+4*10));
console.log('PASS',fits,'fitted looks on 8 rigs,',levels,'meshes, 1 draw each, max triangles LOD 0/1/2',maxTris.join('/'));

{
  // Luna: the sets cut to her own figure. Every set and fit, every mix of a top, a bottom and shoes: whole numbers, one draw
  // call, inside the same budgets, and the driver's arms in the same sleeve, cuffs and gloves
  const top=[0,0,0]; let looks=0, meshes=0;
  const build = (look,all) => { const p=buildPerson({...castPerson('luna'),quality:'high',wardrobe:look,wardrobePreview:true});
    for (const lod of [2,1,0]) { p.setLod(lod); const s=p.stats(), g=p.group.getObjectByName('lod'+lod)?.geometry; assert(g,'lod'+lod); assert.equal(s.calls,1);
      assert(s.tris<=[90000,14000,2500][lod],JSON.stringify(look)+' LOD '+lod+' over budget: '+s.tris); top[lod]=Math.max(top[lod],s.tris);
      for (const a of ['position','normal','color']) assert(g.attributes[a].array.every(Number.isFinite),a); assert(g.index.array.every(i=>i<g.attributes.position.count)); meshes++;
      if (all) for (const anim of ['walk','sit','idle']) { p.play(anim); p.update(0.05); p.group.updateMatrixWorld(true); p.group.traverse(o=>{ if (o.isBone) assert(o.matrixWorld.elements.every(Number.isFinite)); }); } }
    p.dispose(); looks++; };
  for (const key of IDS) for (const fit of MUSE[key]?fitsOf('luna'):['classic']) {
    const look=change(defaults(),key,fit), arms=armLookOf('luna',{scale:0.9},look), P=resolve('luna',look); assert(await equip('luna',look)); assert.deepEqual(saved('luna'),look); build(look,true);
    assert.equal(!!arms.lace,!P.top); assert.deepEqual(arms.trims,mod.exports.sleeveTrims(P.top)); assert.equal(arms.gloves,P.gloves?(P.gloves==='santa_ana_gloves'?0x35221a:0x202129):null); assert(arms.slim);
  }
  const put=(slot)=>[null,...IDS.flatMap(k=>LOOKS[k].panels[slot]?MUSE[k]?.[slot]?[[k,'classic'],[k,'muse']]:[[k,'classic']]:[])];
  for (const t of put('top')) for (const b of put('bottom')) { let l=defaults(); if (t) l=change(l,t[0],t[1],'top'); if (b) l=change(l,b[0],b[1],'bottom'); if (t||b) build(l,false); }
  for (const s of put('shoes')) if (s) build(change(defaults(),s[0],s[1],'shoes'),false);
  await equip('luna',defaults());
  console.log('PASS Luna in',looks,'looks,',meshes,'meshes, 1 draw each, max triangles LOD 0/1/2',top.join('/'));
}

// The same event shape as the rewards adapter. Reject a stale response even
// when both accounts own the same outfit.
let account = 'owner-a', equipped = {}, approve = true;
installUltra(()=>({account,equipped,owned}));
globalThis.window = new EventTarget();
let review;
window.addEventListener('ocu:equip',event=>{
  const {slot,item,expected,complete} = event.detail;
  assert.equal(slot,'outfit');
  assert.equal(expected,equipped.outfit??'');
  review=()=>{ if (approve) equipped={outfit:item}; complete(approve); };
});
let request=equip(id,mixed);
review();
assert(await request);
assert.deepEqual(saved(id),mixed);
account='owner-b'; equipped={};
assert.deepEqual(saved(id),defaults());
approve=false;
request=equip(id,mixed); review(); assert(!await request);
assert.deepEqual(saved(id),defaults());
approve=true;
request=equip(id,mixed); account='owner-c'; review(); assert(!await request);
account='owner-b'; equipped={};
assert.deepEqual(saved(id),defaults());
account='owner-a'; equipped={outfit:CROWN};
request=equip(id,defaults()); review(); assert(await request);
assert.deepEqual(saved(id),defaults());
assert.equal(equipped.outfit,'');
console.log('PASS isolated guest/account wardrobes, wallet approval, stale response and removal');

// Frequent wallet publishes must not touch the current rig or parse its save.
const {driverWardrobe,outfitSource} = mod.exports;
account='fresh-cloud'; equipped={outfit:CROWN}; owned=[CROWN];
assert.equal(saved(id).fits.top,'classic');
assert.equal(firstFit(id),'muse');
assert.equal(outfitSource(CROWN),'Not owned yet');
window.addEventListener('ocu:outfit-source',e=>{
  assert.equal(e.detail.id,CROWN);
  e.detail.source='An available catalog route';
},{once:true});
assert.equal(outfitSource(CROWN),'An available catalog route');
const driver=driverWardrobe();
let refits=0, reads=0;
const get=localStorage.getItem;
localStorage.getItem=k=>{if(k.startsWith('oc.wardrobe.')) reads++; return get(k);};
assert.equal(driver.read(undefined),undefined);
assert.equal(reads,0);
assert.equal(driver.read(id).fits.top,'classic');
const off=driver.watch(()=>refits++);
const publish=()=>installUltra(()=>({account,equipped,owned}));
for(let n=0;n<100;n++) publish();
assert.equal(reads,1);
assert.equal(refits,0);
assert(await equip(id,missing)); // switch fit without changing the ledger id
assert.equal(refits,1);
assert.equal(driver.read(id).fits.top,'muse');
assert(await equip(id,missing));
assert.equal(refits,1);
assert(await equip('leila-farahani',missing));
assert.equal(refits,1);
owned=[]; publish(); assert.equal(refits,2);
owned=[CROWN]; publish(); assert.equal(refits,3);
account='unrelated'; equipped={}; publish(); assert.equal(refits,4);
driver.read(undefined);
account='fresh-cloud'; equipped={outfit:CROWN}; publish(); assert.equal(refits,4);
off(); localStorage.getItem=get;
console.log('PASS legacy cloud Classic, live catalog, no wardrobe read/refit for 100 unrelated ledger updates, fit and ownership changes');

const previewMesh=reduce=>{
  globalThis.matchMedia=()=>({matches:reduce});
  const p=buildBlocky({...castPerson(id),lod:0,wardrobe:missing,wardrobePreview:true},id);
  const g=p.group.getObjectByName('lod0').geometry;
  const vertices=g.attributes.position.array.slice();
  p.dispose();
  return vertices;
};
assert.deepEqual(previewMesh(true),previewMesh(false));
for(const fit of ['classic','muse']) {
  const p=buildBlocky({...castPerson(id),lod:0,wardrobe:change(defaults(),CROWN,fit)},id);
  p.play('sit'); p.update(0.05);
  const g=p.group.getObjectByName('lod0').geometry;
  p.signature(false); assert(g.drawRange.count<g.index.count);
  p.signature(true); assert(g.drawRange.count>=g.index.count);
  p.dispose();
}
console.log('PASS identical reduced-motion Muse preview including bag, seated crown and bow visibility');
{
  // (2026-12-27) a sleeve's flat end and its cuff's never lie in one plane (they flickered in stripes round the sculpted
  // hands' thinner wrists): every character, every outfit, every level
  const {THREE} = mod.exports, V = THREE.Vector3, arms = new Set([B.foreL,B.foreR,B.handL,B.handR]), bad = []; let n = 0;
  const mid = t => t.v[0].clone().add(t.v[1]).add(t.v[2]).divideScalar(3);
  const over = (t,p) => t.v.every((a,k) => t.v[(k+1)%3].clone().sub(a).cross(p.clone().sub(a)).dot(t.n)>1e-9);
  for (const who of Object.keys(base)) for (const [k,fit] of [[null],...IDS.flatMap(k=>MUSE[k]?[[k,'classic'],[k,'muse']]:[[k,'classic']])]) for (const lod of [0,1,2]) {
    const p = buildBlocky({...castPerson(who),lod,...(k?{wardrobe:change(defaults(),k,fit)}:{})},who); let mesh; n++;
    p.group.traverse(o=>{ if(o.isSkinnedMesh) mesh ??= o; });
    const g = mesh.geometry, P = g.attributes.position, C = g.attributes.color, S = g.attributes.skinIndex, T = [];
    for (let i=0;i<g.index.count;i+=3) {
      const q = [0,1,2].map(j=>g.index.getX(i+j)); if (!q.every(a=>arms.has(S.getX(a)))) continue;
      const v = q.map(a=>new V().fromBufferAttribute(P,a)), m = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])), area = m.length()/2;
      if (area<3e-5 /* (a watch's small parts are not meant) */ || Math.abs(m.normalize().y)<0.8) continue;
      T.push({v,n:m,area,c:[C.getX(q[0]),C.getY(q[0]),C.getZ(q[0])]});
    }
    let area = 0;
    for (let i=0;i<T.length;i++) for (let j=i+1;j<T.length;j++) { const a=T[i], b=T[j];
      if (a.n.dot(b.n)>0.9999 && Math.abs(a.v[0].clone().sub(b.v[0]).dot(a.n))<1e-3 && a.c.some((x,h)=>Math.abs(x-b.c[h])>0.02) && (over(a,mid(b))||over(b,mid(a)))) area += Math.min(a.area,b.area); }
    if (area>4e-6) bad.push(`${who} ${k??'own clothes'} ${fit??''} lod ${lod}`);
    p.dispose();
  }
  assert.deepEqual(bad,[]);
  console.log(`PASS no sleeve and cuff end in one plane (within 1 mm): ${n} bodies`);
}
