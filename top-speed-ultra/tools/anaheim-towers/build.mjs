// node tools/anaheim-towers/build.mjs [--check]
// Anaheim neon pass 2: writes src/data/anaheim/towers.json from the plan in src/game/anaheim/TowerPlan.ts (every tower
// on the roof of a building the district builds; no venue). --check: derive it again and compare with the file.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function derive(root = process.cwd()) {
  const result = await build({
    stdin: { contents: `export {District} from './src/game/anaheim/District';
      export * from './src/game/anaheim/TowerPlan';
      export {hasPlan} from './src/game/anaheim/Footprints';`, resolveDir: root },
    format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent',
    plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
  });
  const M = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
  const city = new M.District();
  return { M, city, plan: M.planTowers(city.graph) };
}
export const FILE = 'src/data/anaheim/towers.json';
export const text = (plan) => '{\n"towers": [\n' + plan.towers.map((r) => JSON.stringify(r)).join(',\n') + '\n],\n"bridges": [\n' + plan.bridges.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n}\n';

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const { plan } = await derive();
  const out = text(plan);
  if (process.argv.includes('--check')) {
    const have = await readFile(FILE, 'utf8');
    if (have !== out) { console.error('towers.json is stale: run node tools/anaheim-towers/build.mjs'); process.exit(1); }
    console.log(`towers.json matches the plan: ${plan.towers.length} towers, ${plan.bridges.length} bridges`);
  } else {
    await writeFile(FILE, out);
    const hs = plan.towers.map((r) => r[6]);
    console.log(`${plan.towers.length} towers (${Math.min(...hs)} to ${Math.max(...hs)} m), ${plan.bridges.length} bridges, ${out.length} bytes`);
  }
}
