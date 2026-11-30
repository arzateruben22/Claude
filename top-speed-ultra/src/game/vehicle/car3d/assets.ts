// Where the GLB car's bytes come from, and how they are read without holding a frame.
//
// The export pipeline (control/hypercar/phase5) writes public/car3d/manifest.json and one .glb per tier. Two homes:
//  - the single-file page (dist/top-speed-ultra.html, dist/artifact.html): scripts/single-file.mjs puts the manifest in
//    <script type="application/json" id="car3d-manifest"> and each file, base64, in an inert
//    <script type="application/octet-stream" id="car3d:<file>">. Inert data blocks are never parsed as JavaScript, cost
//    nothing at boot, and need no network: the page still opens from disk and inside the artifact viewer's sandbox.
//  - the dev server and a hosted multi-file build: ./car3d/manifest.json and ./car3d/<file>, fetched (HTTP cache).
// A build with neither has no GLB car: the flag does nothing there.
//
// Reading: base64 is decoded in slices of SLICE characters with a yield to the event loop between them (a 1.2 MB file
// is 7 slices of under 2 ms each on a phone), so the decode never shows as a long task. The bytes are not kept: the
// inline block (or the HTTP cache) is the cache, and a second load decodes again.
import type { Car3dTier } from './budget';

export interface Car3dLod { tier: Car3dTier; file: string; bytes: number; tris?: number; sha256?: string }
export interface Car3dManifest { v: number; car: string; built?: string; source?: string; lods: Car3dLod[] }

const SLICE = 262144;                                            // base64 characters a slice (a multiple of 4): 192 KB of bytes
export const yieldTask = (): Promise<void> => {
  const s = (globalThis as unknown as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return s?.yield ? s.yield() : new Promise((res) => setTimeout(res, 0));
};

const inline = (id: string): string | null => {
  if (typeof document === 'undefined') return null;
  const el = document.getElementById(id);
  return el ? el.textContent : null;
};
const hosted = () => typeof location !== 'undefined' && /^https?:$/.test(location.protocol);

let manifest: Promise<Car3dManifest | null> | null = null;
/** the asset this build carries, or null (asked once) */
export function car3dManifest(): Promise<Car3dManifest | null> {
  return (manifest ??= (async () => {
    const check = (m: unknown): Car3dManifest | null => {
      const x = m as Car3dManifest | null;
      return x && x.v === 1 && typeof x.car === 'string' && Array.isArray(x.lods) && x.lods.every((l) => typeof l.file === 'string' && /^[\w.-]+\.glb$/.test(l.file) && (l.tier === 0 || l.tier === 1 || l.tier === 2)) ? x : null;
    };
    try {
      const text = inline('car3d-manifest');
      if (text) return check(JSON.parse(text));
      if (!hosted()) return null;
      const r = await fetch('./car3d/manifest.json', { cache: 'no-cache' });
      // (a host that answers every path with its index page returns HTML here: not JSON, so no asset)
      if (!r.ok || !/json/.test(r.headers.get('content-type') ?? '')) return null;
      return check(await r.json());
    } catch { return null; }
  })());
}

export interface BytesLog { ms: number; slices: number; sliceMaxMs: number; from: 'inline' | 'fetch' }
/** one tier's file as bytes; `log` takes how long it took and the longest slice */
export async function car3dBytes(lod: Car3dLod, log?: BytesLog): Promise<ArrayBuffer> {
  const t0 = performance.now();
  const b64 = inline('car3d:' + lod.file);
  if (b64 === null) {
    if (!hosted()) throw new Error(`no inline block for ${lod.file}, and the page has no server to fetch it from`);
    const r = await fetch('./car3d/' + lod.file, { cache: 'force-cache' });
    if (!r.ok) throw new Error(`${lod.file}: HTTP ${r.status}`);
    const buf = await r.arrayBuffer();
    if (log) Object.assign(log, { ms: performance.now() - t0, slices: 0, sliceMaxMs: 0, from: 'fetch' });
    return buf;
  }
  const n = b64.length, pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  if (n % 4) throw new Error(`${lod.file}: the inline block is not base64`);
  const out = new Uint8Array((n / 4) * 3 - pad);
  let o = 0, slices = 0, worst = 0;
  for (let i = 0; i < n; i += SLICE) {
    const t = performance.now();
    const bin = atob(b64.slice(i, Math.min(n, i + SLICE)));
    for (let k = 0; k < bin.length; k++) out[o++] = bin.charCodeAt(k);
    worst = Math.max(worst, performance.now() - t); slices++;
    await yieldTask();
  }
  if (lod.bytes && out.length !== lod.bytes) throw new Error(`${lod.file}: ${out.length} bytes, the manifest says ${lod.bytes}`);
  if (log) Object.assign(log, { ms: performance.now() - t0, slices, sliceMaxMs: worst, from: 'inline' });
  return out.buffer;
}
