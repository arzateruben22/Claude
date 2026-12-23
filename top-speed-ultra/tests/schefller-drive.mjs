// The Schefller, the big R and the ballpark in the drive's street tiles, with no GPU (phase 1, "Outside").
//   node tests/schefller-drive.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
const result = await build({
  stdin: { contents: `export {District} from './src/game/anaheim/District'; export {Batch} from './src/game/anaheim/StreetMesh';
  export {schefller} from './src/game/anaheim/Schefller'; export {bigR} from './src/game/anaheim/RSign'; export {ballpark} from './src/game/anaheim/Ballpark';
  export {SCHEFLLER, R_SIGN, BALLPARK} from './src/onfoot/schefller/plan'; export {ORIGIN} from './src/onfoot/lot57/coords';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const { District, Batch, schefller, bigR, ballpark, SCHEFLLER, R_SIGN, BALLPARK, ORIGIN } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
let failed = 0;
const check = (name, fn) => { try { console.log('PASS ', name, ' ', fn() ?? ''); } catch (e) { failed++; console.log('FAIL ', name, ' ', e.message); } };
const stat = (mesh) => {
  const g = mesh.geometry, a = g.attributes, p = a.position;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = -Infinity, bytes = g.index.array.byteLength;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); assert(Number.isFinite(x + y + z), 'a vertex is not a number'); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y1 = Math.max(y1, y); }
  for (const v of Object.values(a)) bytes += v.array.byteLength;
  let tubes = 0, lit = 0, glass = 0;
  for (let i = 0; i < p.count; i++) { if (a.paving.getX(i) === 1) tubes++; if (a.paving.getX(i) === 7) glass++; if (a.streetLamp.getX(i) > 0.7) lit++; }
  return { tris: g.index.count / 3, far: g.userData.farCount / 3, trim: g.userData.trimCount / 3, bytes, x0, x1, z0, z1, y1, tubes: tubes / 4, glass: glass / 4, lit: lit / 4 };
};
const r = (n) => Math.round(n * 10) / 10;

// each piece alone, in a batch of its own
const one = (fn) => { const b = new Batch(); fn(b); const m = b.mesh(); const s = stat(m); m.geometry.dispose(); return s; };
const S = one(schefller), R = one(bigR), P = one(ballpark);
check('drive: the building is the plan\'s, on its block', () => {
  assert(Math.abs(S.x0 - (ORIGIN.x + SCHEFLLER.x0)) < 1 && Math.abs(S.x1 - (ORIGIN.x + SCHEFLLER.x1)) < 1 && Math.abs(S.z0 - (ORIGIN.z + SCHEFLLER.z0)) < 1 && S.z1 < ORIGIN.z + SCHEFLLER.z1 + SCHEFLLER.blade.out + 0.3,   /* (the corner sign stands furthest out, over the forecourt) */ `x ${r(S.x0)}..${r(S.x1)}, z ${r(S.z0)}..${r(S.z1)}`);
  assert(Math.abs(S.y1 - SCHEFLLER.blade.y1) < 0.2, 'top ' + S.y1);   // (the corner sign is its highest point)
  return `x ${r(S.x0)}..${r(S.x1)}, z ${r(S.z0)}..${r(S.z1)}, top ${r(S.y1)} m`;
});
check('drive: its shell is in every preset\'s tile and the fine joinery is close-up trim', () => {
  assert(S.far > 1500 && S.far < 4500 && S.trim > 3000, `${S.far} always, ${S.trim} trim`);
  return `${S.far} triangles always, ${S.trim} as close-up trim, ${Math.round(S.bytes / 1024)} KiB`;
});
check('drive: THE SCHEFLLER in neon tubes, glass that takes the sky', () => { assert(S.tubes >= 52 && S.glass > 100, `${S.tubes} tube faces, ${S.glass} panes`); return `${S.tubes} tube faces, ${S.glass} glazed panes`; });
check('drive: the big R spans the plaza at x 46.04..94.11, 41 m to its tip', () => {
  assert(R_SIGN.height === 41 && Math.abs(R.y1 - R_SIGN.height) < .01 && Math.abs(R.x0 - ORIGIN.x - 46.036) < .01 && Math.abs(R.x1 - ORIGIN.x - 94.111) < .01, `top ${R.y1}, x ${R.x0}..${R.x1}`);
  // (was: lit faces. A lit face takes the street's warm light and the red letter turned peach after dark; the
  // letter and its tube are neon faces now, their own colour)
  assert(R.tubes > 100, `${R.tubes} neon faces`);
  return `top ${r(R.y1)} m, ${R.tris} triangles, ${R.tubes} neon faces`;
});
check('drive: the ballpark, all thirty-two bays', () => {
  assert(Math.abs((P.x0 + P.x1) / 2 - (ORIGIN.x + BALLPARK.x)) < 12 && P.x1 - P.x0 > 2 * BALLPARK.rx && P.y1 > BALLPARK.towers - 1, `x ${P.x0}..${P.x1}`);
  return `${P.tris} triangles, ${Math.round(P.bytes / 1024)} KiB, towers to ${r(P.y1)} m`;
});

// in the district: the tile that holds the block, and the stadium's one resident batch
const city = new District();
city.stream(-4875, -8404, 25);
let bytes = 0, bowls = 0, bowl = null, tubes = 0;
for (const m of city.active.values()) {
  const s = stat(m); bytes += s.bytes;
  if (m.geometry.attributes.paving.array.includes(-32768)) { bowls++; bowl = s; }
  tubes += s.tubes;
}
check('drive: the 25 tiles round Orangewood stay under 12 MiB', () => { assert(bytes < 12 * 1024 * 1024, bytes + ' bytes'); return `${bytes} bytes (${r(bytes / 1048576)} MiB)`; });
check('drive: one stadium batch, and it carries the ballpark and the R', () => {
  assert.equal(bowls, 1); assert(bowl.y1 > BALLPARK.towers - 1 && bowl.tris >= P.tris + R.tris, `${bowl.tris} triangles`);
  return `${bowl.tris} triangles, ${Math.round(bowl.bytes / 1024)} KiB`;
});
// (a mapped lot's faces live in the tile of the lot's own anchor: the block spans four tiles and is one tile's mesh)
const holds = [...city.active.values()].map(stat).filter((t) => t.tubes >= 104 && t.glass > 100 && t.y1 >= SCHEFLLER.tops.core - 0.2 && !Number.isNaN(t.x0));   // (glass: the stadium's batch carries the R's neon and no glazing)
check('drive: one tile by Orangewood holds the building, whole', () => {
  assert.equal(holds.length, 1, holds.length + ' tiles');
  const s = holds[0]; assert(s.x0 <= ORIGIN.x + SCHEFLLER.x0 && s.x1 >= ORIGIN.x + SCHEFLLER.x1);
  return `top ${r(s.y1)} m, ${s.tris} triangles, ${Math.round(s.bytes / 1024)} KiB`;
});
city.dispose();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
