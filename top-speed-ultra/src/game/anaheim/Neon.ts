// Futuristic Anaheim (owner, 2026-12-16 ~3:17 PM PT: "Yes like incorporate futuristic cyberpunk looking buildings and
// signs throughout Anaheim"; owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md). The neon signs and the wet-street
// reflections. Every sign in the tile window shares one painted atlas, one mesh and one draw call; every reflection
// streak shares one more. Nothing here is a light: the glow is emissive paint and the bloom the game already has.
//
// All text is invented, readable English or Spanish, PG for 13+, Latin letters only: no real brand, chain, product,
// person or business, no theme-park marks, not the sponsors whose OK is pending. The game's own brands (OC Ultra,
// Rossini, Tempesta, Folata) where they fit; not the Vela E while the owner hasn't decided whether it is visible
// (DECISIONS.md, Open). tests/anaheim-neon.mjs checks the list against a deny-list.
import * as THREE from 'three';

export const NEON = {
  cyan: 0x00e5ff, magenta: 0xff2bd6, purple: 0x9a4dff, amber: 0xffa733, mint: 0x5cf2d0, ice: 0x8bd6ff, red: 0xff3044,
} as const;
const css = (c:number) => '#'+c.toString(16).padStart(6,'0');

// Kinds of cell on the atlas: a fascia (256 x 64), a blade (64 x 256, letters stacked), a board (256 x 128).
export type CellKind = 'fascia' | 'blade' | 'board';
export interface SignArt {
  text: string; kind: CellKind; colour: number; second?: number; sub?: string;
  holo?: boolean;                   // a holographic panel: gradient field and scan lines
  anim?: 0 | 1 | 2 | 3;             // steady, flicker, blinking arrow (left quarter), scrolling strip
}
// The invented names (the brief's list) and the game's own brands. Order is the atlas order: do not reorder without
// repainting the tests' expectations (cells are addressed by index).
export const FASCIA: SignArt[] = [
  { text: 'NOODLE BAR 9', kind: 'fascia', colour: NEON.cyan },
  { text: 'RAMEN LUNA', kind: 'fascia', colour: NEON.magenta },
  { text: 'ARCADE ANTARES', kind: 'fascia', colour: NEON.purple, anim: 1 },
  { text: 'HOTEL ORBITA', kind: 'fascia', colour: NEON.ice },
  { text: 'CAPSULA 27', kind: 'fascia', colour: NEON.mint },
  { text: 'CLINICA ALBA', kind: 'fascia', colour: NEON.cyan },
  { text: 'VOLTAJE TECH', kind: 'fascia', colour: NEON.ice },
  { text: 'PISTON & BOLT', kind: 'fascia', colour: NEON.amber },
  { text: 'COMETA DINER 24H', kind: 'fascia', colour: NEON.magenta },
  { text: 'HOLO-GYM IMPULSO', kind: 'fascia', colour: NEON.mint },
  { text: 'TACOS LA ANTENA', kind: 'fascia', colour: NEON.amber },
  { text: 'PANADERÍA LUZ', kind: 'fascia', colour: NEON.amber },
  { text: 'LAVANDERÍA NEON', kind: 'fascia', colour: NEON.cyan, anim: 1 },
  { text: 'BOBA SATÉLITE', kind: 'fascia', colour: NEON.magenta },
  { text: 'FARMACIA 24', kind: 'fascia', colour: NEON.mint },
  { text: 'KARAOKE ESTRELLA', kind: 'fascia', colour: NEON.purple },
  { text: 'CINE MIRADOR', kind: 'fascia', colour: NEON.amber },
  { text: 'BYTE MERCADO', kind: 'fascia', colour: NEON.cyan },
  { text: 'MOTO RAYO', kind: 'fascia', colour: NEON.red },
  { text: 'FLORERÍA JAZMÍN', kind: 'fascia', colour: NEON.magenta },
  { text: 'LIBROS VOLTIO', kind: 'fascia', colour: NEON.ice },
  { text: 'HOTEL SOL NUEVO', kind: 'fascia', colour: NEON.amber },
  { text: 'MERCADO NOCTURNO', kind: 'fascia', colour: NEON.magenta },
  { text: 'FOLATA GARAGE', kind: 'fascia', colour: NEON.purple },
  { text: 'ROSSINI MOTORS', kind: 'fascia', colour: NEON.red },
  { text: 'PARKING', kind: 'fascia', colour: NEON.ice, anim: 2 },
  { text: 'OPEN 24 HOURS  ·  ABIERTO  ·  ', kind: 'fascia', colour: NEON.mint, anim: 3 },
  { text: 'OC ULTRA', kind: 'fascia', colour: NEON.cyan },
  // (the pylons' plain sub-signs, with PARKING and OPEN 24 HOURS above)
  { text: 'ABIERTO  ·  OPEN', kind: 'fascia', colour: NEON.red, anim: 1 },
  { text: 'OPEN LATE', kind: 'fascia', colour: NEON.ice },
];
// Blade signs: one word, stacked, readable top to bottom from either side of the street.
export const BLADES: SignArt[] = [
  { text: 'RAMEN', kind: 'blade', colour: NEON.magenta },
  { text: 'NOODLE', kind: 'blade', colour: NEON.cyan },
  { text: 'HOTEL', kind: 'blade', colour: NEON.ice },
  { text: 'TACOS', kind: 'blade', colour: NEON.amber },
  { text: 'ARCADE', kind: 'blade', colour: NEON.purple, anim: 1 },
  { text: 'BOBA', kind: 'blade', colour: NEON.mint },
  { text: 'CINE', kind: 'blade', colour: NEON.amber },
  { text: 'DINER', kind: 'blade', colour: NEON.magenta },
  { text: 'TECH', kind: 'blade', colour: NEON.cyan },
  { text: 'PARTS', kind: 'blade', colour: NEON.red },
  { text: 'CLINICA', kind: 'blade', colour: NEON.mint },
  { text: 'KARAOKE', kind: 'blade', colour: NEON.purple },
  { text: 'LIBROS', kind: 'blade', colour: NEON.ice },
  { text: 'GYM', kind: 'blade', colour: NEON.mint },
  { text: 'FARMACIA', kind: 'blade', colour: NEON.cyan },
  { text: 'OPEN', kind: 'blade', colour: NEON.red, anim: 1 },
];
// Billboards (the game's own) and holographic panels.
export const BOARDS: SignArt[] = [
  { text: 'OC ULTRA', sub: 'DRIVE THE NIGHT', kind: 'board', colour: NEON.cyan, second: NEON.purple },
  { text: 'TEMPESTA', sub: 'FEEL THE STORM', kind: 'board', colour: NEON.amber, second: NEON.red },
  { text: 'FOLATA', sub: 'CITY SPRINT', kind: 'board', colour: NEON.mint, second: NEON.cyan },
  { text: 'ROSSINI GT', sub: 'BUILT FOR THE COAST', kind: 'board', colour: NEON.red, second: NEON.amber },
  { text: 'OC PURSUIT', sub: 'OUTRUN THE NIGHT', kind: 'board', colour: NEON.purple, second: NEON.ice },
  { text: 'HOLO-GYM IMPULSO', sub: 'OPEN 24H', kind: 'board', colour: NEON.mint, second: NEON.purple, holo: true },
  { text: 'CLINICA ALBA', sub: 'URGENCIAS 24H', kind: 'board', colour: NEON.cyan, second: NEON.ice, holo: true },
  { text: 'ARCADE ANTARES', sub: 'PLAY ALL NIGHT', kind: 'board', colour: NEON.magenta, second: NEON.purple, holo: true },
];
export const CELLS: SignArt[] = [...FASCIA, ...BLADES, ...BOARDS];
export const FASCIA0 = 0, BLADE0 = 32, BOARD0 = 48;
// Every distinct sign text, for the tests (the scrolling strip's repeat trimmed).
export const SIGN_TEXTS = [...new Set(CELLS.map(c => c.text.split('  ·  ')[0].trim()).concat(BOARDS.map(b => b.sub!)))];

