import { defineConfig, loadEnv } from 'vite';
import { includeHalo, includeStudies, studyPictures } from './src/ultra/garageBuild';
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
// Our own tests' build (scripts/build-test.mjs; src/platform.ts OUR_TESTS): read from the shell only, never from a .env file, and
// never true for the public site or with live payments
const envIs = (k: string) => String(process.env[k] ?? '').trim() === 'true';
const ourTests = () => envIs('VITE_OUR_TESTS') && !envIs('VITE_PAYMENTS_LIVE') && (!envIs('VITE_PUBLIC_BUILD') || envIs('VITE_IOS_APP'));
const saysTest = () => ourTests() || String(loadEnv('production', process.cwd()).VITE_PAYMENTS_LIVE ?? '').trim() === 'true';
// the owner's hidden 10-minute measured drive (src/platform.ts DRIVE_TOOL): never in the public site, the iPhone app or a live store
const driveTool = () => { const e = loadEnv('production', process.cwd()), on = (k: string) => String(e[k] ?? '').trim() === 'true'; return !on('VITE_PUBLIC_BUILD') && !on('VITE_IOS_APP') && !on('VITE_PAYMENTS_LIVE'); };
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
      // `renderer.bothWays` (Game: the looks with post): a program for a render target can also draw to the screen, tone curve
      // and screen colours by the exposure uniform (0: as a target wants it), where `renderer.second` is set (Game.renderSecond)
      ['outputColorSpace: ( currentRenderTarget === null ) ? renderer.outputColorSpace : ( currentRenderTarget.isXRRenderTarget === true ? currentRenderTarget.texture.colorSpace : LinearSRGBColorSpace ),', 'outputColorSpace: outputSpace( renderer, currentRenderTarget ),'],
      ['const colorSpace = ( _currentRenderTarget === null ) ? _this.outputColorSpace : ( _currentRenderTarget.isXRRenderTarget === true ? _currentRenderTarget.texture.colorSpace : LinearSRGBColorSpace );', 'const colorSpace = outputSpace( _this, _currentRenderTarget );'],
      ['if ( currentRenderTarget === null || currentRenderTarget.isXRRenderTarget === true ) {', 'if ( ( currentRenderTarget === null && renderer.second !== true ) || ( currentRenderTarget !== null && currentRenderTarget.isXRRenderTarget === true ) ) {'],
      ['if ( _currentRenderTarget === null || _currentRenderTarget.isXRRenderTarget === true ) {\n\n\t\t\t\t\ttoneMapping', 'if ( ( _currentRenderTarget === null && _this.second !== true ) || ( _currentRenderTarget !== null && _currentRenderTarget.isXRRenderTarget === true ) ) {\n\n\t\t\t\t\ttoneMapping'],
      ["( parameters.toneMapping !== NoToneMapping ) ? '#define TONE_MAPPING' : '',", "( parameters.toneMapping !== NoToneMapping || parameters.outputColorSpace === BOTH_WAYS ) ? '#define TONE_MAPPING' : '',"],
      ["( parameters.toneMapping !== NoToneMapping ) ? ShaderChunk[ 'tonemapping_pars_fragment' ] : '',", "( parameters.toneMapping !== NoToneMapping || parameters.outputColorSpace === BOTH_WAYS ) ? ShaderChunk[ 'tonemapping_pars_fragment' ] : '',"],
      ["( parameters.toneMapping !== NoToneMapping ) ? getToneMappingFunction( 'toneMapping', parameters.toneMapping ) : '',", "parameters.outputColorSpace === BOTH_WAYS ? 'vec3 toneMapping( vec3 color ) { return toneMappingExposure > 0.0 ? ACESFilmicToneMapping( color ) : color; }' : ( parameters.toneMapping !== NoToneMapping ) ? getToneMappingFunction( 'toneMapping', parameters.toneMapping ) : '',"],
      ["getTexelEncodingFunction( 'linearToOutputTexel', parameters.outputColorSpace ),", "parameters.outputColorSpace === BOTH_WAYS ? 'vec4 linearToOutputTexel( vec4 value ) { return toneMappingExposure != 0.0 ? sRGBTransferOETF( value ) : value; }' : getTexelEncodingFunction( 'linearToOutputTexel', parameters.outputColorSpace ),"],
      ["p_uniforms.setValue( _gl, 'toneMappingExposure', _this.toneMappingExposure );", "p_uniforms.setValue( _gl, 'toneMappingExposure', colorSpace !== BOTH_WAYS ? _this.toneMappingExposure : _currentRenderTarget !== null ? 0 : material.toneMapped ? _this.toneMappingExposure : - 1 );"],
    ];
    for (const [from, to] of edits) {
      if (code.split(from).length !== 2) throw Error(`one-key: not in three as expected: ${from}`);
      code = code.replace(from, to.replace(/\$(?!&)/g, '$$$$'));
    }
    return { code: `const BOTH_WAYS = 'both-ways', outputSpace = ( renderer, target ) => target === null && renderer.second !== true ? renderer.outputColorSpace : target !== null && target.isXRRenderTarget === true ? target.texture.colorSpace : renderer.bothWays === true ? BOTH_WAYS : LinearSRGBColorSpace;\nconst NO_SHADOWS = [], NO_LIGHTS = { ${none}, numSpotLightShadowsWithMaps: 0, numLightProbes: 0 };\n${code}`, map: null };
  },
});

// The store's two data files carry our working notes beside what the game reads; the notes stay out of the page.
const NOTES = ['caveat', 'status_key', 'built', 'number'];
const noNotes = () => ({
  name: 'store-notes', enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/src[\\/]store[\\/](catalog|cosmetics|founder)\.json$/.test(id)) return null;
    return { code: JSON.stringify(JSON.parse(code, (k, v) => (NOTES.includes(k) || (k === 'note' && id.endsWith('founder.json')) ? undefined : v))), map: null };
  },
});

// Relative paths so the build runs from any folder (or a file:// double-click via scripts/single-file.mjs).
// The on-foot venues (Lot 57, Stoppage Time) are dynamic imports: their own chunks, loaded only when you get out of
// the car (src/game/onfoot.ts), so the game boots as before; scripts/single-file.mjs folds every chunk into the page.
// Their map slices are trimmed at build time by the venues' own plugins, as on their standalone pages.
export default defineConfig({
  base: './',
  // the iPhone app build (npm run build:ios, src/platform.ts): a constant, so a web build folds every app branch away
  define: { __HALO__: JSON.stringify(includeHalo()), __PRIVATE_GARAGE__: JSON.stringify(includeStudies(loadEnv('production',process.cwd()))),
    __IOS_APP__: JSON.stringify(String(process.env.VITE_IOS_APP ?? '').trim() === 'true'), __START_VENUE__: JSON.stringify(String(process.env.VITE_START_VENUE ?? '').trim()),
    __OUR_TESTS__: JSON.stringify(ourTests()), __SAYS_TEST__: JSON.stringify(saysTest()), __DRIVE_TOOL__: JSON.stringify(driveTool()) },
  plugins: [oneKey(), noNotes(), studyPictures(includeHalo()), react(), lot57Slice(), barSlice()],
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
