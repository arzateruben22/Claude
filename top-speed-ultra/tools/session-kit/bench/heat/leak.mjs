// find what a run leaves behind in the reused game: the state right after startRun, fresh against after another run
const root = process.cwd();
const S = await import(root + '/tests/max-heat-sim.mjs'), B = await import(root + '/tests/max-heat-bots.mjs');
const M = await S.load(), g = await S.makeGame(M);
const flat = (o, pre, out, seen, depth) => {
  if (o === null || typeof o !== 'object' || seen.has(o) || depth > 4) return;
  seen.add(o);
  for (const k of Object.keys(o)) {
    const v = o[k], t = typeof v;
    if (t === 'number' || t === 'boolean' || t === 'string') out[pre + k] = v;
    else if (t === 'object' && v && !(v instanceof Map) && !(v instanceof Set) && !ArrayBuffer.isView(v) && k !== 'net' && k !== 'path' && k !== 'paths' && k !== 'mains' && k !== 'classes' && k !== 'group' && k !== 'meshes' && k !== 'bars' && k !== 'uploads' && k !== 'district' && k !== 'carDef') flat(v, pre + k + '.', out, seen, depth + 1);
    else if (ArrayBuffer.isView(v) && v.length < 200) out[pre + k] = Array.from(v).join(',');
  }
};
const snap = () => { const out = {}; const seen = new Set(); for (const k of ['phys', 'chase', 'pur', 'traffic', 'pickups', 'hyper', 'fx', 'bests', 'input', 'highlights']) flat(g[k], k + '.', out, seen, 0); for (const k of Object.keys(g)) if (['number', 'boolean', 'string'].includes(typeof g[k])) out['g.' + k] = g[k]; return out; };
const seed = Number(process.argv[2] ?? 14);
S.startRun(M, g, { seed }); const a = snap();
// play another run to its end
S.startRun(M, g, { seed: seed - 1 }); const bot = new B.Bot(M, g, 'strong', seed - 1); for (let n = 0; n < 420 * 120 && !g.over; n++) { bot.steer(g.input.c); S.step(g); }
S.startRun(M, g, { seed }); const b = snap();
const grp = {}; let n = 0; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k] && !(Number.isNaN(a[k]) && Number.isNaN(b[k]))) { n++; const q = k.split(".").slice(0, 2).join("."); (grp[q] ??= []).push(k); }
console.log(n, 'differences of', Object.keys(a).length);
for (const [q, ks] of Object.entries(grp)) console.log(q, ks.length, ks.slice(0, 6).map((k) => `${k.split('.').slice(2).join('.')}: ${a[k]} -> ${b[k]}`).join(' | ').slice(0, 400));
