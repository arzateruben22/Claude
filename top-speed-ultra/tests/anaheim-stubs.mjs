// Anaheim: a long road that ends in a short stub before a lit junction (Katella westbound at State College) keeps the light's
// time, so no traffic crosses your green (2026-12-22: a car hit you there at 82 mph on green). Node, no browser.
// node tests/anaheim-stubs.mjs
import { build } from 'esbuild'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url'; import { rmSync } from 'node:fs';
import { bundle, load, makeGame, startStreet } from './max-heat-sim.mjs';
await bundle(); const M = await load(), g = await makeGame(M); startStreet(M, g, { heat: 1, seed: 4, route: 0 });
const out = join(process.cwd(), 'tests', 'out', `stubs.${process.pid}.mjs`); process.on('exit', () => rmSync(out, { force: true }));
await build({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: "export { approaches, stubPhase, canDrive } from './src/game/anaheim/Signals'" }, bundle: true, format: 'esm', platform: 'node', outfile: out });
const Z = await import(pathToFileURL(out).href), G = g.city.graph, found = [];
for (const e of G.links) for (const back of e.twoWay ? [false, true] : [false]) { const p = e.path(back), h = Z.stubPhase(G, e, p); if (h !== undefined) found.push({ id: p.id, road: e.label, h }); }
const must = (ok, why) => { if (!ok) { console.log('FAIL', why); process.exit(1); } };
const kat = found.find((f) => f.id === -1345), state = Z.approaches(G, G.links[667])[0];
must(kat, 'Katella westbound at State College keeps no light');
for (let t = 0; t < 72; t += 0.5) must(!(Z.canDrive(kat.h, t) && Z.canDrive(state.phaseHeading, t)), `both green at ${t} s`);
must(found.every((f) => !Z.approaches(G, G.links[Math.floor((-f.id - 1) / 2)]).some((a) => a.path.id === f.id)), 'a road with its own light was given a second');
console.log(`PASS  ${found.length} roads keep a stub's light: ${found.map((f) => `${f.road} (${f.id})`).join(', ')}`);
