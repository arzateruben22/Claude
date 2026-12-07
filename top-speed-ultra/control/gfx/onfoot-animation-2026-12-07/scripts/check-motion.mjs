// The on-foot motion check: foot slide while walking and running, and the sit's contact with the seat, for each of
// the eight characters, measured in the motion studio (the game's own Player, Animator and clip layer).
//   node check-motion.mjs --studio=<built studio dir> --out=<scratch dir> [--who=a,b]
// Fails (exit 1) when, for any character:
//   - a supporting foot travels more than 9 cm a stride at a walk (0.85, 1.25, 1.4 m/s) or 14 cm at the 3 m/s run
//     (the start build: 50, 51, 54 and 39 cm; what is left is the foot's own heel-to-ball roll);
//   - seated, the body's underside is more than 2 cm off the seat's top, above or below;
//   - the body moves more than 3 cm in the frame it is put on the seat, or its hips ever pass 4.5 m/s during a sit
//     and stand (the start build: 60 to 78 cm in one frame, 36 to 47 m/s).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const STUDIO = arg('studio', ''), OUT = arg('out', '');
if (!STUDIO || !OUT) { console.error('usage: node check-motion.mjs --studio=<dir> --out=<dir>'); process.exit(2); }
const WHO = arg('who', 'mateo-reyes,danny-tran,marcus-bell,leila-farahani,jas-cruz,kate-morgan,chad,chadaline').split(',');
const here = path.dirname(fileURLToPath(import.meta.url));
const WALKS = { walk: 9, slowwalk: 9, crowdwalk: 9, jog: 14 }, SITS = ['sitstool', 'sitbench', 'crowdsit', 'crowdbench'];
let fails = 0;
const line = (ok, what, detail) => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}  ${detail}`); };
for (const who of WHO) {
  const out = path.join(OUT, who);
  const r = spawnSync('node', [path.join(here, 'shoot-studio.mjs'), `--studio=${STUDIO}`, `--out=${out}`, `--who=${who}`, '--fps=60', '--noshots=1', `--only=${[...Object.keys(WALKS), ...SITS].join(',')}`], { encoding: 'utf8' });
  if (r.status !== 0) { line(false, `${who}: the studio run`, (r.stderr || r.stdout || '').slice(-300)); continue; }
  const m = JSON.parse(readFileSync(path.join(out, 'metrics.json'), 'utf8'))[60];
  const slides = Object.keys(WALKS).map((k) => [k, m[k]?.steady?.slideCmPerStride, WALKS[k]]);
  line(slides.every(([, v, lim]) => typeof v === 'number' && v <= lim), `${who}: foot slide a stride`, slides.map(([k, v, lim]) => `${k} ${v} cm (<= ${lim})`).join(', '));
  const sits = SITS.map((k) => [k, m[k]?.sit ?? {}, m[k]?.whole ?? {}]);
  line(sits.every(([, s]) => Math.abs(s.seatGapCm ?? 99) <= 2), `${who}: seated on the seat`, sits.map(([k, s]) => `${k} gap ${s.seatGapCm} cm, feet ${s.feetOverFloorCm} cm over the floor`).join('; '));
  line(sits.every(([, s, w]) => (s.hipsJumpAtSitCm ?? 99) <= 3 && (w.peakHipsMps ?? 99) <= 4.5), `${who}: no jump onto or off the seat`, sits.map(([k, s, w]) => `${k} ${s.hipsJumpAtSitCm} cm in the frame, hips' peak ${w.peakHipsMps} m/s, lowered in ${s.settleS} s`).join('; '));
}
console.log(`\n${fails ? fails + ' failed' : 'all passed'} (${WHO.length} characters)`);
process.exit(fails ? 1 : 0);
