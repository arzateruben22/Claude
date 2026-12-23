// Checks src/store/catalog.json against src/store/cosmetics.json and the game code, with no dependencies:
//   node tools/store-check-catalog.mjs        (exit code 1 on any problem)
// What it checks (the rules in PROJECT_OC_MONETIZATION.md):
//   - every sku has the schema's fields; kind, mode, interval and currency take the allowed values
//   - prices are whole dollars and at least $2 (Stripe's fixed 30c makes smaller prices a bad deal), except the prices the
//     owner set (OWNER_PRICES below), and those items cost exactly that
//   - only the old Founder Pack has a sales window, and it is the one constant FOUNDER_UNTIL (src/store/founder.json),
//     the last second of a Pacific day; an item that grants a car never has one (owner, 2026-12-21: the Founder Edition
//     ends when the 333 are gone, the regular car never)
//   - the OC Hypercar Founder Edition shares no grant and no name with the other founder offers (the Founder Pack and
//     the Founders package don't include the car)
//   - a car the store grants (an entitlement with a `vehicle`) is sold only once that car is in src/game/cars.ts
//   - a numbered sku (`serial`) is a one-time payment and a limited run (`limit`). The run of 333 is 333 everywhere it is
//     written: the catalog, the game's plaque (src/game/founder.ts FOUNDER_LIMIT) and the server's migration, which seeds
//     the counter and the test run's with that cap
//   - the regular OC Hypercar grants the car alone, costs less than the Founder Edition, and its words claim nothing
//     that is only the Founder Edition's; both name the free route; nothing on either hurries anybody
//   - `looks` (what an edition has in the game beyond its grants): a line is switched on (in_game) only when the file that
//     draws it is in the game, and is never left off once that file is
//   - an entitlement marked `exclusive: X` is granted by sku X only (the Founder Pack's badge, frame, roll and Founders
//     Sunset; the OC Hypercar Founder Edition's car, plaque and paint), or by X's successor (SUCCEEDS: the Founders
//     package carries the Founder Pack's badge, frame and roll)
//   - a sku that grants a server-numbered item (`serial: 'server'`: the plaque) is numbered (`serial: true`) and limited,
//     and nothing else is
//   - every grant resolves to an entitlement in cosmetics.json, and every entitlement is granted by some sku
//   - an available sku grants nothing still marked 'build' (except the Founder and tip badges, built with the store)
//   - every store wheel style (cosmetics.json wheel_styles) is in the WheelStyle type in car-wheel.ts (src/preview/, or
//     src/game/vehicle/ if it moves); a style in that type the store doesn't list is valid only as a car's own factory
//     wheel (a `wheel:` in car-shape.ts, like the OC Hypercar's 'multi') or as a free rim in the garage's Wheels tab
//     (src/game/cars.ts WHEELS, like 'mesh' and 'blade'), and no paid setup uses it; no paid setup repeats a factory wheel
//   - the tip's custom amount sits above Stripe's $0.50 minimum
//   - `listed` (shown in the store; absent means yes) is true or false; a listed sku that isn't available says why in
//     its unavailable_reason (the store's "coming soon" card shows it); the server's copy carries it, and the server
//     sells no unlisted sku (server/supabase/functions/_shared/store.ts sellable)
//   - the Ultra graphics mode is granted by its own add-on and the Founder Edition only, and says it is looks only
//   - no real brand word appears anywhere in either file
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const catalog = JSON.parse(read('src/store/catalog.json'));
const cosmetics = JSON.parse(read('src/store/cosmetics.json'));
const { FOUNDER_UNTIL } = JSON.parse(read('src/store/founder.json'));
const errs = [];
// the prices the owner set, exempt from the whole-dollar rule (PROJECT_OC_MONETIZATION.md §5): these skus at these prices only
// (2026-11-12: and the Chad & Chadaline pack at exactly $22.22, the owner's decision of 2026-11-11)
// (2026-12-15: the owner's iPhone-app prices: Chad Pack $12.99, Founders Package (the colours for every car) $4.99)
// (2026-12-21, "Yes 200 at that price then!", then "make it 333 instead of 200": the Founder Edition $24.99 and the regular OC Hypercar $9.99)
// (2026-12-21, "9.99 for the price": the Ultra graphics add-on)
const OWNER_PRICES = { 'ultra-graphics': 999, 'hypercar-founder': 2499, 'hypercar-regular': 999, 'cast-pack-duo': 1299, 'founders-package': 499 };
// how many of a numbered item are made, ever (the owner, 2026-12-21)
const OWNER_LIMITS = { 'hypercar-founder': 333 };
// the founder offers sold in the one founder window: the Founder Pack alone (unlisted since 2026-11-16). The OC Hypercar
// Founder Edition left it on 2026-12-21 (a run of 333, no end date)
const FOUNDER_SKUS = new Set(['founder-pack-2026']);
// (owner, 2026-12-15, option A) the Founders package has no window; its founder extras (founder_grants) come only with
// a purchase made inside the founder window. Only it may carry founder_grants, and they are exactly the Founder Pack's
// never-resold extras (so "never again" still holds for them: the device, the App Store ledger and the webhook all
// grant them by the purchase's time against FOUNDER_UNTIL)
const FOUNDER_EXTRAS_SKU = 'founders-package';
const FOUNDER_SKUS_ALL = new Set([...FOUNDER_SKUS, 'hypercar-founder', FOUNDER_EXTRAS_SKU]);
// the Founders package carries the Founder Pack's own badge, frame and roll (the owner merged them, 2026-11-17): a grant
// exclusive to the Founder Pack may also come from its successor, and from no other sku
const SUCCEEDS = { 'founders-package': 'founder-pack-2026' };
const HYPER = 'hypercar-founder', HYPER_REGULAR = 'hypercar-regular';
const until = Date.parse(FOUNDER_UNTIL);
if (Number.isNaN(until)) errs.push(`founder.json: FOUNDER_UNTIL ${FOUNDER_UNTIL} is not a date`);
else {
  // the window ends at the last second of a day in Pacific time ('2026-12-31' alone would be 4 pm Pacific on the 30th)
  const t = new Date(until).toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour12: false });
  if (t !== '23:59:59') errs.push(`founder.json: FOUNDER_UNTIL ends at ${t} Pacific, not 23:59:59`);
}
const ents = new Map(cosmetics.entitlements.map((e) => [e.id, e]));
if (ents.size !== cosmetics.entitlements.length) errs.push('duplicate entitlement ids');