// The cell's pixel rectangle on the 1024 atlas: fascias in rows 0-511, blades in 512-767, boards in 768-1023.
export function cellRect(id:number):[number,number,number,number] {
  if (id < BLADE0) return [(id % 4) * 256, Math.floor(id / 4) * 64, 256, 64];
  if (id < BOARD0) return [(id - BLADE0) * 64, 512, 64, 256];
  const k = id - BOARD0;
  return [(k % 4) * 256, 768 + Math.floor(k / 4) * 128, 256, 128];
}
export const cellOf = (kind:CellKind, i:number) =>
  kind === 'fascia' ? FASCIA0 + i % FASCIA.length : kind === 'blade' ? BLADE0 + i % BLADES.length : BOARD0 + i % BOARDS.length;
export const artOf = (cell:number) =>
  cell < BLADE0 ? FASCIA[cell] : cell < BOARD0 ? BLADES[cell - BLADE0] : BOARDS[cell - BOARD0];

// A tube of light: a wide faint stroke, a narrower brighter one, then the bright core. No shadowBlur (slow on a
// phone's canvas). By day the same art reads as coloured letters on a dark panel.
function tube(c:CanvasRenderingContext2D, draw:(fill:boolean)=>void, colour:string) {
  c.save();
  c.strokeStyle = colour; c.lineJoin = 'round';
  c.globalAlpha = 0.16; c.lineWidth = 9; draw(false);
  c.globalAlpha = 0.32; c.lineWidth = 5; draw(false);
  c.globalAlpha = 1; c.fillStyle = colour; draw(true);
  c.globalAlpha = 0.85; c.lineWidth = 1.1; c.strokeStyle = '#ffffff'; draw(false);
  c.restore();
}
function panel(c:CanvasRenderingContext2D, x:number, y:number, w:number, h:number, colour:string) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#0d1018'); g.addColorStop(1, '#06070c');
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.save(); c.strokeStyle = colour; c.globalAlpha = 0.9; c.lineWidth = 2;
  c.beginPath(); c.roundRect(x + 4, y + 4, w - 8, h - 8, 5); c.stroke(); c.restore();
}
function fit(c:CanvasRenderingContext2D, text:string, weight:string, size:number, max:number) {
  c.font = `${weight} ${size}px "Arial Black", Arial, sans-serif`;
  const w = c.measureText(text).width;
  if (w > max) { size = Math.max(10, Math.floor(size * max / w)); c.font = `${weight} ${size}px "Arial Black", Arial, sans-serif`; }
  return size;
}
function paintCell(c:CanvasRenderingContext2D, id:number) {
  const art = artOf(id), [x, y, w, h] = cellRect(id), col = css(art.colour);
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (art.kind === 'fascia') {
    if (art.anim !== 3) panel(c, x, y, w, h, col);
    if (art.anim === 3) {
      // A strip that wraps: one run of text squeezed to exactly the cell's width (the run ends in its own separator),
      // so when the shader scrolls it the wrap has no seam. No side frame: a frame would scroll with the text.
      c.fillStyle = '#06070c'; c.fillRect(x, y, w, h);
      c.fillStyle = col; c.fillRect(x, y + 5, w, 2); c.fillRect(x, y + h - 7, w, 2);
      c.textAlign = 'left';
      fit(c, art.text, '900', 30, 1e4);
      tube(c, f => f ? c.fillText(art.text, x, y + h / 2 + 1, w) : c.strokeText(art.text, x, y + h / 2 + 1, w), col);
    } else if (art.anim === 2) {
      // The arrow (left quarter: the part that blinks) and the word.
      tube(c, f => {
        c.beginPath();
        c.moveTo(x + 14, y + 24); c.lineTo(x + 36, y + 24); c.lineTo(x + 36, y + 14); c.lineTo(x + 56, y + 32);
        c.lineTo(x + 36, y + 50); c.lineTo(x + 36, y + 40); c.lineTo(x + 14, y + 40); c.closePath();
        if (f) c.fill(); else c.stroke();
      }, col);
      fit(c, art.text, '900', 34, 170);
      tube(c, f => f ? c.fillText(art.text, x + 160, y + h / 2 + 1) : c.strokeText(art.text, x + 160, y + h / 2 + 1), col);
    } else {
      fit(c, art.text, '900', 34, w - 30);
      tube(c, f => f ? c.fillText(art.text, x + w / 2, y + h / 2 + 1) : c.strokeText(art.text, x + w / 2, y + h / 2 + 1), col);
    }
  } else if (art.kind === 'blade') {
    panel(c, x, y, w, h, col);
    const letters = [...art.text], step = Math.min(44, (h - 24) / letters.length);
    const size = Math.min(40, Math.floor(step * 0.95));
    c.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
    const top = y + h / 2 - step * (letters.length - 1) / 2;
    letters.forEach((ch, i) => tube(c, f => f ? c.fillText(ch, x + w / 2, top + i * step + 1, w - 14) : c.strokeText(ch, x + w / 2, top + i * step + 1, w - 14), col));
  } else {
    const two = css(art.second ?? art.colour);
    const g = c.createLinearGradient(x, y, x + w, y + h);
    if (art.holo) {
      // A hologram: a translucent-looking field (painted opaque), scan lines and a frame of light.
      g.addColorStop(0, '#071a2a'); g.addColorStop(0.5, '#120a2c'); g.addColorStop(1, '#062a2a');
      c.fillStyle = g; c.fillRect(x, y, w, h);
      c.fillStyle = col; c.globalAlpha = 0.09;
      for (let k = 0; k < h; k += 4) c.fillRect(x, y + k, w, 1.5);
      c.globalAlpha = 1;
      c.strokeStyle = two; c.lineWidth = 2; c.strokeRect(x + 5, y + 5, w - 10, h - 10);
      c.strokeStyle = col; c.globalAlpha = 0.5; c.strokeRect(x + 10, y + 10, w - 20, h - 20); c.globalAlpha = 1;
    } else {
      g.addColorStop(0, '#05060c'); g.addColorStop(1, '#10061c');
      c.fillStyle = g; c.fillRect(x, y, w, h);
      // A sweep of colour behind the name: a car's light trail, our own art.
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = k === 1 ? two : col; c.globalAlpha = 0.55 - k * 0.12; c.lineWidth = 6 - k * 1.5;
        c.beginPath(); c.moveTo(x - 10, y + h * (0.78 - k * 0.05)); c.bezierCurveTo(x + w * 0.35, y + h * (0.5 - k * 0.04), x + w * 0.6, y + h * 0.95, x + w + 10, y + h * (0.62 + k * 0.05)); c.stroke();
      }
      c.globalAlpha = 1;
      c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(x + 3, y + 3, w - 6, h - 6);
    }
    fit(c, art.text, '900', 40, w - 28);
    tube(c, f => f ? c.fillText(art.text, x + w / 2, y + h * 0.4) : c.strokeText(art.text, x + w / 2, y + h * 0.4), col);
    if (art.sub) {
      fit(c, art.sub, '700', 17, w - 40);
      c.fillStyle = '#f2f7ff'; c.fillText(art.sub, x + w / 2, y + h * 0.74);
    }
  }
  c.restore();
}

