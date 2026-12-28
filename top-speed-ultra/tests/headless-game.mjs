// The real game without a browser: src/game/Game.ts itself (its start, its 120 Hz step, Pursuit's rules, the traffic, the
// police, the car's physics, Anaheim's streets), bundled for Node with only the drawing taken out: three's WebGLRenderer, the
// sky, the car's body and the road and ground meshes are stand-ins that draw nothing. For proofs that need thousands of
// driven seconds (tests/pursuit-autopilot.mjs). Nothing here is part of the game.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const STUBS = {
  // a renderer that answers and draws nothing
  three: `export * from 'three-real';
    import { WebGLRenderTarget, Vector2 } from 'three-real';
    export class WebGLRenderer {
      constructor(o) { this.domElement = o.canvas; this.capabilities = { getMaxAnisotropy: () => 1, maxTextureSize: 4096 }; this.shadowMap = {}; this.info = { render: { calls: 0, triangles: 0 }, memory: { textures: 0 }, programs: [], autoReset: true, reset() {} };
        return new Proxy(this, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : () => undefined }); }
      getPixelRatio() { return 1; } getSize(v) { return (v ?? new Vector2()).set(390, 844); } getDrawingBufferSize(v) { return (v ?? new Vector2()).set(390, 844); }
      getContext() { return new Proxy({}, { get: () => () => null }); } getRenderTarget() { return null; } async compileAsync() {} getClearColor(c) { return c; } getClearAlpha() { return 1; }
    }
    void WebGLRenderTarget;`,
  Environment: `import * as THREE from 'three';
    export class Environment { constructor() { this.grip = 1; this.wet = 0; this.visibility = 1; this.daylight = 1; this.saturation = 1; this.sun = new THREE.DirectionalLight(); this.sun.shadow = { map: null, mapSize: { x: 1, y: 1 } }; this.hemi = new THREE.HemisphereLight(); this.sunDir = new THREE.Vector3(0, 1, 0);
        for (const k of ['sky','stars','mountains','clouds','lampRing','mapSky']) this[k] = new THREE.Object3D();
        return new Proxy(this, { get: (t, k) => k in t ? t[k] : () => (k === 'tempF' ? 70 : k === 'clockText' ? '' : k === 'currentWeather' ? 'clear' : undefined), set: (t, k, v) => (t[k] = v, true) }); } }`,
  PlayerCar: `import * as THREE from 'three';
    export class PlayerCar { constructor() { for (const k of ['root','eye','hood','rear','body']) this[k] = new THREE.Object3D(); this.eyeNudge = new THREE.Vector3(); this.seatFov = [0, 0]; this.seatPitchL = 0; this.clusterInView = false; this.beams = []; this.cabinMirror = new Proxy({}, { get: () => () => undefined });   // (its middle mirror takes every call too)
        return new Proxy(this, { get: (t, k) => k in t ? t[k] : () => undefined, set: (t, k, v) => (t[k] = v, true) }); } }`,
  Roads: `import * as THREE from 'three';
    export class Roads { constructor() { this.group = new THREE.Group(); this.count = 0; this.activeLamps = []; return new Proxy(this, { get: (t, k) => k in t ? t[k] : () => (k === 'gantryAt' ? null : 0) }); } }`,
  Terrain: `import * as THREE from 'three';
    export class Terrain { constructor() { this.group = new THREE.Group(); this.count = 0; this.left = 0; return new Proxy(this, { get: (t, k) => k in t ? t[k] : () => 0 }); } }`,
};

