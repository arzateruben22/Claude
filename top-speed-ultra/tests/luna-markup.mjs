// Luna's card, her page and the case screens rendered without a browser, switch off and on.  node --experimental-strip-types --no-warnings tests/luna-markup.mjs
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
process.env.LUNA_PLUGIN_ONLY = '1';
const { lunaPlugin } = await import('./luna-on.mjs');
const { promises } = await import('./cases-wording.mjs');
const { ODDS, HALO } = await import('../src/ultra/rules.ts');
import { nowRe as now } from './each-epic.mjs';
const ALSO = HALO.on;
// her card and her page: no guarantee, no counter, nothing sure (owner, 2026-12-23)
const plain = (t, what) => { assert.deepEqual(promises(t), [], what); return t; };
const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
globalThis.window = Object.assign(new EventTarget(), { localStorage: globalThis.localStorage, location: { search: '', hash: '', href: 'https://x.invalid/' } }); globalThis.location = window.location;
globalThis.document = { visibilityState: 'visible', addEventListener() {}, documentElement: {}, querySelector: () => null };
console.error = () => {};   // (React's server-render note about useLayoutEffect)
const text = (h) => h.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const boxed = (epic, odds = ODDS) => ({ ...(odds ? { odds } : {}), id: 'b/1', version: 1, cost: 0, source: 'earned', pool: { common: ['coastal_plate_frame', 'coastline_tee', 'orange_grove_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber', 'pier_club_jacket'], epic, ultra: ['aurora_wrap', 'aurora_shift_set', 'high_tide_set'] } });
const OLD = ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', 'tempesta'];
for (const on of [false, true]) {
  const { outputFiles } = await build({ platform: 'node', bundle: true, format: 'cjs', write: false, outdir: 'unused', jsx: 'automatic', external: ['three', 'react', 'react-dom'],
    loader: { '.webp': 'dataurl', '.css': 'empty', '.glb': 'empty', '.png': 'dataurl' }, define: { 'import.meta.env': '{}', __HALO__: String(HALO.on), __OUR_TESTS__: 'true' /* (the page where gems can be bought) */ }, plugins: [lunaPlugin(on), { name: 'stage', setup(b) { b.onResolve({ filter: /castStage$/ }, () => ({ path: 'stage', external: true })); } }],
    stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
      import {renderToStaticMarkup as h} from 'react-dom/server'; import {CastPicker} from './src/ui/CastPicker'; import {Rewards} from './src/ultra/Rewards';
      import {startWallet} from './src/ultra/wallet'; import {registerUltra} from './src/ultra/bridge'; import {fresh} from './src/ultra/rules'; export {fresh};
      registerUltra('wardrobe'); registerUltra('garage'); startWallet(); const n=()=>{}, game={carId:'rossini-gt',bodyOn:()=>'',garageInfo:[],profile:{p:{vehicles:[]}}};
      export const picker=(settings,who)=>h(<CastPicker settings={{presentation:'f',skin:0,...settings}} who={who} update={n} onClose={n} onRewards={n}/>);
      export const rewards=(item)=>h(<Rewards game={game} back={n} signIn={n} initial={{tab:'Cases',item,scroll:0,from:0}}/>);` } });
  const load = async (ledger) => { m.clear(); const mod = {}; const run = () => { const x = {}; new Function('module', 'exports', 'require', outputFiles.find((f) => f.path.endsWith('.js')).text)(x, {}, createRequire(import.meta.url)); return x.exports; };
    if (ledger) { const { fresh } = run(); m.set('oc.ultra.sandbox.v1', JSON.stringify({ ...fresh(Date.now() - 1000), ...ledger })); }
    const x = run(); await new Promise((r) => setTimeout(r, 20)); return x; };
  let x = await load({});
  if (!on) {
    for (const t of [x.picker({ character: 'luna' }), x.picker({}), x.rewards('')]) assert.doesNotMatch(text(t), /Luna|After Hours character/);
    x = await load({ owned: ['luna'], cases: [boxed([...OLD, 'luna'])] });
    assert.doesNotMatch(text(x.picker({ character: 'luna' })) + text(x.rewards('')), /Luna/);
    console.log('PASS off: no trace of her in the character menu or the cases, for a save that names her too'); continue;
  }
  let t = plain(text(x.picker({}, 'luna')), 'her card');
  for (const w of [/26 · 170 cm Locked/, now(/1\.8% on your next case, no guarantee/), /675 gems, or 225 Style Credits/, /Luna is locked/, /Ways to get her/]) assert.match(t, w);
  t = plain(text(x.rewards('luna')), 'her page'); for (const w of [now(/1\.8% on your next case, no guarantee/), /Get directly · 675 gems · ≈\$6\.75/, /Redeem · 225 Style Credits/, /No number of cases is sure to bring her\./]) assert.match(t, w);
  t = plain(text(x.rewards('')), 'the Cases page'); assert.match(t, now(/Prism lighting 1\.8% Prism Street 1\.8% Santa Ana 1\.8% Tempesta 1\.8% Luna 1\.8%/)); assert.match(t, ALSO ? /0 of 16 collected/ : /0 of 15 collected/);
  x = await load({ cases: [boxed(OLD)] });
  for (const t of [x.picker({}, 'luna'), x.rewards('luna')]) assert.match(plain(text(t), 'an older case'), now(/it was issued before she joined\. A case you get now: 1\.8%, no guarantee/));
  t = plain(text(x.rewards('')), 'the Cases page, an older case'); assert.match(t, /Prism lighting 2\.25% Prism Street 2\.25% Santa Ana 2\.25% Tempesta 2\.25%/); assert.match(t, (ALSO ? /can’t bring Rooftop Key, Luna, or OC Halo: it was issued before they joined/ : /can’t bring Rooftop Key or Luna: it was issued before they joined/)); assert.match(t, now(/a new case[\s\S]*Prism lighting 1\.8% Prism Street 1\.8% Santa Ana 1\.8% Tempesta 1\.8% Luna 1\.8%/));
  // cases issued before 2026-12-23 keep their rules: one that owes the Tempesta, one on its Epic promise. One issued now owes nothing.
  const three = { tempestaMisses: 3, epicMisses: 3, ultraMisses: 3 }, was = boxed([...OLD, 'luna'], null);
  x = await load({ cases: [was], ...three }); for (const t of [x.picker({}, 'luna'), x.rewards('luna')]) assert.match(plain(text(t), 'an old case'), now(/the old rules it came with leave no room for her\. A case you get now: 1\.8%, no guarantee/));
  assert.match(text(x.rewards('luna')), /No number of new cases is sure to bring her\./);
  x = await load({ cases: [was], epicMisses: 7, ultraMisses: 7 }); assert.match(plain(text(x.picker({}, 'luna')), 'an old case on its Epic promise'), now(/19[.]8% on your next case\. A case you get now: 1\.8%, no guarantee/));
  x = await load({ cases: [boxed([...OLD, 'luna'])], ...three }); assert.match(text(x.picker({}, 'luna')), ALSO ? /1\.8% on your next case\. A case you get now: 1\.5%, no guarantee/ : /1\.8% on your next case, no guarantee/);
  x = await load({ owned: ['luna'] });
  assert.match(text(x.picker({}, 'luna')), /Yours for good[\s\S]*Drive as Luna/); assert.match(text(x.picker({ character: 'luna' })), /Luna is driving/);
  t = plain(text(x.rewards('luna')), 'her page, owned'); assert.match(t, /Choose her in the Character menu/); assert.doesNotMatch(t, /Get directly|Redeem/);
  console.log('PASS on: locked and owned card, every figure from the table, her page, an older case, the old rules, no promise in any of them');
}
process.exit(0);