// Painted once a session and reused by every district built after it (the approach previews and each visit):
// entering Anaheim never paints it twice. The texture is per district (disposed with it), the pixels are not.
let painted: HTMLCanvasElement | null = null;
export function neonCanvas() {
  if (painted) return painted;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#05060a'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < FASCIA.length; i++) paintCell(c, FASCIA0 + i);
  for (let i = 0; i < BLADES.length; i++) paintCell(c, BLADE0 + i);
  for (let i = 0; i < BOARDS.length; i++) paintCell(c, BOARD0 + i);
  return (painted = canvas);
}

// A placed sign: the centre of its face, the way it faces (normal (sin h, cos h)), its size in metres and its cell.
// Two-sided signs (blades, roof signs, the street gates) get a second face back to back, never mirrored.
export interface NeonSign {
  x:number; z:number; y:number; h:number; w:number; t:number; cell:number; two:boolean; phase:number;
}
// A bright source's foot on the road, for its reflection streak: colour, half-width, longest reach and the source's
// height (m; 6 when not given): a streak fades out when its source has risen above the top of the view.
export interface Glint { x:number; z:number; colour:number; width:number; reach:number; y?:number }

const SIGN_VERT = 'attribute vec4 signAnim; varying vec4 vSignAnim;\n';
const SIGN_FRAG = 'uniform float signDuskK, signClock, signMotion, signRetro; varying vec4 vSignAnim;\n';
export class NeonSigns {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly glints: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly atlas: THREE.CanvasTexture;
  private readonly cam = new THREE.Vector3();
  private readonly inv = new THREE.Matrix4();
  readonly streak = { value: 0 };
  readonly flat = { value: 0 };
  count = 0; glintCount = 0;
  // The approach preview's cut (RampView.cut) puts its clipping plane on the district's materials that are visible
  // when the preview starts. The signs and the streaks can be hidden then (by day, or before any streak is in range),
  // so before each draw they take the tiles' planes (District sets the source), whatever they were at the cut.
  clipFrom: (() => THREE.Plane[] | null) | null = null;
  private follow(m: THREE.Material) {
    const p = this.clipFrom?.() ?? null;
    if (m.clippingPlanes !== p) m.clippingPlanes = p;
  }

