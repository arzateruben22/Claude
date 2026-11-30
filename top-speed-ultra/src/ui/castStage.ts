// The character picker's live turntable (src/ui/CastPicker.tsx): the selected character, built by the people builder
// from the cast catalog (src/onfoot/cast.ts), turning slowly on a small stage of its own. Loaded only when the picker
// opens (a dynamic import, so the game's boot doesn't carry the builder), and released when it closes.
// Phone-cheap: the patio-distance body (LOD 1, one draw call) shows at once; the close-up body (LOD 0, the builder's
// phone quality) replaces it a moment later. One renderer, one person at a time; the previous one is disposed.
import * as THREE from 'three';
import { buildPerson, Person } from '../onfoot/people';
import { castPerson, crowdPerson, CastId, CAST_IDS, CAST, CAST_PACK } from '../onfoot/cast';
import { packUnlocked, packOwned, packTestOffered, packOffer } from '../game/castPack';
import { saleState, skuById, forSale } from '../store/catalog';
import { buildCastPerson, preloadCastGlb, glbTierFor, glbCastOn, warmCastGlb, castGlbReport } from '../onfoot/castGlb';
import { deviceClass } from '../game/render/budget';

export interface Stage { show(id: CastId): void; dispose(): void; readonly state: { id: string | null; lod: number; tris: number; ms: number; turn: number; hold: number | null; glb: string | null;
  /** for the checks: the GLB cast's report, a bone's place on the stage (metres), and an animation to play */
  glbReport(): unknown; bone(name: string): number[] | null; play(anim: 'idle' | 'walk' | 'sit' | 'talk'): void } }

export function castStage(canvas: HTMLCanvasElement, quality: 'phone' | 'high' = 'phone'): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xf4f6ff, 0x3a3640, 1.1));
  const key = new THREE.DirectionalLight(0xfff2e4, 2.1); key.position.set(1.5, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 1.0); rim.position.set(-2.5, 2, -2.5); scene.add(rim);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08 }));
  disc.rotation.x = -Math.PI / 2; scene.add(disc);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 30);
  const turn = new THREE.Group(); scene.add(turn);
  // (fifth pass, 2026-11-16) this canvas has an alpha channel (the page shows round the figure). A material drawn with
  // alpha-to-coverage (the hair's strand cards and feathered edges) writes its own alpha there, so the page showed through
  // the hair as see-through holes over the face. On this stage those materials are cut by their alpha test alone and
  // write an opaque pixel
  const opaque = (p: Person) => p.group.traverse((m) => {
    const mat = (m as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) if (x.alphaToCoverage) { x.alphaToCoverage = false; x.needsUpdate = true; }
  });
  // (turn: the turntable's angle in radians, 0 = facing the camera; hold: a test sets it to stop the turntable at that
  // angle, null turns as usual. The picker's regression grab uses both)
  // (glb: the GLB character's asset key while the authored character is on the stage, src/onfoot/castGlb.ts; null for the code-built one)
  let person: Person | null = null, raf = 0, last = performance.now(), upgrade = 0, dead = false;
  const state = { id: null as string | null, lod: -1, tris: 0, ms: 0, turn: 0, hold: null as number | null, glb: null as string | null,
    glbReport: () => ({ ...castGlbReport(), person: person?.group.userData.glbInfo ?? null }),
    bone: (name: string) => { const b = person?.group.getObjectByName(name); if (!b) return null; person!.group.updateMatrixWorld(true); const v = person!.group.worldToLocal(b.getWorldPosition(new THREE.Vector3())); return [v.x, v.y, v.z]; },
    play: (anim: 'idle' | 'walk' | 'sit' | 'talk') => { person?.play(anim); } };
  // reduced motion: the character stands still, three-quarter on, instead of turning
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const size = () => {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 400;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const frame = (t: number) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    // (repair, 2026-11-16) never a negative step: a rAF timestamp is the frame's start and can be EARLIER than the
    // performance.now() taken when the stage was made (by a whole frame on a slow device). A negative dt turned the face's
    // smoothing gain 1 - exp(-dt * 22) into a large negative number, so the morph weights blew up: the mouth opened on the
    // teeth and the face folded away behind the hair for the next few seconds (the judges' picker frame at 390x844)
    const dt = Math.max(0, Math.min(0.05, (t - last) / 1000)); last = t;
    if (state.hold !== null) turn.rotation.y = state.hold; else if (!still) turn.rotation.y += dt * 0.5;
    state.turn = turn.rotation.y % (2 * Math.PI);
    person?.update(dt);
    renderer.render(scene, camera);
  };
  const show = (id: CastId) => {
    if (state.id === id) return;
    clearTimeout(upgrade);
    if (person) { turn.remove(person.group); person.dispose(); person = null; }
    const t0 = performance.now();
    const p = buildPerson({ ...castPerson(id), quality, lod: 1 });
    opaque(p);
    p.play('idle');
    turn.add(p.group); person = p;
    turn.rotation.y = 0.45;            // a new pick starts facing you, three-quarter on
    const h = p.options.body.height;
    camera.position.set(0, h * 0.62, h * 2.35); camera.lookAt(0, h * 0.52, 0);
    Object.assign(state, { id, lod: 1, tris: p.stats().tris, ms: Math.round(performance.now() - t0), glb: null });
    // the close-up body a moment later (it takes a few seconds on a phone: the patio body stays up meanwhile)
    upgrade = window.setTimeout(() => {
      if (dead || person !== p) return;
      const t1 = performance.now();
      p.setLod(0);
      opaque(p);
      Object.assign(state, { lod: 0, tris: p.stats().tris, ms: Math.round(performance.now() - t1) });
    }, 400);
  };
  // (2026-11-30, the GLB cast behind its flag, off by default) the authored character takes the code-built one's place
  // once its file has loaded, its textures are on the GPU and its shaders are compiled; until then, and if anything
  // fails, the code-built character stays, exactly as without the flag
  const showCodeBuilt = show;
  const showWithGlb = (id: CastId) => {
    const was = state.id;
    showCodeBuilt(id);
    if (was === id || !glbCastOn()) return;
    const choice = glbTierFor(quality, deviceClass().phone), o = { ...castPerson(id), quality, lod: 0 as const };
    void preloadCastGlb(o, choice).then(async (ok) => {
      if (!ok || dead || state.id !== id) return;
      const g = buildCastPerson(o, choice);
      if (!g.group.userData.glb) { g.dispose(); return; }
      const t1 = performance.now();
      g.group.visible = false; turn.add(g.group);
      try { await warmCastGlb(renderer, g.group, camera, scene); } catch { /* shown without the warm-up */ }
      if (dead || state.id !== id) { turn.remove(g.group); g.dispose(); return; }
      clearTimeout(upgrade);
      if (person) { turn.remove(person.group); person.dispose(); }
      g.group.visible = true; g.play('idle'); person = g;
      Object.assign(state, { lod: 0, tris: g.stats().tris, ms: Math.round(performance.now() - t1), glb: String(g.group.userData.glb) });
    });
  };
  size();
  addEventListener('resize', size);
  raf = requestAnimationFrame(frame);
  return {
    show: showWithGlb, state,
    dispose() {
      dead = true; cancelAnimationFrame(raf); clearTimeout(upgrade); removeEventListener('resize', size);
      if (person) person.dispose();
      disc.geometry.dispose(); (disc.material as THREE.Material).dispose();
      renderer.dispose(); try { renderer.forceContextLoss(); } catch { /* fine */ }
    },
  };
}

