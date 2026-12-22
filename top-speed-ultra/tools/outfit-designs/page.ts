import * as THREE from 'three';
import { buildPerson } from '../../src/onfoot/people';
import { castPerson } from '../../src/onfoot/cast';
import { facesReady } from '../../src/onfoot/blocky';
(window as any).shoot = async (o: any) => {
  const r = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true, preserveDrawingBuffer: true, alpha: true });
  r.setPixelRatio(2); r.setSize(o.w, o.h); r.toneMapping = THREE.ACESFilmicToneMapping; r.setScissorTest(true); r.setClearColor(0, 0);
  const s = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xf4f6ff, 0x3a3640, 1.2));
  const key = new THREE.DirectionalLight(0xfff2e4, 2.2); key.position.set(1.5, 3, 3); s.add(key); const rim = new THREE.DirectionalLight(0xbfd8ff, 1.3); rim.position.set(-2.5, 2, -2.5); s.add(rim);
  const pw = o.w / o.cols, ph = o.h / Math.ceil(o.figs.length / o.cols), out: any[] = [];
  const ps = o.figs.map((f: any) => { const p = buildPerson({ ...castPerson(f.id), quality: 'phone', lod: f.lod ?? 0, wardrobe: { slots: {}, fits: {}, design: f.design, fit: f.fit } } as any); p.play('idle'); for (let i = 0; i < 40; i++) p.update(1 / 30); return p; });
  await facesReady?.(); await new Promise((q) => setTimeout(q, 600));
  ps.forEach((p: any, i: number) => { const f = o.figs[i], g = new THREE.Group(); g.add(p.group); s.add(g); g.rotation.y = f.turn; p.update(0.001);
    const h = p.options.body.height * 1.14, cam = new THREE.PerspectiveCamera(24, pw / ph, 0.05, 30), z = o.zoom ?? 1; cam.position.set(0, h * 0.58, (h * 2.62) / z); cam.lookAt(0, h * 0.475, 0);
    ps.forEach((q: any) => (q.group.visible = q === p)); const x = (i % o.cols) * pw, y = o.h - ph * (1 + Math.floor(i / o.cols)); r.setViewport(x, y, pw, ph); r.setScissor(x, y, pw, ph); r.render(s, cam); out.push(p.stats()); });
  return out;
};