  constructor(dusk:{value:number}, clock:{value:number}, motion:{value:number}, retro:{value:number} = { value: 0 }) {
    this.atlas = new THREE.CanvasTexture(neonCanvas());
    this.atlas.colorSpace = THREE.SRGBColorSpace;
    this.atlas.anisotropy = 4;
    const mat = new THREE.MeshLambertMaterial({ map: this.atlas });
    mat.name = 'anaheim-neon-signs';
    mat.userData.retroKeepMap = true;     // Retro posterizes the atlas instead of flattening it (style.ts)
    mat.onBeforeCompile = shader => {
      shader.uniforms.signDuskK = dusk; shader.uniforms.signClock = clock; shader.uniforms.signMotion = motion;
      shader.uniforms.signRetro = retro;
      shader.vertexShader = SIGN_VERT + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vSignAnim = signAnim;');
      shader.fragmentShader = SIGN_FRAG + shader.fragmentShader.replace('#include <map_fragment>', `
        // x kind (0 steady, 1 flicker, 2 blinking arrow, 3 scroll), y phase, z cell's left u, w cell's width in u.
        vec2 signUv = vMapUv;
        float signLocal = (signUv.x - vSignAnim.z) / vSignAnim.w, signOn = 1., t = signClock * signMotion;
        if (vSignAnim.x > 2.5) {
          signLocal = fract(signLocal + t * 0.06);
          signUv.x = vSignAnim.z + clamp(signLocal, 0.004, 0.996) * vSignAnim.w;
        } else if (vSignAnim.x > 1.5) {
          signOn = signLocal < 0.27 && signMotion > 0.5 ? step(0.45, fract(t * 1.1 + vSignAnim.y)) : 1.;
        } else if (vSignAnim.x > 0.5 && signMotion > 0.5) {
          // (a flicker: with motion off, reduced motion or a stepped-down governor, the sign stays fully lit)
          float burst = step(0.88, fract(t * 0.09 + vSignAnim.y * 3.7));
          signOn = 1. - 0.8 * burst * step(fract(sin(floor(t * 13. + vSignAnim.y * 50.) * 12.9898) * 43758.5453), 0.5);
        }
        // The scroll's wrap jumps the uv; sampling with the unwrapped uv's gradients keeps the mip level steady there.
        #if __VERSION__ >= 300
          diffuseColor *= textureGrad(map, signUv, dFdx(vMapUv), dFdy(vMapUv));
        #else
          diffuseColor *= texture2D(map, signUv);
        #endif
        vec3 signPaint = diffuseColor.rgb;
        // Retro: after dark the panel is the dark the letters glow on, not a surface the night ambient lights up.
        if (signRetro > 0.5) diffuseColor.rgb *= 1. - 0.85 * signDuskK;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Plain paint by day (lit by the sun, a faint self-glow); a glowing sign from dusk.
        float signDusk = signDuskK;
        // (Retro's tone map turns anything brighter to white: flat, saturated letters instead)
        totalEmissiveRadiance += signPaint * signOn * (0.06 + (signRetro > 0.5 ? 0.5 : 1.75) * signDusk);`);
    };
    mat.customProgramCacheKey = () => 'anaheim-neon-signs';
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'anaheim-neon-signs';

    // The streaks: one quad per source lying on the road, turned toward the camera in the district's own frame.
    const glint = new THREE.ShaderMaterial({
      uniforms: { camLocal: { value: this.cam }, strength: this.streak, stepped: this.flat },
      vertexShader: `
        uniform vec3 camLocal;
        attribute vec2 corner; attribute vec3 tint; attribute vec3 size;
        varying vec3 vTint; varying vec2 vCorner; varying float vFade, vLen, vSeed;
        #include <clipping_planes_pars_vertex>
        void main() {
          vec2 toCam = camLocal.xz - position.xz;
          float dist = length(toCam);
          vec2 dir = toCam / max(dist, 0.001), side = vec2(-dir.y, dir.x);
          // A long, narrow smear from the light's foot toward the eye (a rough wet mirror stretches a light along
          // the line of sight), a little narrower where it nears the viewer. A mirror shows the light where the eye's
          // line to its image under the road meets the road: camH / (camH + height) of the way out, so the smear runs
          // from the foot to a little short of that point (a vertical streak on screen as long as the light is high);
          // the source's reach caps it.
          float camH = max(camLocal.y, 0.6), mirror = dist * camH / (camH + size.z);
          float len = max(0., min(dist - 0.75 * mirror, size.y * 2.6));
          vec2 p = position.xz + side * corner.x * size.x * (1. - 0.35 * corner.y) + dir * (corner.y * len - 0.3);
          vTint = tint; vCorner = corner; vLen = len; vSeed = fract(position.x * 0.137 + position.z * 0.071) * 6.28;
          // Distance-faded: gone by 140 m, eased out right under the eye, and gone when the source itself is above
          // the top of the view (a gate or a lamp overhead: a streak with no light above it reads as a stain).
          float rise = (size.z - camLocal.y) / max(dist, 0.5);
          vFade = (1. - smoothstep(70., 140., dist)) * smoothstep(3., 10., dist) * (1. - smoothstep(0.45, 0.75, rise));
          vec4 mvPosition = modelViewMatrix * vec4(p.x, position.y, p.y, 1.);
          gl_Position = projectionMatrix * mvPosition;
          // (the approach preview's cut: RampView puts a clipping plane on every material in the district)
          #include <clipping_planes_vertex>
        }`,
      fragmentShader: `
        uniform float strength, stepped;
        varying vec3 vTint; varying vec2 vCorner; varying float vFade, vLen, vSeed;
        #include <clipping_planes_pars_fragment>
        void main() {
          #include <clipping_planes_fragment>
          float x = vCorner.x, t = vCorner.y;
          float across = 1. - x * x; across *= across;
          // Bright just off the foot, then a long tail toward the viewer, broken by the water's ripples.
          float along = smoothstep(0., 0.06, t) * (1. - smoothstep(0.35, 1., t)) * (1. - 0.35 * t);
          float ripple = 0.72 + 0.28 * sin(t * vLen * 2.3 + vSeed);
          float a = across * along * ripple * vFade * strength;
          // Retro: a solid flat bar with hard edges, narrowing and fading toward the viewer in three steps (a pixel
          // gradient, soft in contrast: never dashed, so it can't read as a lane line or a crosswalk).
          if (stepped > 0.5) {
            float band = floor(min(t, 0.999) * 3.), wide = 0.55 - 0.13 * band;
            a = step(abs(x), wide) * floor(along * vFade * strength * 3. + 0.25) / 3. * 0.42;
          }
          gl_FragColor = vec4(vTint * a * 1.7, 1.);
        }`,
      // (two-sided: the quad turns to the camera in the plane of the road, so from above it can face either way)
      side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: true, fog: false, clipping: true,
    });
    glint.name = 'anaheim-wet-streaks';
    this.glints = new THREE.Mesh(new THREE.BufferGeometry(), glint);
    this.glints.frustumCulled = false;
    this.glints.renderOrder = 2;
    this.glints.name = 'anaheim-wet-streaks';
    this.mesh.onBeforeRender = () => this.follow(this.mesh.material as THREE.Material);
    this.glints.onBeforeRender = (_r, _s, camera) => {
      this.follow(this.glints.material);
      this.inv.copy(this.glints.matrixWorld).invert();
      this.cam.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inv);
    };
    this.group.add(this.mesh, this.glints);
    this.group.matrixAutoUpdate = false;
  }

  // Rebuilt only when the tile set changes (as the street-name plates are): a few hundred quads.
  update(signs:Map<number,NeonSign[]>, glints:Map<number,Glint[]>) {
    const pos:number[] = [], uv:number[] = [], anim:number[] = [], nor:number[] = [], idx:number[] = [];
    const face = (s:NeonSign, back:boolean) => {
      const h = back ? s.h + Math.PI : s.h, nx = Math.sin(h), nz = Math.cos(h), rx = nz, rz = -nx;
      const off = s.two ? 0.06 : 0.02, cx = s.x + nx * off, cz = s.z + nz * off;
      const [px, py, pw, ph] = cellRect(s.cell), art = artOf(s.cell);
      const u0 = (px + 2) / 1024, u1 = (px + pw - 2) / 1024, v0 = 1 - (py + ph - 2) / 1024, v1 = 1 - (py + 2) / 1024;
      const first = pos.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(cx + rx * a * s.w / 2, s.y + b * s.t / 2, cz + rz * a * s.w / 2);
        uv.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1);
        anim.push(art.anim ?? 0, s.phase, u0, u1 - u0);
        nor.push(nx, 0, nz);              // outward, for the sun on the paint by day
      }
      idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    let n = 0;
    for (const list of signs.values()) for (const s of list) { face(s, false); if (s.two) face(s, true); n++; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('signAnim', new THREE.Float32BufferAttribute(anim, 4));
    geo.setIndex(idx);
    this.mesh.geometry.dispose(); this.mesh.geometry = geo;
    this.mesh.visible = n > 0; this.count = n;

    const gp:number[] = [], corner:number[] = [], tint:number[] = [], size:number[] = [], gi:number[] = [];
    const col = new THREE.Color();
    let m = 0;
    for (const list of glints.values()) for (const g of list) {
      if (m >= 1024) break;
      col.setHex(g.colour);
      const first = gp.length / 3;
      for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        gp.push(g.x, 0.03, g.z); corner.push(a, b); tint.push(col.r, col.g, col.b); size.push(g.width, g.reach, g.y ?? 6);
      }
      gi.push(first, first + 1, first + 2, first, first + 2, first + 3);
      m++;
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    gg.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
    gg.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
    gg.setAttribute('size', new THREE.Float32BufferAttribute(size, 3));
    gg.setIndex(gi);
    this.glints.geometry.dispose(); this.glints.geometry = gg;
    this.glintCount = m;
    this.show();
  }
  // Streaks only when they show: no draw call by day, none with the extras off.
  private extras = true;
  set allowStreaks(on:boolean) { this.extras = on; this.show(); }
  show() { this.glints.visible = this.extras && this.glintCount > 0 && this.streak.value > 0.01; }

  dispose() {
    this.group.removeFromParent();
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
    this.glints.geometry.dispose(); this.glints.material.dispose();
    this.atlas.dispose();
  }
}
