// HEAT 5. Ten angles photographed in five uninterrupted Pursuit runs.
// Only the lens cuts. Each vehicle gets one mark, then the game advances it.
import { T2_PAGE, T2_SHOTS } from './shots.mjs';

// Keep the motion record in capture.mjs's existing trace, including on frames
// we simulate but don't draw. s,d are road metres, independent of the camera.
const page = `async (g, s) => {
  const info = await (${T2_PAGE})(g, s), tick = window.__tick, run = window.__t2;
  if (g.carId !== s.car || info.heat !== s.t2.heat || info.patrol !== s.t2.kinds.length)
    throw Error(s.id + ' did not stage the requested car, heat and patrol');
  const pos = c => [Math.round(c.s * 100) / 100, Math.round(c.d * 100) / 100];
  window.__tick = ms => {
    const r = tick(ms);
    g.__film = { cop: {
      hero: pos(g.phys),
      units: run.units.map(c => g.traffic.cars.includes(c) ? pos(c) : null),
      traffic: run.cars.map(pos)
    } };
    return r;
  };
  return { ...info, hero: g.carId };
}`;

// Two takes stage something more, before the marks above are read. The others keep the plain script (and their cache key).
const EXTRA = {
  sheen: `  // Rain stands in the worn wheel paths and mirrors the black sky: from a high lens at night those read as rows of dark
  // dashes. For this film only, the wet road is a more even sheen (the game's own materials, less smooth).
  if (s.t2.sheen) {
    const R = g.roads, own = R.setWet.bind(R);
    R.setWet = w => { own(w); for (const k of ['asphalt', 'pcc', 'shoulder']) R.m[k].roughness = Math.max(R.m[k].roughness, s.t2.sheen); };
  }`,
  wall: `  // The SWAT wall of the live game (its own Wall.put), at a place its own rules allow; nothing else of it is touched.
  if (s.t2.wall) {
    const X = g.chase, S = s.t2.wall, why = X.wall.fit(g.path, S, g.net);
    if (why) throw Error('No wall may stand at ' + S + ': ' + why);
    X.rules.swat = false;
    X.wall.put(X.wall.list[0], g.path, S, X.t, S - g.phys.s).seen = true;
    g.traffic.walls = X.wall.list;
  }`
};
function script(staging) {
  const more = Object.keys(EXTRA).filter(k => staging[k] !== undefined).map(k => EXTRA[k] + '\n').join('');
  return more ? page.replace('  const pos = c =>', () => more + '  const pos = c =>') : page;
}

function run(heat, frames, road, at, kinds, staging, note) {
  const wet = heat === 4;
  return {
    id: 'v2-h' + heat, frames, page: script(staging), mode: 'pursuit', promo: true, warm: 0, settle: 30,
    quality: 'ultra', size: '1080x1920', dpr: 2, cam: 'chase', hud: false, hide: T2_SHOTS[0].hide,
    car: 'rossini-scarlatta', paint: 0x9c0c1a, owner: true, seed: 500 + heat, density: 'moderate',
    start: wet ? 'CA-57 North' : road, time: wet ? 'night' : 'sunset', weather: wet ? 'rain' : 'clear',
    t2: { road, at, heat, kinds, ...staging }, note
  };
}