const KINDS = new Set(['pack', 'livery', 'kit', 'style', 'tip', 'club', 'graphics']);
const FIELDS = ['sku', 'name', 'kind', 'price_cents', 'currency', 'mode', 'grants', 'description', 'available'];
const BADGES = new Set(['badge', 'frame', 'credits-roll']);
const used = new Set();
const skus = new Set();
for (const c of catalog) {
  const s = c.sku;
  if (skus.has(s)) errs.push(`${s}: duplicate sku`);
  skus.add(s);
  for (const k of FIELDS) if (!(k in c)) errs.push(`${s}: missing ${k}`);
  if (!KINDS.has(c.kind)) errs.push(`${s}: kind ${c.kind}`);
  if (c.currency !== 'usd') errs.push(`${s}: currency ${c.currency}`);
  if (c.mode !== 'payment' && c.mode !== 'subscription') errs.push(`${s}: mode ${c.mode}`);
  if (c.mode === 'subscription' && c.interval !== 'month' && c.interval !== 'year') errs.push(`${s}: interval`);
  if (c.mode === 'payment' && 'interval' in c) errs.push(`${s}: interval on a one-time item`);
  const owners = OWNER_PRICES[s];
  if (owners !== undefined && c.price_cents !== owners) errs.push(`${s}: the owner's price is ${owners} cents, not ${c.price_cents}`);
  if (!Number.isInteger(c.price_cents) || (c.price_cents % 100 !== 0 && c.price_cents !== owners)) errs.push(`${s}: not a whole-dollar price (${c.price_cents} cents)`);
  if (c.price_cents < 200) errs.push(`${s}: under $2`);
  if (typeof c.available !== 'boolean') errs.push(`${s}: available must be true or false`);
  if (c.window) {
    if (!FOUNDER_SKUS.has(s)) errs.push(`${s}: only the old Founder Pack has a window`);
    if (c.window.until !== 'FOUNDER_UNTIL') errs.push(`${s}: window.until must be "FOUNDER_UNTIL" (the one constant in src/store/founder.json), not ${c.window.until}`);
  } else if (FOUNDER_SKUS.has(s)) errs.push(`${s}: a founder offer without the founder window`);
  if ('unavailable_reason' in c && (typeof c.unavailable_reason !== 'string' || !c.unavailable_reason || c.available)) errs.push(`${s}: unavailable_reason is for an unavailable item, in words`);
  if ('caveat' in c && (typeof c.caveat !== 'string' || !c.caveat)) errs.push(`${s}: caveat must be words`);
  if ('listed' in c && typeof c.listed !== 'boolean') errs.push(`${s}: listed must be true or false`);
  if (c.listed !== false && !c.available && !c.unavailable_reason) errs.push(`${s}: listed but not available, with no unavailable_reason for its coming-soon card`);
  // an 18+ purchase is marked min_age 18 and says so in its description (the store's own rule is 13+)
  if ('min_age' in c && (c.min_age !== 18 || !/18/.test(c.description))) errs.push(`${s}: min_age must be 18, with the description saying so`);
  if ('serial' in c) {
    if (c.serial !== true || c.mode !== 'payment') errs.push(`${s}: serial is for a one-time payment (serial: true)`);
    if (!Number.isInteger(c.limit) || c.limit !== OWNER_LIMITS[s]) errs.push(`${s}: numbered, so it is a limited run: limit must be ${OWNER_LIMITS[s] ?? 'set by the owner (OWNER_LIMITS)'}, not ${c.limit}`);
    // the server's counter and the test run's, both seeded with this cap: ('sku', 1, limit)
    const seeded = (run) => readdirSync(join(root, 'server/supabase/migrations')).filter((f) => f.endsWith('.sql')).some((f) => new RegExp(`serial_counters[^;]*\\('${run}',\\s*1,\\s*${c.limit}\\)`).test(read('server/supabase/migrations/' + f)));
    for (const run of [s, s + ':test']) if (!seeded(run)) errs.push(`${s}: numbered, but no migration seeds the counter '${run}' with a cap of ${c.limit}`);
  } else if ('limit' in c) errs.push(`${s}: a limit without numbers (serial: true): nothing counts it`);
  if ('line' in c && (typeof c.line !== 'string' || !c.line || c.line.length > 90)) errs.push(`${s}: line is one short line for the card (90 characters at most)`);
  // what an edition has in the game beyond its grants: on only when it is there
  for (const l of c.looks ?? []) {
    if (typeof l.text !== 'string' || !l.text || typeof l.in_game !== 'boolean') { errs.push(`${s}: each of looks is { text, in_game, file }`); continue; }
    if (l.in_game && !(typeof l.file === 'string' && existsSync(join(root, l.file)))) errs.push(`${s}: "${l.text}" is switched on, but ${l.file ?? 'no file'} is not in the game`);
    else if (!l.in_game && typeof l.file === 'string' && existsSync(join(root, l.file))) errs.push(`${s}: "${l.text}" is in the game (${l.file}), but its line is switched off`);
    else if (!l.in_game && !l.file) errs.push(`${s}: "${l.text}" names no file, so nothing would say when it is in the game`);
  }
  if (c.kind === 'tip') {
    const a = c.custom_amount;
    if (!a || a.minimum_cents < 50 || a.minimum_cents > a.preset_cents || a.preset_cents > a.maximum_cents) errs.push(`${s}: custom_amount`);
  }
  if ('founder_grants' in c) {
    if (s !== FOUNDER_EXTRAS_SKU) errs.push(`${s}: only ${FOUNDER_EXTRAS_SKU} has founder_grants`);
    if (c.window) errs.push(`${s}: founder_grants are given by the purchase's time; the sku itself has no window`);
    for (const g of c.founder_grants ?? []) {
      used.add(g);
      const e = ents.get(g);
      if (!e) { errs.push(`${s}: founder grant ${g} is not in cosmetics.json`); continue; }
      if (e.exclusive !== 'founder-pack-2026') errs.push(`${s}: founder grant ${g} is not one of the Founder Pack's extras`);
      if (c.grants.includes(g)) errs.push(`${s}: ${g} is in both grants and founder_grants`);
    }
  }
  for (const g of c.grants) {
    used.add(g);
    const e = ents.get(g);
    if (!e) { errs.push(`${s}: grant ${g} is not in cosmetics.json`); continue; }
    if (c.available && e.status === 'build' && !BADGES.has(e.type)) errs.push(`${s}: available but grants unbuilt ${g}`);
    if (e.exclusive && e.exclusive !== s && SUCCEEDS[s] !== e.exclusive) errs.push(`${s}: grants ${g}, which is exclusive to ${e.exclusive}`);
    if (e.vehicle && c.window) errs.push(`${s}: grants ${g}, a store car, so it has no end date (owner, 2026-12-21)`);
  }
  const numbered = c.grants.filter((g) => ents.get(g)?.serial === 'server');
  if (numbered.length && c.serial !== true) errs.push(`${s}: grants ${numbered.join(', ')}, numbered by the server, so it must be numbered (serial: true) and limited`);
  if (c.serial === true && !numbered.length) errs.push(`${s}: numbered, but grants nothing that carries a number (serial: 'server' in cosmetics.json)`);
}
for (const id of ents.keys()) if (!used.has(id)) errs.push(`entitlement ${id} is granted by no sku`);

