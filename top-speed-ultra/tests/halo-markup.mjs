// The OC Halo's words, on its Rewards page, its case screens and its garage card, rendered without a browser, switch off and on.
//   node --experimental-strip-types --no-warnings tests/halo-markup.mjs [--print]
// Every figure is the ledger's; no guarantee and no hint of one; and the speed lines name only the car whose speed it has now and
// how the other is earned: no figure of a faster car, nothing that paying changes.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
process.env.HALO_PLUGIN_ONLY = '1';
const { haloPlugin } = await import('./halo-on.mjs');
const { promises } = await import('./cases-wording.mjs');
const { ODDS } = await import('../src/ultra/rules.ts');
const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
globalThis.window = Object.assign(new EventTarget(), { localStorage: globalThis.localStorage, location: { search: '', hash: '', href: 'https://x.invalid/' } }); globalThis.location = window.location;
globalThis.document = { visibilityState: 'visible', addEventListener() {}, documentElement: {}, querySelector: () => null };
console.error = () => {};   // (React's server-render note about useLayoutEffect)
const text = (h) => h.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const FIVE = ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', 'tempesta', 'luna'];
const boxed = (epic, odds = ODDS) => ({ ...(odds ? { odds } : {}), id: 'b/1', version: 1, cost: 0, source: 'earned', pool: { common: ['coastal_plate_frame', 'coastline_tee', 'orange_grove_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber', 'pier_club_jacket', 'rooftop_key'], epic, ultra: ['aurora_wrap', 'aurora_shift_set', 'high_tide_set'] } });
// nothing promised, nothing about tests or builders, and no speed that is not the car's now
const BAD = /\b(test|build|builder|model|stand-in|switch|preview|coming soon|TODO)\b|\bfast(er|est)\b(?!\.)|top speed up|boost|upgrade/i;
// the odds table: the four tiers add up to 100% exactly, and each tier's items to the tier (0.33% three times stands for a third of 1% each)
const adds = (t, what) => { const n = (r) => +t.match(r)[1], tiers = ['Common', 'Rare', 'Epic', 'Ultra'].map((x) => [x, n(new RegExp(`${x} (\\d+)% `))]); assert.equal(tiers.reduce((a, x) => a + x[1], 0), 100, what);
  const from = t.indexOf('Exact odds'), row = t.slice(from).match(/Common 60% (.*?) Rare 30% (.*?) Epic 9% (.*?) Ultra 1% ((?:[A-Z][A-Za-z ]+? [\d.]+% ?)+)/); tiers.forEach(([x, bp], i) => { const items = [...row[i + 1].matchAll(/([\d.]+)%/g)].map((m) => +m[1]), sum = items.reduce((a, b) => a + b, 0); assert.ok(Math.abs(sum - bp) < 0.005 * items.length + 1e-9, `${what} ${x}: ${sum}`); }); };
