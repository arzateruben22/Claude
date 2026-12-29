// No shader program is made while the player drives. Every drive below is started as the game starts it; once its loading is
// over, each of its usual events happens in front of the camera and every program the page links from then on is named (the
// thing drawn, its material, the event, and what in its key differs from the nearest program there was). One is a failure.
//   node tests/no-new-programs.mjs [dist/top-speed-ultra.html] [--look=ultra,high,retro] [--only=pursuit-day,pursuit-night,pursuit-desk,free,tag,ribbon,test-ride,anaheim,venues,walk,resume,lost,ramp-at-once]
//                                  [--halo] [--night] [--desk] [--json=file] [--times] [--who=luna,chad,marcus-bell,...]
// --who (2026-12-24): the drives again with each of these at the wheel, their hands off it too (a wave, the watch, the knee), and another driver
// picked in Settings with the drive paused. In every drive a person's hands are cut behind the menu, a loading screen or a pause, never on a
// driven frame: one cut there is a failure as a program is.
// --halo (2026-12-28; with --experimental-strip-types): the drives by an owner of the OC Halo, with it on; one it is not on for is a failure. --night: after dark, whatever the drive's own hour.
// The counter sits under three.js, on the page's own linkProgram, so one let go of and made again is seen too.
// Anaheim's own programs are made under the menu's cover while Free Drive is picked, so the drives that go there start once the menu
// is through with them. `ramp-at-once` starts the moment the menu shows and takes a ramp there: they are asked for on the ramp, a few
// a frame. That is all it may make, and a frame that had to wait for one of them is written down.
// `test-ride` needs a private build (npm run build), and marks the page as the owner's, as dist/artifact.html is marked.
// The renderer here is software (SwiftShader). Its frame times (--times) say which frames wait for a program and roughly how
// that compares with the frames beside them; they are no phone's milliseconds, and a phone's driver may do more at a first
// draw (its own pipeline) that no count of programs shows.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), A = process.argv.slice(2);
const flag = (k, d) => A.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const GAME = path.resolve(A.find((a) => !a.startsWith('--')) ?? process.env.GAME_HTML ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const people = flag('who', '').split(','), halo = A.includes('--halo'), fresh = people[0] || halo ? (await import('../src/ultra/rules.ts')).fresh : null;   // (with --who: node --experimental-strip-types)
const looks = flag('look', 'ultra,high,retro').split(','), desk = A.includes('--desk'), times = A.includes('--times');
const DRIVES = ['pursuit-day', 'pursuit-night', 'pursuit-desk', 'free', 'tag', 'ribbon', 'test-ride', 'anaheim', 'venues', 'walk', 'resume', 'lost', 'ramp-at-once'], only = flag('only', DRIVES.join(',')).split(',');
for (const o of only) if (!DRIVES.includes(o)) throw Error(`no drive called ${o}: ${DRIVES.join(', ')}`);

// before the page's own code: every program linked in it, with the shaders it was made of
const counter = () => {
  const P = WebGL2RenderingContext.prototype, L = window.__links = []; window.__waited = 0;
  const link = P.linkProgram;
  const of = new WeakMap(); window.__late = 0; window.__par = !!document.createElement('canvas').getContext('webgl2')?.getExtension('KHR_parallel_shader_compile');
  P.linkProgram = function (p) { const l = { p, gl: this, at: performance.now(), ev: window.__ev ?? 'before', ahead: !!window.__ahead, first: true }; of.set(p, l); L.push(l); return link.call(this, p); };
  // (a program asked for ahead: was the browser through with it when a frame first asked for its uniforms?)
  const ask = P.getProgramParameter;
  P.getProgramParameter = function (p, k) { const l = of.get(p); if (l?.ahead && l.first && k !== 0x91b1) { l.first = false; if (this.getExtension('KHR_parallel_shader_compile') && !ask.call(this, p, 0x91b1)) window.__late++; } return ask.call(this, p, k); };
  for (const k of ['linkProgram', 'compileShader', 'getProgramParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation']) {
    const f = P[k]; P[k] = function (...a) { const t = performance.now(), r = f.apply(this, a); window.__waited += performance.now() - t; return r; };
  }
};

// in the page: the frames, one by one by hand, and the names
const kit = () => {
  const g = window.__game, r = g.renderer, gl = r.getContext(), px = new Uint8Array(4), N = window.NP = { rows: [], came: [], paused: [], clock: performance.now(), seen: 0 };
  const F = ['precision', 'output colour space', 'env map mode', 'env map size', ...'map alphaMap lightMap aoMap bumpMap normalMap displacementMap emissiveMap metalnessMap roughnessMap anisotropyMap clearcoatMap clearcoatNormalMap clearcoatRoughnessMap iridescenceMap iridescenceThicknessMap sheenColorMap sheenRoughnessMap specularMap specularColorMap specularIntensityMap transmissionMap thicknessMap'.split(' '), 'combine', 'fogExp2', 'size attenuation', 'morph targets', 'morph attributes',
    'sun lights', 'point lights', 'spot lights', 'spot light maps', 'hemisphere lights', 'area lights', 'sun shadows', 'point shadows', 'spot shadows', 'spot shadow maps', 'light probes', 'shadow type', 'tone mapping', 'clipping planes', 'clip intersection', 'depth packing', 'instancing/attributes', 'fog/sides/blending', 'renderer colour space'];
  const parts = (key) => { const a = key.split(','), i = a.findIndex((x) => x === 'highp' || x === 'mediump' || x === 'lowp'); return i < 0 ? null : { id: a.slice(0, i).join(), p: a.slice(i, i + F.length), own: a.slice(i + F.length).join() }; };
  N.keys = new Map();                                                // every key there has been (its program may be gone)
  N.note = () => { for (const p of r.info.programs) if (!N.keys.has(p.cacheKey)) N.keys.set(p.cacheKey, p.type ?? ''); };
  // what the key of `p` has that the nearest program of the same shader has not
  N.why = (p) => {
    if (N.keys.has(p.cacheKey)) return 'the very same program was here before and was let go of';
    const me = parts(p.cacheKey); if (!me) return 'its own shader';
    let best = null; for (const k of N.keys.keys()) { const o = parts(k); if (!o || o.id !== me.id || o.own !== me.own) continue; const d = []; for (let i = 0; i < F.length; i++) if (me.p[i] !== o.p[i]) d.push(`${F[i]} ${o.p[i] || '-'} > ${me.p[i] || '-'}`); if (!best || d.length < best.length) best = d; }
    return best ? best.join('; ') : 'a shader not made before';
  };
  N.who = (p) => {
    let out = ''; const seen = (o, m, tag = '') => { if (out || !m) return; const q = r.properties.get(m); if (q.currentProgram !== p && ![...(q.programs?.values?.() ?? [])].includes(p)) return; const at = []; for (let x = o; x && at.length < 4; x = x.parent) if (x.name) at.push(x.name); out = `${at.join(' < ') || o.type} / ${m.name || m.type}${tag}`; };
    g.scene.traverse((o) => { for (const m of [o.material].flat()) seen(o, m); seen(o, o.customDepthMaterial, ' (shadow)'); });
    return out || p.name || p.type || 'a pass of its own';
  };
  // take the programs linked since the last look
  N.take = (ev) => {
    const L = window.__links, out = [];
    for (; N.seen < L.length; N.seen++) {
      const l = L[N.seen]; if (N.own && l.gl !== gl) continue;
      const p = l.gl === gl ? r.info.programs.find((q) => q.program === l.p) : null;
      const src = p ? '' : (() => { try { return (l.gl.getAttachedShaders(l.p) ?? []).map((s) => /SHADER_NAME ([^\n]+)/.exec(l.gl.getShaderSource(s) ?? '')?.[1]).find(Boolean) ?? ''; } catch { return ''; } })();
      out.push({ ev, name: p ? N.who(p) : `${src || 'unnamed'} (made and let go of at once, or another canvas)`, type: p?.type ?? src, screen: p ? parts(p.cacheKey)?.p[1] === 'srgb' : null, why: p ? N.why(p) : '', ahead: l.ahead });
    }
    N.note(); const mine = out.filter((o) => { if (o.ahead && N.allow) N.ahead++; return !(o.ahead && N.allow); }); N.came.push(...mine); return mine;
  };
  // one frame of the game's own loop, `ms` after the last, finished on the GPU
  N.frame = (ev, ms = 33) => {
    window.__ev = ev; const w = window.__waited; N.clock = Math.max(N.clock + ms, performance.now()); g.last = N.clock - ms; g.lastDrawn = N.clock - ms;
    const t = performance.now(); g.frame(N.clock); cancelAnimationFrame(g.raf); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const all = performance.now() - t, n = N.take(ev).length; N.rows.push({ ev, ms: +all.toFixed(1), wait: +(window.__waited - w).toFixed(1), n }); return n;
  };
  // the work on Anaheim's programs marks its own; `N.menu`: the menu until it is through with them, as a player who looks at it
  N.ahead = 0; { const Q = g.programs, step = Q?.step; if (step) Q.step = function (...a) { window.__ahead = true; try { return step.apply(this, a); } finally { window.__ahead = false; } }; }
  { const c = g.car, cut = c.buildHands; N.hands = []; c.buildHands = function (...a) { const t = performance.now(), out = cut.apply(this, a); N.hands.push({ ev: window.__at ?? 'before the drive', ms: Math.round(performance.now() - t), who: g.settings.character || 'no character', driven: !!window.__at && !g.paused }); return out; }; }
  N.menu = async () => { const t = performance.now(); while (g.programs && (g.underDue || g.townDue || g.programs.busy || !g.programs.settled || !g.hourMade) && performance.now() - t < 180000) await new Promise((f) => setTimeout(f, 100)); N.waited = Math.round(performance.now() - t); };
  N.drive = (ev, secs, { cruise = 60, every = 0.5, c = {} } = {}) => { g.paused = false; for (let t = 0; t < secs; t += every) { g.fastForward(every, c, cruise); N.frame(ev); } };
  N.still = (ev, n = 3, ms = 33) => { for (let i = 0; i < n; i++) N.frame(ev, ms); };
  const rng = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  N.ready = async () => { await g.warmIdle(); N.driver = g.settings.character; cancelAnimationFrame(g.raf); g.testHold = true; N.start = { driver: N.driver, programs: r.info.programs.length, links: window.__links.length, warm: g.warmLog }; N.seen = window.__links.length; N.note(); };
  N.begin = async (...a) => { cancelAnimationFrame(g.raf); Math.random = rng(7); const t = performance.now(); await g.start(...a); await N.ready(); N.start.ms = Math.round(performance.now() - t); };
  // Settings, as the player opens it: the drive paused, a change, and back. What is made under the pause is written down
  // (N.paused) and is no program made while driving; the page's own React state takes the change, so give it a turn
  N.settings = async (what) => { const ev = window.__at; g.paused = true; window.__ev = `${ev}: in Settings, paused`; window.__updateSettings(what); await new Promise((f) => setTimeout(f, 60)); await g.warmIdle(); cancelAnimationFrame(g.raf); const n = N.take(window.__ev); N.came.splice(N.came.length - n.length, n.length); N.paused.push(...n); g.paused = false; return n.length; };
};

// the drives: each a list of [event, what happens], run in order in the page
const chase = {
  start: () => window.NP.begin('survival', 'I-405 North', 'medium', { intro: true }),
  steps: {
    'the intro, the first patrol car behind': () => { const g = window.__game, N = window.NP; for (let i = 0; i < 60 && g.intro; i++) N.frame(window.__at, 100);
      // (the drive never ends here; a car that ran into a SWAT wall is put past it, where a run would have ended)
      g.endRun = () => { if (g.walled) { const w = g.wreck.wall; g.unwreck(); g.placeCar(g.path, w.s + 90, 2, 50); } }; },
    'the first seconds': () => window.NP.drive(window.__at, 6, { cruise: 45, every: 0.25 }),
    'the first rear view': () => { const g = window.__game, N = window.NP, n = g.rearDraws; g.traffic.addKind('patrol', g.path, g.phys.s - 25, g.path.laneOf(g.phys.d), g.phys.vx); N.drive(window.__at, 1.5, { every: 0.25 }); N.log = `rear view drawn ${g.rearDraws - n} times`; if (g.rearDraws === n) throw Error('no rear view came up'); },
    'a hundred seconds, heat 1 to 5': () => { const g = window.__game, N = window.NP, seen = new Set(), on = g.chase.on; g.chase.on = (e, i) => { seen.add(e); on(e, i); }; for (let i = 0; i < 200; i++) { g.pur.bust = 0; window.NP.drive(`${window.__at}: heat ${g.pur.heat}`, 0.5, { cruise: 40 + 7 * g.pur.heat }); } g.chase.on = on; N.log = `heat ${g.pur.heat}; ${[...seen].join(', ')}`; if (g.pur.heat < 4) throw Error('the heat never rose: ' + g.pur.heat); },
    'every unit, ahead and behind': () => { const g = window.__game, N = window.NP; for (const k of ['patrol', 'suv', 'truck']) for (const d of [35, -22]) { g.traffic.addKind(k, g.path, g.phys.s + d, 1, g.phys.vx); N.drive(`${window.__at}: ${k}`, 0.5, { every: 0.25 }); } },
    'spikes, and over them': () => { const g = window.__game, N = window.NP, v = g.view(); g.chase.strips.lay(g.path, g.phys.s + 60, 0b11111, true, false, 'wave', v, g.chase.t); N.drive(window.__at, 1, { every: 0.1 }); g.chase.tyres.hit(); g.chase.on('hit', 'wave'); N.drive(window.__at, 4.5); },
    'nitro': () => { const g = window.__game, N = window.NP; g.chase.cans.put(g.view(), 60, g.path.laneOf(g.phys.d), g.chase.t); N.drive(window.__at, 1, { every: 0.2 }); g.chase.burn.fire(); g.chase.on('nitro', ''); N.drive(window.__at, 4); },
    'the helicopter and its light': () => { const g = window.__game, N = window.NP; if (g.pur.heat < 4) g.pur.heat = 4; N.drive(window.__at, 12); N.log = `light ${g.chase.light.state}`; },
    'the jets': () => { const g = window.__game, N = window.NP, n = g.chase.jets.passes; g.pur.heat = 5; for (let i = 0; i < 160 && g.chase.jets.passes === n; i++) { g.pur.bust = 0; N.drive(window.__at, 0.5, { cruise: 74 }); } N.drive(window.__at, 5, { every: 0.25 }); N.log = `${g.chase.jets.passes - n} passes`; if (g.chase.jets.passes === n) throw Error('the jets never came'); },
    'a SWAT wall, past it and into it': () => { const g = window.__game, N = window.NP, W = g.chase.wall, p = g.path, cam = g.view3(), v = 70, end = g.endRun; g.pur.heat = 5; let s = g.phys.s + 600; while (W.fit(p, s, g.net) && s < p.end - 900) s += 25;
      for (const [lane, view] of [[1, 'cockpit'], [0, 'chase']]) { g.setCam(view); g.camBlend = 1; const w = W.put(W.list[0], p, s, 0, 420); w.seen = true; g.placeCar(p, s - 420, lane, v); g.traffic.clear(); g.endRun = () => { g.over = true; };
        for (let i = 0; i < 90 && !g.over && g.phys.s < s + 70; i++) { g.pur.bust = 0; g.phys.placeAt(p, g.phys.s, p.laneCenter(lane), v); N.drive(window.__at, 0.1, { cruise: v, every: 0.1 }); } if (g.over !== (lane === 0)) throw Error(lane ? 'the pass ended the run' : 'the wall was not hit'); }
      for (let i = 0; i < 12; i++) N.drive(window.__at, 0.1, { cruise: 0, every: 0.1 }); N.log = `walled ${g.walled}`; g.endRun = end; g.over = false; g.unwreck(); g.setCam(cam); g.camBlend = 1; g.placeCar(p, s + 200, 1, 50); N.drive(window.__at, 2); },
    'the Autopilot and its gems': () => { const g = window.__game, N = window.NP; g.drops.ring.on = true; g.drops.ring.put(g.path, g.phys.s + 90, g.path.laneOf(g.phys.d), 90); N.drive(window.__at, 1, { every: 0.2 }); if (!g.pilot.on) g.pilotTake(); N.drive(window.__at, 11, { cruise: 0 }); },
    'each pickup, used': () => { const g = window.__game, N = window.NP; for (const id of ['clear', 'focus', 'grip']) { g.holdItem(id); N.drive(`${window.__at}: ${id}`, 0.5); g.useAbility(); N.drive(`${window.__at}: ${id}`, 1.5); } g.endAbility(); },
    'a look back': () => { const g = window.__game, N = window.NP; for (let i = 0; i < 4; i++) { g.paused = true; g.input.c.lookBack = true; N.frame(window.__at); } g.input.c.lookBack = false; g.paused = false; N.still(window.__at, 2); },
    'every View': () => { const g = window.__game, N = window.NP; for (const c of ['hood', 'chase', 'free', 'cinematic', 'cockpit']) { g.setCam(c); g.camBlend = 1; N.drive(`${window.__at}: ${c}`, 1); } },
    'the sky camera in the corner': async () => { const g = window.__game, N = window.NP, tap = async (want) => { for (let i = 0; i < 4 && g.settings.corner !== want; i++) { g.cycleCorner(); await new Promise((f) => setTimeout(f, 80)); } if (g.settings.corner !== want) throw Error('no ' + want + ' corner'); };
      await tap('sky'); for (let i = 0; i < 100 && !(g.mapCanvas?.isConnected && g.mapCanvas.clientWidth > 0 && !g.cornerAway(g.cornerRect())); i++) await new Promise((f) => setTimeout(f, 100)); const n = g.skyCopies;   // (the page has put the corner's canvas up)
      N.still(window.__at, 5, 60); const copies = g.skyCopies - n; let straight = 0; const draw = g.drawSky; g.drawSky = function (...a) { straight++; return draw.apply(this, a); }; g.setSkyFallback(true); N.still(`${window.__at}: drawn straight`, 3, 60); g.setSkyFallback(false); delete g.drawSky; await tap('map');
      N.log = `${copies} copies, ${straight} straight`; if (!copies || !straight) throw Error('the sky camera drew nothing: ' + N.log); },
    'a crash': () => { // (into a patrol car that stands in your lane, then on with the wheel over; only what is hit here counts: until 2026-12-27 a scuff in an earlier event passed for the crash)
      const g = window.__game, N = window.NP, n = g.collisions, p = g.phys; let u = null; g.traffic.clear(); p.placeAt(g.path, p.s, g.path.laneCenter(1), 40); for (let k = 0; k < 6 && !u; k++) { u = g.traffic.addKind('patrol', g.path, p.s + 40 + 6 * k, 1, 0); } if (!u) throw Error('no car to hit'); u.stopT = 9;
      N.drive(window.__at, 1.6, { cruise: 0, every: 0.1, c: { steer: 0, throttle: 1, brake: 0 } }); N.drive(window.__at, 1, { cruise: 0, every: 0.1, c: { steer: 1, throttle: 1, brake: 0 } }); N.log = `${g.collisions - n} collisions`; if (g.collisions <= n) throw Error('no crash'); g.input.clear(); g.resetCar(); N.drive(window.__at, 2); },
    'the end card': () => { const g = window.__game, N = window.NP; delete g.endRun; g.endRun('Busted'); N.still(window.__at, 8, 100); },
  },
};
const skies = (list) => Object.fromEntries(list.map(([t, w]) => [`the sky: ${t}, ${w}`, [async ([t, w]) => { const N = window.NP, n = await N.settings({ time: t, weather: w }); for (let i = 0; i < 24; i++) { window.__game.weatherTick(1); N.drive(window.__at, 0.5, { cruise: 30 }); } const g = window.__game, day = g.env.daylight; N.log = `${n} made in Settings, paused; daylight ${day.toFixed(2)}, wet ${g.env.wet.toFixed(2)}, lamps ${g.car.beams[0].visible ? 'on' : 'off'}`; if (t === 'day' ? day < 0.95 : t === 'night' && day > 0.05) throw Error('the sky never got there: ' + N.log); }, [t, w]]]));
// In Pursuit on a phone or a tablet that corner is the heat box's alone (hud-neon.css): there the sky camera must stay shut and draw nothing. Its first
// use is counted where a player can open it: in Pursuit with a mouse (pursuit-desk), and on a phone in Free Drive and Cops & Robbers
const CORNER = 'the sky camera in the corner', phone = { ...chase, steps: Object.fromEntries(Object.entries(chase.steps).map(([k, f]) => k !== CORNER ? [k, f] : [`${CORNER}, shut for the heat box`, async () => { const g = window.__game, N = window.NP; let drew = 0; const draw = g.drawSky, n = g.skyCopies; g.drawSky = function (...a) { drew++; return draw.apply(this, a); };
  for (let i = 0; i < 4 && g.settings.corner !== 'sky'; i++) { g.cycleCorner(); await new Promise((f) => setTimeout(f, 80)); } if (g.settings.corner !== 'sky') throw Error('no sky corner'); await new Promise((f) => setTimeout(f, 300)); N.still(window.__at, 5, 60);
  const seen = (q) => !!document.querySelector(q)?.checkVisibility(), heat = seen('.hud-heat'), corner = seen('.corner'); drew += g.skyCopies - n; delete g.drawSky; for (let i = 0; i < 4 && g.settings.corner !== 'map'; i++) { g.cycleCorner(); await new Promise((f) => setTimeout(f, 80)); }
  N.log = `heat box ${heat ? 'up' : 'not up'}, corner ${corner ? 'open' : 'shut'}, ${drew} drawn`; if (!heat || corner || drew) throw Error('the corner is not the heat box\'s alone: ' + N.log); }])) };
const DAY = { ...(desk ? chase : phone), time: 'day' }, NIGHT = { ...(desk ? chase : phone), time: 'night' };
const DESK = { ...chase, time: 'night', desk: true, steps: Object.fromEntries(['the first seconds', 'a look back', 'the sky camera in the corner', 'every View'].map((k) => [k, chase.steps[k]])) };
const FREE = {
  time: 'day', start: () => window.NP.begin('free', 'I-405 North', null),
  steps: {
    'pulling away': () => window.NP.drive(window.__at, 10, { cruise: 40 }),
    'every View': chase.steps['every View'], 'a look back': chase.steps['a look back'],
    'the sky camera in the corner': chase.steps['the sky camera in the corner'],
    ...skies([['sunset', 'clear'], ['night', 'clear'], ['night', 'rain'], ['day', 'rain'], ['day', 'fog'], ['sunrise', 'cloudy'], ['day', 'clear']]),
    // (2026-12-28) the game's own clock through a whole day at the wheel, half a real minute of it at a time
    'a whole day of the running clock': async () => { const g = window.__game, N = window.NP; await N.settings({ time: 'live', weather: 'clear' }); for (let i = 0; i < 48; i++) { g.clock.skip(30); g.weatherTick(0.1); g.env.envT = 0; N.drive(window.__at, 0.5, { cruise: 30 }); } N.log = `${g.env.clockText()}`; await N.settings({ time: 'day' }); },
    'an interchange and other freeways': () => { const g = window.__game, N = window.NP; for (const [l, at] of [['I-5 South', 0.3], ['CA-91 East', 0.5], ['CA-73 North', 0.5], ['CA-55 South', 0.6], ['CA-22 East', 0.4], ['I-405 South', 0.5]]) { const m = g.findMain(l); g.placeCar(m, m.len * at, 1, 40); g.traffic.fill(g.view()); for (let i = 0; i < 40; i++) g.stream(8); N.drive(`${window.__at}: ${m.label}`, 6, { cruise: 45, every: 1 }); } },
    'a crash': chase.steps['a crash'],
  },
};
const TAG = {
  time: 'night', start: () => window.NP.begin('free', 'Anaheim: Platinum Triangle', null, { tag: true, explicitStart: true }),
  steps: {
    'the first seconds': () => window.NP.drive(window.__at, 5, { cruise: 12 }),
    'the sky camera in the corner': chase.steps['the sky camera in the corner'],
    'the other car ahead': () => { const g = window.__game, N = window.NP, q = g.tag.bot.unit; g.tag.bot.hold = 1e9; g.placeCar(q.path, q.s - 15, q.path.laneOf(q.d), 8); N.drive(window.__at, 1, { cruise: 0, every: 0.2 }); },
    'a splash': () => { const g = window.__game, N = window.NP, q = g.tag.bot.unit, still = { cruise: 0, every: 1 / 30, c: { throttle: 0, brake: 0 } }; for (let k = 0; k < 9 && !g.tag.paint.bag.on; k++) { g.placeCar(q.path, Math.max(1, q.s - 15), q.path.laneOf(q.d), q.v); g.tag.rules.grace = 0; g.splashTap(); for (let i = 0; i < 40 && !g.tag.paint.bag.on; i++) N.drive(window.__at, 1 / 30, still); } N.log = `bag ${g.tag.paint.bag.on ? 'loose' : 'not loose'}`; if (!g.tag.paint.bag.on) throw Error('no splash landed'); N.drive(window.__at, 0.7, still); },
    'the bag, taken': () => { const g = window.__game, N = window.NP; N.drive(window.__at, 6, { cruise: 0, every: 0.25, c: { throttle: 0.5 } }); },
    'splashed, and the chase': () => { const g = window.__game, N = window.NP; g.tag.bot.hold = 0; for (let i = 0; i < 60 && !g.tag.onMe; i++) N.drive(window.__at, 0.5, { cruise: 0, c: { throttle: 0, brake: 0 } }); N.drive(window.__at, 2, { every: 0.25, cruise: 12 }); },
    'the moments': () => { const g = window.__game, N = window.NP; for (const e of [{ kind: 'shake', by: 0 }, { kind: 'shake', by: 1 }]) { g.tagEvent(e); N.drive(window.__at, 1, { cruise: 12 }); } },
    'the round over': () => { const g = window.__game, N = window.NP; g.tag.manual = 61; g.tag.rules.t = 89.95; N.drive(window.__at, 2, { cruise: 0, c: { brake: 1 } }); },
  },
};
// off I-5 onto Anaheim's streets by a real ramp, at night, never leaving the driver's seat
const ANAHEIM = {
  time: 'night', menu: true, start: () => window.NP.begin('free', 'I-5 North', null),
  steps: {
    'the freeway at night': () => window.NP.drive(window.__at, 5, { cruise: 30 }),
    'down the ramp, the city coming up': () => { const g = window.__game, N = window.NP, p = g.net.paths[124]; g.placeCar(p, Math.max(0, p.end - 420), 0, 14); g.traffic.fill(g.view()); for (let i = 0; i < 40; i++) g.stream(8); N.at = window.__links.length;
      for (let i = 0; i < 160 && !g.inAnaheim; i++) N.drive(window.__at, 0.25, { cruise: 14 }); N.log = `${g.inAnaheim ? 'in town on ' + g.path.label : 'NOT in town'}`; if (!g.inAnaheim) throw Error('never reached the streets'); },
    'the neon streets': () => window.NP.drive(window.__at, 30, { cruise: 12 }),
    'every View': chase.steps['every View'],
    'back up a ramp, onto the freeway': () => { const g = window.__game, N = window.NP; let left = false;
      for (const link of g.city.graph.ramps.filter((o) => o.departure).slice(0, 4)) { g.placeCar(link.path(), 4, 0, 13); for (let i = 0; i < 160 && g.city && g.path.id < 0; i++) N.drive(window.__at, 0.25, { cruise: 14 }); if (!g.city) { left = true; break; } }
      N.log = g.path.label; if (!left) throw Error('never left the streets'); N.drive(window.__at, 12, { cruise: 25 }); },
    'and down again': () => { const g = window.__game, N = window.NP, p = g.net.paths[124]; g.placeCar(p, Math.max(0, p.end - 420), 0, 14); g.traffic.fill(g.view()); for (let i = 0; i < 40; i++) g.stream(8); for (let i = 0; i < 160 && !g.inAnaheim; i++) N.drive(window.__at, 0.25, { cruise: 14 }); if (!g.inAnaheim) throw Error('never reached the streets'); },
    'other streets': () => { const g = window.__game, N = window.NP; for (const [x, z] of [[-7891, -9390], [-5480, -8980], [-6700, -9000]]) { const q = g.city.graph.locate(x, z, Math.PI); g.placeCar(q.path, q.s, q.path.laneOf(q.d), 8); N.drive(window.__at, 6, { cruise: 12, every: 1 }); } },
    ...skies([['night', 'rain'], ['sunset', 'clear'], ['day', 'clear'], ['night', 'clear']]),
  },
};
const lane = () => { const g = window.__game; g.setCam('cockpit'); g.endRun = () => {}; g.placeCar(g.findMain('I-405 North'), 5200, 2, 72); g.apLane = 2; g.traffic.cars.length = g.traffic.cops.length = 0; g.fastForward(1, {}, 72); };
// the Golden Ribbon, from the seat (chosen for the run as its luck would) and the Autopilot; then each from outside
const ride = async (view) => { const g = window.__game, N = window.NP, L = g.loop; g.setCam(view); const from = g.loop.log.length;
  if (!g.loopNow(520)) throw Error('no room for it'); g.apLane = L.log.at(-1)?.lane ?? 2; let rode = false;
  for (let i = 0; i < 400 && (L.live || L.riding || !rode); i++) { N.drive(window.__at, 0.25, { every: 0.25, cruise: 72 }); if (L.riding) rode = true; else if (rode) break; if (!rode && !L.live) break; }
  if (!rode) throw Error('never rode it'); N.drive(`${window.__at}: 10 s after`, 10, { cruise: 60, every: 0.5 }); N.log = `rode it, ${from} before`; };
const RIBBON = {
  time: 'night', start: async () => { const g = window.__game, L = g.loop, begin = L.begin.bind(L); L.begin = (on, seed, still, look) => { begin(on, seed, still, look); if (on && !L.chosen) { L.chosen = true; L.ready(still, look); } }; await window.NP.begin('survival', 'I-405 North', 'medium', { intro: true }); },
  steps: {
    'the first seconds': async () => { const g = window.__game, N = window.NP; for (let i = 0; i < 60 && g.intro; i++) N.frame(window.__at, 100); },
    'the road at Heat 5': [lane, null],
    // (the words are written into the top-left card as a frame is drawn, and wait while the police radio has the line: so it is drawn while they are waited for)
    'the first-time words of each power-up': async () => { const g = window.__game, N = window.NP; let n = 0; for (const id of ['clear', 'focus', 'grip', 'nitro', 'pilot', 'loop']) { window.__notices.clear(); if (!g.ev.power(id)) throw Error(`no words for ${id}`); for (let i = 0; i < 160 && !document.querySelector('.hud-msg[data-kind="power"]'); i++) { N.frame(window.__at, 50); await new Promise((f) => setTimeout(f, 50)); } if (!document.querySelector('.hud-msg[data-kind="power"]')) throw Error(`${id}: never on the screen`); n++; N.drive(window.__at, 1, { cruise: 60, every: 0.25 }); } window.__notices.clear(); N.log = `${n} shown`; },
    // (each ribbon from the same place: how far the steps before it drive is a matter of the clock, and past some places the car misses it)
    'the same road again': [lane, null],
    'the ribbon, first sight to landing': [ride, 'cockpit'],
    'a ride with the Autopilot': () => { const g = window.__game, N = window.NP; g.pilotTake(); let on = 0; for (let i = 0; i < 40; i++) { N.drive(window.__at, 0.5, { cruise: 72, every: 0.5 }); if (g.pilot.on) on++; } N.log = `it had the wheel ${on / 2} s of 20`; if (!on) throw Error('it never drove'); },
    'and again': [lane, null],
    'the ribbon again, from behind': [ride, 'chase'],
  },
};
// the owner's test ride, as its button starts it
const TEST = {
  time: 'night', start: async () => { const g = window.__game, N = window.NP; cancelAnimationFrame(g.raf); document.getElementById('root').dataset.build = 'owner-test'; const t = performance.now(); if (!g.rideLoop()) throw Error("a public build: it has no test ride"); await new Promise((f) => setTimeout(f, 0)); while (g.starting) await new Promise((f) => setTimeout(f, 20)); await N.ready(); N.start.ms = Math.round(performance.now() - t); },
  steps: {
    'the start, to the ribbon and over it': () => { const g = window.__game, N = window.NP, L = g.loop; g.endRun = () => {}; let rode = false; for (let i = 0; i < 400; i++) { if (L.live) g.apLane = L.log.at(-1).lane; N.drive(window.__at, 0.25, { cruise: 70, every: 0.25 }); if (L.riding) rode = true; else if (rode) break; } if (!rode) throw Error('never rode it'); },
    '10 s after': () => window.NP.drive(window.__at, 10, { cruise: 60 }),
  },
};
// into the two lots by their own aisles, parked, and out again. What the walk makes for its own canvas while the car stands parked is
// its own loading; the count is of the drive's
const lot = async ([road, venue]) => { const g = window.__game, N = window.NP, G = g.city.graph, link = G.links.filter((l) => l.label === road).sort((a, b) => b.path().len - a.path().len)[0], to = G.links.find((l) => l !== link && l.to === link.from && l.label !== road), at = `${window.__at}: `;
  if (!link || !to) throw Error(`no way in: ${link ? 'nothing leads to ' : ''}${road}`); const near = to.path(); g.placeCar(near, Math.max(2, near.len - 90), 0, 8); for (let i = 0; i < 30; i++) g.stream(8); N.drive(at + 'the street outside', 6, { cruise: 9, every: 0.25 });
  for (const way of ['cockpit', 'chase']) { g.setCam(way); g.placeCar(link.path(), 1, 0, 4); N.drive(`${at}driving in, ${way}`, Math.min(14, link.path().len / 4), { cruise: 4, every: 0.25 }); }
  g.setCam('cockpit'); g.placeCar(link.path(), Math.min(link.path().len * 0.6, 40), 0, 1); N.drive(at + 'slowing', 1, { cruise: 0, every: 0.25, c: { brake: 1 } }); g.phys.vx = 0;
  const lit = g.city.group.children.filter((o) => o.isMesh && o.visible && o.material.isRawShaderMaterial).length;
  const here = g.localVenue()?.venue.name; if (!g.arriveVenue()) throw Error(`could not park at ${here} (${g.path.label})`);
  const canvas = window.__links.length; N.own = true; for (let i = 0; i < 40; i++) { N.still(at + 'parked', 1, 60); await new Promise((f) => setTimeout(f, 50)); }
  N.take(at + 'parked'); const all = window.__links.slice(canvas); N.log = `${here}, neon meshes ${lit}; the walk's own canvas made ${all.filter((l) => l.gl !== g.renderer.getContext()).length} while parked`; if (!here?.includes(venue)) throw Error('the wrong lot: ' + here);
  N.own = false; };
const VENUES = {
  time: 'night', menu: true, start: () => window.NP.begin('free', 'Anaheim: Platinum Triangle', null, { explicitStart: true }),
  steps: {
    'the first streets': () => window.NP.drive(window.__at, 6, { cruise: 12 }),
    "into Vega & Vinnie's": [lot, ['Claudina Court', 'Vinnie']],
    'back on the streets': () => { const g = window.__game, N = window.NP, q = g.city.graph.locate(-6700, -9000, Math.PI); g.leaveVenue(); g.placeCar(q.path, q.s, q.path.laneOf(q.d), 8); N.drive(window.__at, 6, { cruise: 12, every: 0.5 }); },
    'into Diamond Boulevard': [lot, ['Lot 57', 'Diamond']],
  },
};
// out of the car at Vega & Vinnie's and back in, then on: the walk is another canvas's, and the drive's own programs are all still there
const WALK = { time: 'night', menu: true, start: () => window.NP.begin('free', 'Anaheim: Harbor Blvd', null, { explicitStart: true }), steps: {
  'the first streets': () => window.NP.drive(window.__at, 6, { cruise: 12 }),
  'out of the car and back in': async () => { const g = window.__game, N = window.NP, on = (o) => { g.testHold = !o; if (o) g.raf = requestAnimationFrame(g.frame); else cancelAnimationFrame(g.raf); }, till = async (f, what) => { for (let i = 0; i < 900 && !f(); i++) await new Promise((r) => setTimeout(r, 200)); if (!f()) throw Error('never ' + what); };
    if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); const link = g.city.graph.links.filter((l) => l.label === 'Claudina Court').sort((a, b) => b.path().len - a.path().len)[0]; g.placeCar(link.path(), Math.min(link.path().len * 0.6, 40), 0, 0); g.stream(300); g.phys.vx = 0;
    if (!g.arriveVenue()) throw Error('could not park'); N.own = true; on(true); await new Promise((r) => setTimeout(r, 1500)); const out = await g.getOut(); await till(() => window.__onfoot?.ready, 'on foot'); await new Promise((r) => setTimeout(r, 2000)); await g.drive(); await till(() => !document.getElementById('onfoot-host'), 'back in the car');
    await new Promise((r) => setTimeout(r, 3000)); on(false); g.setPaused(false); N.take(window.__at); N.own = false; N.log = `out ${out}`; N.drive(window.__at + ': driving on', 10, { cruise: 12 }); },
  'back up a ramp, onto the freeway': ANAHEIM.steps['back up a ramp, onto the freeway'],
} };
// Resume, after the hour or the weather was changed in Settings. What is made under the pause is not counted; from Resume on it is, and
// how long until two frames were drawn (a software renderer's time) is written down
const resume = async ([what]) => { const g = window.__game, N = window.NP, on = (o) => { g.testHold = !o; if (o) g.raf = requestAnimationFrame(g.frame); else cancelAnimationFrame(g.raf); }, frame = () => new Promise(requestAnimationFrame);
  on(true); g.setPaused(true); await frame(); await frame(); N.own = false; const n = window.__links.length; window.__updateSettings(what); for (let i = 0; i < 6; i++) { await frame(); } await new Promise((f) => setTimeout(f, 500)); const under = window.__links.length - n; { const p = N.take(window.__at + ': paused'); N.came.splice(N.came.length - p.length, p.length); N.paused.push(...p); }
  const t = performance.now(), f = g.frames; g.setPaused(false); while (g.frames < f + 2 && performance.now() - t < 120000) await frame(); const ms = Math.round(performance.now() - t); on(false); N.take(window.__at); N.log = `Resume to two frames ${ms} ms; ${under} made under the pause`; for (let i = 0; i < 12; i++) { g.weatherTick(1); N.drive(window.__at, 0.5, { cruise: 30 }); } };
