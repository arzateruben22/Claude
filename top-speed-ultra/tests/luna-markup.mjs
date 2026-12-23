// Luna's card, her page and the case screens rendered without a browser, switch off and on.  node tests/luna-markup.mjs
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
process.env.LUNA_PLUGIN_ONLY = '1';
const { lunaPlugin } = await import('./luna-on.mjs');
const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
globalThis.window = Object.assign(new EventTarget(), { localStorage: globalThis.localStorage, location: { search: '', hash: '', href: 'https://x.invalid/' } }); globalThis.location = window.location;
globalThis.document = { visibilityState: 'visible', addEventListener() {}, documentElement: {}, querySelector: () => null };
console.error = () => {};   // (React's server-render note about useLayoutEffect)
const text = (h) => h.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const boxed = (epic) => ({ id: 'b/1', version: 1, cost: 0, source: 'earned', pool: { common: ['coastal_plate_frame', 'coastline_tee', 'orange_grove_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber', 'pier_club_jacket'], epic, ultra: ['aurora_wrap', 'aurora_shift_set', 'high_tide_set'] } });
const OLD = ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', 'tempesta'];
for (const on of [false, true]) {
  const { outputFiles } = await build({ platform: 'node', bundle: true, format: 'cjs', write: false, outdir: 'unused', jsx: 'automatic', external: ['three', 'react', 'react-dom'],
    loader: { '.webp': 'dataurl', '.css': 'empty', '.glb': 'empty', '.png': 'dataurl' }, define: { 'import.meta.env': '{}' }, plugins: [lunaPlugin(on), { name: 'stage', setup(b) { b.onResolve({ filter: /castStage$/ }, () => ({ path: 'stage', external: true })); } }],
    stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
      import {renderToStaticMarkup as h} from 'react-dom/server'; import {CastPicker} from './src/ui/CastPicker'; import {Rewards} from './src/ultra/Rewards';
      import {startWallet} from './src/ultra/wallet'; import {registerUltra} from './src/ultra/bridge'; import {fresh} from './src/ultra/rules'; export {fresh};
      registerUltra('wardrobe'); registerUltra('garage'); startWallet(); const n=()=>{}, game={carId:'rossini-gt',profile:{p:{vehicles:[]}}};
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
  let t = text(x.picker({}, 'luna'));
  for (const w of [/26 · 170 cm Locked/, /1\.8% on your next case/, /675 gems, or 225 Style Credits/, /Luna is locked/, /Ways to get her/]) assert.match(t, w);
  t = text(x.rewards('luna')); for (const w of [/1\.8% on your next case/, /Get directly · 675 gems · ≈\$6\.75/, /Redeem · 225 Style Credits/, /never her alone/]) assert.match(t, w);
  t = text(x.rewards('')); assert.match(t, /Prism lighting 1\.8% Prism Street 1\.8% Santa Ana 1\.8% Tempesta 1\.8% Luna 1\.8%/); assert.match(t, /0 of 15 collected/);
  x = await load({ cases: [boxed(OLD)] });
  assert.match(text(x.picker({}, 'luna')), /it was issued before she joined/);
  t = text(x.rewards('')); assert.match(t, /Prism lighting 2\.25% Prism Street 2\.25% Santa Ana 2\.25% Tempesta 2\.25%/); assert.match(t, /can’t bring Rooftop Key or Luna: it was issued before they joined/); assert.match(t, /a new case[\s\S]*Prism lighting 1\.8% Prism Street 1\.8% Santa Ana 1\.8% Tempesta 1\.8% Luna 1\.8%/);
  x = await load({ cases: [boxed([...OLD, 'luna'])], tempestaMisses: 3 }); assert.match(text(x.picker({}, 'luna')), /it is the guaranteed Tempesta/);
  x = await load({ owned: ['luna'] });
  assert.match(text(x.picker({}, 'luna')), /Yours for good[\s\S]*Drive as Luna/); assert.match(text(x.picker({ character: 'luna' })), /Luna is driving/);
  t = text(x.rewards('luna')); assert.match(t, /Choose her in the Character menu/); assert.doesNotMatch(t, /Get directly|Redeem/);
  console.log('PASS on: locked and owned card, every figure from the table, her page, an older case, the guaranteed Tempesta');
}
process.exit(0);
