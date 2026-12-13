// Dedicated closed course. A browser never supplies pose, time, car, tune,
// route, local saves or ghost samples. Each control lasts six physics ticks.
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../',import.meta.url));
let ready;
export function course() {
  return ready ??= prepare();
}

async function prepare() {
  // Bundle the actual game modules once in this local Node host. No browser
  // bundle, WebGL, read of localStorage or third-party service is required.
  const result = await build({
    stdin:{contents:`
      export { CarPhysics, SPEC } from './src/game/vehicle/Physics';
      export { Network } from './src/game/world/Network';
      export { carById, applyCar } from './src/game/cars';
      export { assistsFor, STARTS } from './src/game/settings';
      export { MILE } from './src/game/ghostFile';
      export { MILE_START, MILE_CAR } from './src/game/mileRun';`, resolveDir:root},
    absWorkingDir:root, define:{'import.meta.env':'{}'}, format:'esm', platform:'node', bundle:true, write:false,
  });
  const source = result.outputFiles[0].contents;
  const game = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const { SPEC, MILE, MILE_START, MILE_CAR } = game;
  const net = await game.Network.load();
  const road = net.mains.find(r=>r.label === MILE_START);
  const start = road.len * game.STARTS.find(x=>x.label === MILE_START).at;
  const grip = game.applyCar(game.carById(MILE_CAR),'race');
  const version = 'club-mile-1-'+createHash('sha256').update(source).digest('hex');
  if (start + MILE > road.len || !Number.isFinite(start+grip)) throw Error('Standing mile unavailable');
  function car() {
    const p = new game.CarPhysics();
    p.handling = 0.35;
    Object.assign(p,game.assistsFor(p),{auto:true,grip});
    p.placeAt(road,start,road.laneCenter(1),0);
    return p;
  }
  function begin(now) {
    const p = car(), run = randomUUID();
    let tick = 0;
    return {
      run, due:now+121500,
      advance(body,at) {
        const {moves} = body;
        if (Object.keys(body).length !== 3 || body.run !== run || body.first !== tick ||
            !Array.isArray(moves) || !moves.length || moves.length > 10) return;
        for (const v of moves) {
          if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isInteger) ||
              v[0]<0 || v[0]>1000 || v[1]<0 || v[1]>1000 || Math.abs(v[2])>1000) return;
        }
        const lag = at - now - (tick/6 + moves.length)*50;
        // Do not allow a whole recording to be played back instantly. A slow
        // connection can batch up to half a second with 1.5 s of extra delay.
        if (lag < 0 || lag > 1500) return;
        for (const [throttle,brake,steer] of moves) {
          const controls = {throttle:throttle/1000,brake:brake/1000,steer:steer/1000,handbrake:false};
          for (let i=0;i<6;i++) {
            const previous = p.s;
            p.step(1/120,controls,road,net);
            ++tick;
            if (!Number.isFinite(p.s+p.d+p.vx+p.psi) || p.grinding || p.impacts.length ||
                Math.abs(p.s-previous)>1.5 || p.s<start-0.1 ||
                p.d<road.edgeL+SPEC.halfW || p.d>road.edgeR-SPEC.halfW) return;
            if (p.s-start >= MILE) return {tick, ms:Math.round(tick*1000/120)};
            if (tick >= 14400) return;
          }
        }
        return {tick};
      },
    };
  }
  return {version,begin,net,road,start,car,MILE,SPEC};
}