export const HEAT = [
  // Head and tail of the loop are adjacent frames on the same dolly (14 -> 15).
  run(1, 90, 'CA-55 South', 8050, ['patrol'], {
    clear: [250, 240], lane: [[0, 2]], mph: [[0, 74]],
    cars: [{ cls: 'suv', mph: 60, color: 0xc2c6c8 }],
    takes: [{ from: 0, units: [{ back: [[0, 32], [45, 20], [90, 11.5]], until: 90, lane: 2, order: 90 }], cars: [{ ahead: 59, lane: 1, mph: 60 }] }],
    rig: [
      { from: 0, at: [[0, 'car', [-4.9, 1.82, 0.28]], [45, 'car', [-6.9, 0.43, 0.74]]],
        look: [[0, 'car', [-1.7, 0.12, 0.84]], [45, 'car', [0.4, 0, 1.06]]], fov: [[0, 69], [45, 58]] },
      { from: 45, at: [[45, 'car', [0.9, 1.05, 1.71]], [90, 'car', [0.1, 0.36, 1.54]]],
        look: [[45, 'u0', [0.5, 0, 1.07]]], fov: [[45, 33], [90, 31]] }
    ]
  }, 'The diffuser at white-line height. Look back over the roof to the first light bar.'),

  // The single quarter-speed interval. At 35 mph relative speed the semi slides
  // almost six metres across the frame in those 45 recorded frames.
  run(2, 105, 'I-405 South', 8700, ['patrol', 'patrol', 'patrol'], {
    clear: [250, 420], lane: [[0, 2], [27, 2], [46, 2.24]], off: 0.92, mph: [[0, 97], [89, 97], [104, 111]],
    cars: [{ cls: 'semi', mph: 62, color: 0xf2f2ef }, { cls: 'truck', mph: 64, color: 0x365268 }],
    pace: [[0, 1], [45, 0.25], [90, 1]],
    takes: [{ from: 0, units: [{ back: 6.8, lane: 1, order: 105, off: 1.22 }, { back: 19, lane: 2, order: 105 },
      { back: 29, lane: 3, order: 101 }], cars: [{ ahead: 30.2, lane: 3, mph: 62 }, { ahead: 38, lane: 0, mph: 64 }] }],
    rig: [
      { from: 0, at: [[0, 'car', [17.2, 3.4, 6.7]], [45, 'car', [12.6, 1.85, 4.6]]],
        look: [[0, 'car', [-4, 1.7, 0.62]], [45, 'car', [-1, 0.7, 0.63]]], fov: [[0, 49], [45, 58]] },
      { from: 45, at: [[45, 'car', [3.65, -1.45, 0.84]], [90, 'car', [3.05, -1.43, 0.56]], [105, 'car', [3.9, -1.42, 0.5]]],
        look: [[45, 'car', [-4, -1.47, 0.66]], [105, 'car', [-3.5, -1.52, 0.58]]], fov: [[45, 60], [90, 51], [105, 61]] }
    ]
  }, 'A three-car squeeze. Slip the lens down the right flank as a semi goes past.'),

  run(3, 90, 'CA-91 East', 19320, ['suv', 'suv', 'patrol'], {
    clear: [250, 610], lane: [[0, 3], [2, 3], [3, 2]], look: [[0, 0.5], [50, 0.5], [70, 0.7]],
    mph: [[0, 127], [55, 127], [89, 138]],
    cars: [{ cls: 'sedan', mph: 84, color: 0x9f4740 }, { cls: 'suv', mph: 82, color: 0xe0dac7 }],
    do: [[-20, 'strip', { ahead: 130, lanes: [3, 1, 4] }]],
    takes: [{ from: 0, units: [{ back: 15, lane: 2, order: 129 }, { back: 22, lane: 4, order: 127 },
      { back: 34, lane: 0, order: 133 }], cars: [{ ahead: 29, lane: 1, mph: 84 }, { ahead: 47, lane: 0, mph: 82 }] }],
    rig: [
      { from: 0, at: [[0, 'car', [-12.1, 1.8, 8.2]], [39, 'car', [-7, 0.73, 2.7]]],
        look: [[0, 'car', [13, 0, 0.6]], [39, 'car', [8, -0.2, 0.8]]], fov: [[0, 55], [39, 61]] },
      { from: 39, at: [[39, 'k', [4.2, 0.92, 0.53]], [57, 'k', [4, 0.81, 0.61]], [90, 'car', [-8.5, -1.9, 1.45]]],
        look: [[39, 'car', [0, 0, 0.7]]], fov: [[39, 51], [55, 65], [90, 54]] }
    ]
  }, 'Drop into the open lane. Whip past the spikes, inches above the asphalt.'),

  run(4, 105, 'CA-57 South', 10420, ['patrol', 'suv', 'suv', 'patrol', 'truck'], {
    light: true, sheen: 0.66, clear: [300, 700], lane: [[0, 2], [34, 2], [35, 1]], look: [[0, 0.6], [33, 0.6], [34, 0.4], [80, 0.5]],
    mph: [[0, 152]], cars: [{ cls: 'sedan', mph: 92, color: 0x9f4740 }, { cls: 'van', mph: 88, color: 0xf4f4f2 }],
    takes: [{ from: 0, units: [
      { back: [[0, 10], [44, 8.6]], until: 44, lane: 1, order: 132 }, { back: [[0, 8.5], [44, 10]], until: 44, lane: 3, order: 154 },
      { back: [[0, 17], [44, 15]], until: 44, lane: 2, order: 155 },
      { back: 34, lane: 0, order: 157 }, { back: -105.4, lane: 2, order: 45 }
    ], cars: [{ ahead: 83, lane: 3, mph: 92 }, { ahead: 132, lane: 0, mph: 88 }] }],
    rig: [
      { from: 0, at: [[0, 'car', [-17, 2.4, 24]], [45, 'car', [-16, -1.6, 20.5]]],
        look: [[0, 'car', [-5.4, 0, 0.6]], [45, 'car', [-3.9, 0, 0.48]]], fov: [[0, 53], [45, 50]] },
      { from: 45, at: [[45, 'u4', [10.2, 0.65, 4.2]], [70, 'u4', [10, 0.9, 4.5]], [105, 'u4', [9.2, 1.45, 4.9]]],
        look: [[45, 'u4', [-7, 1.9, 0.6]], [66, 'car', [0, 0, 0.87]], [105, 'car', [0, 0, 0.93]]],
        fov: [[45, 46], [70, 61], [85, 44], [105, 31]] }
    ]
  }, 'The helicopter finds the Rovente. Swing over the armoured truck as it gets passed.'),

  run(5, 150, 'I-5 South', 62600, ['patrol', 'suv', 'patrol', 'suv', 'patrol', 'suv', 'patrol'], {
    light: true, boom: 146, clear: [320, 1100], lane: [[0, 2], [60, 2], [61, 1]],
    look: [[0, 0.42], [96, 0.42], [117, 0.6]], mph: [[0, 199], [103, 199], [149, 218]],
    takes: [{ from: 0, units: [
      { back: [[0, 9], [95, 7.8], [150, 12]], until: 150, lane: 1, order: 200, off: 0.8 }, { back: [[0, 17], [40, 14]], until: 40, lane: 3, order: 203 }, { back: 30.7, lane: 2, order: 201 },
      { back: -226.5, lane: 0, order: 45 }, { back: -221, lane: 2, order: 45 },
      { back: -234.8, lane: 3, order: 45 }, { back: -216, lane: 4, order: 45 }
    ] }],
    rig: [
      { from: 0, at: [[0, 'car', [-50.1, -2.2, 16]], [41, 'car', [-33, -1.1, 11]], [95, 'car', [-16.5, 0.7, 5]]],
        look: [[0, 'car', [-12.1, 0, 1]], [41, 'car', [-2, 0, 0.6]], [95, 'car', [1, 0, 0.52]]],
        fov: [[0, 34], [41, 39], [95, 43]] },
      { from: 95, at: [[95, 'car', [9.6, 0.56, 2.45]], [122, 'car', [8.2, 0, 1.65]], [150, 'car', [6.45, -0.4, 1.27]]],
        look: [[95, 'car', [-6.6, 0, 2.6]], [122, 'car', [-7, 0, 2.7]], [150, 'car', [0, 0, 0.82]]],
        fov: [[95, 60], [119, 57], [150, 48]] }
    ]
  }, 'Seven cars, one opening. Catch the overflight before the pack falls away.'),

  // The live game's SWAT wall (v117), drawn from its own build. The far left lane is shut and the car just clears it.
  { ...run(5, 39, 'I-5 South', 63163.4, ['patrol', 'patrol'], {
    wall: 63300, clear: [250, 700], lane: [[0, 1]], off: -0.65, look: [[0, 0.42]], mph: [[0, 176]], pace: [[0, 1], [16, 0.5]],
    takes: [{ from: 0, units: [{ back: -24, lane: 3, order: 177 }, { back: 14, lane: 2, order: 178 }] }],
    rig: [
      { from: 0, at: [[0, 'car', [-9, 1.05, 1.7]], [39, 'car', [-8, 0.95, 1.45]]],
        look: [[0, 'car', [14, 1.0, 0.15]], [39, 'car', [10, 1.15, 0.45]]], fov: [[0, 58], [39, 64]] }
    ]
  }, 'Shields, amber chevrons and an armoured truck in the far left lane. Clear it by a hand.'), id: 'v2-h5-wall', build: 'live' }
];

