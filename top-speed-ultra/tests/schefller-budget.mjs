// node tests/schefller-budget.mjs
// The Schefller, phase 1 "Outside": the shared plan (src/onfoot/schefller/plan.ts) checked in Node, no browser.
// It counts the faces the plan hands to both scenes against the build plan's shell budget (section 10 of
// owner-refs/briefs/schefller-interior-rooftop-2026-12-21.md: the shell may add 4k triangles on Low and 25k on HD),
// and checks the plan's own truths: where the lobby front, the stair bay and the sign box are, that no wall of the
// shell faces into the building, that the R sign is 41 m tall on two plinths whose colliders are what is drawn, and
// that the ballpark and the sign stand where nothing else is. The draw calls and the whole page's budgets are
// measured in the browser by tests/onfoot.mjs; the drive's tile bytes by tests/anaheim-budget.mjs.
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const bundle = await build({ entryPoints: [path.join(ROOT, 'src/onfoot/schefller/plan.ts')], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const P = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };

/** a sink that keeps every triangle */
function collect() {
  const tris = [], kinds = {};
  const add = (kind, hex, v) => { tris.push({ kind, hex, v }); kinds[kind] = (kinds[kind] ?? 0) + 1; };
  return { tris, kinds, quad: (kind, hex, v) => { add(kind, hex, v.slice(0, 9)); add(kind, hex, [v[0], v[1], v[2], v[6], v[7], v[8], v[9], v[10], v[11]]); }, tri: add };
}
const run = (fn, ...a) => { const c = collect(); fn(c, ...a); return c; };
const normal = (v) => {
  const ux = v[3] - v[0], uy = v[4] - v[1], uz = v[5] - v[2], wx = v[6] - v[0], wy = v[7] - v[1], wz = v[8] - v[2];
  const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], l = Math.hypot(...n);
  return { n: l ? n.map((k) => k / l) : n, area: l / 2 };
};
const box = (tris) => {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const t of tris) for (let i = 0; i < 9; i += 3) { b.x0 = Math.min(b.x0, t.v[i]); b.x1 = Math.max(b.x1, t.v[i]); b.y0 = Math.min(b.y0, t.v[i + 1]); b.y1 = Math.max(b.y1, t.v[i + 1]); b.z0 = Math.min(b.z0, t.v[i + 2]); b.z1 = Math.max(b.z1, t.v[i + 2]); }
  return b;
};
const r1 = (n) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------------------------------------- the shell's budget
const S = P.SCHEFLLER, shell = [0, 1, 2].map((l) => run(P.shell, l));
const low = shell[0].tris.length, hd = low + shell[1].tris.length, ultra = hd + shell[2].tris.length;
check('shell: Low adds at most 4,000 triangles', low <= 4000, `${low}`);
check('shell: HD adds at most 25,000 triangles', hd <= 25000, `${hd} (Ultra ${ultra})`);
check('shell: no face is a sliver of nothing', shell.every((c) => c.tris.every((t) => normal(t.v).area > 1e-6)), `${shell.map((c) => c.tris.filter((t) => normal(t.v).area <= 1e-6).length).join(', ')} empty faces by layer`);