const RESUME = { time: 'day', start: () => window.NP.begin('free', 'I-405 North', null), steps: { 'the first seconds': () => window.NP.drive(window.__at, 4, { cruise: 30 }),
  'to night, and Resume': [resume, [{ time: 'night' }]], 'to sunset': [resume, [{ time: 'sunset' }]], 'to rain at night': [resume, [{ time: 'night', weather: 'rain' }]], 'back to a clear day': [resume, [{ time: 'day', weather: 'clear' }]] } };
const ONCE = { time: 'night', start: () => { window.NP.allow = true; return window.NP.begin('free', 'I-5 North', null); }, steps: {
  'the first seconds': () => { const N = window.NP; N.drive(window.__at, 8, { cruise: 30 }); if (N.ahead) throw Error(`${N.ahead} made on the freeway`); },
  'down the ramp, the city coming up': () => { const g = window.__game, N = window.NP, p = g.net.paths[124]; g.placeCar(p, Math.max(0, p.end - 420), 0, 14); g.traffic.fill(g.view()); for (let i = 0; i < 40; i++) g.stream(8); const late = window.__late; let shown = 0;
    for (let i = 0; i < 480 && !g.inAnaheim; i++) { N.drive(window.__at, 1 / 12, { cruise: 14, every: 1 / 12 }); if (!shown && g.approach?.visible) shown = Math.round(g.approach.station - g.phys.s); } if (!g.inAnaheim) throw Error('never reached the streets');
    N.drive(window.__at, 10, { cruise: 12 }); N.log = `${N.ahead} asked for ahead on the ramp, ${window.__par ? `${window.__late - late} of them not finished when a frame wanted it` : 'this browser cannot say whether they were finished in time (no KHR_parallel_shader_compile)'}; the town shown ${shown} m before the seam`; },
  'back up a ramp, onto the freeway': ANAHEIM.steps['back up a ramp, onto the freeway'],
} };
// the graphics context lost in the middle of a drive and given back: every program is made again before the drive goes on, and Anaheim's on
// the ramp, as in ramp-at-once
const LOST = { time: 'night', menu: true, start: () => { window.NP.allow = true; return window.NP.begin('free', 'I-5 North', null); }, steps: {
  'the first seconds': () => window.NP.drive(window.__at, 4, { cruise: 30 }),
  'lost, and back': async () => { const g = window.__game, N = window.NP, x = g.renderer.getContext().getExtension('WEBGL_lose_context'), wait = (ms) => new Promise((f) => setTimeout(f, ms)); N.own = false; g.testHold = false; g.raf = requestAnimationFrame(g.frame); x.loseContext(); await wait(1500); x.restoreContext(); await wait(3000); await g.warmIdle(); for (let i = 0; i < 300 && (g.switching || g.ctxLost); i++) await wait(200); await wait(1500);
    cancelAnimationFrame(g.raf); g.testHold = true; const p = N.take(window.__at + ': paused'); N.came.splice(N.came.length - p.length, p.length); N.log = `${p.length} made again under the card`; g.setPaused(false); N.drive(window.__at + ': driving on', 10, { cruise: 30 }); },
  'down the ramp, the city coming up': ONCE.steps['down the ramp, the city coming up'], 'back up a ramp, onto the freeway': ANAHEIM.steps['back up a ramp, onto the freeway'],
} };
const PLAN = { 'pursuit-day': DAY, 'pursuit-night': NIGHT, 'pursuit-desk': DESK, free: FREE, tag: TAG, ribbon: RIBBON, 'test-ride': TEST, anaheim: ANAHEIM, venues: VENUES, walk: WALK, resume: RESUME, lost: LOST, 'ramp-at-once': ONCE };

