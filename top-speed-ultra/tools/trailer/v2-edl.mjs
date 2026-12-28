// Offline edit decisions, at 30 Hz. Each interval is half-open.
// node tools/trailer/v2-edl.mjs validates the whole campaign before camera day.
import { createHash } from 'node:crypto';
import { NIGHT } from './v2-night.mjs';
import { HEAT, checkHeatTrace } from './v2-heat.mjs';
import { FRIDAY } from './v2-friday.mjs';

const shots = new Map();
function check(ok, why) { if (!ok) throw Error(why); }
for (const [unit, takes] of Object.entries({ night: NIGHT, heat: HEAT, friday: FRIDAY })) {
  for (const take of takes) {
    check(take.quality === 'ultra' && take.car === 'rossini-scarlatta', take.id);
    check(!shots.has(take.id), 'Duplicate ' + take.id);
    check(!take.clip && !take.hud, 'Crop or HUD requested on ' + take.id);
    if (take.page) Function('return (' + take.page + ')')();
    if (take.onfoot) Function('return (' + take.onfoot.run + ')')();
    const keys = take.rig?.keys;
    if (keys) check(keys[0].f === 0 && keys.at(-1).f === take.frames - 1, 'Incomplete move ' + take.id);
    // A pickup on one camera must not invalidate the other camera rolls.
    const source = JSON.stringify(take, (_, v) => typeof v === 'function' ? v.toString() : v);
    const key = createHash('sha256').update(source).digest('hex');
    shots.set(take.id, { unit, frames: take.frames, size: take.size, walk: !!take.onfoot, key });
  }
}
const cuts = {};
function film(id, title, seconds, covers, spans) {
  const size = id === 'T1' ? '1920x1080' : '1080x1920';
  const list = [];
  for (const [name, start = 0, stop = shots.get(name)?.frames] of spans) {
    const shot = shots.get(name);
    check(shot ? shot.size === size && stop <= shot.frames : ['card','black'].includes(name), 'Invalid source ' + name);
    check(start >= 0 && start < stop, 'Trim ' + name);
    for (let i = start; i < stop; ++i) list.push([name, i]);
  }
  check(list.length === seconds * 30 && list[covers] && !['black','card'].includes(list[covers][0]), title + ' duration or cover');
  cuts[id] = { title, size, list, covers };
}
for (const portrait of [false, true]) {
  const take = name => ['night-' + name + (portrait ? '-v' : '')];
  film(portrait ? 'T1V' : 'T1', 'After Dark', 32, portrait ? 648 : 66, [
    ...['blade','eye','needle','launch','wheel','crane','dive','valet'].map(take),
    ['black',0,24], ...['power','wings','exit'].map(take), ['card',0,84],
  ]);
}
film('T2', 'Heat 5', 21, 494, [
  ['v2-h1',15,90],['v2-h2'],['v2-h3'],['v2-h4'],['v2-h5'],['card',0,90],['v2-h1',0,15],
]);
// The two photographs hold the frame the shutter fires on (247 and 627). The first takes nine frames from the crowd
// shot after it, so the picture can be read; the TV goal stays on 336. fr-goal's frames 0 and 82 are spares; 77 to 81 lose
// a fan's sleeve in the lens, and fr-fans 42 to 49 her feet still in the air as she leaves the stool.
const held = (name, f, n) => Array.from({ length: n }, () => [name, f, f + 1]);
film('T3', 'Friday Night in OC', 24, 319, [['fr-door'], ['fr-fans',0,42], ['fr-fans',50,120], ...held('fr-print',1,17),
  ['fr-goal',5,77], ['fr-goal',83,182], ['fr-siren'], ['fr-wing'], ['fr-run'],
  ['fr-photo',0,72], ...held('fr-photo',72,18), ['card',0,75]]);

const hooks = {
  A: cuts.T2.list.slice(0,30), B: cuts.T2.list.slice(120,150), C: cuts.T2.list.slice(270,300),
};
check(hooks.B[0].join() === 'v2-h2,45' && hooks.C[0].join() === 'v2-h4,0', 'Alternative hooks');
for (const id of ['T1','T1V']) {
  check(cuts[id].list[623][0].includes('valet') && cuts[id].list[648][0].includes('power'), 'Light cue');
}
check(cuts.T3.list[336].join() === 'fr-goal,83', 'Goal must land with the cheer');
check(cuts.T3.list[247].join() === 'fr-print,1' && cuts.T3.list[627].join() === 'fr-photo,72', 'Shutter frames');
check(cuts.T2.list.at(-1).join() === 'v2-h1,14' && cuts.T2.list[0].join() === 'v2-h1,15', 'Loop seam');
for (const take of HEAT) {
  const trace = [0,1,2].map(f => ({ f, heat: take.t2.heat, film: {
    hero: [f,0], units: take.t2.kinds.map((_,i) => [f-i,0]), traffic: [],
  } }));
  checkHeatTrace({ shot: take.id, trace });
  trace[2].film.units[0][0] = 1;
  let caught = false;
  try { checkHeatTrace({ shot: take.id, trace }); } catch { caught = true; }
  check(caught, 'Frozen unit not detected');
}
const pilots = { T1: cuts.T1.list.slice(0,72), T2: hooks.A, T3: cuts.T3.list.slice(0,57) };
if (process.argv.includes('--json')) console.log(JSON.stringify({ shots: Object.fromEntries(shots), cuts, hooks, pilots }));
else console.log('Validated ' + shots.size + ' take definitions, 4 timelines, 3 openings, cue sync and synthetic movement checks.');
