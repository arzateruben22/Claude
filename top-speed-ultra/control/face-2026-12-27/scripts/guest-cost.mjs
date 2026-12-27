// The guests' face sheet made and sent to the graphics card, v116's code and today's (first the steps at the top of slices.mjs).
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const run = async (guests) => { const p = await b.newPage(); await p.goto('http://127.0.0.1:5301/src/onfoot/blocky/spec.ts');
  const r = await p.evaluate(async (guests) => {
    const G = await import('/src/onfoot/blocky/' + guests), gl = document.createElement('canvas').getContext('webgl2'), px = new Uint8Array(4); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 12, gl.SRGB8_ALPHA8, 2048, G.SHEET_H); const fin = () => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); fin();
    const a = performance.now(), s = G.guestSheet(), m = performance.now(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.image); fin(); const z = performance.now();
    return `made ${(m - a).toFixed(1)}, sent ${(z - m).toFixed(1)}, together ${(z - a).toFixed(1)} ms`;
  }, guests); await p.close(); return r; };
for (let k = 0; k < 6; k++) { console.log('v116 ', await run('guest-faces-was.ts')); console.log('today', await run('guest-faces.ts')); }
await b.close();