// Run on capture.json (or a partial pass) before committing to a longer render.
// These are the actual simulated trajectories, not a judgement of visibility.
export function checkHeatTrace({ shot, trace, errors = [] }) {
  const take = HEAT.find(t => t.id === shot);
  if (!take || !trace || trace.length < 2 || errors.length)
    throw Error(shot + ' missing movement trace or page errors ' + JSON.stringify(errors));
  const paths = trace.map(({ f, hit, over, heat, film }) => {
    if (hit || over || heat !== take.t2.heat || film?.units?.length !== take.t2.kinds.length)
      throw Error(shot + ' collision, end of run or missing pursuit at frame ' + f);
    return [film.hero, ...film.units, ...film.traffic].map((p, i) => {
      if (!p || !p.every(Number.isFinite)) throw Error(shot + ' missing car ' + i + ' at frame ' + f);
      return p[0];
    });
  });
  return paths[0].map((s, i) => {
    for (let k = 1; k < paths.length; k++) {
      const delta = paths[k][i] - paths[k - 1][i];
      if (delta <= 0 || delta > 4.5) throw Error(shot + ' car ' + i + ' moved ' + delta + ' m at frame ' + trace[k].f);
    }
    return +(paths.at(-1)[i] - s).toFixed(2);
  });
}