/** the regression check's budget run (tests/regression.mjs, group 'cast'): each of the six built at the far, patio and
 *  close-up levels in the builder's phone quality, with its triangles, draw calls and build time at each */
export function castBudget(levels: (0 | 1 | 2)[] = [2, 1, 0], pack = false) {
  // (pack: the two pack characters instead of the six)
  return (pack ? CAST_PACK.identities.map((c) => c.id) : CAST_IDS).map((id) => {
    const t0 = performance.now();
    const p = buildPerson({ ...castPerson(id), quality: 'phone', lod: levels[0] });
    const rows: Record<string, { tris: number; calls: number; ms: number; face: number }> = {};
    // (2026-11-16) face: the triangles of the face's features laid on a coarse level's own mesh (person.ts coarseFace; 0 at LOD 0, whose face is its own meshes)
    const face = (l: number) => { let n = 0; p.group.traverse((o) => { if (o.name === 'lod' + l) n = Number(o.userData.faceTris ?? 0); }); return n; };
    rows[levels[0]] = { ...pick(p.stats()), ms: Math.round(performance.now() - t0), face: face(levels[0]) };
    for (const l of levels.slice(1)) { const t1 = performance.now(); p.setLod(l); rows[l] = { ...pick(p.stats()), ms: Math.round(performance.now() - t1), face: face(l) }; }
    p.dispose();
    return { id, height: p.options.body.height, ...rows };
  });
}
const pick = (s: { tris: number; calls: number }) => ({ tris: s.tris, calls: s.calls });
/** the catalog as the checks see it: each character's id, unlock category, skin and arms; the future pack's scaffold */
/** (the pack: its identities, its store entry, and its lock as the saved settings `s` see it) */
export const castInfo = (s: { packTest?: boolean } = {}) => ({ packIds: CAST_PACK.identities.map((c) => ({ id: c.id, ref: c.ref, unlock: c.unlock, presentation: c.presentation, skin: c.look.skin, arms: c.arms, height: c.body.height })), lock: { unlocked: packUnlocked(s), owned: packOwned(), testOffered: packTestOffered(), offer: packOffer(), price_cents: skuById(CAST_PACK.sku)?.price_cents ?? null }, cast: CAST.map((c) => ({ id: c.id, ref: c.ref, unlock: c.unlock, presentation: c.presentation, skin: c.look.skin, arms: c.arms, height: c.body.height,
  // (2026-11-15) what the looks check reads: the hair, the facial hair, the wardrobe's kinds and colours, the accessories
  hair: c.look.hair, facialHair: c.look.facialHair, acc: c.wardrobe.acc, wear: { top: c.wardrobe.top, outer: c.wardrobe.outer, bottom: c.wardrobe.bottom, shoes: c.wardrobe.shoes }, fat: c.body.fat, sheets: c.sheets })),
  // (2026-11-15) crowd members built on 01 (slots 0, 6, 12, ...): they follow his new appearance, with the tints' variety
  crowd01: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const o = crowdPerson(500 + k * 13, k * 6); return { name: o.name, hair: o.look.hair, facialHair: o.look.facialHair, cap: o.acc.cap ?? null, capMark: o.acc.capMark ?? null, kinds: o.outfit.map((g) => g.kind), top: o.outfit[0].color }; }), pack: { ...CAST_PACK, identities: CAST_PACK.identities.map((c) => c.id), inCatalog: !!skuById(CAST_PACK.sku), onSale: saleState(skuById(CAST_PACK.sku)!).ok, listed: forSale().some((s) => s.sku === CAST_PACK.sku) } });