// the OC Hypercar Founder Edition stays apart from the other founder offers (the Founder Pack and its successor, the
// Founders package): no shared grant, and no name of one inside a name of the other
// One pair the owner named himself (his Founder Pack mockup, 2026-11-17, sent again 2026-11-30): the Founders
// Collection's pearl white is "Glacier", and the Founder Edition's own silver was already "Glacier Silver". They are
// different paints (a pearl white for every car; a silver for the hypercar alone), and the package's card says it
// does not include the OC Hypercar Founder Edition. No other pair is let through.
const NAMES_APART = [['Glacier Silver', 'Glacier']];
const hyperSku = catalog.find((c) => c.sku === HYPER);
for (const other of catalog.filter((c) => FOUNDER_SKUS_ALL.has(c.sku) && c.sku !== HYPER)) {
  if (!hyperSku) break;
  const [a, b] = [hyperSku, other].map((o) => [...o.grants, ...(o.founder_grants ?? [])].map((g) => ents.get(g)).filter(Boolean));
  for (const x of a) for (const y of b) {
    if (x.id === y.id) errs.push(`${HYPER} and ${other.sku} share ${x.id}`);
    const nx = x.name.toLowerCase(), ny = y.name.toLowerCase();
    if ((nx.includes(ny) || ny.includes(nx)) && !NAMES_APART.some(([p, q]) => (p === x.name && q === y.name) || (p === y.name && q === x.name))) errs.push(`${HYPER} and ${other.sku}: names blur: "${x.name}" and "${y.name}"`);
  }
}
// the 333 Founder Editions and the regular car beside them (owner, 2026-12-21)
const regular = catalog.find((c) => c.sku === HYPER_REGULAR);
if (!hyperSku || !regular) errs.push(`the store sells the OC Hypercar as ${HYPER} and ${HYPER_REGULAR}: ${!hyperSku ? HYPER : HYPER_REGULAR} is missing`);
else {
  const made = read('src/game/founder.ts').match(/export const FOUNDER_LIMIT = (\d+);/)?.[1];
  if (Number(made) !== hyperSku.limit) errs.push(`src/game/founder.ts FOUNDER_LIMIT is ${made ?? 'missing'}, the catalog's limit ${hyperSku.limit}: the plaque would print the wrong run`);
  if (regular.grants.join() !== 'car-oc-hyper') errs.push(`${HYPER_REGULAR}: grants the car alone (car-oc-hyper), not ${regular.grants.join(', ')}`);
  if (!hyperSku.grants.includes('car-oc-hyper') || !hyperSku.grants.includes('plaque-founder-edition')) errs.push(`${HYPER}: grants the car and the numbered plaque`);
  if (!(regular.price_cents < hyperSku.price_cents)) errs.push(`${HYPER_REGULAR} must cost less than ${HYPER}`);
  for (const k of ['serial', 'limit', 'window', 'looks']) if (k in regular) errs.push(`${HYPER_REGULAR}: no ${k}: it is the unlimited one`);
  for (const c of [hyperSku, regular]) {
    if (!/free by driving: 400 active miles and a 4:00 Heat 5 chase, with no deadline/.test(c.description)) errs.push(`${c.sku}: the description names the free route (400 active miles and a 4:00 Heat 5 chase, no deadline)`);
    const words = [c.name, c.line, c.description, ...(c.looks ?? []).map((l) => l.text)].join(' ');
    const push = words.match(/\bhurry|\blast chance|\bdon't miss|\bselling fast|\bact now|\bwhile (it|they|supplies) lasts?|\bonly \d+ left|\blimited time|\bends soon/i);
    if (push) errs.push(`${c.sku}: "${push[0]}" hurries the player (no pressure: the brief)`);
    if (/20\d\d|\buntil [A-Z][a-z]+ \d/.test(words)) errs.push(`${c.sku}: a date in the card's words; neither has an end date`);
  }
}
// the Ultra graphics mode (owner, 2026-12-21): one add-on sells it by itself, the Founder Edition includes it, nothing else
// does; its words say what it is (looks only, Retro Low stays free), and its price is written in catalog.json alone
const ultra = catalog.find((c) => c.sku === 'ultra-graphics'), withUltra = catalog.filter((c) => [...c.grants, ...(c.founder_grants ?? [])].includes('graphics-ultra')).map((c) => c.sku).sort();
if (withUltra.join() !== [HYPER, 'ultra-graphics'].sort().join()) errs.push(`graphics-ultra comes with the ultra-graphics add-on and ${HYPER}, and nothing else, not ${withUltra.join(', ')}`);
if (ultra) {
  if (ultra.grants.join() !== 'graphics-ultra' || ultra.mode !== 'payment') errs.push('ultra-graphics: a one-time payment that grants graphics-ultra alone');
  if (!/Looks only/.test(ultra.description) || !/Retro Low, which stays free/.test(ultra.description)) errs.push('ultra-graphics: the description says it is looks only and that Retro Low stays free');
  if (hyperSku && !/Ultra graphics are included/.test(hyperSku.description)) errs.push(`${HYPER}: the description says Ultra graphics are included`);
}
// a car the store grants exists in the game before it is sold (CLAUDE.md: nothing is sold before it exists)
const carsTs = read('src/game/cars.ts');
for (const c of catalog) for (const g of c.grants) {
  const e = ents.get(g);
  if (!e?.vehicle) continue;
  if (e.type !== 'car') errs.push(`${e.id}: a vehicle grant must be type car`);
  if (e.outside_slots !== true || e.sell_back !== false) errs.push(`${e.id}: a store car sits outside the slot count (outside_slots: true) and is never sold back (sell_back: false)`);
  if (c.available && !new RegExp(`id: '${e.vehicle}'`).test(carsTs)) errs.push(`${c.sku}: available, but ${e.vehicle} is not in src/game/cars.ts`);
}

// Wheel styles. The store's styles (cosmetics.json wheel_styles) must each exist in the code's WheelStyle type. The
// code may hold more: a style built for one car alone, like the OC Hypercar's 'multi', is that car's factory wheel and
// is not a store cosmetic, so it is valid without being listed, as long as some car in car-shape.ts wears it; a style
// no car wears and the store doesn't list is drift (a new style forgotten in cosmetics.json, or a dead one in the code).
// No paid wheel setup may use a car-only style.
const firstOf = (...ps) => ps.find((p) => existsSync(join(root, p))) ?? null;
const wheelTs = firstOf('src/preview/car-wheel.ts', 'src/game/vehicle/car-wheel.ts');
const shapeTs = firstOf('src/preview/car-shape.ts', 'src/game/vehicle/car-shape.ts');
const m = wheelTs ? read(wheelTs).match(/export type WheelStyle = ([^;]+);/) : null;
if (!m) errs.push(`no WheelStyle type found (car-wheel.ts in src/preview/ or src/game/vehicle/)`);
const codeStyles = new Set(m ? [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]) : []);
// the styles cars wear from the factory: each car's `wheel: 'x'` in car-shape.ts, followed by a comma, a brace or the
// line's end (the type's own line, `wheel: 'twin5' | 'five' | ...;`, is followed by `|` or `;` and doesn't count)
const factoryStyles = new Set(shapeTs ? [...read(shapeTs).matchAll(/\bwheel:\s*'(\w+)'\s*(?=[,}\r\n])/g)].map((x) => x[1]) : []);
// the free rims the garage's Wheels tab offers (cars.ts WHEELS: `style: 'x'`), free to every player, so never sold
const wheelsBlock = carsTs.match(/export const WHEELS[^=]*=\s*\{([\s\S]*?)\n\};/);
const garageStyles = new Set(wheelsBlock ? [...wheelsBlock[1].matchAll(/\bstyle:\s*'(\w+)'/g)].map((x) => x[1]) : []);
const styles = new Set(Object.keys(cosmetics.wheel_styles).filter((k) => k !== 'note'));
const carOnly = new Set([...codeStyles].filter((st) => !styles.has(st)));
for (const st of styles) if (!codeStyles.has(st)) errs.push(`wheel style ${st} is in cosmetics.json but not in the WheelStyle type in ${wheelTs ?? 'car-wheel.ts'}`);
// (a prize car's own body draws its own wheels: the OC Vespera's in src/ultra/vespera.ts, `style: 'turbine'`; not for sale)
for (const f of ['src/ultra/vespera.ts']) { const t = firstOf(f); if (t) for (const m of read(t).matchAll(/addWheel\([^\n]*?style: '([a-z]+)'/g)) factoryStyles.add(m[1]); }
for (const st of carOnly) if (!factoryStyles.has(st) && !garageStyles.has(st)) errs.push(`wheel style ${st} is in ${wheelTs}, but the store doesn't list it (cosmetics.json wheel_styles), no car in ${shapeTs ?? 'car-shape.ts'} wears it and the garage's Wheels tab (cars.ts WHEELS) doesn't offer it`);
for (const e of ents.values()) {
  if (e.type === 'wheels') {
    if (carOnly.has(e.style)) errs.push(`${e.id}: ${e.style} is a car's own wheel or a free garage rim, not a store style in cosmetics.json wheel_styles`);
    else if (!styles.has(e.style)) errs.push(`${e.id}: unknown style ${e.style}`);
    const f = cosmetics.factory_wheels[e.car];
    if (!f) errs.push(`${e.id}: unknown car ${e.car}`);
    else if (f.style === e.style) errs.push(`${e.id}: repeats the ${e.car} factory style`);
  }
  if (e.type === 'paint' && !(e.finish in cosmetics.paint_finishes)) errs.push(`${e.id}: unknown finish ${e.finish}`);
  for (const hex of JSON.stringify(e).match(/#[0-9A-Za-z]+/g) ?? []) if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) errs.push(`${e.id}: bad hex ${hex}`);
}

const BANNED = ['ferrari', 'porsche', 'lamborghini', 'mclaren', 'bmw', 'mercedes', 'rolex', 'omega', 'hot wheels',
  'golden road', 'crush', 'brembo', 'bbs', 'recaro', 'nike', 'supreme'];
const text = (JSON.stringify(catalog) + JSON.stringify(cosmetics)).toLowerCase();
for (const b of BANNED) if (text.includes(b)) errs.push(`real brand word: ${b}`);

// the server's copy keeps `listed`, so the server refuses what the store doesn't show
const serverStore = read('server/supabase/functions/_shared/store.ts');
if (!/listed === false/.test(serverStore)) errs.push('server/supabase/functions/_shared/store.ts: sellable() must refuse an unlisted sku (listed === false)');

const avail = catalog.filter((c) => c.available).length;
if (errs.length) { console.log(`catalog: ${errs.length} problem(s)`); for (const e of errs) console.log('  ' + e); process.exit(1); }
const shown = catalog.filter((c) => c.listed !== false);
console.log(`catalog ok: ${catalog.length} skus (${avail} available; ${shown.length} listed in the store: ${shown.map((c) => c.sku + (c.available ? '' : ' (coming soon)')).join(', ')}), ${ents.size} entitlements; wheel styles: ${styles.size} in the store${carOnly.size ? `, car-only ${[...carOnly].join(', ')}` : ''}`);