// ---------------------------------------------------------------------------------------------- the plan's truths
const F = S.floors;
check('plan: five storeys, the roof deck above them', F.length === 5 && F.every((y, i) => i === 0 || y > F[i - 1]) && S.deck > F[4], `floors ${F.join(', ')}, deck ${S.deck}`);
check('plan: the grey stair bay is at x -6..2 on the Orangewood front', S.stair.x0 === -6 && S.stair.x1 === 2, `${S.stair.x0}..${S.stair.x1}`);
check('plan: the lobby front is x -34..-6, under the sign box', S.lobby.x0 === -34 && S.lobby.x1 === -6 && S.signBox.x0 <= S.lobby.x0 && S.signBox.x1 >= S.lobby.x1 && S.signBox.y0 === F[1], `lobby ${S.lobby.x0}..${S.lobby.x1}, box ${S.signBox.x0}..${S.signBox.x1} from y ${S.signBox.y0}`);
check('plan: the doors are in the lobby front', S.doors.x0 > S.lobby.x0 && S.doors.x1 < S.lobby.x1, `${S.doors.x0}..${S.doors.x1}`);
{
  // nothing of the shell leaves the block but the sign box (1.2 m over the pavement) and the piers
  const b = box(shell.flatMap((c) => c.tris));
  const ok = b.x0 >= S.x0 - 0.6 && b.x1 <= S.x1 + 0.6 && b.z0 >= S.z0 - 0.6 && b.z1 <= S.z1 + Math.max(S.signBox.out, S.blade.out) + 0.25 &&   // (the corner sign stands furthest out, over the forecourt)
     b.y0 >= 0 && b.y1 <= S.blade.y1 + 0.17;   // (the corner sign rises past the parapet; the check below keeps everything else under the core's top)
  check('shell: it stands on its block', ok, `x ${r1(b.x0)}..${r1(b.x1)}, z ${r1(b.z0)}..${r1(b.z1)}, y ${r1(b.y0)}..${r1(b.y1)}`);
  // the corner sign: only it stands further out than the sign box, its lowest part over any head, letters on both faces
  { const B = S.blade, bx0 = S.x0 + B.a - B.thick / 2 - 0.3, bx1 = S.x0 + B.a + B.thick / 2 + 0.3, proud = shell[0].tris.filter((t) => [2, 5, 8].some((k) => t.v[k] > S.z1 + S.signBox.out + 0.2));
    const tall = shell[0].tris.filter((t) => [1, 4, 7].some((k) => t.v[k] > S.tops.core + 0.01)).every((t) => [0, 3, 6].every((k) => t.v[k] >= bx0 && t.v[k] <= bx1 && t.v[k + 2] >= S.z1 - 0.01));
    const inX = tall && proud.every((t) => [0, 3, 6].every((k) => t.v[k] >= bx0 && t.v[k] <= bx1)), low = Math.min(...proud.flatMap((t) => [t.v[1], t.v[4], t.v[7]]));
    const strokes = shell[0].tris.filter((t) => t.kind === 'mark' && [0, 3, 6].every((k) => t.v[k] >= bx0 && t.v[k] <= bx1) && t.v[2] > S.z1 + 0.05).length / 2;
    check('corner sign: nothing else stands out past the sign box, 4.8 m clear beneath, SCHEFLLER on both faces', proud.length > 0 && inX && low >= 4.8 && strokes === 86, `${proud.length} faces, lowest ${r1(low)} m, ${strokes} strokes`); }
}
{
  // every wall below the deck faces out of the building (or along its own front), never into it
  const out = (x, z) => { const d = [[x - S.x0, -1, 0], [S.x1 - x, 1, 0], [z - S.z0, 0, -1], [S.z1 - z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; return [d[1], d[2]]; };
  let bad = 0, seen = 0;
  for (const c of shell) for (const t of c.tris) {
    const { n } = normal(t.v);
    if (Math.abs(n[1]) > 0.5 || Math.min(t.v[1], t.v[4], t.v[7]) >= S.deck - 0.01) continue;
    const cx = (t.v[0] + t.v[3] + t.v[6]) / 3, cz = (t.v[2] + t.v[5] + t.v[8]) / 3, o = out(cx, cz);
    seen++;
    if (n[0] * o[0] + n[2] * o[1] < -0.05) bad++;
  }
  check('shell: no wall faces into the building', bad === 0, `${bad} of ${seen} upright faces`);
}
{
  // the tube letters: THE (9 strokes) over SCHEFLLER (43), each stroke one face a layer
  const strokes = shell[0].tris.filter((t) => t.kind === 'neon').length / 2;
  check('sign box: THE SCHEFLLER in tube letters', strokes === 52 && shell[1].tris.filter((t) => t.kind === 'neon').length / 2 === 52, `${strokes} strokes, lit cores on HD`);
  const tubes = box(shell[0].tris.filter((t) => t.kind === 'neon'));
  check('sign box: the letters are on its front', tubes.x0 > S.signBox.x0 && tubes.x1 < S.signBox.x1 && tubes.y0 > S.signBox.y0 && tubes.y1 < S.signBox.y1 && tubes.z0 > S.z1 + S.signBox.out, `x ${r1(tubes.x0)}..${r1(tubes.x1)}, y ${r1(tubes.y0)}..${r1(tubes.y1)}`);
}

// ---------------------------------------------------------------------------------------------- the big R sign
const R = P.R_SIGN, sign = [0, 1, 2].map((l) => run(P.rSign, l));
{
  const b = box(sign[0].tris);
  check('R sign: 41 m to its top, well above the palms', R.height === 41 && Math.abs(b.y1 - R.height) < .01 && b.y0 === 0, `top ${r1(b.y1)} m (the street's palms are 9 to 13 m)`);
  check('R sign: lit by a tube round the letter', sign[0].kinds.neon > 40 && sign[0].kinds.glow > 100, `${sign[0].kinds.neon / 2} tube faces, ${sign[0].kinds.glow / 2} lit letter faces`);
  // Opposite directed edges must cancel, including where the tapered leg and counter join.
  const edges = new Map();
  let deepest = 0;
  for (const {kind,v} of sign[0].tris) {
    if (!['glow','wall'].includes(kind) || Math.min(v[1],v[4],v[7]) < R.plinth - .001) continue;
    const depth = (i) => (v[i]-R.x)*Math.sin(R.bearing*Math.PI/180)-(v[i+2]-R.z)*Math.cos(R.bearing*Math.PI/180);
    // Only the two horizontal shoe lids extend aft of the foot at the base.
    // Above the foot, include every triangle of the deeper, raked navy back.
    if ([0,3,6].some(i => Math.abs(v[i+1]-R.plinth)<.001 && depth(i)<-R.depth/2-.001)) continue;
    if ([0,3,6].some(i => depth(i) > R.depth/2 + .55)) continue; // separately mounted silver slashes
    for (const i of [0,3,6]) {
      deepest = Math.max(deepest, -depth(i));
      const a = v.slice(i,i+3).join(','), j = (i+3)%9, b = v.slice(j,j+3).join(',');
      const key = [a,b].sort().join('|'), edge = edges.get(key) ?? {count:0, balance:0};
      edge.count++; edge.balance += a < b ? 1 : -1; edges.set(key,edge);
    }
  }
  const open = [...edges.values()].filter(e => e.count !== 2 || e.balance);
  check('R sign: closed enamel and navy return', edges.size === 315 && Math.abs(deepest - 4.3) < .001 && !open.length, `${open.length} open or reversed edges of ${edges.size}`);
  // its two plinths: the colliders cover the steel that is drawn, with a hand's width to spare at most
  const plinths = P.rSignPlinths(), steel = sign.flatMap(l => l.tris).filter((t) => (t.kind === 'wall' || t.kind === 'wash') && Math.max(t.v[1], t.v[4], t.v[7]) <= R.plinth + 0.01);
  let outside = 0;
  for (const t of steel) for (let i = 0; i < 9; i += 3) {
    const d = Math.min(...plinths.map((p) => { const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = t.v[i] - p.x, dz = t.v[i + 2] - p.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.max(Math.abs(lx) - p.w / 2, Math.abs(lz) - p.d / 2); }));
    if (d > 0.01) outside++;
  }
  check('R sign: two plinths, and the colliders are what is drawn', plinths.length === 2 && steel.length >= 20 && outside === 0, `${steel.length} plinth faces, ${outside} corners outside the colliders`);
  check('R sign: clear of the building and of the ballpark', !P.onBlock(R.x, R.z) && !P.onBallpark(R.x, R.z) && Math.abs(b.x0 - 46.036) < .01 && b.x0 - S.x1 > 32 && sign.flatMap(l => l.tris).every(({v}) => [0,3,6].every(i => !P.onBlock(v[i],v[i+2]) && !P.onBallpark(v[i],v[i+2]))), `at ${R.x}, ${R.z}`);
}

// ---------------------------------------------------------------------------------------------- the ballpark
const B = P.BALLPARK, park = [0, 1, 2].map((l) => run(P.ballpark, l)), seen = [0, 1, 2].map((l) => run(P.ballpark, l, P.WALK_BAYS[0], P.WALK_BAYS[1]));
{
  const all = park.flatMap((c) => c.tris);
  const off = all.filter((t) => !P.onBallpark((t.v[0] + t.v[3] + t.v[6]) / 3, (t.v[2] + t.v[5] + t.v[8]) / 3)).length;
  check('ballpark: every face is on its own grounds', off === 0, `${off} of ${all.length} faces off the grounds`);
  check('ballpark: the gate is among the bays the walking page draws', B.gateBay >= P.WALK_BAYS[0] && B.gateBay < P.WALK_BAYS[1], `bay ${B.gateBay} in ${P.WALK_BAYS.join('..')}`);
  const b = box(park[0].tris);
  check('ballpark: four light towers above the roof', r1(b.y1) > B.roof + 15 && park[0].tris.filter((t) => t.kind === 'lit' && t.v[1] > B.roof).length === 8, `towers to ${r1(b.y1)} m, roof ${B.roof} m`);
}
// The far backdrop's own allowance (the plan gives the shell's only): the sign and the bays the walking page can see.
const far = [0, 1].map((l) => sign[l].tris.length + seen[l].tris.length);
check('backdrop: the sign and the ballpark add at most 1,600 triangles on Low', far[0] <= 1600, `${far[0]} (sign ${sign[0].tris.length}, ballpark ${seen[0].tris.length})`);
check('backdrop: at most 4,000 on HD', far[0] + far[1] <= 4000, `${far[0] + far[1]}`);
console.log(`\nfaces by layer  shell ${shell.map((c) => c.tris.length).join(' + ')}  sign ${sign.map((c) => c.tris.length).join(' + ')}  ballpark (all bays) ${park.map((c) => c.tris.length).join(' + ')}  ballpark (walking page) ${seen.map((c) => c.tris.length).join(' + ')}`);
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
