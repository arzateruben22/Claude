import { defineConfig, loadEnv } from 'vite';
import { includeStudies } from './src/ultra/garageBuild';
import react from '@vitejs/plugin-react';
import { trimSlice as lot57Slice } from './src/onfoot/vite.config';
import { trimSlice as barSlice } from './src/onfoot/vite.sportsbar.config';

// Three's key for a program takes in things the program does not use, so the very same shader was compiled again and again,
// mostly on a driven frame (tests/no-new-programs.mjs). What these change is the key, and the lines of a shader that are
// dead in it; nothing drawn changes. The build stops if three's text is ever not as expected.
//  1. the scene's lights, for materials no light reaches (basic, lines, points, depth, a ShaderMaterial without `lights`):
//     each was made again at dusk, and the shadow's depth material by whichever light set the last render had;
//  2. a depth material's side and, when nothing is cut out of it, its map: three asks for a new one only when the kind of
//     instancing changes, so which side and map it was made with hung on the order things happened to be drawn in.
const oneKey = () => ({
  name: 'one-key', enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/three[\\/]build[\\/]three\.module\.js/.test(id)) return null;
    const lit = 'material.isMeshLambertMaterial || material.isMeshToonMaterial || material.isMeshPhongMaterial || material.isMeshStandardMaterial || material.isShadowMaterial || ( material.isShaderMaterial && material.lights === true )';
    const none = ['directional', 'point', 'spot', 'spotLightMap', 'rectArea', 'hemi', 'directionalShadowMap', 'pointShadowMap', 'spotShadowMap'].map((k) => `${k}: NO_SHADOWS`).join(', ');
    const edits = [
      ['function getParameters( material, lights, shadows, scene, object ) {', `$& if ( ! ( ${lit} ) ) { lights = NO_LIGHTS; shadows = NO_SHADOWS; }`],
      ['doubleSided: material.side === DoubleSide,', 'doubleSided: material.side === DoubleSide && ! material.isMeshDepthMaterial,'],
      ['flipSided: material.side === BackSide,', 'flipSided: material.side === BackSide && ! material.isMeshDepthMaterial,'],
      ['result.map = material.map;', 'result.map = material.alphaTest > 0 ? material.map : null;'],
    ];
    for (const [from, to] of edits) {
      if (code.split(from).length !== 2) throw Error(`one-key: not in three as expected: ${from}`);
      code = code.replace(from, to);
    }
    return { code: `const NO_SHADOWS = [], NO_LIGHTS = { ${none}, numSpotLightShadowsWithMaps: 0, numLightProbes: 0 };\n${code}`, map: null };
  },
});

// Relative paths so the build runs from any folder (or a file:// double-click via scripts/single-file.mjs).
// The on-foot venues (Lot 57, Stoppage Time) are dynamic imports: their own chunks, loaded only when you get out of
// the car (src/game/onfoot.ts), so the game boots as before; scripts/single-file.mjs folds every chunk into the page.
// Their map slices are trimmed at build time by the venues' own plugins, as on their standalone pages.
export default defineConfig({
  base: './',
  // the iPhone app build (npm run build:ios, src/platform.ts): a constant, so a web build folds every app branch away
  define: { __PRIVATE_GARAGE__: JSON.stringify(includeStudies(loadEnv('production',process.cwd()))),
    __IOS_APP__: JSON.stringify(String(process.env.VITE_IOS_APP ?? '').trim() === 'true'), __START_VENUE__: JSON.stringify(String(process.env.VITE_START_VENUE ?? '').trim()) },
  plugins: [oneKey(), react(), lot57Slice(), barSlice()],
  json: { stringify: true },      // the network data is ~2 MB: JSON.parse beats a JS object literal
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: (file) => /\/(black-crown|muse-bow)\.glb$/.test(file),
    modulePreload: false,
    rollupOptions: { output: { manualChunks: undefined } },
  },
  server: { host: '127.0.0.1' },
});
