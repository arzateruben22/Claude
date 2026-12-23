// The filler atlas and the cards (PROJECT_OC_SPORTS_BAR.md, "Fillers": "How they're drawn", "The atlas", "Building
// it"; "Cards for live people"). Fillers, held guests, live people past the preset's mesh count from outside, and anyone
// whose body isn't built yet are drawn as one InstancedMesh of camera-facing quads (2 triangles each), with their blob
// shadows in one shared instanced blob mesh: 2 draw calls for everyone.
//   - (2026-12-21, "Everybody is somebody": until then everyone far off was the nearest-looking of eight people) each
//     person has cells of their own, painted from their own LOD 2 body: one unit a pose (seated, standing, cheering) of 5
//     directions, the other 3 of the 8 being mirror images. A unit is painted the first time that person is drawn as a
//     card in that pose and kept until its place is needed. Low: 2048 x 768 with 48 x 96 px cells, 67 units (no more memory than before, with
//     what the player's own face sheet gave back: blocky/faces.ts keepFaces); HD and
//     Ultra: 2048 x 2048 with 64 x 128 px cells, 102 units.
//   - Per instance: the position, the facing and the unit. The shader picks the direction cell from the camera's bearing.
//   - Each cell is painted at twice its size and filtered down (Lot 57's impostors, lot57/crowdview.ts, found a leg
//     two or three texels wide broke into specks otherwise).
//   - The cards' material is our own shader material (the Retro style, once it lands, leaves those alone).
// Both meshes set frustumCulled = false: their instances move and change count, so a bounding sphere computed once
// would cull them wrongly ("Never culled by a stale sphere").
import * as THREE from 'three';
import type { Person } from '../../people';
import type { ClipLayer } from '../../engine/sim/clips';

export const CARD = { w: 1.0, y0: -0.05, h: 2.0 };
export const DIRS = 5, POSES = 3;
export type CardPose = 0 | 1 | 2;          // seated, standing, cheering
export const SEATED: CardPose = 0, STANDING: CardPose = 1, CHEERING: CardPose = 2;