const LAST = 'the end card', HANDS = {      // (before a run's end card: after it nobody drives)
  'the hands off the wheel': () => { const g = window.__game, N = window.NP; g.setCam('cockpit'); g.camBlend = 1; for (const p of ['wave', 'watch', 'knee', 'wheel']) { g.car.arms.setPose(p, true); N.drive(`${window.__at}: ${p}`, 1, { cruise: 30, every: 0.25 }); } N.log = `${g.settings.character} drives`; if (g.settings.character !== N.who_) throw Error(N.log); },
  'another driver, picked with the drive paused': async () => { const g = window.__game, N = window.NP, was = g.settings.character, other = was === 'marcus-bell' ? 'kate-morgan' : 'marcus-bell', n = N.hands.length, made = await N.settings({ character: other }); N.drive(window.__at, 3, { cruise: 30 }); const back = await N.settings({ character: was }); N.drive(window.__at, 3, { cruise: 30 }); N.log = `${made} and ${back} programs made in Settings, paused; hands cut there ${N.hands.slice(n).map((h) => h.ms + ' ms').join(', ')}`; if (N.hands.length === n) throw Error('no hands cut'); },
};
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const report = []; let bad = 0;
const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
for (const who of people) for (const look of looks) for (const name of only) {
  const plan = who ? { ...PLAN[name], steps: (({ [LAST]: end, ...rest }) => ({ ...rest, ...HANDS, ...(end ? { [LAST]: end } : {}) }))(PLAN[name].steps) } : PLAN[name], label = `${look} ${name}${who ? ' ' + who : ''}${halo ? ' in the OC Halo' : ''}`;
  const ctx = await browser.newContext(desk || plan.desk ? { viewport: { width: 960, height: 540 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(counter);
  if (who || halo) await ctx.addInitScript((l) => { localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'hands-check', email: '', since: Date.now() })); for (const x of ['oc.ultra.sandbox.v1', 'oc.ultra.sandbox.v1.hands-check']) localStorage.setItem(x, JSON.stringify(l)); localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, year: 1990 })); }, { ...fresh(Date.now() - 60000), owned: halo ? ['luna', 'oc_halo'] : ['luna'], ...(halo ? { equipped: { body: 'oc_halo' } } : {}) });
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...(who ? { character: who, packTest: true, presentation: ['chad', 'marcus-bell', 'mateo-reyes', 'danny-tran'].includes(who) ? 'm' : 'f' } : {}), ...{ ultra: { quality: 'ultra', style: 'standard' }, high: { quality: 'high', style: 'standard' }, retro: { quality: 'low', style: 'retro' } }[look], v: 9, qualityChosen: true, adaptive: false, density: 'moderate', time: A.includes('--night') ? 'night' : plan.time, weather: 'clear', graphicsCheck: 'done', owner: true, corner: 'map', tile: name.startsWith('pursuit') || name === 'ribbon' || name === 'test-ride' ? 'medium' : 'free' });
  const page = await ctx.newPage(); page.setDefaultTimeout(1800000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 500 });
  await page.addStyleTag({ content: '.overlay:has(.panel.paused){display:none!important}' });
  await page.evaluate(kit); await page.evaluate((w) => { window.NP.who_ = w; }, who);
  if (plan.menu) await page.evaluate(() => window.NP.menu());
  await page.evaluate(plan.start);
  const start = await page.evaluate(() => ({ ...window.NP.start, quality: window.__game.settings.quality, style: window.__game.settings.style }));
  if (who && start.driver !== who) throw Error(`${name}: ${start.driver} drives, not ${who}`);
  if (halo && !(await page.evaluate(() => !!window.__game.car.hover))) throw Error(`${name}: not in the OC Halo`);
  if (start.quality !== (look === 'retro' ? 'low' : look)) throw Error(`asked for ${look}, drew ${start.quality} ${start.style}`);
  console.log(`\n${label}: ${start.programs} programs when the loading was over (${start.links} linked since the page opened, start ${start.ms} ms)`);
  const steps = [];
  for (const [ev, step] of Object.entries(plan.steps)) {
    const [fn, arg] = Array.isArray(step) ? step : [step, null];
    let fault = ''; const n0 = await page.evaluate((e) => { window.__at = e; window.NP.log = ''; return { c: window.NP.came.length, r: window.NP.rows.length }; }, ev);
    try { await page.evaluate(fn, arg); } catch (e) { fault = String(e.message ?? e).split('\n')[0]; }
    const got = await page.evaluate(({ c, r }) => ({ came: window.NP.came.slice(c), rows: window.NP.rows.slice(r), log: window.NP.log }), n0);
    const slow = got.rows.filter((r) => r.n), rest = got.rows.filter((r) => !r.n).map((r) => r.ms);
    steps.push({ ev, ...got, fault }); bad += got.came.length + (fault ? 1 : 0);
    console.log(`  ${got.came.length || fault ? 'FAIL' : 'ok  '}  ${ev}: ${got.came.length} new in ${got.rows.length} frames${got.log ? ` (${got.log})` : ''}${fault ? ` COULD NOT BE STAGED: ${fault}` : ''}${times && slow.length ? `; the frames that made them ${slow.map((r) => `${r.ms} ms (${r.n}, ${r.wait} waiting)`).join(', ')}; the others ${mid(rest)} ms in the middle` : ''}`);
    for (const c of got.came) console.log(`          ${c.ev === ev ? '' : `[${c.ev.replace(ev + ': ', '')}] `}${c.type} · ${c.name} · ${c.why}`);
  }
  const end = await page.evaluate(() => ({ programs: window.__game.renderer.info.programs.length }));
  if (errors.length) { bad++; console.log('  FAIL  page errors:', errors.slice(0, 3).join(' | ')); }
  const hands = await page.evaluate(() => window.NP.hands), driven = hands.filter((h) => h.driven); bad += driven.length;
  console.log(`  ${driven.length ? 'FAIL' : 'ok  '}  hands cut while driving: ${driven.length}${driven.map((h) => ` [${h.ev}: ${h.ms} ms, ${h.who}]`).join('')}; under a cover or a pause: ${hands.length - driven.length}`);
  const under = await page.evaluate(() => window.NP.paused); if (under.length) console.log(`  (${under.length} more made in Settings with the drive paused, before it went on)`);
  const total = steps.reduce((n, s) => n + s.came.length, 0);
  console.log(`  ${label}: ${total} programs made while driving; ${end.programs} at the end`);
  report.push({ label, start, end, steps, errors, total, paused: under });
  if (flag('json')) writeFileSync(flag('json'), JSON.stringify(report, null, 1));
  await ctx.close();
}
await browser.close();
console.log(`\n${bad ? 'FAIL' : 'PASS'}: ${report.map((r) => `${r.label} ${r.total}`).join(', ')}`);
process.exit(bad ? 1 : 0);