function pretendBrowser(reduced = false) {
  const store = new Map(), nothing = () => undefined;
  const ctx2d = () => new Proxy({ canvas: null, measureText: (s) => ({ width: String(s).length * 8 }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop: nothing }), createRadialGradient: () => ({ addColorStop: nothing }), createPattern: () => null }, { get: (t, k) => k in t ? t[k] : nothing, set: () => true });
  const element = (tag = 'div') => {
    const e = new EventTarget();
    return Object.assign(e, { tagName: tag.toUpperCase(), style: { setProperty: nothing }, dataset: {}, classList: { add: nothing, remove: nothing, toggle: nothing }, children: [], width: 390, height: 844, clientWidth: 390, clientHeight: 844, parentElement: null,
      setAttribute: nothing, removeAttribute: nothing, appendChild: nothing, append: nothing, remove: nothing, closest: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }), getContext: () => ctx2d(), toDataURL: () => '' });
  };
  const doc = Object.assign(new EventTarget(), { createElement: element, createElementNS: (_n, t) => element(t), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, documentElement: element('html'), body: element('body'), head: element('head'), fonts: { ready: Promise.resolve(), load: async () => [], add: nothing }, hidden: false, activeElement: null });
  const win = new EventTarget();
  Object.assign(globalThis, {
    window: globalThis, document: doc, innerWidth: 390, innerHeight: 844, devicePixelRatio: 1,
    addEventListener: win.addEventListener.bind(win), removeEventListener: win.removeEventListener.bind(win), dispatchEvent: win.dispatchEvent.bind(win),
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } },
    sessionStorage: { getItem: () => null, setItem: nothing, removeItem: nothing },
    location: { search: '', href: 'http://localhost/', protocol: 'http:', host: 'localhost', origin: 'http://localhost', pathname: '/' },
    requestAnimationFrame: () => 0, cancelAnimationFrame: nothing, matchMedia: (q) => ({ matches: reduced && /reduced-motion/.test(q), addEventListener: nothing, removeEventListener: nothing }),
    Image: class { set src(_v) { /* no pictures */ } }, HTMLElement: class {}, HTMLCanvasElement: class {}, Path2D: class {}, getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  try { Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'node', getGamepads: () => [], hardwareConcurrency: 4 } }); } catch { /* node's own will do */ }
  return store;
}

/** the game, ready on its menu. `extra`: more exports for the bundle (TypeScript source lines); `reduced`: the reader asks for reduced motion; `define`: build constants */
export async function headlessGame({ settings = {}, extra = '', root = process.cwd(), reduced = false, define = {} } = {}) {
  const real = createRequire(root + '/package.json').resolve('three').replace(/build.three\.cjs$/, 'build/three.module.js');
  const out = await build({
    stdin: { resolveDir: root, contents: `
      export { Game } from './src/game/Game';
      export { defaults, loadSettings } from './src/game/settings';
      export { Traffic } from './src/game/traffic/Traffic';
      export { SPEC } from './src/game/vehicle/Physics';
      export { ORIGIN } from './src/game/world/Path';
      export { CARS } from './src/game/cars';
      ${extra}` },
    bundle: true, write: false, platform: 'node', format: 'esm', logLevel: 'error', define: { 'import.meta.env': '{}', ...define },
    loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.css': 'empty', '.m4a': 'empty', '.mp3': 'empty', '.woff2': 'empty', '.glb': 'empty', '.svg': 'empty' },
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    plugins: [{ name: 'headless', setup(b) {
      b.onResolve({ filter: /^three$/ }, (a) => a.importer.includes('stub:') || a.namespace === 'stub' && a.importer === 'three' ? null : { path: 'three', namespace: 'stub' });
      b.onResolve({ filter: /^three-real$/ }, () => ({ path: real }));
      b.onResolve({ filter: /\/(Environment|PlayerCar|Roads|Terrain)$/ }, (a) => /src.game\/(Game|vehicle|env|world)/.test(a.importer) ? { path: a.path.split('/').pop(), namespace: 'stub' } : null);
      b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: STUBS[a.path], loader: 'js', resolveDir: root }));
      b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: new URL(a.path.slice(0, -4), 'file://' + a.resolveDir + '/').pathname, namespace: 'raw' }));
      b.onLoad({ filter: /.*/, namespace: 'raw' }, async (a) => ({ contents: await readFile(a.path, 'utf8'), loader: 'text' }));
    } }],
  });
  const store = pretendBrowser(reduced);
  const { writeFile, mkdir } = await import('node:fs/promises');
  const dir = root + '/tests/out/headless'; await mkdir(dir, { recursive: true });
  const file = `${dir}/game-${process.pid}${reduced ? '-still' : ''}.mjs`; await writeFile(file, out.outputFiles[0].contents);
  const M = await import('file://' + file);
  (await import('node:fs/promises')).rm(file, { force: true });
  return { M, store, settings, source: out.outputFiles[0].text };
}
