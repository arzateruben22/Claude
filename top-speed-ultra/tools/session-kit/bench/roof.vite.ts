// (scratch) the walking page with the rooftop put into it for pictures, without touching main.ts
import base from '/home/user/Claude/.claude/worktrees/schefin/top-speed-ultra/src/onfoot/vite.config.ts';
const b = base as any;
const put = (s: string, a: string, c: string) => { if (!s.includes(a)) throw new Error('hook not found: ' + a); return s.replace(a, () => c); };
export default { ...b, build: { ...b.build, outDir: '/tmp/claude-0/s/578810119474/scratchpad/schefin/roofpage', emptyOutDir: true }, plugins: [{ name: 'roof-in', enforce: 'pre', transform(code: string, id: string) {
  if (!id.endsWith('/src/onfoot/main.ts')) return null;
  let s = "import { makeRoof } from './schefller/roof';\n" + code;
  s = put(s, 'window.__onfoot = hooks as unknown as Record<string, unknown>;', `window.__onfoot = hooks as unknown as Record<string, unknown>;
  { const rf = makeRoof({ scene, mats, quality: () => quality, sun: env.sun, hemi: env.hemi, clock: () => clock, key: () => null }); (hooks as any).roof = rf;
    (hooks as any).roofOn = (x: number, z: number) => { rf.level.enter('5'); (player as any).set = rf.level.set; (player as any).grid = rf.level.grid; player.seat = null; player.place(x, z); world.traverse((o: any) => { if (o.name && rf.hides.test(o.name)) o.visible = false; }); crowd.root.visible = false; return [player.x, player.y, player.z]; };
    (hooks as any).roofPlayer = player; (hooks as any).roofScene = scene; (hooks as any).three = THREE; }`);
  s = put(s, 'env.follow(_follow.set(player.x, player.y, player.z)', '(hooks as any).roof?.update(now / 1000); env.follow(_follow.set(player.x, player.y, player.z)');
  return { code: s, map: null };
} }, ...b.plugins] };
