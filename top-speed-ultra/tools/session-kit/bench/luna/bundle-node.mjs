import { build } from '/home/user/Claude/top-speed-ultra/node_modules/esbuild/lib/main.js';
import path from 'node:path';
const ROOT = '/home/user/Claude/.claude/worktrees/luna/top-speed-ultra';
export async function bundleNode(entry, out, src) {
  await build({
    entryPoints: [entry], outfile: out, bundle: true, format: 'cjs', platform: 'node', target: 'es2022', sourcemap: false, logLevel: 'error', nodePaths: [ROOT + '/node_modules'],
    loader: { '.webp': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.json': 'json' },
    define: { 'import.meta.env': '{}', 'import.meta.url': '"http://x/"' },
    plugins: [{ name: 'game', setup(b) {
      b.onResolve({ filter: /^@game\// }, async (a) => b.resolve('./' + a.path.slice(6), { resolveDir: src, kind: 'import-statement' }));
      b.onResolve({ filter: /\?url$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?url$/, '')) }));
    } }],
  });
}
