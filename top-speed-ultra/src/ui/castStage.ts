// The character picker's live turntable (src/ui/CastPicker.tsx): the selected character, built by the people builder
// from the cast catalog (src/onfoot/cast.ts), turning slowly on a small stage of its own. Loaded only when the picker
// opens (a dynamic import, so the game's boot doesn't carry the builder), and released when it closes.
// Phone-cheap: the patio-distance body (LOD 1, one draw call) shows at once; the close-up body (LOD 0, the builder's
// phone quality) replaces it a moment later. One renderer, one person at a time; the previous one is disposed.
import * as THREE from 'three';
import { saved, tierOf, type Selection, type Tier } from '../ultra/wardrobe/outfits';
import { buildPerson, Person } from '../onfoot/people';
import { castPerson, crowdPerson, CastId, CAST_IDS, CAST, CAST_PACK, CASE_CAST, CROWD_CAST } from '../onfoot/cast';
import { packUnlocked, packOwned, packTestOffered, packOffer, caseUnlocked } from '../game/castPack';
import { saleState, skuById, forSale } from '../store/catalog';
import { LUNA } from '../ultra/rules';

export interface Stage { show(id: CastId, selection?:Selection): void; skip():void; rotate():void; closer(on:boolean):void; dispose(): void; readonly state: { id: string | null; lod: number; tris: number; ms: number; turn: number; hold: number | null; settled:boolean; effect:string; close:number } }

// The light and the camera's entrance for each rarity: quiet at Common, more at each step. rim: the light behind; floor: the
// disc's colour and strength; from: how close the camera starts (1: chest and head) before it draws back to the whole look
const SHOW: Record<Tier | 'none', { key: number; rim: number; rimI: number; side: number; sideI: number; floor: number; floorA: number; from: number }> = {
  none: { key: 2.1, rim: 0xbfd8ff, rimI: 1, side: 0xffffff, sideI: 0, floor: 0xffffff, floorA: 0.08, from: 0 },
  common: { key: 2.2, rim: 0xd8e4f2, rimI: 1.1, side: 0xffffff, sideI: 0, floor: 0xffffff, floorA: 0.08, from: 0 },
  rare: { key: 2.3, rim: 0x8fc4ff, rimI: 1.8, side: 0x5aa2ff, sideI: 0.5, floor: 0x5aa2ff, floorA: 0.16, from: 0.3 },
  epic: { key: 2.3, rim: 0xc79bff, rimI: 2.4, side: 0xb05cff, sideI: 0.9, floor: 0xb179ff, floorA: 0.22, from: 0.6 },
  silverline: { key: 2.2, rim: 0xc8f2ff, rimI: 2.4, side: 0x9fe8ff, sideI: 0.7, floor: 0xbfeeff, floorA: 0.22, from: 0.7 },
  nightfall: { key: 2.5, rim: 0xffb9a0, rimI: 2.4, side: 0xff8fb8, sideI: 0.8, floor: 0xe89bb4, floorA: 0.22, from: 0.7 },
  ultra: { key: 2.7, rim: 0xffe2ad, rimI: 3, side: 0x8affea, sideI: 0.9, floor: 0xf5c878, floorA: 0.3, from: 1 },
};