const VS = /* glsl */ `
attribute float iHead; attribute float iCell; attribute vec3 iTint;
uniform vec2 uCells; uniform vec2 uCellUv; uniform vec3 uCard;
varying vec2 vUv; varying vec3 vTint;
#include <fog_pars_vertex>
void main() {
  vec3 iPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  vec3 toCam = cameraPosition - iPos;
  vec2 d = normalize(toCam.xz + vec2(1e-5, 0.0));
  float rel = atan(d.x, d.y) - iHead;
  float a = mod(floor(rel / 6.2831853 * 8.0 + 0.5), 8.0);
  // the three directions past the back are the painted ones' mirror images
  float flip = step(4.5, a);
  float cell = iCell + mix(a, 8.0 - a, flip);
  vec3 right = vec3(d.y, 0.0, -d.x);
  vec3 p = iPos + right * (position.x * uCard.x) + vec3(0.0, uCard.y + position.y * uCard.z, 0.0);
  float col = mod(cell, uCells.x), row = floor(cell / uCells.x);
  vUv = (vec2(col, row) + vec2(mix(uv.x, 1.0 - uv.x, flip), uv.y)) * uCellUv;
  vTint = iTint;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv; varying vec3 vTint;
#include <fog_pars_fragment>
void main() {
  vec4 c = texture2D(uAtlas, vUv);
  if (c.a < 0.45) discard;
  gl_FragColor = vec4(c.rgb / max(c.a, 0.45) * vTint, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const SS = 2;
const DOWN_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DOWN_FS = /* glsl */ `uniform sampler2D tSrc; varying vec2 vUv; void main() { gl_FragColor = texture2D(tSrc, vUv); }`;

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  // hard-edged at the rim (Low's look is hard shadows: the blobs and the baked light), soft in the middle
  gr.addColorStop(0, 'rgba(0,0,0,0.8)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.86, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** one painted unit: whose, in which pose, the last frame it was painted or drawn (`used`), drawn and painted, and whether the mipmaps are still without it */
interface Unit { who: string; pose: CardPose; used: number; drawn: number; born: number; fresh: boolean }

export class Cards {
  readonly group = new THREE.Group();
  mesh: THREE.InstancedMesh; blobs: THREE.InstancedMesh;
  private rt: THREE.WebGLRenderTarget | null = null; private ss: THREE.WebGLRenderTarget | null = null;
  private cw = 48; private ch = 96; private cols = 1; private rows = 1;
  size = 0; sizeH = 0;
  private iHead: THREE.InstancedBufferAttribute; private iCell: THREE.InstancedBufferAttribute; private iTint: THREE.InstancedBufferAttribute;
  private mat: THREE.ShaderMaterial;
  private cap3: { scene: THREE.Scene; cam: THREE.OrthographicCamera };
  /** the person five times over, one a direction, side by side: their own body's geometry, material and skeleton, each
   *  drawn inside its own cell only (so five directions are one pass) */
  private strip: THREE.SkinnedMesh[] = []; private stripAt: THREE.Vector4[] = [];
  private down: THREE.Scene; private downMat: THREE.ShaderMaterial;
  private units: Unit[] = []; private byWho = new Map<string, [number, number, number]>();
  private frameN = 0; private mipsDue = false;
  /** the atlas itself (`made`: how many times it was started afresh), and what's painted in it and the cost since */
  readonly source = { quality: 'phone', size: 0, high: 0, cell: [0, 0] as [number, number], cap: 0, made: 0 };
  readonly work = { units: 0, painted: 0, evicted: 0, ms: 0, renders: 0 };
  private _m = new THREE.Matrix4(); private n = 0; private b = 0;
  constructor(private renderer: THREE.WebGLRenderer, readonly max = 160, readonly maxBlobs = 260) {
    this.group.name = 'people-cards'; this.group.userData.group = 'cards';
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.iHead = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.iCell = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.iTint = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    for (const a of [this.iHead, this.iCell, this.iTint]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iHead', this.iHead); g.setAttribute('iCell', this.iCell); g.setAttribute('iTint', this.iTint);
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uAtlas: { value: null }, uCells: { value: new THREE.Vector2(1, 1) }, uCellUv: { value: new THREE.Vector2(1, 1) }, uCard: { value: new THREE.Vector3(CARD.w, CARD.y0, CARD.h) } }]),
      vertexShader: VS, fragmentShader: FS, fog: true,
    });
    this.mesh = new THREE.InstancedMesh(g, this.mat, max); this.mesh.name = 'people-cards'; this.mesh.count = 0; this.mesh.frustumCulled = false;
    this.mesh.castShadow = false; this.mesh.receiveShadow = false; this.mesh.userData.group = 'cards';
    const bg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const bm = new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.blobs = new THREE.InstancedMesh(bg, bm, maxBlobs); this.blobs.name = 'people-blobs'; this.blobs.count = 0; this.blobs.frustumCulled = false; this.blobs.renderOrder = 2;
    this.blobs.castShadow = false; this.blobs.receiveShadow = false; this.blobs.userData.group = 'cards';
    this.group.add(this.mesh, this.blobs);
    // the painting set: an orthographic camera on the card, a sky-and-ground fill and a key light from the front
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xf4eee6, 0x5a5048, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(0.6, 1.4, 1.6); scene.add(key);
    const cam = new THREE.OrthographicCamera(-CARD.w * DIRS / 2, CARD.w * DIRS / 2, CARD.y0 + CARD.h, CARD.y0, 0.1, 20);
    cam.position.set(0, 0, 6); cam.lookAt(0, 0, 0);
    this.cap3 = { scene, cam };
    for (let a = 0; a < DIRS; a++) {
      const m = new THREE.SkinnedMesh(); m.bindMode = THREE.DetachedBindMode; m.frustumCulled = false; m.visible = false; m.name = 'card-' + a;
      m.position.x = (a - (DIRS - 1) / 2) * CARD.w; m.rotation.y = -(a / 8) * Math.PI * 2;
      const at = new THREE.Vector4(); this.stripAt.push(at); m.onBeforeRender = (r) => r.state.scissor(at);
      scene.add(m); this.strip.push(m);
    }
    this.downMat = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null } }, vertexShader: DOWN_VS, fragmentShader: DOWN_FS, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false });
    const dq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.downMat); dq.frustumCulled = false;
    this.down = new THREE.Scene(); this.down.add(dq);
  }
  /** the atlas for a people quality, empty (a change of quality repaints everyone from their new bodies) */
  reset(hi: boolean) {
    const w = 2048, h = hi ? 2048 : 768, cw = hi ? 64 : 48, ch = hi ? 128 : 96;
    this.units = []; this.byWho.clear();
    if (!this.rt || this.sizeH !== h) {
      this.rt?.dispose(); this.ss?.dispose();
      this.size = w; this.sizeH = h; this.cw = cw; this.ch = ch; this.cols = Math.floor(w / cw); this.rows = Math.floor(h / ch); this.maxUnits = Math.floor((this.cols * this.rows) / DIRS);
      // The 3D body draws into ss with depth, its five directions side by side. Only a flat, depth-disabled copy touches the atlas.
      this.rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      this.rt.texture.name = 'people-atlas';
      this.ss = new THREE.WebGLRenderTarget(cw * SS * DIRS, ch * SS, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      this.downMat.uniforms.tSrc.value = this.ss.texture;
      this.mat.uniforms.uAtlas.value = this.rt.texture;
      (this.mat.uniforms.uCells.value as THREE.Vector2).set(this.cols, this.rows);
      // the cells fill cols x cw of the target's width, so a cell's UV size is its own share
      (this.mat.uniforms.uCellUv.value as THREE.Vector2).set(cw / w, ch / h);
    }
    const S = this.source, W = this.work; S.cap = this.maxUnits; S.quality = hi ? 'high' : 'phone'; S.size = w; S.high = h; S.cell = [cw, ch]; S.made++;
    W.units = 0; W.painted = 0; W.evicted = 0; W.ms = 0; W.renders = 0;
  }
  private maxUnits = 0;
  /** the unit painted for this person in this pose (-1: none yet) */
  unitOf(who: string, pose: CardPose) { const u = this.byWho.get(who); return u ? u[pose] : -1; }
  /** everyone in the room now (the crowd keeps it): the units of whoever has gone home are the first to be painted over */
  readonly here = new Set<string>();
  /** the unit to paint over (never one painted this frame): someone's who has gone, else a cheer nobody's drawn from now, else the one not drawn for
   *  longest; never one of somebody here drawn this frame or the last (-1) */
  private stale() {
    let i = -1, best = 3, old = Infinity;
    for (let k = 0; k < this.units.length; k++) {
      const u = this.units[k], gone = !this.here.has(u.who); if (u.born === this.frameN || (!gone && u.drawn >= this.frameN - 1)) continue;
      const rank = gone ? 0 : u.pose === CHEERING ? 1 : 2;
      if (rank < best || (rank === best && u.used < old)) { best = rank; old = u.used; i = k; }
    }
    return i;
  }
  /** a place nobody here needs: a free one, or the unit of someone who has gone */
  get open() { if (this.units.length < this.maxUnits) return true; for (const u of this.units) if (u.born !== this.frameN && !this.here.has(u.who)) return true; return false; }
  /** whether a unit could be painted ahead of its need: an open place, a cheer not in use, or one nobody's been drawn from
   *  for a while */
  get room() { if (this.open) return true; for (const u of this.units) if (u.used < this.frameN - (u.pose === CHEERING ? 1 : 900)) return true; return false; }
  /** whether any place at all could be painted now (false: everyone in the atlas is being drawn) */
  get fits() { return this.units.length < this.maxUnits || this.stale() >= 0; }
  private place(who: string, pose: CardPose) {
    let i = this.units.length;
    if (i >= this.maxUnits) {
      i = this.stale(); if (i < 0) return -1;
      const u = this.units[i], w = this.byWho.get(u.who);
      if (w) { w[u.pose] = -1; if (w[0] < 0 && w[1] < 0 && w[2] < 0) this.byWho.delete(u.who); }
      this.work.evicted++;
    }
    this.units[i] = { who, pose, used: this.frameN, drawn: -9, born: this.frameN, fresh: true };
    let w = this.byWho.get(who); if (!w) { w = [-1, -1, -1]; this.byWho.set(who, w); }
    this.here.add(who); w[pose] = i; this.work.units = this.units.length;
    return i;
  }
  /**
   * Paint a person's unit from their own body, shown at LOD 2 for it and put back where it was, hidden as it was (the
   * caller poses it again before it's drawn as a body). `restyle` (the Retro style at Low) runs on the body first. One
   * small pass for the five directions and a copy; the mipmaps follow once a frame (`end`). Returns the unit, -1 when the atlas is full of
   * people being drawn.
   */
  paint(who: string, pose: CardPose, p: Person, clips: ClipLayer, restyle?: (o: THREE.Object3D) => void) {
    const t0 = performance.now(), i = this.place(who, pose); if (i < 0 || !this.rt || !this.ss) return -1;
    const r = this.renderer, oldRT = r.getRenderTarget(), oldAuto = r.autoClear, oldCol = r.getClearColor(this._c).getHex(), oldA = r.getClearAlpha();
    const shadowOn = r.shadowMap.enabled; r.shadowMap.enabled = false; r.autoClear = false; r.setClearColor(0x000000, 0);
    const g = p.group, parent = g.parent, pos = g.position.clone(), rot = g.rotation.y, vis = g.visible, was = p.stats().lod;
    p.setLod(2); restyle?.(g);
    this.cap3.scene.add(g); g.position.set(0, 0, 0); g.rotation.y = 0; g.visible = true;
    p.lookAt(null); clips.stop(p); clips.forget(p);
    p.play(pose === SEATED ? 'sit' : 'idle');
    for (let k = 0; k < 4; k++) p.update(0.25);
    if (pose === CHEERING) { clips.play(p, 'cheer', { seconds: 1.8 }); clips.apply(p, 0.75); }
    const ss = this.ss, W = this.cw * SS, H = this.ch * SS;
    ss.viewport.set(0, 0, W * DIRS, H); ss.scissorTest = false; r.setRenderTarget(ss); r.clear(true, true, false);
    // (the body itself is hidden: it's there for its bones; the strip draws it)
    const body = g.getObjectByName('lod2') as THREE.SkinnedMesh; g.visible = false;
    for (let a = 0; a < DIRS; a++) { const m = this.strip[a]; m.geometry = body.geometry; m.material = body.material; m.skeleton = body.skeleton; m.visible = true; this.stripAt[a].set(a * W, 0, W, H); }
    ss.scissor.set(0, 0, W * DIRS, H); ss.scissorTest = true; r.setRenderTarget(ss);
    g.updateMatrixWorld(true); r.render(this.cap3.scene, this.cap3.cam); this.work.renders++;
    for (const m of this.strip) m.visible = false;
    // the copy: the five cells side by side, or in two rows where a row of the atlas ends (a unit's cells follow on)
    const base = i * DIRS, rt = this.rt; rt.texture.generateMipmaps = false;
    for (let a = 0; a < DIRS;) {
      const cell = base + a, col = cell % this.cols, n = Math.min(DIRS - a, this.cols - col), cy = Math.floor(cell / this.cols) * this.ch;
      rt.viewport.set((col - a) * this.cw, cy, this.cw * DIRS, this.ch); rt.scissor.set(col * this.cw, cy, n * this.cw, this.ch); rt.scissorTest = true;
      r.setRenderTarget(rt); r.clear(true, false, false); r.render(this.down, this.cap3.cam); this.work.renders++;
      a += n;
    }
    ss.scissorTest = false; rt.scissorTest = false; rt.viewport.set(0, 0, this.size, this.sizeH);
    clips.forget(p); p.play('idle');
    if (parent) parent.add(g); else this.cap3.scene.remove(g);
    g.position.copy(pos); g.rotation.y = rot; g.visible = vis; if (was === 0 || was === 1) p.setLod(was);
    g.userData.drawSig = '';
    r.setRenderTarget(oldRT); r.autoClear = oldAuto; r.setClearColor(oldCol, oldA); r.shadowMap.enabled = shadowOn;
    this.mipsDue = true;
    this.work.painted++; this.work.ms += performance.now() - t0;
    return i;
  }
  private mipsNow = false; private mipsAt = 0;
  /** the mipmaps: in the frame someone is first drawn from a new painting, else (painted ahead) once for a dozen frames'
   *  paintings together, so the background work doesn't do the whole atlas again for each */
  private mips() {
    if (!this.mipsDue || !this.rt || (!this.mipsNow && this.frameN < this.mipsAt + 12)) return;
    this.mipsDue = false; this.mipsNow = false; this.mipsAt = this.frameN; for (const u of this.units) u.fresh = false;
    const r = this.renderer, oldRT = r.getRenderTarget(), oldAuto = r.autoClear; r.autoClear = false;
    this.rt.texture.generateMipmaps = true;
    this.rt.viewport.set(0, 0, 1, 1); this.rt.scissor.set(0, 0, 1, 1); this.rt.scissorTest = true;
    r.setRenderTarget(this.rt); r.render(this.empty, this.cap3.cam);
    this.rt.scissorTest = false; this.rt.viewport.set(0, 0, this.size, this.sizeH); this.rt.texture.generateMipmaps = false;
    r.setRenderTarget(oldRT); r.autoClear = oldAuto;
  }
  private empty = new THREE.Scene(); private _c = new THREE.Color();
  begin() { this.n = 0; this.b = 0; this.frameN++; }
  /** one card: at (x, y, z) facing yaw, the painted unit, tint (the light on it) */
  put(x: number, y: number, z: number, yaw: number, unit: number, tint: number) {
    if (this.n >= this.max || unit < 0) return false;
    const o = this.units[unit]; o.used = o.drawn = this.frameN; this.here.add(o.who); if (o.fresh) this.mipsNow = true;
    const i = this.n++;
    this._m.makeTranslation(x, y, z); this.mesh.setMatrixAt(i, this._m);
    this.iHead.setX(i, yaw); this.iCell.setX(i, unit * DIRS); this.iTint.setXYZ(i, tint, tint * 0.97, tint * 0.92);
    return true;
  }
  /** a blob under someone drawn (a body or a card) */
  blob(x: number, y: number, z: number, s: number) {
    if (this.b >= this.maxBlobs) return false;
    this._m.makeScale(s, 1, s).setPosition(x, y + 0.02, z); this.blobs.setMatrixAt(this.b++, this._m);
    return true;
  }
  end() {
    this.mips();
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true;
    this.iHead.needsUpdate = true; this.iCell.needsUpdate = true; this.iTint.needsUpdate = true;
    this.blobs.count = this.b; this.blobs.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.n > 0; this.blobs.visible = this.b > 0;
  }
  get cards() { return this.n; }
  get blobCount() { return this.b; }
  /** the painted units as a PNG, one a row, five directions across, `per` units side by side (the checks look at them) */
  atlasImage(from = 0, count = 60, per = 4) {
    if (!this.rt) return null;
    const N = Math.min(count, this.units.length - from); if (N <= 0) return null;
    const c = document.createElement('canvas'); c.width = this.cw * DIRS * per; c.height = this.ch * Math.ceil(N / per);
    const g = c.getContext('2d')!, img = g.createImageData(this.cw, this.ch), buf = new Uint8Array(this.cw * this.ch * 4);
    for (let u = 0; u < N; u++) for (let a = 0; a < DIRS; a++) {
      const cell = (from + u) * DIRS + a, cx = (cell % this.cols) * this.cw, cy = Math.floor(cell / this.cols) * this.ch;
      this.renderer.readRenderTargetPixels(this.rt, cx, cy, this.cw, this.ch, buf);
      for (let y = 0; y < this.ch; y++) for (let x = 0; x < this.cw; x++) {
        const i = ((this.ch - 1 - y) * this.cw + x) * 4, o = (y * this.cw + x) * 4, al = buf[i + 3] / 255;
        if (al < 0.45) { img.data[o] = 30; img.data[o + 1] = 60; img.data[o + 2] = 40; img.data[o + 3] = 255; continue; }
        for (let k = 0; k < 3; k++) img.data[o + k] = Math.round(255 * Math.pow(Math.min(1, buf[i + k] / 255 / al), 1 / 2.2));
        img.data[o + 3] = 255;
      }
      g.putImageData(img, ((u % per) * DIRS + a) * this.cw, Math.floor(u / per) * this.ch);
    }
    return c.toDataURL('image/png');
  }
  dispose() {
    this.rt?.dispose(); this.ss?.dispose(); this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.dispose();
    this.blobs.geometry.dispose(); (this.blobs.material as THREE.MeshBasicMaterial).map?.dispose(); (this.blobs.material as THREE.Material).dispose(); this.blobs.dispose();
    this.downMat.dispose();
  }
}