const plain = (h, what) => { const t = text(h); assert.deepEqual(promises(t), [], what); return t; };
for (const on of [false, true]) {
  const { outputFiles } = await build({ platform: 'node', bundle: true, format: 'cjs', write: false, outdir: 'unused', jsx: 'automatic', external: ['three', 'react', 'react-dom'],
    loader: { '.webp': 'dataurl', '.css': 'empty', '.glb': 'empty', '.png': 'dataurl' }, define: { 'import.meta.env': '{}', __HALO__: String(on), __OUR_TESTS__: 'true' /* (the page where gems can be bought) */ }, plugins: [haloPlugin(on), { name: 'stage', setup(b) { b.onResolve({ filter: /castStage$/ }, () => ({ path: 'stage', external: true })); } }],
    stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
      import {renderToStaticMarkup as h} from 'react-dom/server'; import {Rewards} from './src/ultra/Rewards'; import {HaloFacts} from './src/ui/garage/Halo';
      import {startWallet} from './src/ultra/wallet'; import {registerUltra} from './src/ultra/bridge'; import {fresh} from './src/ultra/rules'; export {fresh};
      registerUltra('wardrobe'); registerUltra('garage'); startWallet(); const n=()=>{};
      export {recordAge} from './src/ultra/wallet'; export {answerAge} from './src/store/account';
      const game=(vehicles)=>({carId:'rossini-gt',carWaits:false,bodyOn:()=>'',garageInfo:[],profile:{p:{vehicles}},progress:{carGate:()=>({have:120.4,need:300})}});
      export const rewards=(item,vehicles=['rossini-gt'])=>h(<Rewards game={game(vehicles)} back={n} signIn={n} initial={{tab:'Cases',item,scroll:0,from:0}}/>);
      export const walletPage=()=>h(<Rewards game={game(['rossini-gt'])} back={n} signIn={n} initial={{tab:'Wallet',item:'',scroll:0,from:0}}/>);
      export const card=(vehicles=['rossini-gt'],driving=false)=>h(<HaloFacts game={game(vehicles)} stats={<i/>} onDrive={n} driving={driving} onReward={n}/>);` } });
  const load = async (ledger) => { m.clear(); const run = () => { const x = {}; new Function('module', 'exports', 'require', outputFiles.find((f) => f.path.endsWith('.js')).text)(x, {}, createRequire(import.meta.url)); return x.exports; };
    if (ledger) { const { fresh } = run(); m.set('oc.ultra.sandbox.v1', JSON.stringify({ ...fresh(Date.now() - 1000), ...ledger })); }
    const x = run(); await new Promise((r) => setTimeout(r, 20)); return x; };
  let x = await load({}), t;
  if (!on) {
    assert.doesNotMatch(text(x.rewards('')), /Halo/); x = await load({ owned: ['oc_halo'], cases: [boxed([...FIVE, 'oc_halo'])] }); assert.doesNotMatch(text(x.rewards('')), /Halo/);
    console.log('PASS off: no trace of it in the cases, for a save that names it too'); continue;
  }
  const show = (what, h) => { const t = plain(h, what); if (process.argv.includes('--print')) console.log(`\n[${what}]\n${t.trim()}`); return t; };
  t = show('its page, not owned', x.rewards('oc_halo'));
  for (const w of [/epic car OC Halo/i, /It drives like the Rossini GT\. Earn the Vela E at 300 active miles and it drives like the Vela E\. Only driving changes its speed\./, /1\.5% on your next case, no guarantee/, /No number of cases is sure to bring it\./, /Get directly · 675 gems/, /Redeem · 225 Style Credits/]) assert.match(t, w);
  t = show('its page, the Vela E earned', x.rewards('oc_halo', ['rossini-gt', 'vela-e'])); assert.match(t, /It drives like the Vela E\. You earned the Vela E, so it has that car’s speed\./); assert.doesNotMatch(t, /Rossini/);
  // (its body is worn in Free Drive only: said wherever it can be bought, not on the garage card alone)
  for (const h of [x.rewards('oc_halo'), x.card()]) assert.match(text(h), /You see it in Free Drive\. In Pursuit you drive the Rossini GT in its own body\./);
  assert.match(text(x.rewards('oc_halo', ['rossini-gt', 'vela-e'])), /In Pursuit you drive the Vela E in its own body\./);
  t = show('the Cases page', x.rewards('')); adds(t, 'new cases'); assert.match(t, /Prism lighting 1\.5% Prism Street 1\.5% Santa Ana 1\.5% Tempesta 1\.5% Luna 1\.5% OC Halo 1\.5%/); assert.match(t, /0 of 16 collected/);
  t = show('garage card, not owned', x.card()); for (const w of [/It drives like the Rossini GT/, /Epic, tier 3 of 4\. 1\.5% on your next case, no guarantee\./, /675 gems, or 225 Style Credits/, /Earn the Vela E at 300 active miles/, /You have 120 of 300\./]) assert.match(t, w);
  for (const c of [x.card(), x.card(['rossini-gt', 'vela-e'])]) { assert.doesNotMatch(text(c), BAD); assert.doesNotMatch(text(c), /mph|0-60|hp\b/i); }
  x = await load({ cases: [boxed(FIVE)] });
  for (const h of [x.card(), x.rewards('oc_halo')]) assert.match(plain(h, 'an older case'), /it was issued before this car joined\. A case you get now: 1\.5%, no guarantee/);
  t = show('the Cases page, a case from before it', x.rewards('')); adds(t, 'a case from before'); assert.match(t, /Prism lighting 1\.8% Prism Street 1\.8% Santa Ana 1\.8% Tempesta 1\.8% Luna 1\.8%/); assert.match(t, /can’t bring OC Halo: it was issued before it joined/); assert.match(t, /a new case[\s\S]*OC Halo 1\.5%/);
  x = await load({ cases: [boxed([...FIVE, 'oc_halo'], null)], tempestaMisses: 3, epicMisses: 3, ultraMisses: 3 }); assert.match(plain(x.card(), 'a case on the old rules'), /leave no room for it\. A case you get now: 1\.5%/);
  x = await load({ owned: ['oc_halo'] });
  t = show('its page, owned', x.rewards('oc_halo')); assert.match(t, /Yours for good/); assert.doesNotMatch(t, /Get directly|Redeem|%/);
  t = show('garage card, owned', x.card()); assert.match(t, /Drive/); assert.doesNotMatch(t, /gems|Ways to get it|%/); show('garage card, driving, the Vela E earned', x.card(['rossini-gt', 'vela-e'], true));
  // what gems buy, in the wallet: cases are named only to a player who may buy them (2026-12-28; it named them to everyone)
  x = await load({}); t = show('the wallet, no case to buy', x.walletPage()); assert.match(t, /Gems buy cosmetic licences, one character, Luna(, one place key)?[^.]*, nothing else\. Cases are earned: one at 3 weekly goals, one at 6\./); assert.doesNotMatch(t, /and cases, nothing else/);
  x.recordAge(1990, 1, 'US'); t = show('the wallet, cases to buy', x.walletPage()); assert.match(t, /Gems buy cosmetic licences, [^.]* and cases, nothing else\. No cash value/); assert.doesNotMatch(t, /Cases are earned/);
  console.log('PASS on: its page, its card, an older case, the old rules, owned; every figure the ledger\'s, no promise and no speed it does not have');
}
process.exit(0);
