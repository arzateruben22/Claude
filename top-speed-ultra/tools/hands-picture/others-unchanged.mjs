// Everybody but Chad and Luna keeps the arms and hands they had (owner, 2026-12-28, ~4 PM PT: "put everyone except [them] back to the block style").
// This builds every driver's arms from this tree and from another one (a checkout of the branch to compare with) and holds them against each other: every
// mesh's every attribute, its triangles and what is drawn of them, each material's own values and the shader it ends up with after every patch (the sun's shade,
// the cabin's fill), at rest, turned and in each pose, on every rim, on High and on Low.
//   node tools/hands-picture/others-unchanged.mjs <the other tree's top-speed-ultra folder>
import { createHash } from 'node:crypto'; import path from 'node:path'; import { build } from 'esbuild';
globalThis.matchMedia = () => ({ matches: false }); globalThis.localStorage = { getItem: () => null, setItem() {} };
const other = path.resolve(process.argv[2]), here = process.cwd();
const load = async (dir, pic) => { const code = await build({ stdin: { resolveDir: dir, loader: 'ts', contents: `
  export { armLookOf, buildBlockyArms } from './src/onfoot/blocky/arms'; export { characterLook } from './src/game/drivers'; export { CAST_IDS } from './src/onfoot/cast'; export { armsFill } from './src/preview/cabin-light';
  export { withSunShade, sunUniform, armRotUniform, worldUniform } from './src/preview/hands-sun'; export { ShaderLib } from 'three';${pic ? " export { usesPicture } from './src/onfoot/blocky/picture-arms';" : ''}` },
  bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error', nodePaths: [path.join(here, 'node_modules')], define: { 'import.meta.env': '{}', __HALO__: 'true' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty' } });
  return import('data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64')); };
const A = await load(here, true), B = await load(other, false);
const WOMEN = ['leila-farahani', 'jas-cruz', 'kate-morgan', 'chadaline', 'luna'];
const lookOf = (M, id) => id.startsWith('driver') ? M.armLookOf(null, M.characterLook('closer', '', id === 'driver-f' ? 'f' : 'm', 1).look) : M.armLookOf(id, M.characterLook('closer', id, WOMEN.includes(id) ? 'f' : 'm', 1).look);
const sum = (M, arms) => {
  const h = createHash('sha1'), geo = () => { for (const m of arms.group.children) if (m.isMesh) { h.update(m.name + '|' + m.visible + '|' + m.geometry.drawRange.start + '|' + m.geometry.drawRange.count); for (const [k, a] of Object.entries(m.geometry.attributes).sort()) { h.update(k); h.update(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength)); } if (m.geometry.index) h.update(Buffer.from(m.geometry.index.array.buffer, m.geometry.index.array.byteOffset, m.geometry.index.array.byteLength)); } };
  M.armsFill(arms.group); geo();
  for (const m of arms.group.children) if (m.isMesh) { const t = m.material, sh = { uniforms: {}, vertexShader: M.ShaderLib.standard.vertexShader, fragmentShader: M.ShaderLib.standard.fragmentShader, defines: {} }; t.onBeforeCompile(sh, null);
    h.update([t.type, t.color?.getHex(), t.roughness, t.metalness, t.envMapIntensity, t.vertexColors, t.transparent, t.side, t.customProgramCacheKey(), Object.keys(sh.uniforms).sort().join(), JSON.stringify(t.userData, (k, v) => (v && v.isColor ? v.getHex() : v && v.isTexture ? 'tex' : v))].join('|')); h.update(sh.vertexShader); h.update(sh.fragmentShader); }
  for (const [pose, rad] of [['wheel', 0.6], ['wheel', -1.1], ['push', 0], ['knee', 0.2], ['watch', 0], ['wave', 0]]) { arms.setPose(pose, true); for (let i = 0; i < 8; i++) arms.setWheelAngle(rad, 1 / 30); geo(); for (const b of arms.group.children.find((m) => m.isSkinnedMesh).skeleton.bones) h.update(b.matrix.elements.map((v) => v.toFixed(6)).join()); }
  h.update(JSON.stringify(arms.stats)); arms.dispose(); return h.digest('hex');
};
const ids = [...new Set([...A.CAST_IDS, ...B.CAST_IDS, 'chad', 'chadaline', 'luna', 'tyrone', 'jordy', 'driver-m', 'driver-f'])]; let n = 0, bad = 0, pictured = [];
for (const id of ids) {
  let la, lb; try { la = lookOf(A, id); lb = lookOf(B, id); } catch { console.log(id, 'has no look to build: skipped'); continue; }
  for (const quality of ['high', 'phone']) { if (A.usesPicture(la, quality)) pictured.push(`${id} (${quality})`);
    for (const [rim, roundTach] of [['shared', true], ['shared', false], ['scarlatta', false], ['thin', false], ['halo', false]]) for (const near of [undefined, 0.02]) {
      const o = { quality, rim, roundTach, near }, a = sum(A, A.buildBlockyArms({ look: la, ...o })), b = sum(B, B.buildBlockyArms({ look: lb, ...o })); n++;
      if (a !== b) { bad++; console.log('DIFFERENT', id, quality, rim, roundTach, near); } } }
}
console.log(`${n} builds of ${ids.length} drivers' arms held against ${other}: ${bad} differ`); console.log('given to the picture builder instead (PlayerCar.ts):', pictured.join(', ') || 'nobody');
process.exit(bad ? 1 : 0);