export function castStage(canvas: HTMLCanvasElement, quality: 'phone' | 'high' = 'phone'): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xf4f6ff, 0x3a3640, 1.1));
  const key = new THREE.DirectionalLight(0xfff2e4, 2.1); key.position.set(1.5, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 1.0); rim.position.set(-2.5, 2, -2.5); scene.add(rim);
  const side = new THREE.DirectionalLight(0xffffff, 0); side.position.set(3, 1.2, -1.2); scene.add(side);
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
  const state = { id: null as string | null, lod: -1, tris: 0, ms: 0, turn: 0, hold: null as number | null, settled:true, effect:'', close:0 };
  // the camera between the whole look (0) and the chest and head (1): `goal` is where it is going
  let goal = 0, far = { y: 1, at: 1, z: 3 }, near = far;
  const aim = () => {
    const k = state.close, m = (a: number, b: number) => a + (b - a) * k;
    camera.position.set(0, m(far.y, near.y), m(far.z, near.z)); camera.lookAt(0, m(far.at, near.at), 0);
  };
  // (2026-12-22) the turntable rests with the character facing you: as it opens or a new one is picked, and once each
  // time round. It used to turn from the first frame, and was side-on about two seconds after the page opened
  const FRONT = 0.45, REST = 6;
  let rest = REST;
  let person: Person | null = null, raf = 0, last = performance.now(), upgrade = 0, dead = false;
  // reduced motion: the character stands still, three-quarter on, instead of turning
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let lookKey = '', cue = 0, preview = false;
  const skip = () => { state.settled = true; state.close = goal; aim(); person?.signature?.(true,1200); };
  let replayTier = '';
  const key3 = (L: typeof SHOW['none']) => {
    key.intensity = L.key; rim.color.set(L.rim); rim.intensity = L.rimI; side.color.set(L.side); side.intensity = L.sideI;
    const m = disc.material as THREE.MeshBasicMaterial; m.color.set(L.floor); m.opacity = L.floorA;
  };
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
    if (state.hold !== null) turn.rotation.y = state.hold; else if (!still && (!preview || state.settled)) {
      if (rest > 0) rest -= dt;
      else if ((turn.rotation.y += dt * (preview ? 0.35 : 0.5)) >= FRONT + 2 * Math.PI) { turn.rotation.y = FRONT; rest = REST; }
    }
    state.turn = turn.rotation.y % (2 * Math.PI);
    if (!still) person?.update(state.hold === null ? dt : 0);
    if (!state.settled) {
      const ms = Math.max(0,t-cue);
      if (ms >= 1200) { state.settled = true; person?.signature?.(true,1200); } else person?.signature?.(true,ms);
    }
    if (state.close !== goal) {
      state.close = still || Math.abs(state.close - goal) < 0.002 ? goal : state.close + (goal - state.close) * (1 - Math.exp(-dt * 3.2));
      aim();
    }
    renderer.render(scene, camera);
  };
  let topShown = '';
  const show = (id: CastId, selection?:Selection) => {
    const wardrobe = selection ?? saved(id);
    const key = JSON.stringify([id,!!selection,wardrobe]);
    if (key === lookKey) return;
    const replay = !preview || state.id !== id || !state.effect || topShown !== wardrobe.slots.top + '/' + wardrobe.fits.top;
    topShown = wardrobe.slots.top + '/' + wardrobe.fits.top;
    lookKey = key; preview = !!selection;
    size();
    clearTimeout(upgrade);
    if (person) { turn.remove(person.group); person.dispose(); person = null; }
    const t0 = performance.now();
    const p = buildPerson({ ...castPerson(id), quality, lod: 1, wardrobe, wardrobePreview:preview });
    opaque(p);
    p.play('idle');
    turn.add(p.group); person = p;
    state.effect = p.group.userData.signature ?? '';
    state.settled = still || !preview || !state.effect || !replay;
    cue = performance.now();
    if (!state.settled) p.signature?.(true,0);
    const tier = tierOf(wardrobe) ?? 'none', L = SHOW[tier];
    key3(L);
    if (preview && replayTier !== tier) { state.close = still ? goal : Math.max(goal, L.from); }
    replayTier = preview ? tier : ''; if (!preview) { goal = 0; state.close = 0; }
    turn.rotation.y = FRONT; rest = REST;   // a new pick starts facing you, three-quarter on
    // (2026-12-07) a blocky figure's hair and cap stand up to a tenth above its height: framed with them
    const h = p.options.body.height * (p.group.userData.blocky ? 1.08 : 1);
    const body = p.group.getObjectByName('lod1') as THREE.Mesh | undefined;
    if (p.group.userData.realChad) {
      // Frame the fitted 1.88 m actor at the same margin as a wardrobe preview.
      far = { y: h * 0.58, at: h * 0.50, z: h * 2.6 };
    } else if (body && (preview || Object.keys(wardrobe.slots).length)) {
      // Centre the actual fit from soles to headwear. The old head-biased
      // camera cropped the toes, especially in a tall crown and at 3/4.
      // (as it ends up: an Ultra's crown is still rising on the first frame, and the camera would cut it off)
      if (!state.settled) p.signature?.(true,1200);
      body.geometry.computeBoundingBox();
      if (!state.settled) p.signature?.(true,0);
      const bounds = body.geometry.boundingBox!;
      const height = bounds.max.y - bounds.min.y, centre = (bounds.max.y + bounds.min.y)/2;
      far = { y: centre + height * 0.08, at: centre, z: height * 2.6 };
    } else {
      far = { y: h * 0.62, at: h * 0.52, z: h * 2.35 };
    }
    near = { y: h * 0.74, at: h * 0.7, z: h * 1.3 };
    aim();
    Object.assign(state, { id, lod: 1, tris: p.stats().tris, ms: Math.round(performance.now() - t0) });
    // the close-up body a moment later (it takes a few seconds on a phone: the patio body stays up meanwhile)
    upgrade = window.setTimeout(() => {
      if (dead || person !== p) return;
      const t1 = performance.now();
      p.setLod(0);
      opaque(p);
      Object.assign(state, { lod: 0, tris: p.stats().tris, ms: Math.round(performance.now() - t1) });
    }, 400);
  };
  size();
  addEventListener('resize', size);
  raf = requestAnimationFrame(frame);
  return {
    show, state, skip, rotate() { turn.rotation.y += Math.PI / 2; }, closer(on) { goal = on ? 1 : 0; if (still) { state.close = goal; aim(); } },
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
    const rows: Record<string, { tris: number; calls: number; ms: number; face: number; decal: number }> = {};
    // (2026-11-16) face: the triangles of the face's features laid on a coarse level's own mesh (person.ts coarseFace; 0 at LOD 0, whose face is its own meshes)
    // (2026-12-07, the blocky cast) decal: the vertices of the head's front that carry the face decal (blocky/person.ts), at every level
    const face = (l: number) => { let n = 0; p.group.traverse((o) => { if (o.name === 'lod' + l) n = Number(o.userData.faceTris ?? 0); }); return n; };
    const decal = (l: number) => { let n = 0; p.group.traverse((o) => { if (o.name === 'lod' + l) n = Number(o.userData.faceDecal ?? 0); }); return n; };
    rows[levels[0]] = { ...pick(p.stats()), ms: Math.round(performance.now() - t0), face: face(levels[0]), decal: decal(levels[0]) };
    for (const l of levels.slice(1)) { const t1 = performance.now(); p.setLod(l); rows[l] = { ...pick(p.stats()), ms: Math.round(performance.now() - t1), face: face(l), decal: decal(l) }; }
    p.dispose();
    return { id, height: p.options.body.height, blocky: !!p.group.userData.blocky, ...rows };
  });
}
const pick = (s: { tris: number; calls: number }) => ({ tris: s.tris, calls: s.calls });
/** the catalog as the checks see it: each character's id, unlock category, skin and arms; the future pack's scaffold */
/** (the pack: its identities, its store entry, and its lock as the saved settings `s` see it) */
export const castInfo = (s: { packTest?: boolean } = {}) => ({ caseIds: LUNA.on ? CASE_CAST.map((c) => ({ id: c.id, ref: c.ref, unlock: c.unlock, owned: caseUnlocked(c.id) })) : [], packIds: CAST_PACK.identities.map((c) => ({ id: c.id, ref: c.ref, unlock: c.unlock, presentation: c.presentation, skin: c.look.skin, arms: c.arms, height: c.body.height })), lock: { unlocked: packUnlocked(s), owned: packOwned(), testOffered: packTestOffered(), offer: packOffer(), price_cents: skuById(CAST_PACK.sku)?.price_cents ?? null }, cast: CAST.map((c) => ({ id: c.id, ref: c.ref, unlock: c.unlock, presentation: c.presentation, skin: c.look.skin, arms: c.arms, height: c.body.height,
  // (2026-11-15) what the looks check reads: the hair, the facial hair, the wardrobe's kinds and colours, the accessories
  hair: c.look.hair, facialHair: c.look.facialHair, acc: c.wardrobe.acc, wear: { top: c.wardrobe.top, outer: c.wardrobe.outer, bottom: c.wardrobe.bottom, shoes: c.wardrobe.shoes }, fat: c.body.fat, sheets: c.sheets })),
  // (2026-11-15) crowd members built on 01 (slots 0, 6, 12, ...): they follow his new appearance, with the tints' variety
  crowd01: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const o = crowdPerson(500 + k * 13, k * CROWD_CAST.length);   // (the slots that draw 01: the crowd is the eight characters since 2026-12-01)
 return { name: o.name, hair: o.look.hair, facialHair: o.look.facialHair, cap: o.acc.cap ?? null, capMark: o.acc.capMark ?? null, kinds: o.outfit.map((g) => g.kind), top: o.outfit[0].color }; }), pack: { ...CAST_PACK, identities: CAST_PACK.identities.map((c) => c.id), inCatalog: !!skuById(CAST_PACK.sku), onSale: saleState(skuById(CAST_PACK.sku)!).ok, listed: forSale().some((s) => s.sku === CAST_PACK.sku) } });
